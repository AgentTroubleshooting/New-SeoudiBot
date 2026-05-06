// @ts-ignore Deno built-in serve
const serve = Deno.serve;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { normalizeArabic, extractQuestionKeywords, getRelevantProducts, classifyIntent, INTENT_PROMPTS, getCategoryEnglish } from "./search.ts";

const ALLOWED_ORIGINS = [
  "https://id-preview--825427ae-7b46-4215-b2a4-9b576025972f.lovable.app",
  "https://825427ae-7b46-4215-b2a4-9b576025972f.lovableproject.com",
  "https://talk-it-out-trainer.lovable.app",
];

function makeCorsHeaders(origin: string | null) {
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin || "") ? origin! : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };
}

// ── JWT verification ──
function base64urlDecode(str: string): Uint8Array {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

async function verifyJwt(token: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("HMAC", key, base64urlDecode(sig), new TextEncoder().encode(`${header}.${body}`));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(body)));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

serve(async (req) => {
  const corsHeaders = makeCorsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { question, magazine_id, session_id, employee_name: _en, employee_code: _ec, sessionToken } = await req.json();
    if (!question) throw new Error("question is required");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // ── Verify JWT & resolve identity ──
    let employee_name: string | null = null;
    let employee_code: string | null = null;
    if (sessionToken) {
      const jwtSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const payload = await verifyJwt(sessionToken, jwtSecret);
      if (!payload) {
        return new Response(
          JSON.stringify({ error: "Invalid or expired session" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const agentId = typeof payload.sub === "string" ? payload.sub : null;
      if (agentId) {
        const { data: agent } = await supabase
          .from("agent_credentials")
          .select("agent_name, username, is_active")
          .eq("id", agentId)
          .single();
        if (!agent?.is_active) {
          return new Response(
            JSON.stringify({ error: "Account deactivated" }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        if (agent) {
          employee_name = agent.agent_name;
          employee_code = agent.username;
        }
      }
    } else {
      return new Response(
        JSON.stringify({ error: "Authentication required" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 1: Determine magazine ID
    let targetMagazineId = magazine_id;
    if (!targetMagazineId) {
      const { data: mag } = await supabase
        .from("magazines")
        .select("id")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      if (mag) targetMagazineId = mag.id;
    }

    if (!targetMagazineId) {
      return new Response(
        JSON.stringify({ answer: "لم يتم العثور على مجلة نشطة حالياً." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 2: Classify intent
    const intent = classifyIntent(question);
    console.log("Intent:", intent.type, "| Keywords:", intent.keywords, "| Page:", intent.pageNumber);

    // Step 2.5: If page number query, fetch directly by page
    let dbFilteredProducts: any[] = [];
    
    if (intent.pageNumber) {
      const { data: pageProducts, error } = await supabase
        .from("magazine_products")
        .select("*")
        .eq("magazine_id", targetMagazineId)
        .eq("page_number", intent.pageNumber);
      
      if (!error && pageProducts && pageProducts.length > 0) {
        dbFilteredProducts = pageProducts;
        console.log(`Page ${intent.pageNumber}: found ${dbFilteredProducts.length} products`);
      }
    }

    // Step 3: DB-level pre-filtering using search_text_normalized (skip if page query already found results)
    const searchKeywords = extractQuestionKeywords(question);

    if (dbFilteredProducts.length === 0 && searchKeywords.length > 0) {
      // Build OR filter for DB-level search on normalized text
      const normalizedKeywords = searchKeywords.map(k => normalizeArabic(k)).filter(k => k.length > 1);
      
      // Use ilike patterns for DB pre-filtering (take unique short roots)
      const uniqueRoots = Array.from(new Set(
        normalizedKeywords
          .filter(k => k.length >= 2)
          .map(k => k.length > 4 ? k.slice(0, 4) : k)
      )).slice(0, 10); // max 10 patterns

      if (uniqueRoots.length > 0) {
        // Build OR query using search_text_normalized
        let query = supabase
          .from("magazine_products")
          .select("*")
          .eq("magazine_id", targetMagazineId);

        // Use .or() with ilike patterns
        const orConditions = uniqueRoots.map(root => `search_text_normalized.ilike.%${root}%`).join(",");
        query = query.or(orConditions);

        // Paginate results
        let from = 0;
        const PAGE_SIZE = 1000;
        while (true) {
          const { data: batch, error } = await query.range(from, from + PAGE_SIZE - 1);
          if (error) { console.error("DB filter error:", error); break; }
          if (!batch || batch.length === 0) break;
          dbFilteredProducts = dbFilteredProducts.concat(batch);
          if (batch.length < PAGE_SIZE) break;
          from += PAGE_SIZE;
          // Rebuild query for next page
          query = supabase
            .from("magazine_products")
            .select("*")
            .eq("magazine_id", targetMagazineId)
            .or(orConditions);
        }
      }
    }

    // If DB filter returned nothing, try category-based fallback
    if (dbFilteredProducts.length === 0) {
      // Try mapping Arabic category names to English
      const engCategories = getCategoryEnglish(question);
      if (engCategories.length > 0) {
        for (const cat of engCategories) {
          const { data } = await supabase
            .from("magazine_products")
            .select("*")
            .eq("magazine_id", targetMagazineId)
            .ilike("category", `%${cat}%`)
            .limit(50);
          if (data && data.length > 0) {
            dbFilteredProducts = dbFilteredProducts.concat(data);
          }
        }
      }
      // Also try original keywords against category field
      if (dbFilteredProducts.length === 0) {
        const categoryKeywords = intent.keywords.slice(0, 3);
        for (const kw of categoryKeywords) {
          const { data } = await supabase
            .from("magazine_products")
            .select("*")
            .eq("magazine_id", targetMagazineId)
            .ilike("category", `%${normalizeArabic(kw)}%`)
            .limit(50);
          if (data && data.length > 0) {
            dbFilteredProducts = dbFilteredProducts.concat(data);
          }
        }
      }
    }

    // For comparison/price intents with no results, fetch ALL products so AI can compare
    if (dbFilteredProducts.length === 0 && (intent.type === "comparison" || intent.type === "offers")) {
      const { data: allProducts } = await supabase
        .from("magazine_products")
        .select("*")
        .eq("magazine_id", targetMagazineId)
        .not("price_after_discount", "is", null)
        .order("price_after_discount", { ascending: true })
        .limit(200);
      if (allProducts && allProducts.length > 0) {
        dbFilteredProducts = allProducts;
        console.log(`Comparison fallback: loaded ${dbFilteredProducts.length} products with prices`);
      }
    }

    console.log(`DB pre-filtered: ${dbFilteredProducts.length} products`);

    // Step 4: Smart fallback when NO results found
    if (dbFilteredProducts.length === 0) {
      return new Response(
        JSON.stringify({
          answer: `عذراً، لم أجد منتجات تطابق "${question}" في المجلة الحالية. ممكن تجرب تسأل بطريقة تانية أو تحدد نوع المنتج اللي بتدور عليه.`
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 5: Fine-grained scoring on the pre-filtered set
    const scoredProducts = getRelevantProducts(dbFilteredProducts, question);
    const productsToSend = scoredProducts.length > 0 ? scoredProducts : dbFilteredProducts;

    console.log(`Scored: ${scoredProducts.length}, Sending: ${productsToSend.length}`);

    // Step 6: Build context
    const context = productsToSend.map((p: any, i: number) => {
      let line = `${i + 1}. ${p.product_name}`;
      if (p.description) line += ` - ${p.description}`;
      if (p.price_before_discount) line += ` | السعر قبل الخصم: ${p.price_before_discount}`;
      if (p.price_after_discount) line += ` | السعر بعد الخصم: ${p.price_after_discount}`;
      if (p.category) line += ` | التصنيف: ${p.category}`;
      if (p.additional_info) line += ` | ${p.additional_info}`;
      if (p.page_number) line += ` | صفحة ${p.page_number}`;
      return line;
    }).join("\n");

    // Step 7: Get intent-specific prompt addition
    const intentPrompt = INTENT_PROMPTS[intent.type] || "";

    // Step 8: Ask AI
    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: `أنت مساعد ذكي متخصص في الإجابة عن أسئلة حول منتجات المجلة/الكتالوج فقط.

## قواعد أساسية:
- أجب بناءً على البيانات المتاحة فقط. لا تخترع معلومات أبداً.
- إذا لم تجد إجابة في البيانات، قل "هذه المعلومة غير متوفرة في المجلة الحالية".
- أجب باللغة العربية دائماً.
- كن ذكياً في فهم المقصود حتى لو فيه أخطاء إملائية (مثل رنحه = رنجة، لبم = لبن، حكك = كحك).

## قواعد أسماء المنتجات (مهم جداً):
- استخدم اسم المنتج كما هو موجود في البيانات بالظبط بدون أي تعديل.
- لا تترجم أسماء المنتجات ولا تضف ترجمة بين أقواس.
- حافظ على ترتيب المنتجات بنفس الترتيب الموجود في البيانات بالظبط.

## قواعد الإجابة المباشرة:
- قدم الإجابة المباشرة أولاً ثم التفاصيل.
- اعرض كل المنتجات المطابقة بدون استثناء.

## قواعد التنسيق (مهم جداً):
- **دائماً** استخدم جداول Markdown عند عرض أي نتائج منتجات.
- **اعرض كل المنتجات بدون استثناء** حتى لو مفيش سعر - اكتب "-" في خانة السعر لو مش موجود.
- إذا كان المنتج له سعر واحد فقط (بدون خصم):

| # | المنتج | الوصف | السعر | التصنيف | الصفحة |
|---|--------|-------|-------|---------|--------|

- إذا كان المنتج له سعر قبل وبعد الخصم:

| # | المنتج | السعر قبل الخصم | السعر بعد الخصم | الصفحة |
|---|--------|-----------------|-----------------|--------|

- لو فيه منتجات بعضها بأسعار وبعضها بدون، اعرض كلهم في نفس الجدول واكتب "-" للمنتجات اللي مالهاش سعر.
- عند عرض منتج واحد فقط، اعرضه كجدول من صف واحد.

## ترتيب النتائج:
- حافظ على نفس ترتيب المنتجات كما في البيانات.
- عند عرض منتجات من تصنيفات مختلفة، رتبها في مجموعات.
- استخدم عناوين فرعية (### مع إيموجي) لفصل كل مجموعة.

## رقم الصفحة (إلزامي):
- كل منتج في الجدول لازم يكون معاه رقم الصفحة.
- في نهاية كل إجابة: "📄 المصدر: صفحة X"

${intentPrompt}

بيانات المنتجات المتاحة:
${context}`,
          },
          { role: "user", content: question },
        ],
      }),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "Credits exhausted" }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI error: ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    const answer = aiData.choices?.[0]?.message?.content || "عذراً، لم أتمكن من الإجابة.";

    // Store messages in DB
    let activeSessionId = session_id;
    try {
      // Create session if not provided
      if (!activeSessionId) {
        const { data: newSession } = await supabase
          .from("magazine_chat_sessions")
          .insert({
            magazine_id: targetMagazineId,
            employee_name: employee_name || null,
            employee_code: employee_code || null,
          })
          .select("id")
          .single();
        if (newSession) activeSessionId = newSession.id;
      }

      if (activeSessionId) {
        await supabase.from("magazine_chat_messages").insert([
          { session_id: activeSessionId, role: "user", content: question },
          { session_id: activeSessionId, role: "assistant", content: answer },
        ]);
      }
    } catch (e) {
      console.error("Failed to store magazine chat messages:", e);
    }

    return new Response(
      JSON.stringify({ answer, session_id: activeSessionId }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("magazine-chat error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
