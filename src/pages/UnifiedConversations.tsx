import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Loader2, MessageCircle, ChevronDown, ChevronUp, Search, Download, AlertTriangle,
  ListChecks, Trash2, Reply, Send, BookOpen, MapPin, Bot, PieChart
} from "lucide-react";
import { FAQAnalysisPanel } from "@/components/admin/FAQAnalysisPanel";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { QualityLayout } from "@/components/layout/QualityLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";
import { formatMessage } from "@/lib/formatMessage";
import { exportToExcel } from "@/lib/excelExport";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type ChatModule = "chatbot" | "magazine" | "zone";
type SubView = "qalog" | "feedback";

interface QAItem {
  id: string;
  question: string;
  answer: string;
  created_at: string;
  employee_name: string | null;
  employee_code: string | null;
  lob: string | null;
  magazine_id?: string | null;
  feedback: string | null;
  has_feedback: boolean;
}

interface FeedbackItem {
  id: string;
  question: string;
  answer: string;
  user_note: string | null;
  employee_name: string | null;
  employee_code: string | null;
  lob: string | null;
  session_id: string | null;
  created_at: string;
  admin_reply: string | null;
  admin_reply_at: string | null;
}

const MODULE_CONFIG = {
  chatbot: {
    label: "Chatbot",
    icon: Bot,
    color: "bg-primary/10 text-primary border-primary/30",
    activeColor: "bg-primary text-primary-foreground",
    qaAction: "getQALog",
    feedbackAction: "getFeedback",
    deleteFeedbackAction: "deleteFeedback",
    deleteAllFeedbackAction: "deleteAllFeedback",
    deleteAllQAAction: "deleteAllConversations",
    replyAction: "replyToFeedback",
    exportPrefix: "Chatbot",
  },
  magazine: {
    label: "Magazine",
    icon: BookOpen,
    color: "bg-rose-500/10 text-rose-500 border-rose-500/30",
    activeColor: "bg-rose-500 text-white",
    qaAction: "getMagazineQALog",
    feedbackAction: "getMagazineFeedback",
    deleteFeedbackAction: "deleteMagazineFeedback",
    deleteAllFeedbackAction: "deleteAllMagazineFeedback",
    deleteAllQAAction: "deleteAllMagazineConversations",
    replyAction: null,
    exportPrefix: "Magazine",
  },
  zone: {
    label: "Zone Chat",
    icon: MapPin,
    color: "bg-blue-500/10 text-blue-500 border-blue-500/30",
    activeColor: "bg-blue-500 text-white",
    qaAction: "getBranchQALog",
    feedbackAction: "getBranchFeedback",
    deleteFeedbackAction: "deleteBranchFeedback",
    deleteAllFeedbackAction: "deleteAllBranchFeedback",
    deleteAllQAAction: "deleteAllBranchConversations",
    replyAction: "replyToBranchFeedback",
    exportPrefix: "Branch",
  },
};

