import { useState, useEffect } from "react";
import { Bell, Calendar, AlertCircle, Plus, Pencil, Trash2, Send, Loader2, X, MoreVertical, Sparkles } from "lucide-react";
import { secureInvoke } from "@/lib/secureInvoke";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface DailyUpdate {
  id: string;
  content: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

// Convert Arabic/Eastern digits (٠١٢٣٤٥٦٧٨٩ / ۰۱۲۳۴۵۶۷۸۹) to English digits
function toEnglishDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

// Parse title from stored content (title\n===\ncontent)
function unpackContent(raw: string): { title: string; body: string } {
  const sepIdx = raw.indexOf("\n===\n");
  if (sepIdx !== -1) return { title: raw.slice(0, sepIdx), body: raw.slice(sepIdx + 5) };
  return { title: "", body: raw };
}

// Convert markdown table to HTML
// Process inline markdown (bold)
function processInline(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '<strong class="text-indigo-800 font-bold">$1</strong>');
}

function renderMarkdownTable(text: string): string {
  const lines = text.split("\n");
  let html = "";
  let inTable = false;
  let headerDone = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const cells = trimmed.slice(1, -1).split("|").map(c => processInline(c.trim()));
      if (cells.every(c => /^[-:]+$/.test(c))) {
        headerDone = true;
        continue;
      }
      if (!inTable) {
        html += '<table class="update-table">';
        inTable = true;
      }
      const tag = !headerDone ? "th" : "td";
      html += "<tr>" + cells.map(c => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
      if (!headerDone) headerDone = false;
    } else {
      if (inTable) {
        html += "</table>";
        inTable = false;
        headerDone = false;
      }
      if (trimmed) {
        html += `<p>${processInline(trimmed)}</p>`;
      }
    }
  }
  if (inTable) html += "</table>";
  return html;
}

