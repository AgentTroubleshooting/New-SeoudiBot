import { useState, useMemo } from "react";
import {
  Trophy, RefreshCw, Download, Filter, Search, Users, CheckCircle, XCircle,
  AlertTriangle, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp,
  Bell, ArrowUpRight, ArrowDownRight, BarChart3, Award, Target, Calendar,
  ArrowUp, ArrowDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToExcel } from "@/lib/excelExport";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// ── Types ──
export interface QuizAttempt {
  id: string;
  agent_name: string;
  agent_id: string;
  started_at: string;
  completed_at: string | null;
  score: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  no_answer_count: number;
  questions_data: Array<{ id: string; question: string }>;
  answers_data: Array<{
    questionId: string;
    selectedAnswer: string | null;
    selectedAnswerText: string | null;
    correctAnswer: string;
    correctAnswerText: string;
    isCorrect: boolean;
  }>;
}

export interface AgentMember {
  agent_id: string;
  agent_name: string;
  lob?: string | null;
}

interface AgentSummary {
  agentId: string;
  agentName: string;
  lob: string;
  lastScore: number;
  bestScore: number;
  totalQuestions: number;
  attemptCount: number;
  status: "passed" | "failed" | "needs_coaching" | "pending";
  trend: "up" | "down" | "neutral" | "new";
  latestAttempt?: QuizAttempt;
  allAttempts: QuizAttempt[];
}

interface Props {
  title: string;
  attempts: QuizAttempt[];
  members: AgentMember[];
  lobMap?: Record<string, string>;
  onRefresh: () => void;
  showLobColumn?: boolean;
}

function getMonthOptions(attempts: QuizAttempt[]): { value: string; label: string }[] {
  const months = new Set<string>();
  attempts.forEach((a) => {
    const d = a.completed_at || a.started_at;
    if (d) months.add(d.substring(0, 7)); // "YYYY-MM"
  });
  const sorted = Array.from(months).sort().reverse();
  return [
    { value: "all", label: "All Months" },
    ...sorted.map((m) => {
      const [y, mo] = m.split("-");
      const date = new Date(Number(y), Number(mo) - 1);
      return { value: m, label: date.toLocaleDateString("en-US", { year: "numeric", month: "long" }) };
    }),
  ];
}

const PASS_THRESHOLD = 0.6;

function getStatusFromScore(score: number, total: number): AgentSummary["status"] {
  if (total === 0) return "pending";
  const pct = score / total;
  if (pct >= PASS_THRESHOLD) return "passed";
  if (pct < 0.4) return "needs_coaching";
  return "failed";
}

function buildAgentSummaries(
  attempts: QuizAttempt[],
  members: AgentMember[],
  lobMap: Record<string, string>
): AgentSummary[] {
  const grouped = new Map<string, QuizAttempt[]>();
  attempts.forEach((a) => {
    const list = grouped.get(a.agent_id) || [];
    list.push(a);
    grouped.set(a.agent_id, list);
  });

  // Include members who haven't attempted
  const allAgentIds = new Set([
    ...Array.from(grouped.keys()),
    ...members.map((m) => m.agent_id),
  ]);

  const summaries: AgentSummary[] = [];

  allAgentIds.forEach((agentId) => {
    const agentAttempts = (grouped.get(agentId) || []).sort(
      (a, b) => new Date(b.completed_at || b.started_at).getTime() - new Date(a.completed_at || a.started_at).getTime()
    );
    const member = members.find((m) => m.agent_id === agentId);
    const name = agentAttempts[0]?.agent_name || member?.agent_name || agentId;
    const lob = lobMap[agentId] || member?.lob || "";

    if (agentAttempts.length === 0) {
      summaries.push({
        agentId, agentName: name, lob,
        lastScore: 0, bestScore: 0, totalQuestions: 0,
        attemptCount: 0, status: "pending", trend: "new",
        allAttempts: [],
      });
      return;
    }

    const latest = agentAttempts[0];
    const best = Math.max(...agentAttempts.map((a) => a.score));
    const total = latest.total_questions;

    let trend: AgentSummary["trend"] = "new";
    if (agentAttempts.length >= 2) {
      const prev = agentAttempts[1].score;
      trend = latest.score > prev ? "up" : latest.score < prev ? "down" : "neutral";
    }

    summaries.push({
      agentId, agentName: name, lob,
      lastScore: latest.score,
      bestScore: best,
      totalQuestions: total,
      attemptCount: agentAttempts.length,
      status: getStatusFromScore(latest.score, total),
      trend,
      latestAttempt: latest,
      allAttempts: agentAttempts,
    });
  });

  return summaries;
}