export default function UnifiedConversations() {
  const navigate = useNavigate();
  const { isAdmin, isQuality, isLoading: authLoading } = useAuth();
  const hasAccess = isAdmin || isQuality;

  const [activeModule, setActiveModule] = useState<ChatModule | null>(null);
  const [subView, setSubView] = useState<SubView | null>(null);
  const [showFAQAnalysis, setShowFAQAnalysis] = useState(false);

  const [qaLog, setQaLog] = useState<QAItem[]>([]);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaSearch, setQaSearch] = useState("");
  const [expandedQA, setExpandedQA] = useState<string | null>(null);

  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  useEffect(() => {
    if (!authLoading && !hasAccess) navigate("/");
  }, [authLoading, hasAccess, navigate]);

  const config = activeModule ? MODULE_CONFIG[activeModule] : null;

  const fetchQALog = async (mod: ChatModule) => {
    const cfg = MODULE_CONFIG[mod];
    setQaLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", { body: { action: cfg.qaAction } });
      if (error) throw error;
      setQaLog(data?.qaLog || []);
    } catch (e) {
      console.error("Error fetching Q&A log:", e);
      toast.error("Failed to load Q&A log");
    } finally {
      setQaLoading(false);
    }
  };

  const fetchFeedback = async (mod: ChatModule) => {
    const cfg = MODULE_CONFIG[mod];
    setFeedbackLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", { body: { action: cfg.feedbackAction } });
      if (error) throw error;
      setFeedbackList(data?.feedback || []);
    } catch (e) {
      console.error("Error fetching feedback:", e);
      toast.error("Failed to load feedback");
    } finally {
      setFeedbackLoading(false);
    }
  };

  const handleModuleSelect = (mod: ChatModule) => {
    setActiveModule(mod);
    setSubView(null);
    setQaLog([]);
    setFeedbackList([]);
    setQaSearch("");
    setExpandedQA(null);
    setReplyingTo(null);
    setReplyText("");
  };

  const handleSubViewSelect = (sv: SubView) => {
    setSubView(sv);
    setQaSearch("");
    setExpandedQA(null);
    setReplyingTo(null);
    setReplyText("");
    if (activeModule) {
      if (sv === "qalog") fetchQALog(activeModule);
      else fetchFeedback(activeModule);
    }
  };

  const handleRefresh = () => {
    if (activeModule && subView) {
      if (subView === "qalog") fetchQALog(activeModule);
      else fetchFeedback(activeModule);
    }
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  const filteredQA = qaLog.filter(
    (item) =>
      !qaSearch ||
      item.question.toLowerCase().includes(qaSearch.toLowerCase()) ||
      (item.employee_name || "").toLowerCase().includes(qaSearch.toLowerCase()) ||
      (item.employee_code || "").toLowerCase().includes(qaSearch.toLowerCase())
  );

  // Delete actions
  const deleteAllQA = async () => {
    if (!config || !activeModule) return;
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: config.deleteAllQAAction } });
      if (error) throw error;
      setQaLog([]);
      toast.success("تم حذف جميع الأسئلة");
    } catch { toast.error("فشل حذف الأسئلة"); }
  };

  const deleteSingleFeedback = async (id: string) => {
    if (!config) return;
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: config.deleteFeedbackAction, feedbackId: id } });
      if (error) throw error;
      setFeedbackList(prev => prev.filter(f => f.id !== id));
      toast.success("تم حذف الملاحظة");
    } catch { toast.error("فشل حذف الملاحظة"); }
  };

  const deleteAllFeedback = async () => {
    if (!config) return;
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: config.deleteAllFeedbackAction } });
      if (error) throw error;
      setFeedbackList([]);
      toast.success("تم حذف جميع الملاحظات");
    } catch { toast.error("فشل حذف الملاحظات"); }
  };

  const submitReply = async (id: string) => {
    if (!config?.replyAction) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: config.replyAction, feedbackId: id, replyText: trimmed },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const replyAt = data?.feedback?.admin_reply_at || new Date().toISOString();
      setFeedbackList(prev => prev.map(f => f.id === id ? { ...f, admin_reply: trimmed, admin_reply_at: replyAt } : f));
      setReplyingTo(null);
      setReplyText("");
      toast.success("تم إرسال الرد بنجاح");
    } catch {
      toast.error("فشل إرسال الرد");
    }
  };

  const handleExportQA = async () => {
    if (filteredQA.length === 0) { toast.error("لا يوجد بيانات للتصدير"); return; }
    const headers = ["الاسم", "الكود", "LOB", "التاريخ", "السؤال", "الإجابة", "ملاحظة"];
    const rows = filteredQA.map(item => [
      item.employee_name || "", item.employee_code || "", item.lob || "",
      formatDate(item.created_at), item.question, item.answer, item.feedback || "",
    ]);
    await exportToExcel([headers, ...rows], `${config?.exportPrefix} Q&A Log`,
      `${config?.exportPrefix?.toLowerCase()}_qa_log_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("تم تصدير البيانات بنجاح");
  };

  const handleExportFeedback = async () => {
    if (feedbackList.length === 0) { toast.error("لا يوجد بيانات للتصدير"); return; }
    const headers = ["الاسم", "الكود", "LOB", "التاريخ", "السؤال", "الإجابة", "ملاحظة المستخدم"];
    const rows = feedbackList.map(item => [
      item.employee_name || "", item.employee_code || "", item.lob || "",
      formatDate(item.created_at), item.question, item.answer, item.user_note || "",
    ]);
    await exportToExcel([headers, ...rows], `${config?.exportPrefix} Feedback`,
      `${config?.exportPrefix?.toLowerCase()}_feedback_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("تم تصدير الملاحظات بنجاح");
  };

  const Layout = isQuality ? QualityLayout : AdminLayout;

  if (authLoading) {
    return <Layout><div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div></Layout>;
  }

  const lobBadge = (lob: string | null) => {
    if (!lob) return null;
    const cls = lob === 'Whatsapp' ? 'bg-green-100 text-green-700' :
      lob === 'Voice' ? 'bg-blue-100 text-blue-700' :
      lob === 'VIP' ? 'bg-purple-100 text-purple-700' :
      lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700';
    return <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${cls}`}>{lob}</span>;
  };

  return (
    <Layout onRefresh={handleRefresh}>
      <div className="max-w-5xl mx-auto">
        <h1 className="text-xl font-bold flex items-center gap-2 mb-6">
          <MessagesSquareIcon className="h-5 w-5 text-primary" />
          Conversations & Feedback
        </h1>

        {/* Level 1: Module Selection */}
        {!activeModule && !showFAQAnalysis && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(Object.entries(MODULE_CONFIG) as [ChatModule, typeof MODULE_CONFIG.chatbot][]).map(([key, cfg]) => {
              const Icon = cfg.icon;
              return (
                <button
                  key={key}
                  onClick={() => handleModuleSelect(key)}
                  className={cn(
                    "flex flex-col items-center gap-3 p-8 rounded-2xl border-2 transition-all duration-200 hover:scale-[1.02] hover:shadow-lg",
                    cfg.color
                  )}
                >
                  <div className={cn("w-14 h-14 rounded-xl flex items-center justify-center", cfg.activeColor)}>
                    <Icon className="h-7 w-7" />
                  </div>
                  <span className="text-lg font-semibold">{cfg.label}</span>
                </button>
              );
            })}
            {/* FAQ Analysis Button */}
            <button
              onClick={() => setShowFAQAnalysis(true)}
              className="flex flex-col items-center gap-3 p-8 rounded-2xl border-2 transition-all duration-200 hover:scale-[1.02] hover:shadow-lg bg-purple-500/10 text-purple-600 border-purple-500/30"
            >
              <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-purple-500 text-white">
                <PieChart className="h-7 w-7" />
              </div>
              <span className="text-lg font-semibold">Repeated Questions</span>
            </button>
          </div>
        )}

        {/* FAQ Analysis View */}
        {showFAQAnalysis && !activeModule && (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setShowFAQAnalysis(false)} className="mb-4 gap-2 text-muted-foreground">
              ← Back
            </Button>
            <FAQAnalysisPanel />
          </div>
        )}

        {/* Level 2: Sub View Selection */}
        {activeModule && !subView && (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setActiveModule(null)} className="mb-4 gap-2 text-muted-foreground">
              ← Back
            </Button>
            <div className="flex items-center gap-3 mb-6">
              {config && (() => { const Icon = config.icon; return <Icon className="h-6 w-6" />; })()}
              <h2 className="text-lg font-bold">{config?.label}</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => handleSubViewSelect("qalog")}
                className="flex flex-col items-center gap-3 p-8 rounded-2xl border-2 border-border bg-card transition-all duration-200 hover:scale-[1.02] hover:shadow-lg hover:border-primary/30"
              >
                <div className="w-14 h-14 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                  <ListChecks className="h-7 w-7 text-emerald-500" />
                </div>
                <span className="text-lg font-semibold">Q&A Log</span>
                <span className="text-sm text-muted-foreground">الأسئلة والإجابات</span>
              </button>
              <button
                onClick={() => handleSubViewSelect("feedback")}
                className="flex flex-col items-center gap-3 p-8 rounded-2xl border-2 border-border bg-card transition-all duration-200 hover:scale-[1.02] hover:shadow-lg hover:border-primary/30"
              >
                <div className="w-14 h-14 rounded-xl bg-amber-500/10 flex items-center justify-center">
                  <AlertTriangle className="h-7 w-7 text-amber-500" />
                </div>
                <span className="text-lg font-semibold">Feedback</span>
                <span className="text-sm text-muted-foreground">الملاحظات والتقييمات</span>
              </button>
            </div>
          </div>
        )}

        {/* Level 3: Content */}
        {activeModule && subView && (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setSubView(null)} className="mb-4 gap-2 text-muted-foreground">
              ← Back to {config?.label}
            </Button>

            {/* Q&A Log View */}
            {subView === "qalog" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg font-bold flex items-center gap-2">
                      <ListChecks className="h-5 w-5 text-emerald-500" />
                      Q&A Log - {config?.label}
                    </h2>
                    <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-1 rounded-full">
                      {filteredQA.length} questions
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {isAdmin && qaLog.length > 0 && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="destructive" size="sm" className="gap-2"><Trash2 className="h-4 w-4" /> Delete All</Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader><AlertDialogTitle>حذف جميع الأسئلة؟</AlertDialogTitle></AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                            <AlertDialogAction onClick={deleteAllQA} className="bg-destructive text-destructive-foreground">حذف الكل</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                    {filteredQA.length > 0 && (
                      <Button variant="outline" size="sm" onClick={handleExportQA} className="gap-2">
                        <Download className="h-4 w-4" /> Export
                      </Button>
                    )}
                  </div>
                </div>

                <div className="max-w-md">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={qaSearch} onChange={(e) => setQaSearch(e.target.value)}
                      placeholder="Search by question or agent name..." className="pl-10" />
                  </div>
                </div>

                {qaLoading ? (
                  <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
                ) : filteredQA.length === 0 ? (
                  <div className="bg-card rounded-2xl border border-border p-12 text-center">
                    <ListChecks className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                    <p className="text-muted-foreground">No questions found</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredQA.map((item) => (
                      <div key={item.id} className="bg-card rounded-xl border border-border overflow-hidden">
                        <button
                          onClick={() => setExpandedQA(expandedQA === item.id ? null : item.id)}
                          className="w-full p-4 flex items-start justify-between hover:bg-muted/50 transition-colors text-left"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="text-xs font-medium text-muted-foreground">
                                {item.employee_name || "Unknown"}
                                {item.employee_code && <span className="text-muted-foreground/60 ml-1">({item.employee_code})</span>}
                              </span>
                              {lobBadge(item.lob)}
                              <span className="text-[10px] text-muted-foreground/50">{formatDate(item.created_at)}</span>
                              {item.has_feedback && (
                                <span className="inline-flex items-center gap-1 bg-destructive/10 text-destructive text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                                  <AlertTriangle className="h-2.5 w-2.5" /> ملاحظة
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-medium text-foreground truncate">{item.question}</p>
                          </div>
                          {expandedQA === item.id ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0 mt-1" /> : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />}
                        </button>
                        {expandedQA === item.id && (
                          <div className="border-t border-border p-4 bg-muted/30 space-y-3">
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground mb-1.5">🧑 السؤال:</p>
                              <p className="text-sm bg-primary/5 p-3 rounded-lg border border-primary/10 text-foreground">{item.question}</p>
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground mb-1.5">🤖 الإجابة:</p>
                              <div className="text-sm bg-card p-3 rounded-lg border border-border whitespace-pre-wrap leading-relaxed overflow-x-auto"
                                dangerouslySetInnerHTML={{ __html: formatMessage(item.answer) }} />
                            </div>
                            {item.has_feedback && item.feedback && (
                              <div>
                                <p className="text-xs font-semibold text-destructive mb-1.5">⚠️ ملاحظة المستخدم:</p>
                                <p className="text-sm bg-destructive/5 p-3 rounded-lg border border-destructive/20 text-destructive">{item.feedback}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Feedback View */}
            {subView === "feedback" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                    Feedback - {config?.label}
                    <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-1 rounded-full">
                      {feedbackList.length}
                    </span>
                  </h2>
                  <div className="flex gap-2">
                    {isAdmin && feedbackList.length > 0 && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="destructive" size="sm" className="gap-2"><Trash2 className="h-4 w-4" /> Delete All</Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader><AlertDialogTitle>حذف جميع الملاحظات؟</AlertDialogTitle></AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                            <AlertDialogAction onClick={deleteAllFeedback} className="bg-destructive text-destructive-foreground">حذف الكل</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                    {feedbackList.length > 0 && (
                      <Button variant="outline" size="sm" onClick={handleExportFeedback} className="gap-2">
                        <Download className="h-4 w-4" /> Export
                      </Button>
                    )}
                  </div>
                </div>

                {feedbackLoading ? (
                  <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
                ) : feedbackList.length === 0 ? (
                  <div className="bg-card rounded-2xl border border-border p-12 text-center">
                    <MessageCircle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                    <p className="text-muted-foreground">No feedback reports yet</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {feedbackList.map((item) => (
                      <Card key={item.id} className="overflow-hidden border-border/50 bg-card/60 backdrop-blur-sm hover:shadow-lg transition-all">
                        <CardHeader className="pb-2 bg-primary/5 border-b border-primary/10">
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <CardTitle className="text-sm font-medium">
                                {item.employee_name || item.employee_code || "Unknown User"}
                                {item.employee_code && <span className="text-muted-foreground/60 ml-1 font-normal">({item.employee_code})</span>}
                                {lobBadge(item.lob)}
                              </CardTitle>
                              <p className="text-xs text-muted-foreground">{formatDate(item.created_at)}</p>
                            </div>
                            {isAdmin && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader><AlertDialogTitle>Delete Feedback?</AlertDialogTitle></AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => deleteSingleFeedback(item.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-3">
                          <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1">Question:</p>
                            <p className="text-sm bg-muted/50 p-2 rounded">{item.question || "(No question)"}</p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1">Answer:</p>
                            <p className="text-sm bg-muted/50 p-2 rounded whitespace-pre-wrap">{item.answer}</p>
                          </div>
                          {item.user_note && (
                            <div>
                              <p className="text-xs font-medium text-muted-foreground mb-1">User Note:</p>
                              <p className="text-sm bg-primary/10 p-2 rounded border border-primary/20">{item.user_note}</p>
                            </div>
                          )}
                          {/* Admin Reply */}
                          {item.admin_reply ? (
                            <div>
                              <p className="text-xs font-medium text-green-600 mb-1">↩ Admin Reply:</p>
                              <p className="text-sm bg-green-50 dark:bg-green-900/20 p-2 rounded border border-green-200 dark:border-green-800">{item.admin_reply}</p>
                              {item.admin_reply_at && <p className="text-xs text-muted-foreground mt-1">{formatDate(item.admin_reply_at)}</p>}
                            </div>
                          ) : config?.replyAction && isAdmin && replyingTo === item.id ? (
                            <div className="space-y-2">
                              <Textarea value={replyText} onChange={(e) => setReplyText(e.target.value)}
                                placeholder="اكتب ردك هنا..." className="text-sm min-h-[60px] resize-none" dir="rtl" />
                              <div className="flex gap-2">
                                <Button size="sm" onClick={() => submitReply(item.id)} disabled={!replyText.trim()} className="gap-1">
                                  <Send className="h-3 w-3" /> إرسال
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => { setReplyingTo(null); setReplyText(""); }}>إلغاء</Button>
                              </div>
                            </div>
                          ) : config?.replyAction && isAdmin ? (
                            <Button size="sm" variant="outline" onClick={() => { setReplyingTo(item.id); setReplyText(""); }} className="gap-1 text-xs">
                              <Reply className="h-3 w-3" /> Reply
                            </Button>
                          ) : null}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}

function MessagesSquareIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4c0-1.1.9-2 2-2h8a2 2 0 0 1 2 2z" />
      <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" />
    </svg>
  );
}
