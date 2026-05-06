// @ts-ignore Deno built-in serve
const serve = Deno.serve;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PDFDocument } from "npm:pdf-lib";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function base64urlDecode(str: string): Uint8Array {
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function verifyJwt(token: string, secret: string) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [header, body, sig] = parts;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64urlDecode(sig),
      new TextEncoder().encode(`${header}.${body}`),
    );

    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(body)));
    if (typeof payload?.exp === "number" && Date.now() / 1000 > payload.exp) return null;

    return payload;
  } catch {
    return null;
  }
}

function buildRanges(pages: number[]) {
  if (!pages.length) return [] as Array<{ from: number; to: number }>;

  const ranges: Array<{ from: number; to: number }> = [];
  let start = pages[0];
  let end = pages[0];

  for (let index = 1; index < pages.length; index += 1) {
    const page = pages[index];
    if (page === end + 1) {
      end = page;
      continue;
    }

    ranges.push({ from: start, to: end });
    start = page;
    end = page;
  }

  ranges.push({ from: start, to: end });
  return ranges;
}

function buildOverview(totalPages: number, pageNumbers: number[], skippedPages: number[]) {
  const counts = new Map<number, number>();
  const skippedSet = new Set(skippedPages);

  for (const pageNumber of pageNumbers) {
    if (!Number.isInteger(pageNumber) || pageNumber < 1) continue;
    counts.set(pageNumber, (counts.get(pageNumber) || 0) + 1);
  }

  const extractedPages = [...counts.keys()].sort((a, b) => a - b);
  const missingPages: number[] = [];

  for (let page = 1; page <= totalPages; page += 1) {
    if (!counts.has(page) && !skippedSet.has(page)) missingPages.push(page);
  }

  let fullyExtractedUntil = 0;
  for (let page = 1; page <= totalPages; page += 1) {
    if (!counts.has(page) && !skippedSet.has(page)) break;
    fullyExtractedUntil = page;
  }

  return {
    total_pages: totalPages,
    products_count: pageNumbers.length,
    extracted_pages: extractedPages,
    missing_pages: missingPages,
    extracted_ranges: buildRanges(extractedPages),
    missing_ranges: buildRanges(missingPages),
    fully_extracted_until: fullyExtractedUntil,
    skipped_pages: [...skippedSet].sort((a, b) => a - b),
    per_page_counts: extractedPages.map((pageNumber) => ({
      page_number: pageNumber,
      products_count: counts.get(pageNumber) || 0,
    })),
  };
}

async function fetchAllPageNumbers(supabase: ReturnType<typeof createClient>, magazineId: string) {
  const pageNumbers: number[] = [];
  let from = 0;
  const batchSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from("magazine_products")
      .select("page_number")
      .eq("magazine_id", magazineId)
      .range(from, from + batchSize - 1);

    if (error) throw error;
    if (!data?.length) break;

    for (const row of data) {
      if (typeof row.page_number === "number") {
        pageNumbers.push(row.page_number);
      }
    }

    if (data.length < batchSize) break;
    from += batchSize;
  }

  return pageNumbers;
}

async function fetchSkippedPages(supabase: ReturnType<typeof createClient>, magazineId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from("magazines")
    .select("skipped_pages")
    .eq("id", magazineId)
    .single();

  if (error) throw error;
  const raw = data?.skipped_pages;
  if (Array.isArray(raw)) return raw.filter((n: unknown) => typeof n === "number") as number[];
  return [];
}

async function resolvePdfPageCount(fileUrl: string) {
  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error(`تعذر قراءة ملف المجلة: ${response.status}`);

  const bytes = new Uint8Array(await response.arrayBuffer());

  try {
    const document = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return document.getPageCount();
  } catch {
    const text = new TextDecoder("latin1").decode(bytes);
    const matches = text.match(/\/Type\s*\/Page\b/g);
    if (matches?.length) return matches.length;
    throw new Error("تعذر تحديد عدد صفحات ملف الـ PDF");
  }
}

