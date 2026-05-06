import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, MessageCircle, ChevronDown, ChevronUp, User, Clock, Search, BookOpen, Trash2, Download, AlertTriangle, ListChecks } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { formatMessage } from "@/lib/formatMessage";
import { toast } from "sonner";
import { exportToExcel } from "@/lib/excelExport";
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

interface MagChatSession {
  id: string;
  employee_name: string | null;
  employee_code: string | null;
  started_at: string;
  total_messages: number;
  magazine_id: string | null;
}

interface MagChatMessage {
  id: string;
  role: string;
  content: string;
  created_at: string;
}

interface MagFeedback {
  id: string;
  question: string;
  answer: string;
  user_note: string | null;
  employee_name: string | null;
  employee_code: string | null;
  session_id: string | null;
  created_at: string;
}

interface QALogItem {
  id: string;
  question: string;
  answer: string;
  created_at: string;
  employee_name: string | null;
  employee_code: string | null;
  magazine_id: string | null;
  feedback: string | null;
  has_feedback: boolean;
}

export default function MagazineConversations() {
  const navigate = useNavigate();
  const { isAdmin, isLoading: authLoading } = useAuth();

  const [sessions, setSessions] = useState<MagChatSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [sessionMessages, setSessionMessages] = useState<Record<string, MagChatMessage[]>>({});
  const [loadingMessages, setLoadingMessages] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [feedbackList, setFeedbackList] = useState<MagFeedback[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(true);

  const [qaLog, setQaLog] = useState<QALogItem[]>([]);
  const [qaLoading, setQaLoading] = useState(true);
  const [qaSearch, setQaSearch] = useState("");
  const [expandedQA, setExpandedQA] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAdmin) navigate("/");
  }, [authLoading, isAdmin, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchSessions();
      fetchFeedback();
      fetchQALog();
    }
  }, [isAdmin]);

  const fetchSessions = async () => {
    setSessionsLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getMagazineSessions" },
      });
      if (error) throw error;
      setSessions(data?.sessions || []);
    } catch (e) {
      console.error("Error fetching magazine sessions:", e);
    } finally {
      setSessionsLoading(false);
    }
  };

  const fetchFeedback = async () => {
    setFeedbackLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getMagazineFeedback" },
      });
      if (error) throw error;
      setFeedbackList(data?.feedback || []);
    } catch (e) {
      console.error("Error fetching magazine feedback:", e);
    } finally {
      setFeedbackLoading(false);
    }
  };

  const fetchQALog = async () => {
    setQaLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getMagazineQALog" },
      });
      if (error) throw error;
      setQaLog(data?.qaLog || []);
    } catch (e) {
      console.error("Error fetching Q&A log:", e);
    } finally {
      setQaLoading(false);
    }
  };

  const fetchMessages = async (sessionId: string) => {
    if (sessionMessages[sessionId]) {
      setExpandedSession(expandedSession === sessionId ? null : sessionId);
      return;
    }
    setLoadingMessages(sessionId);
    setExpandedSession(sessionId);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getMagazineSessionMessages", sessionId },
      });
      if (error) throw error;
      setSessionMessages(prev => ({ ...prev, [sessionId]: data?.messages || [] }));
    } catch (e) {
      console.error("Error fetching messages:", e);
    } finally {
      setLoadingMessages(null);
    }
  };

  const deleteFeedback = async (id: string) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteMagazineFeedback", feedbackId: id },
      });
      if (error) throw error;
      setFeedbackList(prev => prev.filter(f => f.id !== id));
      toast.success("تم حذف الملاحظة");
    } catch {
      toast.error("فشل حذف الملاحظة");
    }
  };

  const deleteAllConversations = async () => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteAllMagazineConversations" },
      });
      if (error) throw error;
      setSessions([]);
      setSessionMessages({});
      setExpandedSession(null);
      toast.success("تم حذف جميع المحادثات");
    } catch {
      toast.error("فشل حذف المحادثات");
    }
  };

  const deleteAllFeedback = async () => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteAllMagazineFeedback" },
      });
      if (error) throw error;
      setFeedbackList([]);
      toast.success("تم حذف جميع الملاحظات");
    } catch {
      toast.error("فشل حذف الملاحظات");
    }
  };

  const deleteAllQALog = async () => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteAllMagazineConversations" },
      });
      if (error) throw error;
      setQaLog([]);
      setSessions([]);
      setSessionMessages({});
      toast.success("تم حذف جميع الأسئلة والمحادثات");
    } catch {
      toast.error("فشل حذف الأسئلة");
    }
  };

  const handleExportFeedback = async () => {
    if (feedbackList.length === 0) {
      toast.error("لا يوجد بيانات للتصدير");
      return;
    }
    const headers = ["الاسم", "الكود", "التاريخ", "السؤال", "الإجابة", "ملاحظة المستخدم"];
    const rows = feedbackList.map(item => [
      item.employee_name || "",
      item.employee_code || "",
      formatDate(item.created_at),
      item.question,
      item.answer,
      item.user_note || "",
    ]);
    await exportToExcel(
      [headers, ...rows],
      "Magazine Feedback",
      `magazine_feedback_${new Date().toISOString().split("T")[0]}.xlsx`
    );
    toast.success("تم تصدير الملاحظات");
  };

  const handleExportQALog = async () => {
    if (qaLog.length === 0) {
      toast.error("لا يوجد بيانات للتصدير");
      return;
    }
    const headers = ["الاسم", "الكود", "التاريخ", "السؤال", "الإجابة", "ملاحظة"];
    const rows = qaLog.map(item => [
      item.employee_name || "",
      item.employee_code || "",
      formatDate(item.created_at),
      item.question,
      item.answer,
      item.feedback || "",
    ]);
    await exportToExcel(
      [headers, ...rows],
      "Q&A Log",
      `qa_log_${new Date().toISOString().split("T")[0]}.xlsx`
    );
    toast.success("تم تصدير سجل الأسئلة");
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleString("en-US", {
      month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });

  const filteredSessions = sessions.filter(s =>
    !searchTerm ||
    (s.employee_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (s.employee_code || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredQA = qaLog.filter(item =>
    !qaSearch ||
    item.question.toLowerCase().includes(qaSearch.toLowerCase()) ||
    (item.employee_name || "").toLowerCase().includes(qaSearch.toLowerCase()) ||
    (item.employee_code || "").toLowerCase().includes(qaSearch.toLowerCase())
  );

  const handleRefresh = () => {
    fetchSessions();
    fetchFeedback();
    fetchQALog();
  };

  if (authLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout onRefresh={handleRefresh}>
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold flex items-center gap-2 mb-6">
          <BookOpen className="h-6 w-6 text-rose-500" />
          Magazine Chat & Feedback
        </h1>

        <Tabs defaultValue="qalog" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3 max-w-lg">
            <TabsTrigger value="qalog" className="gap-1.5">
              <ListChecks className="h-4 w-4" />
              سجل الأسئلة ({qaLog.length})
            </TabsTrigger>
            <TabsTrigger value="conversations" className="gap-1.5">
              <MessageCircle className="h-4 w-4" />
              المحادثات ({sessions.length})
            </TabsTrigger>
            <TabsTrigger value="feedback" className="gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              الملاحظات ({feedbackList.length})
            </TabsTrigger>
          </TabsList>

          {/* Q&A Log Tab */}
          <TabsContent value="qalog" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={qaSearch}
                  onChange={(e) => setQaSearch(e.target.value)}
                  placeholder="ابحث بالسؤال أو اسم الموظف..."
                  className="pl-10"
                />
              </div>
              {qaLog.length > 0 && (
                <div className="flex gap-2">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm" className="gap-2">
                        <Trash2 className="h-4 w-4" /> Delete All
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>حذف جميع الأسئلة؟</AlertDialogTitle>
                        <AlertDialogDescription>
                          هل أنت متأكد من حذف جميع {qaLog.length} سؤال؟ سيتم حذف المحادثات أيضًا. لا يمكن التراجع عن هذا الإجراء.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction onClick={deleteAllQALog} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                          حذف الكل
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <Button variant="outline" size="sm" onClick={handleExportQALog} className="gap-2">
                    <Download className="h-4 w-4" /> Export
                  </Button>
                </div>
              )}
            </div>

            {qaLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : filteredQA.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
                <ListChecks className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">لا توجد أسئلة بعد</p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">إجمالي: {filteredQA.length} سؤال</p>
                {filteredQA.map((item) => (
                  <div key={item.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <button
                      onClick={() => setExpandedQA(expandedQA === item.id ? null : item.id)}
                      className="w-full p-4 flex items-start justify-between hover:bg-gray-50 transition-colors text-right"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium text-gray-500">
                            {item.employee_name || "مجهول"}
                            {item.employee_code && <span className="text-gray-400 mr-1">({item.employee_code})</span>}
                          </span>
                          <span className="text-[10px] text-gray-400">{formatDate(item.created_at)}</span>
                          {item.has_feedback && (
                            <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-600 text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                              <AlertTriangle className="h-2.5 w-2.5" /> ملاحظة
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-gray-800 truncate">{item.question}</p>
                      </div>
                      {expandedQA === item.id ? (
                        <ChevronUp className="h-4 w-4 text-gray-400 shrink-0 mt-1" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-gray-400 shrink-0 mt-1" />
                      )}
                    </button>

                    {expandedQA === item.id && (
                      <div className="border-t border-gray-100 p-4 bg-gray-50 space-y-3">
                        <div>
                          <p className="text-xs font-semibold text-gray-500 mb-1.5">💬 السؤال:</p>
                          <p className="text-sm bg-rose-50 p-3 rounded-lg border border-rose-100 text-gray-800">{item.question}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-gray-500 mb-1.5">🤖 الإجابة:</p>
                          <div
                            className="text-sm bg-white p-3 rounded-lg border border-gray-200 whitespace-pre-wrap leading-relaxed overflow-x-auto"
                            dangerouslySetInnerHTML={{ __html: formatMessage(item.answer) }}
                          />
                        </div>
                        {item.has_feedback && item.feedback && (
                          <div>
                            <p className="text-xs font-semibold text-rose-500 mb-1.5">⚠️ ملاحظة المستخدم:</p>
                            <p className="text-sm bg-rose-50 p-3 rounded-lg border border-rose-200 text-rose-700">{item.feedback}</p>
                          </div>
                        )}
                        {item.has_feedback && !item.feedback && (
                          <p className="text-xs text-rose-400 italic">⚠️ المستخدم أبلغ أن الإجابة غير واضحة (بدون تفاصيل)</p>
                        )}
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
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by agent name or code..."
                  className="pl-10"
                />
              </div>
              {sessions.length > 0 && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm" className="gap-2">
                      <Trash2 className="h-4 w-4" /> Delete All
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete All Magazine Conversations?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete all {sessions.length} conversations? This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={deleteAllConversations} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                        Delete All
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>

            {sessionsLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
                <MessageCircle className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No magazine conversations found</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((session) => (
                  <div key={session.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <button
                      onClick={() => fetchMessages(session.id)}
                      className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-rose-100 rounded-lg">
                          <User className="h-4 w-4 text-rose-600" />
                        </div>
                        <div className="text-left">
                          <p className="font-medium text-gray-800">
                            {session.employee_name || "Anonymous"}
                            {session.employee_code && (
                              <span className="text-xs text-gray-400 ml-2">({session.employee_code})</span>
                            )}
                          </p>
                          <div className="flex items-center gap-3 text-xs text-gray-500">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatDate(session.started_at)}
                            </span>
                            <span className="flex items-center gap-1">
                              <MessageCircle className="h-3 w-3" />
                              {session.total_messages || 0} messages
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {loadingMessages === session.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                        ) : expandedSession === session.id ? (
                          <ChevronUp className="h-4 w-4 text-gray-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-gray-400" />
                        )}
                      </div>
                    </button>

                    {expandedSession === session.id && sessionMessages[session.id] && (
                      <div className="border-t border-gray-100 p-4 bg-gray-50 space-y-3 max-h-96 overflow-y-auto">
                        {sessionMessages[session.id].length === 0 ? (
                          <p className="text-sm text-gray-500 text-center py-4">No messages in this session</p>
                        ) : (
                          sessionMessages[session.id].map((msg) => (
                            <div
                              key={msg.id}
                              className={cn(
                                "max-w-[80%] px-4 py-2.5 rounded-xl text-sm",
                                msg.role === "user"
                                  ? "bg-rose-500 text-white ml-auto"
                                  : "bg-white border border-gray-200 mr-auto"
                              )}
                            >
                              <div 
                                className="whitespace-pre-wrap"
                                dangerouslySetInnerHTML={{ 
                                  __html: msg.role === "assistant" ? formatMessage(msg.content) : msg.content 
                                }} 
                              />
                              <p className={cn(
                                "text-[10px] mt-1",
                                msg.role === "user" ? "text-rose-200" : "text-gray-400"
                              )}>
                                {new Date(msg.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Feedback Tab */}
          <TabsContent value="feedback" className="space-y-4">
            {feedbackList.length > 0 && (
              <div className="flex justify-end gap-2">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm" className="gap-2">
                      <Trash2 className="h-4 w-4" /> Delete All
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete All Magazine Feedback?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete all {feedbackList.length} feedback items? This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={deleteAllFeedback} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                        Delete All
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button variant="outline" size="sm" onClick={handleExportFeedback} className="gap-2">
                  <Download className="h-4 w-4" /> Export
                </Button>
              </div>
            )}

            {feedbackLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : feedbackList.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  No magazine feedback reports yet
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">Total Feedback: {feedbackList.length}</p>
                {feedbackList.map((item) => (
                  <Card key={item.id} className="overflow-hidden">
                    <CardHeader className="pb-2 bg-rose-50/50 border-b border-rose-100/50">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1">
                          <CardTitle className="text-sm font-medium">
                            {item.employee_name || item.employee_code || "Unknown User"}
                          </CardTitle>
                          <p className="text-xs text-muted-foreground">{formatDate(item.created_at)}</p>
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Feedback?</AlertDialogTitle>
                              <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteFeedback(item.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">السؤال:</p>
                        <p className="text-sm bg-muted/50 p-2 rounded">{item.question}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">الإجابة:</p>
                        <div
                          className="text-sm bg-muted/50 p-2 rounded whitespace-pre-wrap overflow-x-auto"
                          dangerouslySetInnerHTML={{ __html: formatMessage(item.answer) }}
                        />
                      </div>
                      {item.user_note && (
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-1">ملاحظة المستخدم:</p>
                          <p className="text-sm bg-rose-50 p-2 rounded border border-rose-200">{item.user_note}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
