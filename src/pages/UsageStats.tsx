import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Users, Zap, TrendingUp, Calendar, DollarSign, BarChart3, Trash2 } from "lucide-react";
import { secureInvoke } from "@/lib/secureInvoke";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { AdminLayout } from "@/components/layout/AdminLayout";

interface UsageLog {
  id: string;
  employee_id: string | null;
  employee_name: string | null;
  function_name: string;
  tokens_used: number;
  created_at: string;
}

interface EmployeeStats {
  employee_name: string;
  total_tokens: number;
  request_count: number;
}

interface DailyStats {
  day: string;
  requests: number;
  tokens: number;
}

const INPUT_PRICE_PER_MILLION = 0.10;
const OUTPUT_PRICE_PER_MILLION = 0.40;
const BLENDED_PRICE_PER_MILLION = (INPUT_PRICE_PER_MILLION * 0.7) + (OUTPUT_PRICE_PER_MILLION * 0.3);

const calculateCost = (tokens: number): number => {
  return (tokens / 1_000_000) * BLENDED_PRICE_PER_MILLION;
};

const UsageStats = () => {
  const navigate = useNavigate();
  const [logs, setLogs] = useState<UsageLog[]>([]);
  const [employeeStats, setEmployeeStats] = useState<EmployeeStats[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([]);
  const [totalTokens, setTotalTokens] = useState(0);
  const [totalRequests, setTotalRequests] = useState(0);
  const [uniqueEmployees, setUniqueEmployees] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchStats();
  }, []);

  const handleClearAllLogs = async () => {
    setDeleting(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteUsageLogs" },
      });
      if (error) throw error;
      toast.success("All logs cleared successfully");
      setLogs([]);
      setEmployeeStats([]);
      setDailyStats([]);
      setTotalTokens(0);
      setTotalRequests(0);
      setUniqueEmployees(0);
    } catch (error) {
      console.error("Error clearing logs:", error);
      toast.error("Failed to clear logs");
    } finally {
      setDeleting(false);
    }
  };

  const fetchStats = async () => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getUsageLogs" },
      });
      if (error) throw error;

      const allLogsData = data?.logs || [];
      if (allLogsData.length > 0) {
        setLogs(allLogsData.slice(0, 50));
        
        const allTokens = allLogsData.reduce((sum: number, log: any) => sum + (log.tokens_used || 0), 0);
        setTotalTokens(allTokens);
        setTotalRequests(allLogsData.length);

        const statsMap = new Map<string, EmployeeStats>();
        allLogsData.forEach((log: any) => {
          const name = log.employee_name || "Unknown";
          const existing = statsMap.get(name) || {
            employee_name: name,
            total_tokens: 0,
            request_count: 0,
          };
          existing.total_tokens += log.tokens_used || 0;
          existing.request_count += 1;
          statsMap.set(name, existing);
        });

        const statsArray = Array.from(statsMap.values()).sort(
          (a, b) => b.total_tokens - a.total_tokens
        );
        setEmployeeStats(statsArray);
        setUniqueEmployees(statsArray.length);

        const dailyMap = new Map<string, DailyStats>();
        allLogsData.forEach((log: any) => {
          const day = new Date(log.created_at).toISOString().split("T")[0];
          const existing = dailyMap.get(day) || { day, requests: 0, tokens: 0 };
          existing.requests += 1;
          existing.tokens += log.tokens_used || 0;
          dailyMap.set(day, existing);
        });

        const dailyArray = Array.from(dailyMap.values()).sort(
          (a, b) => b.day.localeCompare(a.day)
        );
        setDailyStats(dailyArray);
      }
    } catch (error) {
      console.error("Error fetching stats:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDay = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  };

  const getFunctionLabel = (name: string) => {
    const labels: Record<string, string> = {
      "ask-ai": "AI Chat",
      "points-simulation": "Bank Points",
      "agent-simulation": "Turkey Offer",
      "customer-simulation": "Customer Simulation",
    };
    return labels[name] || name;
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
        </div>
      </AdminLayout>
    );
  }

  const totalCost = calculateCost(totalTokens);

  const clearButton = (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button 
          variant="destructive" 
          size="sm"
          disabled={deleting || totalRequests === 0}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Clear & Reset
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete all usage logs ({totalRequests.toLocaleString()} requests).
            <br />
            This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleClearAllLogs}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleting ? "Deleting..." : "Yes, Delete All"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return (
    <AdminLayout headerExtra={clearButton}>
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 stagger-fade-in">
          <div className="bg-card rounded-xl border border-border/50 shadow-card p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">Total Tokens</p>
              <Zap className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-bold">{totalTokens.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">Since launch</p>
          </div>

          <div className="bg-card rounded-xl border border-border/50 shadow-card p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">Total Requests</p>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-bold">{totalRequests.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">All requests</p>
          </div>

          <div className="bg-card rounded-xl border border-border/50 shadow-card p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">Estimated Cost</p>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-bold text-success">${totalCost.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Gemini 3 Flash Preview</p>
          </div>

          <div className="bg-card rounded-xl border border-border/50 shadow-card p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-muted-foreground">Unique Employees</p>
              <Users className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-bold">{uniqueEmployees}</div>
            <p className="text-xs text-muted-foreground">Used AI</p>
          </div>
        </div>

        {/* Pricing Info */}
        <div className="bg-info/5 border border-info/20 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <DollarSign className="h-5 w-5 text-info mt-0.5" />
            <div className="text-sm text-info">
              <p className="font-semibold mb-1">Cost Calculation (Gemini 3 Flash Preview):</p>
              <ul className="list-disc list-inside space-y-1 opacity-80">
                <li>Input Price: ${INPUT_PRICE_PER_MILLION.toFixed(2)} per million tokens</li>
                <li>Output Price: ${OUTPUT_PRICE_PER_MILLION.toFixed(2)} per million tokens</li>
                <li>Blended (70% input + 30% output) = ${BLENDED_PRICE_PER_MILLION.toFixed(3)} per million tokens</li>
                <li><strong>Cost = (Tokens ÷ 1,000,000) × {BLENDED_PRICE_PER_MILLION.toFixed(3)}</strong></li>
              </ul>
            </div>
          </div>
        </div>

        {/* Daily Stats */}
        <div className="bg-card rounded-xl border border-border/50 shadow-card overflow-hidden">
          <div className="p-4 border-b border-border/50">
            <h2 className="font-semibold flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Daily Usage
            </h2>
          </div>
          <div className="p-4">
            {dailyStats.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No data yet</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Day</TableHead>
                    <TableHead>Requests</TableHead>
                    <TableHead>Tokens</TableHead>
                    <TableHead>Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dailyStats.map((stat) => (
                    <TableRow key={stat.day}>
                      <TableCell className="font-medium">{formatDay(stat.day)}</TableCell>
                      <TableCell>{stat.requests.toLocaleString()}</TableCell>
                      <TableCell>{stat.tokens.toLocaleString()}</TableCell>
                      <TableCell className="text-success font-medium">
                        ${calculateCost(stat.tokens).toFixed(4)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>

        {/* Employee Stats */}
        <div className="bg-card rounded-xl border border-border/50 shadow-card overflow-hidden">
          <div className="p-4 border-b border-border/50">
            <h2 className="font-semibold flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Usage Per Employee (Total)
            </h2>
          </div>
          <div className="p-4">
            {employeeStats.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No usage data yet</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Requests</TableHead>
                    <TableHead>Tokens</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead>Share</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employeeStats.map((stat) => (
                    <TableRow key={stat.employee_name}>
                      <TableCell className="font-medium">{stat.employee_name}</TableCell>
                      <TableCell>{stat.request_count.toLocaleString()}</TableCell>
                      <TableCell>{stat.total_tokens.toLocaleString()}</TableCell>
                      <TableCell className="text-success font-medium">
                        ${calculateCost(stat.total_tokens).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {((stat.total_tokens / totalTokens) * 100).toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>

        {/* Recent Logs */}
        <div className="bg-card rounded-xl border border-border/50 shadow-card overflow-hidden">
          <div className="p-4 border-b border-border/50">
            <h2 className="font-semibold flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" />
              Last 50 Requests
            </h2>
          </div>
          <div className="p-4">
            {logs.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No requests yet</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Service</TableHead>
                    <TableHead>Tokens</TableHead>
                    <TableHead>Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-muted-foreground">
                        {formatDate(log.created_at)}
                      </TableCell>
                      <TableCell>{log.employee_name || "Unknown"}</TableCell>
                      <TableCell>{getFunctionLabel(log.function_name)}</TableCell>
                      <TableCell>{log.tokens_used?.toLocaleString()}</TableCell>
                      <TableCell className="text-success">
                        ${calculateCost(log.tokens_used || 0).toFixed(5)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default UsageStats;
