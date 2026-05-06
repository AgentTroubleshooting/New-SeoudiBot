import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * NOTE:
 * Backend may return role values like "admin" and "agent".
 * We treat "agent" as "employee" on the client for compatibility.
 */
export type UserRole = "admin" | "employee" | "quality" | "leader";

const STORAGE_KEY = "saudi_user";

interface UserData {
  id?: string;
  username: string;
  role: UserRole;
  name: string;
  agentId?: string;
  sessionToken?: string;
}

interface AuthState {
  user: UserData | null;
  isLoading: boolean;
  isAdmin: boolean;
  isQuality: boolean;
  isLeader: boolean;
  isLoggedIn: boolean;
}

/** Decode a JWT payload without verification (client-side convenience only). */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const body = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = body + "=".repeat((4 - (body.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

/** Check whether a session token's exp claim is still in the future. */
function isTokenExpired(token: string | undefined): boolean {
  if (!token) return true;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  // Add 60s buffer to avoid edge-case issues
  return Date.now() / 1000 > payload.exp - 60;
}

/**
 * Normalize role coming from server/storage.
 * Accepts: "admin", "employee", "agent"
 */
function normalizeRole(role: unknown): UserRole | null {
  if (role === "admin") return "admin";
  if (role === "employee") return "employee";
  if (role === "agent") return "employee"; // compatibility
  if (role === "quality") return "quality";
  if (role === "leader") return "leader";
  return null;
}

/** Validate that parsed data has the minimum required shape. */
function isValidUserData(data: unknown): data is UserData {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;

  const role = normalizeRole(d.role);
  if (!role) return false;

  return typeof d.username === "string" && typeof d.name === "string";
}

/** Optional: ensure token role/sub match stored user (best-effort UI hardening). */
function isTokenConsistentWithUser(u: UserData): boolean {
  if (!u.sessionToken) return false;
  const payload = decodeJwtPayload(u.sessionToken);
  if (!payload) return false;

  // role from token (admin/agent) must map to client role
  const tokenRole = normalizeRole(payload.role);
  if (!tokenRole) return false;

  // If we have an id, require token.sub to match it (best-effort)
  if (u.id && typeof payload.sub === "string" && payload.sub !== u.id) {
    return false;
  }

  return true;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);

        if (!isValidUserData(parsed)) {
          localStorage.removeItem(STORAGE_KEY);
          setIsLoading(false);
          return;
        }

        // Normalize role (agent -> employee)
        const normalized: UserData = {
          ...parsed,
          role: normalizeRole((parsed as any).role) as UserRole,
        };

        // Token expiry
        if (isTokenExpired(normalized.sessionToken)) {
          localStorage.removeItem(STORAGE_KEY);
          setIsLoading(false);
          return;
        }

        // Best-effort consistency check (prevents easy UI spoofing)
        if (!isTokenConsistentWithUser(normalized)) {
          localStorage.removeItem(STORAGE_KEY);
          setIsLoading(false);
          return;
        }

        setUser(normalized);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!user?.sessionToken) return;

    let active = true;

    const invalidateSession = () => {
      localStorage.removeItem(STORAGE_KEY);
      if (!active) return;
      setUser(null);
      // Avoid redirect loop if already on /auth
      if (window.location.pathname !== "/auth") {
        window.location.href = "/auth";
      }
    };

    const validateSession = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("secure-data", {
          body: { action: "validateSession", sessionToken: user.sessionToken },
        });

        const ctx = (error as any)?.context;
        const status =
          ctx?.status ??
          ((error as any)?.name === "FunctionsHttpError" && ctx instanceof Response ? ctx.status : undefined);
        const dataError = typeof data === "object" && data !== null ? (data as any).error : undefined;
        const isInvalid =
          !!error &&
          (status === 401 ||
            status === 403 ||
            (typeof dataError === "string" && /invalid|expired|session|unauthorized/i.test(dataError)));

        if (isInvalid) invalidateSession();
      } catch {
        // Ignore transient network errors
      }
    };

    void validateSession();

    const intervalId = window.setInterval(() => {
      void validateSession();
    }, 10000);

    const handleFocus = () => {
      void validateSession();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void validateSession();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user?.sessionToken]);

  // Derive admin status from the JWT token's role claim, not from localStorage
  const isAdmin = (() => {
    if (!user?.sessionToken) return false;
    const payload = decodeJwtPayload(user.sessionToken);
    return payload?.role === "admin";
  })();

  const isQuality = (() => {
    if (!user?.sessionToken) return false;
    const payload = decodeJwtPayload(user.sessionToken);
    return payload?.role === "quality";
  })();

  const isLeader = (() => {
    if (!user?.sessionToken) return false;
    const payload = decodeJwtPayload(user.sessionToken);
    return payload?.role === "leader";
  })();

  return {
    user,
    isLoading,
    isAdmin,
    isQuality,
    isLeader,
    isLoggedIn: !!user,
  };
}

export function logout() {
  localStorage.removeItem(STORAGE_KEY);
  window.location.href = "/auth";
}
