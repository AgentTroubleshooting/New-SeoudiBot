import { useCallback, useEffect, useState, useRef, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { secureInvoke } from "@/lib/secureInvoke";
import { Eye, Download, ArrowRight, Loader2, BookOpen, Send, MessageCircle, Bot } from "lucide-react";
import { QuickNavigation } from "@/components/chat/QuickNavigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { formatMessage } from "@/lib/formatMessage";

interface Magazine {
  id: string;
  title: string;
  description: string | null;
  file_url: string;
  cover_url: string | null;
  created_at: string;
  extraction_status?: string;
}

interface ChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
}

export default function MagazineView() {
  const navigate = useNavigate();
  const [magazines, setMagazines] = useState<Magazine[]>([]);
  const [selectedMagazineId, setSelectedMagazineId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverLoadErrors, setCoverLoadErrors] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string | null>(null);

  // Chat availability - default to null (unknown) until checked
  const [chatAvailable, setChatAvailable] = useState<boolean | null>(null);
  const [chatDisabledMessage, setChatDisabledMessage] = useState("");

  // Feedback state
  const [feedbackMsgIdx, setFeedbackMsgIdx] = useState<number | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<Set<number>>(new Set());

  const magazine = magazines.find((item) => item.id === selectedMagazineId) ?? magazines[0] ?? null;

  const loadActiveMagazines = useCallback(async (withLoading = false, showErrorToast = true) => {
    if (withLoading) setLoading(true);

    try {
      const { data, error } = await supabase
        .from("magazines")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (error) throw error;

      const activeMagazines = (data as Magazine[] | null) || [];
      setMagazines(activeMagazines);
      setCoverLoadErrors((current) => {
        const next: Record<string, boolean> = {};
        for (const item of activeMagazines) {
          if (current[item.id]) next[item.id] = true;
        }
        return next;
      });
      setSelectedMagazineId((current) => (
        current && activeMagazines.some((item) => item.id === current)
          ? current
          : activeMagazines[0]?.id ?? null
      ));
    } catch {
      if (showErrorToast) {
        toast.error("تعذر تحميل الملفات المتاحة حالياً");
      }
    } finally {
      if (withLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActiveMagazines(true);

    const refreshMagazines = () => {
      void loadActiveMagazines(false, false);
    };

    const checkChatAvailability = async () => {
      try {
        const { data, error } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "magazine_chat_enabled")
          .single();
        if (error) throw error;
        const config = data?.value as any;
        if (!config || config === true) {
          setChatAvailable(true);
          setChatDisabledMessage("");
          return;
        }
        if (typeof config === "object" && config.enabled === false) {
          setChatAvailable(false);
          setChatDisabledMessage(config.reason || "الشات مغلق حالياً من قبل الإدارة.");
          return;
        }
        setChatAvailable(true);
        setChatDisabledMessage("");
      } catch {
        setChatAvailable(true);
      }
    };

    void checkChatAvailability();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshMagazines();
        void checkChatAvailability();
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshMagazines();
      }
    }, 15000);

    // Realtime listener for chat setting changes
    const channel = supabase
      .channel("magazine-chat-setting")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "app_settings", filter: "key=eq.magazine_chat_enabled" },
        () => { void checkChatAvailability(); }
      )
      .subscribe();

    window.addEventListener("focus", refreshMagazines);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshMagazines);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      supabase.removeChannel(channel);
    };
  }, [loadActiveMagazines]);

  useEffect(() => {
    setMessages([]);
    setInput("");
    setChatLoading(false);
    setFeedbackMsgIdx(null);
    setFeedbackNote("");
    setFeedbackSubmitted(new Set());
    sessionIdRef.current = null;
  }, [selectedMagazineId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSelectMagazine = (magazineId: string) => {
    if (chatLoading || magazineId === selectedMagazineId) return;
    setSelectedMagazineId(magazineId);
  };

  const handleOpenFile = (event: MouseEvent<HTMLButtonElement>, fileUrl: string) => {
    event.stopPropagation();
    window.open(fileUrl, "_blank", "noopener,noreferrer");
  };

  const handleDownloadFile = (event: MouseEvent<HTMLButtonElement>, fileUrl: string, title: string) => {
    event.stopPropagation();
    const anchor = document.createElement("a");
    anchor.href = fileUrl;
    anchor.download = `${title}.pdf`;
    anchor.click();
  };

  const sendMessage = async () => {
    const q = input.trim();
    if (!q || chatLoading || !magazine) return;

    const currentMagazineId = magazine.id;
    setInput("");
    const userMsg: ChatMessage = { role: "user", content: q };
    setMessages((prev) => [...prev, userMsg]);
    setChatLoading(true);

    try {
      const { data, error } = await secureInvoke("magazine-chat", {
        body: {
          question: q,
          magazine_id: currentMagazineId,
          session_id: sessionIdRef.current,
        },
      });
      if (error) throw error;
      const answer = data?.answer || data?.error || "حدث خطأ";
      // Save session_id from backend for subsequent messages
      if (data?.session_id && !sessionIdRef.current) {
        sessionIdRef.current = data.session_id;
      }
      setMessages((prev) => [...prev, { role: "assistant", content: answer }]);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "عذراً، حدث خطأ في الاتصال. حاول مرة أخرى." },
      ]);
    }
    setChatLoading(false);
  };

  const handleFeedbackNo = (idx: number) => {
    setFeedbackMsgIdx(idx);
    setFeedbackNote("");
  };

  const handleFeedbackSubmit = async (idx: number) => {
    // Find the user question (previous message)
    const assistantMsg = messages[idx];
    const userMsg = messages[idx - 1];
    if (!assistantMsg || !userMsg) return;

    setFeedbackSubmitting(true);
    try {
      const agentName = localStorage.getItem("agent_name") || null;
      const agentId = localStorage.getItem("agent_id") || null;

      await supabase.from("magazine_chat_feedback").insert({
        session_id: sessionIdRef.current,
        question: userMsg.content,
        answer: assistantMsg.content,
        user_note: feedbackNote.trim() || null,
        employee_name: agentName,
        employee_code: agentId,
      });

      setFeedbackSubmitted(prev => new Set(prev).add(idx));
      setFeedbackMsgIdx(null);
      setFeedbackNote("");
      toast.success("تم إرسال الملاحظة، شكرًا");
    } catch {
      toast.error("حدث خطأ أثناء الإرسال");
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100">
        <Loader2 className="h-8 w-8 animate-spin text-rose-500" />
      </div>
    );
  }

  if (!magazine) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 gap-4">
        <BookOpen className="h-16 w-16 text-gray-300" />
        <p className="text-gray-500 text-lg">لا توجد ملفات متاحة حالياً</p>
        <Button variant="outline" onClick={() => navigate("/")} className="gap-2">
          <ArrowRight className="h-4 w-4" /> العودة
        </Button>
      </div>
    );
  }

  const isExtracted = (magazine as any).extraction_status === "done";

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-rose-50/30 to-gray-100 flex flex-col items-center p-4 md:p-6" dir="rtl">
      <div className="w-full max-w-6xl mb-4">
        <Button variant="ghost" onClick={() => navigate("/")} className="gap-2 text-muted-foreground hover:text-foreground">
          <ArrowRight className="h-4 w-4" /> العودة للصفحة الرئيسية
        </Button>
      </div>

      <div className="w-full max-w-6xl flex gap-4">
        <div className="flex-1 min-w-0 space-y-6">
        <section className="rounded-3xl border border-border bg-card p-4 shadow-card md:p-5">
          <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-lg font-bold text-foreground md:text-xl">الملفات المتاحة</h1>
              <p className="text-sm text-muted-foreground">كل الملفات المفعلة بتظهر هنا، واختاري الملف اللي تحبي تفتحيه أو تسألي عنه.</p>
            </div>
            <span className="inline-flex w-fit items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
              {magazines.length} ملف متاح
            </span>
          </div>

          <div className={`grid gap-3 ${magazines.length > 1 ? "lg:grid-cols-2" : "grid-cols-1"}`}>
            {magazines.map((item) => {
              const isSelected = item.id === magazine.id;
              const isReady = item.extraction_status === "done";
              const hasWorkingCover = Boolean(item.cover_url) && !coverLoadErrors[item.id];

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-3 transition-all ${
                    isSelected
                      ? "border-primary bg-primary/5 shadow-soft"
                      : "border-border bg-background hover:border-primary/30 hover:bg-secondary/30"
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <button
                      type="button"
                      onClick={() => handleSelectMagazine(item.id)}
                      className="flex flex-1 items-start gap-3 text-right"
                    >
                      <div className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-secondary">
                        {hasWorkingCover ? (
                          <img
                            src={item.cover_url!}
                            alt={item.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                            onError={() => setCoverLoadErrors((current) => ({ ...current, [item.id]: true }))}
                          />
                        ) : (
                          <BookOpen className="h-6 w-6 text-muted-foreground" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="max-w-full truncate text-base font-bold text-foreground">{item.title}</h2>
                          {isSelected && (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                              المحدد حالياً
                            </span>
                          )}
                        </div>

                        {item.description && (
                          <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                        )}

                        <p className={`mt-2 text-xs font-medium ${isReady ? "text-primary" : "text-warning"}`}>
                          {isReady ? "جاهز للأسئلة والبحث" : "قيد التجهيز حالياً"}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap gap-2 sm:w-auto sm:flex-col">
                      <Button
                        size="sm"
                        variant={isSelected ? "default" : "secondary"}
                        onClick={() => handleSelectMagazine(item.id)}
                        className="min-w-[110px]"
                      >
                        اختيار الملف
                      </Button>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={(event) => handleOpenFile(event, item.file_url)}>
                          <Eye className="h-4 w-4" /> عرض
                        </Button>
                        <Button size="sm" variant="outline" onClick={(event) => handleDownloadFile(event, item.file_url, item.title)}>
                          <Download className="h-4 w-4" /> تحميل
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="w-full">
          {chatAvailable === null ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center flex flex-col items-center justify-center h-48">
              <Loader2 className="h-8 w-8 animate-spin text-gray-300" />
            </div>
          ) : !chatAvailable ? (
            <div className="bg-white rounded-2xl border border-orange-200 p-8 text-center flex flex-col items-center justify-center h-48">
              <MessageCircle className="h-10 w-10 text-orange-300 mb-3" />
              <p className="text-orange-600 text-sm font-medium">
                {chatDisabledMessage || "الشات مغلق حالياً من قبل الإدارة."}
              </p>
              <p className="text-gray-400 text-xs mt-2">العرض والتحميل لسه متاح من فوق</p>
            </div>
          ) : isExtracted ? (
            <div className="bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden flex flex-col min-h-[32rem] h-[calc(100vh-280px)]">
              <div className="bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-4 flex items-center gap-3 shrink-0">
                <div className="bg-white/20 rounded-full p-2">
                  <MessageCircle className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm">اسأل عن {magazine.title}</h3>
                  <p className="text-white/70 text-xs">اسأل عن أي منتج أو سعر أو عرض داخل الملف المحدد</p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50">
                {messages.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
                    <Bot className="h-10 w-10" />
                    <p className="text-sm">اسألني عن أي منتج في {magazine.title}!</p>
                    <div className="flex flex-wrap gap-2 mt-2 justify-center">
                      {["ايه أرخص منتج؟", "عروض اللحوم", "منتجات الألبان"].map((s) => (
                        <button
                          key={s}
                          onClick={() => setInput(s)}
                          className="text-xs bg-white border border-gray-200 rounded-full px-3 py-1.5 text-gray-600 hover:bg-rose-50 hover:border-rose-200 transition-colors"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((msg, i) => (
                  <div key={i}>
                    <div className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "bg-gradient-to-r from-rose-500 to-pink-500 text-white rounded-tr-sm"
                            : "bg-white border border-gray-200 text-gray-800 rounded-tl-sm shadow-sm"
                        }`}
                      >
                        {msg.role === "assistant" ? (
                          <div
                            className="whitespace-pre-wrap text-sm leading-relaxed"
                            dangerouslySetInnerHTML={{ __html: formatMessage(msg.content) }}
                          />
                        ) : msg.content}
                      </div>
                    </div>
                    {/* Feedback for assistant messages */}
                    {msg.role === "assistant" && i > 0 && (
                      <div className="flex justify-end mt-1">
                        <div className="max-w-[90%]">
                          {feedbackSubmitted.has(i) ? (
                            <p className="text-[10px] text-gray-400 italic">✓ تم إرسال الملاحظة</p>
                          ) : feedbackMsgIdx === i ? (
                            <div className="space-y-1.5 mt-1">
                              <p className="text-[10px] text-gray-500">تمام، تحب توضح السبب؟ (اختياري)</p>
                              <Textarea
                                value={feedbackNote}
                                onChange={(e) => setFeedbackNote(e.target.value)}
                                placeholder="اكتب ملاحظتك هنا..."
                                className="text-xs min-h-[50px] resize-none"
                                dir="rtl"
                              />
                              <div className="flex gap-1.5">
                                <Button size="sm" onClick={() => handleFeedbackSubmit(i)} disabled={feedbackSubmitting} className="text-[10px] h-6 px-2">
                                  {feedbackSubmitting ? "جاري الإرسال..." : "إرسال"}
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => setFeedbackMsgIdx(null)} disabled={feedbackSubmitting} className="text-[10px] h-6 px-2">
                                  إلغاء
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[10px] text-gray-400">
                              <span>(هل الإجابة كانت واضحة؟)</span>
                              <button onClick={() => { setFeedbackSubmitted(prev => new Set(prev).add(i)); }} className="hover:text-emerald-500 px-1">نعم</button>
                              <button onClick={() => handleFeedbackNo(i)} className="hover:text-rose-500 px-1">لأ</button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-end">
                    <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div className="p-3 border-t border-gray-100 bg-white shrink-0">
                <div className="flex gap-2">
                  <Input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                    placeholder="اكتب سؤالك هنا..."
                    className="rounded-xl border-gray-200 text-sm"
                    disabled={chatLoading}
                  />
                  <Button
                    onClick={sendMessage}
                    disabled={chatLoading || !input.trim()}
                    size="icon"
                    className="rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center flex flex-col items-center justify-center h-64">
              <Bot className="h-10 w-10 text-gray-300 mb-3" />
              <p className="text-gray-400 text-sm">
                {(magazine as any).extraction_status === "extracting"
                  ? "جاري تحليل المجلة... الشات بوت هيكون جاهز قريباً"
                  : "الشات بوت غير متاح حالياً لهذه المجلة"}
              </p>
            </div>
          )}
        </div>
      </div>
        <QuickNavigation currentChat="magazine" />
      </div>

      <div className="mt-8 text-xs text-gray-400 font-bold">Powered By: Passant Sayed</div>
    </div>
  );
}
