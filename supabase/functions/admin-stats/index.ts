// @ts-ignore Deno built-in serve
const serve = Deno.serve;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as bcrypt from "https://deno.land/x/bcrypt@v0.4.1/mod.ts";

// ─────────────────────────────────────────────────────────────
// CORS
// ─────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  "https://id-preview--825427ae-7b46-4215-b2a4-9b576025972f.lovable.app",
  "https://825427ae-7b46-4215-b2a4-9b576025972f.lovableproject.com",
  "https://talk-it-out-trainer.lovable.app",
];

function isAllowedOrigin(origin: string | null) {
  if (!origin) return false;
  return ALLOWED_ORIGINS.includes(origin);
}

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

// ─────────────────────────────────────────────────────────────
// JSON body helper (prevents huge payloads)
// ─────────────────────────────────────────────────────────────
async function readJsonWithLimit(req: Request, maxBytes: number) {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error("INVALID_CONTENT_TYPE");
  }
  const raw = await req.text();
  if (raw.length > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("INVALID_JSON");
  }
}

// ─────────────────────────────────────────────────────────────
// JWT Helpers (HS256 verify)
// ─────────────────────────────────────────────────────────────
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
    if (payload?.exp && typeof payload.exp === "number" && Date.now() / 1000 > payload.exp) return null;

    return payload;
  } catch {
    return null;
  }
}

function isNonEmptyString(v: unknown, maxLen: number) {
  return typeof v === "string" && v.trim().length > 0 && v.trim().length <= maxLen;
}

function normalizeRole(role: unknown): "admin" | "agent" | "employee" | "quality" | "leader" | null {
  if (role === "admin") return "admin";
  if (role === "agent") return "agent";
  if (role === "employee") return "employee";
  if (role === "quality") return "quality";
  if (role === "leader") return "leader";
  return null;
}
/** Build a map of employee_code (agent_id) → LOB from agent_credentials */
async function buildLobMap(supabase: any): Promise<Record<string, string>> {
  const { data } = await supabase
    .from("agent_credentials")
    .select("agent_id, lob")
    .not("lob", "is", null);
  const map: Record<string, string> = {};
  for (const row of data || []) {
    if (row.agent_id && row.lob) map[row.agent_id] = row.lob;
  }
  return map;
}

