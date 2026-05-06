import { useState, useEffect } from "react";
import { Loader2, PieChart } from "lucide-react";
import { secureInvoke } from "@/lib/secureInvoke";

interface QuestionAnalysis {
  question: string;
  count: number;
  variations: string[];
}

export function FAQAnalysisPanel() {
  const [questionAnalysis, setQuestionAnalysis] = useState<QuestionAnalysis[]>([]);
  const [totalQuestionsCount, setTotalQuestionsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchQuestionAnalysis();
  }, []);

  const fetchQuestionAnalysis = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "analyzeQuestions" },
      });
      if (error) throw error;
      if (data?.analysis) {
        setQuestionAnalysis(data.analysis);
        setTotalQuestionsCount(data.totalQuestions || 0);
      }
    } catch (error) {
      console.error("Error fetching question analysis:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="h-5 w-5 text-purple-500" />
        <h2 className="font-semibold text-foreground">Most Repeated Questions</h2>
        {totalQuestionsCount > 0 && (
          <span className="text-xs text-purple-600 bg-purple-500/10 px-2 py-0.5 rounded-full">
            {totalQuestionsCount} questions
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : questionAnalysis.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          لا توجد بيانات كافية للتحليل
        </div>
      ) : (
        <div className="space-y-3 max-h-[600px] overflow-y-auto">
          {questionAnalysis.map((item, index) => (
            <div
              key={index}
              className="bg-card rounded-xl border border-border p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg font-bold text-purple-600">#{index + 1}</span>
                    <span className="bg-purple-500/10 text-purple-600 text-xs font-medium px-2 py-1 rounded-full">
                      {item.count} مرة
                    </span>
                  </div>
                  <p className="text-foreground font-medium">{item.question}</p>
                  {item.variations.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-border">
                      <p className="text-xs text-muted-foreground mb-1">صيغ أخرى للسؤال:</p>
                      <ul className="text-xs text-muted-foreground space-y-1">
                        {item.variations.map((v, i) => (
                          <li key={i} className="bg-muted rounded px-2 py-1">• {v}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                <div className="w-16 h-16 bg-purple-500/10 rounded-xl flex items-center justify-center">
                  <span className="text-2xl font-bold text-purple-600">{item.count}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
