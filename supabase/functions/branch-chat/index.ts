// @ts-ignore Deno built-in serve
const serve = Deno.serve;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ══════════════════════════════════════════════════════════════
//  Types
// ══════════════════════════════════════════════════════════════

type BranchRow = {
  branch?: string | null;
  region?: string | null;
  neighborhood?: string | null;
  governorate?: string | null;
  delivery_times?: unknown;
  search_text_normalized?: string | null;
};

// ══════════════════════════════════════════════════════════════
//  1) Normalization
// ══════════════════════════════════════════════════════════════

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ء/g, "")
    .replace(/[()[\]{}|/\\,:;.!?؟،"'`~@#$%^&*+=<>_\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ══════════════════════════════════════════════════════════════
//  2) Stop words & query cleaning
// ══════════════════════════════════════════════════════════════

const STOP_WORDS = new Set([
  "في", "من", "على", "ايه", "اي", "هل", "ما", "مع", "عن",
  "الي", "الى", "دي", "ده", "دا", "كل", "يا", "لو", "مش",
  "لا", "هو", "هي", "اللي", "بس", "كده", "ازاي", "فين",
  "ليه", "امتى", "بتاع", "بتاعت", "عايز", "عايزه", "ممكن",
  "طب", "كام", "وايه", "يعني", "انا", "انت", "احنا",
  "تبع", "تابع", "انهي", "مواعيد", "توصيل", "بنوصل",
  "بيوصل", "بتوصلوا", "التوصيل", "فرع", "منطقه", "منطقة",
]);

const QUESTION_PATTERNS: RegExp[] = [
  /تبع\s*(انهي|اي|أي|أنهي)\s*(فرع|منطقه|منطقة)?/g,
  /تابع\s*(انهي|اي|أي|أنهي)\s*(فرع|منطقه|منطقة)?/g,
  /(من|في|على)\s*(انهي|اي|أي|أنهي)\s*(فرع|منطقه|منطقة)?/g,
  /(مواعيد|ميعاد)\s*(التوصيل|توصيل)?\s*(في|فى|ل|لـ)?/g,
  /(بنوصل|بتوصلوا|بيوصل|بتوصل)\s*(في|فى|ل|لـ)?/g,
  /التوصيل\s*(في|فى|ل|لـ|من|الى)?/g,
  /(?<!\S)(فرع|منطقه|منطقة|حي)(?=\s|$)\s*/g,
  /(من\s*كام\s*ل\s*كام)/g,
  /[\?؟]/g,
];

function extractLocation(question: string): string {
  let cleaned = normalize(question);
  for (const p of QUESTION_PATTERNS) {
    cleaned = cleaned.replace(p, " ");
  }
  const tokens = cleaned.split(/\s+/).filter(t => t.length >= 2 || /^\d+$/.test(t));
  const meaningful = tokens.filter(t => !STOP_WORDS.has(t));
  return (meaningful.length > 0 ? meaningful : tokens.filter(t => t.length >= 2)).join(" ");
}

// ══════════════════════════════════════════════════════════════
//  3) Transliteration groups
// ══════════════════════════════════════════════════════════════

const TRANSLITERATION_GROUPS: string[][] = [
  ["مونتن", "ماونتن", "مونتين", "ماونتين"],
  ["هايد", "هايت"],
  ["بارك", "بارق"],
  ["فيو", "فيوو"],
  ["سيتي", "ستي"],
  ["ديستركت", "دستركت"],
  ["واتر", "ووتر"],
  ["واي", "وي"],
  ["كمبوند", "كمباوند", "كومباوند"],
];

const TRANSLIT_MAP = new Map<string, string[]>();
for (const g of TRANSLITERATION_GROUPS) {
  for (const w of g) TRANSLIT_MAP.set(w, g);
}

function expandVariants(phrase: string): string[] {
  const tokens = phrase.split(/\s+/);
  const variants = new Set<string>();
  variants.add(phrase);
  for (let i = 0; i < tokens.length; i++) {
    const group = TRANSLIT_MAP.get(tokens[i]);
    if (group) {
      for (const alt of group) {
        if (alt !== tokens[i]) {
          const copy = [...tokens];
          copy[i] = alt;
          variants.add(copy.join(" "));
        }
      }
    }
  }
  return Array.from(variants);
}

// ══════════════════════════════════════════════════════════════
//  4) Spelling corrections (manual, confident only)
// ══════════════════════════════════════════════════════════════

const SPELLING_CORRECTIONS: Record<string, string> = {
  "اشارع": "شارع",
  "كباموند": "كمبوند",
  "كمباند": "كمبوند",
  "عرايي": "عرابي",
  "عربي": "عرابي",
  "حدايق": "حدائق",
  "مدينه نصر": "مدينة نصر",
  "مدينه": "مدينة", // generic correction for ة vs ه when written by user
  "المعادى": "المعادي",
  "الشورق": "الشروق",
  "الشيخزايد": "الشيخ زايد",
  "زيد": "زايد",
  "التجمه": "التجمع",
  "هايدبارك": "هايد بارك",
  "مونتنفيو": "مونتن فيو",
  "ماونتنفيو": "ماونتن فيو",
  "ستيستارز": "سيتي ستارز",
  "سيتيستارز": "سيتي ستارز",
};

function trySpellingCorrection(phrase: string): { corrected: string; original: string } | null {
  const normPhrase = normalize(phrase);
  // Try full phrase correction first
  if (SPELLING_CORRECTIONS[normPhrase]) {
    return { corrected: SPELLING_CORRECTIONS[normPhrase], original: phrase };
  }
  // Try per-token correction
  const tokens = normPhrase.split(/\s+/);
  let changed = false;
  const corrected = tokens.map(t => {
    if (SPELLING_CORRECTIONS[t]) { changed = true; return SPELLING_CORRECTIONS[t]; }
    return t;
  });
  if (changed) return { corrected: corrected.join(" "), original: phrase };
  return null;
}

// ══════════════════════════════════════════════════════════════
//  5) Fuzzy matching (Levenshtein)
// ══════════════════════════════════════════════════════════════

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

// ══════════════════════════════════════════════════════════════
//  6) Core search logic — classify & match
// ══════════════════════════════════════════════════════════════

interface SearchResult {
  rows: BranchRow[];
  matchField: "neighborhood" | "region" | "branch";
  correctionUsed?: string;
}

/**
 * Search rows by checking if the query matches a حى, منطقة, or فرع.
 * Priority: حى first, then منطقة, then فرع.
 * Uses exact containment first, then transliteration variants, then fuzzy.
 */
function searchRows(allRows: BranchRow[], query: string): SearchResult | null {
  const normQuery = normalize(query);
  if (!normQuery || normQuery.length < 2) return null;

  const allVariants = expandVariants(normQuery);

  // ══ CLASSIFICATION: First determine if query is an exact حى, منطقة, or فرع value ══

  // Build unique sets of normalized field values
  const uniqueRegions = new Set<string>();
  const uniqueBranches = new Set<string>();
  const uniqueNeighborhoods = new Set<string>();
  for (const r of allRows) {
    if (r.region) uniqueRegions.add(normalize(r.region));
    if (r.branch) uniqueBranches.add(normalize(r.branch));
    if (r.neighborhood) uniqueNeighborhoods.add(normalize(r.neighborhood));
  }

  // Check if query exactly matches a منطقة or فرع value
  // This takes priority to avoid partial حى matches stealing region/branch queries
  const isExactRegion = allVariants.some(v => uniqueRegions.has(v));
  const isExactBranch = allVariants.some(v => uniqueBranches.has(v));
  const isExactNeighborhood = allVariants.some(v => uniqueNeighborhoods.has(v));

  // If it's an exact neighborhood match, use substring to catch all related neighborhoods
  // e.g. "دار مصر" should match "دار مصر", "دار مصر القرنفل", "دار مصر ال 70", etc.
  if (isExactNeighborhood) {
    for (const variant of allVariants) {
      const nhMatches = allRows.filter(r => {
        const nh = normalize(r.neighborhood || "");
        return nh.includes(variant);
      });
      if (nhMatches.length > 0) {
        console.log(`[Search] حى match (exact+substring) for "${variant}": ${nhMatches.length} rows`);
        return { rows: nhMatches, matchField: "neighborhood" };
      }
    }
  }

  // If it's an exact region match, return as region
  if (isExactRegion) {
    for (const variant of allVariants) {
      const rgMatches = allRows.filter(r => normalize(r.region || "") === variant);
      if (rgMatches.length > 0) {
        console.log(`[Search] Exact منطقة match for "${variant}": ${rgMatches.length} rows`);
        return { rows: rgMatches, matchField: "region" };
      }
    }
  }

  // If it's an exact branch match, return as branch
  if (isExactBranch) {
    for (const variant of allVariants) {
      const brMatches = allRows.filter(r => normalize(r.branch || "") === variant);
      if (brMatches.length > 0) {
        console.log(`[Search] Exact فرع match for "${variant}": ${brMatches.length} rows`);
        return { rows: brMatches, matchField: "branch" };
      }
    }
  }

  // ══ SUBSTRING SEARCH: Query is not an exact value — search by containment ══

  // ── STEP 1: Substring match in حى (neighborhood) — shows ALL results ──
  for (const variant of allVariants) {
    const nhMatches = allRows.filter(r => {
      const nh = normalize(r.neighborhood || "");
      return nh.includes(variant);
    });
    if (nhMatches.length > 0) {
      console.log(`[Search] حى substring match for "${variant}": ${nhMatches.length} rows`);
      return { rows: nhMatches, matchField: "neighborhood" };
    }
  }

  // ── STEP 2: Substring match in منطقة (region) ──
  for (const variant of allVariants) {
    const rgMatches = allRows.filter(r => {
      const rg = normalize(r.region || "");
      return rg.includes(variant);
    });
    if (rgMatches.length > 0) {
      console.log(`[Search] منطقة substring match for "${variant}": ${rgMatches.length} rows`);
      return { rows: rgMatches, matchField: "region" };
    }
  }

  // ── STEP 3: Substring match in فرع (branch) ──
  for (const variant of allVariants) {
    const brMatches = allRows.filter(r => {
      const br = normalize(r.branch || "");
      return br.includes(variant);
    });
    if (brMatches.length > 0) {
      console.log(`[Search] فرع substring match for "${variant}": ${brMatches.length} rows`);
      return { rows: brMatches, matchField: "branch" };
    }
  }

  // ── STEP 4: Multi-token search — all tokens must appear in same حى field ──
  const tokens = normQuery.split(/\s+/).filter(t => t.length >= 2 || /^\d+$/.test(t));
  if (tokens.length >= 2) {
    // Expand each token with transliteration variants
    const tokenVariantSets = tokens.map(t => {
      const group = TRANSLIT_MAP.get(t);
      return group ? [...new Set([t, ...group])] : [t];
    });

    // Check حى: all tokens (with variants) must appear
    const nhMatches = allRows.filter(r => {
      const nh = normalize(r.neighborhood || "");
      return tokenVariantSets.every(variants => variants.some(v => nh.includes(v)));
    });
    if (nhMatches.length > 0) {
      console.log(`[Search] Multi-token حى match: ${nhMatches.length} rows`);
      return { rows: nhMatches, matchField: "neighborhood" };
    }

    // Check منطقة
    const rgMatches = allRows.filter(r => {
      const rg = normalize(r.region || "");
      return tokenVariantSets.every(variants => variants.some(v => rg.includes(v)));
    });
    if (rgMatches.length > 0) {
      console.log(`[Search] Multi-token منطقة match: ${rgMatches.length} rows`);
      return { rows: rgMatches, matchField: "region" };
    }

    // Check فرع
    const brMatches = allRows.filter(r => {
      const br = normalize(r.branch || "");
      return tokenVariantSets.every(variants => variants.some(v => br.includes(v)));
    });
    if (brMatches.length > 0) {
      console.log(`[Search] Multi-token فرع match: ${brMatches.length} rows`);
      return { rows: brMatches, matchField: "branch" };
    }

    // Cross-field: some tokens in حى, some in فرع (e.g., "ماونتن فيو هايد بارك")
    const crossMatches = allRows.filter(r => {
      const nh = normalize(r.neighborhood || "");
      const br = normalize(r.branch || "");
      const combined = nh + " " + br;
      return tokenVariantSets.every(variants => variants.some(v => combined.includes(v)));
    });
    if (crossMatches.length > 0) {
      console.log(`[Search] Cross-field (حى+فرع) match: ${crossMatches.length} rows`);
      return { rows: crossMatches, matchField: "neighborhood" };
    }
  }

  // ── STEP 5: Very strict fuzzy match (1 char difference, same first letter) ──
  // This catches typos like مونتن→مونتين but rejects ناصر→عامر
  const uniqueNhMap = new Map<string, string>();
  for (const r of allRows) {
    const nh = normalize(r.neighborhood || "");
    if (nh && !uniqueNhMap.has(nh)) uniqueNhMap.set(nh, r.neighborhood || "");
  }

  let bestFuzzyNh: string | null = null;
  for (const [nhNorm] of uniqueNhMap) {
    // Must start with same letter
    if (nhNorm[0] !== normQuery[0]) continue;
    // Must be similar length (±1)
    if (Math.abs(nhNorm.length - normQuery.length) > 1) continue;
    const dist = levenshtein(normQuery, nhNorm);
    if (dist === 1) {
      bestFuzzyNh = nhNorm;
      break;
    }
  }
  if (bestFuzzyNh) {
    // Use substring match to catch all related neighborhoods (e.g. "دار مصر" matches "دار مصر", "دار مصر القرنفل", etc.)
    const nhMatches = allRows.filter(r => {
      const nh = normalize(r.neighborhood || "");
      return nh.includes(bestFuzzyNh!);
    });
    if (nhMatches.length > 0) {
      console.log(`[Search] Strict fuzzy حى match (substring): "${bestFuzzyNh}" (dist=1), ${nhMatches.length} rows`);
      return { rows: nhMatches, matchField: "neighborhood" };
    }
  }

  return null;
}

// ══════════════════════════════════════════════════════════════
//  7) Answer building
// ══════════════════════════════════════════════════════════════

function extractDeliveryTimes(value: unknown): string[] {
  const rawItems = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
  const expanded = rawItems.flatMap((item) =>
    item.split(/\r?\n/).map((part) => part.trim()).filter(Boolean)
  );
  const cleaned = expanded
    .map((item) => item.replace(/^ميعاد التوصيل\s*\d+\s*[:\-]?\s*/i, "").trim())
    .filter((item) => {
      const ni = normalize(item);
      return ni.length > 0 && !ni.startsWith("خدمه التوصيل متاحه");
    });
  const unique: string[] = [];
  for (const item of cleaned) {
    if (!unique.includes(item)) unique.push(item);
  }
  return unique.length > 0 ? unique : rawItems.map(i => i.trim()).filter(Boolean);
}

function esc(value: unknown): string {
  const text = typeof value === "string" ? value : value == null ? "" : String(value);
  const cleaned = text.trim().replace(/\r?\n/g, "<br/>").replace(/\|/g, "\\|");
  return cleaned || "—";
}

function buildResultTable(row: BranchRow): string {
  const times = extractDeliveryTimes(row.delivery_times);
  const maxSlots = Math.max(times.length, 1);
  const lines: string[] = [];
  lines.push(`| الفرع | المنطقة | الحي |`);
  lines.push(`|-------|---------|------|`);
  lines.push(`| ${esc(row.branch)} | ${esc(row.region)} | ${esc(row.neighborhood)} |`);
  lines.push(`| | |`);
  lines.push(`|---|---|`);
  for (let i = 0; i < maxSlots; i++) {
    lines.push(`| ميعاد التوصيل ${i + 1} | ${esc(times[i] || "—")} |`);
  }
  return lines.join("\n");
}

function buildUnifiedTable(rows: BranchRow[]): string {
  const hasDelivery = rows.some(r => {
    const times = extractDeliveryTimes(r.delivery_times);
    return times.length > 0 && times.some(t => t !== "—");
  });

  const lines: string[] = [];
  if (hasDelivery) {
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      const times = extractDeliveryTimes(r.delivery_times);
      // Info table
      lines.push(`| الفرع | المنطقة | الحي |`);
      lines.push(`|-------|---------|------|`);
      lines.push(`| ${esc(r.branch)} | ${esc(r.region)} | ${esc(r.neighborhood)} |`);
      // Delivery times table
      if (times.length > 0 && times.some(t => t !== "—")) {
        lines.push(`| | |`);
        lines.push(`|---|---|`);
        for (let i = 0; i < times.length; i++) {
          lines.push(`| ميعاد التوصيل ${i + 1} | ${esc(times[i])} |`);
        }
      } else {
        lines.push(`| مواعيد التوصيل | — |`);
        lines.push(`|---|---|`);
      }
      // Separator between results
      if (idx < rows.length - 1) {
        lines.push("---");
      }
    }
  } else {
    lines.push(`| الفرع | المنطقة | الحي |`);
    lines.push(`|-------|---------|------|`);
    for (const r of rows) {
      lines.push(`| ${esc(r.branch)} | ${esc(r.region)} | ${esc(r.neighborhood)} |`);
    }
  }
  return lines.join("\n");
}

function buildAnswer(
  result: SearchResult | null,
  question: string,
  allBranches: string[],
  correctionNote?: string,
): string {
  if (!result || result.rows.length === 0) {
    return `لم أجد حي أو منطقة أو فرع بهذا الاسم. برجاء التأكد من الاسم وكتابته بشكل أوضح.`;
  }

  const { rows, matchField } = result;
  const prefix = correctionNote ? correctionNote + "\n\n" : "";

  // ── If match is حى → show ALL results (rule 2) ──
  if (matchField === "neighborhood") {
    if (rows.length === 1) {
      return prefix + buildResultTable(rows[0]);
    }
    return prefix + `تم العثور على **${rows.length}** نتائج:\n\n${buildUnifiedTable(rows)}`;
  }

  // ── If match is منطقة or فرع → apply count rule (rule 3) ──
  if (rows.length <= 3) {
    if (rows.length === 1) {
      return prefix + buildResultTable(rows[0]);
    }
    return prefix + `تم العثور على **${rows.length}** نتائج:\n\n${buildUnifiedTable(rows)}`;
  }

  // More than 3 results for منطقة/فرع → ask to specify حى
  const fieldLabel = matchField === "region" ? (rows[0].region || question) : (rows[0].branch || question);
  return prefix + `يوجد أكثر من نتيجة تابعة لـ "${fieldLabel}". برجاء تحديد اسم الحى للحصول على النتيجة الدقيقة.`;
}

// ══════════════════════════════════════════════════════════════
//  8) Off-topic detection
// ══════════════════════════════════════════════════════════════

function detectOffTopic(question: string): string | null {
  const norm = normalize(question);

  const onTopicPatterns = [
    /تبع|تابع/, /فرع|فروع/, /منطق[هة]/, /حي\b/, /توصيل|مواعيد|ميعاد/,
    /بنوصل|بيوصل|بتوصلوا|بتوصل/, /شارع|طريق|ميدان/,
    /كمبوند|مدين[هة]|حدائق/, /محافظ[هة]/, /زون|zone/, /بيتبع|بتتبع/,
    /انهي|أنهي/, /اقرب|أقرب/,
  ];
  if (onTopicPatterns.some(p => p.test(norm))) return null;

  const offTopicPatterns = [
    /سعر|اسعار|بكام|تمن|ثمن/, /انواع|نوع|عندكم|متوفر|موجود/,
    /عرض|عروض|خصم|تخفيض/, /طلب|اطلب|اوردر|order/,
    /شكو[يى]|مشكل[هة]|رقم خدم[هة]/, /رجوع|مرتجع|استبدال|استرجاع/,
    /دفع|فيزا|كاش|visa|payment/, /كاترينج|catering/,
    /هوت فود|hot food|بيتزا|pizza/, /سوشي|sushi/,
    /انستا ?شوب|instashop/, /ايه .*(عندكم|بتاعكم|بتقدموا)/,
    /ازاي (اطلب|اعمل|اشتري)/, /مين|رقم|تليفون|موبايل/,
    /شغل|وظيف[هة]|توظيف|career/,
  ];

  if (offTopicPatterns.some(p => p.test(norm))) {
    return OFF_TOPIC_MSG;
  }

  const tokens = norm.split(/\s+/).filter(t => !STOP_WORDS.has(t) && t.length >= 2);
  if (tokens.length <= 4 && tokens.length >= 1) return null;
  return OFF_TOPIC_MSG;
}

const OFF_TOPIC_MSG = `⚠️ الشات ده مخصص للأسئلة عن **العناوين والمناطق ومواعيد التوصيل** فقط.\n\nلو عندك سؤال تاني (عن المنتجات، الأسعار، الخدمات، أو أي حاجة تانية)، استخدم **شات "اسألني"** من الصفحة الرئيسية. 🏠`;

// ══════════════════════════════════════════════════════════════
//  9) Main Handler
// ══════════════════════════════════════════════════════════════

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

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { question, session_id, sessionToken } = await req.json();
    if (!question) throw new Error("question is required");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // ── Verify JWT & resolve identity ──
    let employee_name: string | null = null;
    let employee_code: string | null = null;
    if (sessionToken) {
      try {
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
      } catch { /* ignore */ }
    } else {
      return new Response(
        JSON.stringify({ error: "Authentication required" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Load all branch data ──
    let allRows: BranchRow[] = [];
    let from = 0;
    const PAGE_SIZE = 1000;
    while (true) {
      const { data: batch, error } = await supabase
        .from("branch_regions")
        .select("*")
        .range(from, from + PAGE_SIZE - 1);
      if (error) { console.error("DB error:", error); break; }
      if (!batch || batch.length === 0) break;
      allRows = allRows.concat(batch as BranchRow[]);
      if (batch.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
    console.log(`Loaded ${allRows.length} branch rows`);

    // Helper to store messages and return response
    const respond = async (answer: string, sid: string | null) => {
      let activeSessionId = sid;
      try {
        if (!activeSessionId) {
          const { data: s } = await supabase
            .from("branch_chat_sessions")
            .insert({ employee_name, employee_code })
            .select("id")
            .single();
          if (s) activeSessionId = s.id;
        }
        if (activeSessionId) {
          const now = new Date();
          const assistantTime = new Date(now.getTime() + 1000); // 1s later to ensure correct ordering
          await supabase.from("branch_chat_messages").insert([
            { session_id: activeSessionId, role: "user", content: question, created_at: now.toISOString() },
            { session_id: activeSessionId, role: "assistant", content: answer, created_at: assistantTime.toISOString() },
          ]);
        }
      } catch (e) { console.error("Failed to store messages:", e); }
      return new Response(
        JSON.stringify({ answer, session_id: activeSessionId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    };

    // ── Off-topic check ──
    const offTopic = detectOffTopic(question);
    if (offTopic) return respond(offTopic, session_id);

    // ── Extract location phrase ──
    const location = extractLocation(question);
    console.log(`[Search] question="${question}" → location="${location}"`);

    if (!location || location.length < 2) {
      return respond("برجاء كتابة اسم الحى أو المنطقة أو الفرع.", session_id);
    }

    const uniqueBranches = Array.from(new Set(allRows.map(r => r.branch).filter(Boolean) as string[]));

    // ── STEP A: Direct search ──
    let result = searchRows(allRows, location);
    if (result) {
      const answer = buildAnswer(result, question, uniqueBranches);
      return respond(answer, session_id);
    }

    // ── STEP B: Try spelling correction ──
    const correction = trySpellingCorrection(location);
    if (correction) {
      console.log(`[Search] Spelling correction: "${location}" → "${correction.corrected}"`);
      result = searchRows(allRows, correction.corrected);
      if (result) {
        const note = `لا يوجد لدينا اسم "${correction.original}"، لكن إذا كنت تقصد "${correction.corrected}" فهذه هي النتيجة:`;
        const answer = buildAnswer(result, question, uniqueBranches, note);
        return respond(answer, session_id);
      }
    }

    // ── STEP C: AI-powered name correction ──
    try {
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      if (LOVABLE_API_KEY) {
        // Build unique lists of neighborhoods, regions, branches
        const uniqueNh = Array.from(new Set(allRows.map(r => r.neighborhood).filter(Boolean) as string[]));
        const uniqueRg = Array.from(new Set(allRows.map(r => r.region).filter(Boolean) as string[]));

        const namesList = [
          ...uniqueNh.map(n => `حي: ${n}`),
          ...uniqueRg.map(r => `منطقة: ${r}`),
          ...uniqueBranches.map(b => `فرع: ${b}`),
        ].join("\n");

        const aiPrompt = `أنت مساعد متخصص في تصحيح أسماء الأحياء والمناطق والفروع المصرية.

المستخدم كتب: "${location}"

هذه قائمة بكل الأسماء الموجودة في قاعدة البيانات:
${namesList}

مهمتك:
1. حدد أقرب اسم مطابق من القائمة أعلاه لما كتبه المستخدم
2. ضع في اعتبارك اختلافات النطق والكتابة (مثل هيلبوليس = هليوبوليس، مونت فيو = ماونتن فيو)
3. ضع في اعتبارك الأخطاء الإملائية البسيطة والحروف المقلوبة
4. لا تخمن إذا لم يكن هناك تشابه واضح

أجب بسطر واحد فقط بالشكل التالي:
- إذا وجدت تطابق: اكتب الاسم الصحيح كما هو بالضبط من القائمة (بدون أي كلام إضافي)
- إذا لم تجد: اكتب كلمة "NONE" فقط`;

        console.log(`[AI] Requesting name correction for: "${location}"`);
        const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash-lite",
            messages: [
              { role: "user", content: aiPrompt },
            ],
          }),
        });

        if (aiResponse.ok) {
          const aiData = await aiResponse.json();
          const aiSuggestion = (aiData.choices?.[0]?.message?.content || "").trim();
          console.log(`[AI] Suggestion: "${aiSuggestion}"`);

          if (aiSuggestion && aiSuggestion !== "NONE" && !aiSuggestion.includes("NONE")) {
            // Clean AI response - extract just the name
            const cleanSuggestion = aiSuggestion.replace(/^(حي|منطقة|فرع):\s*/i, "").trim();
            
            // Try broader search first: strip trailing numbers to get all related results
            // e.g. "ماونتن فيو 3" → search "ماونتن فيو" to get ALL ماونتن فيو neighborhoods
            const baseName = cleanSuggestion.replace(/\s*\d+\s*$/, "").trim();
            let broadResult: SearchResult | null = null;
            if (baseName && baseName !== cleanSuggestion && baseName.length >= 2) {
              broadResult = searchRows(allRows, baseName);
              console.log(`[AI] Broad search for "${baseName}": ${broadResult?.rows.length || 0} rows`);
            }

            // Use broad results if found multiple, otherwise use exact AI suggestion
            if (broadResult && broadResult.rows.length > 1) {
              const note = `لم أجد "${location}" ولكن وجدت نتائج "${baseName}":`;
              const answer = buildAnswer(broadResult, question, uniqueBranches, note);
              return respond(answer, session_id);
            }

            result = searchRows(allRows, cleanSuggestion);
            if (result && result.rows.length > 0) {
              const note = `لم أجد "${location}" ولكن وجدت "${cleanSuggestion}":`;
              const answer = buildAnswer(result, question, uniqueBranches, note);
              return respond(answer, session_id);
            }
          }
        } else {
          console.error(`[AI] Gateway error: ${aiResponse.status}`);
        }
      }
    } catch (aiErr) {
      console.error("[AI] Name correction failed:", aiErr);
      // Fall through to no-match response
    }

    // ── STEP D: No match ──
    const answer = buildAnswer(null, question, uniqueBranches);
    return respond(answer, session_id);

  } catch (e) {
    console.error("branch-chat error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
