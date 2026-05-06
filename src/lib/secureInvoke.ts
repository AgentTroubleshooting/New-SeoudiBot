import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "saudi_user";

/**
 * Wrapper around supabase.functions.invoke that automatically
 * injects the session token from localStorage for server-side auth verification.
 */
export async function secureInvoke(
  functionName: string,
  options: { body: Record<string, any> }
) {
  let sessionToken = "";
  try {
    const savedUser = localStorage.getItem(STORAGE_KEY);
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      sessionToken = parsed.sessionToken || "";
    }
  } catch {
    // ignore parse errors
  }

  const result = await supabase.functions.invoke(functionName, {
    body: { ...options.body, sessionToken },
  });

  // Auto-redirect to login on expired/invalid/deactivated session
  if (result.error) {
    const ctx = (result.error as any).context;
    const status = ctx?.status;
    const errName = (result.error as any)?.name;
    const isHttpAuth =
      status === 401 ||
      status === 403 ||
      (errName === "FunctionsHttpError" && ctx instanceof Response && (ctx.status === 401 || ctx.status === 403));

    // Also check if the response data itself indicates session failure
    const dataError = typeof result.data === "object" && result.data !== null && (result.data as any).error;
    const isSessionError = typeof dataError === "string" && /invalid|expired|session|unauthorized/i.test(dataError);

    if (isHttpAuth || isSessionError) {
      localStorage.removeItem(STORAGE_KEY);
      window.location.href = "/auth";
      return result;
    }
  }

  return result;
}