// ── Status Badge ──
function StatusBadge({ status }: { status: AgentSummary["status"] }) {
  const config = {
    passed: { label: "Passed", icon: CheckCircle, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    failed: { label: "Failed", icon: XCircle, cls: "bg-red-50 text-red-700 border-red-200" },
    needs_coaching: { label: "Needs Coaching", icon: AlertTriangle, cls: "bg-amber-50 text-amber-700 border-amber-200" },
    pending: { label: "Pending", icon: Minus, cls: "bg-muted text-muted-foreground border-border" },
  }[status];
  const Icon = config.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border", config.cls)}>
      <Icon className="h-3 w-3" /> {config.label}
    </span>
  );
}

// ── Trend Icon ──
function TrendIcon({ trend }: { trend: AgentSummary["trend"] }) {
  if (trend === "up") return <ArrowUpRight className="h-4 w-4 text-emerald-600" />;
  if (trend === "down") return <ArrowDownRight className="h-4 w-4 text-red-500" />;
  if (trend === "neutral") return <Minus className="h-4 w-4 text-muted-foreground" />;
  return <span className="text-xs text-muted-foreground">New</span>;
}

// ── Score Bar ──
function ScoreBar({ score, total }: { score: number; total: number }) {
  const pct = total > 0 ? (score / total) * 100 : 0;
  const color = pct >= 80 ? "bg-emerald-500" : pct >= 60 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="w-20 h-2.5 bg-muted rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm font-medium text-foreground">{score}/{total}</span>
    </div>
  );
}

