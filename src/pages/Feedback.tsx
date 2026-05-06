import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { exportToExcel } from "@/lib/excelExport";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, MessageSquare, Trash2, RefreshCw, Download, Reply, Send } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { QualityLayout } from "@/components/layout/QualityLayout";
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

export default function Feedback() {
  const navigate = useNavigate();
  const { isAdmin, isQuality, isLoading: authLoading } = useAuth();
  const hasAccess = isAdmin || isQuality;
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  useEffect(() => {
    if (!authLoading && !hasAccess) {
      navigate("/");
    }
  }, [hasAccess, authLoading, navigate]);

  useEffect(() => {
    if (hasAccess) {
      fetchFeedback();
    }
  }, [hasAccess]);

  const fetchFeedback = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getFeedback" },
      });

      if (error) throw error;
      setFeedbackList(data?.feedback || []);
    } catch (error) {
      console.error("Error fetching feedback:", error);
      toast.error("Failed to load feedback data");
    } finally {
      setIsLoading(false);
    }
  };

  const deleteFeedback = async (id: string) => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "deleteFeedback", feedbackId: id },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setFeedbackList((prev) => prev.filter((f) => f.id !== id));
      toast.success("Feedback deleted successfully");
    } catch (error) {
      console.error("Error deleting feedback:", error);
      toast.error("Failed to delete feedback");
    }
  };

  const deleteAllFeedback = async () => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "deleteAllFeedback" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setFeedbackList([]);
      toast.success("All feedback deleted successfully");
    } catch (error) {
      console.error("Error deleting all feedback:", error);
      toast.error("Failed to delete all feedback");
    }
  };

  const submitReply = async (id: string) => {
    const trimmedReply = replyText.trim();
    if (!trimmedReply) return;

    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: {
          action: "replyToFeedback",
          feedbackId: id,
          replyText: trimmedReply,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const replyAt = data?.feedback?.admin_reply_at || new Date().toISOString();

      setFeedbackList((prev) =>
        prev.map((f) =>
          f.id === id ? { ...f, admin_reply: trimmedReply, admin_reply_at: replyAt } : f
        )
      );
      setReplyingTo(null);
      setReplyText("");
      toast.success("تم إرسال الرد بنجاح");
    } catch (error) {
      console.error("Error submitting reply:", error);
      toast.error("فشل إرسال الرد");
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const Layout = isQuality ? QualityLayout : AdminLayout;

  if (authLoading || isLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!hasAccess) {
    return null;
  }

  const handleExport = async () => {
    if (feedbackList.length === 0) {
      toast.error("لا يوجد بيانات للتصدير");
      return;
    }
    const headers = ["الاسم", "الكود", "LOB", "التاريخ", "السؤال", "الإجابة", "ملاحظة المستخدم", "Session ID"];
    const rows = feedbackList.map((item) => [
      item.employee_name || "",
      item.employee_code || "",
      item.lob || "",
      formatDate(item.created_at),
      item.question,
      item.answer,
      item.user_note || "",
      item.session_id || "",
    ]);
    await exportToExcel(
      [headers, ...rows],
      "Feedback",
      `feedback_${new Date().toISOString().split("T")[0]}.xlsx`
    );
    toast.success("تم تصدير الملاحظات بنجاح");
  };

  return (
    <Layout onRefresh={fetchFeedback}>
      <div className="max-w-4xl mx-auto">
        {feedbackList.length > 0 && (
          <div className="flex justify-end mb-4 gap-2">
            {isAdmin && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm" className="gap-2">
                    <Trash2 className="h-4 w-4" />
                    Delete All
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete All Feedback?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Are you sure you want to delete all {feedbackList.length} feedback items? This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={deleteAllFeedback}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Delete All
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <Button variant="outline" size="sm" onClick={handleExport} className="gap-2">
              <Download className="h-4 w-4" />
              Export
            </Button>
          </div>
        )}
        {feedbackList.length === 0 ? (
          <Card className="bg-card">
            <CardContent className="py-12 text-center text-muted-foreground">
              No feedback reports yet
            </CardContent>
          </Card>
         ) : (
           <div className="space-y-4">
             <p className="text-sm text-muted-foreground">
               Total Feedback: {feedbackList.length}
             </p>
             {feedbackList.map((item) => (
               <Card key={item.id} className="overflow-hidden border-white/30 bg-card/60 backdrop-blur-sm hover:shadow-lg hover:shadow-primary/10 transition-all duration-300 animate-fade-in">
                <CardHeader className="pb-2 bg-primary/5 border-b border-primary/10">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                       <CardTitle className="text-sm font-medium">
                         {item.employee_name || item.employee_code || "Unknown User"}
                         {item.employee_code && (
                           <span className="text-muted-foreground/60 ml-1 font-normal">({item.employee_code})</span>
                         )}
                         {item.lob && (
                           <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                             item.lob === 'Whatsapp' ? 'bg-green-100 text-green-700' :
                             item.lob === 'Voice' ? 'bg-blue-100 text-blue-700' :
                             item.lob === 'VIP' ? 'bg-purple-100 text-purple-700' :
                             item.lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' :
                             'bg-gray-100 text-gray-700'
                           }`}>
                             {item.lob}
                           </span>
                         )}
                       </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(item.created_at)}
                      </p>
                    </div>
                    {isAdmin && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Feedback?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete this feedback? This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteFeedback(item.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Delete
                          </AlertDialogAction>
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
                      <p className="text-sm bg-primary/10 p-2 rounded border border-primary/20">
                        {item.user_note}
                      </p>
                    </div>
                  )}
                  {/* Admin Reply Section */}
                  {item.admin_reply ? (
                    <div>
                      <p className="text-xs font-medium text-green-600 mb-1">↩ Admin Reply:</p>
                      <p className="text-sm bg-green-50 dark:bg-green-900/20 p-2 rounded border border-green-200 dark:border-green-800">
                        {item.admin_reply}
                      </p>
                      {item.admin_reply_at && (
                        <p className="text-xs text-muted-foreground mt-1">{formatDate(item.admin_reply_at)}</p>
                      )}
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
                        <Button size="sm" onClick={() => submitReply(item.id)} disabled={!replyText.trim()} className="gap-1">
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
                  {item.session_id && (
                    <p className="text-xs text-muted-foreground">
                      Session: <code className="bg-muted px-1 rounded">{item.session_id.slice(0, 8)}...</code>
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
