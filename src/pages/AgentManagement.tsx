import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { UserPlus, Users, Trash2, KeyRound, Loader2, Search, Eye, EyeOff, Check, X, RefreshCw, Shield, ShieldCheck, UsersRound } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AgentCredential {
  id: string;
  username: string;
  agent_name: string;
  agent_id: string;
  is_active: boolean;
  role: "admin" | "employee" | "quality" | "leader";
  lob?: string | null;
  created_at: string;
  updated_at: string;
}

interface TeamMember {
  id: string;
  member_id: string;
}

export default function AgentManagement() {
  const navigate = useNavigate();
  const { isAdmin, isLoading: authLoading } = useAuth();
  const [agents, setAgents] = useState<AgentCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Create agent form
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newAgent, setNewAgent] = useState({
    username: "",
    password: "",
    agent_name: "",
    agent_id: "",
    role: "employee" as "admin" | "employee" | "quality" | "leader",
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  
  // Team assignment
  const [teamDialogAgent, setTeamDialogAgent] = useState<AgentCredential | null>(null);
  const [teamMembers, setTeamMembers] = useState<string[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamSaving, setTeamSaving] = useState(false);
  
  // Reset password form
  const [resetPasswordAgent, setResetPasswordAgent] = useState<AgentCredential | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  
  // Delete agent
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      navigate("/");
    }
  }, [authLoading, isAdmin, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchAgents();
    }
  }, [isAdmin]);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getAgents" },
      });
      if (error) throw error;
      setAgents((data?.agents || []) as AgentCredential[]);
    } catch (err) {
      console.error("Error fetching agents:", err);
      toast.error("Failed to load agents");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAgent = async () => {
    if (!newAgent.username.trim() || !newAgent.password.trim() || !newAgent.agent_name.trim() || !newAgent.agent_id.trim()) {
      toast.error("Please fill all fields");
      return;
    }
    if (newAgent.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "createAgent", username: newAgent.username.trim(), password: newAgent.password, agent_name: newAgent.agent_name.trim(), agent_id: newAgent.agent_id.trim(), role: newAgent.role },
      });
      if (error) throw error;
      if (data?.error) { toast.error(data.error); return; }
      toast.success("Agent created successfully");
      setShowCreateDialog(false);
      setNewAgent({ username: "", password: "", agent_name: "", agent_id: "", role: "employee" as "admin" | "employee" | "quality" | "leader" });
      fetchAgents();
    } catch (err) {
      console.error("Error creating agent:", err);
      toast.error("Failed to create agent");
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetPasswordAgent || !newPassword.trim()) { toast.error("Please enter new password"); return; }
    if (newPassword.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    setResetting(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "resetAgentPassword", agentId: resetPasswordAgent.id, newPassword },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Password reset successfully");
      setResetPasswordAgent(null);
      setNewPassword("");
    } catch (err) {
      console.error("Error resetting password:", err);
      toast.error("Failed to reset password");
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteAgent = async (agent: AgentCredential) => {
    setDeleting(agent.id);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "deleteAgent", agentId: agent.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Agent deleted successfully");
      fetchAgents();
    } catch (err) {
      console.error("Error deleting agent:", err);
      toast.error("Failed to delete agent");
    } finally {
      setDeleting(null);
    }
  };

  const handleToggleActive = async (agent: AgentCredential) => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "toggleAgentActive", agentId: agent.id, isActive: !agent.is_active },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(agent.is_active ? "Agent deactivated" : "Agent activated");
      fetchAgents();
    } catch (err) {
      console.error("Error toggling agent status:", err);
      toast.error("Failed to update agent status");
    }
  };

  const handleChangeRole = async (agent: AgentCredential, newRole: string) => {
    if (newRole === agent.role) return;
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "toggleAgentRole", agentId: agent.id, newRole },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Role changed to ${newRole}`);
      fetchAgents();
    } catch (err) {
      console.error("Error changing role:", err);
      toast.error("Failed to change role");
    }
  };

  const handleOpenTeamDialog = async (agent: AgentCredential) => {
    setTeamDialogAgent(agent);
    setTeamLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getTeamMembers", leaderId: agent.id },
      });
      if (error) throw error;
      setTeamMembers((data?.members as TeamMember[] || []).map((m) => m.member_id));
    } catch (err) {
      console.error("Error fetching team members:", err);
      toast.error("Failed to load team members");
      setTeamMembers([]);
    } finally {
      setTeamLoading(false);
    }
  };

  const handleSaveTeam = async () => {
    if (!teamDialogAgent) return;
    setTeamSaving(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "setTeamMembers", leaderId: teamDialogAgent.id, memberIds: teamMembers },
      });
      if (error) throw error;
      toast.success(`Team updated for ${teamDialogAgent.agent_name}`);
      setTeamDialogAgent(null);
    } catch (err) {
      console.error("Error saving team:", err);
      toast.error("Failed to save team");
    } finally {
      setTeamSaving(false);
    }
  };

  const toggleTeamMember = (memberId: string) => {
    setTeamMembers((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const filteredAgents = agents.filter(
    (agent) =>
      agent.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      agent.agent_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      agent.agent_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (agent.lob || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (authLoading || loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  const headerButtons = (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="sm" onClick={fetchAgents} className="gap-2">
        <RefreshCw className="h-4 w-4" />
      </Button>
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogTrigger asChild>
          <Button className="gap-2 bg-primary hover:bg-primary/90">
            <UserPlus className="h-4 w-4" />
            Add Agent
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Create New Agent
            </DialogTitle>
            <DialogDescription>
              Create a new agent account with login credentials
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="block text-sm font-medium mb-2">Agent Name</label>
              <Input
                value={newAgent.agent_name}
                onChange={(e) => setNewAgent({ ...newAgent, agent_name: e.target.value })}
                placeholder="e.g., Ahmed Mohamed"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Agent ID</label>
              <Input
                value={newAgent.agent_id}
                onChange={(e) => setNewAgent({ ...newAgent, agent_id: e.target.value })}
                placeholder="e.g., EMP001"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Username</label>
              <Input
                value={newAgent.username}
                onChange={(e) => setNewAgent({ ...newAgent, username: e.target.value })}
                placeholder="e.g., ahmed.m"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Password</label>
              <div className="relative">
                <Input
                  type={showNewPassword ? "text" : "password"}
                  value={newAgent.password}
                  onChange={(e) => setNewAgent({ ...newAgent, password: e.target.value })}
                  placeholder="Minimum 6 characters"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Role</label>
              <Select
                value={newAgent.role}
                onValueChange={(value: "admin" | "employee" | "quality" | "leader") => setNewAgent({ ...newAgent, role: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-muted-foreground" />
                      Employee
                    </div>
                  </SelectItem>
                  <SelectItem value="leader">
                    <div className="flex items-center gap-2">
                      <UsersRound className="h-4 w-4 text-emerald-500" />
                      Leader
                    </div>
                  </SelectItem>
                  <SelectItem value="quality">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-blue-500" />
                      Quality
                    </div>
                  </SelectItem>
                  <SelectItem value="admin">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-warning" />
                      Admin
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateAgent}
              disabled={creating}
              className="bg-primary hover:bg-primary/90"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Create Agent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  return (
    <AdminLayout onRefresh={fetchAgents} headerExtra={headerButtons}>

      {/* Content */}
      <div className="max-w-7xl mx-auto p-6">
        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, username, or ID..."
              className="pl-10"
            />
          </div>
        </div>

         {/* Stats */}
         <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4 mb-6 stagger-fade-in">
           <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-primary/10 transition-all duration-300">
             <div className="flex items-center gap-3">
               <div className="p-2 bg-primary/20 rounded-lg">
                 <Users className="h-5 w-5 text-primary" />
               </div>
               <div>
                 <p className="text-2xl font-bold text-foreground">{agents.length}</p>
                 <p className="text-sm font-medium text-muted-foreground">Total Agents</p>
               </div>
             </div>
           </div>
           <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-success/10 transition-all duration-300">
             <div className="flex items-center gap-3">
               <div className="p-2 bg-success/20 rounded-lg">
                 <Check className="h-5 w-5 text-success" />
               </div>
               <div>
                 <p className="text-2xl font-bold text-foreground">{agents.filter((a) => a.is_active).length}</p>
                 <p className="text-sm font-medium text-muted-foreground">Active</p>
               </div>
             </div>
           </div>
           <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-warning/10 transition-all duration-300">
             <div className="flex items-center gap-3">
               <div className="p-2 bg-warning/20 rounded-lg">
                 <ShieldCheck className="h-5 w-5 text-warning" />
               </div>
               <div>
                 <p className="text-2xl font-bold text-foreground">{agents.filter((a) => a.role === "admin").length}</p>
                 <p className="text-sm font-medium text-muted-foreground">Admins</p>
               </div>
             </div>
           </div>
           <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-blue-500/10 transition-all duration-300">
             <div className="flex items-center gap-3">
               <div className="p-2 bg-blue-100 rounded-lg">
                 <Shield className="h-5 w-5 text-blue-600" />
               </div>
               <div>
                 <p className="text-2xl font-bold text-foreground">{agents.filter((a) => a.role === "quality").length}</p>
                 <p className="text-sm font-medium text-muted-foreground">Quality</p>
               </div>
             </div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <UsersRound className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{agents.filter((a) => a.role === "leader").length}</p>
                  <p className="text-sm font-medium text-muted-foreground">Leaders</p>
                </div>
              </div>
            </div>
           <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-emerald-500/10 transition-all duration-300">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <Users className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{agents.filter((a) => a.role === "employee").length}</p>
                  <p className="text-sm font-medium text-muted-foreground">Employees</p>
                </div>
              </div>
            </div>
           <div className="glass-card rounded-2xl p-5 border border-white/30 hover:shadow-lg hover:shadow-destructive/10 transition-all duration-300">
             <div className="flex items-center gap-3">
               <div className="p-2 bg-destructive/20 rounded-lg">
                 <X className="h-5 w-5 text-destructive" />
               </div>
               <div>
                 <p className="text-2xl font-bold text-foreground">{agents.filter((a) => !a.is_active).length}</p>
                 <p className="text-sm font-medium text-muted-foreground">Inactive</p>
               </div>
             </div>
           </div>
         </div>

         {/* Agents Table */}
         <div className="glass-card rounded-2xl overflow-hidden border border-white/40 animate-fade-in">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Agent Name</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Agent ID</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Username</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">LOB</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Role</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Status</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Created</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredAgents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-500">
                      {searchTerm ? "No agents match your search" : "No agents created yet"}
                    </td>
                  </tr>
                ) : (
                  filteredAgents.map((agent) => (
                    <tr key={agent.id} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{agent.agent_name}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-sm font-mono">
                          {agent.agent_id}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-600">{agent.username}</td>
                      <td className="py-3 px-4">
                        {agent.lob ? (
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            agent.lob === 'Whatsapp' ? 'bg-green-100 text-green-700' :
                            agent.lob === 'Voice' ? 'bg-blue-100 text-blue-700' :
                            agent.lob === 'VIP' ? 'bg-purple-100 text-purple-700' :
                            agent.lob === 'Voice - Flyer' ? 'bg-orange-100 text-orange-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {agent.lob}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Select
                          value={agent.role}
                          onValueChange={(value) => handleChangeRole(agent, value)}
                        >
                          <SelectTrigger className="w-[120px] h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="employee">
                              <span className="flex items-center gap-1">
                                <Shield className="h-3 w-3" /> Employee
                              </span>
                            </SelectItem>
                            <SelectItem value="leader">
                              <span className="flex items-center gap-1">
                                <UsersRound className="h-3 w-3" /> Leader
                              </span>
                            </SelectItem>
                            <SelectItem value="quality">
                              <span className="flex items-center gap-1">
                                <Shield className="h-3 w-3" /> Quality
                              </span>
                            </SelectItem>
                            <SelectItem value="admin">
                              <span className="flex items-center gap-1">
                                <ShieldCheck className="h-3 w-3" /> Admin
                              </span>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => handleToggleActive(agent)}
                          className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                            agent.is_active
                              ? "bg-green-100 text-green-700 hover:bg-green-200"
                              : "bg-red-100 text-red-700 hover:bg-red-200"
                          }`}
                        >
                          {agent.is_active ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-500">
                        {formatDate(agent.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2">
                          {/* Manage Team (only for leaders) */}
                          {agent.role === "leader" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenTeamDialog(agent)}
                              className="gap-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                            >
                              <UsersRound className="h-3 w-3" />
                              Team
                            </Button>
                          )}
                          {/* Reset Password */}
                          <Dialog
                            open={resetPasswordAgent?.id === agent.id}
                            onOpenChange={(open) => {
                              if (!open) {
                                setResetPasswordAgent(null);
                                setNewPassword("");
                              }
                            }}
                          >
                            <DialogTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setResetPasswordAgent(agent)}
                                className="gap-1"
                              >
                                <KeyRound className="h-3 w-3" />
                                Reset
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Reset Password</DialogTitle>
                                <DialogDescription>
                                  Reset password for {agent.agent_name} ({agent.username})
                                </DialogDescription>
                              </DialogHeader>
                              <div className="py-4">
                                <label className="block text-sm font-medium mb-2">New Password</label>
                                <div className="relative">
                                  <Input
                                    type={showResetPassword ? "text" : "password"}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Minimum 6 characters"
                                    className="pr-10"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowResetPassword(!showResetPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                  >
                                    {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                  </button>
                                </div>
                              </div>
                              <DialogFooter>
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setResetPasswordAgent(null);
                                    setNewPassword("");
                                  }}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  onClick={handleResetPassword}
                                  disabled={resetting || !newPassword.trim()}
                                  className="bg-amber-600 hover:bg-amber-700"
                                >
                                  {resetting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                                  Reset Password
                                </Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>

                          {/* Delete */}
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                {deleting === agent.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Agent</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete {agent.agent_name}? This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDeleteAgent(agent)}
                                  className="bg-red-600 hover:bg-red-700"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Team Assignment Dialog */}
      <Dialog open={!!teamDialogAgent} onOpenChange={(open) => { if (!open) setTeamDialogAgent(null); }}>
        <DialogContent className="max-w-lg max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UsersRound className="h-5 w-5 text-emerald-500" />
              {teamDialogAgent?.agent_name}'s Team
            </DialogTitle>
            <DialogDescription>
              Select team members for this leader
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 max-h-[50vh] overflow-y-auto space-y-1">
            {teamLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              agents
                .filter((a) => a.id !== teamDialogAgent?.id && a.role !== "admin")
                .map((agent) => (
                  <label
                    key={agent.id}
                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                      teamMembers.includes(agent.id) ? "bg-emerald-50 border border-emerald-200" : "hover:bg-muted/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={teamMembers.includes(agent.id)}
                      onChange={() => toggleTeamMember(agent.id)}
                      className="rounded border-gray-300"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{agent.agent_name}</p>
                      <p className="text-xs text-muted-foreground">{agent.agent_id} • {agent.lob || "No LOB"}</p>
                    </div>
                  </label>
                ))
            )}
          </div>
          <div className="text-sm text-muted-foreground">
            {teamMembers.length} member{teamMembers.length !== 1 ? "s" : ""} selected
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTeamDialogAgent(null)}>Cancel</Button>
            <Button onClick={handleSaveTeam} disabled={teamSaving} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {teamSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Team
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
