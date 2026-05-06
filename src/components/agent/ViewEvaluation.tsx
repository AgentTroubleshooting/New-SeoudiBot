import { useEffect, useState } from "react";
import { ArrowLeft, Search, CheckCircle2, XCircle, AlertTriangle, Loader2, ClipboardCheck, Calendar, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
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

interface AnswerDataRaw {
  questionId: string;
  selectedAnswer: string | null;
  selectedAnswerText: string | null;
  correctAnswer: string;
  correctAnswerText: string;
  isCorrect: boolean;
}

interface QuestionDataRaw {
  id: string;
  question: string;
}

interface TestAttemptRaw {
  id: string;
  agent_id: string;
  agent_name: string;
  score: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  no_answer_count: number;
  completed_at: string;
  questions_data: QuestionDataRaw[];
  answers_data: AnswerDataRaw[];
  reviewed_at: string | null;
  review_confirmed: boolean;
  review_confirmed_at: string | null;
}

interface ProcessedAnswer {
  questionIndex: number;
  questionText: string;
  selectedAnswerText: string | null;
  correctAnswerText: string;
  isCorrect: boolean;
  isNoAnswer: boolean;
}

interface ProcessedTestAttempt {
  id: string;
  agent_id: string;
  agent_name: string;
  score: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  no_answer_count: number;
  completed_at: string;
  answers: ProcessedAnswer[];
  reviewed_at: string | null;
  review_confirmed: boolean;
  review_confirmed_at: string | null;
}

interface TestAttemptSummary {
  id: string;
  agent_id: string;
  agent_name: string;
  score: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  completed_at: string;
  review_confirmed: boolean;
}

interface ViewEvaluationProps {
  onBack: () => void;
}

export function ViewEvaluation({ onBack }: ViewEvaluationProps) {
  const { isAdmin, user } = useAuth();
  const [agentId, setAgentId] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  
  // Step 1: Show list of all attempts
  const [attemptsList, setAttemptsList] = useState<TestAttemptSummary[]>([]);
  const [agentName, setAgentName] = useState("");
  const [showList, setShowList] = useState(false);
  
  // Step 2: Show selected attempt details
  const [selectedAttempt, setSelectedAttempt] = useState<ProcessedTestAttempt | null>(null);
  
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAdmin) {
      setAgentId(String(user?.agentId ?? ""));
      setError("");
    }
  }, [isAdmin, user?.agentId]);

  const processTestAttempt = (rawData: TestAttemptRaw): ProcessedTestAttempt => {
    const questionsMap = new Map<string, string>();
    rawData.questions_data.forEach((q) => {
      questionsMap.set(q.id, q.question);
    });

    const processedAnswers: ProcessedAnswer[] = rawData.answers_data.map((answer, idx) => ({
      questionIndex: idx,
      questionText: questionsMap.get(answer.questionId) || "Question not available",
      selectedAnswerText: answer.selectedAnswerText,
      correctAnswerText: answer.correctAnswerText,
      isCorrect: answer.isCorrect,
      isNoAnswer: answer.selectedAnswer === null,
    }));

    return {
      id: rawData.id,
      agent_id: rawData.agent_id,
      agent_name: rawData.agent_name,
      score: rawData.score,
      total_questions: rawData.total_questions,
      correct_count: rawData.correct_count,
      wrong_count: rawData.wrong_count,
      no_answer_count: rawData.no_answer_count,
      completed_at: rawData.completed_at,
      answers: processedAnswers,
      reviewed_at: rawData.reviewed_at,
      review_confirmed: rawData.review_confirmed,
      review_confirmed_at: rawData.review_confirmed_at,
    };
  };

  const handleSearch = async () => {
    const effectiveAgentId = isAdmin
      ? agentId.trim()
      : String(user?.agentId ?? "").trim();

    if (!effectiveAgentId) {
      setError(isAdmin ? "Please enter your Agent ID" : "No Agent ID is linked to your account");
      return;
    }

    const searchId = effectiveAgentId;
    setAgentId(searchId);

    setLoading(true);
    setError("");
    setAttemptsList([]);
    setSelectedAttempt(null);
    setShowList(false);

    try {
      const result = await secureInvoke("secure-data", {
        body: { action: "getAttemptsByAgent", agentId: searchId },
      });

      const fetchError = result.error;
      const data = result.data;

      if (fetchError) {
        console.error("Error fetching test attempts:", fetchError);
        setError("An error occurred while searching. Please try again.");
        return;
      }

      const attempts = data?.attempts || [];
      if (attempts.length === 0) {
        setError("No evaluations found for this ID");
        return;
      }

      setAgentName(attempts[0].agent_name);
      setAttemptsList(attempts as TestAttemptSummary[]);
      setShowList(true);
    } catch (err) {
      console.error("Error fetching test attempts:", err);
      setError("An error occurred while searching. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAttempt = async (attemptId: string) => {
    setLoading(true);
    try {
      const { data, error: fetchError } = await secureInvoke("secure-data", {
        body: { action: "getAttemptDetail", attemptId },
      });

      if (fetchError) throw fetchError;

      const attemptData = data?.attempt;
      if (!attemptData) throw new Error("Attempt not found");

      // Mark as reviewed
      if (!attemptData.reviewed_at) {
        await secureInvoke("secure-data", {
          body: { action: "markTestReviewed", attemptId },
        });
        attemptData.reviewed_at = new Date().toISOString();
      }

      const processedData = processTestAttempt(attemptData as unknown as TestAttemptRaw);
      setSelectedAttempt(processedData);
    } catch (err) {
      console.error("Error fetching attempt details:", err);
      toast.error("Failed to load evaluation details");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReview = async () => {
    if (!selectedAttempt) return;

    setConfirming(true);
    try {
      const { error: updateError } = await secureInvoke("secure-data", {
        body: { action: "confirmTestReview", attemptId: selectedAttempt.id, agentId: selectedAttempt.agent_id },
      });

      if (updateError) throw updateError;

      setSelectedAttempt({
        ...selectedAttempt,
        review_confirmed: true,
        review_confirmed_at: new Date().toISOString(),
      });

      setAttemptsList(prev => 
        prev.map(a => a.id === selectedAttempt.id ? { ...a, review_confirmed: true } : a)
      );

      toast.success("Review confirmed successfully ✅");
    } catch (err) {
      console.error("Error confirming review:", err);
      toast.error("Failed to confirm review");
    } finally {
      setConfirming(false);
    }
  };

  const handleBackToList = () => {
    setSelectedAttempt(null);
  };

  const handleBackToSearch = () => {
    setShowList(false);
    setAttemptsList([]);
    setAgentName("");
    setAgentId(isAdmin ? "" : String(user?.agentId ?? ""));
  };

  const handleDeleteAttempt = async (attemptId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleting(attemptId);
    try {
      const { error: deleteError } = await secureInvoke("secure-data", {
        body: { action: "deleteOwnAttempt", attemptId, agentId: agentId.trim() },
      });

      if (deleteError) throw deleteError;

      setAttemptsList(prev => prev.filter(a => a.id !== attemptId));
      toast.success("Test deleted successfully");

      if (attemptsList.length <= 1) {
        handleBackToSearch();
      }
    } catch (err) {
      console.error("Error deleting attempt:", err);
      toast.error("Failed to delete test");
    } finally {
      setDeleting(null);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const wrongAnswers = selectedAttempt?.answers?.filter((a) => !a.isCorrect) || [];

  // Search Screen
  if (!showList && !selectedAttempt) {
    return (
      <div className="flex-1 flex flex-col p-4 max-w-4xl mx-auto w-full animate-fade-in" dir="ltr">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-6 transition-colors self-start hover-scale"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            📊 Know Your Evaluation
          </h1>
          <p className="text-gray-500">Enter your Agent ID to view your test results</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm max-w-md mx-auto w-full">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Agent ID
              </label>
              <Input
                type="text"
                value={agentId}
                onChange={(e) => {
                  setAgentId(e.target.value);
                  setError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder={isAdmin ? "Enter your Agent ID" : "Your Agent ID is linked to your account"}
                readOnly={!isAdmin}
              />
            </div>

            {error && (
              <p className="text-red-500 text-sm text-center">{error}</p>
            )}

            <Button
              onClick={handleSearch}
              disabled={loading}
              className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Search
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // List of Attempts Screen
  if (showList && !selectedAttempt) {
    return (
      <div className="flex-1 flex flex-col p-4 max-w-4xl mx-auto w-full animate-fade-in" dir="ltr">
        <button
          onClick={handleBackToSearch}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-6 transition-colors self-start hover-scale"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Search</span>
        </button>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            📋 Your Evaluations
          </h1>
          <p className="text-gray-500">
            Welcome, <span className="font-semibold text-emerald-600">{agentName}</span>
          </p>
          <p className="text-sm text-gray-400 mt-1">
            You have {attemptsList.length} evaluation{attemptsList.length > 1 ? "s" : ""}
          </p>
        </div>

        <div className="space-y-3">
          {attemptsList.map((attempt, index) => (
            <div
              key={attempt.id}
              className="w-full bg-white rounded-xl border border-gray-200 p-4 hover:border-emerald-300 hover:shadow-md transition-all group relative"
            >
              <button
                onClick={() => handleSelectAttempt(attempt.id)}
                disabled={loading}
                className="w-full text-left"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-14 h-14 rounded-xl flex items-center justify-center text-white font-bold text-lg",
                      attempt.score >= 80 ? "bg-gradient-to-br from-emerald-500 to-teal-500" :
                      attempt.score >= 60 ? "bg-gradient-to-br from-amber-500 to-orange-500" :
                      "bg-gradient-to-br from-red-500 to-rose-500"
                    )}>
                      {attempt.score}%
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-gray-800">
                          Test #{attemptsList.length - index}
                        </h3>
                        {attempt.review_confirmed && (
                          <span className="bg-emerald-100 text-emerald-700 text-xs px-2 py-0.5 rounded-full">
                            ✓ Reviewed
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-500 mt-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(attempt.completed_at)}
                      </div>
                      <div className="flex items-center gap-3 mt-2 text-xs">
                        <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                          ✓ {attempt.correct_count} correct
                        </span>
                        <span className="text-red-600 bg-red-50 px-2 py-0.5 rounded">
                          ✗ {attempt.wrong_count} wrong
                        </span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-emerald-600 transition-colors" />
                </div>
              </button>

              {/* Admin Delete Button */}
              {isAdmin && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-3 right-3 p-2 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                      title="Delete this test"
                    >
                      {deleting === attempt.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Test Result</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete Test #{attemptsList.length - index} for {agentName}? This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={(e) => handleDeleteAttempt(attempt.id, e)}
                        className="bg-red-600 hover:bg-red-700"
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          ))}
        </div>

        <div className="text-center mt-6">
          <Button
            variant="outline"
            onClick={handleBackToSearch}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Search Different ID
          </Button>
        </div>
      </div>
    );
  }

  // Selected Attempt Details Screen
  if (selectedAttempt) {
    return (
      <div className="flex-1 flex flex-col p-4 max-w-4xl mx-auto w-full animate-fade-in" dir="ltr">
        <button
          onClick={handleBackToList}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-6 transition-colors self-start hover-scale"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to List</span>
        </button>

        <div className="space-y-6">
          {/* Score Summary */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white mb-4">
                <span className="text-3xl font-bold">{selectedAttempt.score}%</span>
              </div>
              <h2 className="text-xl font-bold text-gray-800">
                {selectedAttempt.agent_name}
              </h2>
              <p className="text-gray-500 text-sm">
                {formatDate(selectedAttempt.completed_at)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="bg-emerald-50 rounded-xl p-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto mb-1" />
                <p className="text-2xl font-bold text-emerald-600">{selectedAttempt.correct_count}</p>
                <p className="text-xs text-gray-500">Correct</p>
              </div>
              <div className="bg-red-50 rounded-xl p-3">
                <XCircle className="h-6 w-6 text-red-600 mx-auto mb-1" />
                <p className="text-2xl font-bold text-red-600">{selectedAttempt.wrong_count}</p>
                <p className="text-xs text-gray-500">Wrong</p>
              </div>
              <div className="bg-gray-100 rounded-xl p-3">
                <AlertTriangle className="h-6 w-6 text-gray-500 mx-auto mb-1" />
                <p className="text-2xl font-bold text-gray-600">{selectedAttempt.no_answer_count}</p>
                <p className="text-xs text-gray-500">No Answer</p>
              </div>
            </div>
          </div>

          {/* Alert Banner */}
          {wrongAnswers.length > 0 && !selectedAttempt.review_confirmed && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-amber-800 font-medium">⚠️ Important Notice</p>
                <p className="text-amber-700 text-sm mt-1">
                  Please review all wrong answers and make sure you understand the correct answer for each one.
                </p>
              </div>
            </div>
          )}

          {/* Wrong Answers Review */}
          {wrongAnswers.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <XCircle className="h-5 w-5 text-red-500" />
                Wrong Answers ({wrongAnswers.length})
              </h3>

              <div className="space-y-4">
                {wrongAnswers.map((answer, index) => (
                  <div
                    key={index}
                    className="border border-red-100 rounded-xl p-4 bg-red-50/30"
                  >
                    <p className="font-medium text-gray-800 mb-3">
                      {answer.questionIndex + 1}. {answer.questionText}
                    </p>

                    <div className="space-y-2 text-sm">
                      <div className="flex items-start gap-2">
                        <span className="text-red-600 font-medium min-w-[100px]">Your Answer:</span>
                        <span className={cn(
                          "px-2 py-1 rounded",
                          answer.isNoAnswer 
                            ? "bg-gray-100 text-gray-600" 
                            : "bg-red-100 text-red-700"
                        )}>
                          {answer.isNoAnswer ? "No answer" : answer.selectedAnswerText || "-"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-600 font-medium min-w-[100px]">Correct:</span>
                        <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded">
                          {answer.correctAnswerText}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Correct Answers */}
          {selectedAttempt.correct_count > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                Correct Answers ({selectedAttempt.correct_count})
              </h3>

              <div className="space-y-3">
                {selectedAttempt.answers
                  ?.filter((a) => a.isCorrect)
                  .map((answer, index) => (
                    <div
                      key={index}
                      className="border border-emerald-100 rounded-xl p-4 bg-emerald-50/30"
                    >
                      <p className="font-medium text-gray-800 mb-2">
                        {answer.questionIndex + 1}. {answer.questionText}
                      </p>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-emerald-600 font-medium">Answer:</span>
                        <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded">
                          {answer.selectedAnswerText}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Confirmation Section */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
            {selectedAttempt.review_confirmed ? (
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 mb-4">
                  <ClipboardCheck className="h-8 w-8 text-emerald-600" />
                </div>
                <h3 className="text-lg font-bold text-emerald-700 mb-2">
                  ✅ Review Confirmed
                </h3>
                <p className="text-gray-500 text-sm">
                  Review confirmed on:{" "}
                  {formatDate(selectedAttempt.review_confirmed_at!)}
                </p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-gray-700 mb-4">
                  After reviewing all wrong answers and understanding the correct answers, click the button below to confirm.
                </p>
                <Button
                  onClick={handleConfirmReview}
                  disabled={confirming}
                  className="gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-8 py-3 text-lg"
                >
                  {confirming ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <ClipboardCheck className="h-5 w-5" />
                  )}
                  Confirm Review Complete
                </Button>
              </div>
            )}
          </div>

          {/* Back Button */}
          <div className="text-center">
            <Button
              variant="outline"
              onClick={handleBackToList}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to All Evaluations
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
