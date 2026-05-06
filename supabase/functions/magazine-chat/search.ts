export type MagazineProduct = {
  additional_info?: string | null;
  category?: string | null;
  description?: string | null;
  product_name?: string | null;
  page_number?: number | null;
};

// ══════════════════════════════════════════════════════════════
//  Text Normalization
// ══════════════════════════════════════════════════════════════
export const normalizeArabic = (text: string) =>
  text
    .toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ء/g, "")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[ًٌٍَُِّْ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[()\[\]{}|/\\,:;.!?؟،"'`~@#$%^&*+=<>_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// ══════════════════════════════════════════════════════════════
//  Synonym Map (Arabic ↔ English ↔ Colloquial)
// ══════════════════════════════════════════════════════════════
const SYNONYM_MAP: Record<string, string[]> = {
  // === Seafood ===
  "رنجه": ["رنجة", "رنحه", "رنقه", "herring", "renga"],
  "فسيخ": ["فسيخ", "فصيخ", "قسيخ", "فشيخ", "fesikh", "feseekh"],
  "سمك": ["سمك", "اسماك", "سمكه", "fish", "seafood"],
  "جمبري": ["جمبري", "قمبري", "shrimp", "shrimps", "gambari"],
  "تونه": ["تونه", "تونا", "tuna"],
  "سلمون": ["سلمون", "salmon"],
  "سردين": ["سردين", "sardine"],

  // === Meat ===
  "لحم": ["لحم", "لحمه", "لحوم", "meat", "beef"],
  "دجاج": ["دجاج", "فراخ", "فرخه", "chicken", "chiken", "poultry"],
  "بط": ["بط", "بطه", "duck", "roasted duck"],
  "ديك": ["ديك", "ديك رومي", "turkey"],
  "كبده": ["كبده", "كبد", "كبده اسكندراني", "liver", "kebda"],
  "ستيك": ["ستيك", "steak"],
  "برجر": ["برجر", "برغر", "burger", "hamburger"],
  "سجق": ["سجق", "سوسيس", "سوسيج", "sausage", "sujouk", "sujook"],
  "بسطرمه": ["بسطرمه", "بسترمه", "pastrami"],
  "كفته": ["كفته", "كفتة", "كفتا", "kofta", "kufta"],
  "كباب": ["كباب", "kebab", "kebda"],
  "شيش طاووق": ["شيش طاووق", "شيش طاوق", "طاووق", "طاوق", "tawook", "shish tawook"],
  "حمام": ["حمام", "pigeon", "pigeons"],
  "ستروجانوف": ["ستروجانوف", "استروجانوف", "stroganoff"],
  "داوود باشا": ["داوود باشا", "داود باشا", "dawood basha"],
  "فاهيتا": ["فاهيتا", "فاجيتا", "fajita"],
  "حواوشي": ["حواوشي", "hawawshi"],
  "فيليه": ["فيليه", "فيلية", "fillet"],

  // === Dairy ===
  "حليب": ["حليب", "لبن", "milk"],
  "جبنه": ["جبنه", "جبن", "cheese", "cheddar", "mozzarella", "parmesan", "blue cheese"],
  "زبادي": ["زبادي", "زبادى", "يوغرت", "yogurt", "yoghurt"],
  "زبده": ["زبده", "زبد", "butter"],
  "قشطه": ["قشطه", "كريمه", "cream"],
  "موزاريلا": ["موزاريلا", "موتزاريلا", "mozzarella"],

  // === Bakery ===
  "خبز": ["خبز", "عيش", "bread"],
  "كيك": ["كيك", "كعك", "تورته", "cake", "torta"],
  "كحك": ["كحك", "كحكه", "حكك", "kahk", "كعك العيد"],
  "بسكويت": ["بسكويت", "بسكوت", "biscuit", "cookies"],
  "كرواسون": ["كرواسون", "كرواسان", "croissant"],

  // === Grains & Staples ===
  "ارز": ["ارز", "رز", "rice", "basmati", "basmatii"],
  "سكر": ["سكر", "sugar"],
  "زيت": ["زيت", "oil"],
  "دقيق": ["دقيق", "flour"],
  "مكرونه": ["مكرونه", "مكرونة", "باستا", "pasta", "macaroni"],

  // === Beverages ===
  "شاي": ["شاي", "شاى", "tea"],
  "قهوه": ["قهوه", "قهوة", "نسكافيه", "coffee", "nescafe"],
  "عصير": ["عصير", "juice"],
  "مياه": ["مياه", "ميه", "ماء", "مايه", "water"],
  "بيبسي": ["بيبسي", "pepsi"],
  "كوكاكولا": ["كوكاكولا", "كوكا", "كولا", "coca", "cola", "coke"],

  // === Snacks ===
  "شيبس": ["شيبس", "شيبسي", "chips"],
  "شوكولاته": ["شوكولاته", "شيكولاته", "شوكلاته", "chocolate"],

  // === Vegetables & Legumes (Hot Food) ===
  "فاصوليا": ["فاصوليا", "فاصوليه", "فصوليا", "فاصولية", "beans", "white beans"],
  "بامية": ["بامية", "باميه", "bamya", "okra"],
  "بسله": ["بسله", "بسلة", "بازلاء", "peas"],
  "سبانخ": ["سبانخ", "سبانيخ", "spinach"],
  "باذنجان": ["باذنجان", "باتنجان", "بتنجان", "eggplant", "eggplants"],
  "كوسه": ["كوسه", "كوسة", "كوسا", "zucchini"],
  "فلفل": ["فلفل", "فلفله", "pepper", "peppers"],
  "ورق عنب": ["ورق عنب", "ورق العنب", "محشي ورق عنب", "vine leaves", "stuffed vine leaves"],
  "محشي": ["محشي", "محشى", "stuffed"],
  "بطاطس": ["بطاطس", "بطاطا", "potato", "potatoes", "fries", "wedges", "gratin"],
  "خضار": ["خضار", "خضروات", "vegetables", "veggies", "sauteed vegetables"],
  "طماطم": ["طماطم", "قوطه", "tomato"],
  "بصل": ["بصل", "onion"],

  // === Fruits ===
  "فاكهه": ["فاكهه", "فواكه", "fruit", "fruits"],
  "موز": ["موز", "banana"],
  "تفاح": ["تفاح", "apple"],
  "برتقال": ["برتقال", "برتقان", "orange"],
  "فراوله": ["فراوله", "فراولة", "strawberry"],
  "مانجو": ["مانجو", "مانجا", "mango"],

  // === Prepared Foods (Hot Food Menu) ===
  "بشاميل": ["بشاميل", "باشاميل", "بشمل", "bachamel", "bechamel"],
  "لازانيا": ["لازانيا", "لزانيا", "لازانيه", "lasagna"],
  "كانيلوني": ["كانيلوني", "كانلوني", "cannelloni"],
  "نيجرسكو": ["نيجرسكو", "نجرسكو", "negresco"],
  "جراتان": ["جراتان", "غراتان", "جراتين", "gratin"],
  "جلاش": ["جلاش", "قلاش", "gollash", "goulash"],
  "سمبوسك": ["سمبوسك", "سمبوسة", "سنبوسك", "sambousak", "samosa"],
  "سبرنج رول": ["سبرنج رول", "سبرنق رول", "اسبرنج رول", "spring rolls", "spring roll"],
  "بولونيز": ["بولونيز", "بلونيز", "بولونيزي", "bolognese"],
  "مارجريتا": ["مارجريتا", "مرجريتا", "margherita"],
  "بيبروني": ["بيبروني", "بيبيروني", "pepperoni"],
  "بيتزا": ["بيتزا", "بيتسا", "pizza"],
  "ساندوتش": ["ساندوتش", "ساندويتش", "سندوتش", "سندويتش", "sandwich"],
  "تورتيلا": ["تورتيلا", "تورتيا", "tortilla"],
  "كيساديا": ["كيساديا", "كسادية", "quesadilla"],
  "بانيه": ["بانيه", "بنيه", "pane"],
  "مشوي": ["مشوي", "مشويه", "مشويات", "grilled", "roasted", "roast"],
  "مقلي": ["مقلي", "مقلية", "fried"],
  "فطر": ["فطر", "مشروم", "mushroom", "mushrooms", "funghi"],
  "زيتون": ["زيتون", "olives"],
  "ذره": ["ذره", "ذرة", "sweet corn", "corn"],
  "طحينه": ["طحينه", "طحينة", "tahini"],

  // === Cooking & Meals ===
  "وجبه": ["وجبه", "وجبة", "وجبات", "meal", "meals"],
  "كاترينج": ["كاترينج", "تموين", "catering"],
  "لحمه": ["لحمه", "ضاني", "خروف", "lamb"],
  "كتف": ["كتف", "shoulder"],
  "فخده": ["فخده", "فخدة", "thigh"],
  "روست": ["روست", "roast", "roasted"],
  "راب": ["راب", "wrap"],
  "لوبيا": ["لوبيا", "لوبيه", "لوبيا سوداء", "black eyed peas"],
  "ممبار": ["ممبار", "mommbar"],
  "كبيبه": ["كبيبه", "كبيبة", "كبة", "kobeba"],
  "توبكابي": ["توبكابي", "topkapi"],
  "ساتيه": ["ساتيه", "satay"],
  "شبت": ["شبت", "dill"],
  "ريحان": ["ريحان", "basil"],
  "جريفي": ["جريفي", "gravy"],
  "رانش": ["رانش", "ranch"],
  "باربكيو": ["باربكيو", "باربيكيو", "bbq", "barbecue"],
  "هوت دوج": ["هوت دوج", "hot dog"],

  // === Brands ===
  "منظف": ["منظف", "منظفات", "تنظيف", "cleaner", "detergent"],
  "صابون": ["صابون", "soap"],
  "شامبو": ["شامبو", "shampoo"],
  "سي ستار": ["سي ستار", "سيستار", "seastar", "sea star"],
  "نور": ["نور", "nour", "noor"],
  "ابو السيد": ["ابو السيد", "ابوالسيد"],
};

// ══════════════════════════════════════════════════════════════
//  Category Mapping (Arabic ↔ English)
// ══════════════════════════════════════════════════════════════
const CATEGORY_MAP: Record<string, string[]> = {
  "appetizers": ["مقبلات", "مقابلات", "سناكس", "snacks", "appetizers"],
  "beef": ["لحم", "لحوم", "لحمة", "beef", "meat"],
  "chicken": ["فراخ", "دجاج", "فرخة", "chicken", "poultry"],
  "pasta": ["باستا", "مكرونة", "مكرونه", "مكرونات", "pasta", "macaroni"],
  "oven pasta": ["مكرونة بالفرن", "باستا بالفرن", "oven pasta"],
  "pizza": ["بيتزا", "بيتسا", "pizza"],
  "rice": ["ارز", "رز", "rice"],
  "vegetables": ["خضار", "خضروات", "vegetables"],
  "stuffed vegetables": ["محشي", "محشى", "stuffed", "stuffed vegetables"],
  "gratin": ["جراتان", "غراتان", "جراتين", "gratin"],
  "meals": ["وجبات", "وجبة", "وجبه", "meals", "meal"],
  "catering": ["كاترينج", "تموين", "عزومة", "catering"],
  "meat sandwiches": ["ساندوتشات لحم", "سندوتشات لحمة", "meat sandwiches"],
  "chicken sandwiches": ["ساندوتشات فراخ", "سندوتشات فراخ", "chicken sandwiches"],
  "extras": ["اضافات", "اكسترا", "extras"],
  "seafood": ["سي فود", "بحري", "اكلات بحرية", "seafood"],
};

export const getCategoryEnglish = (arabicQuery: string): string[] => {
  const normalized = normalizeArabic(arabicQuery);
  const matches: string[] = [];
  for (const [engCategory, variants] of Object.entries(CATEGORY_MAP)) {
    for (const variant of variants) {
      if (normalized.includes(normalizeArabic(variant)) || normalizeArabic(variant).includes(normalized)) {
        matches.push(engCategory);
        break;
      }
    }
  }
  return matches;
};

// Build reverse lookup
const SYNONYM_REVERSE = new Map<string, string[]>();
for (const [_key, synonyms] of Object.entries(SYNONYM_MAP)) {
  const allNormalized = synonyms.map(normalizeArabic);
  for (const syn of allNormalized) {
    const existing = SYNONYM_REVERSE.get(syn) || [];
    SYNONYM_REVERSE.set(syn, Array.from(new Set([...existing, ...allNormalized])));
  }
}

const ARABIC_STOP_WORDS = new Set([
  "اي", "ايه", "اى", "او", "في", "فى", "من", "على", "عن", "هل", "هو", "هي",
  "ما", "ماذا", "لو", "كل", "جوه", "داخل", "موجود", "موجوده", "الموجود", "الموجوده",
  "مجله", "المجله", "كتالوج", "الكتالوج", "صفحه", "صفحات", "الصفحه", "الصفحات",
  "عرض", "عروض", "سعر", "اسعار", "منتج", "منتجات", "منيو", "المنيو",
  "عايز", "عاوزه", "محتاج", "محتاجه", "الي", "اللي", "دي", "دا", "ده",
  "يعني", "بتاع", "بتاعت", "كام", "فين", "ازاي", "ليه", "بكام", "اد", "قد",
  "the", "is", "are", "what", "how", "much", "many", "show", "me", "find", "get",
  "list", "all", "any", "price", "prices", "offer", "offers", "product", "products", "discount",
  "menu", "hot", "food", "hotfood",
]);

const normalizeDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));