// ── Donut Chart ──
function DonutChart({ completed, pending }: { completed: number; pending: number }) {
  const total = completed + pending;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const circumference = 2 * Math.PI * 40;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-24 h-24">
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
          <circle cx="50" cy="50" r="40" fill="none" strokeWidth="10" className="stroke-muted" />
          <circle cx="50" cy="50" r="40" fill="none" strokeWidth="10" className="stroke-primary"
            strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-bold text-foreground">{pct}%</span>
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-sm">
          <div className="w-3 h-3 rounded-full bg-primary" />
          <span className="font-semibold text-foreground">{completed}</span>
          <span className="text-muted-foreground">Completed</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <div className="w-3 h-3 rounded-full bg-muted" />
          <span className="font-semibold text-foreground">{pending}</span>
          <span className="text-muted-foreground">Pending</span>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ──
export function QuizResultsDashboard({ title, attempts, members, lobMap = {}, onRefresh, showLobColumn }: Props) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "pending" | "failed" | "improved">("all");
  const [sortBy, setSortBy] = useState<"name" | "lowest" | "highest" | "recent">("recent");
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [scoreSortDir, setScoreSortDir] = useState<"none" | "asc" | "desc">("none");

  const monthOptions = useMemo(() => getMonthOptions(attempts), [attempts]);

  const monthFilteredAttempts = useMemo(() => {
    if (selectedMonth === "all") return attempts;
    return attempts.filter((a) => {
      const d = a.completed_at || a.started_at;
      return d && d.startsWith(selectedMonth);
    });
  }, [attempts, selectedMonth]);

  const summaries = useMemo(() => buildAgentSummaries(monthFilteredAttempts, members, lobMap), [monthFilteredAttempts, members, lobMap]);

  // ── Computed Stats ──
  const totalMembers = summaries.length;
  const completedAgents = summaries.filter((s) => s.attemptCount > 0);
  const pendingAgents = summaries.filter((s) => s.status === "pending");
  const passedAgents = completedAgents.filter((s) => s.status === "passed");
  const failedAgents = completedAgents.filter((s) => s.status === "failed" || s.status === "needs_coaching");
  const improvedAgents = summaries.filter((s) => s.trend === "up");
  const passRate = completedAgents.length > 0 ? Math.round((passedAgents.length / completedAgents.length) * 100) : 0;

  const avgScore = completedAgents.length > 0
    ? (completedAgents.reduce((sum, s) => sum + s.lastScore, 0) / completedAgents.length).toFixed(1)
    : "0";
  const maxTotal = completedAgents.length > 0 ? completedAgents[0]?.totalQuestions || 0 : 0;

  const highestScorers = summaries
    .filter((s) => s.attemptCount > 0)
    .sort((a, b) => b.bestScore - a.bestScore)
    .slice(0, 2);

  const improvePct = summaries.filter((s) => s.attemptCount >= 2).length > 0
    ? Math.round((improvedAgents.length / summaries.filter((s) => s.attemptCount >= 2).length) * 100)
    : 0;

  // ── Filtering & Sorting ──
  const filtered = useMemo(() => {
    let list = summaries;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((s) => s.agentName.toLowerCase().includes(q) || s.agentId.toLowerCase().includes(q));
    }
    if (activeFilter === "pending") list = list.filter((s) => s.status === "pending");
    if (activeFilter === "failed") list = list.filter((s) => s.status === "failed" || s.status === "needs_coaching");
    if (activeFilter === "improved") list = list.filter((s) => s.trend === "up");

    list = [...list].sort((a, b) => {
      if (sortBy === "name") return a.agentName.localeCompare(b.agentName);
      if (sortBy === "lowest") return a.lastScore - b.lastScore;
      if (sortBy === "highest") return b.lastScore - a.lastScore;
      return 0; // recent = default order
    });

    // Apply score column sort if active
    if (scoreSortDir === "asc") list = [...list].sort((a, b) => a.lastScore - b.lastScore);
    if (scoreSortDir === "desc") list = [...list].sort((a, b) => b.lastScore - a.lastScore);

    return list;
  }, [summaries, search, activeFilter, sortBy, scoreSortDir]);

  // ── Insights ──
  const insights = useMemo(() => {
    const list: { icon: typeof AlertTriangle; text: string; color: string }[] = [];
    if (pendingAgents.length > 0)
      list.push({ icon: AlertTriangle, text: `${pendingAgents.length} members have not completed the quiz`, color: "text-amber-600" });
    if (failedAgents.length > 0)
      list.push({ icon: XCircle, text: `${failedAgents.length} members scored below passing`, color: "text-red-600" });
    if (improvedAgents.length > 0)
      list.push({ icon: TrendingUp, text: `${improvedAgents.length} members improved on second attempt`, color: "text-emerald-600" });
    return list;
  }, [pendingAgents, failedAgents, improvedAgents]);

  // ── Export ──
  const handleExportAll = () => {
    if (completedAgents.length === 0) { toast.error("No results to export"); return; }
    const allQuestionsMap = new Map<string, string>();
    attempts.forEach((a) => a.questions_data.forEach((q) => {
      if (!allQuestionsMap.has(q.id)) allQuestionsMap.set(q.id, q.question);
    }));
    const allQuestions = Array.from(allQuestionsMap.entries());
    const headerRow: string[] = ["Name", "Score", "Agent ID"];
    if (showLobColumn) headerRow.push("LOB");
    allQuestions.forEach(([_, qt]) => headerRow.push(qt));
    const dataRows = attempts.map((a) => {
      const pct = a.total_questions ? `${Math.round((a.score / a.total_questions) * 100)}%` : "0%";
      const row: (string | number)[] = [a.agent_name, pct, a.agent_id];
      if (showLobColumn) row.push(lobMap[a.agent_id] || "—");
      allQuestions.forEach(([qId]) => {
        const idx = a.questions_data.findIndex((q) => q.id === qId);
        if (idx === -1 || !a.answers_data[idx]) { row.push("—"); return; }
        const ans = a.answers_data[idx];
        row.push(ans.selectedAnswer === null ? "No Answer" : (ans.selectedAnswerText || ans.selectedAnswer?.toUpperCase() || ""));
      });
      return row;
    });
    const dateStr = new Date().toISOString().split("T")[0];
    exportToExcel([headerRow, ...dataRows], "Quiz Results", `Quiz_Results_${dateStr}.xlsx`);
    toast.success(`Exported ${attempts.length} results`);
  };

  const filterTabs = [
    { key: "all" as const, label: "All Members", count: summaries.length },
    { key: "pending" as const, label: "Pending", count: pendingAgents.length },
    { key: "failed" as const, label: "Failed", count: failedAgents.length },
    { key: "improved" as const, label: "Improved", count: improvedAgents.length },
  ];

  return (
    <div className="max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Trophy className="h-6 w-6 text-amber-500" />
            {title}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onRefresh} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportAll} className="gap-2 text-emerald-600 border-emerald-300 hover:bg-emerald-50" disabled={completedAgents.length === 0}>
            <Download className="h-4 w-4" /> Export All
          </Button>
        </div>
      </div>

      {/* Month Filter */}
      {monthOptions.length > 1 && (
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-9 rounded-lg border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="bg-card rounded-xl p-4 border border-border/50">
          <div className="flex items-center gap-2 mb-2 text-muted-foreground">
            <Users className="h-4 w-4" />
            <span className="text-xs">Team Members</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{totalMembers}</p>
        </div>
        <div className="bg-card rounded-xl p-4 border border-border/50">
          <div className="flex items-center gap-2 mb-2 text-muted-foreground">
            <CheckCircle className="h-4 w-4" />
            <span className="text-xs">Completed</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{completedAgents.length}</p>
          <p className="text-xs text-primary mt-0.5">Pending: {pendingAgents.length}</p>
        </div>
        <div className="bg-card rounded-xl p-4 border border-border/50">
          <div className="flex items-center gap-2 mb-2 text-muted-foreground">
            <Target className="h-4 w-4" />
            <span className="text-xs">Pass Rate</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{passRate}%</p>
          <p className="text-xs text-muted-foreground mt-0.5">{passedAgents.length} Passed / {failedAgents.length} Failed</p>
        </div>
        <div className="bg-card rounded-xl p-4 border border-border/50">
          <div className="flex items-center gap-2 mb-2 text-muted-foreground">
            <BarChart3 className="h-4 w-4" />
            <span className="text-xs">Average Score</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{avgScore}<span className="text-sm text-muted-foreground">/{maxTotal}</span></p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Main Content */}
        <div className="flex-1 min-w-0">
          {/* Filter Tabs + Search */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap gap-2">
              {filterTabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveFilter(tab.key)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all",
                    activeFilter === tab.key
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-48">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name or ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-sm"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="h-9 rounded-lg border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="recent">Recent</option>
                <option value="lowest">Lowest Score</option>
                <option value="highest">Highest Score</option>
                <option value="name">Name</option>
              </select>
            </div>
          </div>

          {/* Agents Table */}
          <div className="bg-card rounded-xl border border-border/50 overflow-hidden">
            {/* Table Header */}
            <div className="grid grid-cols-[2fr_1fr_1fr_80px_100px_80px] gap-2 px-4 py-3 bg-muted/50 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b border-border/50">
              <span>Name</span>
              <button
                onClick={() => setScoreSortDir(scoreSortDir === "desc" ? "asc" : "desc")}
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                Last Score
                {scoreSortDir === "desc" ? <ArrowDown className="h-3 w-3" /> : scoreSortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3 opacity-30" />}
              </button>
              <span>Best Score</span>
              <span>Attempts</span>
              <span>Status</span>
              <span>Trend</span>
            </div>

            {/* Table Body */}
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <Users className="h-10 w-10 mx-auto mb-3 opacity-50" />
                <p>No results found</p>
              </div>
            ) : (
              <div className="divide-y divide-border/30">
                {filtered.map((agent) => (
                  <div key={agent.agentId}>
                    <button
                      onClick={() => setExpandedAgent(expandedAgent === agent.agentId ? null : agent.agentId)}
                      className="w-full grid grid-cols-[2fr_1fr_1fr_80px_100px_80px] gap-2 px-4 py-3 items-center hover:bg-muted/20 transition-colors text-left"
                    >
                      {/* Name */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                          <span className="text-sm font-bold text-primary">
                            {agent.agentName.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground text-sm truncate">{agent.agentName}</p>
                          <p className="text-xs text-muted-foreground">ID {agent.agentId}{showLobColumn && agent.lob ? ` • ${agent.lob}` : ""}</p>
                        </div>
                      </div>

                      {/* Last Score */}
                      {agent.attemptCount > 0 ? (
                        <ScoreBar score={agent.lastScore} total={agent.totalQuestions} />
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}

                      {/* Best Score */}
                      {agent.attemptCount > 0 ? (
                        <span className="text-sm font-medium text-foreground">{agent.bestScore}/{agent.totalQuestions}</span>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}

                      {/* Attempts */}
                      <span className="text-sm text-foreground">{agent.attemptCount || "0"}</span>

                      {/* Status */}
                      <StatusBadge status={agent.status} />

                      {/* Trend */}
                      <div className="flex items-center gap-1">
                        <TrendIcon trend={agent.trend} />
                        {expandedAgent === agent.agentId ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                      </div>
                    </button>

                    {/* Expanded Details */}
                    {expandedAgent === agent.agentId && agent.latestAttempt && (
                      <div className="px-4 pb-4 border-t border-border/30 bg-muted/10">
                        <div className="flex justify-between items-center mt-3 mb-3">
                          <p className="text-xs text-muted-foreground">
                            Latest attempt: {new Date(agent.latestAttempt.completed_at || agent.latestAttempt.started_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                          </p>
                          <Button
                            variant="outline" size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              const a = agent.latestAttempt!;
                              const wsData = [[
                                "Name", "Score", "Agent ID",
                                ...a.questions_data.map((q) => q.question),
                              ]];
                              const pct = `${Math.round((a.score / a.total_questions) * 100)}%`;
                              wsData.push([
                                a.agent_name, pct, a.agent_id,
                                ...a.questions_data.map((_, idx) => {
                                  const ans = a.answers_data[idx];
                                  if (!ans) return "—";
                                  if (ans.selectedAnswer === null) return "No Answer";
                                  return ans.selectedAnswerText || ans.selectedAnswer?.toUpperCase() || "";
                                }),
                              ]);
                              const dateStr = new Date(a.completed_at || a.started_at).toISOString().split("T")[0];
                              exportToExcel(wsData, "Report", `Report_${a.agent_name}_${dateStr}.xlsx`);
                              toast.success("Report exported");
                            }}
                            className="gap-2"
                          >
                            <Download className="h-3 w-3" /> Export
                          </Button>
                        </div>
                        <div className="space-y-2 max-h-80 overflow-y-auto">
                          {agent.latestAttempt.questions_data.map((q, idx) => {
                            const answer = agent.latestAttempt!.answers_data[idx];
                            return (
                              <div
                                key={q.id}
                                className={cn(
                                  "p-3 rounded-lg text-sm",
                                  answer?.isCorrect ? "bg-emerald-50 dark:bg-emerald-950/30" :
                                  answer?.selectedAnswer === null ? "bg-muted/30" : "bg-red-50 dark:bg-red-950/30"
                                )}
                              >
                                <p className="font-medium mb-1">{idx + 1}. {q.question}</p>
                                <div className="flex flex-wrap gap-4 text-xs">
                                  <span>Agent: <strong>{answer?.selectedAnswer === null ? "No answer" : (answer?.selectedAnswerText || answer?.selectedAnswer?.toUpperCase())}</strong></span>
                                  <span>Correct: <strong>{answer?.correctAnswerText || answer?.correctAnswer?.toUpperCase()}</strong></span>
                                  <span className={answer?.isCorrect ? "text-emerald-600" : answer?.selectedAnswer === null ? "text-muted-foreground" : "text-red-600"}>
                                    {answer?.isCorrect ? "✓ Correct" : answer?.selectedAnswer === null ? "— Skipped" : "✗ Wrong"}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="w-full lg:w-72 shrink-0 space-y-4">
          {/* Recommended Actions */}
          <div className="bg-card rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-foreground mb-3">Recommended Actions</h3>
            <div className="space-y-3">
              {insights.length === 0 ? (
                <p className="text-xs text-muted-foreground">No actions needed 🎉</p>
              ) : (
                insights.map((insight, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <insight.icon className={cn("h-4 w-4 mt-0.5 shrink-0", insight.color)} />
                    <p className="text-xs text-muted-foreground leading-relaxed">{insight.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Completion Chart */}
          <div className="bg-card rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-foreground mb-4">Completion</h3>
            <DonutChart completed={completedAgents.length} pending={pendingAgents.length} />
          </div>
        </div>
      </div>
    </div>
  );
}