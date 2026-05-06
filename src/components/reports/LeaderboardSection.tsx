import { useMemo } from "react";
import { Trophy, Medal, TrendingUp, Users, BarChart3 } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

interface AgentStats {
  agent_name: string;
  agent_id: string;
  attempts: number;
  average_score: number;
  best_score: number;
  latest_score: number;
  total_correct: number;
  total_wrong: number;
  total_no_answer: number;
}

interface AttemptData {
  agent_name: string;
  agent_id: string;
  score: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  no_answer_count: number;
}

interface LeaderboardSectionProps {
  attempts: AttemptData[];
  loading: boolean;
}

export function LeaderboardSection({ attempts, loading }: LeaderboardSectionProps) {
  const stats = useMemo(() => {
    const agentMap = new Map<string, AgentStats>();
    attempts.forEach((attempt) => {
      const existing = agentMap.get(attempt.agent_id);
      if (existing) {
        existing.attempts += 1;
        existing.average_score = ((existing.average_score * (existing.attempts - 1)) + (attempt.score || 0)) / existing.attempts;
        existing.best_score = Math.max(existing.best_score, attempt.score || 0);
        existing.total_correct += attempt.correct_count || 0;
        existing.total_wrong += attempt.wrong_count || 0;
        existing.total_no_answer += attempt.no_answer_count || 0;
      } else {
        agentMap.set(attempt.agent_id, {
          agent_name: attempt.agent_name,
          agent_id: attempt.agent_id,
          attempts: 1,
          average_score: attempt.score || 0,
          best_score: attempt.score || 0,
          latest_score: attempt.score || 0,
          total_correct: attempt.correct_count || 0,
          total_wrong: attempt.wrong_count || 0,
          total_no_answer: attempt.no_answer_count || 0,
        });
      }
    });
    return Array.from(agentMap.values()).sort((a, b) => b.average_score - a.average_score);
  }, [attempts]);

  const getRankIcon = (index: number) => {
    if (index === 0) return <span className="text-2xl">🥇</span>;
    if (index === 1) return <span className="text-2xl">🥈</span>;
    if (index === 2) return <span className="text-2xl">🥉</span>;
    return <span className="text-lg font-bold text-muted-foreground">#{index + 1}</span>;
  };

  const getScoreColor = (score: number) => {
    const pct = (score / 20) * 100;
    if (pct >= 80) return "text-emerald-600";
    if (pct >= 60) return "text-amber-600";
    return "text-red-600";
  };

  const getBarColor = (score: number) => {
    const pct = (score / 20) * 100;
    if (pct >= 80) return "#059669";
    if (pct >= 60) return "#d97706";
    return "#dc2626";
  };

  const chartData = stats.slice(0, 15).map((agent) => ({
    name: agent.agent_name.length > 12 ? agent.agent_name.slice(0, 12) + "…" : agent.agent_name,
    average: Math.round(agent.average_score * 10) / 10,
    best: agent.best_score,
  }));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="glass rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 rounded-lg">
              <Users className="h-5 w-5 text-emerald-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.length}</p>
              <p className="text-sm text-muted-foreground">Total Agents</p>
            </div>
          </div>
        </div>
        <div className="glass rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-violet-500/10 rounded-lg">
              <BarChart3 className="h-5 w-5 text-violet-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">
                {stats.length > 0 ? stats.reduce((a, s) => a + s.attempts, 0) : 0}
              </p>
              <p className="text-sm text-muted-foreground">Total Attempts</p>
            </div>
          </div>
        </div>
        <div className="glass rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/10 rounded-lg">
              <TrendingUp className="h-5 w-5 text-amber-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">
                {stats.length > 0 ? Math.round(stats.reduce((a, s) => a + s.average_score, 0) / stats.length * 10) / 10 : 0}/20
              </p>
              <p className="text-sm text-muted-foreground">Overall Average</p>
            </div>
          </div>
        </div>
        <div className="glass rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-500/10 rounded-lg">
              <Medal className="h-5 w-5 text-green-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">
                {stats.length > 0 ? Math.max(...stats.map(s => s.best_score)) : 0}/20
              </p>
              <p className="text-sm text-muted-foreground">Top Score</p>
            </div>
          </div>
        </div>
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div className="glass rounded-2xl p-6 mb-6">
          <h2 className="font-semibold mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-violet-500" />
            Average Scores by Agent
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 20]} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: number) => [`${value}/20`, "Average Score"]}
                  contentStyle={{ borderRadius: "12px", border: "1px solid hsl(var(--border))" }}
                />
                <Bar dataKey="average" radius={[6, 6, 0, 0]} name="Average">
                  {chartData.map((entry, index) => (
                    <Cell key={index} fill={getBarColor(entry.average)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Rankings Table */}
      <div className="glass rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-border/50 bg-gradient-to-r from-amber-500/10 to-transparent">
          <h2 className="font-semibold flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            Rankings
          </h2>
        </div>
        {stats.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">No test data available yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-border/50">
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-semibold w-16">Rank</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold">Agent</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold">ID</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold">Attempts</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold">Average</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold">Best</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold">Latest</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold">Correct %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {stats.map((agent, index) => {
                  const totalAnswered = agent.total_correct + agent.total_wrong + agent.total_no_answer;
                  const correctPct = totalAnswered > 0 ? Math.round((agent.total_correct / totalAnswered) * 100) : 0;
                  return (
                    <tr
                      key={agent.agent_id}
                      className={cn(
                        "hover:bg-muted/30 transition-colors",
                        index < 3 && "bg-amber-500/5"
                      )}
                    >
                      <td className="py-3 px-4 text-center">{getRankIcon(index)}</td>
                      <td className="py-3 px-4">
                        <p className="font-medium">{agent.agent_name}</p>
                      </td>
                      <td className="py-3 px-4 text-sm text-muted-foreground">{agent.agent_id}</td>
                      <td className="py-3 px-4 text-center text-sm">{agent.attempts}</td>
                      <td className="py-3 px-4 text-center">
                        <span className={cn("font-bold", getScoreColor(agent.average_score))}>
                          {Math.round(agent.average_score * 10) / 10}/20
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={cn("font-semibold", getScoreColor(agent.best_score))}>
                          {agent.best_score}/20
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={cn("text-sm", getScoreColor(agent.latest_score))}>
                          {agent.latest_score}/20
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-16 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                correctPct >= 80 ? "bg-emerald-500" : correctPct >= 60 ? "bg-amber-500" : "bg-red-500"
                              )}
                              style={{ width: `${correctPct}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">{correctPct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
