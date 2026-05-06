import { ReactNode, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Users, HelpCircle, ClipboardList,
  MessageSquare, BarChart3, FileText, MessagesSquare, LogOut,
  ChevronLeft, ChevronRight, Search, RefreshCw, Trash2, Download, Activity,
  ShieldAlert, Loader2, BookOpen, Bell, MapPin, ChevronDown, TrendingUp,
  Database, FileDown, HeartPulse, UserCog
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth, logout } from "@/hooks/useAuth";

interface NavItem {
  label: string;
  icon: React.ElementType;
  path?: string;
  children?: NavItem[];
  iconColor?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/", iconColor: "text-sky-400" },
  { label: "Analytics", icon: TrendingUp, path: "/analytics", iconColor: "text-violet-400" },
  { label: "Conversations", icon: MessagesSquare, path: "/conversations", iconColor: "text-emerald-400" },
  { label: "Quizzes", icon: HelpCircle, path: "/question-bank", iconColor: "text-amber-400" },
  { label: "Magazine", icon: BookOpen, path: "/magazine-management", iconColor: "text-rose-400" },
  { label: "Zone Sheet", icon: MapPin, path: "/zone-sheet", iconColor: "text-blue-400" },
  { label: "Daily Updates", icon: Bell, path: "/daily-updates", iconColor: "text-orange-400" },
  { label: "All Data", icon: Database, path: "/all-data", iconColor: "text-teal-400" },
  { label: "Usage Stats", icon: BarChart3, path: "/usage-stats", iconColor: "text-indigo-400" },
  { label: "Data Export", icon: FileDown, path: "/data-export", iconColor: "text-cyan-400" },
  { label: "System Health", icon: HeartPulse, path: "/health", iconColor: "text-green-400" },
  { label: "Agent Management", icon: UserCog, path: "/agent-management", iconColor: "text-pink-400" },
];

interface AdminLayoutProps {
  children: ReactNode;
  userName?: string;
  onRefresh?: () => void;
  headerExtra?: ReactNode;
}

export function AdminLayout({ children, userName, onRefresh, headerExtra }: AdminLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ "Zone Sheet": true });
  const { isAdmin, isLoading, isLoggedIn } = useAuth();

  // Show loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Session expired or not logged in
  if (!isLoggedIn || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="bg-card rounded-xl border border-border/50 shadow-lg p-8 text-center space-y-4 max-w-sm w-full">
          <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-7 w-7 text-destructive" />
          </div>
          <h2 className="text-xl font-bold text-foreground">الجلسة انتهت</h2>
          <p className="text-sm text-muted-foreground">
            انتهت صلاحية جلستك أو ليس لديك صلاحيات الوصول. يرجى تسجيل الدخول مرة أخرى.
          </p>
          <Button onClick={() => { logout(); }} className="w-full gap-2">
            <LogOut className="h-4 w-4" />
            تسجيل الدخول
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-main-gradient flex" dir="ltr">
      {/* Sidebar */}
      <aside
        className={cn(
          "bg-sidebar-gradient flex flex-col transition-all duration-300 sticky top-0 h-screen z-20",
          collapsed ? "w-16" : "w-56"
        )}
      >
        {/* Logo */}
        <div className="p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <span className="text-lg">🛒</span>
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <p className="text-sm font-bold text-white truncate">Admin Control</p>
              <p className="text-[10px] text-white/60 truncate">Seoudi Super Market</p>
            </div>
          )}
        </div>

        {/* User badge */}
        {!collapsed && userName && (
          <div className="mx-3 mb-3 px-3 py-2 rounded-lg bg-white/10">
            <p className="text-xs text-white/70">Welcome</p>
            <p className="text-sm font-semibold text-white truncate">{userName}</p>
          </div>
        )}

        {/* Nav */}
        <nav className="flex-1 px-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            if (item.children) {
              const isGroupOpen = openGroups[item.label] ?? false;
              const isChildActive = item.children.some(c => location.pathname === c.path);
              return (
                <div key={item.label}>
                  <button
                    onClick={() => setOpenGroups(prev => ({ ...prev, [item.label]: !prev[item.label] }))}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200",
                      isChildActive
                        ? "bg-white/20 text-white font-semibold shadow-sm"
                        : "text-white/70 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <item.icon className={cn("h-4 w-4 shrink-0", isChildActive ? "text-white" : item.iconColor || "text-white/70")} />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1 text-left">{item.label}</span>
                        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isGroupOpen && "rotate-180")} />
                      </>
                    )}
                  </button>
                  {isGroupOpen && !collapsed && (
                    <div className="ml-4 mt-0.5 space-y-0.5">
                      {item.children.map(child => {
                        const isActive = location.pathname === child.path;
                        return (
                          <button
                            key={child.path}
                            onClick={() => navigate(child.path!)}
                            className={cn(
                              "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-200",
                              isActive
                                ? "bg-white/15 text-white font-semibold"
                                : "text-white/60 hover:bg-white/10 hover:text-white"
                            )}
                          >
                            <child.icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{child.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
            const isActive = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path!)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200",
                  isActive
                    ? "bg-white/20 text-white font-semibold shadow-sm"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                )}
              >
                <item.icon className={cn("h-4 w-4 shrink-0", isActive ? "text-white" : item.iconColor || "text-white/70")} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom */}
        <div className="p-2 space-y-1">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors text-sm"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-red-300/80 hover:bg-red-500/20 hover:text-red-200 transition-colors text-sm"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-screen overflow-x-hidden">
        {/* Top Bar */}
        <header className="sticky top-0 z-10 glass border-b border-border/50 px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            {onRefresh && (
              <Button variant="ghost" size="sm" onClick={onRefresh} className="gap-2 text-muted-foreground hover:text-primary">
                <RefreshCw className="h-4 w-4" />
                <span className="hidden sm:inline">Update</span>
              </Button>
            )}
            {headerExtra}
            {userName && (
              <span className="text-sm text-muted-foreground hidden sm:block">
                👑 <span className="text-primary font-semibold">{userName}</span>
              </span>
            )}
            <Button variant="outline" size="sm" onClick={logout} className="gap-2 text-muted-foreground">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-6">
          {children}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 text-center text-xs text-muted-foreground">
          Powered By: Passant Sayed
        </div>
      </main>
    </div>
  );
}
