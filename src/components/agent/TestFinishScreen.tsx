import { CheckCircle, XCircle, MinusCircle, Trophy, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TestFinishScreenProps {
  score: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  noAnswerCount: number;
  onRetry: () => void;
  onGoHome: () => void;
}

export function TestFinishScreen({
  score,
  totalQuestions,
  correctCount,
  wrongCount,
  noAnswerCount,
  onRetry,
  onGoHome,
}: TestFinishScreenProps) {
  const percentage = Math.round((score / totalQuestions) * 100);
  
  const getGradeInfo = () => {
    if (percentage >= 90) return { label: "ممتاز! 🎉", color: "text-emerald-600", bg: "bg-emerald-100" };
    if (percentage >= 75) return { label: "جيد جداً 👏", color: "text-blue-600", bg: "bg-blue-100" };
    if (percentage >= 60) return { label: "جيد 👍", color: "text-amber-600", bg: "bg-amber-100" };
    if (percentage >= 50) return { label: "مقبول", color: "text-orange-600", bg: "bg-orange-100" };
    return { label: "يحتاج تحسين 💪", color: "text-red-600", bg: "bg-red-100" };
  };

  const gradeInfo = getGradeInfo();

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6" dir="rtl">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-3xl border-2 border-gray-200 p-8 shadow-xl text-center">
          {/* Trophy icon */}
          <div className="inline-flex p-5 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full shadow-lg shadow-amber-500/30 mb-6">
            <Trophy className="h-12 w-12 text-white" />
          </div>

          <h1 className="text-3xl font-bold text-gray-800 mb-2">تم الانتهاء! 🎊</h1>
          <p className="text-gray-500 mb-6">لقد أكملت الاختبار بنجاح</p>

          {/* Score circle */}
          <div className="relative w-40 h-40 mx-auto mb-6">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="#e5e7eb"
                strokeWidth="10"
              />
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke={percentage >= 60 ? "#10b981" : percentage >= 40 ? "#f59e0b" : "#ef4444"}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${percentage * 2.83} 283`}
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-bold text-gray-800">{percentage}%</span>
              <span className="text-sm text-gray-500">{score}/{totalQuestions}</span>
            </div>
          </div>

          {/* Grade label */}
          <div className={cn("inline-block px-4 py-2 rounded-full font-bold mb-6", gradeInfo.bg, gradeInfo.color)}>
            {gradeInfo.label}
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-200">
              <CheckCircle className="h-6 w-6 text-emerald-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-emerald-700">{correctCount}</p>
              <p className="text-xs text-emerald-600">صحيح</p>
            </div>
            <div className="bg-red-50 rounded-xl p-4 border border-red-200">
              <XCircle className="h-6 w-6 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-red-700">{wrongCount}</p>
              <p className="text-xs text-red-600">خطأ</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
              <MinusCircle className="h-6 w-6 text-gray-400 mx-auto mb-2" />
              <p className="text-2xl font-bold text-gray-700">{noAnswerCount}</p>
              <p className="text-xs text-gray-600">بدون إجابة</p>
            </div>
          </div>


          {/* Actions */}
          <div className="space-y-3">
            <Button
              onClick={onRetry}
              className="w-full h-12 gap-2 bg-gradient-to-l from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700"
            >
              <RotateCcw className="h-5 w-5" />
              إعادة الاختبار
            </Button>
            <Button
              onClick={onGoHome}
              variant="outline"
              className="w-full h-12 gap-2"
            >
              <Home className="h-5 w-5" />
              الصفحة الرئيسية
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
