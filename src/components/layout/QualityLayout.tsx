import { ReactNode, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  MessagesSquare, FileText, MapPin, LogOut, ClipboardList,
  ChevronLeft, ChevronRight, RefreshCw, Loader2, ShieldAlert
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, logout } from "@/hooks/useAuth";

interface NavItem {
  label: string;
  icon: React.ElementType;
  path: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "← Home", icon: ChevronLeft, path: "/" },
  { label: "Conversations", icon: MessagesSquare, path: "/conversations" },
  { label: "Quiz Results", icon: ClipboardList, path: "/quality-quiz-results" },
];

interface QualityLayoutProps {
  children: ReactNode;
  userName?: string;
  onRefresh?: () => void;
}

export function QualityLayout({ children, userName, onRefresh }: QualityLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const { isQuality, isAdmin, isLoading, isLoggedIn } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isLoggedIn || (!isQuality && !isAdmin)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="bg-card rounded-xl border border-border/50 shadow-lg p-8 text-center space-y-4 max-w-sm w-full">
          <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-7 w-7 text-destructive" />
          </div>
          <h2 className="text-xl font-bold text-foreground">الجلسة انتهت</h2>
          <p className="text-sm text-muted-foreground">
            انتهت صلاحية جلستك أو ليس لديك صلاحيات الوصول.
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
      <aside
        className={cn(
          "bg-sidebar-gradient flex flex-col transition-all duration-300 sticky top-0 h-screen z-20",
          collapsed ? "w-16" : "w-56"
        )}
      >
        <div className="p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <span className="text-lg">🛒</span>
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <p className="text-sm font-bold text-white truncate">Quality Panel</p>
              <p className="text-[10px] text-white/60 truncate">Seoudi Super Market</p>
            </div>
          )}
        </div>

        {!collapsed && userName && (
          <div className="mx-3 mb-3 px-3 py-2 rounded-lg bg-white/10">
            <p className="text-xs text-white/70">Welcome</p>
            <p className="text-sm font-semibold text-white truncate">{userName}</p>
          </div>
        )}

        <nav className="flex-1 px-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200",
                  isActive
                    ? "bg-white/20 text-white font-semibold shadow-sm"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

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

      <main className="flex-1 flex flex-col min-h-screen overflow-x-hidden">
        <header className="sticky top-0 z-10 glass border-b border-border/50 px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            {onRefresh && (
              <Button variant="ghost" size="sm" onClick={onRefresh} className="gap-2 text-muted-foreground hover:text-primary">
                <RefreshCw className="h-4 w-4" />
                <span className="hidden sm:inline">Update</span>
              </Button>
            )}
            {userName && (
              <span className="text-sm text-muted-foreground hidden sm:block">
                🔍 <span className="text-primary font-semibold">{userName}</span>
              </span>
            )}
            <Button variant="outline" size="sm" onClick={logout} className="gap-2 text-muted-foreground">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </header>

        <div className="flex-1 p-6">
          {children}
        </div>

        <div className="px-6 py-4 text-center text-xs text-muted-foreground">
          Powered By: Passant Sayed
        </div>
      </main>
    </div>
  );
}
