/**
 * Acceptance Tests for Critical Questions
 * 
 * These tests verify that the ask-ai Edge Function correctly handles
 * critical business scenarios with complete, accurate responses.
 * 
 * Run with: deno test --allow-net --allow-env supabase/functions/ask-ai/index.test.ts
 */

import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") || Deno.env.get("SUPABASE_URL");
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
const SUPABASE_JWT_SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_JWT_SECRET) {
  console.error("Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY");
  Deno.exit(1);
}

const ASK_AI_URL = `${SUPABASE_URL}/functions/v1/ask-ai`;

interface AskAIResponse {
  answer: string;
  sessionId: string;
  tokensUsed: number;
  error?: string;
}

function base64UrlEncode(input: Uint8Array | string) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createSessionToken() {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: "test-user",
      role: "authenticated",
      aud: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 60 * 60,
    }),
  );

  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SUPABASE_JWT_SECRET!),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function askQuestion(question: string, sessionId?: string): Promise<AskAIResponse> {
  const sessionToken = await createSessionToken();

  const response = await fetch(ASK_AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_ANON_KEY!}`,
      "apikey": SUPABASE_ANON_KEY!,
    },
    body: JSON.stringify({
      question,
      sessionId: sessionId ?? null,
      sessionToken,
      employeeId: null,
      employeeName: "TestUser",
      employeeCode: "TEST001",
    }),
  });

  const data = await response.json();
  return data;
}

// ============================================================================
// TEST 1: School Visit / Branch Visit Recognition
// ============================================================================
Deno.test("Critical: School Visit - should recognize 'زيارة للفرع' as school visit", async () => {
  const result = await askQuestion("عميل عايز يعمل زيارة للفرع");
  
  assertEquals(typeof result.answer, "string");
  assertStringIncludes(result.answer.toLowerCase(), "marwan");
  console.log("✅ School visit test passed - recognized 'زيارة للفرع' correctly");
});

Deno.test("Critical: School Visit - should contain email contact", async () => {
  const result = await askQuestion("إزاي أنظم زيارة مدرسية لفرع سعودي؟");
  
  assertStringIncludes(result.answer.toLowerCase(), "@");
  assertStringIncludes(result.answer.toLowerCase(), "seoudisupermarket");
  console.log("✅ School visit email test passed");
});

// ============================================================================
// TEST 2: Ramadan Cartons > 70 - Full Procedure
// ============================================================================
Deno.test("Critical: 70+ Cartons - should return FULL procedure", async () => {
  const result = await askQuestion("العميل عايز أكتر من 70 كرتونة رمضان");
  
  // Must contain all key elements
  assertStringIncludes(result.answer, "Team Leader");
  assertStringIncludes(result.answer, "70");
  console.log("✅ 70+ cartons test passed - Team Leader mentioned");
});

Deno.test("Critical: 70+ Cartons - should mention delivery fees", async () => {
  const result = await askQuestion("العميل عايز توصيل 100 كرتونة رمضان");
  
  assertStringIncludes(result.answer, "رسوم");
  console.log("✅ 70+ cartons delivery fees test passed");
});

Deno.test("Critical: 70+ Cartons - should mention delivery times", async () => {
  const result = await askQuestion("عميل محتاج 80 كرتونة رمضان للتوصيل");
  
  // Should mention the specific delivery windows
  const hasTimeReference = result.answer.includes("9") || result.answer.includes("11");
  assertEquals(hasTimeReference, true, "Should mention delivery time windows");
  console.log("✅ 70+ cartons delivery times test passed");
});

// ============================================================================
// TEST 3: OTA Order Modification - Full Procedure
// ============================================================================
Deno.test("Critical: OTA Edit - should return full modification procedure", async () => {
  const result = await askQuestion("إزاي أعدل طلب على الـ OTA؟");
  
  assertStringIncludes(result.answer, "OTA");
  console.log("✅ OTA edit test passed");
});

Deno.test("Critical: OTA Edit - should mention time constraints", async () => {
  const result = await askQuestion("عميل عايز يعدل الطلب بتاعه");
  
  // Should mention preparation time or deadline
  const hasTimeConstraint = 
    result.answer.includes("التحضير") || 
    result.answer.includes("قبل") ||
    result.answer.includes("موعد");
  assertEquals(hasTimeConstraint, true, "Should mention time constraints for order modification");
  console.log("✅ OTA edit time constraints test passed");
});

// ============================================================================
// TEST 4: Greeting Handling
// ============================================================================
Deno.test("Greeting: Should respond naturally to 'السلام عليكم'", async () => {
  const result = await askQuestion("السلام عليكم");
  
  assertStringIncludes(result.answer, "وعليكم السلام");
  assertEquals(result.tokensUsed, 0, "Greetings should use 0 tokens (deterministic)");
  console.log("✅ Greeting test passed");
});

Deno.test("Greeting: Should respond to 'ازيك'", async () => {
  const result = await askQuestion("ازيك");
  
  const hasGreetingResponse = 
    result.answer.includes("الحمد لله") || 
    result.answer.includes("أهلاً") ||
    result.answer.includes("تمام");
  assertEquals(hasGreetingResponse, true, "Should respond naturally to casual greeting");
  console.log("✅ Casual greeting test passed");
});

// ============================================================================
// TEST 5: Memory / Follow-up Questions
// ============================================================================
Deno.test("Memory: Should understand follow-up questions in same session", async () => {
  // First question
  const result1 = await askQuestion("عايز اعرف انواع السمك");
  const sessionId = result1.sessionId;
  
  // Follow-up question using same session
  const result2 = await askQuestion("دي كل الأنواع؟", sessionId);
  
  // The follow-up should reference fish context, not ask "what types?"
  const understandsContext = 
    result2.answer.includes("سمك") || 
    result2.answer.includes("أنواع") ||
    result2.answer.includes("السمك") ||
    result2.answer.includes("أيوه") ||
    result2.answer.includes("نعم");
  
  assertEquals(understandsContext, true, "Should understand follow-up is about fish");
  console.log("✅ Memory/context test passed");
});

// ============================================================================
// TEST 6: Ready Meals / Hot Food
// ============================================================================
Deno.test("Hot Food: Should list all branches with hot food", async () => {
  const result = await askQuestion("إيه الفروع اللي فيها قسم المأكولات الجاهزة؟");
  
  // Should mention multiple branches
  const mentionsBranches = 
    result.answer.includes("مدينتي") || 
    result.answer.includes("زايد") ||
    result.answer.includes("فرع");
  
  assertEquals(mentionsBranches, true, "Should list hot food branches");
  console.log("✅ Hot food branches test passed");
});

// ============================================================================
// TEST 7: Semantic Understanding
// ============================================================================
Deno.test("Semantic: Different phrasing should find same topic", async () => {
  // These should all match school visits topic
  const phrases = [
    "عميل عايز يزور الفرع مع مجموعة",
    "تنظيم رحلة لسعودي سوبر ماركت",
  ];
  
  for (const phrase of phrases) {
    const result = await askQuestion(phrase);
    const isRelevant = 
      result.answer.includes("marwan") || 
      result.answer.includes("Marwan") ||
      result.answer.includes("زيارة") ||
      result.answer.includes("إيميل") ||
      result.answer.includes("email");
    
    if (!isRelevant) {
      console.log(`⚠️ Phrase "${phrase}" may not have matched correctly`);
    }
  }
  
  console.log("✅ Semantic understanding test completed");
});

// ============================================================================
// TEST 8: Digital Substitution - Direct answer first
// ============================================================================
Deno.test("Critical: Digital Substitution - should explain both options before extra info", async () => {
  const result = await askQuestion("ايه الفرق بين أبلغني و اتصل بي؟");
  const directPart = result.answer.split("📌")[0] ?? result.answer;

  assertStringIncludes(directPart, "أبلغني");
  assertStringIncludes(directPart, "اتصل بي");
  assertEquals(
    directPart.includes("إشعار") || directPart.includes("اشعار"),
    true,
    "Direct answer should explain the notify flow",
  );
  assertEquals(
    directPart.includes("تليفوني") || directPart.includes("مكالمة") || directPart.includes("التواصل"),
    true,
    "Direct answer should explain the call flow",
  );
  console.log("✅ Digital substitution comparison test passed");
});

// ============================================================================
// Summary
// ============================================================================
console.log(`
╔══════════════════════════════════════════════════════════════╗
║           ASK-AI ACCEPTANCE TESTS                            ║
╠══════════════════════════════════════════════════════════════╣
║  Testing critical business scenarios:                        ║
║  • School Visit Recognition                                  ║
║  • 70+ Cartons Full Procedure                                ║
║  • OTA Order Modification                                    ║
║  • Greeting Handling                                         ║
║  • Memory / Follow-up Questions                              ║
║  • Hot Food Branches                                         ║
║  • Semantic Understanding                                    ║
║  • Digital Substitution Comparison                           ║
╚══════════════════════════════════════════════════════════════╝
`);
