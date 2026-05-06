import { useState, useEffect, useRef, useCallback } from "react";
import { Bell, X, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface Notification {
  id: string;
  message: string;
  time: string;
  read: boolean;
}

const STORAGE_KEY = "saudi_notifications";
const MAX_NOTIFICATIONS = 50;

function loadNotifications(): Notification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveNotifications(notifications: Notification[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications.slice(0, MAX_NOTIFICATIONS)));
}

function formatNotifTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "الآن";
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} ساعة`;
  return d.toLocaleDateString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>(loadNotifications);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter(n => !n.read).length;

  // Update document title with unread count
  useEffect(() => {
    const baseTitle = "Saudi App";
    document.title = unreadCount > 0 ? `(${unreadCount}) ${baseTitle}` : baseTitle;
    return () => { document.title = baseTitle; };
  }, [unreadCount]);

  const addNotification = useCallback((message: string) => {
    const notif: Notification = {
      id: crypto.randomUUID(),
      message,
      time: new Date().toISOString(),
      read: false,
    };
    setNotifications(prev => {
      const updated = [notif, ...prev].slice(0, MAX_NOTIFICATIONS);
      saveNotifications(updated);
      return updated;
    });
  }, []);

  // Subscribe to daily_updates realtime changes
  useEffect(() => {
    const channel = supabase
      .channel("daily-updates-notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "daily_updates" },
        () => addNotification("📢 تم إضافة تحديث جديد في التحديثات اليومية")
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "daily_updates" },
        () => addNotification("📝 تم تعديل التحديثات اليومية")
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [addNotification]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const markAllRead = () => {
    setNotifications(prev => {
      const updated = prev.map(n => ({ ...n, read: true }));
      saveNotifications(updated);
      return updated;
    });
  };

  const clearAll = () => {
    setNotifications([]);
    saveNotifications([]);
  };

  const handleBellClick = () => {
    setOpen(prev => !prev);
    if (!open) {
      // Mark all as read when opening
      markAllRead();
    }
  };

  return (
    <div className="fixed top-4 left-4 z-[9999]" ref={dropdownRef} dir="rtl">
      {/* Bell Button */}
      <button
        onClick={handleBellClick}
        className={cn(
          "relative w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 shadow-lg",
          "bg-background border border-border hover:bg-muted",
          unreadCount > 0 && "ring-2 ring-red-400 ring-offset-2 ring-offset-background"
        )}
      >
        <Bell className={cn("h-5 w-5", unreadCount > 0 ? "text-red-500" : "text-muted-foreground")} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute top-12 left-0 w-80 max-h-[400px] rounded-xl border border-border bg-background shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
            <h3 className="text-sm font-bold text-foreground">الإشعارات</h3>
            <div className="flex items-center gap-1">
              {notifications.length > 0 && (
                <button
                  onClick={clearAll}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                  title="مسح الكل"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Notifications List */}
          <div className="overflow-y-auto max-h-[340px]">
            {notifications.length === 0 ? (
              <div className="py-12 text-center">
                <Bell className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">لا توجد إشعارات</p>
              </div>
            ) : (
              notifications.map(notif => (
                <div
                  key={notif.id}
                  className={cn(
                    "px-4 py-3 border-b border-border/50 last:border-0 transition-colors",
                    !notif.read && "bg-primary/5"
                  )}
                >
                  <p className="text-sm text-foreground">{notif.message}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">{formatNotifTime(notif.time)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
