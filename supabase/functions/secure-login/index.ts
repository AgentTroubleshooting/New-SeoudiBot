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

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function isAllowedOrigin(origin: string | null) {
  if (!origin) return false;
  return ALLOWED_ORIGINS.includes(origin);
}

const DB_REQUEST_TIMEOUT_MS = 10_000;

function isTransientInfraErrorMessage(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("timeout") ||
    m.includes("timed out") ||
    m.includes("abort") ||
    m.includes("failed to fetch") ||
    m.includes("context canceled") ||
    m.includes("connection closed") ||
    m.includes("connection terminated")
  );
}

async function fetchWithTimeout(input: string | URL | Request, init: RequestInit = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DB_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

// ─────────────────────────────────────────────────────────────
// Rate limiting (in-memory, resets on cold start)
// ─────────────────────────────────────────────────────────────
const loginAttempts = new Map<string, { count: number; firstAttempt: number }>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 10;

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return false;

  if (now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    loginAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function recordAttempt(key: string) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAttempt: now });
  } else {
    entry.count++;
  }
}

function clearAttempts(key: string) {
  loginAttempts.delete(key);
}

function getClientIp(req: Request): string {
  // Depending on deployment, one of these might exist.
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0].trim();
  const xr = req.headers.get("x-real-ip");
  if (xr) return xr.trim();
  return "unknown";
}

// ─────────────────────────────────────────────────────────────
// JWT Helpers
// ─────────────────────────────────────────────────────────────
function base64url(data: Uint8Array): string {
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = base64url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = base64url(new TextEncoder().encode(JSON.stringify(payload)));

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${body}`)));

  return `${header}.${body}.${base64url(sig)}`;
}

// ─────────────────────────────────────────────────────────────
// Request helpers
// ─────────────────────────────────────────────────────────────
async function readJsonWithLimit(req: Request, maxBytes: number) {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error("INVALID_CONTENT_TYPE");
  }

  const raw = await req.text();
  if (raw.length > maxBytes) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("INVALID_JSON");
  }
}

// ─────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  // Preflight
  if (req.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) {
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin!) });
  }

  // Only POST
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
    // ── Parse & validate body (limit to ~10KB) ──
    const body = await readJsonWithLimit(req, 10_000);

    // Health check ping
    if (body?.action === "ping") {
      return new Response(JSON.stringify({ status: "ok", ts: Date.now() }), { headers });
    }

    const username = body?.username;
    const password = body?.password;

    if (!username || !password || typeof username !== "string" || typeof password !== "string") {
      return new Response(JSON.stringify({ error: "Username and password are required" }), {
        status: 400,
        headers,
      });
    }

    const trimmedUsername = username.trim();

    // ── Input Validation ──
    if (trimmedUsername.length < 2 || trimmedUsername.length > 100) {
      return new Response(JSON.stringify({ error: "Invalid username or password" }), {
        status: 401,
        headers,
      });
    }

    if (password.length < 1 || password.length > 200) {
      return new Response(JSON.stringify({ error: "Invalid username or password" }), {
        status: 401,
        headers,
      });
    }

    // ── Rate limiting (by username + IP) ──
    const ip = getClientIp(req);
    const rateLimitKey = `login:${trimmedUsername.toLowerCase()}:${ip}`;

    if (isRateLimited(rateLimitKey)) {
      return new Response(JSON.stringify({ error: "Too many login attempts. Try again later." }), {
        status: 429,
        headers,
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) {
      // Misconfiguration
      return new Response(JSON.stringify({ error: "Server misconfigured" }), {
        status: 500,
        headers,
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      global: { fetch: fetchWithTimeout },
    });

    const { data: agent, error } = await supabaseAdmin
      .from("agent_credentials")
      .select("id, username, password_hash, agent_name, agent_id, role, is_active")
      .eq("username", trimmedUsername)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      const errorMessage = String((error as any)?.message ?? error);
      console.error("Login query failed", { message: errorMessage, code: (error as any)?.code });

      if (isTransientInfraErrorMessage(errorMessage)) {
        return new Response(JSON.stringify({ error: "الخدمة بطيئة حالياً، حاول مرة تانية خلال ثواني" }), {
          status: 503,
          headers,
        });
      }

      return new Response(JSON.stringify({ error: "An error occurred" }), {
        status: 500,
        headers,
      });
    }

    if (!agent) {
      recordAttempt(rateLimitKey);
      return new Response(JSON.stringify({ error: "Invalid username or password" }), {
        status: 401,
        headers,
      });
    }

    // ── Password verification ──
    const stored = String(agent.password_hash || "");
    let passwordValid = false;

    if (stored.startsWith("$2a$") || stored.startsWith("$2b$") || stored.startsWith("$2y$")) {
      passwordValid = bcrypt.compareSync(password, stored);
    } else {
      // Legacy plain-text – migrate to bcrypt on success
      passwordValid = stored === password;
      if (passwordValid) {
        const hashed = bcrypt.hashSync(password);
        try {
          await supabaseAdmin.from("agent_credentials").update({ password_hash: hashed }).eq("id", agent.id);
        } catch {
          // Non-blocking: login should still work
        }
      }
    }

    if (!passwordValid) {
      recordAttempt(rateLimitKey);

      // Optional: log failed attempt (non-critical)
      try {
        await supabaseAdmin.from("ai_usage_logs").insert({
          function_name: "failed_login",
          employee_name: trimmedUsername,
          tokens_used: 0,
        });
      } catch {
        // ignore
      }

      return new Response(JSON.stringify({ error: "Invalid username or password" }), {
        status: 401,
        headers,
      });
    }

    // ── Success: clear rate limit & issue JWT ──
    clearAttempts(rateLimitKey);

    const appJwtSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const now = Math.floor(Date.now() / 1000);
    const sessionToken = await signJwt(
      {
        sub: agent.id, // internal user id in agent_credentials
        role: agent.role, // 'admin' / 'agent'
        username: agent.username,
        agentId: agent.agent_id,
        iat: now,
        exp: now + 28800, // 8h
        typ: "session",
      },
      appJwtSecret,
    );

    const userData = {
      id: agent.id,
      username: agent.username,
      role: agent.role,
      name: agent.agent_name,
      agentId: agent.agent_id,
      sessionToken,
    };

    return new Response(JSON.stringify({ user: userData }), {
      status: 200,
      headers,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);

    // Known parse errors
    if (msg === "INVALID_CONTENT_TYPE") {
      return new Response(JSON.stringify({ error: "Invalid content type" }), {
        status: 415,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (msg === "PAYLOAD_TOO_LARGE") {
      return new Response(JSON.stringify({ error: "Payload too large" }), {
        status: 413,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (msg === "INVALID_JSON") {
      return new Response(JSON.stringify({ error: "Invalid JSON" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (isTransientInfraErrorMessage(msg)) {
      return new Response(JSON.stringify({ error: "الخدمة بطيئة حالياً، حاول مرة تانية خلال ثواني" }), {
        status: 503,
        headers,
      });
    }

    console.error("Login error", msg);
    return new Response(JSON.stringify({ error: "An error occurred" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
