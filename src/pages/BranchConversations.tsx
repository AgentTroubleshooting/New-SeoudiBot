import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, MessageCircle, ChevronDown, ChevronUp, Search, MapPin, Trash2, Download, AlertTriangle, ListChecks, Reply, Send } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { QualityLayout } from "@/components/layout/QualityLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";
import { formatMessage } from "@/lib/formatMessage";
import { toast } from "sonner";
import { exportToExcel } from "@/lib/excelExport";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface Session { id: string; employee_name: string | null; employee_code: string | null; lob: string | null; started_at: string; total_messages: number; }
interface Msg { id: string; role: string; content: string; created_at: string; }
interface Feedback { id: string; question: string; answer: string; user_note: string | null; employee_name: string | null; employee_code: string | null; lob: string | null; session_id: string | null; created_at: string; admin_reply: string | null; admin_reply_at: string | null; }
interface QAItem { id: string; question: string; answer: string; created_at: string; employee_name: string | null; employee_code: string | null; lob: string | null; feedback: string | null; has_feedback: boolean; }

export default function BranchConversations() {
  const navigate = useNavigate();
  const { isAdmin, isQuality, isLoading: authLoading } = useAuth();
  const hasAccess = isAdmin || isQuality;

  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [sessionMessages, setSessionMessages] = useState<Record<string, Msg[]>>({});
  const [loadingMessages, setLoadingMessages] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [feedbackList, setFeedbackList] = useState<Feedback[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const [qaLog, setQaLog] = useState<QAItem[]>([]);
  const [qaLoading, setQaLoading] = useState(true);
  const [qaSearch, setQaSearch] = useState("");
  const [expandedQA, setExpandedQA] = useState<string | null>(null);

  useEffect(() => { if (!authLoading && !hasAccess) navigate("/"); }, [authLoading, hasAccess, navigate]);

  useEffect(() => {
    if (hasAccess) { fetchSessions(); fetchFeedback(); fetchQALog(); }
  }, [hasAccess]);

  const fetchSessions = async () => {
    setSessionsLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", { body: { action: "getBranchSessions" } });
      if (error) throw error;
      setSessions(data?.sessions || []);
    } catch { } finally { setSessionsLoading(false); }
  };

  const fetchFeedback = async () => {
    setFeedbackLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", { body: { action: "getBranchFeedback" } });
      if (error) throw error;
      setFeedbackList(data?.feedback || []);
    } catch { } finally { setFeedbackLoading(false); }
  };

  const fetchQALog = async () => {
    setQaLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", { body: { action: "getBranchQALog" } });
      if (error) throw error;
      setQaLog(data?.qaLog || []);
    } catch { } finally { setQaLoading(false); }
  };

  const fetchMessages = async (sessionId: string) => {
    if (sessionMessages[sessionId]) {
      setExpandedSession(expandedSession === sessionId ? null : sessionId);
      return;
    }
    setLoadingMessages(sessionId);
    setExpandedSession(sessionId);
    try {
      const { data, error } = await secureInvoke("admin-stats", { body: { action: "getBranchSessionMessages", sessionId } });
      if (error) throw error;
      setSessionMessages(prev => ({ ...prev, [sessionId]: data?.messages || [] }));
    } catch { } finally { setLoadingMessages(null); }
  };

  const deleteFeedback = async (id: string) => {
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: "deleteBranchFeedback", feedbackId: id } });
      if (error) throw error;
      setFeedbackList(prev => prev.filter(f => f.id !== id));
      toast.success("تم حذف الملاحظة");
    } catch { toast.error("فشل حذف الملاحظة"); }
  };

  const deleteAllConversations = async () => {
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: "deleteAllBranchConversations" } });
      if (error) throw error;
      setSessions([]); setSessionMessages({}); setExpandedSession(null);
      toast.success("تم حذف جميع المحادثات");
    } catch { toast.error("فشل حذف المحادثات"); }
  };

  const deleteAllFeedback = async () => {
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: "deleteAllBranchFeedback" } });
      if (error) throw error;
      setFeedbackList([]);
      toast.success("تم حذف جميع الملاحظات");
    } catch { toast.error("فشل حذف الملاحظات"); }
  };

  const deleteAllQALog = async () => {
    try {
      const { error } = await secureInvoke("admin-stats", { body: { action: "deleteAllBranchConversations" } });
      if (error) throw error;
      setQaLog([]); setSessions([]); setSessionMessages({});
      toast.success("تم حذف جميع الأسئلة والمحادثات");
    } catch { toast.error("فشل حذف الأسئلة"); }
  };

  const submitBranchReply = async (id: string) => {
    const trimmed = replyText.trim();
    if (!trimmed) return;
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "replyToBranchFeedback", feedbackId: id, replyText: trimmed },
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

  const handleExportFeedback = async () => {
    if (feedbackList.length === 0) { toast.error("لا يوجد بيانات للتصدير"); return; }
    const headers = ["الاسم", "الكود", "LOB", "التاريخ", "السؤال", "الإجابة", "ملاحظة المستخدم"];
    const rows = feedbackList.map(item => [item.employee_name || "", item.employee_code || "", item.lob || "", formatDate(item.created_at), item.question, item.answer, item.user_note || ""]);
    await exportToExcel([headers, ...rows], "Branch Feedback", `branch_feedback_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("تم تصدير الملاحظات");
  };

  const handleExportQALog = async () => {
    if (qaLog.length === 0) { toast.error("لا يوجد بيانات للتصدير"); return; }
    const headers = ["الاسم", "الكود", "LOB", "التاريخ", "السؤال", "الإجابة", "ملاحظة"];
    const rows = qaLog.map(item => [item.employee_name || "", item.employee_code || "", item.lob || "", formatDate(item.created_at), item.question, item.answer, item.feedback || ""]);
    await exportToExcel([headers, ...rows], "Branch Q&A Log", `branch_qa_log_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("تم تصدير سجل الأسئلة");
  };

  const formatDate = (d: string) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  const filteredSessions = sessions.filter(s => !searchTerm || (s.employee_name || "").toLowerCase().includes(searchTerm.toLowerCase()) || (s.employee_code || "").toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredQA = qaLog.filter(item => !qaSearch || item.question.toLowerCase().includes(qaSearch.toLowerCase()) || (item.employee_name || "").toLowerCase().includes(qaSearch.toLowerCase()));

  const handleRefresh = () => { fetchSessions(); fetchFeedback(); fetchQALog(); };

  const Layout = isQuality ? QualityLayout : AdminLayout;

  if (authLoading) return <Layout><div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div></Layout>;

  return (
    <Layout onRefresh={handleRefresh}>
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold flex items-center gap-2 mb-6">
          <MapPin className="h-6 w-6 text-blue-500" />
          Branch Chat & Feedback
        </h1>

        <Tabs defaultValue="qalog" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3 max-w-lg">
            <TabsTrigger value="qalog" className="gap-1.5"><ListChecks className="h-4 w-4" />سجل الأسئلة ({qaLog.length})</TabsTrigger>
            <TabsTrigger value="conversations" className="gap-1.5"><MessageCircle className="h-4 w-4" />المحادثات ({sessions.length})</TabsTrigger>
            <TabsTrigger value="feedback" className="gap-1.5"><AlertTriangle className="h-4 w-4" />الملاحظات ({feedbackList.length})</TabsTrigger>
          </TabsList>

          {/* Q&A Log Tab */}
          <TabsContent value="qalog" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={qaSearch} onChange={(e) => setQaSearch(e.target.value)} placeholder="ابحث بالسؤال أو اسم الموظف..." className="pl-10" />
              </div>
              {qaLog.length > 0 && (
                <div className="flex gap-2">
                  {isAdmin && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button variant="destructive" size="sm" className="gap-2"><Trash2 className="h-4 w-4" /> Delete All</Button></AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader><AlertDialogTitle>حذف جميع الأسئلة؟</AlertDialogTitle><AlertDialogDescription>هل أنت متأكد من حذف جميع {qaLog.length} سؤال؟</AlertDialogDescription></AlertDialogHeader>
                        <AlertDialogFooter><AlertDialogCancel>إلغاء</AlertDialogCancel><AlertDialogAction onClick={deleteAllQALog} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">حذف الكل</AlertDialogAction></AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  <Button variant="outline" size="sm" onClick={handleExportQALog} className="gap-2"><Download className="h-4 w-4" /> Export</Button>
                </div>
              )}
            </div>
            {qaLoading ? (
              <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
            ) : filteredQA.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center"><ListChecks className="h-12 w-12 text-gray-300 mx-auto mb-4" /><p className="text-gray-500">لا توجد أسئلة بعد</p></div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">إجمالي: {filteredQA.length} سؤال</p>
                {filteredQA.map((item) => (
                  <div key={item.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <button onClick={() => setExpandedQA(expandedQA === item.id ? null : item.id)} className="w-full p-4 flex items-start justify-between hover:bg-gray-50 transition-colors text-right">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium text-gray-500">{item.employee_name || "مجهول"}{item.employee_code && <span className="text-gray-400 mr-1">({item.employee_code})</span>}</span>
                          {item.lob && <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${item.lob === 'Whatsapp' ? 'bg-green-100 text-green-700' : item.lob === 'Voice' ? 'bg-blue-100 text-blue-700' : item.lob === 'VIP' ? 'bg-purple-100 text-purple-700' : item.lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700'}`}>{item.lob}</span>}
                          <span className="text-[10px] text-gray-400">{formatDate(item.created_at)}</span>
                          {item.has_feedback && <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-600 text-[10px] font-medium px-1.5 py-0.5 rounded-full"><AlertTriangle className="h-2.5 w-2.5" /> ملاحظة</span>}
                        </div>
                        <p className="text-sm font-medium text-gray-800 truncate">{item.question}</p>
                      </div>
                      {expandedQA === item.id ? <ChevronUp className="h-4 w-4 text-gray-400 shrink-0 mt-1" /> : <ChevronDown className="h-4 w-4 text-gray-400 shrink-0 mt-1" />}
                    </button>
                    {expandedQA === item.id && (
                      <div className="border-t border-gray-100 p-4 bg-gray-50 space-y-3">
                        <div><p className="text-xs font-semibold text-gray-500 mb-1.5">💬 السؤال:</p><p className="text-sm bg-blue-50 p-3 rounded-lg border border-blue-100 text-gray-800">{item.question}</p></div>
                        <div><p className="text-xs font-semibold text-gray-500 mb-1.5">🤖 الإجابة:</p><div className="text-sm bg-white p-3 rounded-lg border border-gray-200 whitespace-pre-wrap leading-relaxed overflow-x-auto" dangerouslySetInnerHTML={{ __html: formatMessage(item.answer) }} /></div>
                        {item.has_feedback && item.feedback && <div><p className="text-xs font-semibold text-rose-500 mb-1.5">⚠️ ملاحظة المستخدم:</p><p className="text-sm bg-rose-50 p-3 rounded-lg border border-rose-200 text-rose-700">{item.feedback}</p></div>}
                        {item.has_feedback && !item.feedback && <p className="text-xs text-rose-400 italic">⚠️ المستخدم أبلغ أن الإجابة غير واضحة (بدون تفاصيل)</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Conversations Tab */}
          <TabsContent value="conversations" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search by agent name or code..." className="pl-10" />
              </div>
              {sessions.length > 0 && isAdmin && (
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="destructive" size="sm" className="gap-2"><Trash2 className="h-4 w-4" /> Delete All</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Delete All Branch Conversations?</AlertDialogTitle><AlertDialogDescription>Are you sure you want to delete all {sessions.length} conversations?</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={deleteAllConversations} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete All</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
            {sessionsLoading ? (
              <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
            ) : filteredSessions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center"><MessageCircle className="h-12 w-12 text-gray-300 mx-auto mb-4" /><p className="text-gray-500">No conversations yet</p></div>
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((session) => (
                  <div key={session.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <button onClick={() => fetchMessages(session.id)} className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center"><MessageCircle className="h-4 w-4 text-blue-600" /></div>
                        <div className="text-left">
                          <p className="text-sm font-medium">{session.employee_name || "Unknown"}{session.employee_code && <span className="text-gray-400 ml-1">({session.employee_code})</span>} {session.lob && <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${session.lob === 'Whatsapp' ? 'bg-green-100 text-green-700' : session.lob === 'Voice' ? 'bg-blue-100 text-blue-700' : session.lob === 'VIP' ? 'bg-purple-100 text-purple-700' : session.lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700'}`}>{session.lob}</span>}</p>
                          <p className="text-xs text-gray-400">{formatDate(session.started_at)} • {session.total_messages} messages</p>
                        </div>
                      </div>
                      {loadingMessages === session.id ? <Loader2 className="h-4 w-4 animate-spin" /> : expandedSession === session.id ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                    </button>
                    {expandedSession === session.id && sessionMessages[session.id] && (
                      <div className="border-t border-gray-100 p-4 space-y-2 bg-gray-50 max-h-96 overflow-y-auto">
                        {sessionMessages[session.id].map((msg) => (
                          <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}>
                            <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${msg.role === "user" ? "bg-blue-100 text-gray-800" : "bg-white border border-gray-200 text-gray-700"}`}>
                              {msg.role === "assistant" ? <div className="whitespace-pre-wrap leading-relaxed overflow-x-auto" dangerouslySetInnerHTML={{ __html: formatMessage(msg.content) }} /> : msg.content}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Feedback Tab */}
          <TabsContent value="feedback" className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">إجمالي: {feedbackList.length} ملاحظة</span>
              {feedbackList.length > 0 && (
                <div className="flex gap-2 mr-auto">
                  {isAdmin && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button variant="destructive" size="sm" className="gap-2"><Trash2 className="h-4 w-4" /> Delete All</Button></AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader><AlertDialogTitle>حذف جميع الملاحظات؟</AlertDialogTitle><AlertDialogDescription>هل أنت متأكد من حذف جميع {feedbackList.length} ملاحظة؟</AlertDialogDescription></AlertDialogHeader>
                        <AlertDialogFooter><AlertDialogCancel>إلغاء</AlertDialogCancel><AlertDialogAction onClick={deleteAllFeedback} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">حذف الكل</AlertDialogAction></AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  <Button variant="outline" size="sm" onClick={handleExportFeedback} className="gap-2"><Download className="h-4 w-4" /> Export</Button>
                </div>
              )}
            </div>
            {feedbackLoading ? (
              <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
            ) : feedbackList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center"><AlertTriangle className="h-12 w-12 text-gray-300 mx-auto mb-4" /><p className="text-gray-500">لا توجد ملاحظات بعد</p></div>
            ) : (
              <div className="space-y-3">
                {feedbackList.map((item) => (
                  <div key={item.id} className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                         <span className="text-xs font-medium text-gray-600">{item.employee_name || "مجهول"}{item.employee_code && <span className="text-gray-400 mr-1">({item.employee_code})</span>}</span>
                         {item.lob && <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${item.lob === 'Whatsapp' ? 'bg-green-100 text-green-700' : item.lob === 'Voice' ? 'bg-blue-100 text-blue-700' : item.lob === 'VIP' ? 'bg-purple-100 text-purple-700' : item.lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700'}`}>{item.lob}</span>}
                        <span className="text-[10px] text-gray-400">{formatDate(item.created_at)}</span>
                      </div>
                      {isAdmin && <Button variant="ghost" size="sm" onClick={() => deleteFeedback(item.id)} className="h-7 w-7 p-0 text-red-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></Button>}
                    </div>
                    <div><p className="text-xs text-gray-500 mb-1">السؤال:</p><p className="text-sm bg-blue-50 p-2 rounded-lg border border-blue-100">{item.question}</p></div>
                    <div><p className="text-xs text-gray-500 mb-1">الإجابة:</p><div className="text-sm bg-gray-50 p-2 rounded-lg border border-gray-100 whitespace-pre-wrap overflow-x-auto" dangerouslySetInnerHTML={{ __html: formatMessage(item.answer) }} /></div>
                    {item.user_note && <div><p className="text-xs text-rose-500 mb-1">ملاحظة:</p><p className="text-sm bg-rose-50 p-2 rounded-lg border border-rose-100 text-rose-700">{item.user_note}</p></div>}
                    
                    {/* Admin Reply Section */}
                    {item.admin_reply ? (
                      <div>
                        <p className="text-xs font-medium text-green-600 mb-1">↩ رد الإدارة:</p>
                        <p className="text-sm bg-green-50 p-2 rounded-lg border border-green-200">{item.admin_reply}</p>
                        {item.admin_reply_at && <p className="text-xs text-gray-400 mt-1">{formatDate(item.admin_reply_at)}</p>}
                      </div>
                    ) : isAdmin && replyingTo === item.id ? (
                      <div className="space-y-2">
                        <Textarea
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="اكتب ردك هنا..."
                          className="text-sm min-h-[60px] resize-none"
                          dir="rtl"
                        />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => submitBranchReply(item.id)} disabled={!replyText.trim()} className="gap-1">
                            <Send className="h-3 w-3" /> إرسال
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => { setReplyingTo(null); setReplyText(""); }}>
                            إلغاء
                          </Button>
                        </div>
                      </div>
                    ) : isAdmin ? (
                      <Button size="sm" variant="outline" onClick={() => { setReplyingTo(item.id); setReplyText(""); }} className="gap-1 text-xs">
                        <Reply className="h-3 w-3" /> Reply
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
}
