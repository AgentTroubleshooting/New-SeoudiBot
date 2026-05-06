import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { User, Lock, Loader2, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "saudi_user";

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
  // Add 60s buffer
  return Date.now() / 1000 > payload.exp - 60;
}

/** Normalize server role to the client app role concept. */
function normalizeRole(role: unknown): "admin" | "employee" | "quality" | "leader" | null {
  if (role === "admin") return "admin";
  if (role === "employee") return "employee";
  if (role === "agent") return "employee"; // compatibility
  if (role === "quality") return "quality";
  if (role === "leader") return "leader";
  return null;
}

function safeLoadStoredUser(): { user: any; sessionToken: string } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object") return null;

    const role = normalizeRole(parsed.role);
    if (!role) return null;

    const token = parsed.sessionToken;
    if (typeof token !== "string" || isTokenExpired(token)) return null;

    // Basic structure check
    if (typeof parsed.username !== "string" || typeof parsed.name !== "string") {
      return null;
    }

    // If token exists, ensure token role makes sense
    const payload = decodeJwtPayload(token);
    if (!payload) return null;
    if (normalizeRole(payload.role) !== role) return null;

    return { user: { ...parsed, role }, sessionToken: token };
  } catch {
    return null;
  }
}

export default function Auth() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Only redirect if we have a valid, non-expired session token
    const stored = safeLoadStoredUser();
    if (stored) {
      navigate("/");
    } else {
      // Clean up invalid stored data
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim() || !password.trim()) {
      toast.error("Please enter username and password");
      return;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke("secure-login", {
        body: { username: username.trim(), password },
      });

      if (error || !data?.user) {
        toast.error(data?.error || "Invalid username or password");
        return;
      }

      // Normalize role from server (agent -> employee) to match client expectations
      const role = normalizeRole(data.user.role);
      if (!role || typeof data.user.sessionToken !== "string") {
        toast.error("Login failed. Invalid session.");
        return;
      }

      const userToStore = { ...data.user, role };

      // Store user data including session token
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userToStore));
      navigate("/");
    } catch (err) {
      console.error("Login error:", err);
      toast.error("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/20 flex items-center justify-center p-4"
      dir="ltr"
    >
      <div className="w-full max-w-md">
        {/* Logo/Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-4 bg-gradient-to-br from-primary to-accent rounded-2xl shadow-warm mb-4">
            <span className="text-5xl">🛒</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Seoudi Super Market</h1>
          <p className="text-muted-foreground">Smart Customer Service Assistant</p>
        </div>

        {/* Login Card */}
        <div className="bg-card rounded-2xl shadow-warm border border-border p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-primary/10 rounded-full">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="font-semibold text-foreground">Login</h2>
              <p className="text-sm text-muted-foreground">Enter your credentials to continue</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Username <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full px-4 py-3 bg-secondary/30 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                required
                autoComplete="username"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Password <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-4 py-3 bg-secondary/30 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all pr-12"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading || !username.trim() || !password.trim()}
              className="w-full py-6 text-lg rounded-xl bg-gradient-to-r from-primary to-accent hover:opacity-90 shadow-warm transition-all"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  Signing in...
                </>
              ) : (
                <>
                  <Lock className="h-5 w-5 mr-2" />
                  Sign In
                </>
              )}
            </Button>
          </form>

          <p className="text-xs text-center text-muted-foreground mt-4">
            Contact your administrator if you don&apos;t have an account
          </p>
        </div>
      </div>
    </div>
  );
}
