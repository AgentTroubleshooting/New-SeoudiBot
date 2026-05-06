import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Loader2, MessageCircle, ChevronDown, ChevronUp, Search, Download, AlertTriangle, ListChecks
} from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { QualityLayout } from "@/components/layout/QualityLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";
import { formatMessage } from "@/lib/formatMessage";
import { exportToExcel } from "@/lib/excelExport";
import { toast } from "sonner";

interface QAItem {
  id: string;
  question: string;
  answer: string;
  created_at: string;
  employee_name: string | null;
  employee_code: string | null;
  lob: string | null;
  feedback: string | null;
  has_feedback: boolean;
}

export default function ConversationViewer() {
  const navigate = useNavigate();
  const { isAdmin, isQuality, isLoading: authLoading } = useAuth();
  const hasAccess = isAdmin || isQuality;
  const [qaLog, setQaLog] = useState<QAItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedQA, setExpandedQA] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!authLoading && !hasAccess) navigate("/");
  }, [authLoading, hasAccess, navigate]);

  useEffect(() => {
    if (hasAccess) fetchQALog();
  }, [hasAccess]);

  const fetchQALog = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getQALog" },
      });
      if (error) throw error;
      setQaLog(data?.qaLog || []);
    } catch (error) {
      console.error("Error fetching Q&A log:", error);
      toast.error("Failed to load Q&A log");
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const filteredQA = qaLog.filter(
    (item) =>
      !searchTerm ||
      item.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.employee_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.employee_code || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExport = async () => {
    if (filteredQA.length === 0) {
      toast.error("لا يوجد بيانات للتصدير");
      return;
    }
    const headers = ["الاسم", "الكود", "LOB", "التاريخ", "السؤال", "الإجابة", "ملاحظة"];
    const rows = filteredQA.map((item) => [
      item.employee_name || "",
      item.employee_code || "",
      item.lob || "",
      formatDate(item.created_at),
      item.question,
      item.answer,
      item.feedback || "",
    ]);
    await exportToExcel(
      [headers, ...rows],
      "QA_Log",
      `qa_log_${new Date().toISOString().split("T")[0]}.xlsx`
    );
    toast.success("تم تصدير البيانات بنجاح");
  };

  const Layout = isQuality ? QualityLayout : AdminLayout;

  if (authLoading || loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout onRefresh={fetchQALog}>
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-semibold flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-primary" />
              Questions & Answers Log
            </h1>
            <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-1 rounded-full">
              {filteredQA.length} questions
            </span>
          </div>
          {filteredQA.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleExport} className="gap-2">
              <Download className="h-4 w-4" />
              Export
            </Button>
          )}
        </div>

        {/* Search */}
        <div className="mb-6 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by question or agent name..."
              className="pl-10"
            />
          </div>
        </div>

        {filteredQA.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-12 text-center">
            <MessageCircle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">No questions found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredQA.map((item) => (
              <div
                key={item.id}
                className="bg-card rounded-xl border border-border overflow-hidden"
              >
                <button
                  onClick={() => setExpandedQA(expandedQA === item.id ? null : item.id)}
                  className="w-full p-4 flex items-start justify-between hover:bg-muted/50 transition-colors text-left"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                       <span className="text-xs font-medium text-muted-foreground">
                         {item.employee_name || "Unknown"}
                         {item.employee_code && (
                           <span className="text-muted-foreground/60 ml-1">({item.employee_code})</span>
                         )}
                       </span>
                       {item.lob && (
                         <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                           item.lob === 'Whatsapp' ? 'bg-green-100 text-green-700' :
                           item.lob === 'Voice' ? 'bg-blue-100 text-blue-700' :
                           item.lob === 'VIP' ? 'bg-purple-100 text-purple-700' :
                           item.lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' :
                           'bg-gray-100 text-gray-700'
                         }`}>
                           {item.lob}
                         </span>
                       )}
                      <span className="text-[10px] text-muted-foreground/50">
                        {formatDate(item.created_at)}
                      </span>
                      {item.has_feedback && (
                        <span className="inline-flex items-center gap-1 bg-destructive/10 text-destructive text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                          <AlertTriangle className="h-2.5 w-2.5" /> ملاحظة
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">
                      {item.question}
                    </p>
                  </div>
                  {expandedQA === item.id ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                  )}
                </button>

                {expandedQA === item.id && (
                  <div className="border-t border-border p-4 bg-muted/30 space-y-3">
                    {/* Question */}
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center gap-1">
                        <span className="text-base">🧑</span> السؤال:
                      </p>
                      <p className="text-sm bg-primary/5 p-3 rounded-lg border border-primary/10 text-foreground">
                        {item.question}
                      </p>
                    </div>

                    {/* Answer */}
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center gap-1">
                        <span className="text-base">🤖</span> الإجابة:
                      </p>
                      <div
                        className="text-sm bg-card p-3 rounded-lg border border-border whitespace-pre-wrap leading-relaxed overflow-x-auto"
                        dangerouslySetInnerHTML={{ __html: formatMessage(item.answer) }}
                      />
                    </div>

                    {/* Feedback */}
                    {item.has_feedback && item.feedback && (
                      <div>
                        <p className="text-xs font-semibold text-destructive mb-1.5 flex items-center gap-1">
                          <span className="text-base">⚠️</span> ملاحظة المستخدم:
                        </p>
                        <p className="text-sm bg-destructive/5 p-3 rounded-lg border border-destructive/20 text-destructive">
                          {item.feedback}
                        </p>
                      </div>
                    )}
                    {item.has_feedback && !item.feedback && (
                      <p className="text-xs text-destructive/60 italic">
                        ⚠️ المستخدم أبلغ أن الإجابة غير واضحة (بدون تفاصيل)
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