serve(async (req) => {
  const origin = req.headers.get("origin");

  // Preflight
  if (req.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) return new Response(null, { status: 204 });
    return new Response(null, { status: 204, headers: corsHeaders(origin!) });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Enforce allowed origins (browser calls)
  if (!isAllowedOrigin(origin)) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const headers = { ...corsHeaders(origin!), "Content-Type": "application/json" };

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) {
      return new Response(JSON.stringify({ error: "Server misconfigured" }), { status: 500, headers });
    }

    const supabase = createClient(supabaseUrl, serviceKey);

    // Read body with size limit
    const body = await readJsonWithLimit(req, 50_000); // 50KB
    const action = body?.action;

    // Health check ping (no auth needed)
    if (action === "ping") {
      return new Response(JSON.stringify({ status: "ok", ts: Date.now() }), { headers });
    }

    const sessionToken = body?.sessionToken;

    if (!isNonEmptyString(action, 100)) {
      return new Response(JSON.stringify({ error: "Invalid action" }), { status: 400, headers });
    }

    // ── Verify admin session token ──
    if (!isNonEmptyString(sessionToken, 5000)) {
      return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers });
    }

    const appJwtSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const claims = await verifyJwt(sessionToken, appJwtSecret);
    if (!claims) {
      return new Response(JSON.stringify({ error: "Invalid or expired session" }), { status: 401, headers });
    }

    const userRole = claims.role as string;
    const isAdminRole = userRole === "admin";
    const isQualityRole = userRole === "quality";
    const isLeaderRole = userRole === "leader";

    // Quality users can only access read-only actions
    const qualityAllowedActions = [
      "getSessions", "getSessionMessages", "getFeedback", "getQALog",
      "getBranchSessions", "getBranchSessionMessages", "getBranchQALog", "getBranchFeedback",
      "getTestAttempts", "getAgents",
    ];

    // Leader users can only access team-related actions
    const leaderAllowedActions = [
      "getLeaderTeamResults",
    ];

    if (!isAdminRole && !isQualityRole && !isLeaderRole) {
      return new Response(JSON.stringify({ error: "Access denied" }), { status: 403, headers });
    }

    if (isQualityRole && !qualityAllowedActions.includes(action)) {
      return new Response(JSON.stringify({ error: "Access denied" }), { status: 403, headers });
    }

    if (isLeaderRole && !leaderAllowedActions.includes(action)) {
      return new Response(JSON.stringify({ error: "Access denied" }), { status: 403, headers });
    }

    // ═══════════════════════════════════════
    // DASHBOARD STATS
    // ═══════════════════════════════════════
    if (action === "getStats") {
      const { count: totalChats } = await supabase.from("chat_sessions").select("*", { count: "exact", head: true });

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const { count: todayMessages } = await supabase
        .from("chat_messages")
        .select("*", { count: "exact", head: true })
        .gte("created_at", today.toISOString());

      const { count: knowledgeItems } = await supabase
        .from("knowledge_base")
        .select("*", { count: "exact", head: true })
        .eq("is_active", true);

      return new Response(
        JSON.stringify({
          totalChats: totalChats || 0,
          todayMessages: todayMessages || 0,
          knowledgeItems: knowledgeItems || 0,
        }),
        { headers },
      );
    }

    // ═══════════════════════════════════════
    // CHAT & MESSAGES
    // ═══════════════════════════════════════
    if (action === "getMessages") {
      // Fetch messages
      let allMessages: any[] = [];
      let from = 0;
      const PAGE_SIZE = 1000;
      const MAX_TOTAL = 50_000;

      while (true) {
        const { data: page, error: pageError } = await supabase
          .from("chat_messages")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);

        if (pageError) throw pageError;
        if (!page || page.length === 0) break;

        allMessages = allMessages.concat(page);
        if (page.length < PAGE_SIZE) break;

        from += PAGE_SIZE;
        if (allMessages.length >= MAX_TOTAL) break;
      }

      // Fetch session employee data for mapping
      const sessionIds = [...new Set(allMessages.map((m: any) => m.session_id).filter(Boolean))];
      const sessionMap: Record<string, { employee_name: string | null; employee_code: string | null }> = {};
      
      if (sessionIds.length > 0) {
        // Fetch in batches of 500
        for (let i = 0; i < sessionIds.length; i += 500) {
          const batch = sessionIds.slice(i, i + 500);
          const { data: sessions } = await supabase
            .from("chat_sessions")
            .select("id, employee_name, employee_code")
            .in("id", batch);
          if (sessions) {
            for (const s of sessions) {
              sessionMap[s.id] = { employee_name: s.employee_name, employee_code: s.employee_code };
            }
          }
        }
      }

      const lobMap = await buildLobMap(supabase);

      // Enrich messages with employee data
      const enriched = allMessages.map((m: any) => {
        const employee = sessionMap[m.session_id];
        const employeeCode = employee?.employee_code || null;

        return {
          ...m,
          employee_name: employee?.employee_name || null,
          employee_code: employeeCode,
          lob: employeeCode ? lobMap[employeeCode] || null : null,
        };
      });

      return new Response(JSON.stringify({ messages: enriched || [] }), { headers });
    }

    if (action === "getKnowledgeBase") {
      const { data, error } = await supabase
        .from("knowledge_base")
        .select("*")
        .eq("is_active", true)
        .order("category", { ascending: true });

      if (error) throw error;
      return new Response(JSON.stringify({ knowledge: data || [] }), { headers });
    }

    if (action === "getTopQuestions") {
      const { data, error } = await supabase
        .from("question_analytics")
        .select("question_text, times_asked, topic")
        .order("times_asked", { ascending: false })
        .limit(10);

      if (error) throw error;
      return new Response(JSON.stringify({ questions: data || [] }), { headers });
    }

    if (action === "analyzeQuestions") {
      const { data: messages, error } = await supabase
        .from("chat_messages")
        .select("content, created_at")
        .eq("role", "user")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const normalizeText = (text: string) => {
        return text
          .toLowerCase()
          .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
          .replace(/[إأآا]/g, "ا")
          .replace(/ى/g, "ي")
          .replace(/ة/g, "ه")
          .replace(/ؤ/g, "و")
          .replace(/ئ/g, "ي")
          .replace(/[؟?!.,،؛:]/g, "")
          .replace(/\s+/g, " ")
          .trim();
      };

      const extractKeywords = (text: string) => {
        const normalized = normalizeText(text);
        const stopWords = new Set([
          "ايه",
          "اي",
          "ازاي",
          "هل",
          "في",
          "من",
          "الي",
          "اللي",
          "على",
          "عن",
          "مع",
          "ده",
          "دي",
          "كده",
          "لو",
          "ممكن",
          "عايز",
          "عاوز",
          "انا",
          "هو",
          "هي",
          "بتاع",
          "بتاعه",
          "فين",
          "وين",
        ]);
        return normalized
          .split(" ")
          .filter((w) => w.length > 2 && !stopWords.has(w))
          .sort()
          .join(" ");
      };

      const questionGroups: Record<string, { representative: string; count: number; variations: string[] }> = {};

      for (const msg of messages || []) {
        const keywords = extractKeywords(msg.content);
        if (keywords.length < 3) continue;

        let foundGroup = false;
        for (const [key, group] of Object.entries(questionGroups)) {
          const keyWords = new Set(key.split(" "));
          const msgWords = new Set(keywords.split(" "));
          const intersection = [...keyWords].filter((w) => msgWords.has(w));
          const similarity = intersection.length / Math.max(keyWords.size, msgWords.size);

          if (similarity > 0.6) {
            group.count++;
            if (!group.variations.includes(msg.content) && group.variations.length < 3) {
              group.variations.push(msg.content);
            }
            foundGroup = true;
            break;
          }
        }

        if (!foundGroup) {
          questionGroups[keywords] = { representative: msg.content, count: 1, variations: [] };
        }
      }

      const sortedQuestions = Object.values(questionGroups)
        .sort((a, b) => b.count - a.count)
        .slice(0, 20)
        .map((q) => ({ question: q.representative, count: q.count, variations: q.variations }));

      return new Response(JSON.stringify({ analysis: sortedQuestions, totalQuestions: messages?.length || 0 }), {
        headers,
      });
    }

    // ═══════════════════════════════════════
    // FEEDBACK
    // ═══════════════════════════════════════
    if (action === "getFeedback") {
      const { data, error } = await supabase
        .from("chat_feedback")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      const lobMap = await buildLobMap(supabase);
      const enriched = (data || []).map((f: any) => ({ ...f, lob: f.employee_code ? lobMap[f.employee_code] || null : null }));
      return new Response(JSON.stringify({ feedback: enriched }), { headers });
    }

    if (action === "deleteFeedback") {
      const feedbackId = body?.feedbackId;
      if (!isNonEmptyString(feedbackId, 100)) {
        return new Response(JSON.stringify({ error: "Missing feedbackId" }), { status: 400, headers });
      }
      const { error } = await supabase.from("chat_feedback").delete().eq("id", feedbackId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "replyToFeedback") {
      const feedbackId = body?.feedbackId;
      const replyText = body?.replyText;

      if (!isNonEmptyString(feedbackId, 100) || !isNonEmptyString(replyText, 5000)) {
        return new Response(JSON.stringify({ error: "feedbackId and replyText are required" }), { status: 400, headers });
      }

      const replyAt = new Date().toISOString();
      const { data, error } = await supabase
        .from("chat_feedback")
        .update({
          admin_reply: replyText.trim(),
          admin_reply_at: replyAt,
          reply_read_at: null,
        })
        .eq("id", feedbackId)
        .select("id, admin_reply, admin_reply_at")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return new Response(JSON.stringify({ error: "Feedback not found" }), { status: 404, headers });
      }

      return new Response(JSON.stringify({ success: true, feedback: data }), { headers });
    }

    if (action === "deleteAllFeedback") {
      const { error } = await supabase.from("chat_feedback").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // CLEAR ALL DATA
    // ═══════════════════════════════════════
    if (action === "clearAllData") {
      await supabase.from("chat_messages").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("chat_sessions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("question_analytics").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      return new Response(JSON.stringify({ success: true, message: "All data cleared" }), { headers });
    }

    // ═══════════════════════════════════════
    // SESSIONS
    // ═══════════════════════════════════════
    if (action === "getSessions") {
      const { data, error } = await supabase
        .from("chat_sessions")
        .select("id, employee_name, employee_code, started_at, ended_at, total_messages")
        .order("started_at", { ascending: false })
        .limit(100);

      if (error) throw error;
      return new Response(JSON.stringify({ sessions: data || [] }), { headers });
    }

    if (action === "getSessionMessages") {
      const sessionId = body?.sessionId;
      if (!isNonEmptyString(sessionId, 100)) {
        return new Response(JSON.stringify({ error: "sessionId required" }), { status: 400, headers });
      }
      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, role, content, created_at")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return new Response(JSON.stringify({ messages: data || [] }), { headers });
    }

    if (action === "getQALog") {
      const { data: allMessages, error } = await supabase
        .from("chat_messages")
        .select("id, session_id, role, content, created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;

      const sessionIds = [...new Set((allMessages || []).map((m: any) => m.session_id))];
      let sessionsMap: Record<string, any> = {};
      if (sessionIds.length > 0) {
        const { data: sessionsData } = await supabase
          .from("chat_sessions")
          .select("id, employee_name, employee_code")
          .in("id", sessionIds.slice(0, 200));
        for (const s of sessionsData || []) sessionsMap[s.id] = s;
      }

      const { data: feedbackData } = await supabase
        .from("chat_feedback")
        .select("id, session_id, question, user_note, created_at")
        .order("created_at", { ascending: false })
        .limit(1000);

      const feedbackMap: Record<string, any> = {};
      for (const fb of feedbackData || []) feedbackMap[`${fb.session_id}_${fb.question}`] = fb;

      const msgsBySession: Record<string, any[]> = {};
      for (const m of allMessages || []) {
        if (!msgsBySession[m.session_id]) msgsBySession[m.session_id] = [];
        msgsBySession[m.session_id].push(m);
      }

      const qaLog: any[] = [];
      for (const [sessionId, msgs] of Object.entries(msgsBySession)) {
        msgs.sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        const session = sessionsMap[sessionId];
        for (let i = 0; i < msgs.length - 1; i++) {
          if (msgs[i].role === "user" && msgs[i + 1].role === "assistant") {
            const q = msgs[i].content;
            const feedbackKey = `${sessionId}_${q}`;
            qaLog.push({
              id: msgs[i].id, question: q, answer: msgs[i + 1].content,
              created_at: msgs[i].created_at,
              employee_name: session?.employee_name || null,
              employee_code: session?.employee_code || null,
              feedback: feedbackMap[feedbackKey]?.user_note || null,
              has_feedback: !!feedbackMap[feedbackKey],
            });
          }
        }
      }
      const lobMap = await buildLobMap(supabase);
      for (const item of qaLog) { item.lob = item.employee_code ? lobMap[item.employee_code] || null : null; }
      qaLog.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return new Response(JSON.stringify({ qaLog: qaLog.slice(0, 500) }), { headers });
    }

    // ═══════════════════════════════════════
    // AGENT MANAGEMENT
    // ═══════════════════════════════════════
    if (action === "getAgents") {
      const { data, error } = await supabase
        .from("agent_credentials")
        .select("id, username, agent_name, agent_id, is_active, role, created_at, updated_at, lob")
        .order("created_at", { ascending: false });

      if (error) throw error;
      return new Response(JSON.stringify({ agents: data || [] }), { headers });
    }

    if (action === "createAgent") {
      const { username, password, agent_name, agent_id, role } = body;

      if (
        !isNonEmptyString(username, 100) ||
        !isNonEmptyString(password, 200) ||
        !isNonEmptyString(agent_name, 200) ||
        !isNonEmptyString(agent_id, 100)
      ) {
        return new Response(JSON.stringify({ error: "All fields required" }), { status: 400, headers });
      }

      const normalizedRole = normalizeRole(role) ?? "agent"; // default agent (employee)
      const hashedPassword = bcrypt.hashSync(String(password));

      const { data: insertedData, error } = await supabase.from("agent_credentials").insert({
        username: String(username).trim(),
        password_hash: hashedPassword,
        agent_name: String(agent_name).trim(),
        agent_id: String(agent_id).trim(),
        role: normalizedRole,
      }).select("id").single();

      if (error) {
        if ((error as any).code === "23505") {
          return new Response(JSON.stringify({ error: "Username or Agent ID already exists" }), {
            status: 409,
            headers,
          });
        }
        throw error;
      }

      return new Response(JSON.stringify({ success: true, agent: insertedData }), { headers });
    }

    if (action === "deleteAgent") {
      const agentId = body?.agentId;
      if (!isNonEmptyString(agentId, 100)) {
        return new Response(JSON.stringify({ error: "agentId required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("agent_credentials").delete().eq("id", agentId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "resetAgentPassword") {
      const { agentId, newPassword } = body;
      if (!isNonEmptyString(agentId, 100) || !isNonEmptyString(newPassword, 200)) {
        return new Response(JSON.stringify({ error: "agentId and newPassword required" }), { status: 400, headers });
      }
      const hashedPassword = bcrypt.hashSync(String(newPassword));
      const { error } = await supabase
        .from("agent_credentials")
        .update({ password_hash: hashedPassword })
        .eq("id", agentId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "toggleAgentActive") {
      const { agentId, isActive } = body;
      if (!isNonEmptyString(agentId, 100) || typeof isActive !== "boolean") {
        return new Response(JSON.stringify({ error: "agentId and isActive required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("agent_credentials").update({ is_active: isActive }).eq("id", agentId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "toggleAgentRole") {
      const { agentId, newRole } = body;
      const nr = normalizeRole(newRole);
      if (!isNonEmptyString(agentId, 100) || !nr) {
        return new Response(JSON.stringify({ error: "agentId and valid newRole required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("agent_credentials").update({ role: nr }).eq("id", agentId);
      if (error) {
        console.error("toggleAgentRole DB error:", JSON.stringify(error));
        throw new Error(error.message || "DB update failed");
      }
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // QUESTION BANK
    // ═══════════════════════════════════════
    if (action === "getQuestions") {
      const { data, error } = await supabase
        .from("test_questions")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return new Response(JSON.stringify({ questions: data || [] }), { headers });
    }

    if (action === "createQuestion") {
      const payload = body?.payload;
      if (!payload || typeof payload !== "object") {
        return new Response(JSON.stringify({ error: "payload required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("test_questions").insert(payload);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "updateQuestion") {
      const { questionId, payload } = body;
      if (!isNonEmptyString(questionId, 100) || !payload || typeof payload !== "object") {
        return new Response(JSON.stringify({ error: "questionId and payload required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("test_questions").update(payload).eq("id", questionId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteQuestion") {
      const questionId = body?.questionId;
      if (!isNonEmptyString(questionId, 100)) {
        return new Response(JSON.stringify({ error: "questionId required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("test_questions").delete().eq("id", questionId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "toggleQuestionActive") {
      const { questionId, isActive } = body;
      if (!isNonEmptyString(questionId, 100) || typeof isActive !== "boolean") {
        return new Response(JSON.stringify({ error: "questionId and isActive required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("test_questions").update({ is_active: isActive }).eq("id", questionId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // ALL KNOWLEDGE BASE DATA
    // ═══════════════════════════════════════
    if (action === "getAllKnowledgeBase") {
      const { data, error } = await supabase
        .from("knowledge_base")
        .select("id, title, category, content, keywords, is_active, aliases, entities, intent_type, topic_id, channel, priority")
        .order("category")
        .order("title");
      if (error) throw error;
      return new Response(JSON.stringify({ items: data || [] }), { headers });
    }

    if (action === "createKBItem") {
      const { category, title, content, keywords } = body;
      if (!isNonEmptyString(category, 200) || !isNonEmptyString(title, 500) || !isNonEmptyString(content, 50000)) {
        return new Response(JSON.stringify({ error: "category, title, and content required" }), { status: 400, headers });
      }
      const { data, error } = await supabase.from("knowledge_base").insert({
        category: String(category).trim(),
        title: String(title).trim(),
        content: String(content).trim(),
        keywords: Array.isArray(keywords) ? keywords.map((k: any) => String(k).trim()).filter(Boolean) : null,
        is_active: true,
      }).select("id").single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, id: data?.id }), { headers });
    }

    if (action === "updateKBItem") {
      const { itemId, payload } = body;
      if (!isNonEmptyString(itemId, 100) || !payload || typeof payload !== "object") {
        return new Response(JSON.stringify({ error: "itemId and payload required" }), { status: 400, headers });
      }
      const allowed: Record<string, any> = {};
      if (typeof payload.category === "string") allowed.category = payload.category.trim();
      if (typeof payload.title === "string") allowed.title = payload.title.trim();
      if (typeof payload.content === "string") allowed.content = payload.content.trim();
      if (Array.isArray(payload.keywords)) allowed.keywords = payload.keywords.map((k: any) => String(k).trim()).filter(Boolean);
      if (typeof payload.is_active === "boolean") allowed.is_active = payload.is_active;
      if (Array.isArray(payload.aliases)) allowed.aliases = payload.aliases.map((a: any) => String(a).trim()).filter(Boolean);
      if (Array.isArray(payload.entities)) allowed.entities = payload.entities.map((e: any) => String(e).trim()).filter(Boolean);
      if (typeof payload.intent_type === "string") allowed.intent_type = payload.intent_type.trim() || null;
      if (typeof payload.topic_id === "string") allowed.topic_id = payload.topic_id.trim() || null;
      if (typeof payload.channel === "string") allowed.channel = payload.channel.trim() || null;
      if (typeof payload.priority === "number") allowed.priority = payload.priority;
      const { error } = await supabase.from("knowledge_base").update(allowed).eq("id", itemId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteKBItem") {
      const itemId = body?.itemId;
      if (!isNonEmptyString(itemId, 100)) {
        return new Response(JSON.stringify({ error: "itemId required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("knowledge_base").delete().eq("id", itemId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteKBCategory") {
      const category = body?.category;
      if (!isNonEmptyString(category, 200)) {
        return new Response(JSON.stringify({ error: "category required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("knowledge_base").delete().eq("category", String(category).trim());
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "renameKBCategory") {
      const { oldName, newName } = body;
      if (!isNonEmptyString(oldName, 200) || !isNonEmptyString(newName, 200)) {
        return new Response(JSON.stringify({ error: "oldName and newName required" }), { status: 400, headers });
      }
      const { error } = await supabase
        .from("knowledge_base")
        .update({ category: String(newName).trim() })
        .eq("category", String(oldName).trim());
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "toggleKBCategory") {
      const { category, is_active } = body;
      if (!isNonEmptyString(category, 200) || typeof is_active !== "boolean") {
        return new Response(JSON.stringify({ error: "category and is_active required" }), { status: 400, headers });
      }
      const { error } = await supabase
        .from("knowledge_base")
        .update({ is_active })
        .eq("category", String(category).trim());
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // FAQ MANAGEMENT
    // ═══════════════════════════════════════
    if (action === "getAllCategories") {
      const { data, error } = await supabase
        .from("faq_categories")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ categories: data || [] }), { headers });
    }

    if (action === "createCategory") {
      const payload = body?.payload;
      if (!payload || typeof payload !== "object") {
        return new Response(JSON.stringify({ error: "payload required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("faq_categories").insert(payload);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "updateCategory") {
      const { categoryId, payload } = body;
      if (!isNonEmptyString(categoryId, 100) || !payload || typeof payload !== "object") {
        return new Response(JSON.stringify({ error: "categoryId and payload required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("faq_categories").update(payload).eq("id", categoryId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteCategory") {
      const categoryId = body?.categoryId;
      if (!isNonEmptyString(categoryId, 100)) {
        return new Response(JSON.stringify({ error: "categoryId required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("faq_categories").delete().eq("id", categoryId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "toggleCategoryActive") {
      const { categoryId, isActive } = body;
      if (!isNonEmptyString(categoryId, 100) || typeof isActive !== "boolean") {
        return new Response(JSON.stringify({ error: "categoryId and isActive required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("faq_categories").update({ is_active: isActive }).eq("id", categoryId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "reorderCategories") {
      const updates = body?.updates;
      if (!Array.isArray(updates)) {
        return new Response(JSON.stringify({ error: "updates array required" }), { status: 400, headers });
      }
      for (const u of updates) {
        if (!u || typeof u !== "object") continue;
        if (!isNonEmptyString((u as any).id, 100)) continue;
        if (typeof (u as any).sort_order !== "number") continue;
        await supabase
          .from("faq_categories")
          .update({ sort_order: (u as any).sort_order })
          .eq("id", (u as any).id);
      }
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // TEST REPORTS (Admin)
    // ═══════════════════════════════════════
    if (action === "getTestAttempts") {
      const { data, error } = await supabase
        .from("test_attempts")
        .select("*")
        .eq("status", "completed")
        .order("completed_at", { ascending: false });
      if (error) throw error;
      return new Response(JSON.stringify({ attempts: data || [] }), { headers });
    }

    if (action === "deleteTestAttempt") {
      const attemptId = body?.attemptId;
      if (!isNonEmptyString(attemptId, 100)) {
        return new Response(JSON.stringify({ error: "attemptId required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("test_attempts").delete().eq("id", attemptId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteAllTestAttempts") {
      const { error } = await supabase.from("test_attempts").delete().eq("status", "completed");
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // USAGE STATS
    // ═══════════════════════════════════════
    if (action === "getUsageLogs") {
      // Pagination loop to fetch ALL logs beyond the 1000-row default limit
      let allLogs: any[] = [];
      let from = 0;
      const batchSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from("ai_usage_logs")
          .select("*")
          .eq("function_name", "ask-ai")
          .order("created_at", { ascending: false })
          .range(from, from + batchSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allLogs = allLogs.concat(data);
        if (data.length < batchSize) break;
        from += batchSize;
      }
      return new Response(JSON.stringify({ logs: allLogs }), { headers });
    }

    if (action === "deleteUsageLogs") {
      const { error } = await supabase.from("ai_usage_logs").delete().eq("function_name", "ask-ai");
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // EXPORT ALL DATA
    // ═══════════════════════════════════════
    if (action === "exportAllData") {
      const tables = [
        "knowledge_base",
        "employees",
        "chat_sessions",
        "chat_messages",
        "chat_feedback",
        "ai_usage_logs",
        "faq_categories",
        "test_questions",
        "test_attempts",
        "agent_credentials",
        "question_analytics",
        "quiz_results",
        "simulation_sessions",
      ];

      const result: Record<string, any[]> = {};

      for (const table of tables) {
        let allRows: any[] = [];
        let from = 0;
        const PAGE = 1000;
        while (true) {
          const { data: page, error } = await supabase
            .from(table)
            .select("*")
            .order("created_at", { ascending: false })
            .range(from, from + PAGE - 1);
          if (error) {
            // Some tables might not have created_at, try without order
            const { data: page2, error: error2 } = await supabase
              .from(table)
              .select("*")
              .range(from, from + PAGE - 1);
            if (error2) break;
            if (!page2 || page2.length === 0) break;
            allRows = allRows.concat(page2);
            if (page2.length < PAGE) break;
          } else {
            if (!page || page.length === 0) break;
            allRows = allRows.concat(page);
            if (page.length < PAGE) break;
          }
          from += PAGE;
          if (allRows.length >= 50000) break;
        }
        // Strip sensitive fields before sending to client
        if (table === "agent_credentials") {
          allRows = allRows.map(({ password_hash, ...rest }) => rest);
        }
        result[table] = allRows;
      }

      return new Response(JSON.stringify({ tables: result }), { headers });
    }

    // ═══════════════════════════════════════
    // APP SETTINGS
    // ═══════════════════════════════════════
    if (action === "getSettings") {
      const key = body?.key;
      if (!isNonEmptyString(key, 100)) {
        return new Response(JSON.stringify({ error: "key required" }), { status: 400, headers });
      }
      const { data, error } = await supabase.from("app_settings").select("value").eq("key", key).single();
      if (error && (error as any).code !== "PGRST116") throw error;
      return new Response(JSON.stringify({ value: data?.value ?? null }), { headers });
    }

    if (action === "saveSettings") {
      const { key, value } = body;
      if (!isNonEmptyString(key, 100)) {
        return new Response(JSON.stringify({ error: "key required" }), { status: 400, headers });
      }

      const { data: existing } = await supabase.from("app_settings").select("id").eq("key", key).single();

      if (existing) {
        const { error } = await supabase
          .from("app_settings")
          .update({ value, updated_at: new Date().toISOString() })
          .eq("key", key);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("app_settings").insert({ key, value });
        if (error) throw error;
      }

      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // MAGAZINE CHAT SESSIONS
    // ═══════════════════════════════════════
    if (action === "getMagazineSessions") {
      const { data, error } = await supabase
        .from("magazine_chat_sessions")
        .select("id, employee_name, employee_code, started_at, total_messages, magazine_id")
        .order("started_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return new Response(JSON.stringify({ sessions: data || [] }), { headers });
    }

    if (action === "getMagazineSessionMessages") {
      const sessionId = body?.sessionId;
      if (!isNonEmptyString(sessionId, 100)) {
        return new Response(JSON.stringify({ error: "sessionId required" }), { status: 400, headers });
      }
      const { data, error } = await supabase
        .from("magazine_chat_messages")
        .select("id, role, content, created_at")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ messages: data || [] }), { headers });
    }

    if (action === "getMagazineQALog") {
      // Get all Q&A pairs: join messages in pairs (user then assistant)
      const { data: allMessages, error } = await supabase
        .from("magazine_chat_messages")
        .select("id, session_id, role, content, created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;

      // Get session info for employee names
      const sessionIds = [...new Set((allMessages || []).map((m: any) => m.session_id))];
      let sessionsMap: Record<string, any> = {};
      if (sessionIds.length > 0) {
        const { data: sessionsData } = await supabase
          .from("magazine_chat_sessions")
          .select("id, employee_name, employee_code, magazine_id")
          .in("id", sessionIds.slice(0, 200));
        for (const s of sessionsData || []) {
          sessionsMap[s.id] = s;
        }
      }

      // Get feedback mapped by session
      const { data: feedbackData } = await supabase
        .from("magazine_chat_feedback")
        .select("id, session_id, question, user_note, created_at")
        .order("created_at", { ascending: false })
        .limit(1000);
      
      // Build feedback lookup: question text -> feedback
      const feedbackMap: Record<string, any> = {};
      for (const fb of feedbackData || []) {
        const key = `${fb.session_id}_${fb.question}`;
        feedbackMap[key] = fb;
      }

      // Group messages by session, then pair user+assistant
      const msgsBySession: Record<string, any[]> = {};
      for (const m of allMessages || []) {
        if (!msgsBySession[m.session_id]) msgsBySession[m.session_id] = [];
        msgsBySession[m.session_id].push(m);
      }

      const qaLog: any[] = [];
      for (const [sessionId, msgs] of Object.entries(msgsBySession)) {
        // Sort ascending within session
        msgs.sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        const session = sessionsMap[sessionId];
        for (let i = 0; i < msgs.length - 1; i++) {
          if (msgs[i].role === "user" && msgs[i + 1].role === "assistant") {
            const q = msgs[i].content;
            const feedbackKey = `${sessionId}_${q}`;
            qaLog.push({
              id: msgs[i].id,
              question: q,
              answer: msgs[i + 1].content,
              created_at: msgs[i].created_at,
              employee_name: session?.employee_name || null,
              employee_code: session?.employee_code || null,
              magazine_id: session?.magazine_id || null,
              feedback: feedbackMap[feedbackKey]?.user_note || null,
              has_feedback: !!feedbackMap[feedbackKey],
            });
          }
        }
      }

      // Sort by date descending
      qaLog.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      return new Response(JSON.stringify({ qaLog: qaLog.slice(0, 500) }), { headers });
    }

    if (action === "getMagazineFeedback") {
      const { data, error } = await supabase
        .from("magazine_chat_feedback")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return new Response(JSON.stringify({ feedback: data || [] }), { headers });
    }

    if (action === "deleteMagazineFeedback") {
      const feedbackId = body?.feedbackId;
      if (!isNonEmptyString(feedbackId, 100)) {
        return new Response(JSON.stringify({ error: "Missing feedbackId" }), { status: 400, headers });
      }
      const { error } = await supabase.from("magazine_chat_feedback").delete().eq("id", feedbackId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteAllMagazineFeedback") {
      const { error } = await supabase.from("magazine_chat_feedback").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteAllMagazineConversations") {
      await supabase.from("magazine_chat_messages").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("magazine_chat_sessions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // BRANCH CHAT ACTIONS
    // ═══════════════════════════════════════
    if (action === "getBranchSessions") {
      const { data, error } = await supabase
        .from("branch_chat_sessions")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      const lobMap = await buildLobMap(supabase);
      const enriched = (data || []).map((s: any) => ({ ...s, lob: s.employee_code ? lobMap[s.employee_code] || null : null }));
      return new Response(JSON.stringify({ sessions: enriched }), { headers });
    }

    if (action === "getBranchSessionMessages") {
      const sessionId = body?.sessionId;
      if (!isNonEmptyString(sessionId, 100)) {
        return new Response(JSON.stringify({ error: "Missing sessionId" }), { status: 400, headers });
      }
      const { data, error } = await supabase
        .from("branch_chat_messages")
        .select("*")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ messages: data || [] }), { headers });
    }

    if (action === "getBranchQALog") {
      const { data: allMessages, error } = await supabase
        .from("branch_chat_messages")
        .select("id, session_id, role, content, created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;

      const sessionIds = [...new Set((allMessages || []).map((m: any) => m.session_id))];
      let sessionsMap: Record<string, any> = {};
      if (sessionIds.length > 0) {
        const { data: sessionsData } = await supabase
          .from("branch_chat_sessions")
          .select("id, employee_name, employee_code")
          .in("id", sessionIds.slice(0, 200));
        for (const s of sessionsData || []) sessionsMap[s.id] = s;
      }

      const { data: feedbackData } = await supabase
        .from("branch_chat_feedback")
        .select("id, session_id, question, user_note, created_at")
        .order("created_at", { ascending: false })
        .limit(1000);

      const feedbackMap: Record<string, any> = {};
      for (const fb of feedbackData || []) feedbackMap[`${fb.session_id}_${fb.question}`] = fb;

      const msgsBySession: Record<string, any[]> = {};
      for (const m of allMessages || []) {
        if (!msgsBySession[m.session_id]) msgsBySession[m.session_id] = [];
        msgsBySession[m.session_id].push(m);
      }

      const qaLog: any[] = [];
      for (const [sessionId, msgs] of Object.entries(msgsBySession)) {
        msgs.sort((a: any, b: any) => {
          const timeDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          if (timeDiff !== 0) return timeDiff;
          // If same timestamp, ensure user comes before assistant
          if (a.role === "user" && b.role === "assistant") return -1;
          if (a.role === "assistant" && b.role === "user") return 1;
          return 0;
        });
        const session = sessionsMap[sessionId];
        for (let i = 0; i < msgs.length - 1; i++) {
          if (msgs[i].role === "user" && msgs[i + 1].role === "assistant") {
            const q = msgs[i].content;
            const feedbackKey = `${sessionId}_${q}`;
            qaLog.push({
              id: msgs[i].id, question: q, answer: msgs[i + 1].content,
              created_at: msgs[i].created_at,
              employee_name: session?.employee_name || null,
              employee_code: session?.employee_code || null,
              feedback: feedbackMap[feedbackKey]?.user_note || null,
              has_feedback: !!feedbackMap[feedbackKey],
            });
          }
        }
      }
      const lobMap2 = await buildLobMap(supabase);
      for (const item of qaLog) { item.lob = item.employee_code ? lobMap2[item.employee_code] || null : null; }
      qaLog.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return new Response(JSON.stringify({ qaLog: qaLog.slice(0, 500) }), { headers });
    }

    if (action === "getBranchFeedback") {
      const { data, error } = await supabase
        .from("branch_chat_feedback")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      const lobMap3 = await buildLobMap(supabase);
      const enriched = (data || []).map((f: any) => ({ ...f, lob: f.employee_code ? lobMap3[f.employee_code] || null : null }));
      return new Response(JSON.stringify({ feedback: enriched }), { headers });
    }

    if (action === "deleteBranchFeedback") {
      const feedbackId = body?.feedbackId;
      if (!isNonEmptyString(feedbackId, 100)) {
        return new Response(JSON.stringify({ error: "Missing feedbackId" }), { status: 400, headers });
      }
      const { error } = await supabase.from("branch_chat_feedback").delete().eq("id", feedbackId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "deleteAllBranchFeedback") {
      const { error } = await supabase.from("branch_chat_feedback").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    if (action === "replyToBranchFeedback") {
      const feedbackId = body?.feedbackId;
      const replyText = body?.replyText;

      if (!isNonEmptyString(feedbackId, 100) || !isNonEmptyString(replyText, 5000)) {
        return new Response(JSON.stringify({ error: "feedbackId and replyText are required" }), { status: 400, headers });
      }

      const replyAt = new Date().toISOString();
      const { data, error } = await supabase
        .from("branch_chat_feedback")
        .update({
          admin_reply: replyText.trim(),
          admin_reply_at: replyAt,
          reply_read_at: null,
        })
        .eq("id", feedbackId)
        .select("id, admin_reply, admin_reply_at")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return new Response(JSON.stringify({ error: "Feedback not found" }), { status: 404, headers });
      }

      return new Response(JSON.stringify({ success: true, feedback: data }), { headers });
    }

    if (action === "deleteAllBranchConversations") {
      await supabase.from("branch_chat_messages").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("branch_chat_sessions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // TEAM MANAGEMENT (Admin)
    // ═══════════════════════════════════════
    if (action === "getTeamMembers") {
      const leaderId = body?.leaderId;
      if (!isNonEmptyString(leaderId, 100)) {
        return new Response(JSON.stringify({ error: "leaderId required" }), { status: 400, headers });
      }
      const { data, error } = await supabase
        .from("team_members")
        .select("id, member_id")
        .eq("leader_id", leaderId);
      if (error) throw error;
      return new Response(JSON.stringify({ members: data || [] }), { headers });
    }

    if (action === "setTeamMembers") {
      const { leaderId, memberIds } = body;
      if (!isNonEmptyString(leaderId, 100) || !Array.isArray(memberIds)) {
        return new Response(JSON.stringify({ error: "leaderId and memberIds required" }), { status: 400, headers });
      }
      // Delete existing team members
      await supabase.from("team_members").delete().eq("leader_id", leaderId);
      // Insert new team members
      if (memberIds.length > 0) {
        const rows = memberIds
          .filter((id: any) => typeof id === "string" && id.trim().length > 0)
          .map((memberId: string) => ({ leader_id: leaderId, member_id: memberId }));
        if (rows.length > 0) {
          const { error } = await supabase.from("team_members").insert(rows);
          if (error) throw error;
        }
      }
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // LEADER TEAM RESULTS
    // ═══════════════════════════════════════
    if (action === "getLeaderTeamResults") {
      const leaderId = claims.sub as string;
      // Get team member IDs
      const { data: teamData, error: teamError } = await supabase
        .from("team_members")
        .select("member_id")
        .eq("leader_id", leaderId);
      if (teamError) throw teamError;
      
      const memberIds = (teamData || []).map((t: any) => t.member_id);
      if (memberIds.length === 0) {
        return new Response(JSON.stringify({ members: [], attempts: [] }), { headers });
      }

      // Get member details
      const { data: membersData } = await supabase
        .from("agent_credentials")
        .select("id, agent_name, agent_id, lob")
        .in("id", memberIds);

      // Get agent_ids for matching test_attempts
      const agentIds = (membersData || []).map((m: any) => m.agent_id);
      
      // Get test attempts for team members
      const { data: attemptsData } = await supabase
        .from("test_attempts")
        .select("*")
        .eq("status", "completed")
        .in("agent_id", agentIds)
        .order("completed_at", { ascending: false });

      return new Response(JSON.stringify({ 
        members: membersData || [], 
        attempts: attemptsData || [] 
      }), { headers });
    }

    // ═══════════════════════════════════════
    // UPDATE AGENT LOB (Structure Panel)
    // ═══════════════════════════════════════
    if (action === "updateAgentLob") {
      const { agentId, lob } = body;
      if (!isNonEmptyString(agentId, 100)) {
        return new Response(JSON.stringify({ error: "agentId required" }), { status: 400, headers });
      }
      const { error } = await supabase.from("agent_credentials").update({ lob: lob || null }).eq("id", agentId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), { headers });
    }

    // ═══════════════════════════════════════
    // GET ALL TEAMS (Structure Panel)
    // ═══════════════════════════════════════
    if (action === "getAllTeams") {
      const { data, error } = await supabase.from("team_members").select("leader_id, member_id");
      if (error) throw error;
      return new Response(JSON.stringify({ teams: data || [] }), { headers });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), { status: 400, headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const safeOrigin = isAllowedOrigin(req.headers.get("origin")) ? req.headers.get("origin")! : ALLOWED_ORIGINS[0];
    const errHeaders = { ...corsHeaders(safeOrigin), "Content-Type": "application/json" };

    if (msg === "INVALID_CONTENT_TYPE") {
      return new Response(JSON.stringify({ error: "Invalid content type" }), { status: 415, headers: errHeaders });
    }
    if (msg === "PAYLOAD_TOO_LARGE") {
      return new Response(JSON.stringify({ error: "Payload too large" }), { status: 413, headers: errHeaders });
    }
    if (msg === "INVALID_JSON") {
      return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: errHeaders });
    }

    console.error("admin-stats: unexpected error", String(err), (err as Error)?.stack || "");
    return new Response(JSON.stringify({ error: "Unexpected error" }), { status: 500, headers: errHeaders });
  }
});
