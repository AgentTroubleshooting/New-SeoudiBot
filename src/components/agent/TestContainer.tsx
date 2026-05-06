import { useState, useEffect, useCallback, useRef } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";
import { TestStartScreen } from "./TestStartScreen";
import { TestQuestionScreen, TestQuestion } from "./TestQuestionScreen";
import { TestFinishScreen } from "./TestFinishScreen";
import { toast } from "sonner";

interface QuestionFromDB {
  id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  correct_answer: string;
  time_override: number | null;
}

interface AnswerRecord {
  questionId: string;
  selectedAnswer: string | null;
  selectedAnswerText: string | null;
  correctAnswer: string;
  correctAnswerText: string;
  isCorrect: boolean;
}

type TestPhase = "start" | "loading" | "question" | "finish";

interface TestContainerProps {
  onBack: () => void;
  onTestDisabled?: (reason: string) => void;
}

export function TestContainer({ onBack, onTestDisabled }: TestContainerProps) {
  const { user, isAdmin } = useAuth();
  const [phase, setPhase] = useState<TestPhase>("start");
  const [agentName, setAgentName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const attemptIdRef = useRef<string | null>(null);
  const [results, setResults] = useState({
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    noAnswerCount: 0,
  });

  const [totalQuestions, setTotalQuestions] = useState(20);
  const [timePerQuestion, setTimePerQuestion] = useState(10);
  const [timerMode, setTimerMode] = useState<"per_question" | "total">("total");
  const [totalTimeMinutes, setTotalTimeMinutes] = useState(10);
  const [globalTimeLeft, setGlobalTimeLeft] = useState<number | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const onTestDisabledRef = useRef(onTestDisabled);

  useEffect(() => { onTestDisabledRef.current = onTestDisabled; }, [onTestDisabled]);

  // Stable callback for checking test availability
  const checkTestStillAvailable = useCallback(async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "test_config")
        .single();

      if (error) return true;
      const config = data?.value as any;
      if (!config || config.enabled !== false) return true;

      // Test is disabled
      onTestDisabledRef.current?.(config.reason || "الاختبار مغلق حالياً من قبل الإدارة.");
      return false;
    } catch {
      return true;
    }
  }, []);

  // Fetch test settings via edge function
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data, error } = await secureInvoke("secure-data", {
          body: { action: "getTestSettings" },
        });
        if (!error && data?.value) {
          const val = data.value as any;
          if (val.total_questions) setTotalQuestions(val.total_questions);
          if (val.time_per_question) setTimePerQuestion(val.time_per_question);
          if (val.timer_mode) setTimerMode(val.timer_mode);
          if (val.total_time_minutes) setTotalTimeMinutes(val.total_time_minutes);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setSettingsLoaded(true);
      }
    };
    fetchSettings();
  }, []);

  // Poll test availability every 5 seconds + realtime subscription
  useEffect(() => {
    if (phase === "question") {
      const interval = setInterval(() => { checkTestStillAvailable(); }, 5000);

      const channel = supabase
        .channel('test-avail-in-test')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.test_config' },
          () => { checkTestStillAvailable(); }
        )
        .subscribe();

      return () => {
        clearInterval(interval);
        supabase.removeChannel(channel);
      };
    }
  }, [phase, checkTestStillAvailable]);

  // Global timer countdown for "total" mode
  useEffect(() => {
    if (phase !== "question" || timerMode !== "total" || globalTimeLeft === null) return;
    if (globalTimeLeft <= 0) {
      // Auto-submit remaining questions as no-answer and finish
      const remaining = questions.length - currentQuestionIndex;
      if (remaining > 0) {
        // Force finish - submit current as no answer
        handleAnswer(null);
      }
      return;
    }
    const interval = setInterval(() => {
      setGlobalTimeLeft(prev => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(interval);
  }, [phase, timerMode, globalTimeLeft, questions.length, currentQuestionIndex]);

  // Shuffle array helper
  const shuffleArray = <T,>(array: T[]): T[] => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  // Fetch and prepare questions via edge function
  const fetchQuestions = async () => {
    try {
      const { data: fetchData, error } = await secureInvoke("secure-data", {
        body: { action: "getActiveQuestions" },
      });

      if (error) throw error;

      const isEncoded = fetchData?._enc === true;
      const rawData = (fetchData?.questions || []).map((q: any) => {
        if (isEncoded && q._ca && !q.correct_answer) {
          try {
            const decoded = atob(q._ca);
            const answer = decoded.split(":")[0];
            return { ...q, correct_answer: answer, _ca: undefined, _cs: undefined };
          } catch { return q; }
        }
        return q;
      });

      if (rawData.length === 0) {
        toast.error("لا توجد أسئلة متاحة حالياً");
        setPhase("start");
        return;
      }

      const shuffledQuestions = shuffleArray(rawData as QuestionFromDB[]).slice(0, totalQuestions);

      const preparedQuestions: TestQuestion[] = shuffledQuestions.map((q) => {
        const allOptions = [
          { key: "a", text: q.option_a },
          { key: "b", text: q.option_b },
          { key: "c", text: q.option_c },
          { key: "d", text: q.option_d },
          { key: "e", text: q.option_e },
        ];

        const validOptions = allOptions.filter(
          (opt) => opt.text && opt.text.trim() !== "" && opt.text !== "-" && opt.text !== "لا ينطبق"
        );

        const shuffledOptions = shuffleArray(validOptions);
        const correctOptionText = allOptions.find((o) => o.key === q.correct_answer)?.text;

        const keys = ["a", "b", "c", "d", "e"];
        const finalOptions = shuffledOptions.map((opt, idx) => ({
          key: keys[idx],
          text: opt.text,
        }));

        const finalCorrectKey = finalOptions.find((o) => o.text === correctOptionText)?.key || "a";

        return {
          id: q.id,
          question_text: q.question_text,
          options: finalOptions,
          correct_answer: finalCorrectKey,
          time_override: q.time_override ?? null,
        };
      });

      const { data: attemptData, error: attemptError } = await secureInvoke("secure-data", {
        body: {
          action: "createTestAttempt",
          agentName,
          agentId,
          questionsData: preparedQuestions.map((q) => ({ id: q.id, question: q.question_text })),
          totalQuestions: preparedQuestions.length,
        },
      });

      if (attemptError || !attemptData?.attemptId) {
        console.error("Error creating attempt:", attemptError || "Missing attemptId");
        toast.error("تعذر بدء الاختبار أو حفظه. تأكدي من كتابة نفس الـ ID المسجل به.");
        setPhase("start");
        return;
      }

      setAttemptId(attemptData.attemptId);
      attemptIdRef.current = attemptData.attemptId;
      setQuestions(preparedQuestions);
      if (timerMode === "total") {
        setGlobalTimeLeft(totalTimeMinutes * 60);
      }
      setPhase("question");
    } catch (error) {
      console.error("Error fetching questions:", error);
      toast.error("حدث خطأ أثناء تحميل الأسئلة");
      setPhase("start");
    }
  };

  const handleStart = (name: string, id: string) => {
    const resolvedAgentId = isAdmin ? id.trim() : String(user?.agentId ?? "").trim();
    const resolvedAgentName = isAdmin ? name.trim() : String(user?.name ?? name).trim();

    if (!resolvedAgentId) {
      toast.error("تعذر تحديد Agent ID الخاص بحسابك. تواصلي مع الإدارة.");
      setPhase("start");
      return;
    }

    setAgentName(resolvedAgentName);
    setAgentId(resolvedAgentId);
    setAnswers([]);
    setQuestions([]);
    setAttemptId(null);
    attemptIdRef.current = null;
    setCurrentQuestionIndex(0);
    setPhase("loading");
  };

  useEffect(() => {
    if (phase === "loading") {
      fetchQuestions();
    }
  }, [phase]);

  const handleAnswer = useCallback(async (answer: string | null) => {
    const currentQuestion = questions[currentQuestionIndex];
    const isCorrect = answer !== null && answer === currentQuestion.correct_answer;

    // Get the actual text of the selected and correct answers
    const selectedOption = answer ? currentQuestion.options.find(o => o.key === answer) : null;
    const correctOption = currentQuestion.options.find(o => o.key === currentQuestion.correct_answer);

    const newAnswer: AnswerRecord = {
      questionId: currentQuestion.id,
      selectedAnswer: answer,
      selectedAnswerText: selectedOption?.text || null,
      correctAnswer: currentQuestion.correct_answer,
      correctAnswerText: correctOption?.text || "",
      isCorrect,
    };

    const updatedAnswers = [...answers, newAnswer];
    setAnswers(updatedAnswers);

    // Check if this was the last question
    if (currentQuestionIndex >= questions.length - 1) {
      // Calculate final results
      const correctCount = updatedAnswers.filter(a => a.isCorrect).length;
      const noAnswerCount = updatedAnswers.filter(a => a.selectedAnswer === null).length;
      const wrongCount = updatedAnswers.length - correctCount - noAnswerCount;

      setResults({
        score: correctCount,
        correctCount,
        wrongCount,
        noAnswerCount,
      });

      // Update attempt via edge function (use ref to avoid stale closure)
      const currentAttemptId = attemptIdRef.current;
      if (currentAttemptId) {
        const { error: completeError } = await secureInvoke("secure-data", {
          body: {
            action: "completeTestAttempt",
            attemptId: currentAttemptId,
            agentName,
            agentId,
            questionsData: questions.map((q) => ({ id: q.id, question: q.question_text })),
            answersData: JSON.parse(JSON.stringify(updatedAnswers)),
            score: correctCount,
            correctCount,
            wrongCount,
            noAnswerCount,
          },
        });

        if (completeError) {
          console.error("Failed to complete attempt:", completeError);
          toast.error("تم إنهاء الاختبار لكن تعذر حفظ النتيجة");
        }
      } else {
        console.error("No attemptId available - result not saved");
        toast.error("تم إنهاء الاختبار لكن تعذر حفظ النتيجة");
      }

      setPhase("finish");
    } else {
      setCurrentQuestionIndex(prev => prev + 1);
    }
  }, [currentQuestionIndex, questions, answers, attemptId]);

  const handleRetry = () => {
    setPhase("start");
    setAnswers([]);
    setCurrentQuestionIndex(0);
    setQuestions([]);
    setAttemptId(null);
    attemptIdRef.current = null;
  };

  if (phase === "start") {
    return <TestStartScreen onStart={handleStart} onBack={onBack} />;
  }

  if (phase === "loading") {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-violet-600 mx-auto mb-4" />
          <p className="text-gray-600">جاري تحميل الأسئلة...</p>
        </div>
      </div>
    );
  }

  if (phase === "question" && questions.length > 0) {
    const currentQ = questions[currentQuestionIndex];
    const effectiveTime = currentQ.time_override && currentQ.time_override > 0
      ? currentQ.time_override
      : timePerQuestion;
    return (
      <TestQuestionScreen
        question={currentQ}
        questionNumber={currentQuestionIndex + 1}
        totalQuestions={questions.length}
        onAnswer={handleAnswer}
        timePerQuestion={effectiveTime}
        timerMode={timerMode}
        globalTimeLeft={globalTimeLeft}
        totalTimeSeconds={totalTimeMinutes * 60}
      />
    );
  }

  if (phase === "finish") {
    return (
      <TestFinishScreen
        score={results.score}
        totalQuestions={questions.length}
        correctCount={results.correctCount}
        wrongCount={results.wrongCount}
        noAnswerCount={results.noAnswerCount}
        onRetry={handleRetry}
        onGoHome={onBack}
      />
    );
  }

  return null;
}
