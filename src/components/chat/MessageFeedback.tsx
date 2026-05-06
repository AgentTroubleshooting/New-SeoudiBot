import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface MessageFeedbackProps {
  messageId: string;
  question: string;
  answer: string;
  sessionId: string | null;
  employeeId?: string;
  employeeName?: string;
  employeeCode?: string;
}

export function MessageFeedback({
  messageId,
  question,
  answer,
  sessionId,
  employeeId,
  employeeName,
  employeeCode,
}: MessageFeedbackProps) {
  const [feedbackState, setFeedbackState] = useState<"idle" | "showTextarea" | "submitted">("idle");
  const [userNote, setUserNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [adminReply, setAdminReply] = useState<string | null>(null);

  // Check for admin reply on submitted feedback
  useEffect(() => {
    if (feedbackState !== "submitted") return;
    
    const checkReply = async () => {
      const { data } = await supabase
        .from("chat_feedback")
        .select("admin_reply")
        .eq("message_id", messageId)
        .not("admin_reply", "is", null)
        .maybeSingle();
      if (data?.admin_reply) {
        setAdminReply(data.admin_reply as string);
      }
    };
    checkReply();
  }, [feedbackState, messageId]);

  const handleNo = () => {
    setFeedbackState("showTextarea");
  };

  const handleCancel = () => {
    setFeedbackState("idle");
    setUserNote("");
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const { error } = await supabase.from("chat_feedback").insert({
        message_id: messageId,
        session_id: sessionId,
        question,
        answer,
        user_note: userNote.trim() || null,
        employee_id: null,
        employee_name: employeeName || null,
        employee_code: employeeId || employeeCode || null,
      });

      if (error) throw error;

      setFeedbackState("submitted");
      toast({
        title: "تم إرسال الملاحظة، شكرًا",
        duration: 3000,
      });
    } catch (error) {
      console.error("Error submitting feedback:", error);
      toast({
        title: "حدث خطأ أثناء الإرسال",
        variant: "destructive",
        duration: 3000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (feedbackState === "submitted") {
    return (
      <div className="mt-2">
        <p className="text-xs text-muted-foreground italic">
          ✓ تم إرسال الملاحظة
        </p>
        {adminReply && (
          <div className="mt-2 p-2 rounded border border-primary/20 bg-primary/5">
            <p className="text-xs font-medium text-primary mb-1">↩ رد الإدارة:</p>
            <p className="text-sm">{adminReply}</p>
          </div>
        )}
      </div>
    );
  }

  if (feedbackState === "showTextarea") {
    return (
      <div className="mt-2 space-y-2">
        <p className="text-xs text-muted-foreground">
          تمام، تحب توضح السبب؟ (اختياري)
        </p>
        <Textarea
          value={userNote}
          onChange={(e) => setUserNote(e.target.value)}
          placeholder="اكتب ملاحظتك هنا..."
          className="text-sm min-h-[60px] resize-none"
          dir="rtl"
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="text-xs"
          >
            {isSubmitting ? "جاري الإرسال..." : "Submit"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting}
            className="text-xs"
          >
            إلغاء
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
      <span>(هل الإجابة كانت واضحة؟)</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setFeedbackState("submitted")}
        className="h-6 px-2 text-xs hover:bg-primary/10"
      >
        نعم
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={handleNo}
        className="h-6 px-2 text-xs hover:bg-destructive/10"
      >
        لأ
      </Button>
    </div>
  );
}
