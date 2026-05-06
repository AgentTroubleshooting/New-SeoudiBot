import { useState, useEffect, useCallback } from "react";
import { Timer, ChevronLeft, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export interface TestQuestion {
  id: string;
  question_text: string;
  options: { key: string; text: string }[];
  correct_answer: string;
  time_override?: number | null;
}

interface TestQuestionScreenProps {
  question: TestQuestion;
  questionNumber: number;
  totalQuestions: number;
  onAnswer: (answer: string | null) => void;
  timePerQuestion?: number;
  timerMode?: "per_question" | "total";
  globalTimeLeft?: number | null;
  totalTimeSeconds?: number;
}

export function TestQuestionScreen({
  question,
  questionNumber,
  totalQuestions,
  onAnswer,
  timePerQuestion = 10,
  timerMode = "per_question",
  globalTimeLeft,
  totalTimeSeconds = 600,
}: TestQuestionScreenProps) {
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(timePerQuestion);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = useCallback(() => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    onAnswer(selectedAnswer);
  }, [selectedAnswer, onAnswer, isSubmitting]);

  // Per-question timer reset
  useEffect(() => {
    setSelectedAnswer(null);
    setTimeLeft(timePerQuestion);
    setIsSubmitting(false);
  }, [question.id, timePerQuestion]);

  // Per-question countdown (only in per_question mode)
  useEffect(() => {
    if (timerMode !== "per_question") return;
    if (timeLeft <= 0) {
      handleSubmit();
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, handleSubmit, timerMode]);

  const progressPercent = (questionNumber / totalQuestions) * 100;

  // Format time as mm:ss
  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const isGlobalMode = timerMode === "total";
  const displayTime = isGlobalMode ? (globalTimeLeft ?? 0) : timeLeft;
  const timerPercent = isGlobalMode
    ? ((globalTimeLeft ?? 0) / totalTimeSeconds) * 100
    : (timeLeft / timePerQuestion) * 100;

  const getTimerColor = () => {
    if (isGlobalMode) {
      if ((globalTimeLeft ?? 0) <= 60) return "text-red-500";
      if ((globalTimeLeft ?? 0) <= 120) return "text-amber-500";
      return "text-emerald-600";
    }
    if (timeLeft <= 3) return "text-red-500";
    if (timeLeft <= 5) return "text-amber-500";
    return "text-emerald-600";
  };

  const optionLabels = ["أ", "ب", "ج", "د", "هـ"];

  return (
    <div className="flex-1 flex flex-col p-4 md:p-6 max-w-3xl mx-auto w-full" dir="rtl">
      {/* Header with progress and timer */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-6 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-gray-600 font-medium">
            سؤال {questionNumber} من {totalQuestions}
          </span>
          <div className={cn("flex items-center gap-2 font-bold text-lg", getTimerColor())}>
            {isGlobalMode ? <Clock className="h-5 w-5" /> : <Timer className="h-5 w-5" />}
            <span>{isGlobalMode ? formatTime(displayTime) : displayTime}</span>
          </div>
        </div>
        
        {/* Question progress */}
        <Progress value={progressPercent} className="h-2 mb-3" />
        
        {/* Timer progress */}
        <div className="relative h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full transition-all duration-1000 ease-linear",
              displayTime <= (isGlobalMode ? 60 : 3) ? "bg-red-500" : displayTime <= (isGlobalMode ? 120 : 5) ? "bg-amber-500" : "bg-emerald-500"
            )}
            style={{ width: `${timerPercent}%` }}
          />
        </div>
      </div>

      {/* Question */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6 shadow-sm">
        <h2 className="text-xl md:text-2xl font-bold text-gray-800 leading-relaxed">
          {question.question_text}
        </h2>
      </div>

      {/* Options */}
      <div className="space-y-3 mb-6">
        {question.options.map((option, index) => (
          <button
            key={option.key}
            onClick={() => !isSubmitting && setSelectedAnswer(option.key)}
            disabled={isSubmitting}
            className={cn(
              "w-full text-right p-4 rounded-xl border-2 transition-all duration-200",
              "flex items-center gap-4 group",
              selectedAnswer === option.key
                ? "border-violet-500 bg-violet-50 shadow-md"
                : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50",
              isSubmitting && "opacity-70 cursor-not-allowed"
            )}
          >
            <div
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0 transition-colors",
                selectedAnswer === option.key
                  ? "bg-violet-500 text-white"
                  : "bg-gray-100 text-gray-600 group-hover:bg-gray-200"
              )}
            >
              {optionLabels[index]}
            </div>
            <span className={cn(
              "text-lg flex-1",
              selectedAnswer === option.key ? "text-violet-800 font-medium" : "text-gray-700"
            )}>
              {option.text}
            </span>
            {selectedAnswer === option.key && (
              <CheckCircle2 className="h-6 w-6 text-violet-500 flex-shrink-0" />
            )}
          </button>
        ))}
      </div>

      {/* Next button */}
      <Button
        onClick={handleSubmit}
        disabled={isSubmitting}
        className={cn(
          "w-full h-14 text-lg gap-3 transition-all",
          selectedAnswer
            ? "bg-gradient-to-l from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700"
            : "bg-gray-400 hover:bg-gray-500"
        )}
      >
        {questionNumber === totalQuestions ? (
          <>
            <CheckCircle2 className="h-5 w-5" />
            إنهاء الاختبار
          </>
        ) : (
          <>
            التالي
            <ChevronLeft className="h-5 w-5" />
          </>
        )}
      </Button>

      {!selectedAnswer && (
        <p className="text-center text-sm text-gray-500 mt-3">
          يمكنك الضغط على "التالي" بدون اختيار إجابة
        </p>
      )}
    </div>
  );
}
