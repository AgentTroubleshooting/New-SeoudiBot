import { useState, useEffect, useCallback } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  ChartContainer, ChartTooltip, ChartTooltipContent,
} from "@/components/ui/chart";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Cell, Tooltip,
} from "recharts";
import {
  Users, MessageSquare, ThumbsUp, TrendingUp, RefreshCw, Loader2,
  Calendar, BarChart3,
} from "lucide-react";

interface AnalyticsData {
  topEmployees: { name: string; code: string; sessions: number; messages: number }[];
  topQuestions: { question: string; count: number }[];
  dailyTrend: { date: string; chat: number; branch: number; magazine: number }[];
  summary: {
    totalSessions: number;
    totalMessages: number;
    totalFeedback: number;
    chatSessions: number;
    branchSessions: number;
    magSessions: number;
  };
}

const COLORS = {
  kbChatbot: "#2563eb",
  magazine: "#0891b2",
  zoneSheet: "#6366f1",
};

const chartConfig = {
  chat: { label: "KB Chatbot", color: COLORS.kbChatbot },
  branch: { label: "Zone Sheet", color: COLORS.zoneSheet },
  magazine: { label: "Magazine", color: COLORS.magazine },
};

const TOP_USER_COLORS = [
  "#2563eb", "#0891b2", "#6366f1", "#0d9488", "#1d4ed8",
  "#7c3aed", "#0e7490", "#4f46e5", "#0369a1", "#4338ca",
];

export default function AnalyticsDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const today = new Date().toISOString().split("T")[0];
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await secureInvoke("secure-data", {
        body: {
          action: "getAnalyticsDashboard",
          dateFrom: dateFrom || undefined,
          dateTo: dateTo ? dateTo + "T23:59:59" : undefined,
        },
      });
      if (res?.data?.topEmployees) setData(res.data as AnalyticsData);
    } catch (e) {
      console.error("Analytics fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 180000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Aggregate all daily trend data into one combined row
  const aggregatedModules = data?.dailyTrend
    ? data.dailyTrend.reduce(
        (acc, d) => {
          acc.chat += d.chat;
          acc.branch += d.branch;
          acc.magazine += d.magazine;
          return acc;
        },
        { chat: 0, branch: 0, magazine: 0 }
      )
    : { chat: 0, branch: 0, magazine: 0 };

  const moduleChartData = [
    { name: "KB Chatbot", value: aggregatedModules.chat, fill: COLORS.kbChatbot },
    { name: "Magazine", value: aggregatedModules.magazine, fill: COLORS.magazine },
    { name: "Zone Sheet", value: aggregatedModules.branch, fill: COLORS.zoneSheet },
  ].sort((a, b) => b.value - a.value);


  const summaryCards = data
    ? [
        { label: "Total Sessions", value: data.summary.totalSessions, icon: TrendingUp, color: "text-blue-600", bg: "bg-blue-50 border-blue-200", iconBg: "bg-blue-100" },
        { label: "User Messages", value: data.summary.totalMessages, icon: MessageSquare, color: "text-cyan-600", bg: "bg-cyan-50 border-cyan-200", iconBg: "bg-cyan-100" },
        { label: "Feedback", value: data.summary.totalFeedback, icon: ThumbsUp, color: "text-indigo-600", bg: "bg-indigo-50 border-indigo-200", iconBg: "bg-indigo-100" },
        { label: "Active Staff", value: data.topEmployees.length, icon: Users, color: "text-teal-600", bg: "bg-teal-50 border-teal-200", iconBg: "bg-teal-100" },
      ]
    : [];

  const topUsersChart = (data?.topEmployees.slice(0, 10).map((emp) => ({
    name: emp.name.length > 14 ? emp.name.substring(0, 14) + "…" : emp.name,
    fullName: emp.name,
    questions: emp.messages,
  })) || []).sort((a, b) => b.questions - a.questions);

  return (
    <AdminLayout userName={user?.name} onRefresh={fetchData}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-blue-600" />
              Analytics Dashboard
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Live analytics · Auto-refresh every 3 min</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-muted/50 rounded-lg px-3 py-1.5">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36 h-8 text-xs border-0 bg-transparent" />
              <span className="text-muted-foreground text-xs">→</span>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36 h-8 text-xs border-0 bg-transparent" />
            </div>
            <Button size="sm" variant="outline" onClick={fetchData} disabled={loading} className="gap-1.5 h-8">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </Button>
          </div>
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          </div>
        ) : data ? (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {summaryCards.map((card) => (
                <Card key={card.label} className={`border-2 shadow-sm hover:shadow-md transition-shadow ${card.bg}`}>
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{card.label}</p>
                        <p className="text-3xl font-bold mt-1.5 text-foreground">{card.value.toLocaleString()}</p>
                      </div>
                      <div className={`h-12 w-12 rounded-xl ${card.iconBg} flex items-center justify-center`}>
                        <card.icon className={`h-6 w-6 ${card.color}`} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Top 10 Users - Column Chart */}
            <Card className="border-2 border-border/40 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-foreground tracking-wide">TOP 10 Active Users</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={{ questions: { label: "Questions", color: COLORS.kbChatbot } }} className="h-[280px] w-full">
                  <BarChart data={topUsersChart} margin={{ top: 10, right: 20, bottom: 40, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "hsl(var(--foreground))" }} interval={0} height={60} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      formatter={(value: number) => value.toLocaleString()}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label}
                    />
                    <Bar dataKey="questions" fill={COLORS.kbChatbot} radius={[4, 4, 0, 0]} barSize={40} label={{ position: 'top', fontSize: 12, fontWeight: 'bold', fill: 'hsl(var(--foreground))' }} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            {/* Daily Activity Chart - aggregated */}
            <Card className="border-2 border-border/40 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-foreground tracking-wide">Activity by Module</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="h-[300px] w-full">
                  <BarChart data={moduleChartData} margin={{ top: 10, right: 20, bottom: 20, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "hsl(var(--foreground))" }} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip formatter={(value: number) => value.toLocaleString()} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={60} label={{ position: 'top', fontSize: 13, fontWeight: 'bold', fill: 'hsl(var(--foreground))' }}>
                      {moduleChartData.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            {/* Top Questions */}
            <Card className="border-2 border-border/40 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-foreground tracking-wide">Most Frequent Questions</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="max-h-[400px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="text-right w-12">#</TableHead>
                        <TableHead className="text-right">السؤال</TableHead>
                        <TableHead className="text-right w-24">التكرار</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.topQuestions.map((q, i) => (
                        <TableRow key={i} className="hover:bg-muted/20">
                          <TableCell className="text-right font-medium text-muted-foreground">{i + 1}</TableCell>
                          <TableCell className="text-right text-sm max-w-[500px] truncate" dir="rtl">{q.question}</TableCell>
                          <TableCell className="text-right">
                            <Badge variant="secondary" className="text-xs font-mono">{q.count}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          <p className="text-center text-muted-foreground py-10">No data available</p>
        )}
      </div>
    </AdminLayout>
  );
}