const PAGE_NUMBER_ALIASES: Record<number, string[]> = {
  1: ["الأولى", "الاولى", "الاولي", "الاول", "اولى", "اول", "واحد", "واحدة"],
  2: ["الثانية", "الثانيه", "التانية", "التانيه", "الثاني", "تاني", "تانية", "اتنين", "اثنين", "اثنان"],
  3: ["الثالثة", "الثالثه", "التالتة", "التالته", "الثالث", "تالت", "تالتة", "ثلاثة", "ثلاثه", "تلاتة", "تلاته"],
  4: ["الرابعة", "الرابعه", "الرابع", "رابع", "اربعة", "اربعه", "أربعة"],
  5: ["الخامسة", "الخامسه", "الخامس", "خامس", "خمسة", "خمسه"],
  6: ["السادسة", "السادسه", "السادس", "سادس", "ستة", "سته"],
  7: ["السابعة", "السابعه", "السابع", "سابع", "سبعة", "سبعه"],
  8: ["الثامنة", "الثامنه", "التامنة", "التامنه", "الثامن", "ثامن", "تمانية", "ثمانية", "ثمانيه"],
  9: ["التاسعة", "التاسعه", "التاسع", "تاسع", "تسعة", "تسعه"],
  10: ["العاشرة", "العاشره", "العاشر", "عاشر", "عشرة", "عشره"],
  11: ["الحادية عشرة", "الحاديه عشره", "الحادي عشر", "الحداشر", "حداشر"],
  12: ["الثانية عشرة", "الثانيه عشره", "الثاني عشر", "اتناشر", "اثناشر"],
  13: ["الثالثة عشرة", "الثالثه عشره", "الثالث عشر", "تلاتتاشر", "ثلاثتاشر"],
  14: ["الرابعة عشرة", "الرابعه عشره", "الرابع عشر", "اربعتاشر", "أربعتاشر"],
};

