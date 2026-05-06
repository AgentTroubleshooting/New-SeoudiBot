import { MessageCircle, ClipboardList, BarChart3, MessageCircleOff, Lock, BookOpen, BookX, Download, Megaphone, MapPin, MapPinOff, Search, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface AgentSelectionPageProps {
  userName: string;
  onSelectChat: () => void;
  onSelectTests: () => void;
  onSelectEvaluation: () => void;
  chatAvailable?: boolean;
  testAvailable?: boolean;
  testMessage?: string;
  magazineAvailable?: boolean;
  magazineMessage?: string;
  magazineTopicVisible?: boolean;
  onSelectMagazine?: () => void;
  zoneChatAvailable?: boolean;
  zoneChatMessage?: string;
  isQuality?: boolean;
  isLeader?: boolean;
}

export function AgentSelectionPage({ userName, onSelectChat, onSelectTests, onSelectEvaluation, chatAvailable = true, testAvailable = true, testMessage = "", magazineAvailable = true, magazineMessage = "", magazineTopicVisible = true, onSelectMagazine, zoneChatAvailable = true, zoneChatMessage = "", isQuality = false, isLeader = false }: AgentSelectionPageProps) {
  const navigate = useNavigate();
  const [magazineCover, setMagazineCover] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("magazines")
        .select("cover_url")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      if (data) setMagazineCover((data as any).cover_url);
    })();
  }, []);

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 relative" dir="rtl">
      <div className="text-center mb-10">
        <h1 className="text-4xl font-bold text-gray-800 mb-3">
          ✨ <span className="bg-gradient-to-r from-emerald-600 to-teal-500 bg-clip-text text-transparent">Agent Knowledge Assistant</span> ✨
        </h1>
      </div>

      <div className="fixed bottom-4 right-4 text-xs text-gray-400 font-bold">
        Powered By: Passant Sayed
      </div>

      {/* Row 1: Chatbot, Daily Updates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl w-full">
        {/* Chatbot Card */}
        <button
          onClick={onSelectChat}
          className={cn(
            "group relative bg-white rounded-3xl border-2 p-6",
            "transition-all duration-300 transform hover:-translate-y-1",
            "focus:outline-none focus:ring-4",
            chatAvailable
              ? "border-gray-200 hover:border-emerald-400 hover:shadow-2xl hover:shadow-emerald-500/10 focus:ring-emerald-500/20"
              : "border-red-200 opacity-75 cursor-not-allowed"
          )}
        >
          <div className="flex flex-col items-center text-center">
            <div className={cn(
              "p-4 rounded-2xl shadow-lg mb-4 group-hover:scale-110 transition-transform duration-300",
              chatAvailable
                ? "bg-gradient-to-br from-emerald-500 to-teal-500 shadow-emerald-500/30"
                : "bg-gradient-to-br from-gray-400 to-gray-500 shadow-gray-400/30"
            )}>
              {chatAvailable ? (
                <MessageCircle className="h-8 w-8 text-white" />
              ) : (
                <MessageCircleOff className="h-8 w-8 text-white" />
              )}
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">Chatbot</h2>
            <p className={cn("text-xs", chatAvailable ? "text-gray-500" : "text-red-500 font-medium")}>
              {chatAvailable
                ? "Ask any question and get instant answers"
                : "Chat is currently unavailable"}
            </p>
            {!chatAvailable && (
              <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-600 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                Offline
              </span>
            )}
          </div>
          <div className={cn(
            "absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity",
            chatAvailable
              ? "bg-gradient-to-br from-emerald-500/5 to-teal-500/5"
              : "bg-gradient-to-br from-red-500/5 to-gray-500/5"
          )} />
        </button>

        {/* Daily Updates Card */}
        <button
          onClick={() => navigate("/branch-availability")}
          className={cn(
            "group relative bg-white rounded-3xl border-2 border-gray-200 p-6",
            "hover:border-cyan-400 hover:shadow-2xl hover:shadow-cyan-500/10",
            "transition-all duration-300 transform hover:-translate-y-1",
            "focus:outline-none focus:ring-4 focus:ring-cyan-500/20"
          )}
        >
          <div className="flex flex-col items-center text-center">
            <div className="p-4 bg-gradient-to-br from-cyan-500 to-teal-500 rounded-2xl shadow-lg shadow-cyan-500/30 mb-4 group-hover:scale-110 transition-transform duration-300">
              <Megaphone className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">Daily Updates</h2>
            <p className="text-gray-500 text-xs">
              Stay up to date with the latest announcements
            </p>
          </div>
          <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-cyan-500/5 to-teal-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </button>
      </div>

      {/* Row 2: Magazine, Branches */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl w-full mt-6">
        {/* Magazine Card */}
        {magazineTopicVisible && <button
          onClick={() => {
            if (!magazineAvailable) return;
            navigate("/magazine");
          }}
          className={cn(
            "group relative bg-white rounded-3xl border-2 p-6",
            "transition-all duration-300 transform hover:-translate-y-1",
            "focus:outline-none focus:ring-4",
            magazineAvailable
              ? "border-gray-200 hover:border-rose-400 hover:shadow-2xl hover:shadow-rose-500/10 focus:ring-rose-500/20"
              : "border-red-200 opacity-75 cursor-not-allowed"
          )}
        >
          <div className="flex flex-col items-center text-center">
            <div className={cn(
              "w-20 h-20 rounded-2xl shadow-lg mb-4 group-hover:scale-110 transition-transform duration-300 overflow-hidden flex items-center justify-center",
              magazineAvailable
                ? "bg-gradient-to-br from-rose-500 to-pink-500 shadow-rose-500/30"
                : "bg-gradient-to-br from-gray-400 to-gray-500 shadow-gray-400/30"
            )}>
              {magazineAvailable && magazineCover ? (
                <img src={magazineCover} alt="Magazine Cover" className="w-full h-full object-cover" />
              ) : magazineAvailable ? (
                <BookOpen className="h-8 w-8 text-white" />
              ) : (
                <BookX className="h-8 w-8 text-white" />
              )}
            </div>
            <h2 className="text-lg font-bold text-gray-800 mb-2 leading-tight">Magazine -<br/>Hot Food & Pizza</h2>
            <p className={cn("text-xs", magazineAvailable ? "text-gray-500" : "text-red-500 font-medium")}>
              {magazineAvailable
                ? "Browse and download the latest magazine"
                : magazineMessage || "Magazine is currently unavailable"}
            </p>
            {!magazineAvailable && (
              <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-600 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                Offline
              </span>
            )}
            {magazineAvailable && (
              <span className="mt-2 inline-flex items-center gap-1 text-rose-500 text-xs font-medium">
                <Download className="h-3.5 w-3.5" /> Open / Download
              </span>
            )}
          </div>
          <div className={cn(
            "absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity",
            magazineAvailable
              ? "bg-gradient-to-br from-rose-500/5 to-pink-500/5"
              : "bg-gradient-to-br from-red-500/5 to-gray-500/5"
          )} />
        </button>}

        {/* Branches & Regions Card */}
        <button
          onClick={() => {
            if (!zoneChatAvailable) {
              toast.error(zoneChatMessage || "شات الزون مغلق حالياً. حاول مرة أخرى لاحقاً.");
              return;
            }
            navigate("/branch-chat");
          }}
          className={cn(
            "group relative bg-white rounded-3xl border-2 p-6",
            "transition-all duration-300 transform hover:-translate-y-1",
            "focus:outline-none focus:ring-4",
            zoneChatAvailable
              ? "border-gray-200 hover:border-blue-400 hover:shadow-2xl hover:shadow-blue-500/10 focus:ring-blue-500/20"
              : "border-red-200 opacity-75 cursor-not-allowed"
          )}
        >
          <div className="flex flex-col items-center text-center">
            <div className={cn(
              "p-4 rounded-2xl shadow-lg mb-4 group-hover:scale-110 transition-transform duration-300",
              zoneChatAvailable
                ? "bg-gradient-to-br from-blue-600 to-indigo-500 shadow-blue-500/30"
                : "bg-gradient-to-br from-gray-400 to-gray-500 shadow-gray-400/30"
            )}>
              {zoneChatAvailable ? (
                <MapPin className="h-8 w-8 text-white" />
              ) : (
                <MapPinOff className="h-8 w-8 text-white" />
              )}
            </div>
            <h2 className="text-lg font-bold text-gray-800 mb-2 leading-tight">Zone Sheet<br/>Chatbot</h2>
            <p className={cn("text-xs", zoneChatAvailable ? "text-gray-500" : "text-red-500 font-medium")}>
              {zoneChatAvailable
                ? "Ask about branches, regions & delivery times"
                : zoneChatMessage || "Zone Chat is currently unavailable"}
            </p>
            {!zoneChatAvailable && (
              <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-600 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                Offline
              </span>
            )}
          </div>
          <div className={cn(
            "absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity",
            zoneChatAvailable
              ? "bg-gradient-to-br from-blue-500/5 to-indigo-500/5"
              : "bg-gradient-to-br from-red-500/5 to-gray-500/5"
          )} />
        </button>
      </div>

      {/* Row 3: Tests, Know Your Evaluation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl w-full mt-6">
        {/* Tests Card */}
        <button
          onClick={onSelectTests}
          className={cn(
            "group relative bg-white rounded-3xl border-2 p-6",
            "transition-all duration-300 transform hover:-translate-y-1",
            "focus:outline-none focus:ring-4",
            testAvailable
              ? "border-gray-200 hover:border-violet-400 hover:shadow-2xl hover:shadow-violet-500/10 focus:ring-violet-500/20"
              : "border-red-200 opacity-75 cursor-not-allowed"
          )}
        >
          <div className="flex flex-col items-center text-center">
            <div className={cn(
              "p-4 rounded-2xl shadow-lg mb-4 group-hover:scale-110 transition-transform duration-300",
              testAvailable
                ? "bg-gradient-to-br from-violet-500 to-purple-500 shadow-violet-500/30"
                : "bg-gradient-to-br from-gray-400 to-gray-500 shadow-gray-400/30"
            )}>
              {testAvailable ? (
                <ClipboardList className="h-8 w-8 text-white" />
              ) : (
                <Lock className="h-8 w-8 text-white" />
              )}
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">Tests</h2>
            <p className={cn("text-xs", testAvailable ? "text-gray-500" : "text-red-500 font-medium")}>
              {testAvailable
                ? "Test your knowledge and check your level"
                : testMessage || "Test is currently unavailable"}
            </p>
            {!testAvailable && (
              <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-600 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                Offline
              </span>
            )}
          </div>
          <div className={cn(
            "absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity",
            testAvailable
              ? "bg-gradient-to-br from-violet-500/5 to-purple-500/5"
              : "bg-gradient-to-br from-red-500/5 to-gray-500/5"
          )} />
        </button>

        {/* View Evaluation Card */}
        <button
          onClick={onSelectEvaluation}
          className={cn(
            "group relative bg-white rounded-3xl border-2 border-gray-200 p-6",
            "hover:border-amber-400 hover:shadow-2xl hover:shadow-amber-500/10",
            "transition-all duration-300 transform hover:-translate-y-1",
            "focus:outline-none focus:ring-4 focus:ring-amber-500/20"
          )}
        >
          <div className="flex flex-col items-center text-center">
            <div className="p-4 bg-gradient-to-br from-amber-500 to-orange-500 rounded-2xl shadow-lg shadow-amber-500/30 mb-4 group-hover:scale-110 transition-transform duration-300">
              <BarChart3 className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">Know Your Evaluation</h2>
            <p className="text-gray-500 text-xs">
              Review your results and learn from your mistakes
            </p>
          </div>
          <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-amber-500/5 to-orange-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </button>
      </div>

      {/* Row 4: Quality Panel (only for quality users) */}
      {isQuality && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl w-full mt-6">
          <button
            onClick={() => navigate("/quality-quiz-results")}
            className={cn(
              "group relative bg-white rounded-3xl border-2 border-gray-200 p-6",
              "hover:border-amber-400 hover:shadow-2xl hover:shadow-amber-500/10",
              "transition-all duration-300 transform hover:-translate-y-1",
              "focus:outline-none focus:ring-4 focus:ring-amber-500/20"
            )}
          >
            <div className="flex flex-col items-center text-center">
              <div className="p-4 bg-gradient-to-br from-amber-500 to-orange-500 rounded-2xl shadow-lg shadow-amber-500/30 mb-4 group-hover:scale-110 transition-transform duration-300">
                <Trophy className="h-8 w-8 text-white" />
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Quiz Results</h2>
              <p className="text-gray-500 text-xs">
                View all agents' quiz scores & export reports
              </p>
            </div>
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-amber-500/5 to-orange-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>

          <button
            onClick={() => navigate("/conversations")}
            className={cn(
              "group relative bg-white rounded-3xl border-2 border-gray-200 p-6",
              "hover:border-sky-400 hover:shadow-2xl hover:shadow-sky-500/10",
              "transition-all duration-300 transform hover:-translate-y-1",
              "focus:outline-none focus:ring-4 focus:ring-sky-500/20"
            )}
          >
            <div className="flex flex-col items-center text-center">
              <div className="p-4 bg-gradient-to-br from-sky-500 to-blue-600 rounded-2xl shadow-lg shadow-sky-500/30 mb-4 group-hover:scale-110 transition-transform duration-300">
                <Search className="h-8 w-8 text-white" />
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Quality Panel</h2>
              <p className="text-gray-500 text-xs">
                Q&A Log, Feedback Reports & Branch Chat Review
              </p>
            </div>
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-sky-500/5 to-blue-600/5 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        </div>
      )}

      {/* Leader Dashboard */}
      {isLeader && (
        <div className="grid grid-cols-1 gap-6 max-w-3xl w-full mt-6">
          <button
            onClick={() => navigate("/leader-dashboard")}
            className={cn(
              "group relative bg-white rounded-3xl border-2 border-gray-200 p-6",
              "hover:border-emerald-400 hover:shadow-2xl hover:shadow-emerald-500/10",
              "transition-all duration-300 transform hover:-translate-y-1",
              "focus:outline-none focus:ring-4 focus:ring-emerald-500/20"
            )}
          >
            <div className="flex flex-col items-center text-center">
              <div className="p-4 bg-gradient-to-br from-emerald-500 to-green-600 rounded-2xl shadow-lg shadow-emerald-500/30 mb-4 group-hover:scale-110 transition-transform duration-300">
                <Trophy className="h-8 w-8 text-white" />
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">My Team Quiz Results</h2>
              <p className="text-gray-500 text-xs">
                View your team's scores, details & export results
              </p>
            </div>
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-emerald-500/5 to-green-600/5 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        </div>
      )}
    </div>
  );
}
