// @ts-ignore Deno built-in serve
const serve = Deno.serve;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { magazine_id, file_url, page_from, page_to } = await req.json();
    if (!magazine_id || !file_url) throw new Error("magazine_id and file_url required");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Update status
    await supabase.from("magazines").update({ extraction_status: "extracting" }).eq("id", magazine_id);

    console.log("Downloading PDF:", file_url);

    // Download PDF and convert to base64 data URL
    const pdfResponse = await fetch(file_url);
    if (!pdfResponse.ok) throw new Error(`Failed to download PDF: ${pdfResponse.status}`);
    const pdfBuffer = await pdfResponse.arrayBuffer();
    const pdfBytes = new Uint8Array(pdfBuffer);
    
    // Convert to base64 in chunks to avoid memory issues
    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < pdfBytes.length; i += chunkSize) {
      const chunk = pdfBytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...chunk);
    }
    const pdfBase64 = btoa(binary);
    const dataUrl = `data:application/pdf;base64,${pdfBase64}`;
    console.log(`PDF downloaded, size: ${pdfBytes.length} bytes`);

    // Send as data URL to Gemini
    const controller = new AbortController();
    const aiTimeout = setTimeout(() => controller.abort(), 4 * 60 * 1000); // 4 min timeout
    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      signal: controller.signal,
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `You are a product data extractor for Arabic/bilingual catalogs and menus. Analyze this PDF and extract ALL products${page_from || page_to ? ` from page ${page_from || 1} to page ${page_to || 'the last page'}` : ' on every page'}.

CRITICAL RULES:
1. product_name MUST be the FULL ARABIC name exactly as written in the source document, INCLUDING size/weight/volume (e.g. "جليس شامبو 400 مل", "فا مزيل العرق إسبراي 150 مل").
   - ALWAYS include the size, weight, volume, quantity, or unit if shown (مل, جم, كجم, لتر, قطعة, حبة, etc.)
   - If a product shows "عرض شامبو 400 مل + بلسم 360 مل", use that FULL text as product_name.
   - If only English exists with no Arabic on the page, then use the English name with size.
2. description: Put the English name/translation here (e.g. "Gliss Shampoo 400ml", "Fa Deodorant Spray 150ml").
3. price_before_discount: Original price before discount. Leave empty if no discount shown.
4. price_after_discount: Final/current price (e.g. "140.00"). If only ONE price is shown (no discount), put it here.
5. category: Product category in English (e.g. "Hair Care", "Dairy", "Canned Food", "Oils")
6. page_number: Which page the product appears on.
7. additional_info: Any extra info like brand name, special offers, bundle details.

IMPORTANT:
- Keep products in the EXACT ORDER they appear on each page (top to bottom, right to left for Arabic).
- Extract ALL products without exception - even if price is missing.
- If a price is not visible, write "غير محدد".
- NEVER skip sizes/volumes - they are critical product identifiers.
${page_from || page_to ? `Only extract from page ${page_from || 1} to page ${page_to || 'the end'}.` : 'Be thorough - scan every page carefully.'}`,
              },
              {
                type: "image_url",
                image_url: {
                  url: dataUrl,
                },
              },
            ],
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "save_products",
              description: "Save all extracted products from the magazine",
              parameters: {
                type: "object",
                properties: {
                  products: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        product_name: { type: "string" },
                        description: { type: "string" },
                        price_before_discount: { type: "string" },
                        price_after_discount: { type: "string" },
                        category: { type: "string" },
                        page_number: { type: "number" },
                        additional_info: { type: "string" },
                      },
                      required: ["product_name"],
                    },
                  },
                },
                required: ["products"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "save_products" } },
      }),
    });

    clearTimeout(aiTimeout);
    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error("AI error:", aiResponse.status, errText);
      await supabase.from("magazines").update({ extraction_status: "error" }).eq("id", magazine_id);
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited, try again later" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "Credits exhausted" }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI error: ${aiResponse.status} - ${errText}`);
    }

    // Retry logic: up to 2 attempts
    let products: any[] = [];
    let lastError = "";
    
    const parseAiResponse = async (resp: Response): Promise<any[]> => {
      const aiData = await resp.json();
      console.log("AI response received");

      // Check for tool call
      const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
      if (!toolCall) {
        // Fallback: try to extract JSON from text content
        const textContent = aiData.choices?.[0]?.message?.content || "";
        console.error("No tool call in response, trying text fallback. Content:", textContent.slice(0, 300));
        
        // Try to find JSON array in text
        const jsonMatch = textContent.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          try {
            const arr = JSON.parse(jsonMatch[0]);
            if (Array.isArray(arr) && arr.length > 0) {
              console.log(`Extracted ${arr.length} products from text fallback`);
              return arr;
            }
          } catch {}
        }
        throw new Error("AI did not return structured data");
      }

      // Parse tool call arguments, handle truncated JSON
      const argsStr = toolCall.function.arguments;
      try {
        const parsed = JSON.parse(argsStr);
        return parsed.products || [];
      } catch (jsonErr) {
        console.error("JSON parse failed, attempting repair...");
        // Try to repair truncated JSON by closing brackets
        let repaired = argsStr;
        // Close any open strings
        const quoteCount = (repaired.match(/(?<!\\)"/g) || []).length;
        if (quoteCount % 2 !== 0) repaired += '"';
        // Close open braces/brackets
        const opens = (repaired.match(/[{\[]/g) || []).length;
        const closes = (repaired.match(/[}\]]/g) || []).length;
        for (let i = 0; i < opens - closes; i++) {
          // Determine what to close
          const lastOpen = Math.max(repaired.lastIndexOf("{"), repaired.lastIndexOf("["));
          const lastOpenChar = repaired[lastOpen];
          repaired += lastOpenChar === "{" ? "}" : "]";
        }
        // Ensure we end with }}
        if (!repaired.trimEnd().endsWith("}}")) {
          repaired = repaired.replace(/,\s*$/, "") + "]}";
        }
        try {
          const parsed = JSON.parse(repaired);
          const items = parsed.products || [];
          console.log(`Repaired JSON, got ${items.length} products`);
          return items;
        } catch {
          throw new Error("Unexpected end of JSON input");
        }
      }
    };

    // First attempt with existing response
    try {
      products = await parseAiResponse(aiResponse);
    } catch (firstErr: any) {
      lastError = firstErr.message;
      console.log(`First attempt failed: ${lastError}, retrying...`);
      
      // Retry once
      const retryController = new AbortController();
      const retryTimeout = setTimeout(() => retryController.abort(), 4 * 60 * 1000);
      try {
        const retryResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          signal: retryController.signal,
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `You are a product data extractor for Arabic/bilingual catalogs. Extract ALL products${page_from || page_to ? ` from page ${page_from || 1} to page ${page_to || 'the last page'}` : ' on every page'}. You MUST use the save_products tool. CRITICAL: product_name MUST be the ARABIC name exactly as printed. Put English name in description field. Keep products in exact page order. If price not visible write "غير محدد".${page_from || page_to ? ` Only pages ${page_from || 1} to ${page_to || 'end'}.` : ''}`,
                  },
                  {
                    type: "image_url",
                    image_url: { url: dataUrl },
                  },
                ],
              },
            ],
            tools: [
              {
                type: "function",
                function: {
                  name: "save_products",
                  description: "Save all extracted products from the magazine. You MUST call this function.",
                  parameters: {
                    type: "object",
                    properties: {
                      products: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            product_name: { type: "string" },
                            description: { type: "string" },
                            price_before_discount: { type: "string" },
                            price_after_discount: { type: "string" },
                            category: { type: "string" },
                            page_number: { type: "number" },
                            additional_info: { type: "string" },
                          },
                          required: ["product_name"],
                        },
                      },
                    },
                    required: ["products"],
                  },
                },
              },
            ],
            tool_choice: { type: "function", function: { name: "save_products" } },
          }),
        });
        clearTimeout(retryTimeout);
        
        if (!retryResponse.ok) {
          const errText = await retryResponse.text();
          throw new Error(`Retry AI error: ${retryResponse.status} - ${errText}`);
        }
        
        products = await parseAiResponse(retryResponse);
      } catch (retryErr: any) {
        clearTimeout(retryTimeout);
        console.error("Retry also failed:", retryErr.message);
        throw new Error(lastError); // throw original error
      }
    }
    
    console.log(`Final: extracted ${products.length} products`);

    // Delete old products ONLY for the extracted page range (not all)
    if (page_from || page_to) {
      const from = page_from || 1;
      const to = page_to || 9999;
      await supabase
        .from("magazine_products")
        .delete()
        .eq("magazine_id", magazine_id)
        .gte("page_number", from)
        .lte("page_number", to);
      console.log(`Deleted old products for pages ${from}-${to}`);
    } else {
      // No range specified = full re-extract, delete all
      await supabase.from("magazine_products").delete().eq("magazine_id", magazine_id);
      console.log("Deleted all old products (full extraction)");
    }

    // Insert new products in batches of 50
    if (products.length > 0) {
      const rows = products.map((p: any) => ({
        magazine_id,
        page_number: p.page_number || null,
        product_name: p.product_name,
        description: p.description || null,
        price_before_discount: p.price_before_discount || null,
        price_after_discount: p.price_after_discount || null,
        category: p.category || null,
        additional_info: p.additional_info || null,
      }));

      for (let i = 0; i < rows.length; i += 50) {
        const batch = rows.slice(i, i + 50);
        const { error: insertErr } = await supabase.from("magazine_products").insert(batch);
        if (insertErr) {
          console.error("Insert error:", insertErr);
          throw insertErr;
        }
      }
    }

    // Update status
    await supabase.from("magazines").update({ extraction_status: "done" }).eq("id", magazine_id);

    return new Response(
      JSON.stringify({ success: true, products_count: products.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("extract-magazine error:", e);
    const msg = e instanceof Error ? e.message : "Unknown error";
    // Update status to error
    try {
      const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const body = await req.clone().json().catch(() => ({}));
      if (body.magazine_id) {
        await supabase.from("magazines").update({ extraction_status: "error" }).eq("id", body.magazine_id);
      }
    } catch (_) {}
    return new Response(
      JSON.stringify({ error: msg.includes("aborted") ? "الاستخراج أخذ وقت طويل. جرب تستخرج صفحات أقل (مثلاً من 1 لـ 10)" : msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