const PAGE_WORD_TO_NUMBER = new Map<string, number>(
  Object.entries(PAGE_NUMBER_ALIASES).flatMap(([pageNumber, aliases]) =>
    aliases.map((alias) => [normalizeArabic(alias), Number(pageNumber)] as const)
  )
);

const ORDERED_PAGE_ALIASES = Array.from(PAGE_WORD_TO_NUMBER.entries()).sort((a, b) => b[0].length - a[0].length);

// Match common typos of صفحة: صفجه, صفخه, صفهه, سفحه, etc.
const PAGE_WORD_REGEX = /(?:ال)?[سص]ف[حجخه][هةا]/;
const PAGE_NUMERIC_REGEX = /(?:ال)?[سص]ف[حجخه][هةا]\s*(?:رقم\s*)?(\d+)/i;

const detectPageNumber = (question: string): number | undefined => {
  const questionWithNormalizedDigits = normalizeDigits(question);
  
  // Try numeric page detection with typo tolerance
  const numericMatch = questionWithNormalizedDigits.match(PAGE_NUMERIC_REGEX)
    || questionWithNormalizedDigits.match(/page\s*(?:number\s*)?(\d+)/i)
    // Fallback: just a bare number after رقم
    || questionWithNormalizedDigits.match(/رقم\s*(\d+)/i);

  if (numericMatch) {
    return parseInt(numericMatch[1], 10);
  }

  const normalizedQuestion = normalizeArabic(questionWithNormalizedDigits);
  const hasPageWord = PAGE_WORD_REGEX.test(normalizedQuestion) 
    || normalizedQuestion.includes("صفحه") 
    || normalizedQuestion.includes("page");
  
  if (!hasPageWord) {
    return undefined;
  }

  for (const [alias, pageNumber] of ORDERED_PAGE_ALIASES) {
    if (
      normalizedQuestion.includes(`صفحه ${alias}`)
      || normalizedQuestion.includes(`الصفحه ${alias}`)
      || normalizedQuestion.includes(`صفحات ${alias}`)
      || normalizedQuestion.includes(`page ${alias}`)
    ) {
      return pageNumber;
    }
  }

  return undefined;
};

