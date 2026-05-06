import { useState, useEffect, useMemo } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Bell, Clock, User, Loader2, Eye, EyeOff, Trash2,
  Calendar, PenLine, Plus, BarChart3, RefreshCw, MapPin
} from "lucide-react";
import { AuditDiffView, ReadableContent, computeDiff } from "@/components/admin/AuditDiffView";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DailyUpdate {
  id: string;
  content: string;
  created_by: string;
  created_by_name: string;
  is_visible: boolean;
  created_at: string;
  updated_at: string;
}

interface AuditEntry {
  id: string;
  update_id: string | null;
  action: string;
  old_content: string | null;
  new_content: string | null;
  performed_by: string;
  performed_by_name: string;
  performed_at: string;
}

// Shift day: 8:00 AM → 2:00 AM next day (Egypt time UTC+2)
function getShiftDay(dateStr: string): string {
  const d = new Date(dateStr);
  const egyptOffset = 2 * 60;
  const utcMs = d.getTime() + d.getTimezoneOffset() * 60000;
  const egyptDate = new Date(utcMs + egyptOffset * 60000);
  const hour = egyptDate.getHours();
  if (hour < 8) {
    egyptDate.setDate(egyptDate.getDate() - 1);
  }
  return `${egyptDate.getFullYear()}-${String(egyptDate.getMonth() + 1).padStart(2, "0")}-${String(egyptDate.getDate()).padStart(2, "0")}`;
}

function formatShiftLabel(shiftKey: string): string {
  const [y, m, d] = shiftKey.split("-").map(Number);
  const months = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const date = new Date(y, m - 1, d);
  return `${days[date.getDay()]} ${d} ${months[m - 1]} ${y}`;
}

// Represents an initial addition entry for display
interface InitialAddition {
  id: string;
  heading: string; // topic/title name
  branch: string;
  products: string[];
  time: string;
  performedBy: string;
  performedAt: string; // raw date for sorting
  updateId: string;
}

// Represents a modification entry for display
interface Modification {
  id: string;
  auditEntry: AuditEntry;
  updateId: string;
}