export function DailyUpdatesSidebar() {
  const [updates, setUpdates] = useState<DailyUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [canWrite, setCanWrite] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const reprocessUpdate = async (update: DailyUpdate) => {
    setProcessingId(update.id);
    try {
      const { title, body } = unpackContent(update.content);
      const { error } = await secureInvoke("secure-data", {
        body: { action: "editDailyUpdate", updateId: update.id, content: body, title },
      });
      if (error) throw error;
      toast.success("تم معالجة التحديث بنجاح");
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في المعالجة");
    } finally {
      setProcessingId(null);
    }
  };

  const fetchUpdates = async () => {
    try {
      const { data, error } = await secureInvoke("secure-data", {
        body: { action: "getDailyUpdates" },
      });
      if (error) throw error;
      setUpdates(data?.updates || []);
    } catch (e) {
      console.error("Failed to load daily updates:", e);
    } finally {
      setLoading(false);
    }
  };

  const checkPermission = async () => {
    try {
      const { data } = await secureInvoke("secure-data", {
        body: { action: "checkDailyUpdatesPermission" },
      });
      setCanWrite(data?.canWrite === true);
    } catch {
      setCanWrite(false);
    }
  };

  useEffect(() => {
    fetchUpdates();
    checkPermission();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchUpdates();
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const createUpdate = async () => {
    if (!newContent.trim()) return;
    setCreating(true);
    try {
      const { error } = await secureInvoke("secure-data", {
        body: { action: "createDailyUpdate", content: newContent.trim(), title: newTitle.trim() },
      });
      if (error) throw error;
      toast.success("تم نشر التحديث");
      setNewContent("");
      setNewTitle("");
      setShowCreate(false);
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في النشر");
    } finally {
      setCreating(false);
    }
  };

  const saveEdit = async () => {
    if (!editingId || !editContent.trim()) return;
    setSaving(true);
    try {
      const { error } = await secureInvoke("secure-data", {
        body: { action: "editDailyUpdate", updateId: editingId, content: editContent.trim(), title: editTitle.trim() },
      });
      if (error) throw error;
      toast.success("تم تعديل التحديث");
      setEditingId(null);
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في التعديل");
    } finally {
      setSaving(false);
    }
  };

  const hideUpdate = async (updateId: string) => {
    try {
      const { error } = await secureInvoke("secure-data", {
        body: { action: "deleteDailyUpdate", updateId },
      });
      if (error) throw error;
      toast.success("تم حذف التحديث");
      setDeleteTarget(null);
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في الحذف");
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const isToday =
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();
    const time = date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    if (isToday) return `Today – ${time}`;
    return `${date.toLocaleDateString("en-US", { day: "numeric", month: "short" })} – ${time}`;
  };

  const latestUpdate = updates.length > 0 ? updates[0] : null;

  return (
    <div className="bg-white rounded-xl border border-indigo-200/60 shadow-sm overflow-hidden h-full flex flex-col" dir="rtl">
      {/* Row 1: Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-gradient-to-l from-indigo-50/80 to-violet-50/60">
        <div className="w-8 flex-shrink-0">
          {canWrite && !showCreate && !editingId && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-100/50">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-[140px]">
                <DropdownMenuItem onClick={() => setShowCreate(true)} className="gap-2 text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  إضافة تحديث
                </DropdownMenuItem>
                {latestUpdate && (
                  <>
                    <DropdownMenuItem
                      onClick={() => {
                        const { title, body } = unpackContent(latestUpdate.content);
                        setEditingId(latestUpdate.id);
                        setEditTitle(title);
                        setEditContent(body);
                      }}
                      className="gap-2 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      تعديل آخر تحديث
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setDeleteTarget(latestUpdate.id)}
                      className="gap-2 text-xs text-red-600 focus:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف آخر تحديث
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm">
            <Bell className="h-3.5 w-3.5" />
          </div>
          <h2 className="font-bold text-base text-indigo-800 tracking-wide">Daily Updates</h2>
        </div>

        <div className="w-8 flex-shrink-0" />
      </div>

      {/* Row 2: Content */}
      <div className="px-3 py-2 border-t border-indigo-100/60 flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div className="flex items-center gap-2 justify-center py-1">
            <div className="w-3.5 h-3.5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-[10px] text-indigo-500">جاري التحميل...</span>
          </div>
        ) : editingId ? (
          <div className="space-y-2">
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="text-sm border-indigo-200 focus:border-indigo-400 rounded-lg font-semibold"
              dir="rtl"
              autoFocus
              placeholder="عنوان التحديث (اختياري)"
            />
            <Textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="min-h-[80px] text-sm border-indigo-200 focus:border-indigo-400 rounded-lg resize-none"
              dir="rtl"
              placeholder="الصق المحتوى هنا... الذكاء الاصطناعي هينسقه تلقائياً"
            />
            <div className="flex gap-2 justify-end">
              <Button size="sm" variant="ghost" className="h-7 text-xs px-3" onClick={() => setEditingId(null)}>
                إلغاء
              </Button>
              <Button size="sm" className="h-7 text-xs px-3 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={saveEdit} disabled={saving}>
                {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : "حفظ وتنسيق"}
              </Button>
            </div>
          </div>
        ) : showCreate ? (
          <div className="space-y-2">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="text-sm border-indigo-200 focus:border-indigo-400 rounded-lg font-semibold"
              dir="rtl"
              autoFocus
              placeholder="عنوان التحديث (مثال: السمك المتوفر في الفروع)"
            />
            <Textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="الصق المحتوى هنا... الذكاء الاصطناعي هينسقه تلقائياً"
              className="min-h-[80px] text-sm border-indigo-200 focus:border-indigo-400 rounded-lg resize-none"
              dir="rtl"
            />
            <div className="flex gap-2 justify-end">
              <Button size="sm" variant="ghost" className="h-7 text-xs px-3" onClick={() => { setShowCreate(false); setNewContent(""); setNewTitle(""); }}>
                <X className="h-3 w-3 ml-1" /> إلغاء
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs px-3 bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={createUpdate}
                disabled={creating || !newContent.trim()}
              >
                {creating ? <Loader2 className="h-3 w-3 animate-spin" /> : <><Send className="h-3 w-3 ml-1" /> نشر وتنسيق</>}
              </Button>
            </div>
          </div>
        ) : updates.length === 0 ? (
          <div className="flex items-center justify-center gap-1.5 py-1">
            <AlertCircle className="h-4 w-4 text-indigo-400" />
            <span className="text-[11px] text-indigo-500">لا توجد تحديثات لليوم · No updates for today</span>
          </div>
        ) : (
          <div className="space-y-3">
            {updates.map((update) => {
              const { title, body } = unpackContent(update.content);
              const hasTable = body.includes("|");
              return (
                <div key={update.id} className="group">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      {title && (
                        <p className="font-bold text-sm text-indigo-800 mb-1.5">📋 {toEnglishDigits(title)}</p>
                      )}
                      {hasTable ? (
                        <div
                          className="daily-update-table text-xs"
                          dir="rtl"
                          dangerouslySetInnerHTML={{ __html: toEnglishDigits(renderMarkdownTable(body)) }}
                        />
                      ) : (
                        <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">{toEnglishDigits(body)}</p>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-indigo-500 flex items-center gap-0.5">
                          <Calendar className="h-2.5 w-2.5" />
                          {formatDate(update.created_at)}
                        </span>
                        {update.updated_at !== update.created_at && (
                          <span className="text-[10px] text-indigo-400">✏️ معدّل {formatDate(update.updated_at)}</span>
                        )}
                      </div>
                    </div>
                    {canWrite && (
                      <div className="flex items-center gap-1 flex-shrink-0 mt-1">
                        <button
                          onClick={() => reprocessUpdate(update)}
                          disabled={processingId === update.id}
                          className="p-1 text-amber-500 hover:text-amber-700 transition-colors rounded hover:bg-amber-50 disabled:opacity-50"
                          title="معالجة بالذكاء الاصطناعي"
                        >
                          {processingId === update.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => {
                            const u = unpackContent(update.content);
                            setEditingId(update.id);
                            setEditTitle(u.title);
                            setEditContent(u.body);
                          }}
                          className="p-1 text-indigo-400 hover:text-indigo-600 transition-colors rounded hover:bg-indigo-50"
                          title="تعديل"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(update.id)}
                          className="p-1 text-indigo-400 hover:text-red-500 transition-colors rounded hover:bg-red-50"
                          title="حذف"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف التحديث؟</AlertDialogTitle>
            <AlertDialogDescription>سيتم إخفاء التحديث من الموظفين.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && hideUpdate(deleteTarget)}>حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
