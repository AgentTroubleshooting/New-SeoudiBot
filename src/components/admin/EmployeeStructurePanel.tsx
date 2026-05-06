import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Loader2, Search, Users, ChevronDown, ChevronUp, UserCheck, Plus, X,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

interface Agent {
  id: string;
  agent_name: string;
  agent_id: string;
  username: string;
  role: string;
  lob: string | null;
  is_active: boolean;
}

interface TeamMemberRow {
  id: string;
  member_id: string;
}

const LOBS = [
  { value: "voice", label: "Voice" },
  { value: "whatsapp", label: "Whatsapp" },
  { value: "adb", label: "ADB" },
  { value: "complaint", label: "Complaint" },
  { value: "vip", label: "VIP" },
  { value: "seoudi_app", label: "SEOUDI App & Social Media" },
];

const LOB_COLORS: Record<string, string> = {
  voice: "bg-blue-100 text-blue-700",
  whatsapp: "bg-green-100 text-green-700",
  adb: "bg-orange-100 text-orange-700",
  complaint: "bg-red-100 text-red-700",
  vip: "bg-purple-100 text-purple-700",
  seoudi_app: "bg-pink-100 text-pink-700",
};

export function EmployeeStructurePanel() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterLob, setFilterLob] = useState<string>("all");
  const [filterLeader, setFilterLeader] = useState<string>("all");
  const [expanded, setExpanded] = useState(true);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  // Add employee dialog
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [addForm, setAddForm] = useState({ agent_name: "", agent_id: "", username: "", password: "", lob: "", leaderId: "" });
  const [adding, setAdding] = useState(false);

  // Leader -> member mapping
  const [teamMap, setTeamMap] = useState<Record<string, string[]>>({});

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [agentsRes, teamsRes] = await Promise.all([
        secureInvoke("admin-stats", { body: { action: "getAgents" } }),
        secureInvoke("admin-stats", { body: { action: "getAllTeams" } }),
      ]);
      if (agentsRes.error) throw agentsRes.error;
      const agentsList = (agentsRes.data?.agents || []) as Agent[];
      setAgents(agentsList);

      // Build team map
      if (!teamsRes.error && teamsRes.data?.teams) {
        const teams = teamsRes.data.teams as { leader_id: string; member_id: string }[];
        const map: Record<string, string[]> = {};
        teams.forEach(t => {
          if (!map[t.leader_id]) map[t.leader_id] = [];
          map[t.leader_id].push(t.member_id);
        });
        setTeamMap(map);
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to load employee structure");
    } finally {
      setLoading(false);
    }
  };

  const leaders = useMemo(() => agents.filter(a => a.role === "leader"), [agents]);
  const employees = useMemo(() => agents.filter(a => a.role === "employee" || a.role === "leader"), [agents]);

  // Find leader for a given agent
  const getLeaderForAgent = (agentId: string): string | null => {
    for (const [leaderId, members] of Object.entries(teamMap)) {
      if (members.includes(agentId)) return leaderId;
    }
    return null;
  };

  const getLeaderName = (leaderId: string) => {
    return agents.find(a => a.id === leaderId)?.agent_name || "Unknown";
  };

  const getLobLabel = (lob: string | null) => {
    if (!lob) return "—";
    return LOBS.find(l => l.value === lob)?.label || lob;
  };

  const autoSaveLob = async (agentId: string, newLob: string | null) => {
    setSavingIds(prev => new Set(prev).add(agentId));
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "updateAgentLob", agentId, lob: newLob },
      });
      if (error) throw error;
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, lob: newLob } : a));
      toast.success("LOB updated");
    } catch (e) {
      console.error(e);
      toast.error("Failed to update LOB");
    } finally {
      setSavingIds(prev => { const n = new Set(prev); n.delete(agentId); return n; });
    }
  };

  const autoSaveLeader = async (agentId: string, newLeaderId: string | null) => {
    setSavingIds(prev => new Set(prev).add(agentId));
    try {
      const currentLeader = getLeaderForAgent(agentId);
      // Remove from old leader
      if (currentLeader) {
        const oldMembers = (teamMap[currentLeader] || []).filter(id => id !== agentId);
        await secureInvoke("admin-stats", {
          body: { action: "setTeamMembers", leaderId: currentLeader, memberIds: oldMembers },
        });
      }
      // Add to new leader
      if (newLeaderId) {
        const newMembers = [...(teamMap[newLeaderId] || []), agentId];
        await secureInvoke("admin-stats", {
          body: { action: "setTeamMembers", leaderId: newLeaderId, memberIds: newMembers },
        });
      }
      toast.success("Team Leader updated");
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("Failed to update leader");
    } finally {
      setSavingIds(prev => { const n = new Set(prev); n.delete(agentId); return n; });
    }
  };

  const handleAddEmployee = async () => {
    if (!addForm.agent_name.trim() || !addForm.agent_id.trim() || !addForm.username.trim() || !addForm.password.trim()) {
      toast.error("Please fill all required fields");
      return;
    }
    if (addForm.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setAdding(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: {
          action: "createAgent",
          username: addForm.username.trim(),
          password: addForm.password,
          agent_name: addForm.agent_name.trim(),
          agent_id: addForm.agent_id.trim(),
          role: "employee",
        },
      });
      if (error) throw error;
      if (data?.error) { toast.error(data.error); return; }

      // Update LOB if selected
      if (addForm.lob && data?.agent?.id) {
        await secureInvoke("admin-stats", {
          body: { action: "updateAgentLob", agentId: data.agent.id, lob: addForm.lob },
        });
      }

      // Assign to leader if selected
      if (addForm.leaderId && data?.agent?.id) {
        const newMembers = [...(teamMap[addForm.leaderId] || []), data.agent.id];
        await secureInvoke("admin-stats", {
          body: { action: "setTeamMembers", leaderId: addForm.leaderId, memberIds: newMembers },
        });
      }

      toast.success("Employee added successfully");
      setAddDialogOpen(false);
      setAddForm({ agent_name: "", agent_id: "", username: "", password: "", lob: "", leaderId: "" });
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("Failed to add employee");
    } finally {
      setAdding(false);
    }
  };

  const filtered = employees.filter(a => {
    if (!a.is_active) return false;
    if (search) {
      const s = search.toLowerCase();
      if (!a.agent_name.toLowerCase().includes(s) && !a.agent_id.toLowerCase().includes(s) && !(a.lob || "").toLowerCase().includes(s)) return false;
    }
    if (filterLob !== "all" && (a.lob || "none") !== filterLob) return false;
    if (filterLeader !== "all") {
      const leader = getLeaderForAgent(a.id);
      if (filterLeader === "none" && leader !== null) return false;
      if (filterLeader !== "none" && leader !== filterLeader) return false;
    }
    return true;
  });

  // Stats
  const lobCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    employees.filter(a => a.is_active).forEach(a => {
      const lob = a.lob || "unassigned";
      counts[lob] = (counts[lob] || 0) + 1;
    });
    return counts;
  }, [employees]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      </div>
    );
  }

  return (
    <>
    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-3 w-full text-left"
      >
        <div className="p-2 bg-emerald-100 rounded-xl">
          <Users className="h-5 w-5 text-emerald-600" />
        </div>
        <div className="flex-1">
          <h3 className="font-semibold text-gray-800">Employee Structure</h3>
          <p className="text-xs text-gray-500">
            {employees.filter(a => a.is_active).length} active employees · {leaders.length} leaders
          </p>
        </div>
        {expanded ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
      </button>

      {/* Add Employee Button */}
      {expanded && (
        <div className="flex justify-end">
          <Button size="sm" className="gap-1.5 text-xs" onClick={(e) => { e.stopPropagation(); setAddDialogOpen(true); }}>
            <Plus className="h-3.5 w-3.5" /> Add Employee
          </Button>
        </div>
      )}

      {expanded && (
        <>
          {/* LOB Stats */}
          <div className="flex flex-wrap gap-2">
            {LOBS.map(lob => (
              <span key={lob.value} className={`px-3 py-1 rounded-full text-xs font-medium ${LOB_COLORS[lob.value] || "bg-gray-100 text-gray-600"}`}>
                {lob.label}: {lobCounts[lob.value] || 0}
              </span>
            ))}
            {lobCounts["unassigned"] > 0 && (
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                Unassigned: {lobCounts["unassigned"]}
              </span>
            )}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search employees..."
                className="pl-9 text-sm h-9"
              />
            </div>
            <Select value={filterLob} onValueChange={setFilterLob}>
              <SelectTrigger className="h-9 text-xs w-36">
                <SelectValue placeholder="Filter LOB" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All LOBs</SelectItem>
                <SelectItem value="none">Unassigned</SelectItem>
                {LOBS.map(l => (
                  <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterLeader} onValueChange={setFilterLeader}>
              <SelectTrigger className="h-9 text-xs w-40">
                <SelectValue placeholder="Filter Leader" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Leaders</SelectItem>
                <SelectItem value="none">No Leader</SelectItem>
                {leaders.map(l => (
                  <SelectItem key={l.id} value={l.id}>{l.agent_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Table */}
          <div className="max-h-[400px] overflow-y-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">Employee</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">ID</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">LOB</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">Team Leader</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(agent => {
                  const currentLeader = getLeaderForAgent(agent.id);
                  const isSaving = savingIds.has(agent.id);

                  return (
                    <tr key={agent.id} className={`${isSaving ? "opacity-60" : "hover:bg-gray-50"} transition-all`}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-gray-800">{agent.agent_name}</span>
                          {agent.role === "leader" && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full font-medium">Leader</span>
                          )}
                          {isSaving && <Loader2 className="h-3 w-3 animate-spin text-gray-400" />}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-gray-500 text-xs">{agent.agent_id}</td>
                      <td className="px-3 py-2">
                        <Select
                          value={agent.lob || "none"}
                          onValueChange={(v) => autoSaveLob(agent.id, v === "none" ? null : v)}
                          disabled={isSaving}
                        >
                          <SelectTrigger className="h-7 text-xs w-36">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">— None —</SelectItem>
                            {LOBS.map(l => (
                              <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-3 py-2">
                        {agent.role !== "leader" ? (
                          <Select
                            value={currentLeader || "none"}
                            onValueChange={(v) => autoSaveLeader(agent.id, v === "none" ? null : v)}
                            disabled={isSaving}
                          >
                            <SelectTrigger className="h-7 text-xs w-40">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">— No Leader —</SelectItem>
                              {leaders.map(l => (
                                <SelectItem key={l.id} value={l.id}>{l.agent_name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="text-xs text-emerald-600 flex items-center gap-1">
                            <UserCheck className="h-3 w-3" /> Is Leader
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center text-gray-400 py-4 text-xs">No employees found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>

    {/* Add Employee Dialog */}
    <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-emerald-600" /> Add Employee
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label className="text-xs">Employee Name *</Label>
            <Input value={addForm.agent_name} onChange={e => setAddForm(p => ({ ...p, agent_name: e.target.value }))} placeholder="e.g. Nada Atef" className="mt-1 h-9 text-sm" />
          </div>
          <div>
            <Label className="text-xs">Employee ID *</Label>
            <Input value={addForm.agent_id} onChange={e => setAddForm(p => ({ ...p, agent_id: e.target.value }))} placeholder="e.g. EMP001" className="mt-1 h-9 text-sm" />
          </div>
          <div>
            <Label className="text-xs">Username *</Label>
            <Input value={addForm.username} onChange={e => setAddForm(p => ({ ...p, username: e.target.value }))} placeholder="e.g. nada.atef" className="mt-1 h-9 text-sm" />
          </div>
          <div>
            <Label className="text-xs">Password *</Label>
            <Input type="password" value={addForm.password} onChange={e => setAddForm(p => ({ ...p, password: e.target.value }))} placeholder="Min 6 characters" className="mt-1 h-9 text-sm" />
          </div>
          <div>
            <Label className="text-xs">LOB</Label>
            <Select value={addForm.lob || "none"} onValueChange={v => setAddForm(p => ({ ...p, lob: v === "none" ? "" : v }))}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— None —</SelectItem>
                {LOBS.map(l => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Team Leader</Label>
            <Select value={addForm.leaderId || "none"} onValueChange={v => setAddForm(p => ({ ...p, leaderId: v === "none" ? "" : v }))}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— No Leader —</SelectItem>
                {leaders.map(l => <SelectItem key={l.id} value={l.id}>{l.agent_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => setAddDialogOpen(false)}>Cancel</Button>
          <Button size="sm" onClick={handleAddEmployee} disabled={adding}>
            {adding ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