export default function DailyUpdatesManagement() {
  const { user } = useAuth();
  const [updates, setUpdates] = useState<DailyUpdate[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDeleteAll, setShowDeleteAll] = useState(false);
  const [deletingEntry, setDeletingEntry] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const today = new Date().toISOString().split("T")[0];
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState("");

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [updatesRes, auditRes] = await Promise.all([
        secureInvoke("secure-data", { body: { action: "getAllDailyUpdates" } }),
        secureInvoke("secure-data", { body: { action: "getDailyUpdatesAudit" } }),
      ]);
      if (updatesRes.data?.updates) setUpdates(updatesRes.data.updates);
      if (auditRes.data?.audit) setAudit(auditRes.data.audit);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  };

  // Classify audit entries into initial additions and modifications
  const { dayData, filteredDays } = useMemo(() => {
    // Build a map of update_id → current processed content
    const updateContentMap = new Map<string, string>();
    for (const u of updates) {
      updateContentMap.set(u.id, u.content);
    }

    // Also build a map: for each update_id, find the LAST audit entry's new_content (processed version)
    const lastAuditContent = new Map<string, string>();
    const sortedAudit = [...audit].sort((a, b) => new Date(a.performed_at).getTime() - new Date(b.performed_at).getTime());
    for (const entry of sortedAudit) {
      if (entry.update_id && entry.new_content) {
        lastAuditContent.set(entry.update_id, entry.new_content);
      }
    }

    // Group audit by shift day
    const byDay: Record<string, AuditEntry[]> = {};
    for (const entry of audit) {
      const day = getShiftDay(entry.performed_at);
      if (!byDay[day]) byDay[day] = [];
      byDay[day].push(entry);
    }

    let days = Object.keys(byDay).sort((a, b) => b.localeCompare(a));
    if (dateFrom) days = days.filter(d => d >= dateFrom);
    if (dateTo) days = days.filter(d => d <= dateTo);

    const result: Record<string, { additions: InitialAddition[]; modifications: Modification[] }> = {};

    for (const day of days) {
      const additions: InitialAddition[] = [];
      const modifications: Modification[] = [];
      const entries = byDay[day] || [];

      for (const entry of entries) {
        if (entry.action === "created") {
          // Use the PROCESSED content: prefer current update content, then last audit, then raw
          const updateId = entry.update_id || entry.id;
          const processedContent = updateContentMap.get(updateId) || lastAuditContent.get(updateId) || entry.new_content;
          const parsed = parseContentForBranches(processedContent);
          for (const item of parsed) {
            additions.push({
              id: `${entry.id}-${item.branch}`,
              heading: item.heading,
              branch: item.branch,
              products: item.products,
              time: formatTime(entry.performed_at),
              performedBy: entry.performed_by_name,
              performedAt: entry.performed_at,
              updateId,
            });
          }
        } else if (entry.action === "updated") {
          // Compute diff to separate new branches (→ additions) from modifications
          const diffGroups = computeDiff(entry.old_content, entry.new_content);
          
          let hasModifications = false;
          for (const group of diffGroups) {
            if (group.type === "added" && group.afterBranch) {
              // New branch added → goes to additions
              additions.push({
                id: `${entry.id}-added-${group.afterBranch.name}`,
                heading: group.afterBranch.topicName || group.subtitle || "",
                branch: group.afterBranch.name,
                products: group.afterBranch.products,
                time: formatTime(entry.performed_at),
                performedBy: entry.performed_by_name,
                performedAt: entry.performed_at,
                updateId: entry.update_id || entry.id,
              });
            } else {
              // modified or removed → goes to modifications
              hasModifications = true;
            }
          }

          if (hasModifications) {
            modifications.push({
              id: entry.id,
              auditEntry: entry,
              updateId: entry.update_id || entry.id,
            });
          }
        } else if (["hidden", "auto_hidden", "bulk_deleted"].includes(entry.action)) {
          // Deletions go to modifications tab
          modifications.push({
            id: entry.id,
            auditEntry: entry,
            updateId: entry.update_id || entry.id,
          });
        }
      }

      // Sort additions by time
      additions.sort((a, b) => new Date(a.performedAt).getTime() - new Date(b.performedAt).getTime());

      result[day] = { additions, modifications };
    }

    return { dayData: result, filteredDays: days };
  }, [audit, dateFrom, dateTo]);

  // Stats
  const rangeStats = useMemo(() => {
    let additionsCount = 0, modificationsCount = 0;
    for (const day of filteredDays) {
      const d = dayData[day];
      if (d) {
        additionsCount += d.additions.length;
        modificationsCount += d.modifications.length;
      }
    }
    return { additionsCount, modificationsCount, total: additionsCount + modificationsCount };
  }, [filteredDays, dayData]);

  const deleteAllUpdates = async () => {
    setDeleting(true);
    try {
      const { data, error } = await secureInvoke("secure-data", {
        body: { action: "deleteAllDailyUpdates" },
      });
      if (error) throw error;
      toast.success(`تم مسح ${data?.deletedCount || 0} سجل من الداشبورد`);
      setShowDeleteAll(false);
      fetchAll();
    } catch (e: any) {
      toast.error(e.message || "فشل في الحذف");
    } finally {
      setDeleting(false);
    }
  };

  const deleteEntry = async (updateId: string) => {
    setDeleting(true);
    try {
      const { error } = await secureInvoke("secure-data", {
        body: { action: "deleteAuditEntry", updateId },
      });
      if (error) throw error;
      toast.success("تم مسح السجل من الداشبورد");
      setDeletingEntry(null);
      fetchAll();
    } catch (e: any) {
      toast.error(e.message || "فشل في الحذف");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout userName={user?.name} onRefresh={fetchAll}>
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout userName={user?.name} onRefresh={fetchAll}>
      <div className="space-y-5 max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">سجل التحديثات اليومية</h1>
              <p className="text-sm text-muted-foreground">الشيفت: 8:00 ص → 2:00 ص</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-muted/50 rounded-lg px-3 py-1.5">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36 h-8 text-xs border-0 bg-transparent" />
              <span className="text-muted-foreground text-xs">→</span>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36 h-8 text-xs border-0 bg-transparent" />
            </div>
            <Button size="sm" variant="outline" onClick={fetchAll} disabled={loading} className="gap-1.5 h-8">
              <RefreshCw className="h-3.5 w-3.5" /> تحديث
            </Button>
            {(updates.length > 0 || audit.length > 0) && (
              <Button variant="destructive" size="sm" onClick={() => setShowDeleteAll(true)} className="gap-1.5 h-8">
                <Trash2 className="h-3.5 w-3.5" /> مسح السجل
              </Button>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <Card className="border-emerald-200/50">
            <CardContent className="py-3 px-4 text-center">
              <div className="text-2xl font-bold text-emerald-600">{rangeStats.additionsCount}</div>
              <div className="text-xs text-muted-foreground flex items-center justify-center gap-1 mt-1">
                <Plus className="h-3 w-3" /> إضافة أولية
              </div>
            </CardContent>
          </Card>
          <Card className="border-blue-200/50">
            <CardContent className="py-3 px-4 text-center">
              <div className="text-2xl font-bold text-blue-600">{rangeStats.modificationsCount}</div>
              <div className="text-xs text-muted-foreground flex items-center justify-center gap-1 mt-1">
                <PenLine className="h-3 w-3" /> تعديل
              </div>
            </CardContent>
          </Card>
          <Card className="border-amber-200/50">
            <CardContent className="py-3 px-4 text-center">
              <div className="text-2xl font-bold text-amber-600">{rangeStats.total}</div>
              <div className="text-xs text-muted-foreground flex items-center justify-center gap-1 mt-1">
                <BarChart3 className="h-3 w-3" /> إجمالي
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="additions" dir="rtl">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="additions" className="gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              الإضافات الأولية ({rangeStats.additionsCount})
            </TabsTrigger>
            <TabsTrigger value="modifications" className="gap-1.5">
              <PenLine className="h-3.5 w-3.5" />
              التعديلات ({rangeStats.modificationsCount})
            </TabsTrigger>
          </TabsList>

          {/* === Tab 1: Initial Additions === */}
          <TabsContent value="additions" className="space-y-4 mt-4">
            {filteredDays.length === 0 ? (
              <Card><CardContent className="py-12 text-center"><p className="text-muted-foreground">لا توجد بيانات</p></CardContent></Card>
            ) : (
              filteredDays.map(day => {
                const { additions } = dayData[day] || { additions: [] };
                if (additions.length === 0) return null;

                return (
                  <Card key={day} className="border-border/60">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-emerald-600" />
                          <span dir="rtl" className="font-bold">{formatShiftLabel(day)}</span>
                        </div>
                        <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                          {additions.length} إضافة
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2" dir="rtl">
                        {additions.map((item, idx) => (
                          <div key={item.id} className="rounded-lg border border-emerald-200/60 bg-emerald-50/30 p-3 flex items-start gap-3">
                            <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                              {idx + 1}
                            </div>
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-[10px]">
                                  {item.heading || "بدون تصنيف"}
                                </Badge>
                                <div className="flex items-center gap-1 text-sm font-bold text-foreground">
                                  <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                                  {item.branch}
                                </div>
                                {item.products.length > 0 && (
                                  <Badge variant="outline" className="text-[10px]">
                                    {item.products.length} صنف
                                  </Badge>
                                )}
                              </div>
                              {item.products.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {item.products.map((p, pi) => (
                                    <Badge key={pi} variant="outline" className="text-[10px] font-normal">{p}</Badge>
                                  ))}
                                </div>
                              )}
                              <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                                <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{item.time}</span>
                                <span className="flex items-center gap-1"><User className="h-3 w-3" />{item.performedBy}</span>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                              onClick={() => setDeletingEntry(item.updateId)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* === Tab 2: Modifications === */}
          <TabsContent value="modifications" className="space-y-4 mt-4">
            {filteredDays.length === 0 ? (
              <Card><CardContent className="py-12 text-center"><p className="text-muted-foreground">لا توجد بيانات</p></CardContent></Card>
            ) : (
              filteredDays.map(day => {
                const { modifications } = dayData[day] || { modifications: [] };
                if (modifications.length === 0) return null;

                return (
                  <Card key={day} className="border-border/60">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-blue-600" />
                          <span dir="rtl" className="font-bold">{formatShiftLabel(day)}</span>
                        </div>
                        <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                          {modifications.length} تعديل
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3" dir="rtl">
                        {modifications.map((mod, idx) => {
                          const entry = mod.auditEntry;
                          const isDelete = ["hidden", "auto_hidden", "bulk_deleted"].includes(entry.action);

                          return (
                            <div key={mod.id} className="rounded-lg border border-blue-200/60 bg-blue-50/20 p-3 space-y-3">
                              {/* Header */}
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">
                                    {idx + 1}
                                  </div>
                                  <Badge className={isDelete ? "bg-red-100 text-red-700 border-red-200 text-[10px]" : "bg-blue-100 text-blue-700 border-blue-200 text-[10px]"}>
                                    {isDelete ? "حذف" : "تعديل"}
                                  </Badge>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                  onClick={() => setDeletingEntry(mod.updateId)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>

                              {/* Diff details with person/time on each card */}
                              <AuditDiffView
                                oldContent={entry.old_content}
                                newContent={entry.new_content}
                                action={entry.action}
                                performedBy={entry.performed_by_name}
                                performedAt={entry.performed_at}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Delete All Dialog */}
      <AlertDialog open={showDeleteAll} onOpenChange={setShowDeleteAll}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>مسح سجل الداشبورد؟</AlertDialogTitle>
            <AlertDialogDescription>سيتم مسح سجل الإضافات والتعديلات من الداشبورد فقط. التحديثات اليومية الظاهرة للموظفين لن تتأثر.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={deleteAllUpdates} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "مسح السجل"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Single Dialog */}
      <AlertDialog open={!!deletingEntry} onOpenChange={(open) => !open && setDeletingEntry(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>مسح هذا السجل من الداشبورد؟</AlertDialogTitle>
            <AlertDialogDescription>سيتم مسح سجل هذا التحديث من الداشبورد فقط. التحديث نفسه الظاهر للموظفين لن يتأثر.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={() => deletingEntry && deleteEntry(deletingEntry)} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "حذف"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

/**
 * Parse content string to extract branches with their topics for the additions tab.
 */
function parseContentForBranches(content: string | null): Array<{ heading: string; branch: string; products: string[] }> {
  if (!content?.trim()) return [];

  try {
    let payload = content.trim();
    let title = "";
    const separatorIndex = content.indexOf("\n===\n");
    if (separatorIndex !== -1) {
      title = content.slice(0, separatorIndex).trim();
      payload = content.slice(separatorIndex + 5).trim();
    }

    try {
      const parsed = JSON.parse(payload);
      const results: Array<{ heading: string; branch: string; products: string[] }> = [];

      if (parsed.topics && Array.isArray(parsed.topics)) {
        for (const topic of parsed.topics) {
          const topicName = String(topic.topicName || title || "بدون تصنيف").trim();
          if (topic.branches && Array.isArray(topic.branches)) {
            for (const branch of topic.branches) {
              const branchName = String(branch.name || "فرع بدون اسم").trim();
              const products: string[] = [];
              // Extract products
              if (Array.isArray(branch.products)) {
                for (const p of branch.products) {
                  const text = String(typeof p === "object" && p !== null ? (p.name || p.label || p.productName || JSON.stringify(p)) : p).trim();
                  if (text) products.push(text);
                }
              }
              // Extract branch notes as additional info
              if (branch.notes) {
                const noteText = String(typeof branch.notes === "object" ? JSON.stringify(branch.notes) : branch.notes).trim();
                if (noteText && noteText !== "null") products.push(noteText);
              }
              // If branch is unavailable and no products/notes, show availability
              if (products.length === 0 && branch.available === false) {
                products.push("غير متوفر");
              }
              results.push({ heading: topicName, branch: branchName, products });
            }
          }
        }
      }

      // Extract generalNotes
      if (parsed.generalNotes && Array.isArray(parsed.generalNotes)) {
        const notes = parsed.generalNotes
          .map((n: any) => String(typeof n === "object" && n !== null ? (n.text || n.note || JSON.stringify(n)) : n).trim())
          .filter((n: string) => n && n !== "null");
        if (notes.length > 0) {
          results.push({ heading: "ملاحظات عامة", branch: "ملاحظات", products: notes });
        }
      }

      // Extract supply items
      if (parsed.supply && Array.isArray(parsed.supply)) {
        for (const s of parsed.supply) {
          const label = String(s.label || "توريد").trim();
          const items = Array.isArray(s.items)
            ? s.items.map((i: any) => String(typeof i === "object" ? JSON.stringify(i) : i).trim()).filter(Boolean)
            : [];
          if (items.length > 0) {
            results.push({ heading: "التوريدات", branch: label, products: items });
          }
        }
      }

      return results.length > 0 ? results : [{ heading: title || "تحديث", branch: "محتوى عام", products: [] }];
    } catch {
      return [{ heading: title || "تحديث", branch: "محتوى عام", products: [] }];
    }
  } catch {
    return [];
  }
}
