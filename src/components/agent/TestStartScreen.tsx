import { useState, useEffect } from "react";
import { User, IdCard, Play, ArrowLeft, Loader2, Building2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";

interface TestStartScreenProps {
  onStart: (name: string, agentId: string) => void;
  onBack: () => void;
}

interface TestProfileResponse {
  name?: string | null;
  agentId?: string | null;
  lob?: string | null;
  leaderName?: string | null;
}

export function TestStartScreen({ onStart, onBack }: TestStartScreenProps) {
  const { user, isAdmin } = useAuth();
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [errors, setErrors] = useState<{ name?: string; agentId?: string }>({});
  const [totalQ, setTotalQ] = useState(20);
  const [timeQ, setTimeQ] = useState(10);
  const [timerMode, setTimerMode] = useState<"per_question" | "total">("total");
  const [totalTimeMins, setTotalTimeMins] = useState(10);
  const [agentLob, setAgentLob] = useState<string | null>(null);
  const [leaderName, setLeaderName] = useState<string | null>(null);
  const [infoLoading, setInfoLoading] = useState(true);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "test_settings")
          .single();
        if (data?.value) {
          const v = data.value as any;
          if (v.total_questions) setTotalQ(v.total_questions);
          if (v.time_per_question) setTimeQ(v.time_per_question);
          if (v.timer_mode) setTimerMode(v.timer_mode);
          if (v.total_time_minutes) setTotalTimeMins(v.total_time_minutes);
        }
      } catch {}
    };
    void fetchSettings();
  }, []);

  useEffect(() => {
    if (!isAdmin && user) {
      setName(user.name || "");
      setAgentId(String(user.agentId || ""));
    }
  }, [isAdmin, user?.name, user?.agentId]);

  useEffect(() => {
    const fetchAgentInfo = async () => {
      if (isAdmin || !user?.sessionToken) {
        setInfoLoading(false);
        return;
      }

      setInfoLoading(true);
      try {
        const { data, error } = await secureInvoke("secure-data", {
          body: { action: "getMyTestProfile" },
        });

        if (!error && data?.profile) {
          const profile = data.profile as TestProfileResponse;

          setAgentLob(
            typeof profile.lob === "string" && profile.lob.trim() ? profile.lob.trim() : null
          );
          setLeaderName(
            typeof profile.leaderName === "string" && profile.leaderName.trim()
              ? profile.leaderName.trim()
              : null
          );

          if (typeof profile.name === "string" && profile.name.trim()) {
            setName(profile.name.trim());
          }

          if (typeof profile.agentId === "string" && profile.agentId.trim()) {
            setAgentId(profile.agentId.trim());
          }
        }
      } catch {}
      setInfoLoading(false);
    };

    void fetchAgentInfo();
  }, [isAdmin, user?.sessionToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const resolvedName = isAdmin ? name.trim() : name.trim() || String(user?.name || "").trim();
    const resolvedAgentId = isAdmin
      ? agentId.trim()
      : agentId.trim() || String(user?.agentId || "").trim();

    const newErrors: { name?: string; agentId?: string } = {};

    if (!resolvedName) {
      newErrors.name = "Name is required";
    }
    if (!resolvedAgentId) {
      newErrors.agentId = "ID is required";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onStart(resolvedName, resolvedAgentId);
  };

  const lobLabels: Record<string, string> = {
    voice: "Voice",
    chat: "Chat",
    vip: "VIP",
    retention: "Retention",
    backlogs: "Backlogs",
    floor_walker: "Floor Walker",
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6" dir="ltr">
      <div className="max-w-md w-full">
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Back</span>
        </button>

        {!isAdmin && user && (
          <div className="mb-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-primary">
              <User className="h-4 w-4" />
              Your Info
            </h3>
            {infoLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-primary" />
                  <span className="text-muted-foreground">Name:</span>
                  <span className="font-medium text-foreground">{name || user.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-primary" />
                  <span className="text-muted-foreground">LOB:</span>
                  <span className="font-medium text-foreground">
                    {agentLob ? lobLabels[agentLob] || agentLob : "Not assigned"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  <span className="text-muted-foreground">Team Leader:</span>
                  <span className="font-medium text-foreground">{leaderName || "Not assigned"}</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="bg-white rounded-3xl border-2 border-gray-200 p-8 shadow-xl">
          <div className="text-center mb-8">
            <div className="inline-flex p-4 bg-gradient-to-br from-violet-500 to-purple-500 rounded-2xl shadow-lg shadow-violet-500/30 mb-4">
              <Play className="h-8 w-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-800 mb-2">Start Test</h1>
            <p className="text-gray-500 text-sm">Enter your details to start the test</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <Label htmlFor="name" className="mb-2 flex items-center gap-2 text-gray-700">
                <User className="h-4 w-4" />
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                type="text"
                value={name}
                readOnly={!isAdmin}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Enter your name"
                className={`h-12 ${errors.name ? "border-destructive" : ""} ${!isAdmin ? "cursor-not-allowed bg-muted/50" : ""}`}
              />
              {errors.name && <p className="mt-1 text-sm text-destructive">{errors.name}</p>}
            </div>

            <div>
              <Label htmlFor="agentId" className="mb-2 flex items-center gap-2 text-gray-700">
                <IdCard className="h-4 w-4" />
                ID Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="agentId"
                type="text"
                value={agentId}
                readOnly={!isAdmin}
                onChange={(e) => {
                  setAgentId(e.target.value);
                  setErrors((prev) => ({ ...prev, agentId: undefined }));
                }}
                placeholder="Enter your ID"
                className={`h-12 ${errors.agentId ? "border-destructive" : ""} ${!isAdmin ? "cursor-not-allowed bg-muted/50" : ""}`}
              />
              {errors.agentId && <p className="mt-1 text-sm text-destructive">{errors.agentId}</p>}
            </div>

            <div className="bg-violet-50 rounded-xl p-4 border border-violet-200">
              <h3 className="font-semibold text-violet-800 mb-2">Test Information:</h3>
              <ul className="text-sm text-violet-700 space-y-1">
                <li>• Number of questions: {totalQ}</li>
                <li>• {timerMode === "total"
                  ? `Total time: ${totalTimeMins} minutes`
                  : `Time per question: ${timeQ} seconds`}</li>
                <li>• Multiple choice questions</li>
              </ul>
            </div>

            <Button
              type="submit"
              className="w-full h-14 text-lg bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 gap-3"
            >
              <Play className="h-5 w-5" />
              Start Test
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
