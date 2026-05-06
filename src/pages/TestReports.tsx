import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Search, Filter, CheckCircle, XCircle, MinusCircle, Calendar, User, Trophy, RefreshCw, ChevronDown, ChevronUp, Trash2, AlertTriangle, Download, FileSpreadsheet, ClipboardList } from "lucide-react";
import { exportToExcel } from "@/lib/excelExport";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { LeaderboardSection } from "@/components/reports/LeaderboardSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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

interface TestAttempt {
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
  status: string;
  reviewed_at: string | null;
  review_confirmed: boolean;
  review_confirmed_at: string | null;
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

export default function TestReports() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading, isAdmin, isLoggedIn } = useAuth();
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchAgentId, setSearchAgentId] = useState("");
  const [searchDate, setSearchDate] = useState("");
  const [minScore, setMinScore] = useState("");
  const [maxScore, setMaxScore] = useState("");
  const [expandedAttempt, setExpandedAttempt] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || !isAdmin)) {
      navigate("/");
    }
  }, [authLoading, isLoggedIn, isAdmin, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchAttempts();
    }
  }, [isAdmin]);

  const fetchAttempts = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getTestAttempts" },
      });
      if (error) throw error;
      setAttempts((data?.attempts as unknown as TestAttempt[]) || []);
    } catch (error) {
      console.error("Error fetching attempts:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSingle = async (attemptId: string) => {
    setDeletingId(attemptId);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteTestAttempt", attemptId },
      });
      if (error) throw error;
      setAttempts(attempts.filter((a) => a.id !== attemptId));
      setExpandedAttempt(null);
      toast.success("Report deleted successfully");
    } catch (error) {
      console.error("Error deleting attempt:", error);
      toast.error("Failed to delete report");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteAll = async () => {
    setDeletingAll(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteAllTestAttempts" },
      });
      if (error) throw error;
      setAttempts([]);
      setExpandedAttempt(null);
      toast.success("All reports deleted successfully");
    } catch (error) {
      console.error("Error deleting all attempts:", error);
      toast.error("Failed to delete all reports");
    } finally {
      setDeletingAll(false);
    }
  };

  const getAnswerExportText = (answer?: TestAttempt["answers_data"][number]) => {
    if (!answer) return "—";
    if (answer.selectedAnswer === null) return "No Answer";
    return answer.selectedAnswerText || answer.selectedAnswer?.toUpperCase() || "";
  };

  const buildSummarySheetData = (exportAttempts: TestAttempt[]) => {
    const allQuestionsMap = new Map<string, string>();

    exportAttempts.forEach((attempt) => {
      attempt.questions_data.forEach((question) => {
        if (!allQuestionsMap.has(question.id)) {
          allQuestionsMap.set(question.id, question.question);
        }
      });
    });

    const allQuestions = Array.from(allQuestionsMap.entries());
    const headerRow: string[] = ["Name", "Score", "Agent ID"];

    allQuestions.forEach(([_, questionText]) => {
      headerRow.push(questionText);
    });

    const dataRows: (string | number)[][] = exportAttempts.map((attempt) => {
      const percentage = attempt.total_questions
        ? `${Math.round((attempt.score / attempt.total_questions) * 100)}%`
        : "0%";

      const row: (string | number)[] = [
        attempt.agent_name,
        percentage,
        attempt.agent_id,
      ];

      allQuestions.forEach(([questionId]) => {
        const questionIndex = attempt.questions_data.findIndex((question) => question.id === questionId);
        row.push(questionIndex === -1 ? "—" : getAnswerExportText(attempt.answers_data[questionIndex]));
      });

      return row;
    });

    return [headerRow, ...dataRows];
  };

  const handleExportToExcel = (attempt: TestAttempt) => {
    const wsData = buildSummarySheetData([attempt]);
    const dateStr = new Date(attempt.completed_at || attempt.started_at).toISOString().split("T")[0];
    const filename = `Report_${attempt.agent_name}_${attempt.agent_id}_${dateStr}.xlsx`;
    exportToExcel(wsData, "Test Report", filename);
    toast.success("Report exported successfully");
  };


  // Export all results in a single summary sheet with questions as columns
  const handleExportSummarySheet = () => {
    if (filteredAttempts.length === 0) {
      toast.error("No reports to export");
      return;
    }

    const wsData = buildSummarySheetData(filteredAttempts);

    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `SEOUDI_Contact_Center_Quiz_Results_${dateStr}.xlsx`;
    exportToExcel(wsData, "SEOUDI Contact Center Quiz", filename);
    toast.success(`Exported summary sheet with ${filteredAttempts.length} agents successfully`);
  };

  const filteredAttempts = attempts.filter((attempt) => {
    if (searchAgentId && !attempt.agent_id.toLowerCase().includes(searchAgentId.toLowerCase())) {
      return false;
    }
    if (searchDate) {
      const attemptDate = new Date(attempt.completed_at || attempt.started_at).toISOString().split("T")[0];
      if (attemptDate !== searchDate) {
        return false;
      }
    }
    if (minScore && attempt.score < parseInt(minScore)) {
      return false;
    }
    if (maxScore && attempt.score > parseInt(maxScore)) {
      return false;
    }
    return true;
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getScoreColor = (score: number, total: number) => {
    const percentage = (score / total) * 100;
    if (percentage >= 80) return "text-emerald-600 bg-emerald-50";
    if (percentage >= 60) return "text-amber-600 bg-amber-50";
    return "text-red-600 bg-red-50";
  };

  if (authLoading || !isAdmin) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  const headerButtons = (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={fetchAttempts} className="gap-2">
        <RefreshCw className="h-4 w-4" />
        Refresh
      </Button>
      <Button 
        variant="outline" 
        size="sm" 
        onClick={handleExportSummarySheet}
        className="gap-2 text-success border-success/30 hover:bg-success/10"
        disabled={filteredAttempts.length === 0}
      >
        <FileSpreadsheet className="h-4 w-4" />
        Summary Sheet
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button 
            variant="destructive" 
            size="sm" 
            className="gap-2"
            disabled={filteredAttempts.length === 0 || deletingAll}
          >
            {deletingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete All
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Delete All Reports?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete all {attempts.length} test reports from the database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAll}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  const handleRefreshAll = () => {
    fetchAttempts();
  };

  return (
    <AdminLayout headerExtra={headerButtons} onRefresh={handleRefreshAll}>

      <div className="space-y-8">
        {/* Leaderboard Section */}
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
            <Trophy className="h-6 w-6 text-amber-500" />
            Leaderboard
          </h2>
          <LeaderboardSection attempts={attempts} loading={loading} />
        </div>

        {/* Divider */}
        <div className="border-t border-border/50" />

        {/* Test Reports Section */}
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
            <ClipboardList className="h-6 w-6 text-violet-500" />
            Test Reports
          </h2>

          {/* Filters */}
          <div className="glass rounded-2xl p-4 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Filter className="h-5 w-5 text-muted-foreground" />
            <h3 className="font-semibold">Filter Results</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">Agent ID</label>
              <Input
                placeholder="Search by ID"
                value={searchAgentId}
                onChange={(e) => setSearchAgentId(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">Date</label>
              <Input
                type="date"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">Min Score</label>
              <Input
                type="number"
                placeholder="0"
                min="0"
                max="20"
                value={minScore}
                onChange={(e) => setMinScore(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">Max Score</label>
              <Input
                type="number"
                placeholder="20"
                min="0"
                max="20"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Stats Summary */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 stagger-fade-in">
          <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-primary/10 transition-all duration-300">
            <p className="text-sm font-medium text-muted-foreground mb-2">Total Attempts</p>
            <p className="text-3xl font-bold text-primary">{filteredAttempts.length}</p>
          </div>
          <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-success/10 transition-all duration-300">
            <p className="text-sm font-medium text-muted-foreground mb-2">Average Score</p>
            <p className="text-3xl font-bold text-success">
              {filteredAttempts.length > 0
                ? Math.round(filteredAttempts.reduce((acc, a) => acc + a.score, 0) / filteredAttempts.length)
                : 0}
              <span className="text-lg">/20</span>
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-blue-400/10 transition-all duration-300">
            <p className="text-sm font-medium text-muted-foreground mb-2">Highest Score</p>
            <p className="text-3xl font-bold text-info">
              {filteredAttempts.length > 0 ? Math.max(...filteredAttempts.map((a) => a.score)) : 0}<span className="text-lg">/20</span>
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-warning/10 transition-all duration-300">
            <p className="text-sm font-medium text-muted-foreground mb-2">Lowest Score</p>
            <p className="text-3xl font-bold text-warning">
              {filteredAttempts.length > 0 ? Math.min(...filteredAttempts.map((a) => a.score)) : 0}<span className="text-lg">/20</span>
            </p>
          </div>
        </div>

        {/* Results Table */}
        <div className="glass-card rounded-2xl overflow-hidden border border-white/40 animate-fade-in">
          {loading ? (
            <div className="p-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-violet-600 mx-auto mb-4" />
              <p className="text-gray-500">Loading results...</p>
            </div>
          ) : filteredAttempts.length === 0 ? (
            <div className="p-12 text-center">
              <Trophy className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No results found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredAttempts.map((attempt) => (
                <div key={attempt.id}>
                  <button
                    onClick={() => setExpandedAttempt(expandedAttempt === attempt.id ? null : attempt.id)}
                    className="w-full p-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="p-2 bg-gray-100 rounded-full">
                          <User className="h-5 w-5 text-gray-600" />
                        </div>
                        <div className="text-left">
                          <p className="font-semibold text-gray-800">{attempt.agent_name}</p>
                          <p className="text-sm text-gray-500">ID: {attempt.agent_id}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-left">
                          <div className="flex items-center gap-1 text-sm text-gray-500">
                            <Calendar className="h-4 w-4" />
                            <span>{formatDate(attempt.completed_at || attempt.started_at)}</span>
                          </div>
                        </div>
                        <div
                          className={cn(
                            "px-4 py-2 rounded-xl font-bold",
                            getScoreColor(attempt.score, attempt.total_questions)
                          )}
                        >
                          {attempt.score}/{attempt.total_questions}
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <span className="flex items-center gap-1 text-emerald-600">
                            <CheckCircle className="h-4 w-4" />
                            {attempt.correct_count}
                          </span>
                          <span className="flex items-center gap-1 text-red-500">
                            <XCircle className="h-4 w-4" />
                            {attempt.wrong_count}
                          </span>
                          <span className="flex items-center gap-1 text-gray-400">
                            <MinusCircle className="h-4 w-4" />
                            {attempt.no_answer_count}
                          </span>
                        </div>
                        {/* Review Status Badge */}
                        <div className={cn(
                          "px-2 py-1 rounded-full text-xs font-medium",
                          attempt.review_confirmed
                            ? "bg-emerald-100 text-emerald-700"
                            : attempt.reviewed_at
                            ? "bg-amber-100 text-amber-700"
                            : "bg-gray-100 text-gray-500"
                        )}>
                          {attempt.review_confirmed ? "✅ Reviewed" : attempt.reviewed_at ? "👁️ Viewed" : "⏳ Pending"}
                        </div>
                        {expandedAttempt === attempt.id ? (
                          <ChevronUp className="h-5 w-5 text-gray-400" />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-gray-400" />
                        )}
                        {/* Export to Excel Button */}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportToExcel(attempt);
                              }}
                              className="flex items-center gap-1 px-3 py-1.5 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors font-medium text-sm"
                            >
                              <Download className="h-4 w-4" />
                              <span>Excel</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Export to Excel</p>
                          </TooltipContent>
                        </Tooltip>
                        {/* Delete Single Button */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button
                              onClick={(e) => e.stopPropagation()}
                              className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                              disabled={deletingId === attempt.id}
                            >
                              {deletingId === attempt.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </AlertDialogTrigger>
                          <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                            <AlertDialogHeader>
                              <AlertDialogTitle className="flex items-center gap-2">
                                <AlertTriangle className="h-5 w-5 text-red-500" />
                                Delete Report?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                Delete test report for <strong>{attempt.agent_name}</strong> (ID: {attempt.agent_id})? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteSingle(attempt.id)}
                                className="bg-red-600 hover:bg-red-700"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </button>

                  {/* Expanded details */}
                  {expandedAttempt === attempt.id && (
                    <div className="px-6 pb-6 bg-gray-50 border-t border-gray-100">
                      {/* Review Status Info */}
                      <div className="mt-4 mb-4 p-3 rounded-lg border bg-white">
                        <h4 className="font-semibold text-gray-700 mb-2">Review Status:</h4>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                          <div>
                            <span className="text-gray-500">First Viewed:</span>
                            <p className={attempt.reviewed_at ? "text-blue-600 font-medium" : "text-gray-400"}>
                              {attempt.reviewed_at ? formatDate(attempt.reviewed_at) : "Not viewed yet"}
                            </p>
                          </div>
                          <div>
                            <span className="text-gray-500">Review Confirmed:</span>
                            <p className={attempt.review_confirmed ? "text-emerald-600 font-medium" : "text-amber-600"}>
                              {attempt.review_confirmed ? "Yes ✅" : "No ⏳"}
                            </p>
                          </div>
                          <div>
                            <span className="text-gray-500">Confirmed At:</span>
                            <p className={attempt.review_confirmed_at ? "text-emerald-600 font-medium" : "text-gray-400"}>
                              {attempt.review_confirmed_at ? formatDate(attempt.review_confirmed_at) : "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      <h4 className="font-semibold text-gray-700 mb-3">Answer Details:</h4>
                      <div className="space-y-2 max-h-96 overflow-y-auto">
                        {attempt.questions_data.map((q, idx) => {
                          const answer = attempt.answers_data[idx];
                          return (
                            <div
                              key={q.id}
                              className={cn(
                                "p-3 rounded-lg border text-sm",
                                answer?.isCorrect
                                  ? "bg-emerald-50 border-emerald-200"
                                  : answer?.selectedAnswer === null
                                  ? "bg-gray-100 border-gray-200"
                                  : "bg-red-50 border-red-200"
                              )}
                            >
                              <div className="flex items-start gap-3">
                                <span className="font-bold text-gray-600">{idx + 1}.</span>
                                <div className="flex-1">
                                  <p className="text-gray-800">{q.question}</p>
                                  <div className="mt-2 text-xs space-y-1">
                                    <div className="flex items-start gap-2">
                                      <span className="font-semibold text-gray-600 whitespace-nowrap">Their Answer:</span>
                                      <span className={answer?.selectedAnswer === null ? "text-gray-400" : answer?.isCorrect ? "text-emerald-700" : "text-red-600"}>
                                        {answer?.selectedAnswer === null
                                          ? "No answer"
                                          : answer?.selectedAnswerText || answer?.selectedAnswer?.toUpperCase()}
                                      </span>
                                    </div>
                                    <div className="flex items-start gap-2">
                                      <span className="font-semibold text-gray-600 whitespace-nowrap">Correct:</span>
                                      <span className="text-emerald-700">
                                        {answer?.correctAnswerText || answer?.correctAnswer?.toUpperCase()}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                {answer?.isCorrect ? (
                                  <CheckCircle className="h-5 w-5 text-emerald-500" />
                                ) : answer?.selectedAnswer === null ? (
                                  <MinusCircle className="h-5 w-5 text-gray-400" />
                                ) : (
                                  <XCircle className="h-5 w-5 text-red-500" />
                                )}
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
      </div>
    </AdminLayout>
  );
}
