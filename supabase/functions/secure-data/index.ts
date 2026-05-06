import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://id-preview--825427ae-7b46-4215-b2a4-9b576025972f.lovable.app",
  "https://825427ae-7b46-4215-b2a4-9b576025972f.lovableproject.com",
  "https://talk-it-out-trainer.lovable.app",
];

function makeCorsHeaders(origin: string | null) {
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin || "") ? origin! : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
  };
}

// ── JWT Helpers ──────────────────────────────────────────────
function base64urlDecode(str: string): Uint8Array {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

async function verifyJwt(
  token: string,
  secret: string
): Promise<Record<string, unknown> | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64urlDecode(sig),
      new TextEncoder().encode(`${header}.${body}`)
    );
    if (!valid) return null;
    const payload = JSON.parse(
      new TextDecoder().decode(base64urlDecode(body))
    );
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  const corsHeaders = makeCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const action = body?.action as string;
    const sessionToken = body?.sessionToken as string;

    if (!action || typeof action !== "string" || action.length > 100) {
      return new Response(
        JSON.stringify({ error: "Invalid action" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Actions that DON'T require auth (public data for test-takers) ──
    const publicActions = ["getTestSettings"];

    // ── Verify session token for non-public actions ──
    let claims: Record<string, unknown> | null = null;
    let authenticatedUserId: string | null = null;
    let authenticatedAgentId: string | null = null;
    let authenticatedAgentName: string | null = null;
    let authenticatedUsername: string | null = null;
    let authenticatedLob: string | null = null;
    if (!publicActions.includes(action)) {
      if (!sessionToken) {
        return new Response(
          JSON.stringify({ error: "Authentication required" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const jwtSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      claims = await verifyJwt(sessionToken, jwtSecret);
      if (!claims) {
        return new Response(
          JSON.stringify({ error: "Invalid or expired session" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const sessionUserId = typeof claims.sub === "string" ? claims.sub : null;
      if (!sessionUserId) {
        return new Response(
          JSON.stringify({ error: "Invalid session identity" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      authenticatedUserId = sessionUserId;

      const { data: credential, error: credentialError } = await supabase
        .from("agent_credentials")
        .select("agent_id, agent_name, username, is_active, lob")
        .eq("id", sessionUserId)
        .maybeSingle();

      if (credentialError) {
        console.error("Error resolving session identity:", credentialError);
        return new Response(
          JSON.stringify({ error: "Failed to verify session identity" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!credential?.is_active) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      authenticatedAgentId = typeof credential.agent_id === "string" ? credential.agent_id : null;
      authenticatedAgentName = typeof credential.agent_name === "string" ? credential.agent_name : null;
      authenticatedUsername = typeof credential.username === "string" ? credential.username : null;
      authenticatedLob = typeof credential.lob === "string" ? credential.lob : null;
    }

    if (action === "validateSession") {
      return new Response(
        JSON.stringify({
          valid: true,
          user: {
            name: authenticatedAgentName,
            username: authenticatedUsername,
            agentId: authenticatedAgentId,
            role: claims?.role === "admin" ? "admin" : claims?.role === "quality" ? "quality" : "employee",
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "getMyTestProfile") {
      let leaderName: string | null = null;

      if (authenticatedUserId) {
        const { data: teamRows, error: teamError } = await supabase
          .from("team_members")
          .select("leader_id")
          .eq("member_id", authenticatedUserId)
          .limit(1);

        if (teamError) {
          console.error("Error loading team membership:", teamError);
          return new Response(
            JSON.stringify({ error: "Failed to load profile" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const leaderId =
          Array.isArray(teamRows) && teamRows.length > 0 && typeof teamRows[0]?.leader_id === "string"
            ? teamRows[0].leader_id
            : null;

        if (leaderId) {
          const { data: leaderRow, error: leaderError } = await supabase
            .from("agent_credentials")
            .select("agent_name")
            .eq("id", leaderId)
            .maybeSingle();

          if (leaderError) {
            console.error("Error loading leader name:", leaderError);
            return new Response(
              JSON.stringify({ error: "Failed to load profile" }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          leaderName =
            leaderRow && typeof leaderRow.agent_name === "string" && leaderRow.agent_name.trim()
              ? leaderRow.agent_name.trim()
              : null;
        }
      }

      return new Response(
        JSON.stringify({
          profile: {
            name: authenticatedAgentName,
            agentId: authenticatedAgentId,
            username: authenticatedUsername,
            lob: authenticatedLob,
            leaderName,
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Create Test Attempt ───
    if (action === "createTestAttempt") {
      const { agentName, agentId, questionsData, totalQuestions } = body;
      const isAdminSession = claims?.role === "admin";
      const effectiveAgentId = isAdminSession ? agentId : authenticatedAgentId;
      const effectiveAgentName = isAdminSession ? agentName : authenticatedAgentName;

      if (
        !effectiveAgentName ||
        !effectiveAgentId ||
        typeof effectiveAgentName !== "string" ||
        typeof effectiveAgentId !== "string"
      ) {
        return new Response(
          JSON.stringify({ error: "agentName and agentId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const safeAgentName = effectiveAgentName.trim();
      const safeAgentId = effectiveAgentId.trim();

      if (!safeAgentName || !safeAgentId) {
        return new Response(
          JSON.stringify({ error: "agentName and agentId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (safeAgentName.length > 200 || safeAgentId.length > 100) {
        return new Response(
          JSON.stringify({ error: "Input too long" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (questionsData) {
        if (!Array.isArray(questionsData) || questionsData.length > 200) {
          return new Response(
            JSON.stringify({ error: "Invalid questions data" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        // Validate each question object structure
        for (const q of questionsData) {
          if (typeof q !== "object" || q === null) {
            return new Response(
              JSON.stringify({ error: "Invalid question format" }),
              { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }
      }

      const { data, error } = await supabase
        .from("test_attempts")
        .insert({
          agent_name: safeAgentName,
          agent_id: safeAgentId,
          questions_data: questionsData || [],
          status: "in_progress",
          total_questions: totalQuestions || 20,
        })
        .select("id")
        .single();

      if (error) {
        console.error("Error creating attempt:", error);
        return new Response(
          JSON.stringify({ error: "Failed to create attempt" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ attemptId: data.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Complete Test Attempt ───
    if (action === "completeTestAttempt") {
      const { attemptId, agentId, agentName, questionsData, answersData, score, correctCount, wrongCount, noAnswerCount } = body;
      const isAdminSession = claims?.role === "admin";
      const effectiveAgentId = isAdminSession ? agentId : authenticatedAgentId;
      const effectiveAgentName = isAdminSession
        ? (typeof agentName === "string" && agentName.trim() ? agentName.trim() : String(claims?.username || "Unknown Agent"))
        : String(authenticatedAgentName || claims?.username || "Unknown Agent").trim();

      if (!effectiveAgentId || typeof effectiveAgentId !== "string") {
        return new Response(
          JSON.stringify({ error: "agentId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const safeAgentId = effectiveAgentId.trim();

      const completedAt = new Date().toISOString();
      let existing: { id: string; agent_id: string; status: string | null } | null = null;

      if (attemptId) {
        const { data: existingAttempt, error: existingError } = await supabase
          .from("test_attempts")
          .select("id, agent_id, status")
          .eq("id", attemptId)
          .maybeSingle();

        if (existingError) {
          console.error("Error fetching existing attempt:", existingError);
          return new Response(
            JSON.stringify({ error: "Failed to validate attempt" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        existing = existingAttempt;
      }

      let error = null;

      if (existing) {
        if (existing.agent_id !== safeAgentId) {
          return new Response(
            JSON.stringify({ error: "Invalid attempt" }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (existing.status === "completed") {
          return new Response(
            JSON.stringify({ success: true, attemptId: existing.id }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { error: updateError } = await supabase
          .from("test_attempts")
          .update({
            completed_at: completedAt,
            answers_data: answersData,
            score,
            correct_count: correctCount,
            wrong_count: wrongCount,
            no_answer_count: noAnswerCount,
            status: "completed",
          })
          .eq("id", existing.id);

        error = updateError;
      } else {
        const safeQuestionsData = Array.isArray(questionsData) ? questionsData : [];
        const safeAnswersData = Array.isArray(answersData) ? answersData : [];

        const { error: insertError } = await supabase
          .from("test_attempts")
          .insert({
            agent_name: effectiveAgentName || "Unknown Agent",
            agent_id: safeAgentId,
            questions_data: safeQuestionsData,
            answers_data: safeAnswersData,
            score,
            correct_count: correctCount,
            wrong_count: wrongCount,
            no_answer_count: noAnswerCount,
            total_questions: safeQuestionsData.length || safeAnswersData.length || 0,
            started_at: completedAt,
            completed_at: completedAt,
            status: "completed",
          });

        error = insertError;
      }

      if (error) {
        console.error("Error completing attempt:", error);
        return new Response(
          JSON.stringify({ error: "Failed to complete attempt" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Mark Test Reviewed (admin only) ───
    if (action === "markTestReviewed") {
      const { attemptId } = body;
      if (!attemptId) {
        return new Response(
          JSON.stringify({ error: "attemptId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Require admin role
      if (claims?.role !== "admin") {
        return new Response(
          JSON.stringify({ error: "Admin access required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabase
        .from("test_attempts")
        .update({ reviewed_at: new Date().toISOString() })
        .eq("id", attemptId)
        .is("reviewed_at", null);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Confirm Test Review ───
    if (action === "confirmTestReview") {
      const { attemptId, agentId } = body;
      const effectiveAgentId = claims?.role === "admin" ? agentId : authenticatedAgentId;

      if (!attemptId || !effectiveAgentId) {
        return new Response(
          JSON.stringify({ error: "attemptId and agentId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: existing } = await supabase
        .from("test_attempts")
        .select("agent_id")
        .eq("id", attemptId)
        .single();

      if (!existing || existing.agent_id !== effectiveAgentId) {
        return new Response(
          JSON.stringify({ error: "Invalid attempt" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error } = await supabase
        .from("test_attempts")
        .update({
          review_confirmed: true,
          review_confirmed_at: new Date().toISOString(),
        })
        .eq("id", attemptId);

      if (error) {
        console.error("Error confirming review:", error);
        return new Response(
          JSON.stringify({ error: "Failed to confirm review" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Get Test Attempts by Agent ───
    if (action === "getAttemptsByAgent") {
      const requestedAgentId = body.agentId;
      const effectiveAgentId = claims?.role === "admin" ? requestedAgentId : authenticatedAgentId;

      if (!effectiveAgentId) {
        return new Response(
          JSON.stringify({ error: "agentId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("test_attempts")
        .select("id, agent_id, agent_name, score, total_questions, correct_count, wrong_count, completed_at, review_confirmed")
        .eq("agent_id", effectiveAgentId)
        .eq("status", "completed")
        .order("completed_at", { ascending: false });

      if (error) {
        return new Response(
          JSON.stringify({ error: "Failed to fetch attempts" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ attempts: data || [] }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Get Single Attempt Detail ───
    if (action === "getAttemptDetail") {
      const { attemptId } = body;
      if (!attemptId) {
        return new Response(
          JSON.stringify({ error: "attemptId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("test_attempts")
        .select("*")
        .eq("id", attemptId)
        .single();

      if (error || !data) {
        return new Response(
          JSON.stringify({ error: "Failed to fetch attempt" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Only allow owner or admin to view attempt details
      if (claims?.role !== "admin" && authenticatedAgentId !== data.agent_id) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Strip correct answers from attempt detail for non-admin users
      // to prevent employees from sharing/memorizing answers via F12
      const safeData = { ...data };
      if (claims?.role !== "admin") {
        if (Array.isArray(safeData.answers_data)) {
          safeData.answers_data = (safeData.answers_data as any[]).map((a: any) => ({
            ...a,
            correctAnswer: undefined,
            correctAnswerText: undefined,
          }));
        }
      }

      return new Response(
        JSON.stringify({ attempt: safeData }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Delete Test Attempt (admin only) ───
    if (action === "deleteOwnAttempt") {
      // Only admins can delete test attempts to prevent employees from hiding results
      if (claims?.role !== "admin") {
        return new Response(
          JSON.stringify({ error: "Admin access required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { attemptId, agentId } = body;

      if (!attemptId || !agentId) {
        return new Response(
          JSON.stringify({ error: "attemptId and agentId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error } = await supabase
        .from("test_attempts")
        .delete()
        .eq("id", attemptId)
        .eq("agent_id", agentId);

      if (error) {
        return new Response(
          JSON.stringify({ error: "Failed to delete attempt" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Get Active Test Questions ───
    if (action === "getActiveQuestions") {
      // Fetch test_config to check question selection settings
      const { data: configData } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "test_config")
        .single();

      const testConfig = configData?.value as any;
      const selectionMode = testConfig?.selection_mode || "all";
      const selectedCategories: string[] = testConfig?.selected_categories || [];
      const selectedQuestionIds: string[] = testConfig?.selected_question_ids || [];

      const { data, error } = await supabase
        .from("test_questions")
        .select("id, question_text, question_type, option_a, option_b, option_c, option_d, option_e, category, time_override, correct_answer, lob")
        .eq("is_active", true);

      if (error) {
        return new Response(
          JSON.stringify({ error: "Failed to fetch questions" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Filter questions based on selection mode
      let filteredData = data || [];
      if (selectionMode === "categories" && selectedCategories.length > 0) {
        filteredData = filteredData.filter(q => q.category && selectedCategories.includes(q.category));
      } else if (selectionMode === "manual" && selectedQuestionIds.length > 0) {
        const idSet = new Set(selectedQuestionIds);
        filteredData = filteredData.filter(q => idSet.has(q.id));
      } else if (selectionMode === "both") {
        const idSet = new Set(selectedQuestionIds);
        filteredData = filteredData.filter(q =>
          idSet.has(q.id) || (q.category && selectedCategories.includes(q.category))
        );
      }
      // "all" mode = no filtering

      // Filter by agent LOB (non-admin only)
      // Questions without LOB = not assigned to any quiz, hidden from everyone
      // Questions with LOB = shown only if agent's LOB matches
      const isAdmin = claims?.role === "admin";
      if (!isAdmin) {
        if (authenticatedLob) {
          const agentLob = authenticatedLob.trim().toLowerCase();
          filteredData = filteredData.filter(q => {
            if (!q.lob || !Array.isArray(q.lob) || q.lob.length === 0) return false;
            return q.lob.some((l: string) => l.trim().toLowerCase() === agentLob);
          });
        } else {
          // Agent has no LOB assigned - no questions shown
          filteredData = [];
        }
      }

      // For non-admin: encode correct_answer to prevent plaintext exposure in Network tab
      const safeQuestions = filteredData.map(q => {
        if (isAdmin) return q;
        const shift = q.id.length % 5 + 1;
        const encoded = btoa(q.correct_answer + ":" + q.id.substring(0, 8));
        return { ...q, correct_answer: undefined, _ca: encoded, _cs: shift };
      });

      return new Response(
        JSON.stringify({ questions: safeQuestions, _enc: !isAdmin }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Get Test Settings (public) ───
    if (action === "getTestSettings") {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "test_settings")
        .single();

      return new Response(
        JSON.stringify({ value: data?.value || null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Check if current user can write updates ───
    if (action === "checkDailyUpdatesPermission") {
      const DAILY_UPDATES_ALLOWED = ["Flyer", "Hossam Nasr", "Taha Samy", "Quality Team", "Mohamed Afifi", "Mohamed Abdelwahed", "Mohamed Moatamed", "Youmna Amin", "Mostafa Abaas"];
      const username = (claims?.username as string) || "";
      const isAllowedUser = DAILY_UPDATES_ALLOWED.includes(authenticatedAgentName || "") || 
                            DAILY_UPDATES_ALLOWED.includes(username);
      const isAdmin = claims?.role === "admin";
      return new Response(
        JSON.stringify({ canWrite: isAllowedUser || isAdmin }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    function toEnglishDigits(value: string): string {
      return value
        .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
        .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
    }

    function normalizeDigitsDeep<T>(value: T): T {
      if (typeof value === "string") {
        return toEnglishDigits(value) as T;
      }

      if (Array.isArray(value)) {
        return value.map((item) => normalizeDigitsDeep(item)) as T;
      }

      if (value && typeof value === "object") {
        return Object.fromEntries(
          Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, normalizeDigitsDeep(item)])
        ) as T;
      }

      return value;
    }

    function normalizeDailyUpdateContent(raw: string): string {
      const safeRaw = raw.trim();
      if (!safeRaw) return safeRaw;

      const separatorIndex = safeRaw.indexOf("\n===\n");
      const title = separatorIndex !== -1 ? toEnglishDigits(safeRaw.slice(0, separatorIndex).trim()) : "";
      const payload = separatorIndex !== -1 ? safeRaw.slice(separatorIndex + 5).trim() : safeRaw;

      try {
        const normalizedPayload = JSON.stringify(normalizeDigitsDeep(JSON.parse(toEnglishDigits(payload))));
        return title ? `${title}\n===\n${normalizedPayload}` : normalizedPayload;
      } catch {
        const normalizedPayload = toEnglishDigits(payload);
        return title ? `${title}\n===\n${normalizedPayload}` : normalizedPayload;
      }
    }

    // ─── Daily Updates: Get visible updates (for employees) ───
    if (action === "getDailyUpdates") {
      // Return updates that are visible AND created after today's 2:00 AM Egypt time
      const now = new Date();
      // Calculate today's 2:00 AM in Egypt (UTC+2)
      const egyptOffset = 2; // hours
      const utcHours = now.getUTCHours();
      const egyptHours = utcHours + egyptOffset;
      
      // If Egypt time is before 2 AM, cutoff is yesterday 2 AM
      const cutoff = new Date(now);
      cutoff.setUTCHours(2 - egyptOffset, 0, 0, 0); // 2 AM Egypt = 0 AM UTC
      if (egyptHours < 2) {
        cutoff.setUTCDate(cutoff.getUTCDate() - 1);
      }

      const { data, error } = await supabase
        .from("daily_updates")
        .select("id, content, created_by_name, created_at, updated_at, sort_order")
        .eq("is_visible", true)
        .gte("created_at", cutoff.toISOString())
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const normalizedUpdates = (data || []).map((update) =>
        normalizeDigitsDeep({
          ...update,
          content: normalizeDailyUpdateContent(String(update.content || "")),
        })
      );

      return new Response(
        JSON.stringify({ updates: normalizedUpdates }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Admin - Get all updates ───
    if (action === "getAllDailyUpdates") {
      const isAdminSession = claims?.role === "admin";
      if (!isAdminSession) {
        return new Response(
          JSON.stringify({ error: "Admin access required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("daily_updates")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const normalizedUpdates = (data || []).map((update) =>
        normalizeDigitsDeep({
          ...update,
          content: normalizeDailyUpdateContent(String(update.content || "")),
        })
      );

      return new Response(
        JSON.stringify({ updates: normalizedUpdates }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Admin - Get audit log ───
    if (action === "getDailyUpdatesAudit") {
      const isAdminSession = claims?.role === "admin";
      if (!isAdminSession) {
        return new Response(
          JSON.stringify({ error: "Admin access required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("daily_updates_audit")
        .select("*")
        .order("performed_at", { ascending: false })
        .limit(200);

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const normalizedAudit = (data || []).map((entry) =>
        normalizeDigitsDeep({
          ...entry,
          old_content:
            typeof entry.old_content === "string"
              ? normalizeDailyUpdateContent(entry.old_content)
              : entry.old_content,
          new_content:
            typeof entry.new_content === "string"
              ? normalizeDailyUpdateContent(entry.new_content)
              : entry.new_content,
        })
      );

      return new Response(
        JSON.stringify({ audit: normalizedAudit }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Helper: AI-format daily update content ───
    let lastAiTokenUsage: { prompt_tokens: number; completion_tokens: number; total_tokens: number } | null = null;

    async function aiFormatUpdateContent(rawContent: string, title: string): Promise<string> {
      const safeTitle = toEnglishDigits(title.trim());
      const safeRawContent = toEnglishDigits(rawContent.trim());
      const fallbackContent = normalizeDailyUpdateContent(safeTitle ? `${safeTitle}\n===\n${safeRawContent}` : safeRawContent);

      try {
        const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
        if (!LOVABLE_API_KEY) return fallbackContent;

        const prompt = `أنت أداة تحليل نصوص. حلل النص التالي واستخرج منه بيانات الفروع والمنتجات المتاحة وصنّفها في توبيكات (مثل: أسماك، مياه، خضار، لحوم، إلخ) وأرجعها بصيغة JSON فقط.

القواعد:
1. حلل النص واستخرج أسماء الفروع والمنتجات المتاحة في كل فرع
2. صنّف المنتجات في توبيكات (topics) حسب نوعها. لو النص فيه نوع واحد فقط (مثلاً أسماك فقط)، اعمل توبيك واحد
3. لو فرع مفيش فيه منتجات أو مكتوب "لا يوجد" أو "غير متاح", اجعل available = false واكتب الملاحظة في notes
4. لو فيه فرع فيه منتجات، اجعل available = true وحط المنتجات في products
5. لو فيه معلومات توريد (كلمة "توريد" + اسم فرع)، حطها في supply
6. لو فيه ملاحظات عامة أو تنبيهات، حطها في generalNotes
7. أرجع JSON فقط بدون أي نص إضافي، بدون markdown code blocks
8. لا تضف أي معلومات من عندك - فقط حلل ما هو موجود
9. كل منتج يكون نص (string) منفصل في المصفوفة - لا تستخدم objects. مثال صح: ["جمبرى 30/40 اماراتي (كميه قليله)"] مثال غلط: [{"productName":"جمبرى"}]
10. لو المنتج فيه ملاحظة مثل "كميه قليله", ضمها في نفس النص بين قوسين
11. حتى لو النص جاي في سطر واحد أو مفصول بنجوم ** أو فواصل، حلله صح واستخرج الفروع والمنتجات
12. حوّل أي أرقام عربية/شرقية أو فارسية إلى أرقام إنجليزية فقط داخل كل النصوص والقيم

الصيغة المطلوبة:
{"topics":[{"topicName":"الأسماك المتوفرة","branches":[{"name":"اسم الفرع","available":true,"products":["منتج1","منتج2"],"notes":""}]}],"supply":[{"label":"توريد الفرع","items":["صنف1","صنف2"]}],"generalNotes":["ملاحظة عامة 1"]}

مهم جداً: أرجع JSON صالح فقط. بدون أي كلام قبله أو بعده.`;

        const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              { role: "system", content: prompt },
              { role: "user", content: safeRawContent },
            ],
            temperature: 0.1,
            max_tokens: 3000,
          }),
        });

        if (!resp.ok) {
          console.error("AI format error:", resp.status);
          return fallbackContent;
        }

        const result = await resp.json();
        if (result.usage) {
          lastAiTokenUsage = {
            prompt_tokens: result.usage.prompt_tokens || 0,
            completion_tokens: result.usage.completion_tokens || 0,
            total_tokens: result.usage.total_tokens || 0,
          };
        }

        let formatted = result.choices?.[0]?.message?.content?.trim();
        if (!formatted) return fallbackContent;

        formatted = toEnglishDigits(
          formatted.replace(/^```json?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim()
        );

        try {
          const parsed = JSON.parse(formatted);
          if (parsed.topics || parsed.branches) {
            if (parsed.branches && !parsed.topics) {
              const migrated = {
                topics: [{ topicName: "المتوفر", branches: parsed.branches }],
                supply: parsed.supply || [],
                generalNotes: parsed.generalNotes || [],
              };
              const migratedStr = JSON.stringify(migrated);
              return normalizeDailyUpdateContent(safeTitle ? `${safeTitle}\n===\n${migratedStr}` : migratedStr);
            }

            return normalizeDailyUpdateContent(safeTitle ? `${safeTitle}\n===\n${formatted}` : formatted);
          }
        } catch {
          console.error("AI returned invalid JSON:", formatted);
        }

        return fallbackContent;
      } catch (e) {
        console.error("AI format failed:", e);
        return fallbackContent;
      }
    }

    // ─── Daily Updates: Create update (Flyer user or admin) ───
    if (action === "createDailyUpdate") {
      const DAILY_UPDATES_ALLOWED = ["Flyer", "Hossam Nasr", "Taha Samy", "Quality Team", "Mohamed Afifi", "Mohamed Abdelwahed", "Mohamed Moatamed", "Youmna Amin", "Mostafa Abaas"];
      const isAdminSession = claims?.role === "admin";
      const isAllowedUser = DAILY_UPDATES_ALLOWED.includes(authenticatedAgentName || "") || 
                            DAILY_UPDATES_ALLOWED.includes((claims?.username as string) || "");
      if (!isAdminSession && !isAllowedUser) {
        return new Response(
          JSON.stringify({ error: "Not authorized for daily updates" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { content, title } = body;
      if (!content || typeof content !== "string" || content.trim().length === 0 || content.length > 10000) {
        return new Response(
          JSON.stringify({ error: "Content required (max 10000 chars)" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const performerName = authenticatedAgentName || (claims?.username as string) || "Admin";
      const performerId = authenticatedAgentId || (claims?.sub as string) || "admin";

      const formattedContent = await aiFormatUpdateContent(content.trim(), (title || "").trim());

      const { data, error } = await supabase
        .from("daily_updates")
        .insert({
          content: formattedContent,
          created_by: performerId,
          created_by_name: performerName,
        })
        .select()
        .single();

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabase.from("daily_updates_audit").insert({
        update_id: data.id,
        action: "created",
        new_content: formattedContent,
        performed_by: performerId,
        performed_by_name: performerName,
      });

      return new Response(
        JSON.stringify({ success: true, update: data, tokenUsage: lastAiTokenUsage }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Edit update (Flyer user or admin) ───
    if (action === "editDailyUpdate") {
      const DAILY_UPDATES_ALLOWED = ["Flyer", "Hossam Nasr", "Taha Samy", "Quality Team", "Mohamed Afifi", "Mohamed Abdelwahed", "Mohamed Moatamed", "Youmna Amin", "Mostafa Abaas"];
      const isAdminSession = claims?.role === "admin";
      const isAllowedUser = DAILY_UPDATES_ALLOWED.includes(authenticatedAgentName || "") || 
                            DAILY_UPDATES_ALLOWED.includes((claims?.username as string) || "");
      if (!isAdminSession && !isAllowedUser) {
        return new Response(
          JSON.stringify({ error: "Not authorized for daily updates" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { updateId, content, title } = body;
      if (!updateId || !content || typeof content !== "string" || content.trim().length === 0 || content.length > 10000) {
        return new Response(
          JSON.stringify({ error: "updateId and content required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: old } = await supabase
        .from("daily_updates")
        .select("content")
        .eq("id", updateId)
        .single();

      const performerName = authenticatedAgentName || (claims?.username as string) || "Admin";
      const performerId = authenticatedAgentId || (claims?.sub as string) || "admin";

      const formattedContent = await aiFormatUpdateContent(content.trim(), (title || "").trim());

      const { data, error } = await supabase
        .from("daily_updates")
        .update({ content: formattedContent })
        .eq("id", updateId)
        .select()
        .single();

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabase.from("daily_updates_audit").insert({
        update_id: updateId,
        action: "updated",
        old_content: old?.content || null,
        new_content: formattedContent,
        performed_by: performerId,
        performed_by_name: performerName,
      });

      return new Response(
        JSON.stringify({ success: true, update: data, tokenUsage: lastAiTokenUsage }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Delete/hide update (Flyer user or admin) ───
    if (action === "deleteDailyUpdate") {
      const DAILY_UPDATES_ALLOWED = ["Flyer", "Hossam Nasr", "Taha Samy", "Quality Team", "Mohamed Afifi", "Mohamed Abdelwahed", "Mohamed Moatamed", "Youmna Amin", "Mostafa Abaas"];
      const isAdminSession = claims?.role === "admin";
      const isAllowedUser = DAILY_UPDATES_ALLOWED.includes(authenticatedAgentName || "") || 
                            DAILY_UPDATES_ALLOWED.includes((claims?.username as string) || "");
      if (!isAdminSession && !isAllowedUser) {
        return new Response(
          JSON.stringify({ error: "Not authorized for daily updates" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { updateId } = body;
      if (!updateId) {
        return new Response(
          JSON.stringify({ error: "updateId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: old } = await supabase
        .from("daily_updates")
        .select("content")
        .eq("id", updateId)
        .single();

      const performerName = authenticatedAgentName || (claims?.username as string) || "Admin";
      const performerId = authenticatedAgentId || (claims?.sub as string) || "admin";

      const { error } = await supabase
        .from("daily_updates")
        .update({ is_visible: false })
        .eq("id", updateId);

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Audit log
      await supabase.from("daily_updates_audit").insert({
        update_id: updateId,
        action: "hidden",
        old_content: old?.content || null,
        performed_by: performerId,
        performed_by_name: performerName,
      });

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Clear audit log ONLY (admin ONLY) ───
    if (action === "deleteAllDailyUpdates") {
      const isAdminSession = claims?.role === "admin";
      if (!isAdminSession) {
        return new Response(
          JSON.stringify({ error: "Admin only" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { count } = await supabase
        .from("daily_updates_audit")
        .select("id", { count: "exact", head: true });

      const { error: auditDeleteError } = await supabase
        .from("daily_updates_audit")
        .delete()
        .not("id", "is", null);

      if (auditDeleteError) {
        return new Response(
          JSON.stringify({ error: auditDeleteError.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, deletedCount: count || 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Delete specific audit entries only (admin ONLY) ───
    if (action === "deleteAuditEntry") {
      const isAdminSession = claims?.role === "admin";
      if (!isAdminSession) {
        return new Response(
          JSON.stringify({ error: "Admin only" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { updateId } = body;
      if (!updateId) {
        return new Response(
          JSON.stringify({ error: "updateId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Delete audit entries only — do NOT delete the actual update
      await supabase.from("daily_updates_audit").delete().eq("update_id", updateId);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Daily Updates: Reorder updates (Flyer user or admin) ───
    if (action === "reorderDailyUpdates") {
      const DAILY_UPDATES_ALLOWED = ["Flyer", "Hossam Nasr", "Taha Samy", "Quality Team", "Mohamed Afifi", "Mohamed Abdelwahed", "Mohamed Moatamed", "Youmna Amin", "Mostafa Abaas"];
      const isAdminSession = claims?.role === "admin";
      const isAllowedUser = DAILY_UPDATES_ALLOWED.includes(authenticatedAgentName || "") || 
                            DAILY_UPDATES_ALLOWED.includes((claims?.username as string) || "");
      if (!isAdminSession && !isAllowedUser) {
        return new Response(
          JSON.stringify({ error: "Not authorized" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { orderedIds } = body;
      if (!Array.isArray(orderedIds)) {
        return new Response(
          JSON.stringify({ error: "orderedIds array required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update sort_order for each id
      for (let i = 0; i < orderedIds.length; i++) {
        await supabase
          .from("daily_updates")
          .update({ sort_order: i })
          .eq("id", orderedIds[i]);
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Analytics Dashboard (admin only) ───
    if (action === "getAnalyticsDashboard") {
      if (claims?.role !== "admin") {
        return new Response(
          JSON.stringify({ error: "Admin access required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { dateFrom, dateTo } = body;

      // Helper: paginate all rows from a table
      async function fetchAll(table: string, selectCols: string, dateCol: string) {
        let all: any[] = [];
        let from = 0;
        const batchSize = 1000;
        while (true) {
          let q = supabase.from(table).select(selectCols).range(from, from + batchSize - 1);
          if (dateFrom) q = q.gte(dateCol, dateFrom);
          if (dateTo) q = q.lte(dateCol, dateTo);
          const { data, error } = await q;
          if (error || !data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < batchSize) break;
          from += batchSize;
        }
        return all;
      }

      // Fetch sessions from all 3 chat types in parallel
      const [chatSessions, branchSessions, magSessions, chatMsgs, branchMsgs, magMsgs, chatFb, branchFb, magFb] = await Promise.all([
        fetchAll("chat_sessions", "id, employee_name, employee_code, total_messages, started_at", "started_at"),
        fetchAll("branch_chat_sessions", "id, employee_name, employee_code, total_messages, started_at", "started_at"),
        fetchAll("magazine_chat_sessions", "id, employee_name, employee_code, total_messages, started_at", "started_at"),
        fetchAll("chat_messages", "id, session_id, role, content, created_at", "created_at"),
        fetchAll("branch_chat_messages", "id, session_id, role, content, created_at", "created_at"),
        fetchAll("magazine_chat_messages", "id, session_id, role, content, created_at", "created_at"),
        fetchAll("chat_feedback", "id, employee_name, employee_code, question, created_at", "created_at"),
        fetchAll("branch_chat_feedback", "id, employee_name, employee_code, question, created_at", "created_at"),
        fetchAll("magazine_chat_feedback", "id, employee_name, employee_code, question, created_at", "created_at"),
      ]);

      // ── Top employees by sessions & actual user messages (ALL modules) ──
      const employeeMap: Record<string, { name: string; code: string; sessions: number; messages: number }> = {};

      // Build session→employee lookup from ALL chat types
      const sessionEmployeeMap: Record<string, { name: string; code: string }> = {};
      const allSessions = [...chatSessions, ...magSessions, ...branchSessions];
      for (const s of allSessions) {
        if (!s.employee_name && !s.employee_code) continue;
        sessionEmployeeMap[s.id] = { name: s.employee_name || s.employee_code || "", code: s.employee_code || "" };
        const key = (s.employee_name || s.employee_code || "").trim().toLowerCase();
        if (!key) continue;
        if (!employeeMap[key]) {
          employeeMap[key] = { name: s.employee_name || s.employee_code || "", code: s.employee_code || "", sessions: 0, messages: 0 };
        }
        employeeMap[key].sessions++;
      }

      // Count actual user messages per employee (ALL modules)
      const allUserMsgs = [...chatMsgs, ...magMsgs, ...branchMsgs].filter(m => m.role === "user");
      for (const m of allUserMsgs) {
        const emp = sessionEmployeeMap[m.session_id];
        if (!emp) continue;
        const key = emp.name.trim().toLowerCase();
        if (!key) continue;
        if (!employeeMap[key]) {
          employeeMap[key] = { name: emp.name, code: emp.code, sessions: 0, messages: 0 };
        }
        employeeMap[key].messages++;
      }

      const topEmployees = Object.values(employeeMap)
        .sort((a, b) => b.messages - a.messages)
        .slice(0, 20);

      // ── Top questions (user messages) ──
      const questionCount: Record<string, number> = {};
      const userMsgs = [...chatMsgs, ...branchMsgs, ...magMsgs].filter(m => m.role === "user");
      for (const m of userMsgs) {
        const q = (m.content || "").trim().substring(0, 200);
        if (q.length < 3) continue;
        questionCount[q] = (questionCount[q] || 0) + 1;
      }
      const topQuestions = Object.entries(questionCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([question, count]) => ({ question, count }));

      // ── Daily activity trend (count user messages, not sessions) ──
      const dailyMap: Record<string, { chat: number; branch: number; magazine: number }> = {};
      const addDailyMsgs = (msgs: any[], key: string) => {
        for (const m of msgs) {
          if (m.role !== "user") continue;
          const day = (m.created_at || "").substring(0, 10);
          if (!day) continue;
          if (!dailyMap[day]) dailyMap[day] = { chat: 0, branch: 0, magazine: 0 };
          dailyMap[day][key as keyof typeof dailyMap[typeof day]]++;
        }
      };
      addDailyMsgs(chatMsgs, "chat");
      addDailyMsgs(branchMsgs, "branch");
      addDailyMsgs(magMsgs, "magazine");

      const dailyTrend = Object.entries(dailyMap)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, counts]) => ({ date, ...counts }));

      // ── Summary ──
      const totalSessions = chatSessions.length + branchSessions.length + magSessions.length;
      const totalMessages = userMsgs.length;
      const totalFeedback = chatFb.length + branchFb.length + magFb.length;

      return new Response(
        JSON.stringify({
          topEmployees,
          topQuestions,
          dailyTrend,
          summary: { totalSessions, totalMessages, totalFeedback,
            chatSessions: chatSessions.length,
            branchSessions: branchSessions.length,
            magSessions: magSessions.length,
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Get My Feedback Replies (employee sees admin replies) ───
    if (action === "getMyFeedbackReplies") {
      const identifiers = Array.from(
        new Set(
          [authenticatedUsername, authenticatedAgentId, authenticatedAgentName]
            .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
            .map((value) => value.trim())
        )
      );

      if (identifiers.length === 0) {
        return new Response(
          JSON.stringify({ error: "Cannot identify employee" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const [codeMatches, nameMatches, branchCodeMatches, branchNameMatches] = await Promise.all([
        supabase
          .from("chat_feedback")
          .select("id, message_id, question, answer, user_note, admin_reply, admin_reply_at, reply_read_at, created_at")
          .in("employee_code", identifiers)
          .not("admin_reply", "is", null)
          .order("admin_reply_at", { ascending: false })
          .limit(20),
        supabase
          .from("chat_feedback")
          .select("id, message_id, question, answer, user_note, admin_reply, admin_reply_at, reply_read_at, created_at")
          .in("employee_name", identifiers)
          .not("admin_reply", "is", null)
          .order("admin_reply_at", { ascending: false })
          .limit(20),
        supabase
          .from("branch_chat_feedback")
          .select("id, message_id, question, answer, user_note, admin_reply, admin_reply_at, reply_read_at, created_at")
          .in("employee_code", identifiers)
          .not("admin_reply", "is", null)
          .order("admin_reply_at", { ascending: false })
          .limit(20),
        supabase
          .from("branch_chat_feedback")
          .select("id, message_id, question, answer, user_note, admin_reply, admin_reply_at, reply_read_at, created_at")
          .in("employee_name", identifiers)
          .not("admin_reply", "is", null)
          .order("admin_reply_at", { ascending: false })
          .limit(20),
      ]);

      if (codeMatches.error || nameMatches.error || branchCodeMatches.error || branchNameMatches.error) {
        console.error("Error fetching feedback replies:", codeMatches.error || nameMatches.error || branchCodeMatches.error || branchNameMatches.error);
        return new Response(
          JSON.stringify({ error: "Failed to fetch replies" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const twentyFourHoursAgo = Date.now() - 24 * 60 * 60 * 1000;

      const replies = [
        ...(codeMatches.data || []),
        ...(nameMatches.data || []),
        ...(branchCodeMatches.data || []).map((r: any) => ({ ...r, _source: "branch" })),
        ...(branchNameMatches.data || []).map((r: any) => ({ ...r, _source: "branch" })),
      ]
        .filter((reply, index, all) => all.findIndex((item) => item.id === reply.id) === index)
        .filter((reply: any) => {
          // Only show replies from the last 24 hours to the employee
          const replyTime = reply.admin_reply_at ? new Date(reply.admin_reply_at).getTime() : 0;
          return replyTime >= twentyFourHoursAgo;
        })
        .sort((a, b) => {
          const aTime = a.admin_reply_at ? new Date(a.admin_reply_at).getTime() : 0;
          const bTime = b.admin_reply_at ? new Date(b.admin_reply_at).getTime() : 0;
          return bTime - aTime;
        })
        .slice(0, 20);

      const unreadCount = replies.filter((reply: any) => !reply.reply_read_at).length;

      return new Response(
        JSON.stringify({ replies, unreadCount }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ─── Mark Feedback Reply as Read ───
    if (action === "markFeedbackReplyRead") {
      const { feedbackId } = body;
      if (!feedbackId || typeof feedbackId !== "string") {
        return new Response(
          JSON.stringify({ error: "feedbackId required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const identifiers = Array.from(
        new Set(
          [authenticatedUsername, authenticatedAgentId, authenticatedAgentName]
            .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
            .map((value) => value.trim())
        )
      );

      // Check both chat_feedback and branch_chat_feedback tables
      const [chatFb, branchFb] = await Promise.all([
        supabase.from("chat_feedback").select("id, employee_code, employee_name").eq("id", feedbackId).maybeSingle(),
        supabase.from("branch_chat_feedback").select("id, employee_code, employee_name").eq("id", feedbackId).maybeSingle(),
      ]);

      const fb = chatFb.data || branchFb.data;
      const tableName = chatFb.data ? "chat_feedback" : "branch_chat_feedback";

      const belongsToEmployee = !!fb && identifiers.some(
        (identifier) => fb.employee_code === identifier || fb.employee_name === identifier
      );

      if (!belongsToEmployee) {
        return new Response(
          JSON.stringify({ error: "Not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabase
        .from(tableName)
        .update({ reply_read_at: new Date().toISOString() })
        .eq("id", feedbackId);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch {
    console.error("secure-data: unexpected error");
    return new Response(
      JSON.stringify({ error: "Unexpected error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
