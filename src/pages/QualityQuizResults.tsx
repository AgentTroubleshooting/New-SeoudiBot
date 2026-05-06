import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { QualityLayout } from "@/components/layout/QualityLayout";
import { QuizResultsDashboard, QuizAttempt, AgentMember } from "@/components/reports/QuizResultsDashboard";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const LOB_TABS = [
  { key: "all", label: "All" },
  { key: "voice", label: "Voice" },
  { key: "whatsapp", label: "Whatsapp" },
  { key: "adb", label: "ADB" },
  { key: "complaint", label: "Complaint" },
  { key: "vip", label: "VIP" },
  { key: "seoudi", label: "SEOUDI App & Social Media" },
];

export default function QualityQuizResults() {
  const { user } = useAuth();
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [allMembers, setAllMembers] = useState<AgentMember[]>([]);
  const [lobMap, setLobMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [activeLob, setActiveLob] = useState("all");

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [attRes, agentRes] = await Promise.all([
        secureInvoke("admin-stats", { body: { action: "getTestAttempts" } }),
        secureInvoke("admin-stats", { body: { action: "getAgents" } }),
      ]);
      if (attRes.error) throw attRes.error;
      setAttempts((attRes.data?.attempts as unknown as QuizAttempt[]) || []);

      const agents = (agentRes.data?.agents || []) as Array<{ agent_id: string; agent_name: string; lob: string | null }>;
      const map: Record<string, string> = {};
      const members: AgentMember[] = [];
      agents.forEach((a) => {
        if (a.lob) map[a.agent_id] = a.lob;
        members.push({ agent_id: a.agent_id, agent_name: a.agent_name, lob: a.lob });
      });
      setLobMap(map);
      setAllMembers(members);
    } catch (err) {
      console.error("Error:", err);
      toast.error("Failed to load quiz results");
    } finally {
      setLoading(false);
    }
  };

  const filteredAttempts = activeLob === "all"
    ? attempts
    : attempts.filter((a) => (lobMap[a.agent_id] || "").toLowerCase() === activeLob);

  const filteredMembers = activeLob === "all"
    ? allMembers
    : allMembers.filter((m) => (m.lob || "").toLowerCase() === activeLob);

  return (
    <QualityLayout userName={user?.name} onRefresh={fetchData}>
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* LOB Tabs */}
          <div className="flex flex-wrap gap-2 mb-6">
            {LOB_TABS.map((tab) => {
              const count = tab.key === "all"
                ? attempts.length
                : attempts.filter((a) => (lobMap[a.agent_id] || "").toLowerCase() === tab.key).length;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveLob(tab.key)}
                  className={cn(
                    "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                    activeLob === tab.key
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  {tab.label} <span className="ml-1 text-xs opacity-70">({count})</span>
                </button>
              );
            })}
          </div>

          <QuizResultsDashboard
            title={`Quiz Results${activeLob !== "all" ? ` — ${LOB_TABS.find((t) => t.key === activeLob)?.label}` : ""}`}
            attempts={filteredAttempts}
            members={filteredMembers}
            lobMap={lobMap}
            onRefresh={fetchData}
            showLobColumn={activeLob === "all"}
          />
        </>
      )}
    </QualityLayout>
  );
}