export const stripPrefixes = (word: string) => {
  let value = word;
  if (
    value.startsWith("وال") || value.startsWith("بال") ||
    value.startsWith("فال") || value.startsWith("كال") || value.startsWith("لال")
  ) {
    value = value.slice(3);
  } else if (value.startsWith("ال")) {
    value = value.slice(2);
  } else if (/^[وبفلك]/.test(value)) {
    value = value.slice(1);
  }
  return value.length >= 2 ? value : word;
};

// Strip common Arabic plural/feminine suffixes to get singular stem
export const stripSuffixes = (word: string): string[] => {
  const stems: string[] = [word];
  // ات → ه (e.g. مكرونات → مكرونه)
  if (word.endsWith("ات") && word.length > 3) {
    stems.push(word.slice(0, -2) + "ه");
    stems.push(word.slice(0, -2));
  }
  // ين → (e.g. عاملين → عامل)
  if (word.endsWith("ين") && word.length > 3) {
    stems.push(word.slice(0, -2));
  }
  // ون → (e.g. مشتركون → مشترك)
  if (word.endsWith("ون") && word.length > 3) {
    stems.push(word.slice(0, -2));
  }
  return stems.filter(s => s.length >= 2);
};

const tokenize = (text: string) =>
  normalizeArabic(text).split(/\s+/).map(t => t.trim()).filter(t => t.length > 1);

