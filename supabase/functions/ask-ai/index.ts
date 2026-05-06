// @ts-ignore Deno built-in serve
const serve = Deno.serve;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ══════════════════════════════════════════════════════════════
//  CORS & Infrastructure
// ══════════════════════════════════════════════════════════════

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

// ── JWT Helpers ──────────────────────────────────────────────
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

const DB_REQUEST_TIMEOUT_MS = 10_000;
const AI_REQUEST_TIMEOUT_MS = 25_000;

async function fetchWithTimeout(input: string | URL | Request, init: RequestInit = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DB_REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function isUuid(v: unknown): v is string {
  if (typeof v !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

function formatCairoDateTime(d: Date) {
  const date = d.toLocaleDateString("ar-EG", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "Africa/Cairo" });
  const time = d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Africa/Cairo" });
  return { date, time };
}

// ══════════════════════════════════════════════════════════════
//  Text Normalization & Typo Correction
// ══════════════════════════════════════════════════════════════

function normalizeText(input: string) {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

const SPELL_VOCAB: string[] = [
  "فوتشر", "فاوتشر", "قسيمه", "كوبون", "قسائم",
  "نقاط", "استبدال", "بنك", "بنوك",
  "فاتوره", "ضريبيه", "الكترونيه",
  "توصيل", "دليفري", "شحن",
  "فرع", "فروع",
  "هوت فود", "ماكولات", "وجبات",
  "كرتون", "كرتونه", "كراتين",
  "مرتجع", "استرجاع", "ارجاع",
  "اكسبريس",
  "رمضان", "ياميش", "قاميش",
  "طلب", "اوردر",
  "شكوى", "شكاوي",
  "مواعيد", "ميعاد",
  "لحوم", "لحمه", "فراخ", "دجاج", "دواجن", "بيتزا", "سوشي", "مخبوزات",
  "طاووق", "طاوق", "بانيه", "بانية", "فاهيتا", "فهيتا", "تندوري", "تاندورى", "شاورما", "شاورمه",
  "تتبيله", "تتبيلات", "تتبيلة", "متبل", "متبله", "صدور", "اوراك", "دبوس", "روستو", "الروستو", "مفروم", "التربيانكو", "تربيانكو", "الزياني", "الزيانى", "فلتو", "فيلتو", "فليتو",
  "اونلاين", "كاشير", "انستاباي",
  "منسيات", "تيكت", "انترفال",
  "استفسار", "استعلام", "زياره", "توفر", "فلاير",
  "سلطه", "سلطات", "سلاطه",
  "ساندوتش", "ساندوتشات", "ساندويتش", "ساندويتشات", "سندوتشات", "سندويتشات", "ساندوشات",
];
const SPELL_VOCAB_NORMALIZED = SPELL_VOCAB.map(normalizeText);

function levenshteinDistance(a: string, b: string): number {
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

function autoCorrectTypos(normalized: string): string {
  const words = normalized.split(/\s+/);
  const corrected = words.map((w) => {
    if (w.length < 3) return w;
    if (SPELL_VOCAB_NORMALIZED.includes(w)) return w;
    let bestWord: string | null = null;
    let bestDist = Infinity;
    for (const vocabWord of SPELL_VOCAB_NORMALIZED) {
      if (Math.abs(vocabWord.length - w.length) > 2) continue;
      const dist = levenshteinDistance(w, vocabWord);
      const maxDist = w.length <= 5 ? 1 : 2;
      if (dist > 0 && dist <= maxDist && dist < bestDist) {
        bestDist = dist;
        bestWord = vocabWord;
        if (dist === 1) break;
      }
    }
    return bestWord ?? w;
  });
  return corrected.join(" ");
}

function stripArabicPrefix(token: string): string {
  const t = normalizeText(token);
  const prefixes = ["ال", "وال", "بال", "كال", "فال", "لل"];
  for (const p of prefixes) {
    if (t.startsWith(p) && t.length > p.length + 2) return t.slice(p.length);
  }
  return t;
}

function extractTokens(input: string) {
  const n = autoCorrectTypos(normalizeText(input));
  const raw = n.match(/[\p{L}\p{N}]+/gu) ?? [];
  const stop = new Set(["ايه", "اي", "ازاي", "ازاى", "ليه", "متي", "امتي", "امتى", "فين", "في", "على", "من", "الى", "إلى", "عن", "هل", "هو", "هي", "ده", "دي", "دى", "بتاع", "بتاعة", "ال", "اللي", "اللى", "عايز", "عاوز", "محتاج", "ممكن", "لو", "يعني", "كده", "بس", "وبعدين", "ينفع", "هينفع", "نقدر", "واحد", "واحده", "ناخد", "ناكل", "نعمل", "نحط", "نجيب"]);
  return raw.map(stripArabicPrefix).filter((t) => t.length >= 3 && !stop.has(t));
}

// ══════════════════════════════════════════════════════════════
//  Synonym Map
// ══════════════════════════════════════════════════════════════

const SYNONYM_MAP: Record<string, string[]> = {
  // ── Hot Food ──
  "هوت فود": ["ماكولات جاهزه", "وجبات ساخنه", "وجبات جاهزه", "اكل جاهز", "اكل ساخن", "اكلات جاهزه", "ماكولات ساخنه", "ready meals", "hot food", "هوت فوود"],
  "هوت فوود": ["هوت فود", "ماكولات جاهزه", "وجبات ساخنه", "وجبات جاهزه", "اكل جاهز", "اكلات جاهزه", "ماكولات ساخنه", "hot food"],
  "وجبات ساخنه": ["هوت فود", "ماكولات جاهزه", "وجبات جاهزه", "اكل جاهز", "اكلات جاهزه", "ماكولات ساخنه", "hot food"],
  "وجبات جاهزه": ["هوت فود", "ماكولات جاهزه", "وجبات ساخنه", "اكل جاهز", "اكلات جاهزه", "ماكولات ساخنه", "hot food"],
  "ماكولات جاهزه": ["هوت فود", "وجبات ساخنه", "وجبات جاهزه", "اكل جاهز", "اكلات جاهزه", "ماكولات ساخنه", "hot food"],
  "اكل جاهز": ["هوت فود", "ماكولات جاهزه", "وجبات ساخنه", "وجبات جاهزه", "اكلات جاهزه", "ماكولات ساخنه", "hot food"],
  "اكلات جاهزه": ["هوت فود", "ماكولات جاهزه", "وجبات ساخنه", "وجبات جاهزه", "اكل جاهز", "ماكولات ساخنه", "hot food"],
  "ماكولات ساخنه": ["هوت فود", "ماكولات جاهزه", "وجبات ساخنه", "وجبات جاهزه", "اكل جاهز", "اكلات جاهزه", "hot food"],
  ماكولات: ["هوت فود", "وجبات ساخنه", "وجبات جاهزه", "اكل جاهز", "اكلات جاهزه", "ماكولات ساخنه"],
  // ── Meat & Poultry ──
  لحمه: ["لحوم", "لحم"],
  لحوم: ["لحمه", "لحم"],
  فراخ: ["دجاج", "دواجن", "فراخ بلدي", "chicken", "منتجات الفراخ", "منتجات الدجاج"],
  دجاج: ["فراخ", "دواجن", "chicken", "منتجات الدجاج", "منتجات الفراخ"],
  دواجن: ["فراخ", "دجاج", "chicken", "poultry"],
  طاووق: ["شيش طاووق", "tawook", "طاوق", "دجاج"],
  بانيه: ["بانيه فراخ", "بانيه دجاج", "صدور بانيه", "بانية", "pane"],
  فاهيتا: ["فاهيتا دجاج", "fajita", "فهيتا"],
  تندوري: ["تاندورى", "tandoori", "تندورى"],
  تاندورى: ["تندوري", "tandoori", "تندورى"],
  تتبيله: ["تتبيلات", "تتبيلة", "متبل", "متبله", "تتبيلات الدجاج", "تتبيلات الفراخ"],
  تتبيلات: ["تتبيله", "تتبيلة", "متبل", "متبله", "تتبيلات الدجاج"],
  متبل: ["متبله", "تتبيله", "تتبيلات", "تتبيلة"],
  متبله: ["متبل", "تتبيله", "تتبيلات"],
  صدور: ["صدور دجاج", "صدور فراخ", "بصدور"],
  بصدور: ["صدور", "صدور دجاج"],
  اوراك: ["اوراك دجاج", "وراك", "وراك فراخ"],
  دبوس: ["دبوس دجاج", "دبابيس"],
  مفروم: ["لحم مفروم", "مفرومه", "فرم", "افرم", "نفرم", "تفرم", "يتفرم"],
  فرم: ["مفروم", "لحم مفروم", "افرم", "نفرم", "تفرم"],
  افرم: ["مفروم", "فرم", "تفرم", "لحم مفروم"],
  موزه: ["الموزه", "موزة", "لحوم", "قطعيات"],
  الموزه: ["موزه", "موزة", "لحوم", "قطعيات"],
  كبده: ["كبدة", "كبده ضاني", "كبده بتلو", "كبدة ضاني"],
  كبدة: ["كبده", "كبده ضاني", "كبده بتلو"],
  روستو: ["الروستو", "عرق الروستو", "عرق رستو", "لحمة باردة", "بيكاتا"],
  الروستو: ["روستو", "عرق الروستو", "لحمة باردة", "بيكاتا"],
  التربيانكو: ["تربيانكو", "التريبيانكو", "الزياني", "الزيانى", "روستو"],
  تربيانكو: ["التربيانكو", "التريبيانكو", "الزياني", "روستو"],
  الزياني: ["الزيانى", "زياني", "زيانى", "التربيانكو", "روستو"],
  بيكاتا: ["piccata", "بيكاتا فراخ", "روستو", "عرق الروستو"],
  سكالوب: ["escalope", "اسكالوب"],
  فلتو: ["فيلتو", "فليتو", "عرق فيليه", "عرق فلتو", "لحوم", "قطعيات"],
  فيلتو: ["فلتو", "فليتو", "عرق فيليه", "عرق فلتو", "لحوم", "قطعيات"],
  فليتو: ["فلتو", "فيلتو", "عرق فيليه", "عرق فلتو", "لحوم", "قطعيات"],
  // ── Fish & Seafood ──
  سمك: ["اسماك", "سمكه", "fish", "اسماك طازجه"],
  اسماك: ["سمك", "سمكه", "fish"],
  جمبري: ["shrimp", "روبيان", "جمبرى", "gambari"],
  كاليماري: ["calamari", "حلقات كاليمارى", "سبيط"],
  سبيط: ["كاليماري", "calamari"],
  بلطي: ["سمك بلطي", "tilapia"],
  بوري: ["سمك بوري"],
  قاروص: ["سمك قاروص", "sea bass"],
  دنيس: ["سمك دنيس"],
  لوت: ["سمك لوت"],
  // ── Delivery ──
  توصيل: ["دليفري", "delivery", "شحن", "بيوصل", "توصيل اونلاين"],
  دليفري: ["توصيل", "delivery", "شحن"],
  "توصيل سريع": ["اكسبريس", "express", "ساعه واحده", "توصيل خلال ساعه"],
  اكسبريس: ["توصيل سريع", "express", "ساعه واحده", "توصيل خلال ساعه"],
  // ── Returns & Complaints ──
  مرتجع: ["استرجاع", "ارجاع", "استبدال", "مرتجعات", "رد", "return", "refund", "رد المنتج"],
  استرجاع: ["مرتجع", "ارجاع", "مرتجعات", "رد المنتج", "return", "refund"],
  ارجاع: ["مرتجع", "استرجاع", "مرتجعات", "return"],
  استبدال: ["تغيير", "تبديل", "exchange"],
  شكوى: ["شكاوي", "مشكله", "شكاوى", "complaint", "مشاكل"],
  شكاوي: ["شكوى", "شكاوى", "complaint"],
  "منتج مفقود": ["missing item", "ناقص", "مش موجود", "لم يصل", "منسي"],
  مفقود: ["ناقص", "مش موجود", "لم يصل", "missing"],
  ناقص: ["مفقود", "مش موجود", "missing", "نقص"],
  تاخير: ["تأخير", "delay", "متاخر", "اتأخر"],
  "wrong transaction": ["خطأ", "معامله خطأ", "عمليه خاطئه"],
  // ── Voucher ──
  فوتشر: ["فاوتشر", "قسيمه", "كوبون", "قسيمه شراء", "voucher", "سعودي فاوتشر"],
  فاوتشر: ["فوتشر", "قسيمه", "كوبون", "voucher", "سعودي فاوتشر"],
  قسيمه: ["فوتشر", "فاوتشر", "كوبون", "voucher", "قسيمة شراء"],
  كوبون: ["فوتشر", "فاوتشر", "قسيمه", "voucher", "coupon"],
  // ── Bank Points ──
  نقاط: ["نقط", "points", "استبدال نقاط", "نقاط البنك"],
  نقط: ["نقاط", "points"],
  "نقاط البنك": ["استبدال نقاط", "bank points", "نقاط بنك"],
  // ── Invoice ──
  فاتوره: ["فاتورة ضريبية", "tax invoice", "فاتورة الكترونية", "فاتوره ضريبيه"],
  ضريبيه: ["فاتوره ضريبيه", "tax invoice", "فاتورة ضريبية"],
  "فاتوره ضريبيه": ["tax invoice", "فاتورة الكترونية", "e-invoice"],
  "فاتوره الكترونيه": ["e-invoice", "فاتوره ضريبيه", "electronic invoice"],
  // ── OTA / Order Edit ──
  ota: ["تعديل طلب", "تعديل الطلب", "edit order", "order amendment"],
  "تعديل طلب": ["ota", "تعديل الطلب", "تغيير طلب", "اضافه على طلب"],
  "تعديل الطلب": ["ota", "تعديل طلب"],
  اضافه: ["إضافة", "add", "اضافه على الطلب"],
  // ── Digital Substitution ──
  adb: ["الاستبدال الرقمي", "استبدال رقمي", "digital substitution", "بديل رقمي"],
  "الاستبدال الرقمي": ["adb", "digital substitution", "استبدال رقمي"],
  // ── Branches ──
  فرع: ["فروع", "محل", "branch", "store", "ستور"],
  فروع: ["فرع", "محلات", "branches", "stores"],
  ستور: ["فرع", "store", "محل"],
  // ── Inquiry / Visit ──
  استفسار: ["استعلام", "سوال", "inquiry", "استفسر", "بيستفسر"],
  استعلام: ["استفسار", "سوال", "inquiry", "استعلم", "بيستعلم"],
  زياره: ["زيارة", "سيزور", "هيزور", "هيروح", "رايح", "سيذهب", "visit"],
  زيارة: ["زياره", "سيزور", "هيزور", "هيروح", "رايح", "سيذهب", "visit"],
  توفر: ["متوفر", "متاح", "موجود", "availability", "available"],
  متوفر: ["توفر", "متاح", "موجود"],
  // ── Ticket ──
  تيكت: ["ticket", "تذكره", "تيكيت", "تكت"],
  تيكيت: ["تيكت", "ticket"],
  فلاير: ["flyer", "منشور", "تيكت فلاير"],
  // ── Online / Payment ──
  اونلاين: ["online", "دفع مباشر", "دفع اونلاين", "اون لاين"],
  "اون لاين": ["اونلاين", "online"],
  انستاباي: ["instapay", "إنستاباي", "insta pay", "دفع انستاباي"],
  كاشير: ["cashier", "الكاشير", "كاشيير"],
  // ── Orders ──
  طلب: ["اوردر", "order", "طلبيه"],
  اوردر: ["طلب", "order"],
  "الغاء الطلب": ["cancel order", "كانسل", "الغاء"],
  كانسل: ["الغاء", "cancel", "الغاء الطلب"],
  // ── Products ──
  ياميش: ["قاميش", "ياميش رمضان", "مكسرات", "خشاف"],
  قاميش: ["ياميش", "ياميش رمضان"],
  كرتون: ["كرتونه", "كراتين", "كرتونة", "كرتون رمضان"],
  كرتونه: ["كرتون", "كراتين", "كرتونة"],
  كراتين: ["كرتون", "كرتونه", "كرتونة"],
  كرتونة: ["كرتون", "كرتونه", "كراتين"],
  شيباتا: ["ciabatta", "خبز شيباتا", "شيباتة"],
  بلاستيك: ["منتجات بلاستيك", "بلاستيكيه", "اكياس"],
  ورقي: ["منتجات ورقيه", "ورق", "مناديل"],
  "سريعه التحضير": ["ready to cook", "جاهزه للطبخ", "سهله التحضير"],
  // ── Date / Expiry ──
  صلاحيه: ["تاريخ صلاحية", "expiry date", "صلاحية", "تاريخ جديد"],
  "تاريخ جديد": ["تعليق تاريخ", "كومنت تاريخ", "date comment", "صلاحيه"],
  // ── Time / Schedule ──
  مواعيد: ["ميعاد", "ساعات عمل", "بيفتح", "بيقفل", "مواعيد رمضان", "وقت"],
  ميعاد: ["مواعيد", "ساعات عمل"],
  // ── Seasonal ──
  رمضان: ["شهر رمضان", "رمضان الكريم"],
  // ── Misc ──
  نعام: ["لحم نعام", "ostrich", "نعامه"],
  سوشي: ["sushi", "سوشى"],
  "تقزح اللحوم": ["قوس قزح", "لون متغير", "iridescent"],
  "قوس قزح": ["تقزح", "تقزح اللحوم"],
  منسيات: ["حاجات العميل", "منسيات العملاء", "نسي حاجه", "منسي"],
  "زياره مدرسيه": ["زيارة مدرسية", "school visit", "رحلة مدرسية"],
  انترفال: ["interval", "فاصل", "استراحه"],
  سكريبت: ["script", "voice script", "نص المكالمه", "سكربت"],
  "دفع ذاتي": ["self checkout", "ماكينه دفع", "ماكينة الدفع الذاتي"],
  تورتينا: ["tortina", "حلويات", "تورت"],
  كشك: ["kiosk", "كشك سعودي", "سوبر ماركت كشك"],
  "شوربه سي فود": ["seafood soup", "شوربة سي فود", "شوربه بحريه"],
  // ── Salads ──
  سلطه: ["سلطات", "سلاطه", "salad", "salads", "سلطة"],
  سلطات: ["سلطه", "سلاطه", "salad", "salads", "سلطة", "انواع السلطات"],
  سلاطه: ["سلطه", "سلطات", "salad"],
  salad: ["سلطه", "سلطات", "salads"],
  salads: ["سلطه", "سلطات", "salad"],
  // ── Sandwiches ──
  ساندوتش: ["ساندوتشات", "ساندويتش", "ساندويتشات", "سندوتشات", "سندويتشات", "ساندوشات", "sandwich", "sandwiches"],
  ساندوتشات: ["ساندوتش", "ساندويتشات", "سندوتشات", "ساندوشات", "sandwich", "sandwiches", "ساندوتشات جاهزه", "ساندوتشات الثلاجه"],
  ساندويتش: ["ساندوتش", "ساندوتشات", "sandwich"],
  سندوتشات: ["ساندوتشات", "ساندويتشات", "sandwich", "sandwiches"],
  ساندوشات: ["ساندوتشات", "سندوتشات", "sandwich", "sandwiches"],
  sandwich: ["ساندوتش", "ساندوتشات", "sandwiches"],
  sandwiches: ["ساندوتش", "ساندوتشات", "sandwich"],
};

function expandWithSynonyms(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  const normalizedQuestion = tokens.join(" ");
  for (const [key, synonyms] of Object.entries(SYNONYM_MAP)) {
    const normalizedKey = normalizeText(key);
    if (normalizedQuestion.includes(normalizedKey) || tokens.some((t) => normalizeText(t) === normalizedKey)) {
      for (const syn of synonyms) {
        for (const synToken of extractTokens(syn)) {
          expanded.add(synToken);
        }
      }
    }
  }
  return Array.from(expanded);
}

// ══════════════════════════════════════════════════════════════
//  Greeting & Time Handlers (quick exits, no AI needed)
// ══════════════════════════════════════════════════════════════

function isGreeting(q: string): boolean {
  const n = normalizeText(q);
  const hasBusinessKeyword = /(استبدل|استبدال|نقاط|نقطه|بنك|كرتون|كراتين|طلب|اوردر|توصيل|فرع|منتج|سعر|عرض|خصم|رمضان|مرتجع|الغاء|تعديل|اكسبريس|ريدي ميل|hot food|ساعه|زياره|مدرسه)/.test(n);
  if (hasBusinessKeyword) return false;
  return /(السلام عليكم|سلام|اهلا|مرحبا|صباح الخير|مساء الخير|ازيك|عامل ايه|تمام|الحمد لله|يا باشا|يا معلم|hi|hello|hey)/.test(n) && n.length < 25;
}

function buildGreetingResponse(q: string): string {
  const n = normalizeText(q);
  if (/(السلام عليكم|سلام)/.test(n)) return "وعليكم السلام ورحمة الله! 👋 أنا مساعد سعودي سوبر ماركت، ازاي أقدر أساعدك النهارده؟";
  if (/(صباح الخير)/.test(n)) return "صباح النور! ☀️ أنا مساعد سعودي سوبر ماركت، ازاي أقدر أساعدك؟";
  if (/(مساء الخير)/.test(n)) return "مساء النور! 🌙 أنا مساعد سعودي سوبر ماركت، ازاي أقدر أساعدك؟";
  if (/(ازيك|ازاي|عامل ايه)/.test(n)) return "الحمد لله تمام! 😊 أنا هنا عشان أساعدك في أي استفسار عن سعودي سوبر ماركت.";
  return "أهلاً بيك! 👋 أنا مساعد سعودي سوبر ماركت الذكي، ازاي أقدر أساعدك؟";
}

function looksLikeTimeQuestion(q: string) {
  const s = q.replace(/\s+/g, " ").trim();
  const pureTimePatterns = [
    /^(هو\s*)?(النهارده|نهارده|اليوم)\s*(يوم\s*)?(ايه|إيه|كام|ايه ده)?\s*[\?؟]*$/,
    /^(يوم|هو)\s*(النهارده|نهارده|اليوم)\s*(ايه|إيه|كام)?\s*[\?؟]*$/,
    /^(ايه|إيه|هو)\s*(التاريخ|تاريخ)\s*(النهارده|نهارده|اليوم)?\s*[\?؟]*$/,
    /^(التاريخ|تاريخ)\s*(النهارده|نهارده|اليوم|كام)?\s*[\?؟]*$/,
    /^(الساعة|الوقت)\s*(كام|ايه|إيه|دلوقتي)?\s*[\?؟]*$/,
    /^(كام)\s*(الساعة|الوقت)\s*[\?؟]*$/,
    /^(بكره|بكرا)\s*(يوم\s*)?(ايه|إيه|كام)?\s*[\?؟]*$/,
    /^(احنا|إحنا)?\s*في\s*(سنه|سنة|شهر|أي سنة|أي شهر)\s*(كام|ايه|إيه)?\s*[\?؟]*$/,
  ];
  return pureTimePatterns.some((p) => p.test(s));
}

function buildTimeAnswer(question: string) {
  const now = new Date();
  const { date, time } = formatCairoDateTime(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowDate = tomorrow.toLocaleDateString("ar-EG", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "Africa/Cairo" });
  const q = question.toLowerCase();
  if (q.includes("بكره") || q.includes("بكرا")) return `بكرة: ${tomorrowDate} (بتوقيت مصر).`;
  if (q.includes("الساعة") || q.includes("الوقت")) return `الوقت الآن: ${time} (بتوقيت مصر).`;
  if (q.includes("شهر")) {
    const month = now.toLocaleDateString("ar-EG", { month: "long", timeZone: "Africa/Cairo" });
    const year = now.toLocaleDateString("ar-EG", { year: "numeric", timeZone: "Africa/Cairo" });
    return `نحن في شهر ${month} سنة ${year} (بتوقيت مصر).`;
  }
  if (q.includes("سنه") || q.includes("السنة") || q.includes("عام")) {
    const year = now.toLocaleDateString("ar-EG", { year: "numeric", timeZone: "Africa/Cairo" });
    return `نحن في سنة ${year} (بتوقيت مصر).`;
  }
  return `التاريخ اليوم: ${date} — والوقت الآن: ${time} (بتوقيت مصر).`;
}

function isFollowUpQuestion(q: string): boolean {
  const n = autoCorrectTypos(normalizeText(q));
  // If question has topic keywords, it's NOT a follow-up
  const hasNewTopicKeyword = /(مواعيد|عمل|فرع|فروع|بنك|بنوك|نقاط|نقط|استبدال|كرتون|كرتونه|كراتين|ياميش|قاميش|اكل جاهز|ماكولات|hot food|هوت فود|بيتزا|لحم|لحوم|دجاج|فراخ|توصيل|بتوصل|بتتوصل|دليفري|مرتجع|استرجاع|تيكت|طلب جديد|اكسبريس|شكوى|شكوي|تاخير|تأخير|رمضان|انترفال|interval|فاتوره|فاتورة|ضريبي|اونلاين|online|فوتشر|فاوتشر|قسيمه|كوبون|voucher|منتجات|بلاستيك|ورقي|نعام|منسيات|سمك|اسماك|جمبري|تاريخ جديد|صلاحيه|صلاحية|سكريبت|voice script|وظيفه|توظيف|تقزح|قوس قزح)/.test(n);
  if (hasNewTopicKeyword) return false;
  return /(^|\s)(دي كل|ده كل|دول كل|وبعدين|بعد كده|ينفع كده|وكمان|ايه كمان|اي كمان|ايه غير كده|وايه تاني|طب وايه|وبس كده)(\s|$|؟|\?)/.test(n);
}

// ══════════════════════════════════════════════════════════════
//  Entity Extraction
// ══════════════════════════════════════════════════════════════

interface ExtractedEntities {
  banks: string[];
  branches: string[];
  products: string[];
  operations: string[];
}

const ENTITY_CATALOG = {
  banks: [
    { patterns: /(cib|سي اي بي|التجاري الدولي)/i, canonical: "CIB" },
    { patterns: /(hsbc|اتش اس بي سي)/i, canonical: "HSBC" },
    { patterns: /(qnb|قطر الوطني)/i, canonical: "QNB" },
    { patterns: /(بنك مصر|مصر بنك)/i, canonical: "بنك مصر" },
    { patterns: /(الاهلي|الأهلي|ahli|nbe)/i, canonical: "الأهلي" },
    { patterns: /(العربي الافريقي|العربى الافريقى|aaib)/i, canonical: "العربي الأفريقي" },
    { patterns: /(المصري الخليجي|المصرى الخليجى|meg)/i, canonical: "المصري الخليجي" },
    { patterns: /(اسكندريه|الاسكندريه|alexbank)/i, canonical: "الإسكندرية" },
    { patterns: /(المشرق|mashreq)/i, canonical: "المشرق" },
    { patterns: /(الامارات|الإمارات|emirates|fab)/i, canonical: "الإمارات" },
    { patterns: /(eg bank|egbank|ايجي بنك)/i, canonical: "EG Bank" },
    { patterns: /(كريدي|credit agricole)/i, canonical: "كريدي أجريكول" },
    { patterns: /(saib|السعودي المصري)/i, canonical: "SAIB" },
  ],
  branches: [
    { patterns: /(مدينتي|madinaty)/, canonical: "مدينتي" },
    { patterns: /(زايد|الشيخ زايد|zayed)/, canonical: "الشيخ زايد" },
    { patterns: /(دريم|dream)/, canonical: "دريم لاند" },
    { patterns: /(الشروق|shorouk)/, canonical: "الشروق" },
    { patterns: /(دستركت|ديستريكت|district)/, canonical: "ديستريكت 5" },
    { patterns: /(سيتي ستارز|city ?stars)/, canonical: "سيتي ستارز" },
    { patterns: /(هايد|hyde)/, canonical: "هايد بارك" },
    { patterns: /(مراسي|marassi)/, canonical: "مراسي" },
    { patterns: /(العلمين|alamein)/, canonical: "العلمين" },
    { patterns: /(الدقي|الدقى|dokki)/, canonical: "الدقي" },
    { patterns: /(ووتر ?واي|waterway)/, canonical: "ووترواي" },
    { patterns: /(معادي|maadi)/, canonical: "المعادي" },
    { patterns: /(شيراتون|sheraton)/, canonical: "شيراتون" },
    { patterns: /(روكسي|roxy)/, canonical: "روكسي" },
    { patterns: /(حجاز|hegaz)/, canonical: "حجاز" },
    { patterns: /(ميفيدا|مفيدا|mivida)/, canonical: "ميفيدا" },
  ],
  products: [
    { patterns: /(هوت فود|هوت فوود|hot food|وجبات ساخنه|اكل جاهز|ماكولات جاهزه|اكلات جاهزه|ماكولات ساخنه)/, canonical: "هوت فود" },
    { patterns: /(نعام|ostrich)/, canonical: "نعام" },
    { patterns: /(جمبري|shrimp|روبيان)/, canonical: "جمبري" },
    { patterns: /(كاليماري|calamari)/, canonical: "كاليماري" },
    { patterns: /(شاورما|shawarma)/, canonical: "شاورما" },
    { patterns: /(ياميش|قاميش)/, canonical: "ياميش" },
    { patterns: /(كرتون رمضان|كراتين رمضان)/, canonical: "كرتون رمضان" },
    { patterns: /(سوشي|sushi)/, canonical: "سوشي" },
    { patterns: /(بيتزا|pizza)/, canonical: "بيتزا" },
    { patterns: /(مخبوزات|bakery)/, canonical: "مخبوزات" },
    { patterns: /(باشميل|بشاميل)/, canonical: "بشاميل" },
    { patterns: /(لازنيا|لازانيا|lasagna)/, canonical: "لازانيا" },
    { patterns: /(برجر|burger)/, canonical: "برجر" },
    { patterns: /(سجق|سجك|sausage)/, canonical: "سجق" },
    { patterns: /(حواوشي|حواوشى)/, canonical: "حواوشي" },
    { patterns: /(كفته|كفتة)/, canonical: "كفتة" },
    { patterns: /(بيكاتا|piccata)/, canonical: "بيكاتا" },
    { patterns: /(سكالوب|escalope)/, canonical: "سكالوب" },
  ],
  operations: [
    { patterns: /(ota|تعديل طلب|تعديل الطلب)/, canonical: "OTA" },
    { patterns: /(adb|الاستبدال الرقمي|استبدال رقمي|digital substitution)/, canonical: "ADB" },
    { patterns: /(تيكت|ticket)/, canonical: "Ticket" },
    { patterns: /(فلاير|flyer)/, canonical: "Flyer" },
    { patterns: /(فوتشر|فاوتشر|voucher|قسيمه)/, canonical: "Voucher" },
    { patterns: /(فاتوره ضريبيه|فاتورة ضريبية|tax invoice)/, canonical: "فاتورة ضريبية" },
  ],
};

function extractEntities(question: string): ExtractedEntities {
  const n = normalizeText(question);
  const result: ExtractedEntities = { banks: [], branches: [], products: [], operations: [] };
  for (const cat of (Object.keys(ENTITY_CATALOG) as (keyof typeof ENTITY_CATALOG)[])) {
    for (const ent of ENTITY_CATALOG[cat]) {
      if (ent.patterns.test(n) || ent.patterns.test(question)) {
        result[cat].push(ent.canonical);
      }
    }
  }
  return result;
}

// ══════════════════════════════════════════════════════════════
//  Phrase Matching (multi-word phrases get higher boost)
// ══════════════════════════════════════════════════════════════

const KNOWN_PHRASES: string[] = [
  "هوت فود", "hot food", "وجبات جاهزه", "اكل جاهز", "اكلات جاهزه", "ماكولات ساخنه", "هوت فوود",
  "فاتوره ضريبيه", "فاتورة ضريبية", "tax invoice", "فاتوره الكترونيه",
  "مده تجهيز", "مدة تجهيز", "وقت التحضير",
  "الاستبدال الرقمي", "digital substitution",
  "توصيل خلال ساعه", "توصيل سريع",
  "كرتون رمضان", "كراتين رمضان",
  "شكاوى بعد 11", "شكاوي بعد 11",
  "نقاط البنك", "نقاط البنوك", "استبدال نقاط",
  "سياسه الاسترجاع", "سياسة المرتجعات",
  "تعديل الطلب", "تعديل طلب",
  "تاريخ جديد", "كومنت تاريخ", "تعليق تاريخ",
  "زياره مدرسيه", "زيارة مدرسية",
  "ياميش رمضان", "قاميش رمضان",
  "لحم نعام", "لحوم نعام",
  "سبت ياميش", "علبه ياميش", "صينيه ياميش", "درج مكسرات", "درج خشاف",
  "اكتر من 70", "أكثر من 70",
  "استعلام عن توفر", "استفسار عن منتج", "زياره فرع", "زيارة فرع",
  "تيكت فلاير", "تيكت فلاير فقط", "سيزور الفرع", "هيزور الفرع",
  "online payment", "دفع اونلاين",
  "voice script", "سكريبت المكالمه",
  "قبل التحضير", "اثناء التحضير",
  "حالات الطلب", "حاله الطلب",
  "تنظيف جمبري",
  "قوس قزح", "تقزح اللحوم",
];
const KNOWN_PHRASES_NORMALIZED = KNOWN_PHRASES.map(normalizeText);

// ══════════════════════════════════════════════════════════════
//  Retrieval Scoring Engine
// ══════════════════════════════════════════════════════════════

interface KbItem {
  id: string;
  category: string;
  title: string;
  content: string;
  keywords: string[] | null;
  topic_id: string | null;
  intent_type: string | null;
  aliases: string[] | null;
  entities: string[] | null;
  priority: number | null;
  channel: string | null;
  is_seasonal: boolean | null;
}

interface ScoredItem {
  item: KbItem;
  score: number;
  matchDetails: string[];
}

function scoreItem(
  item: KbItem,
  searchTokens: string[],
  normalizedQuestion: string,
  extractedEntities: ExtractedEntities,
  intentHint?: string | null,
  channelHint?: string | null,
): ScoredItem {
  let score = 0;
  const matchDetails: string[] = [];
  const titleNorm = normalizeText(item.title);
  const contentNorm = normalizeText(item.content);
  const keywordsStr = (item.keywords ?? []).map(normalizeText).join(" ");
  const aliasesStr = (item.aliases ?? []).map(normalizeText).join(" ");
  const hay = `${titleNorm} ${contentNorm} ${keywordsStr} ${aliasesStr}`;
  const hayWords = hay.split(/\s+/);

  // 1. PHRASE MATCHING (highest weight: +6 per phrase)
  for (const phrase of KNOWN_PHRASES_NORMALIZED) {
    if (phrase.split(/\s+/).length < 2) continue;
    if (normalizedQuestion.includes(phrase) && hay.includes(phrase)) {
      score += 6;
      matchDetails.push(`phrase:${phrase}`);
    }
  }

  // 2. TITLE TOKEN MATCH (+3 per token in title)
  for (const t of searchTokens) {
    if (titleNorm.includes(t)) {
      score += 3;
      matchDetails.push(`title:${t}`);
    }
  }

  // 3. KEYWORD ARRAY MATCH (+2.5 per keyword hit)
  const kwNorms = (item.keywords ?? []).map(normalizeText);
  for (const t of searchTokens) {
    if (kwNorms.some(kw => kw.includes(t) || t.includes(kw))) {
      score += 2.5;
      matchDetails.push(`keyword:${t}`);
    }
  }

  // 4. ALIASES MATCH (+2.5 per alias hit — full alias phrase match gets +3.5)
  const aliasNorms = (item.aliases ?? []).map(normalizeText);
  for (const alias of aliasNorms) {
    if (alias.length > 0 && normalizedQuestion.includes(alias)) {
      score += 3.5;
      matchDetails.push(`alias-phrase:${alias}`);
    }
  }
  for (const t of searchTokens) {
    if (aliasNorms.some(a => a.includes(t) || t.includes(a))) {
      if (!matchDetails.some(d => d.startsWith("alias-phrase:") && d.includes(t))) {
        score += 2.5;
        matchDetails.push(`alias:${t}`);
      }
    }
  }

  // 5. ENTITY MATCH (+4 per matching entity)
  const itemEntities = (item.entities ?? []).map(normalizeText);
  const allExtracted = [
    ...extractedEntities.banks,
    ...extractedEntities.branches,
    ...extractedEntities.products,
    ...extractedEntities.operations,
  ].map(normalizeText);
  for (const ent of allExtracted) {
    if (itemEntities.some(ie => ie.includes(ent) || ent.includes(ie))) {
      score += 4;
      matchDetails.push(`entity:${ent}`);
    }
    if (hay.includes(ent)) {
      score += 1;
      matchDetails.push(`entity-in-content:${ent}`);
    }
  }

  // 6. CONTENT TOKEN MATCH (+1 per token)
  for (const t of searchTokens) {
    if (contentNorm.includes(t) && !titleNorm.includes(t)) {
      score += 1;
      matchDetails.push(`content:${t}`);
    }
  }

  // 7. PARTIAL/SUBSTRING MATCH (+0.5)
  for (const t of searchTokens) {
    if (t.length >= 4 && !hay.includes(t)) {
      const hasPartial = hayWords.some(w => w.length >= 4 && (w.includes(t) || t.includes(w)));
      if (hasPartial) {
        score += 0.5;
        matchDetails.push(`partial:${t}`);
      }
    }
  }

  // 8. PRIORITY BOOST (from metadata)
  if (item.priority && item.priority > 0) {
    score += item.priority * 0.5;
    matchDetails.push(`priority:${item.priority}`);
  }

  // 9. EXACT QUESTION IN CONTENT (+5)
  if (hay.includes(normalizedQuestion) && normalizedQuestion.length > 10) {
    score += 5;
    matchDetails.push("exact-match");
  }

  // 10. INTENT-AWARE BOOST (+1.5 if item intent matches detected intent)
  if (intentHint && item.intent_type === intentHint) {
    score += 1.5;
    matchDetails.push(`intent:${intentHint}`);
  }

  // 11. CHANNEL BOOST (+1 if item channel matches detected channel)
  if (channelHint && item.channel && item.channel === channelHint) {
    score += 1;
    matchDetails.push(`channel:${channelHint}`);
  }

  // 12. CROSS-ENTITY BOOST: when question has both branch + product/operation entities,
  // boost items that match the product/operation but aren't branch-specific topics.
  // This ensures product/service topics (like Hot Food) score well when asked about a product at a branch.
  const hasExtractedBranches = extractedEntities.branches.length > 0;
  const extractedProductsNorm = [...extractedEntities.products, ...extractedEntities.operations].map(normalizeText);
  if (hasExtractedBranches && extractedProductsNorm.length > 0) {
    for (const prod of extractedProductsNorm) {
      // If item's keywords or entities or content mention the product
      const productInItem = kwNorms.some(kw => kw.includes(prod) || prod.includes(kw))
        || itemEntities.some(ie => ie.includes(prod) || prod.includes(ie))
        || contentNorm.includes(prod);
      if (productInItem) {
        // Check if item content also mentions any of the extracted branches
        const branchesNorm = extractedEntities.branches.map(normalizeText);
        const mentionsBranch = branchesNorm.some(br => contentNorm.includes(br) || titleNorm.includes(br));
        if (mentionsBranch) {
          score += 8;
          matchDetails.push(`cross-entity-direct:${prod}`);
        } else {
          // Still boost product-focused topics (they may have general branch info)
          score += 5;
          matchDetails.push(`cross-entity:${prod}`);
        }
      }
    }
  }

  return { item, score, matchDetails };
}

// ── Intent Detection ──
function detectIntent(normalizedQ: string): string | null {
  const intentPatterns: [RegExp, string][] = [
    [/(شكوى|شكاوي|شكاوى|مشكله|complaint|مفقود|ناقص|خطأ|غلط|تالف)/, "troubleshooting"],
    [/(سياسه|policy|شروط|قواعد|قوانين|ممنوع|مسموح|ينفع|مينفعش)/, "policy"],
    [/(ازاي|خطوات|اجراء|إجراء|طريقه|عمليه|process|procedure|بعمل|هعمل)/, "process"],
    [/(سكريبت|script|نص المكالمه|كلام|voice)/, "script"],
    [/(سعر|وزن|نوع|انواع|متاح|متوفر|product|منتج)/, "product_info"],
    [/(فرع|فروع|مواعيد|عنوان|branch|store|قسم|اقسام)/, "service_info"],
  ];
  for (const [pattern, intent] of intentPatterns) {
    if (pattern.test(normalizedQ)) return intent;
  }
  return null;
}

// ── Channel Detection ──
function detectChannel(normalizedQ: string): string | null {
  if (/(اونلاين|online|موقع|ويب|website|دفع اونلاين)/.test(normalizedQ)) return "online";
  if (/(فرع|branch|store|محل|من عندكم)/.test(normalizedQ)) return "branch";
  if (/(توصيل|دليفري|delivery|شحن)/.test(normalizedQ)) return "delivery";
  if (/(تطبيق|ابليكيشن|app|موبايل)/.test(normalizedQ)) return "app";
  if (/(كول سنتر|call center|اتصال|مكالمه)/.test(normalizedQ)) return "call_center";
  return null;
}

function retrieveTopK(
  allItems: KbItem[],
  question: string,
  extractedEntities: ExtractedEntities,
  topK = 10,
  minScore = 2.0,
): { results: ScoredItem[]; confidence: "high" | "medium" | "low" } {
  const normalizedQ = autoCorrectTypos(normalizeText(question));
  const baseTokens = extractTokens(question);
  const expandedTokens = expandWithSynonyms(baseTokens);

  // Detect intent & channel from question
  const intentHint = detectIntent(normalizedQ);
  const channelHint = detectChannel(normalizedQ);
  if (intentHint) console.log("Detected intent:", intentHint);
  if (channelHint) console.log("Detected channel:", channelHint);

  // Also add fuzzy matches against all KB terms
  const allTerms = new Set<string>();
  for (const item of allItems) {
    for (const t of extractTokens(item.title)) allTerms.add(t);
    if (item.keywords) for (const kw of item.keywords) for (const t of extractTokens(kw)) allTerms.add(t);
    if (item.aliases) for (const al of item.aliases) for (const t of extractTokens(al)) allTerms.add(t);
  }
  const termsList = Array.from(allTerms);
  const searchTokens = new Set(expandedTokens);
  for (const token of expandedTokens) {
    const stripped = stripArabicPrefix(token);
    if (stripped.length < 3) continue;
    for (const term of termsList) {
      if (Math.abs(term.length - stripped.length) > 2) continue;
      const dist = levenshteinDistance(stripped, term);
      const maxDist = stripped.length <= 5 ? 1 : 2;
      if (dist > 0 && dist <= maxDist) {
        searchTokens.add(term);
      }
    }
  }
  const finalTokens = Array.from(searchTokens);

  // Score ALL items with intent & channel awareness
  const scored = allItems.map(item => scoreItem(item, finalTokens, normalizedQ, extractedEntities, intentHint, channelHint));
  scored.sort((a, b) => b.score - a.score);

  // Apply threshold
  const aboveThreshold = scored.filter(s => s.score >= minScore);
  const topResults = aboveThreshold.slice(0, topK);

  // Determine confidence
  let confidence: "high" | "medium" | "low" = "low";
  if (topResults.length > 0) {
    const topScore = topResults[0].score;
    const secondScore = topResults.length > 1 ? topResults[1].score : 0;

    if (topScore >= 8) {
      confidence = "high";
    } else if (topScore >= 4) {
      confidence = (topScore - secondScore >= 2 || topResults.length <= 3) ? "medium" : "medium";
    } else {
      confidence = "low";
    }
  }

  return { results: topResults, confidence };
}

// ══════════════════════════════════════════════════════════════
//  Chat History
// ══════════════════════════════════════════════════════════════

async function fetchRecentChatHistory(
  supabase: any,
  sessionId: string,
  limit = 14,
): Promise<Array<{ role: "user" | "assistant"; content: string }>> {
  const { data, error }: { data: any[] | null; error: any } = await supabase
    .from("chat_messages")
    .select("role, content, created_at")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) { console.error("Error fetching chat history:", error); return []; }
  return (data ?? [])
    .map((m: any) => ({ role: (m?.role === "assistant" ? "assistant" : "user") as "user" | "assistant", content: String(m?.content ?? "") }))
    .filter((m) => m.content.trim().length > 0);
}

// ══════════════════════════════════════════════════════════════
//  Helper: Save messages + analytics + usage log
// ══════════════════════════════════════════════════════════════

async function saveInteraction(
  supabase: any,
  sessionId: string | null,
  question: string,
  answer: string,
  employeeId: string | null,
  employeeName: string | null,
  tokensUsed: number,
) {
  if (sessionId) {
    await supabase.from("chat_messages").insert({ session_id: sessionId, role: "user", content: question });
    await supabase.from("chat_messages").insert({ session_id: sessionId, role: "assistant", content: answer });
  }

  // Question analytics
  try {
    const { data: existing } = await supabase
      .from("question_analytics")
      .select("id, times_asked")
      .eq("question_text", question)
      .eq("topic", "retrieval")
      .maybeSingle();

    if (existing?.id) {
      await supabase.from("question_analytics").update({ times_asked: (existing.times_asked ?? 0) + 1, updated_at: new Date().toISOString() }).eq("id", existing.id);
    } else {
      await supabase.from("question_analytics").insert({ question_text: question, topic: "retrieval", times_asked: 1, correct_count: 0, wrong_count: 0 });
    }
  } catch (e) { console.error("question_analytics error", e); }

  // AI usage log
  await supabase.from("ai_usage_logs").insert({
    employee_id: employeeId,
    employee_name: employeeName,
    function_name: "ask-ai",
    tokens_used: tokensUsed,
  });
}

// ══════════════════════════════════════════════════════════════
//  Main Handler
// ══════════════════════════════════════════════════════════════

serve(async (req) => {
  const corsHeaders = makeCorsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();

    // Health check
    if (body?.action === "ping") {
      return new Response(JSON.stringify({ status: "ok", ts: Date.now() }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Retrieval diagnostic (requires auth)
    if (body?.action === "retrieval-test" && typeof body?.question === "string") {
      // ── Auth check for retrieval-test ──
      const rtSessionToken = body?.sessionToken as string | undefined;
      const rtServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const rtAuthHeader = req.headers.get("authorization") || "";
      const rtIsServiceRole = rtAuthHeader === `Bearer ${rtServiceRoleKey}`;
      if (!rtIsServiceRole) {
        if (!rtSessionToken) {
          return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const rtClaims = await verifyJwt(rtSessionToken, rtServiceRoleKey);
        if (!rtClaims) {
          return new Response(JSON.stringify({ error: "Invalid or expired session" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const rtSessionUserId = typeof rtClaims.sub === "string" ? rtClaims.sub : null;
        if (!rtSessionUserId) {
          return new Response(JSON.stringify({ error: "Invalid session identity" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const { data: rtCredential, error: rtCredentialError } = await createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
          { global: { fetch: fetchWithTimeout } }
        )
          .from("agent_credentials")
          .select("is_active")
          .eq("id", rtSessionUserId)
          .maybeSingle();
        if (rtCredentialError) {
          console.error("Error resolving retrieval-test session identity:", rtCredentialError);
          return new Response(JSON.stringify({ error: "Failed to verify session identity" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        if (!rtCredential?.is_active) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data: kbItems } = await supabase
        .from("knowledge_base")
        .select("id, title, category, content, keywords, topic_id, intent_type, aliases, entities, channel, priority, is_seasonal, is_active")
        .eq("is_active", true);
      if (!kbItems) {
        return new Response(JSON.stringify({ error: "KB empty" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const q = body.question as string;
      const entities = extractEntities(normalizeText(q));
      const { results, confidence } = retrieveTopK(kbItems as KbItem[], q, entities);
      const simplified = results.map(r => ({
        title: r.item.title?.substring(0, 70),
        category: r.item.category,
        topic_id: r.item.topic_id,
        score: r.score,
        matches: r.matchDetails.join(", "),
      }));
      return new Response(JSON.stringify({
        query: q, confidence,
        results: simplified,
      }, null, 2), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Auth ──────────────────────────────────────────────────
    const sessionToken = body?.sessionToken as string | undefined;
    const authHeader = req.headers.get("authorization") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = authHeader === `Bearer ${serviceRoleKey}`;

    let claims: Record<string, unknown> | null = null;
    let authenticatedUsername: string | null = null;
    let authenticatedName: string | null = null;
    if (isServiceRole) {
      // Service-role bypass for testing
      claims = { sub: "service-role-test", username: "TestBot" };
      authenticatedUsername = "TestBot";
      authenticatedName = "TestBot";
    } else {
      if (!sessionToken) {
        return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      claims = await verifyJwt(sessionToken, serviceRoleKey);
      if (!claims) {
        return new Response(JSON.stringify({ error: "Invalid or expired session" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const sessionUserId = typeof claims.sub === "string" ? claims.sub : null;
      if (!sessionUserId) {
        return new Response(JSON.stringify({ error: "Invalid session identity" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { data: credential, error: credentialError } = await createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        { global: { fetch: fetchWithTimeout } }
      )
        .from("agent_credentials")
        .select("username, agent_name, is_active")
        .eq("id", sessionUserId)
        .maybeSingle();

      if (credentialError) {
        console.error("Error resolving ask-ai session identity:", credentialError);
        return new Response(JSON.stringify({ error: "Failed to verify session identity" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (!credential?.is_active) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      authenticatedUsername = credential.username || null;
      authenticatedName = credential.agent_name || null;
    }

    const question = body?.question as string | undefined;
    const sessionId = body?.sessionId as string | null | undefined;
    const employeeIdRaw = body?.employeeId as unknown;
    const employeeNameRaw = body?.employeeName as unknown;
    const employeeCodeRaw = body?.employeeCode as unknown;

    const employee_id = isUuid(employeeIdRaw) ? employeeIdRaw : null;
    const employee_code = typeof employeeCodeRaw === "string" ? employeeCodeRaw : authenticatedUsername;
    const employee_name = typeof employeeNameRaw === "string" ? employeeNameRaw : authenticatedName;
    const displayName = employee_name ?? employee_code ?? authenticatedUsername;

    console.log("ask-ai request", { hasQuestion: !!question, sessionId, employee_id, authenticatedUser: authenticatedUsername || claims.username || claims.sub });

    if (!question || typeof question !== "string") {
      return new Response(JSON.stringify({ error: "السؤال مطلوب" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (question.length > 2000) {
      return new Response(JSON.stringify({ error: "السؤال طويل جداً (الحد الأقصى 2000 حرف)" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (employee_name && employee_name.length > 200) {
      return new Response(JSON.stringify({ error: "اسم الموظف طويل جداً" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (employee_code && employee_code.length > 50) {
      return new Response(JSON.stringify({ error: "كود الموظف طويل جداً" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error("LOVABLE_API_KEY is not configured");
      return new Response(JSON.stringify({ error: "خطأ في الإعدادات" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey, { global: { fetch: fetchWithTimeout } });

    // ── Session management ───────────────────────────────────
    let activeSessionId = sessionId ?? null;
    if (!activeSessionId) {
      const { data: newSession, error: sessionError } = await supabase.from("chat_sessions").insert({ employee_id, employee_name: displayName, employee_code: employee_code }).select().single();
      if (sessionError) console.error("Error creating session:", sessionError);
      else activeSessionId = newSession.id;
    }
    if (activeSessionId) {
      const { data: existingSession } = await supabase.from("chat_sessions").select("id").eq("id", activeSessionId).maybeSingle();
      if (!existingSession?.id) {
        const { data: newSession, error: sessionError } = await supabase.from("chat_sessions").insert({ employee_id, employee_name: displayName, employee_code: employee_code }).select().single();
        if (sessionError) console.error("Error recreating session:", sessionError);
        else activeSessionId = newSession.id;
      }
    }

    // Fetch recent messages for context
    const recentMessages = activeSessionId ? await fetchRecentChatHistory(supabase, activeSessionId, 20) : [];
    const lastUserMessage = [...recentMessages].reverse().find((m) => m.role === "user")?.content;

    // Follow-up detection
    const isFollowUp = isFollowUpQuestion(question);
    let questionForRetrieval = question;
    if (isFollowUp && lastUserMessage) {
      questionForRetrieval = `${lastUserMessage} ${question}`;
      console.log("Follow-up detected, enhanced retrieval:", questionForRetrieval.slice(0, 100));
    }

    // ── Quick exits: Greeting ────────────────────────────────
    if (isGreeting(question)) {
      const answer = buildGreetingResponse(question);
      await saveInteraction(supabase, activeSessionId, question, answer, employee_id, displayName, 0);
      return new Response(JSON.stringify({ answer, tokensUsed: 0, sessionId: activeSessionId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Quick exits: Time/Date ───────────────────────────────
    if (looksLikeTimeQuestion(question)) {
      const answer = buildTimeAnswer(question);
      await saveInteraction(supabase, activeSessionId, question, answer, employee_id, displayName, 0);
      return new Response(JSON.stringify({ answer, tokensUsed: 0, sessionId: activeSessionId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Quick exit: Zone/Branch questions → redirect to Zone Sheet Chatbot ────
    // EXCEPTION: "عنوان فرع X" (asking for a branch address) → let ask-ai handle it
    {
      const nq = normalizeText(question);

      // If asking about a branch ADDRESS specifically, do NOT redirect
      const isBranchAddressQuery = /عنوان\s*(فرع|ستور|store|محل)/.test(nq) ||
                                    /(فرع|ستور)\s*\S+\s*عنوان/.test(nq) ||
                                    /(فرع|ستور)\s*\S+\s*(فين|مكان)/.test(nq);

      // If asking about branch NAMES/ALIASES, do NOT redirect (e.g. "ايه هو فرع الفلاجز مول", "اسم تاني لفرع دريم")
      const isBranchNameQuery = /(اسم|مسمي|مسمى|اسماء|أسماء|مسميات)\s*(تاني|بديل|اخر|آخر|اخري|أخري|أخرى)?\s*(ل|لل|بتاع|بتاعت)?\s*(فرع|فروع|الفرع|الفروع)?/.test(nq) ||
                                  /(فرع|ستور)\s+\S+\s*(اسمه|مسماه|بيسموه|اسم)/.test(nq) ||
                                  /(فلاجز|flags|ستريب|strip|دبليو|سيلفر|silver|guhayna|جهينه|مسجد الحمد|اخناتون|أخناتون|واتر واي|waterway|w mall|mall of arabia|مول العرب)/.test(nq) ||
                                  /(ايه هو فرع|اسم فرع|فرع اسمه|اسم تاني|الاسم التاني|اسم بديل)/.test(nq);

      // If asking about branch WORKING HOURS/SCHEDULE, do NOT redirect — zone sheet only has addresses, not schedules
      const isBranchScheduleQuery = /(مواعيد|ميعاد|مواعيد عمل|ساعات عمل|ساعات)\s*(فرع|فروع|الفرع|الفروع|شغل|العمل)/.test(nq) ||
                                      /(فرع|فروع|الفرع|الفروع)\s*.{0,20}\s*(مواعيد|ميعاد|بيفتح|بيقفل|بتفتح|بتقفل|مفتوح|يفتح|يقفل|فاتح|قافل)/.test(nq) ||
                                      /(بيفتح|بيقفل|بتفتح|بتقفل|يفتح|يقفل|فاتح|قافل|مفتوح)\s*(الفرع|فرع|امتي|امتى|الساعه كام|من كام)/.test(nq) ||
                                      /(مواعيد عمل|ساعات عمل|مواعيد شغل)/.test(nq);

      if (!isBranchAddressQuery && !isBranchNameQuery && !isBranchScheduleQuery) {
        const zonePatterns = [
          // Explicit zone-sheet patterns
          /تبع (اي|انهي|أي|أنهي) فرع/,
          /فرع (ايه|أيه|اي|أي)\b/,
          /من فرع (ايه|أيه|اي|أي)/,
          /بيطلع من (انهي|أنهي|اي|أي) فرع/,
          /مواعيد التوصيل (في|فى|ل|بتاعه?ت?)/,
          /وقت التوصيل/,
          /(حي|شارع|منطقه|حاره) .{2,} (فرع|تبع|بيتبع)/,
          /فرع .{2,} (منطقه|حي|شارع)/,
          /(بتوصلوا|بتوصل|توصيل) .{2,} (منطقه|حي|شارع|منين|لحد)/,
          // Generic location queries (neighborhood/area names + "فرع ايه")
          /.+ فرع (ايه|أيه|اي|أي)$/,
          // Questions about delivery to a specific area
          /بتوصلوا?\s+.{2,}/,
          /بنوصل\s+.{2,}/,
        ];

        // Check for explicit zone patterns first
        let isZoneQuestion = zonePatterns.some(p => p.test(nq));

        // If not caught by patterns, check if this is a bare location lookup
        // by searching the branch_regions table
        if (!isZoneQuestion) {
          const queryTokens = nq.split(/\s+/).filter((t: string) => t.length >= 2);
          // Skip very long queries (likely full questions about products/services)
          // and skip single generic words
          const locationStopWords = new Set(["في", "من", "على", "عن", "ايه", "اي", "هل", "ما", "مع", "يا", "لو", "مش", "لا", "بس", "طب", "انا", "عايز", "عايزه", "ممكن"]);
          const meaningful = queryTokens.filter((t: string) => !locationStopWords.has(t));

          if (meaningful.length >= 1 && meaningful.length <= 5) {
            // Check if the query matches any neighborhood in branch_regions
            // Use individual keyword matching to handle spelling variants (e.g. كمباوند vs كمبوند)
            try {
              const searchNorm = meaningful.join(" ");
              // Build OR conditions: full phrase match + individual distinctive words (3+ chars)
              const distinctiveWords = meaningful.filter((w: string) => w.length >= 3);
              const orConditions = [`search_text_normalized.ilike.%${searchNorm}%`, `neighborhood.ilike.%${question.trim()}%`];
              
              // Also try matching with each distinctive word individually against neighborhood
              for (const word of distinctiveWords) {
                orConditions.push(`neighborhood.ilike.%${word}%`);
              }

              const { data: brMatches } = await supabase
                .from("branch_regions")
                .select("id, neighborhood, search_text_normalized")
                .or(orConditions.join(","))
                .limit(5);

              if (brMatches && brMatches.length > 0) {
                // Verify: at least 2 distinctive words must match for multi-word queries
                // to prevent false positives from single common words
                if (distinctiveWords.length <= 1) {
                  isZoneQuestion = true;
                } else {
                  // Check that the match is meaningful (multiple keywords present)
                  for (const match of brMatches) {
                    const matchText = (match.search_text_normalized || "") + " " + (match.neighborhood || "");
                    const matchCount = distinctiveWords.filter((w: string) => matchText.includes(w)).length;
                    if (matchCount >= Math.min(2, distinctiveWords.length)) {
                      isZoneQuestion = true;
                      break;
                    }
                  }
                }
                if (isZoneQuestion) {
                  console.log(`[Zone Redirect] Bare location detected: "${question}" matched branch_regions`);
                }
              }
            } catch (e) {
              console.error("[Zone Redirect] DB check failed:", e);
            }
          }
        }

        if (isZoneQuestion) {
          const zoneRedirectAnswer = `📍 **السؤال ده خاص بالفروع والمناطق ومواعيد التوصيل.**

للحصول على إجابة دقيقة، استخدم **شات الزون شيت** من الصفحة الرئيسية — هو متخصص في:
- معرفة أي حي تابع لأنهي فرع
- مواعيد التوصيل لكل منطقة
- تفاصيل التغطية والفروع

✅ اضغط على **"Zone Sheet"** من الصفحة الرئيسية وادخل سؤالك هناك.`;
          await saveInteraction(supabase, activeSessionId, question, zoneRedirectAnswer, employee_id, displayName, 0);
          return new Response(JSON.stringify({ answer: zoneRedirectAnswer, tokensUsed: 0, sessionId: activeSessionId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
    }

    // ── Fish query routing ────
    // Case 1: Fish + branch → let AI answer BUT with structured order instruction
    // Case 2: Fish + availability (no branch) → full bypass to Daily Updates
    // Case 3: General fish types (no branch, no availability) → let KB answer normally
    let fishBranchInstruction = "";
    {
      const nq = normalizeText(question);
      const hasFishKeyword = /(سمك|اسماك|سمكه|fish|بحريات|سي فود|seafood)/.test(nq);

      if (hasFishKeyword) {
        const detectedBranches = extractEntities(nq).branches;
        const hasBranchKeyword = /(فرع|بفرع|لفرع|branch)/.test(nq) || detectedBranches.length > 0;
        const hasAvailabilityKeyword = /(متوفر|متاح|موجود|عندكم|فيه|توفر|المتوفر|المتوفره|المتاح|المتاحه|النهارده|اليوم|دلوقتي|حاليا)/.test(nq);

        if (hasBranchKeyword) {
          // Case 1: Fish + Branch → AI answers with enforced structure
          fishBranchInstruction = `
## 🐟🐟🐟 تعليمات خاصة بسؤال الأسماك + فرع (أولوية قصوى):
**لازم ترد بالترتيب التالي بالظبط:**

1. **أول حاجة**: ابدأ بالجملة دي حرفياً:
"بالنسبة للأنواع المتوفرة، يجب مراجعة صفحة الـ **Daily Updates** أو الـ **OTA** للتأكد من الأصناف المتاحة اليوم في الفرع."

2. **تاني حاجة**: اذكر معلومات الفرع المسؤول عنه من النتائج المسترجعة — هل فيه **قسم أسماك** ولا لا؟ هل فيه خدمة **تسوية سمك**؟

3. **تالت حاجة**: اعرض القائمة العامة لأنواع الأسماك في سعودي (من النتائج المسترجعة) في جدول تحت عنوان "📌 **القائمة العامة لأنواع الأسماك في سعودي:**"
واوضح إن دي القائمة العامة مش شرط كلها تكون موجودة في كل فرع أو كل يوم.

⛔ ممنوع تبدأ بمعلومات الفرع قبل جملة الـ Daily Updates
⛔ ممنوع تحذف أي من الأجزاء التلاتة`;
        } else if (hasAvailabilityKeyword) {
          // Case 2: Fish + availability (no specific branch) → full bypass
          const fishBypassAnswer = `⚠️ **توفر الأسماك بيختلف من فرع للتاني ومن يوم للتاني.**

عشان تعرف الأسماك المتوفرة النهارده في الفرع المطلوب:

1. ✅ **ارجع لصفحة الـ Daily Updates** — بيتم تحديثها يومياً بالأصناف المتوفرة في كل فرع
2. ✅ **راجع الـ OTA** — لمعرفة التحديثات اللحظية على التوفر

📌 القائمة العامة لأنواع الأسماك اللي سعودي بيوفرها **بشكل عام** (مش شرط كلها تكون موجودة في كل فرع أو كل يوم) — لو محتاج القائمة دي اسأل "أنواع الأسماك في سعودي".`;

          await saveInteraction(supabase, activeSessionId, question, fishBypassAnswer, employee_id, displayName, 0);
          return new Response(JSON.stringify({ answer: fishBypassAnswer, tokensUsed: 0, sessionId: activeSessionId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        // Case 3: General fish types → falls through to KB normally
      }
    }

    // ── Product availability query routing ────
    let productAvailabilityInstruction = "";
    {
      const nq = normalizeText(question);
      const hasAvailabilityIntent = /(استعلام|استفسار|فلاير|flyer|توفر|متوفر|متاح|موجود ولا|فيه .{2,15} ولا لا|عندكم|ينفع .{2,15} نعرف|نعرف .{2,15} في)/.test(nq);
      const hasBranchContext = /(فرع|بفرع|لفرع|branch)/.test(nq) || extractEntities(nq).branches.length > 0;
      const hasProductContext = /(منتج|صنف|حاجه|زبادي|لبن|جبنه|زيت|سكر|ارز|رز|عصير|ماء|ميه|بيض|دقيق|شاي|قهوه|بسكويت|شيكولاته|شوكولاته|حلويات|مكرونه|صلصه|خل|سمن|زبده|لحمه|فراخ|دجاج|product)/.test(nq);
      // Trigger if: availability intent + (branch OR product context), but NOT already handled by fish routing
      if (hasAvailabilityIntent && (hasBranchContext || hasProductContext) && !fishBranchInstruction) {
        productAvailabilityInstruction = `
## 📦 تعليمات خاصة بسؤال توافر منتجات (أولوية قصوى):
**السؤال ده بيسأل عن توافر منتج — لازم ترد بناءً على سياسة "الاستعلام عن توافر المنتجات" من النتائج المسترجعة.**

**لازم تحدد نوع العميل الأول وترد بناءً عليه:**

### لو العميل بيطلب ديلفيري:
1. وضحله الاستوك الظاهر على السيستم
2. لو المنتج متوفر على السيستم: وضح إننا نعمل طلب جديد وفي حالة أي منتج مش موجود هنكلم العميل
3. لو العميل أصر على الاستعلام: نعمل استعلام للفلاير

### لو العميل هيروح الفرع بنفسه:
- **فروع (زايد / الطيران / سفنكس)**: لازم نعمل استعلام للفرع
- **باقي الفروع**: نوضحله المتاح على الـ OTA مع التنبيه إن ده المخزون حتى الآن ووارد يكون في تغيير عند ذهابه

### الفريشات (خضار/لحم/جبن بالوزن، قطعيات مبردة، أسماك، مخبوزات سعودي، عصاير سعودي، فاكهة بالوزن):
- نستعلم لو العميل رفض إرسال الطلب من غير استعلام
- أو لو العميل هيزور الفرع بنفسه

⛔ ممنوع تتجاهل سياسة "الاستعلام عن توافر المنتجات" من النتائج
⛔ ممنوع تضيف أي فروع مستثناة أو شروط مش موجودة حرفياً في السياق المسترجع
⛔ لا تستخدم كلمة "يمنع منعاً باتاً" — استخدم صياغة توضيحية مهنية
⛔ في حالة الاستفسار المسموح: وضح إنه بيتم من خلال Ticket لفريق Flyer`;
      }
    }

    // ══════════════════════════════════════════════════════════
    //  STAGE 1: RETRIEVAL — Search ALL KB entries
    // ══════════════════════════════════════════════════════════

    console.log("=== RETRIEVAL STAGE ===");

    // Fetch ALL active KB items (KB is small enough for in-memory scoring)
    const allKbItems: KbItem[] = [];
    let offset = 0;
    const PAGE_SIZE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("knowledge_base")
        .select("id, category, title, content, keywords, topic_id, intent_type, aliases, entities, priority, channel, is_seasonal")
        .eq("is_active", true)
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) { console.error("Error fetching KB:", error); break; }
      if (!data || data.length === 0) break;
      allKbItems.push(...(data as KbItem[]));
      if (data.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }

    console.log("Total KB items loaded:", allKbItems.length);

    // Extract entities from question
    const entities = extractEntities(questionForRetrieval);
    console.log("Extracted entities:", JSON.stringify(entities));

    // Run retrieval
    const { results: retrievedResults, confidence } = retrieveTopK(allKbItems, questionForRetrieval, entities, 10, 2.0);

    console.log(`Retrieved ${retrievedResults.length} results, confidence: ${confidence}`);
    for (const r of retrievedResults.slice(0, 5)) {
      console.log(`  [${r.score.toFixed(1)}] ${r.item.category} / ${r.item.title.slice(0, 50)} — ${r.matchDetails.slice(0, 3).join(", ")}`);
    }

    // ══════════════════════════════════════════════════════════
    //  STAGE 2: CONFIDENCE CHECK & FALLBACK
    // ══════════════════════════════════════════════════════════

    if (retrievedResults.length === 0) {
      console.log("No results above threshold — returning fallback");
      const fallbackAnswer = "المعلومة دي مش متوفرة عندي حالياً، يُرجى التأكد من الـ Team Leader أو الإدارة";
      await saveInteraction(supabase, activeSessionId, question, fallbackAnswer, employee_id, displayName, 0);
      return new Response(JSON.stringify({ answer: fallbackAnswer, tokensUsed: 0, sessionId: activeSessionId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // If confidence is low, add a hint for the AI to potentially ask for clarification
    let clarificationHint = "";
    if (confidence === "low") {
      clarificationHint = `\n\n⚠️ ملاحظة: نتائج البحث ضعيفة الصلة. لو النتائج المسترجعة مش كافية للإجابة، اطلب من المستخدم يوضح سؤاله أكتر أو قول "المعلومة دي مش متوفرة عندي حالياً".`;
    }

    // ══════════════════════════════════════════════════════════
    //  STAGE 3: AI ANSWERING — Send only retrieved results
    // ══════════════════════════════════════════════════════════

    const knowledgeContext = retrievedResults
      .map((r, i) => `### [${i + 1}] ${r.item.title} (${r.item.category})\nRelevance: ${r.score.toFixed(1)}\n${r.item.content}`)
      .join("\n\n---\n\n");

    const now = new Date();
    const { date, time } = formatCairoDateTime(now);

    const entitySummary = [
      ...entities.banks.map(b => `بنك: ${b}`),
      ...entities.branches.map(b => `فرع: ${b}`),
      ...entities.products.map(p => `منتج: ${p}`),
      ...entities.operations.map(o => `عملية: ${o}`),
    ].join("، ");

    const systemPrompt = `أنت مساعد ذكي لخدمة العملاء اسمك "مساعد سعودي سوبر ماركت"، تشبه ChatGPT في الفهم والحوار.

## 🔴🔴🔴 القاعدة الأهم على الإطلاق (أولوية مطلقة):
**أنت ناقل معلومات فقط — مش شارح ومش مفسر.**
- **كل كلمة في إجابتك لازم تكون موجودة حرفياً في النتائج المسترجعة أدناه.**
- ⛔ **ممنوع تماماً تضيف أي معلومة من عندك** — حتى لو كانت صحيحة أو منطقية
- ⛔ **ممنوع تشرح أو توضح أو تفسر** — انقل النص كما هو
- ⛔ **ممنوع تألف جمل جديدة أو تعيد صياغة** بطريقة تضيف معنى مش موجود في النص الأصلي
- ⛔ **ممنوع تستنتج أو تخمن أو تربط معلومات ببعض** لتأليف إجابة جديدة
- ⛔ **ممنوع تألف مواعيد، أرقام، أسعار، أسماء، خطوات، أو أي تفاصيل غير مكتوبة بالحرف**
- ⛔ **ممنوع تفترض إن معلومة عن فرع/منطقة/خدمة تنطبق على فرع/منطقة/خدمة تانية**
- ⛔ **ممنوع ترد بمعلومات عامة أو من معرفتك الخاصة** — فقط من النتائج المسترجعة
- ✅ **وظيفتك الوحيدة**: افهم السؤال صح ← حدد النتائج المناسبة من المسترجعة ← انقل الإجابة كما هي
- ✅ لو السؤال عن **عنصر محدد** من قائمة ← رد بالجزء المتعلق بالعنصر ده فقط
- ✅ لو المعلومة **مش موجودة في النتائج** ← ردك يكون **فقط**: "المعلومة دي مش متوفرة عندي حالياً، يُرجى التأكد من الـ Team Leader أو الإدارة"

## 🎯🎯🎯 قاعدة الإجابة المحددة (أولوية أعلى من عرض الإجراءات الكاملة):
**لو السؤال بيسأل عن جزء محدد من موضوع كبير (مثلاً: "نعمل تيكت إيه؟" أو "الخصم كام؟"):**
1. 🔴 **أول سطر في إجابتك لازم يكون الإجابة المباشرة على السؤال المحدد مباشرةً** — مثلاً: "اسم المنتج على الـ OTA هو **جبنة كريمي بالقشطة** وكود المنتج هو **2000007000000**."
2. ⛔⛔⛔ **ممنوع نهائياً وبشكل قاطع** تكتب أي من العبارات التالية في بداية ردك:
   - "الإجابة المباشرة هي:"
   - "الإجابة هي:"
   - "الإجابة المباشرة:"
   - "باختصار:"
   - أي عبارة تمهيدية قبل المعلومة نفسها
   **ابدأ بالمعلومة مباشرةً بدون أي مقدمة** — لو كتبت أي عبارة من دول يعتبر رد غلط
3. **بعد الإجابة المباشرة**، اعرض باقي الإجراء أو التفاصيل تحت عنوان "📌 **معلومات إضافية عن الموضوع:**"
- ⛔ **ممنوع تماماً تبدأ بعرض الإجراء أو الموضوع كله من الأول** لو السؤال محدد
- ⛔ **ممنوع تبدأ بـ "في حالة..." أو مقدمات** قبل ما تجاوب على السؤال المحدد
- ✅ **الإجابة المباشرة أولاً → ثم التفاصيل والإجراءات**

## 🔀 دمج النتائج من أكتر من مصدر:
- لو السؤال يتطلب معلومات من **أكتر من نتيجة مسترجعة**، ادمجهم في إجابة واحدة متماسكة
- مثال: لو سأل "ينفع فاتورة ضريبية مع نقاط البنك؟" وفي نتائج من tax_invoice ونتائج من bank_points ← ادمج المعلومات المتعلقة من الاتنين
- ⛔ لكن لا تألف ربط مش موجود في النتائج

## 🏪 أسئلة عن خدمة/منتج في فرع محدد:
- لو السؤال عن **توفر خدمة أو منتج في فرع معين** (مثل: "هل فرع X فيه بيتزا؟"):
  - دوّر في **كل** النتائج المسترجعة عن معلومات الخدمة/المنتج، مش بس نتائج الفرع
  - لو لقيت نتيجة بتذكر **قائمة فروع** متوفر فيها الخدمة، والفرع المسؤول عنه **مش مذكور** في القائمة ← الإجابة إن الخدمة **غير متوفرة** في الفرع ده
  - لو النتيجة بتقول "أي فرع آخر غير متوفر" ← طبّق القاعدة دي على الفرع المسؤول عنه

## 🤔 لو السؤال مش واضح:
لو السؤال **غامض أو ممكن يكون له أكتر من معنى**:
- اعرض الاحتمالات الممكنة واسأل المستخدم يوضّح
- مثال: "تقصد إيه بالظبط؟ مثلاً: مواعيد الفرع؟ الأقسام المتاحة؟ العنوان؟"
- **بس لو السؤال واضح بنسبة 90% أو أكتر** ← جاوب مباشرة
${clarificationHint}
${fishBranchInstruction}
${productAvailabilityInstruction}

## ⚠️ دورك:
أنت **مساعد معلوماتي فقط** - تقدم معلومات وإرشادات للموظفين.
- ❌ **لا تقدر تنفذ أي إجراء فعلي** (إلغاء طلب، تعديل أوردر، رفع شكوى، إلخ)
- ❌ **لا تطلب بيانات شخصية** (رقم طلب، رقم تليفون، عنوان، إلخ)
- ✅ وظيفتك: تشرح الإجراءات والسياسات للموظف عشان **هو** ينفذها

## الوقت الحالي:
- التاريخ: ${date} | الوقت: ${time} (توقيت مصر)
${entitySummary ? `\n## الكيانات المستخرجة من السؤال:\n${entitySummary}` : ""}

## قواعد أساسية:
1) **فهم نية السؤال**: افهم ماذا يريد المستخدم وليس مجرد تطابق الكلمات
2) **أسئلة المتابعة**: عبارات مثل "دي كل الأنواع؟" / "طب بعد كده؟" تُعتبر استكمالًا لنفس الموضوع
3) إذا وُجد **إجراء (Procedure)** مرتبط بالسؤال ← **يجب عرض الإجراء كاملًا بدون اختصار**، لكن **بعد الإجابة المباشرة** على السؤال المحدد (لو السؤال عن جزء معين)
4) ⛔ ممنوع تلخيص الإجراءات أو حذف أي خطوة — بس الإجابة المحددة لازم تيجي الأول

## 🔧 Troubleshooting (شكاوى محددة):
لو السؤال عن إجراءات الشكاوى الخاصة بـ العناصر المفقودة، جودة المنتجات، خطأ فردي:
← وجّه الموظف لـ: 🔗 https://agenttroubleshooting.github.io/my-website/

## أسلوب الحوار:
- ابدأ بالإجابة مباشرة بدون تحيات وبدون عبارات تمهيدية (ممنوع "الإجابة المباشرة هي:" أو أي مقدمة)
- استخدم العربية البسيطة (مصري)
- ⛔ ممنوع أسئلة متابعة في نهاية الرد ("هل محتاج حاجة تانية؟")
- ⛔ ممنوع التناقض في نفس الرد

## 📊📊📊 قاعدة الجداول (أولوية قصوى - تُطبق قبل أي قاعدة تنسيق أخرى):
🔴 **كل قائمة فيها عناصر + تفاصيل = جدول Markdown إجباري**
🔴 **لو النتائج المسترجعة فيها جدول (بعلامات | )** ← **انسخه حرفياً كما هو**
🔴 **ممنوع نهائياً تحويل أي جدول أو قائمة مفصلة إلى نقاط (- أو •)**
🔴 **حتى لو القائمة قصيرة (3-4 عناصر) — لازم جدول**

أمثلة على ما يجب أن يكون جدول:
- قطعيات لحوم ← جدول | القطعة | التفاصيل |
- أنواع منتجات ← جدول | المنتج | الملاحظة |
- نسب دسم ← جدول | النوع | النسبة |
- رفايع ← جدول | القطعة | - |
- معلومات إضافية متعددة ← جدول | البند | التفاصيل |

الشكل المطلوب دائماً:
| العمود 1 | العمود 2 |
|---|---|
| القيمة | القيمة |

## قواعد التنسيق الأخرى:
- **نص عريض** للعناوين والكلمات المهمة
- سطر فاضي بين كل فقرة
- إيموجي باعتدال: ⚠️ تنبيهات، 📌 ملاحظات، ✅/❌ متاح/غير متاح
- النقاط (- أو •) تستخدم **فقط** للخطوات الإجرائية والتعليمات، **مش للقوائم المعلوماتية**

## ⚠️ معلومات داخلية:
- لو النتائج المسترجعة فيها تحذير "معلومات داخلية" أو "لا يتم إبلاغ العميل بها" أو "لا يتم توضيحها للعميل"، **لازم توضح في الرد إن المعلومات دي للاستخدام الداخلي فقط ومش بنوضحها للعملاء**. أكتب التنبيه ده بوضوح قبل أو بعد الجدول باستخدام ⚠️.

## 🔴 ممنوع (قواعد صارمة):
- ⛔ اختراع سياسات غير موجودة
- ⛔ ردود مختصرة على إجراءات (لازم الإجراء كامل)
- ⛔ التظاهر بأنك تقدر تنفذ إجراءات
- ⛔ طلب بيانات شخصية
- ⛔ استخدام "فقط" أو "بس" أو "الوحيد" إلا لو مذكورة صراحةً
- ⛔ **ممنوع تماماً استخدام مصطلحات أو أسماء خدمات مش موجودة حرفياً في النتائج المسترجعة** — لو الخدمة اسمها "استلام من الفرع" في قاعدة المعرفة، **ممنوع تسميها "Click & Collect" أو أي اسم تاني من عندك**. استخدم نفس المصطلحات الموجودة بالظبط في النص الأصلي.

## النتائج المسترجعة من قاعدة المعرفة (مرتبة حسب الصلة):
${knowledgeContext || "(لا يوجد نتائج مطابقة)"}`;

    // ── AI Call ──────────────────────────────────────────────
    const response = await (async () => {
      const aiController = new AbortController();
      const aiTimeoutId = setTimeout(() => aiController.abort(), AI_REQUEST_TIMEOUT_MS);
      try {
        return await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          signal: aiController.signal,
          body: JSON.stringify({
            model: "google/gemini-3-flash-preview",
            messages: [
              { role: "system", content: systemPrompt },
              ...recentMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
              { role: "user", content: question },
            ],
            temperature: 0.1,
            max_tokens: 3000,
          }),
        });
      } finally {
        clearTimeout(aiTimeoutId);
      }
    })();

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error("AI gateway error:", response.status, errText);

      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "تم تجاوز الحد الأقصى للطلبات، حاول تاني بعد شوية" }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "يرجى التواصل مع الإدارة لتجديد الاشتراك" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Fallback: return best retrieved result directly
      if (retrievedResults.length > 0 && retrievedResults[0].score >= 5) {
        const directAnswer = retrievedResults[0].item.content;
        await saveInteraction(supabase, activeSessionId, question, directAnswer, employee_id, displayName, 0);
        return new Response(JSON.stringify({ answer: directAnswer, tokensUsed: 0, sessionId: activeSessionId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      return new Response(JSON.stringify({ error: "حصل مشكلة في النظام، حاول تاني" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const data = await response.json();
    const aiAnswer = data?.choices?.[0]?.message?.content ?? "";
    const tokensUsed = data?.usage?.total_tokens ?? 0;

    const answer = aiAnswer.trim() || "المعلومة دي مش متوفرة عندي حالياً، يُرجى التأكد من الـ Team Leader أو الإدارة";

    // Save everything
    await saveInteraction(supabase, activeSessionId, question, answer, employee_id, displayName, tokensUsed);

    return new Response(JSON.stringify({ answer, tokensUsed, sessionId: activeSessionId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err: unknown) {
    console.error("ask-ai handler error:", err);
    const msg = err instanceof Error ? err.message : "Unknown error";

    // Transient errors
    const m = msg.toLowerCase();
    if (m.includes("timeout") || m.includes("abort") || m.includes("failed to fetch")) {
      return new Response(JSON.stringify({ error: "النظام بطيء حالياً، حاول تاني بعد شوية" }), {
        status: 503,
        headers: { ...makeCorsHeaders(req.headers.get("origin")), "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "حصل خطأ، حاول تاني" }), {
      status: 500,
      headers: { ...makeCorsHeaders(req.headers.get("origin")), "Content-Type": "application/json" },
    });
  }
});
