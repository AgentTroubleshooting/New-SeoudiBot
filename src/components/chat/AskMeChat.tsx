import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Send, Loader2, MessageCircle, Sparkles, RotateCcw, Mic, MicOff, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { MessageFeedback } from "./MessageFeedback";

import { useVoiceInput } from "@/hooks/useVoiceInput";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  relatedQuestions?: string[];
}

interface FaqCategory {
  category_key: string;
  label: string;
  questions: string[];
}

interface AskMeChatProps {
  employeeId?: string;
  employeeName?: string;
  onChatDisabled?: (reason: string) => void;
  externalQuestion?: string | null;
  externalQuestionId?: string | null;
  onExternalQuestionHandled?: () => void;
}

import { formatMessage } from "@/lib/formatMessage";

export function AskMeChat({ employeeId, employeeName, onChatDisabled, externalQuestion, externalQuestionId, onExternalQuestionHandled }: AskMeChatProps) {
  // feedbackReplies hook removed — now inline in empty chat area
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [faqCategories, setFaqCategories] = useState<FaqCategory[]>([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleVoiceResult = useCallback((text: string) => {
    setInput(text);
  }, []);

  const { isListening, isSupported: voiceSupported, toggleListening } = useVoiceInput({
    onResult: handleVoiceResult,
    lang: "ar-SA",
  });

  // Fetch FAQ categories for autocomplete & smart suggestions
  useEffect(() => {
    const fetchFaqs = async () => {
      try {
        const { data, error } = await supabase
          .from("faq_categories")
          .select("category_key, label, questions")
          .eq("is_active", true)
          .order("sort_order", { ascending: true });
        if (error) throw error;
        setFaqCategories((data || []).map((d: any) => ({
          category_key: d.category_key,
          label: d.label,
          questions: Array.isArray(d.questions) ? d.questions : JSON.parse(d.questions || "[]"),
        })));
      } catch (e) {
        console.error("Failed to load FAQ for autocomplete:", e);
      }
    };
    fetchFaqs();
  }, []);

  // Arabic text normalization: unify hamza, tashkeel, ta-marbuta, alef-maqsura
  const normalizeArabic = useCallback((text: string): string => {
    return text
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670]/g, '') // remove tashkeel
      .replace(/[إأآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .toLowerCase()
      .trim();
  }, []);

  // Simple fuzzy match: check if characters of query appear in order in target, or Levenshtein-like similarity
  const fuzzyMatch = useCallback((query: string, target: string): boolean => {
    const nq = normalizeArabic(query);
    const nt = normalizeArabic(target);
    
    // Direct normalized include
    if (nt.includes(nq)) return true;
    
    // Check each word of query against target words with typo tolerance
    const qWords = nq.split(/\s+/).filter(w => w.length > 1);
    if (qWords.length === 0) return false;
    
    const tWords = nt.split(/\s+/);
    
    return qWords.some(qw => 
      tWords.some(tw => {
        if (tw.includes(qw) || qw.includes(tw)) return true;
        // Allow 1 character difference for words >= 3 chars (handles typos like مسك/سمك)
        if (qw.length >= 3 && tw.length >= 3) {
          const maxLen = Math.max(qw.length, tw.length);
          let dist = 0;
          // Simple edit distance check (transposition + substitution)
          if (Math.abs(qw.length - tw.length) <= 1) {
            // Check sorted characters match (catches transpositions like مسك↔سمك)
            const sortedQ = [...qw].sort().join('');
            const sortedT = [...tw].sort().join('');
            if (sortedQ === sortedT) return true;
            // Character-level diff
            for (let i = 0; i < maxLen; i++) {
              if (qw[i] !== tw[i]) dist++;
            }
            return dist <= 1;
          }
        }
        return false;
      })
    );
  }, [normalizeArabic]);

  // All questions flattened for autocomplete
  const allQuestions = useMemo(() =>
    faqCategories.flatMap(c => c.questions),
    [faqCategories]
  );

  // Autocomplete suggestions based on input (with normalization + fuzzy)
  const autocompleteSuggestions = useMemo(() => {
    if (!input.trim() || input.trim().length < 2) return [];
    return allQuestions
      .filter(question => fuzzyMatch(input.trim(), question))
      .slice(0, 5);
  }, [input, allQuestions, fuzzyMatch]);

  // Common Arabic stop words to ignore in matching
  const stopWords = useMemo(() => new Set([
    'في', 'من', 'على', 'ايه', 'اي', 'هل', 'ما', 'مع', 'عن', 'الي', 'الى',
    'دي', 'ده', 'دا', 'كل', 'يا', 'لو', 'مش', 'لا', 'هو', 'هي', 'اللي',
    'بس', 'كده', 'ازاي', 'فين', 'ليه', 'امتى', 'بتاع', 'بتاعت', 'عايز',
    'عايزه', 'ممكن', 'طب', 'كام', 'وايه', 'يعني', 'انا', 'انت', 'احنا',
  ]), []);

  // Find related questions from same category based on user question (scored)
  const findRelatedQuestions = useCallback((userQuestion: string): string[] => {
    const nq = normalizeArabic(userQuestion);
    const qWords = nq.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
    if (qWords.length === 0) return [];

    let bestScore = 0;
    let bestCat: typeof faqCategories[0] | null = null;

    for (const cat of faqCategories) {
      let score = 0;
      const nLabel = normalizeArabic(cat.label);

      // Strong match: label fuzzy match
      if (fuzzyMatch(userQuestion, cat.label)) score += 5;

      // Strong match: exact question match
      if (cat.questions.some(cq => fuzzyMatch(userQuestion, cq))) score += 4;

      // Keyword matching (only meaningful words)
      for (const w of qWords) {
        if (nLabel.includes(w)) score += 3;
        const qMatches = cat.questions.filter(cq => normalizeArabic(cq).includes(w)).length;
        score += qMatches * 1.5;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCat = cat;
      }
    }

    // Require minimum score to avoid random matches
    if (bestScore < 3 || !bestCat) return [];

    return bestCat.questions
      .filter(cq => cq !== userQuestion)
      .slice(0, 3);
  }, [faqCategories, fuzzyMatch, normalizeArabic, stopWords]);

  // Copy handler
  const handleCopy = useCallback((messageId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(messageId);
    toast.success("تم نسخ الرد");
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  const sessionStorageKey = `askme_session_id_${employeeId ?? "guest"}`;

  // Stable callback ref for onChatDisabled
  const onChatDisabledRef = useRef(onChatDisabled);
  useEffect(() => { onChatDisabledRef.current = onChatDisabled; }, [onChatDisabled]);

  // Check chat availability before sending and periodically
  const checkChatStillAvailable = useCallback(async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "chat_enabled")
        .single();
      if (error) return true;
      const config = data?.value as any;
      if (!config || config === true) return true;
      if (typeof config === "object" && config.enabled === false) {
        onChatDisabledRef.current?.(config.reason || "الشات مغلق حالياً من قبل الإدارة.");
        return false;
      }
      return true;
    } catch {
      return true;
    }
  }, []);

  // Poll chat availability every 30s (fallback) + realtime subscription
  useEffect(() => {
    checkChatStillAvailable();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        checkChatStillAvailable();
      }
    }, 30000);

    const channel = supabase
      .channel('chat-avail-in-chat')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.chat_enabled' },
        () => { checkChatStillAvailable(); }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [checkChatStillAvailable]);

  // Persist sessionId so the assistant keeps memory even after refresh
  useEffect(() => {
    const saved = localStorage.getItem(sessionStorageKey);
    if (saved && !sessionId) setSessionId(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStorageKey]);

  useEffect(() => {
    if (sessionId) localStorage.setItem(sessionStorageKey, sessionId);
  }, [sessionId, sessionStorageKey]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (messageText: string) => {
    if (!messageText.trim() || isLoading) return;

    // Check if chat is still available before sending
    const available = await checkChatStillAvailable();
    if (!available) return;

    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: messageText };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setShowAutocomplete(false);
    setIsLoading(true);

    try {
      const { data, error } = await secureInvoke("ask-ai", {
        body: {
          question: messageText,
          sessionId,
          employeeId: null,
          employeeName,
          employeeCode: employeeId,
        },
      });

      if (error) throw error;

      if (data.error) {
        if (data.error.includes("حد الاستخدام") || data.error.includes("رصيد")) {
          toast.error(data.error);
        }
        throw new Error(data.error);
      }

      if (data?.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
      }

      const related = findRelatedQuestions(messageText);
      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.answer,
        relatedQuestions: related.length > 0 ? related : undefined,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      console.error("Error sending message:", error);
      const errorMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "عذراً، حدث خطأ. حاول مرة أخرى.",
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  // Handle external question from FAQ sidebar
  const sendMessageRef = useRef(sendMessage);
  useEffect(() => { sendMessageRef.current = sendMessage; });

  useEffect(() => {
    if (externalQuestionId && externalQuestion) {
      sendMessageRef.current(externalQuestion);
      onExternalQuestionHandled?.();
    }
  }, [externalQuestionId, externalQuestion, onExternalQuestionHandled]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const startNewConversation = () => {
    setMessages([]);
    setSessionId(null);
    localStorage.removeItem(sessionStorageKey);
    toast.success("تم بدء محادثة جديدة");
    inputRef.current?.focus();
  };

  return (
    <div className="flex flex-col h-full w-full rounded-2xl overflow-hidden shadow-xl border border-gray-200" dir="rtl">
      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-h-0 bg-gradient-to-b from-white to-gray-50/50">
        {/* Modern Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-4 flex items-center justify-between relative overflow-hidden">
          {/* Background Pattern */}
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-0 left-0 w-32 h-32 bg-white rounded-full -translate-x-16 -translate-y-16" />
            <div className="absolute bottom-0 right-0 w-24 h-24 bg-white rounded-full translate-x-12 translate-y-12" />
          </div>
          
          <div className="flex items-center gap-3 relative z-10">
            <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl">
              <Sparkles className="h-5 w-5 text-white" strokeWidth={2} />
            </div>
            <div>
              <h1 className="font-bold text-base text-white tracking-wide">سعودي سوبر ماركت</h1>
              <p className="text-xs text-white/80 flex items-center gap-1">
                <span className="inline-block w-2 h-2 bg-green-300 rounded-full animate-pulse" />
                {employeeName ? `مساعدك الذكي متصل • أهلاً ${employeeName}` : "مساعدك الذكي متصل"}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 relative z-10">
            {messages.length > 0 && (
              <Button
                onClick={startNewConversation}
                variant="ghost"
                size="sm"
                className="h-8 px-3 bg-white/20 hover:bg-white/30 text-white border-0 text-xs gap-1.5"
                title="محادثة جديدة"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">محادثة جديدة</span>
              </Button>
            )}
          </div>
        </div>


        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="text-center py-12">
              <div className="inline-flex items-center justify-center p-5 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl mb-5 border border-emerald-200">
                <MessageCircle className="h-12 w-12 text-emerald-600" strokeWidth={1.5} />
              </div>
              <h3 className="text-2xl font-bold text-gray-800 mb-2">
                {employeeName ? `أهلاً بيك ${employeeName}! 👋` : "أهلاً بيك! 👋"}
              </h3>
              <p className="text-gray-500 text-sm leading-relaxed max-w-sm mx-auto">
                أنا مساعدك الذكي، اسألني أي سؤال عن سعودي سوبر ماركت
              </p>
            </div>
          ) : (
            <>
              {messages.map((message, index) => {
                // Find the previous user message for feedback context
                const previousUserMessage = message.role === "assistant" 
                  ? [...messages].slice(0, index).reverse().find(m => m.role === "user")?.content || ""
                  : "";
                
                return (
                  <div key={message.id}>
                    <div
                      className={cn(
                        "flex animate-in fade-in-0 slide-in-from-bottom-3 duration-300",
                        message.role === "user" ? "justify-start" : "justify-end"
                      )}
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <div
                        className={cn(
                          "max-w-[85%] px-4 py-3 relative shadow-sm",
                          message.role === "user"
                            ? "bg-gradient-to-br from-emerald-600 to-emerald-500 text-white rounded-2xl rounded-br-md"
                            : "bg-white text-gray-700 border border-gray-200 rounded-2xl rounded-bl-md min-w-[60%]"
                        )}
                      >
                        <div 
                          className="whitespace-pre-wrap text-sm leading-relaxed"
                          dangerouslySetInnerHTML={{
                            __html: message.role === "assistant" 
                              ? formatMessage(message.content)
                              : message.content
                          }}
                        />
                        {message.role === "assistant" && (
                          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-100">
                            <button
                              onClick={() => handleCopy(message.id, message.content)}
                              className="flex items-center gap-1 text-xs text-gray-400 hover:text-emerald-600 transition-colors"
                            >
                              {copiedId === message.id ? (
                                <><Check className="h-3.5 w-3.5 text-emerald-500" /><span className="text-emerald-500">تم النسخ</span></>
                              ) : (
                                <><Copy className="h-3.5 w-3.5" /><span>نسخ الرد</span></>
                              )}
                            </button>
                            <MessageFeedback
                              messageId={message.id}
                              question={previousUserMessage}
                              answer={message.content}
                              sessionId={sessionId}
                              employeeId={employeeId}
                              employeeName={employeeName}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Related questions suggestions */}
                    {message.role === "assistant" && message.relatedQuestions && message.relatedQuestions.length > 0 && (
                      <div className="flex justify-end mt-3 mb-3 mr-3">
                        <div className="max-w-[85%] flex flex-wrap gap-1.5">
                          {message.relatedQuestions.map((rq, rqIdx) => (
                            <button
                              key={rqIdx}
                              onClick={() => sendMessage(rq)}
                              className="text-xs px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors truncate max-w-[200px]"
                              title={rq}
                            >
                              {rq}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {isLoading && (
                <div className="flex justify-end animate-in fade-in-0 duration-300">
                  <div className="bg-white border border-gray-200 rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                    <div className="flex items-center gap-2 text-gray-500">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                        <span className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                      <span className="text-sm">جاري التفكير</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Autocomplete dropdown */}
        {showAutocomplete && autocompleteSuggestions.length > 0 && (
          <div className="px-4 pb-1 bg-white border-t border-gray-100">
            <div className="bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden max-h-40 overflow-y-auto">
              {autocompleteSuggestions.map((suggestion, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setInput(suggestion);
                    setShowAutocomplete(false);
                    sendMessage(suggestion);
                  }}
                  className="w-full text-right px-4 py-2.5 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors border-b border-gray-50 last:border-0"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input Area */}
        <form onSubmit={handleSubmit} className="p-4 bg-white border-t border-gray-100">
          <div className="flex gap-2 items-center">
            <Button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="h-11 w-11 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-lg shadow-emerald-500/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none flex-shrink-0"
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5 rotate-180" strokeWidth={2} />
              )}
            </Button>
            {voiceSupported && (
              <Button
                type="button"
                onClick={toggleListening}
                disabled={isLoading}
                className={cn(
                  "h-11 w-11 rounded-xl flex-shrink-0 transition-all",
                  isListening
                    ? "bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/30 animate-pulse"
                    : "bg-gray-100 hover:bg-gray-200 text-gray-600"
                )}
              >
                {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </Button>
            )}
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setShowAutocomplete(e.target.value.trim().length >= 2);
              }}
              onFocus={() => setShowAutocomplete(input.trim().length >= 2)}
              onBlur={() => setTimeout(() => setShowAutocomplete(false), 200)}
              placeholder={isListening ? "🎤 جاري الاستماع..." : "اكتب سؤالك هنا..."}
              disabled={isLoading}
              className="flex-1 px-5 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all text-sm disabled:opacity-50 text-right text-gray-700 placeholder:text-gray-400"
            />
          </div>
          <div className="text-right mt-2">
            <span className="text-[10px] text-gray-400">Powered By: Passant Sayed</span>
          </div>
        </form>
      </div>
    </div>
  );
}
