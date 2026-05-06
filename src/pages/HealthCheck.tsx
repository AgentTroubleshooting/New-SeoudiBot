import { useState, useCallback, useEffect, useRef } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { secureInvoke } from "@/lib/secureInvoke";
import { Activity, RefreshCw, CheckCircle2, XCircle, Clock, Loader2, Timer } from "lucide-react";

interface HealthResult {
  name: string;
  status: "ok" | "slow" | "error" | "pending";
  responseTime?: number;
  error?: string;
}

export default function HealthCheck() {
  const [results, setResults] = useState<HealthResult[]>([]);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const runningRef = useRef(false);

  const checkHealth = useCallback(async () => {
    setRunning(true);
    const checks: HealthResult[] = [
      { name: "Database (read)", status: "pending" },
      { name: "ask-ai Function", status: "pending" },
      { name: "secure-login Function", status: "pending" },
      { name: "admin-stats Function", status: "pending" },
    ];
    setResults([...checks]);

    // 1) DB read
    const dbStart = performance.now();
    try {
      const { error } = await supabase.from("app_settings").select("key").limit(1);
      const ms = Math.round(performance.now() - dbStart);
      checks[0] = { name: checks[0].name, status: error ? "error" : ms > 5000 ? "slow" : "ok", responseTime: ms, error: error?.message };
    } catch (e: any) {
      checks[0] = { name: checks[0].name, status: "error", responseTime: Math.round(performance.now() - dbStart), error: e.message };
    }
    setResults([...checks]);

    // 2) ask-ai ping
    const aiStart = performance.now();
    try {
      const { error } = await supabase.functions.invoke("ask-ai", { body: { action: "ping" } });
      const ms = Math.round(performance.now() - aiStart);
      checks[1] = { name: checks[1].name, status: error ? "error" : ms > 5000 ? "slow" : "ok", responseTime: ms, error: error?.message };
    } catch (e: any) {
      checks[1] = { name: checks[1].name, status: "error", responseTime: Math.round(performance.now() - aiStart), error: e.message };
    }
    setResults([...checks]);

    // 3) secure-login ping
    const loginStart = performance.now();
    try {
      const { error } = await supabase.functions.invoke("secure-login", { body: { action: "ping" } });
      const ms = Math.round(performance.now() - loginStart);
      checks[2] = { name: checks[2].name, status: error ? "error" : ms > 5000 ? "slow" : "ok", responseTime: ms, error: error?.message };
    } catch (e: any) {
      checks[2] = { name: checks[2].name, status: "error", responseTime: Math.round(performance.now() - loginStart), error: e.message };
    }
    setResults([...checks]);

    // 4) admin-stats ping
    const statsStart = performance.now();
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: "ping" } });
      const ms = Math.round(performance.now() - statsStart);
      checks[3] = { name: checks[3].name, status: error ? "error" : ms > 5000 ? "slow" : "ok", responseTime: ms, error: error?.message };
    } catch (e: any) {
      checks[3] = { name: checks[3].name, status: "error", responseTime: Math.round(performance.now() - statsStart), error: e.message };
    }
    setResults([...checks]);

    setLastRun(new Date());
    setRunning(false);
    runningRef.current = false;
  }, []);

  // Keep runningRef in sync
  useEffect(() => { runningRef.current = running; }, [running]);

  // Auto-refresh: 60s interval, pauses when tab is hidden or a check is running
  useEffect(() => {
    if (!autoRefresh) {
      setCountdown(60);
      return;
    }

    // Run immediately when toggled on (if no results yet)
    if (results.length === 0 && !running) {
      checkHealth();
    }

    let secs = 60;
    setCountdown(secs);

    const tick = setInterval(() => {
      // Pause countdown when tab is not visible
      if (document.visibilityState !== "visible") return;

      secs -= 1;
      setCountdown(secs);

      if (secs <= 0) {
        secs = 60;
        setCountdown(secs);
        if (!runningRef.current) {
          checkHealth();
        }
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [autoRefresh, checkHealth]);

  const statusIcon = (s: HealthResult["status"]) => {
    switch (s) {
      case "ok": return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
      case "slow": return <Clock className="h-5 w-5 text-amber-500" />;
      case "error": return <XCircle className="h-5 w-5 text-red-500" />;
      case "pending": return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
    }
  };

  const statusBadge = (s: HealthResult["status"]) => {
    switch (s) {
      case "ok": return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">Healthy</Badge>;
      case "slow": return <Badge className="bg-amber-100 text-amber-700 border-amber-200">Slow</Badge>;
      case "error": return <Badge className="bg-red-100 text-red-700 border-red-200">Error</Badge>;
      case "pending": return <Badge variant="secondary">Checking...</Badge>;
    }
  };

  const overallStatus = results.length === 0 ? null :
    results.some(r => r.status === "pending") ? "pending" :
    results.some(r => r.status === "error") ? "error" :
    results.some(r => r.status === "slow") ? "slow" : "ok";

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 rounded-xl">
              <Activity className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">System Health</h1>
              <p className="text-sm text-muted-foreground">Monitor backend services and response times</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={autoRefresh ? "default" : "outline"}
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className="gap-2"
            >
              <Timer className="h-4 w-4" />
              {autoRefresh ? `Auto (${countdown}s)` : "Auto Off"}
            </Button>
            <Button onClick={checkHealth} disabled={running} className="gap-2">
              <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
              {running ? "Running..." : "Run Check"}
            </Button>
          </div>
        </div>

        {overallStatus && (
          <Card className={
            overallStatus === "ok" ? "border-emerald-200 bg-emerald-50/50" :
            overallStatus === "slow" ? "border-amber-200 bg-amber-50/50" :
            overallStatus === "error" ? "border-red-200 bg-red-50/50" : ""
          }>
            <CardContent className="py-4 flex items-center gap-3">
              {statusIcon(overallStatus)}
              <span className="font-semibold">
                {overallStatus === "ok" ? "All systems operational" :
                 overallStatus === "slow" ? "Some services are slow" :
                 overallStatus === "error" ? "Some services have issues" : "Checking..."}
              </span>
              {lastRun && (
                <span className="text-xs text-muted-foreground ml-auto">
                  Last check: {lastRun.toLocaleTimeString()}
                </span>
              )}
            </CardContent>
          </Card>
        )}

        {results.length > 0 && (
          <div className="space-y-3">
            {results.map((r) => (
              <Card key={r.name}>
                <CardContent className="py-4 flex items-center gap-4">
                  {statusIcon(r.status)}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground">{r.name}</p>
                    {r.error && <p className="text-xs text-red-500 truncate">{r.error}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    {r.responseTime !== undefined && (
                      <span className={`text-sm font-mono font-semibold ${
                        r.responseTime > 5000 ? "text-red-500" :
                        r.responseTime > 3000 ? "text-amber-500" : "text-emerald-600"
                      }`}>
                        {r.responseTime}ms
                      </span>
                    )}
                    {statusBadge(r.status)}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {results.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              <Activity className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p>Click "Run Check" to test all backend services</p>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
