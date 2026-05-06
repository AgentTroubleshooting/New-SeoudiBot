import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuizResultsDashboard, QuizAttempt, AgentMember } from "@/components/reports/QuizResultsDashboard";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";

export default function LeaderDashboard() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading, isLeader, isLoggedIn } = useAuth();
  const [members, setMembers] = useState<AgentMember[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || !isLeader)) {
      navigate("/");
    }
  }, [authLoading, isLoggedIn, isLeader, navigate]);

  useEffect(() => {
    if (isLeader) fetchTeamResults();
  }, [isLeader]);

  const fetchTeamResults = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getLeaderTeamResults" },
      });
      if (error) throw error;
      const rawMembers = (data?.members || []) as Array<{ id: string; agent_name: string; agent_id: string; lob: string | null }>;
      setMembers(rawMembers.map((m) => ({ agent_id: m.agent_id, agent_name: m.agent_name, lob: m.lob })));
      setAttempts((data?.attempts as unknown as QuizAttempt[]) || []);
    } catch (err) {
      console.error("Error fetching team results:", err);
      toast.error("Failed to load team results");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const lobMap: Record<string, string> = {};
  members.forEach((m) => { if (m.lob) lobMap[m.agent_id] = m.lob; });

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-[1400px] mx-auto p-6">
        <div className="mb-4">
          <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="gap-2 text-muted-foreground">
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
        </div>
        <QuizResultsDashboard
          title={`${user?.name}'s Team – Quiz Results`}
          attempts={attempts}
          members={members}
          lobMap={lobMap}
          onRefresh={fetchTeamResults}
        />
      </div>
    </div>
  );
}