const levenshteinDistance = (a: string, b: string) => {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
};

const hasSameLetters = (a: string, b: string) =>
  a.length === b.length && [...a].sort().join("") === [...b].sort().join("");

const isFuzzyMatch = (queryWord: string, targetWord: string) => {
  if (!queryWord || !targetWord) return false;
  if (queryWord === targetWord) return true;
  if (queryWord.includes(targetWord) || targetWord.includes(queryWord)) return true;
  if (Math.abs(queryWord.length - targetWord.length) > 2) return false;
  const samePrefix = queryWord.slice(0, 2) === targetWord.slice(0, 2);
  const sameLetters = hasSameLetters(queryWord, targetWord);
  const distance = levenshteinDistance(queryWord, targetWord);
  const maxDistance = Math.max(1, Math.min(2, Math.floor(Math.max(queryWord.length, targetWord.length) / 4)));
  return distance <= maxDistance && (samePrefix || sameLetters || queryWord[0] === targetWord[0]);
};

const getKeywordVariants = (word: string): string[] => {
  const stripped = stripPrefixes(word);
  const suffixVariants = stripSuffixes(stripped);
  const base = new Set([word, stripped, ...suffixVariants].filter(v => v.length > 1));

  // Direct synonym lookup (try all stem variants)
  for (const variant of Array.from(base)) {
    const synonyms = SYNONYM_REVERSE.get(variant);
    if (synonyms) {
      for (const syn of synonyms) {
        base.add(syn);
        base.add(stripPrefixes(syn));
      }
    }
  }

  // Fuzzy synonym lookup: if no synonyms found, try fuzzy matching against all synonym keys
  if (base.size <= 4) {
    for (const variant of [word, stripped, ...suffixVariants]) {
      if (variant.length < 2) continue;
      for (const [synKey, synValues] of SYNONYM_REVERSE.entries()) {
        if (isFuzzyMatch(variant, synKey)) {
          base.add(synKey);
          for (const sv of synValues) {
            base.add(sv);
            base.add(stripPrefixes(sv));
          }
        }
      }
    }
  }

  return Array.from(base);
};

export const extractQuestionKeywords = (question: string) => {
  const tokens = tokenize(question);
  const keywords = tokens
    .filter(token => !ARABIC_STOP_WORDS.has(token))
    .flatMap(token => getKeywordVariants(token));
  return Array.from(new Set(keywords));
};

// ══════════════════════════════════════════════════════════════
//  Intent Classification
// ══════════════════════════════════════════════════════════════
export type IntentType = "product_search" | "price_query" | "comparison" | "category_browse" | "offers" | "general";

