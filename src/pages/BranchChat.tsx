import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Send, Bot, Loader2, MapPin, Search } from "lucide-react";
import { QuickNavigation } from "@/components/chat/QuickNavigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatMessage } from "@/lib/formatMessage";
import { secureInvoke } from "@/lib/secureInvoke";
import { useAuth } from "@/hooks/useAuth";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface BranchRegionRow {
  branch: string;
  region: string;
  neighborhood: string;
  search_text_normalized: string | null;
}

export default function BranchChat() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading, isLoggedIn } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [featureBlocked, setFeatureBlocked] = useState(false);

  // Autocomplete state
  const [branchData, setBranchData] = useState<BranchRegionRow[]>([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);

  // Feedback state
  const [feedbackMsgIdx, setFeedbackMsgIdx] = useState<number | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<Set<number>>(new Set());

  // Force login - redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      toast.error("لازم تسجل دخول الأول عشان تستخدم شات الفروع");
      navigate("/auth");
    }
  }, [authLoading, isLoggedIn, navigate]);

  // Check zone chat availability
  useEffect(() => {
    const check = async () => {
      try {
        const { data, error } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "zone_chat_enabled")
          .single();
        if (error) return;
        const config = data?.value as any;
        if (typeof config === "object" && config.enabled === false) {
          setFeatureBlocked(true);
          toast.error(config.reason || "شات الزون مغلق حالياً من قبل الإدارة.");
          navigate("/");
        }
      } catch {}
    };
    if (isLoggedIn) check();

    const channel = supabase
      .channel('zone-chat-branch-page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.zone_chat_enabled' }, () => check())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [isLoggedIn, navigate]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Load branch data for autocomplete
  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const { data } = await supabase
          .from("branch_regions")
          .select("branch, region, neighborhood, search_text_normalized")
          .limit(1000);
        if (data) setBranchData(data as BranchRegionRow[]);
      } catch (e) {
        console.error("Failed to load branch data for autocomplete:", e);
      }
    };
    fetchBranches();
  }, []);

  const normalizeArabic = useCallback((text: string): string => {
    return text
      .replace(/[إأآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ء/g, "")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/\s+/g, " ")
      .toLowerCase()
      .trim();
  }, []);

  // Generate smart suggestions from branch data
  const autocompleteSuggestions = useMemo(() => {
    const trimmed = input.trim();
    if (trimmed.length < 2) return [];
    const normalized = normalizeArabic(trimmed);
    if (normalized.length < 2) return [];

    const seen = new Set<string>();
    const suggestions: string[] = [];

    for (const row of branchData) {
      const nh = row.neighborhood || "";
      const nhNorm = normalizeArabic(nh);
      if (nhNorm.includes(normalized) && !seen.has(nhNorm)) {
        seen.add(nhNorm);
        suggestions.push(nh);
      }
      if (suggestions.length >= 8) break;
    }

    return suggestions;
  }, [input, branchData, normalizeArabic]);

  const sendMessage = async (overrideQuestion?: string) => {
    const q = (overrideQuestion || input).trim();
    if (!q || chatLoading) return;

    setInput("");
    setShowAutocomplete(false);
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setChatLoading(true);

    if (authLoading) return;
    if (!isLoggedIn) {
      toast.error("الجلسة انتهت، سجلي دخول تاني");
      navigate("/auth");
      setChatLoading(false);
      return;
    }

    const agentName = user?.name || null;
    const agentUsername = user?.username || null;

    try {
      const { data, error } = await secureInvoke("branch-chat", {
        body: {
          question: q,
          session_id: sessionIdRef.current,
          employee_name: agentName,
          employee_code: agentUsername,
        },
      });
      if (error) throw error;
      const answer = data?.answer || data?.error || "حدث خطأ";
      if (data?.session_id && !sessionIdRef.current) {
        sessionIdRef.current = data.session_id;
      }
      setMessages((prev) => [...prev, { role: "assistant", content: answer }]);
    } catch {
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
    const assistantMsg = messages[idx];
    const userMsg = messages[idx - 1];
    if (!assistantMsg || !userMsg) return;

    setFeedbackSubmitting(true);
    try {
      if (!isLoggedIn) {
        toast.error("الجلسة انتهت، سجلي دخول تاني");
        navigate("/auth");
        return;
      }

      const agentName = user?.name || null;
      const agentUsername = user?.username || null;

      await supabase.from("branch_chat_feedback").insert({
        session_id: sessionIdRef.current,
        question: userMsg.content,
        answer: assistantMsg.content,
        user_note: feedbackNote.trim() || null,
        employee_name: agentName,
        employee_code: agentUsername,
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50/30 to-gray-100 flex flex-col items-center p-4 md:p-6" dir="rtl">
      <div className="w-full max-w-5xl mb-4">
        <Button variant="ghost" onClick={() => navigate("/")} className="gap-2 text-muted-foreground hover:text-foreground">
          <ArrowRight className="h-4 w-4" /> العودة للصفحة الرئيسية
        </Button>
      </div>

      <div className="w-full max-w-5xl flex gap-4">
        <div className="flex-1 min-w-0">
        <div className="bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden flex flex-col min-h-[32rem] h-[calc(100vh-140px)]">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-500 px-5 py-4 flex items-center gap-3 shrink-0">
            <div className="bg-white/20 rounded-full p-2">
              <MapPin className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-white font-bold text-sm">Zone Sheet Chatbot</h3>
              <p className="text-amber-200 text-xs font-bold mt-0.5 animate-pulse">⚠️ برجاء كتابة اسم الحي أو الشارع فقط</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
                <Bot className="h-10 w-10" />
                <p className="text-sm">اسألني عن أي شارع أو حي!</p>
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i}>
                <div className="flex">
                  <div
                    className={`${msg.role === "user" ? "w-fit max-w-[70%] ml-auto" : "w-fit max-w-[85%] ml-auto mr-8 md:mr-20"} rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-gradient-to-r from-blue-600 to-indigo-500 text-white rounded-tr-sm"
                        : "bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200/60 text-gray-800 rounded-tl-sm shadow-md"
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
                {/* Feedback */}
                {msg.role === "assistant" && i > 0 && (
                  <div className="flex mt-1">
                    <div className="w-fit max-w-[85%] ml-auto mr-8 md:mr-20">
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
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] text-gray-400">هل الإجابة مفيدة؟</span>
                          <button className="text-[10px] text-green-600 hover:underline font-medium" onClick={() => toast.success("شكراً على تقييمك! 👍")}>
                            نعم 👍
                          </button>
                          <button className="text-[10px] text-red-500 hover:underline font-medium" onClick={() => handleFeedbackNo(i)}>
                            لا 👎
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {chatLoading && (
              <div className="flex">
                <div className="ml-auto mr-8 md:mr-20 bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Autocomplete dropdown */}
          {showAutocomplete && autocompleteSuggestions.length > 0 && (
            <div className="px-4 pb-1 bg-white border-t border-gray-100">
              <div className="bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden max-h-40 overflow-y-auto">
                {autocompleteSuggestions.map((suggestion, idx) => (
                  <button
                    key={idx}
                    className="w-full text-right px-3 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 transition-colors flex items-center gap-2 border-b border-gray-50 last:border-0"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setInput(suggestion);
                      setShowAutocomplete(false);
                      sendMessage(suggestion);
                    }}
                  >
                    <Search className="h-3 w-3 text-gray-400 flex-shrink-0" />
                    <span>{suggestion}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-gray-100 p-3 bg-white shrink-0">
            <form
              onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
              className="flex gap-2"
            >
              <Input
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setShowAutocomplete(e.target.value.trim().length >= 2);
                }}
                onFocus={() => setShowAutocomplete(input.trim().length >= 2)}
                onBlur={() => setTimeout(() => setShowAutocomplete(false), 200)}
                placeholder={authLoading ? "جاري تجهيز الجلسة..." : "اسأل عن فرع أو منطقة..."}
                disabled={chatLoading || authLoading || !isLoggedIn}
                className="flex-1 text-sm"
                dir="rtl"
              />
              <Button type="submit" disabled={chatLoading || authLoading || !isLoggedIn || !input.trim()} size="icon" className="bg-blue-600 hover:bg-blue-700">
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
        </div>
        <QuickNavigation currentChat="zone" />
      </div>
    </div>
  );
}