async function getAuthenticatedSupabase(body: Record<string, unknown>) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("الخادم غير مهيأ بشكل صحيح");
  }

  const sessionToken = typeof body.sessionToken === "string" ? body.sessionToken : "";
  if (!sessionToken) throw new Error("Authentication required");

  const claims = await verifyJwt(sessionToken, serviceRoleKey);
  if (!claims || claims.role !== "admin") {
    throw new Error("Admin access required");
  }

  return createClient(supabaseUrl, serviceRoleKey);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json();
    const action = typeof body?.action === "string" ? body.action : "";
    const magazineId = typeof body?.magazineId === "string" ? body.magazineId : "";
    const fileUrl = typeof body?.fileUrl === "string" ? body.fileUrl : "";

    if (!action) {
      return json({ error: "action is required" }, 400);
    }

    const supabase = await getAuthenticatedSupabase(body);

    if (action === "listMagazines") {
      const { data, error } = await supabase
        .from("magazines")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      return json({ magazines: data || [] });
    }

    if (action === "createMagazine") {
      const title = typeof body?.title === "string" ? body.title.trim() : "";
      const description = typeof body?.description === "string" ? body.description.trim() : "";
      const coverUrl = typeof body?.coverUrl === "string" && body.coverUrl.trim() ? body.coverUrl.trim() : null;

      if (!fileUrl) {
        return json({ error: "fileUrl is required" }, 400);
      }

      if (title.length > 200 || description.length > 2000) {
        return json({ error: "Input is too long" }, 400);
      }

      const { data: createdMagazine, error: createError } = await supabase
        .from("magazines")
        .insert({
          title: title || "Magazine",
          description: description || null,
          file_url: fileUrl,
          cover_url: coverUrl,
          is_active: true,
          extraction_status: "pending",
        })
        .select("*")
        .single();

      if (createError) throw createError;

      return json({ success: true, magazine: createdMagazine });
    }

    if (!magazineId) {
      return json({ error: "magazineId is required" }, 400);
    }

    if (action === "getMagazine") {
      const { data, error } = await supabase
        .from("magazines")
        .select("*")
        .eq("id", magazineId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return json({ error: "Magazine not found" }, 404);

      return json({ magazine: data });
    }

    if (action === "toggleActive") {
      const isActive = typeof body?.isActive === "boolean" ? body.isActive : null;
      if (isActive === null) {
        return json({ error: "isActive must be boolean" }, 400);
      }

      const { data, error } = await supabase
        .from("magazines")
        .update({ is_active: isActive })
        .eq("id", magazineId)
        .select("*")
        .single();

      if (error) throw error;

      return json({ success: true, magazine: data });
    }

    if (action === "deleteMagazine") {
      const { error: deleteProductsError } = await supabase
        .from("magazine_products")
        .delete()
        .eq("magazine_id", magazineId);

      if (deleteProductsError) throw deleteProductsError;

      const { error: deleteMagazineError } = await supabase
        .from("magazines")
        .delete()
        .eq("id", magazineId);

      if (deleteMagazineError) throw deleteMagazineError;

      return json({ success: true });
    }

    const skippedPages = await fetchSkippedPages(supabase, magazineId);

    if (action === "getOverview") {
      if (!fileUrl) return json({ error: "fileUrl is required" }, 400);
      const totalPages = await resolvePdfPageCount(fileUrl);
      const pageNumbers = await fetchAllPageNumbers(supabase, magazineId);
      return json({ overview: buildOverview(totalPages, pageNumbers, skippedPages) });
    }

    if (action === "skipPage" || action === "unskipPage") {
      const pageNum = Number(body?.pageNumber);
      if (!Number.isInteger(pageNum) || pageNum < 1) {
        return json({ error: "pageNumber must be a valid page number" }, 400);
      }

      let updatedSkipped: number[];
      if (action === "skipPage") {
        updatedSkipped = [...new Set([...skippedPages, pageNum])].sort((a, b) => a - b);
      } else {
        updatedSkipped = skippedPages.filter((p) => p !== pageNum);
      }

      // Also delete any extracted data for skipped page
      if (action === "skipPage") {
        await supabase
          .from("magazine_products")
          .delete()
          .eq("magazine_id", magazineId)
          .eq("page_number", pageNum);
      }

      const { error: updateErr } = await supabase
        .from("magazines")
        .update({ skipped_pages: updatedSkipped })
        .eq("id", magazineId);

      if (updateErr) throw updateErr;

      if (!fileUrl) return json({ success: true, skipped_pages: updatedSkipped });

      const totalPages = await resolvePdfPageCount(fileUrl);
      const pageNumbers = await fetchAllPageNumbers(supabase, magazineId);
      const overview = buildOverview(totalPages, pageNumbers, updatedSkipped);

      return json({ success: true, overview });
    }

    if (action === "deletePages") {
      if (!fileUrl) return json({ error: "fileUrl is required" }, 400);
      const rawFromPage = Number(body?.fromPage);
      const rawToPage = Number(body?.toPage);

      if (!Number.isInteger(rawFromPage) || !Number.isInteger(rawToPage) || rawFromPage < 1 || rawToPage < 1) {
        return json({ error: "fromPage and toPage must be valid page numbers" }, 400);
      }

      const fromPage = Math.min(rawFromPage, rawToPage);
      const toPage = Math.max(rawFromPage, rawToPage);

      const { error: deleteError } = await supabase
        .from("magazine_products")
        .delete()
        .eq("magazine_id", magazineId)
        .gte("page_number", fromPage)
        .lte("page_number", toPage);

      if (deleteError) throw deleteError;

      const totalPages = await resolvePdfPageCount(fileUrl);
      const pageNumbers = await fetchAllPageNumbers(supabase, magazineId);
      const overview = buildOverview(totalPages, pageNumbers, skippedPages);

      const nextStatus = overview.extracted_pages.length === 0
        ? "pending"
        : overview.missing_pages.length === 0
          ? "done"
          : "partial";

      const { error: magazineError } = await supabase
        .from("magazines")
        .update({ extraction_status: nextStatus })
        .eq("id", magazineId);

      if (magazineError) throw magazineError;

      return json({ success: true, overview });
    }

    return json({ error: "Invalid action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("magazine-extraction-admin:", message);
    return json({ error: message }, 500);
  }
});