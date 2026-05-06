import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, MessageCircleReply, Reply } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

interface FeedbackReply {
  id: string;
  question: string;
  answer: string;
  user_note: string | null;
  admin_reply: string;
  admin_reply_at: string;
  reply_read_at: string | null;
}

const formatReplyDate = (dateString: string) =>
  new Date(dateString).toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * Inline feedback replies section — shown inside the empty chat area.
 * Auto-marks all unread replies as read when it mounts/fetches.
 */
export function InlineFeedbackReplies() {
  const { isLoggedIn } = useAuth();
  const [replies, setReplies] = useState<FeedbackReply[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchReplies = useCallback(async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("secure-data", {
        body: { action: "getMyFeedbackReplies" },
      });
      if (error) throw error;
      if (data?.replies) {
        setReplies(data.replies);
        // Auto-mark all unread as read
        const unread = (data.replies as FeedbackReply[]).filter((r) => !r.reply_read_at);
        for (const r of unread) {
          secureInvoke("secure-data", {
            body: { action: "markFeedbackReplyRead", feedbackId: r.id },
          }).catch(() => {});
        }
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    fetchReplies();
  }, [fetchReplies]);

  if (loading && replies.length === 0) return null;
  if (replies.length === 0) return null;

  return (
    <div className="w-full mx-auto mb-2" dir="rtl">
      <div className="rounded-xl border border-border bg-card/60 backdrop-blur-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-2 bg-muted/40 border-b border-border">
          <MessageCircleReply className="h-3.5 w-3.5 text-emerald-600" />
          <span className="text-[11px] font-semibold text-muted-foreground">
            QA Feedback ({replies.length})
          </span>
        </div>

        <ScrollArea className="max-h-72">
          <div className="p-1.5 space-y-1">
            {replies.map((reply) => {
              const isExpanded = expandedId === reply.id;

              return (
                <div
                  key={reply.id}
                  className="rounded-lg border border-border bg-background text-[11px] transition-colors"
                >
                  {/* Collapsed row */}
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : reply.id)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-right"
                  >
                    <span className="flex-1 truncate text-foreground/80 font-medium leading-tight">
                      {reply.question.length > 50
                        ? reply.question.slice(0, 50) + "..."
                        : reply.question}
                    </span>
                    <span className="flex-shrink-0 text-[10px] text-muted-foreground">
                      {formatReplyDate(reply.admin_reply_at)}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                    )}
                  </button>

                  {/* Expanded details */}
                  {isExpanded && (
                    <div className="px-2.5 pb-2.5 space-y-1.5 animate-in fade-in-0 slide-in-from-top-1 duration-200">
                      {/* The question */}
                      <div className="rounded-md bg-muted/50 px-2 py-1.5">
                        <p className="text-[10px] font-medium text-muted-foreground mb-0.5">السؤال</p>
                        <p className="text-foreground/70 leading-relaxed whitespace-pre-wrap">
                          {reply.question}
                        </p>
                      </div>

                      {/* User feedback note */}
                      {reply.user_note?.trim() && (
                        <div className="rounded-md bg-muted/50 px-2 py-1.5">
                          <p className="text-[10px] font-medium text-muted-foreground mb-0.5">ملاحظتك</p>
                          <p className="text-foreground/70 leading-relaxed whitespace-pre-wrap">
                            {reply.user_note}
                          </p>
                        </div>
                      )}

                      {/* QA reply */}
                      <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 px-2 py-1.5">
                        <div className="flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mb-0.5">
                          <Reply className="h-2.5 w-2.5" />
                          <span>QA Feedback</span>
                        </div>
                        <p className="text-foreground/80 leading-relaxed whitespace-pre-wrap">
                          {reply.admin_reply}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

/** Hook to get unread feedback count (for badge on header if needed) */
export function useFeedbackReplies() {
  const { isLoggedIn } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  const fetchUnreadCount = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const { data, error } = await secureInvoke("secure-data", {
        body: { action: "getMyFeedbackReplies" },
      });
      if (error) throw error;
      if (data) setUnreadCount(data.unreadCount || 0);
    } catch {
      // silent
    }
  }, [isLoggedIn]);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  const toggle = useCallback(() => setIsOpen((p) => !p), []);
  const close = useCallback(() => setIsOpen(false), []);

  return { unreadCount, isOpen, toggle, close };
}
