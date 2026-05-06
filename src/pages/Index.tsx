import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LogOut, Loader2, MessageCircle, BarChart3, TrendingUp, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, logout } from "@/hooks/useAuth";
import { AskMeChat } from "@/components/chat/AskMeChat";
import { InlineFeedbackReplies } from "@/components/chat/FeedbackRepliesNotification";
import { QuickNavigation } from "@/components/chat/QuickNavigation";

import { supabase } from "@/integrations/supabase/client";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { AgentSelectionPage } from "@/components/agent/AgentSelectionPage";
import { TestContainer } from "@/components/agent/TestContainer";
import { ViewEvaluation } from "@/components/agent/ViewEvaluation";
import { ChatControlPanel } from "@/components/admin/ChatControlPanel";
import { DailyUpdatesControlPanel } from "@/components/admin/DailyUpdatesControlPanel";
import { ZoneChatControlPanel } from "@/components/admin/ZoneChatControlPanel";
import { AdminLayout } from "@/components/layout/AdminLayout";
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

interface Stats {
  totalChats: number;
  todayMessages: number;
  knowledgeItems: number;
}

export default function Index() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isLoading, isAdmin, isQuality, isLeader, isLoggedIn } = useAuth();
  const [stats, setStats] = useState<Stats>({ totalChats: 0, todayMessages: 0, knowledgeItems: 0 });
  const [loadingStats, setLoadingStats] = useState(true);
  const [clearing, setClearing] = useState(false);
  const initialView = searchParams.get("view") === "chat" ? "chat" : "selection";
  const [agentView, setAgentView] = useState<"selection" | "chat" | "test" | "evaluation">(initialView as any);
  const [pendingQuestion, setPendingQuestion] = useState<{ id: string; text: string } | null>(null);
  const [testAvailable, setTestAvailable] = useState<boolean | null>(null);
  const [testMessage, setTestMessage] = useState("");
  const [chatAvailable, setChatAvailable] = useState<boolean | null>(null);
  const [chatDisabledMessage, setChatDisabledMessage] = useState("");
  const [magazineAvailable, setMagazineAvailable] = useState<boolean | null>(null);
  const [magazineMessage, setMagazineMessage] = useState("");
  const [magazineTopicVisible, setMagazineTopicVisible] = useState<boolean | null>(null);
  const [zoneChatAvailable, setZoneChatAvailable] = useState<boolean | null>(null);
  const [zoneChatMessage, setZoneChatMessage] = useState("");

  // Check test & chat availability for employees + realtime + polling
  useEffect(() => {
    if (!isAdmin && isLoggedIn) {
      checkTestAvailability();
      checkChatAvailability();
      checkMagazineAvailability();
      checkMagazineVisibility();
      checkZoneChatAvailability();

      const pollInterval = setInterval(() => {
        if (document.visibilityState === "visible") {
          checkTestAvailability();
          checkChatAvailability();
          checkMagazineAvailability();
          checkMagazineVisibility();
          checkZoneChatAvailability();
        }
      }, 30000);

      // Listen for realtime changes to chat_enabled setting
      const chatChannel = supabase
        .channel('chat-availability')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'app_settings',
            filter: 'key=eq.chat_enabled',
          },
          () => { checkChatAvailability(); }
        )
        .subscribe();

      // Listen for realtime changes to test_config setting
      const testChannel = supabase
        .channel('test-availability-selection')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'app_settings',
            filter: 'key=eq.test_config',
          },
          () => { checkTestAvailability(); }
        )
        .subscribe();

      const magVisChannel = supabase
        .channel('magazine-visibility')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.magazine_topic_visible' },
          () => { checkMagazineVisibility(); }
        )
        .subscribe();

      const magChannel = supabase
        .channel('magazine-availability')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.magazine_enabled' },
          () => { checkMagazineAvailability(); }
        )
        .subscribe();

      const zoneChatChannel = supabase
        .channel('zone-chat-availability')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.zone_chat_enabled' },
          () => { checkZoneChatAvailability(); }
        )
        .subscribe();

      return () => {
        clearInterval(pollInterval);
        supabase.removeChannel(chatChannel);
        supabase.removeChannel(testChannel);
        supabase.removeChannel(magChannel);
        supabase.removeChannel(magVisChannel);
        supabase.removeChannel(zoneChatChannel);
      };
    }
  }, [isAdmin, isLoggedIn]);

  const checkTestAvailability = async () => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "test_config")
        .single();

      if (error) throw error;
      const config = data?.value as any;
      if (!config) { setTestAvailable(prev => { if (prev === false) setTestMessage(""); return true; }); return; }

      if (!config.enabled) {
        const msg = config.reason || "The test is currently closed by admin. Please try again later.";
        setTestAvailable(prev => {
          if (prev === true) {
            // Was available, now disabled — kick user
            setAgentView(v => v === "test" ? "selection" : v);
            toast.error("تم إغلاق الاختبار من قبل الإدارة");
          }
          return false;
        });
        setTestMessage(msg);
        return;
      }

      if (config.schedule_enabled && config.schedule_start && config.schedule_end) {
        const now = new Date();
        const start = new Date(config.schedule_start);
        const end = new Date(config.schedule_end);
        if (now < start || now > end) {
          const msg = `The test is scheduled from ${start.toLocaleString("en-US")} to ${end.toLocaleString("en-US")}. Please come back at the scheduled time.`;
          setTestAvailable(false);
          setTestMessage(msg);
          return;
        }
      }

      setTestAvailable(true);
      setTestMessage("");
    } catch {
      setTestAvailable(true);
    }
  };

  const checkChatAvailability = async () => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "chat_enabled")
        .single();

      if (error) throw error;
      const config = data?.value as any;
      if (!config || config === true) {
        setChatAvailable(true);
        setChatDisabledMessage("");
        return;
      }
      if (typeof config === "object") {
        if (config.enabled === false) {
          const reason = config.reason || "الشات مغلق حالياً من قبل الإدارة. حاول مرة أخرى لاحقاً.";
          setChatAvailable(prev => {
            if (prev === true) {
              setAgentView(v => v === "chat" ? "selection" : v);
              toast.error(reason);
            }
            return false;
          });
          setChatDisabledMessage(reason);
          return;
        }
      }
      setChatAvailable(true);
      setChatDisabledMessage("");
    } catch {
      setChatAvailable(true);
    }
  };

  const checkMagazineAvailability = async () => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "magazine_enabled")
        .single();
      if (error) throw error;
      const config = data?.value as any;
      if (!config || config === true) {
        setMagazineAvailable(true);
        setMagazineMessage("");
        return;
      }
      if (typeof config === "object" && config.enabled === false) {
        setMagazineAvailable(false);
        setMagazineMessage(config.reason || "المجلة مغلقة حالياً من قبل الإدارة.");
        return;
      }
      setMagazineAvailable(true);
      setMagazineMessage("");
    } catch {
      setMagazineAvailable(true);
    }
  };

  const checkZoneChatAvailability = async () => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "zone_chat_enabled")
        .single();
      if (error) throw error;
      const config = data?.value as any;
      if (!config || config === true) {
        setZoneChatAvailable(true);
        setZoneChatMessage("");
        return;
      }
      if (typeof config === "object" && config.enabled === false) {
        setZoneChatAvailable(false);
        setZoneChatMessage(config.reason || "شات الزون مغلق حالياً من قبل الإدارة.");
        return;
      }
      setZoneChatAvailable(true);
      setZoneChatMessage("");
    } catch {
      setZoneChatAvailable(true);
    }
  };

  const checkMagazineVisibility = async () => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "magazine_topic_visible")
        .single();
      if (error) throw error;
      const val = data?.value;
      // value can be: true, false, or {visible: bool}
      const isVisible = val === true || (typeof val === "object" && val !== null && (val as Record<string, unknown>).visible === true);
      setMagazineTopicVisible(isVisible);
    } catch {
      setMagazineTopicVisible(true);
    }
  };

  useEffect(() => {
    if (!isLoading && !isLoggedIn && window.location.pathname !== "/auth") {
      navigate("/auth", { replace: true });
    }
  }, [isLoading, isLoggedIn, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchStats();
      const onFocus = () => { fetchStats(); };
      window.addEventListener("focus", onFocus);
      return () => window.removeEventListener("focus", onFocus);
    }
  }, [isAdmin]);

  const fetchStats = async () => {
    setLoadingStats(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getStats" },
      });
      if (error) throw error;
      setStats({
        totalChats: data.totalChats || 0,
        todayMessages: data.todayMessages || 0,
        knowledgeItems: data.knowledgeItems || 0,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    } finally {
      setLoadingStats(false);
    }
  };

  const clearAllData = async () => {
    setClearing(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "clearAllData" },
      });
      if (error) throw error;
      if (data?.success) {
        toast.success("تم مسح جميع البيانات بنجاح");
        fetchStats();
      }
    } catch (error) {
      console.error("Error clearing data:", error);
      toast.error("حدث خطأ أثناء مسح البيانات");
    } finally {
      setClearing(false);
    }
  };

  const refreshData = () => {
    fetchStats();
  };


  if (isLoading) {
    return (
      <div className="min-h-screen bg-main-gradient flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isLoggedIn || !user) {
    return (
      <div className="min-h-screen bg-main-gradient flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Employee view
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-main-gradient flex flex-col" dir="rtl">
        <div className="glass border-b border-border/50 sticky top-0 z-10">
          <div className="max-w-7xl mx-auto px-4 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">🛒</span>
              <span className="text-xs text-primary font-semibold">
                {user.name}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="gap-1 text-muted-foreground hover:text-foreground h-7 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </Button>
          </div>
        </div>

       {agentView === "selection" && (
          <div className="animate-fade-in">
            <AgentSelectionPage
              userName={user.name}
              chatAvailable={chatAvailable !== false}
              testAvailable={testAvailable !== false}
              testMessage={testMessage}
              magazineAvailable={magazineAvailable !== false}
              magazineMessage={magazineMessage}
              magazineTopicVisible={magazineTopicVisible === true}
              zoneChatAvailable={zoneChatAvailable !== false}
              zoneChatMessage={zoneChatMessage}
              isQuality={isQuality}
              isLeader={isLeader}
              onSelectChat={() => {
                if (chatAvailable === false) {
                  toast.error(chatDisabledMessage || "الشات مغلق حالياً. حاول مرة أخرى لاحقاً.");
                  return;
                }
                setAgentView("chat");
              }}
              onSelectTests={() => {
                if (testAvailable === false) {
                  toast.error(testMessage || "The test is currently unavailable.");
                  return;
                }
                setAgentView("test");
              }}
              onSelectEvaluation={() => setAgentView("evaluation")}
            />
          </div>
        )}

        {agentView === "chat" && (
          <div className="flex-1 w-full flex animate-fade-in min-h-0 pr-[3cm]" dir="rtl">
            {/* Chat Area - flush edges */}
            <div className="flex-1 min-w-0" style={{ height: "calc(100vh - 52px)" }}>
              <AskMeChat
                employeeId={user.username}
                employeeName={user.name}
                externalQuestion={pendingQuestion?.text ?? null}
                externalQuestionId={pendingQuestion?.id ?? null}
                onExternalQuestionHandled={() => setPendingQuestion(null)}
                onChatDisabled={(reason) => {
                  setChatAvailable(false);
                  setChatDisabledMessage(reason);
                  setAgentView("selection");
                  toast.error(reason || "تم إغلاق الشات من قبل الإدارة");
                }}
              />
            </div>
            {/* Quick Navigation Sidebar - far left */}
            <div className="hidden lg:flex flex-col w-48 flex-shrink-0 gap-2 pt-1 px-1">
              <InlineFeedbackReplies />
              <QuickNavigation
                currentChat="chatbot"
                onBackToSelection={() => setAgentView("selection")}
                zoneChatAvailable={zoneChatAvailable !== false}
                magazineVisible={magazineTopicVisible === true}
              />
            </div>
          </div>
        )}

        {agentView === "test" && (
          <div className="animate-fade-in flex-1 flex flex-col">
            <TestContainer 
              onBack={() => setAgentView("selection")} 
              onTestDisabled={(reason) => {
                setTestAvailable(false);
                setTestMessage(reason);
                setAgentView("selection");
                toast.error(reason || "تم إغلاق الاختبار من قبل الإدارة");
              }}
            />
          </div>
        )}

        {agentView === "evaluation" && (
          <div className="animate-fade-in flex-1 flex flex-col">
            <ViewEvaluation onBack={() => setAgentView("selection")} />
          </div>
        )}
      </div>
    );
  }

  // Admin view
  const clearAllButton = (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="destructive"
          size="sm"
          className="gap-2"
          disabled={clearing}
        >
          {clearing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="h-4 w-4" />
          )}
          Clear All Data
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent dir="rtl">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            تأكيد مسح البيانات
          </AlertDialogTitle>
          <AlertDialogDescription>
            هل أنت متأكد من مسح جميع سجل الأسئلة والإجابات؟ لا يمكن التراجع عن هذا الإجراء.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row-reverse gap-2">
          <AlertDialogCancel>إلغاء</AlertDialogCancel>
          <AlertDialogAction
            onClick={clearAllData}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            نعم، مسح الكل
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return (
    <AdminLayout userName={user.name} onRefresh={refreshData} headerExtra={clearAllButton}>
      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 stagger-fade-in">
        <div className="bg-gradient-to-br from-primary/80 to-primary rounded-xl p-5 shadow-card hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group cursor-default border border-primary/20">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 backdrop-blur-sm rounded-xl group-hover:bg-white/30 transition-colors">
              <MessageCircle className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-3xl font-bold text-white animate-count-up">
                {loadingStats ? <Loader2 className="h-6 w-6 animate-spin text-white/70" /> : stats.totalChats}
              </p>
              <p className="text-sm text-white/80">Total Conversations</p>
            </div>
          </div>
        </div>
        
        <div className="bg-gradient-to-br from-amber-500/80 to-amber-600 rounded-xl p-5 shadow-card hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group cursor-default border border-amber-400/20">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 backdrop-blur-sm rounded-xl group-hover:bg-white/30 transition-colors">
              <TrendingUp className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-3xl font-bold text-white animate-count-up">
                {loadingStats ? <Loader2 className="h-6 w-6 animate-spin text-white/70" /> : stats.todayMessages}
              </p>
              <p className="text-sm text-white/80">Today's Messages</p>
            </div>
          </div>
        </div>
        
        <div className="bg-gradient-to-br from-violet-500/80 to-violet-600 rounded-xl p-5 shadow-card hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group cursor-default border border-violet-400/20">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 backdrop-blur-sm rounded-xl group-hover:bg-white/30 transition-colors">
              <BarChart3 className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">Admin</p>
              <p className="text-sm text-white/80">Access Level</p>
            </div>
          </div>
        </div>
      </div>

      {/* Access Control Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <div className="bg-card rounded-xl shadow-card border border-border/50 overflow-hidden">
          <ChatControlPanel />
        </div>
        <div className="bg-card rounded-xl shadow-card border border-border/50 overflow-hidden">
          <DailyUpdatesControlPanel />
        </div>
        <div className="bg-card rounded-xl shadow-card border border-border/50 overflow-hidden">
          <ZoneChatControlPanel />
        </div>
      </div>


      {/* Chat Section */}
      <div className="bg-card rounded-xl shadow-card border border-border/50 overflow-hidden">
        <div className="p-4 h-[600px]" dir="rtl">
          <AskMeChat
            employeeId={user.username}
            employeeName={user.name}
            externalQuestion={pendingQuestion?.text ?? null}
            externalQuestionId={pendingQuestion?.id ?? null}
            onExternalQuestionHandled={() => setPendingQuestion(null)}
          />
        </div>
      </div>
    </AdminLayout>
  );
}