const INTENT_PATTERNS: { type: IntentType; patterns: RegExp[] }[] = [
  {
    type: "comparison",
    patterns: [
      /ارخص|اغلى|اقل|اكثر|اكبر|اصغر|افضل|احسن|الفرق|مقارن/,
      /cheap|expens|compar|best|worst|differ/i,
    ],
  },
  {
    type: "price_query",
    patterns: [
      /بكام|سعر|تمن|ثمن|كام|price|cost|how much/i,
    ],
  },
  {
    type: "offers",
    patterns: [
      /عرض|عروض|خصم|تخفيض|خصومات|offer|deal|discount|sale/i,
    ],
  },
  {
    type: "category_browse",
    patterns: [
      /انواع|اصناف|اقسام|كل ال|جميع|ايه ال|وريني|اعرض|categories|types|all/i,
    ],
  },
  {
    type: "product_search",
    patterns: [
      /فين|عند|موجود|متاح|available|where|find/i,
    ],
  },
];

export const classifyIntent = (question: string): { type: IntentType; keywords: string[]; pageNumber?: number } => {
  const normalized = normalizeArabic(question);
  const keywords = extractQuestionKeywords(question);

  const pageNumber = detectPageNumber(question);

  for (const { type, patterns } of INTENT_PATTERNS) {
    if (patterns.some(p => p.test(normalized) || p.test(question))) {
      return { type, keywords, pageNumber };
    }
  }

  // If page number detected, treat as category_browse
  if (pageNumber) {
    return { type: "category_browse", keywords, pageNumber };
  }

  return { type: "general", keywords };
};

// Intent-specific prompt additions
export const INTENT_PROMPTS: Record<IntentType, string> = {
  comparison: `## تعليمات خاصة (مقارنة):
- رتب المنتجات من الأرخص للأغلى أو حسب ما يطلب المستخدم.
- وضّح الفرق في السعر بين المنتجات.
- إذا طلب "أرخص" أو "أغلى"، حدد المنتج مباشرة في أول سطر.`,
  
  price_query: `## تعليمات خاصة (سؤال عن سعر):
- اذكر السعر مباشرة في أول سطر بخط عريض.
- وضّح السعر قبل وبعد الخصم إن وجد.`,
  
  offers: `## تعليمات خاصة (عروض):
- ركز على المنتجات التي عليها خصم (لها سعر قبل وبعد الخصم).
- احسب نسبة الخصم إن أمكن.
- رتب من أعلى نسبة خصم لأقل.`,
  
  category_browse: `## تعليمات خاصة (تصفح فئة):
- اعرض كل المنتجات المتاحة في الفئة المطلوبة.
- رتبها في مجموعات فرعية إن أمكن.
- اذكر عدد المنتجات الإجمالي.`,
  
  product_search: `## تعليمات خاصة (بحث عن منتج):
- اذكر إذا كان المنتج متاح أم لا مباشرة.
- اعرض كل الأنواع المتاحة من هذا المنتج.`,
  
  general: "",
};

// ══════════════════════════════════════════════════════════════
//  Product Scoring (used on pre-filtered results)
// ══════════════════════════════════════════════════════════════
const buildProductSearchIndex = (product: MagazineProduct) => {
  const fields = [
    product.product_name ?? "",
    product.description ?? "",
    product.category ?? "",
    product.additional_info ?? "",
  ];
  const normalizedFields = fields.map(normalizeArabic).filter(Boolean);
  const combinedText = normalizedFields.join(" ");
  const tokens = Array.from(new Set(
    normalizedFields
      .flatMap(f => f.split(/\s+/))
      .flatMap(t => getKeywordVariants(t))
      .filter(t => t.length > 1)
  ));
  return { combinedText, tokens };
};

const scoreKeywordAgainstProduct = (keyword: string, productIndex: ReturnType<typeof buildProductSearchIndex>) => {
  let bestScore = 0;
  for (const variant of getKeywordVariants(keyword)) {
    if (productIndex.combinedText.includes(variant)) {
      bestScore = Math.max(bestScore, variant === keyword ? 5 : 4);
      continue;
    }
    if (productIndex.tokens.some(t => t.includes(variant) || variant.includes(t))) {
      bestScore = Math.max(bestScore, 3);
    }
    if (productIndex.tokens.some(t => isFuzzyMatch(variant, t))) {
      bestScore = Math.max(bestScore, 2.5);
    }
  }
  return bestScore;
};

export const getRelevantProducts = <T extends MagazineProduct>(products: T[], question: string) => {
  const keywords = extractQuestionKeywords(question);
  if (keywords.length === 0) return [];

  return products
    .map(product => {
      const productIndex = buildProductSearchIndex(product);
      const score = keywords.reduce((total, kw) => total + scoreKeywordAgainstProduct(kw, productIndex), 0);
      return { product, score };
    })
    .filter(e => e.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(e => e.product);
};
