import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Megaphone, Calendar, ChevronDown, ChevronUp, Truck, AlertTriangle, CheckCircle2, XCircle, Pencil, Plus, Loader2, X, Send, Sparkles, StickyNote, Tag, ArrowUp, ArrowDown } from "lucide-react";
import { QuickNavigation } from "@/components/chat/QuickNavigation";
import { secureInvoke } from "@/lib/secureInvoke";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface BranchData {
  name: string;
  available: boolean;
  products: string[];
  notes: string;
}

interface SupplyInfo {
  label: string;
  items: string[];
}

interface TopicData {
  topicName: string;
  branches: BranchData[];
}

interface ParsedUpdate {
  title: string;
  topics: TopicData[];
  supply: SupplyInfo[];
  generalNotes: string[];
}

interface DailyUpdate {
  id: string;
  content: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

function toEnglishDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
}

function normalizeTextList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];

  return values
    .map((value) => {
      if (typeof value === "string") return toEnglishDigits(value.trim());
      if (typeof value === "number" || typeof value === "boolean") return String(value);
      if (value && typeof value === "object") {
        const item = value as Record<string, unknown>;
        const preferredValue = item.productName ?? item.name ?? item.product ?? item.label ?? item.note ?? item.text ?? item.item ?? item.details;
        const notes = typeof item.notes === "string" && item.notes.trim() ? toEnglishDigits(item.notes.trim()) : "";
        if (typeof preferredValue === "string" && preferredValue.trim()) {
          const normalizedValue = toEnglishDigits(preferredValue.trim());
          return notes ? `${normalizedValue} (${notes})` : normalizedValue;
        }
        const anyStr = Object.values(item)
          .filter(v => typeof v === "string" && v.trim())
          .map(v => toEnglishDigits(String(v).trim()))
          .join(" - ");
        return anyStr || JSON.stringify(value);
      }
      return "";
    })
    .filter(Boolean);
}

function extractGeneralNotes(raw: string): string[] {
  return raw
    .split("\n")
    .map((line) => toEnglishDigits(line.trim()))
    .filter(Boolean)
    .map((line) => line.replace(/^[•\-]\s*/, "").trim())
    .filter(Boolean);
}

function parseUpdateContent(raw: string): ParsedUpdate | null {
  try {
    const normalizedRaw = toEnglishDigits(raw);
    const sepIdx = normalizedRaw.indexOf("\n===\n");
    const title = sepIdx !== -1 ? normalizedRaw.slice(0, sepIdx) : "";
    const body = sepIdx !== -1 ? normalizedRaw.slice(sepIdx + 5) : normalizedRaw;

    try {
      const json = JSON.parse(body.trim());
      
      if (json.topics) {
        const topics = (json.topics || []).map((t: any) => ({
          topicName: t.topicName || "المتوفر",
          branches: (t.branches || []).map((b: any) => ({
            name: typeof b.name === "string" ? toEnglishDigits(b.name) : "",
            available: b.available !== false,
            products: normalizeTextList(b.products),
            notes: typeof b.notes === "string" ? toEnglishDigits(b.notes) : "",
          })),
        }));
        // Collect branch notes into generalNotes too
        const branchNotes: string[] = [];
        for (const t of topics) {
          for (const b of t.branches) {
            if (b.notes && b.notes.trim()) {
              branchNotes.push(`${b.name}: ${b.notes}`);
            }
          }
        }
        const baseGeneralNotes = normalizeTextList(json.generalNotes);
        const allGeneralNotes = [...baseGeneralNotes, ...branchNotes.filter(n => !baseGeneralNotes.some(g => g.includes(n.split(": ").slice(1).join(": "))))];
        return {
          title: json.title || title,
          topics,
          supply: (json.supply || []).map((s: any) => ({
            label: typeof s.label === "string" ? toEnglishDigits(s.label) : "",
            items: normalizeTextList(s.items),
          })),
          generalNotes: allGeneralNotes,
        };
      }

      if (json.branches) {
        return {
          title,
          topics: [{
            topicName: "المتوفر",
            branches: (json.branches || []).map((b: any) => ({
              name: typeof b.name === "string" ? toEnglishDigits(b.name) : "",
              available: b.available !== false,
              products: normalizeTextList(b.products),
              notes: typeof b.notes === "string" ? toEnglishDigits(b.notes) : "",
            })),
          }],
          supply: (json.supply || []).map((s: any) => ({
            label: typeof s.label === "string" ? toEnglishDigits(s.label) : "",
            items: normalizeTextList(s.items),
          })),
          generalNotes: normalizeTextList(json.generalNotes),
        };
      }
    } catch { /* not JSON, parse legacy */ }

    const branches: BranchData[] = [];
    const supply: SupplyInfo[] = [];
    let currentBranch: BranchData | null = null;
    let inSupply = false;
    let currentSupply: SupplyInfo | null = null;

    for (const line of body.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (trimmed.includes("توريد")) {
        inSupply = true;
        currentSupply = { label: trimmed.replace("📍", "").replace("🚛", "").trim(), items: [] };
        supply.push(currentSupply);
        continue;
      }

      if (trimmed.startsWith("📍")) {
        if (currentBranch) branches.push(currentBranch);
        inSupply = false;
        currentBranch = { name: trimmed.replace("📍", "").trim(), available: true, products: [], notes: "" };
      } else if (trimmed.startsWith("•") || trimmed.startsWith("-")) {
        const item = trimmed.replace(/^[•\-]\s*/, "").trim();
        if (inSupply && currentSupply) {
          currentSupply.items.push(item);
        } else if (currentBranch) {
          if (item.includes("لا يوجد") || item.includes("لحين التوريد")) {
            currentBranch.available = false;
            currentBranch.notes = item;
          } else {
            currentBranch.products.push(item);
          }
        }
      }
    }
    if (currentBranch) branches.push(currentBranch);

    branches.forEach(b => {
      if (b.products.length === 0 && !b.notes) {
        b.available = false;
        b.notes = "لا توجد بيانات";
      }
    });

    const fallbackNotes = extractGeneralNotes(body);

    if (branches.length === 0) {
      if (fallbackNotes.length === 0 && supply.length === 0 && !title.trim()) return null;
      return { title, topics: [], supply, generalNotes: fallbackNotes };
    }

    return { title, topics: [{ topicName: "المتوفر", branches }], supply, generalNotes: [] };
  } catch {
    return null;
  }
}

export default function BranchAvailability() {
  const navigate = useNavigate();
  const [updates, setUpdates] = useState<DailyUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [canWrite, setCanWrite] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [featureDisabled, setFeatureDisabled] = useState(false);
  const [disabledMessage, setDisabledMessage] = useState("");

  // Edit states
  const [showEditor, setShowEditor] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const prevUpdateCountRef = useRef<number | null>(null);

  const fetchUpdates = useCallback(async () => {
    try {
      const { data, error } = await secureInvoke("secure-data", {
        body: { action: "getDailyUpdates" },
      });
      if (error) throw error;
      const newUpdates = data?.updates || [];
      
      // Notify if new updates arrived (not on first load)
      if (prevUpdateCountRef.current !== null && newUpdates.length > prevUpdateCountRef.current) {
        toast.info("📢 تم إضافة تحديث جديد!");
        // Browser notification
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("تحديثات جديدة", { body: "تم إضافة تحديث جديد في صفحة التحديثات", icon: "/placeholder.svg" });
        }
      }
      prevUpdateCountRef.current = newUpdates.length;
      setUpdates(newUpdates);
    } catch (e) {
      console.error("Failed to load updates:", e);
    } finally {
      setLoading(false);
    }
  }, []);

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

  const checkFeatureAvailability = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "daily_updates_enabled")
        .single();
      if (error) throw error;
      const config = data?.value as any;
      if (typeof config === "object" && config !== null && config.enabled === false) {
        setFeatureDisabled(true);
        setDisabledMessage(config.reason || "التحديثات اليومية مغلقة حالياً من قبل الإدارة.");
      } else {
        setFeatureDisabled(false);
        setDisabledMessage("");
      }
    } catch {
      setFeatureDisabled(false);
    }
  }, []);

  useEffect(() => {
    // Request notification permission
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
    fetchUpdates();
    checkPermission();
    checkFeatureAvailability();

    // Realtime subscription — instant updates without refresh
    const channel = supabase
      .channel("daily-updates-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "daily_updates" },
        () => {
          fetchUpdates();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "app_settings", filter: "key=eq.daily_updates_enabled" },
        () => {
          checkFeatureAvailability();
        }
      )
      .subscribe();

    // Fallback poll every 60 seconds
    const interval = setInterval(fetchUpdates, 60000);

    // Refetch on tab visibility change
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchUpdates();
        checkFeatureAvailability();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchUpdates, checkFeatureAvailability]);

  const saveUpdate = async () => {
    if (!editContent.trim()) return;
    setSaving(true);
    try {
      const action = editingId ? "editDailyUpdate" : "createDailyUpdate";
      const payload: any = { action, content: editContent.trim(), title: editTitle.trim() };
      if (editingId) payload.updateId = editingId;
      const { data, error } = await secureInvoke("secure-data", { body: payload });
      if (error) throw error;
      const tokens = data?.tokenUsage;
      const tokenMsg = tokens ? ` (${tokens.total_tokens} tokens — input: ${tokens.prompt_tokens}, output: ${tokens.completion_tokens})` : "";
      toast.success((editingId ? "تم تعديل التحديث" : "تم نشر التحديث") + tokenMsg);
      setShowEditor(false);
      setEditingId(null);
      setEditTitle("");
      setEditContent("");
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const reprocess = async (update: DailyUpdate) => {
    setProcessingId(update.id);
    try {
      const sepIdx = update.content.indexOf("\n===\n");
      const title = sepIdx !== -1 ? update.content.slice(0, sepIdx) : "";
      const body = sepIdx !== -1 ? update.content.slice(sepIdx + 5) : update.content;
      const { data, error } = await secureInvoke("secure-data", {
        body: { action: "editDailyUpdate", updateId: update.id, content: body, title },
      });
      if (error) throw error;
      const tokens = data?.tokenUsage;
      const tokenMsg = tokens ? ` (${tokens.total_tokens} tokens — input: ${tokens.prompt_tokens}, output: ${tokens.completion_tokens})` : "";
      toast.success("تم معالجة التحديث بنجاح" + tokenMsg);
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في المعالجة");
    } finally {
      setProcessingId(null);
    }
  };

  const deleteUpdate = async (id: string) => {
    try {
      const { error } = await secureInvoke("secure-data", {
        body: { action: "deleteDailyUpdate", updateId: id },
      });
      if (error) throw error;
      toast.success("تم حذف التحديث");
      setDeleteTarget(null);
      fetchUpdates();
    } catch (e: any) {
      toast.error(e.message || "فشل في الحذف");
    }
  };

  const moveUpdate = async (index: number, direction: "up" | "down") => {
    const newUpdates = [...updates];
    const swapIdx = direction === "up" ? index - 1 : index + 1;
    if (swapIdx < 0 || swapIdx >= newUpdates.length) return;
    [newUpdates[index], newUpdates[swapIdx]] = [newUpdates[swapIdx], newUpdates[index]];
    setUpdates(newUpdates);
    try {
      await secureInvoke("secure-data", {
        body: { action: "reorderDailyUpdates", orderedIds: newUpdates.map(u => u.id) },
      });
    } catch (e: any) {
      toast.error("فشل في تغيير الترتيب");
      fetchUpdates();
    }
  };

  const toggleSection = (key: string) => {
    setExpandedSections(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  // Convert JSON back to readable text for editing
  const jsonToReadableText = (jsonStr: string): string => {
    try {
      const data = JSON.parse(jsonStr);
      const lines: string[] = [];
      
      const topics = data.topics || (data.branches ? [{ topicName: "", branches: data.branches }] : []);
      for (const topic of topics) {
        for (const branch of (topic.branches || [])) {
          lines.push(`📍 ${branch.name}`);
          if (!branch.available && branch.notes) {
            lines.push(`- ${branch.notes}`);
          }
          for (const p of (branch.products || [])) {
            if (typeof p === 'object' && p !== null) {
              lines.push(`- ${(p as any).name || (p as any).product || JSON.stringify(p)}`);
            } else {
              lines.push(`- ${p}`);
            }
          }
        }
      }
      for (const s of (data.supply || [])) {
        lines.push(`🚛 ${s.label}`);
        for (const item of (s.items || [])) {
          lines.push(`- ${item}`);
        }
      }
      for (const note of (data.generalNotes || [])) {
        lines.push(`ملاحظة: ${note}`);
      }
      return lines.join("\n");
    } catch {
      return jsonStr;
    }
  };

  const startEdit = (update: DailyUpdate) => {
    const sepIdx = update.content.indexOf("\n===\n");
    const title = sepIdx !== -1 ? update.content.slice(0, sepIdx) : "";
    const body = sepIdx !== -1 ? update.content.slice(sepIdx + 5) : update.content;
    setEditTitle(title);
    setEditContent(jsonToReadableText(body));
    setEditingId(update.id);
    setShowEditor(true);
  };

  // Egypt timezone date with English numbers
  const egyptNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const today = `${egyptNow.getDate()} ${egyptNow.toLocaleDateString("ar-EG", { month: "long", timeZone: "Africa/Cairo" })} ${egyptNow.getFullYear()}`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-cyan-50 via-white to-teal-50 flex flex-col" dir="rtl">
      {/* Header */}
      <div className="bg-gradient-to-l from-teal-600 to-cyan-700 text-white px-4 py-3 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/")} className="text-white/80 hover:text-white text-sm">
            ← رجوع
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Megaphone className="h-6 w-6" />
          <h1 className="text-lg font-bold">تحديثات اليوم</h1>
        </div>
        <div className="w-16" />
      </div>

      {/* Date */}
      <div className="text-center py-3 bg-white/60 border-b border-teal-100">
        <div className="flex items-center justify-center gap-2 text-teal-700 text-sm font-medium">
          <Calendar className="h-4 w-4" />
          <span>اليوم : {today}</span>
        </div>
      </div>

      {/* Feature disabled overlay */}
      {featureDisabled && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center space-y-4 max-w-md">
            <div className="mx-auto w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
              <AlertTriangle className="h-8 w-8 text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-gray-800">التحديثات اليومية مغلقة</h2>
            <p className="text-gray-600">{disabledMessage || "التحديثات اليومية مغلقة حالياً من قبل الإدارة."}</p>
          </div>
        </div>
      )}

      {/* Admin: Add button */}
      {!featureDisabled && canWrite && !showEditor && (
        <div className="flex items-center gap-2 px-4 py-2 bg-white/40 border-b border-teal-100 justify-center">
          <Button size="sm" variant="outline" className="text-xs gap-1 border-teal-300 text-teal-700 hover:bg-teal-50" onClick={() => { setShowEditor(true); setEditingId(null); setEditTitle(""); setEditContent(""); }}>
            <Plus className="h-3.5 w-3.5" /> إضافة تحديث
          </Button>
        </div>
      )}

      {/* Editor */}
      {!featureDisabled && showEditor && (
        <div className="px-4 py-3 bg-white border-b border-teal-100 space-y-2">
          <Input
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="عنوان التحديث (مثال: الأسماك المتوفرة)"
            className="text-sm border-teal-200 focus:border-teal-400 font-semibold"
            dir="rtl"
          />
          <Textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            placeholder="الصق المحتوى هنا... الذكاء الاصطناعي هينسقه تلقائياً"
            className="min-h-[120px] text-sm border-teal-200 focus:border-teal-400 resize-none"
            dir="rtl"
          />
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="ghost" onClick={() => { setShowEditor(false); setEditingId(null); }}>إلغاء</Button>
            <Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white gap-1" onClick={saveUpdate} disabled={saving || !editContent.trim()}>
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              {editingId ? "حفظ وتنسيق" : "نشر وتنسيق"}
            </Button>
          </div>
        </div>
      )}

      {/* Content */}
      {!featureDisabled && <div className="flex-1 flex min-h-0">
        <div className="flex-1 overflow-y-auto px-4 py-4 max-w-5xl mx-auto w-full">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-teal-500" />
          </div>
        ) : updates.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <Megaphone className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm">لا توجد تحديثات لليوم</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {updates.map((update, updateIndex) => {
            const parsed = parseUpdateContent(update.content);
            if (!parsed) return null;

            return (
              <div key={update.id} className="bg-white rounded-2xl border border-teal-100 shadow-sm overflow-hidden">
                {/* Update header with title */}
                <div className="px-4 py-3 bg-gradient-to-l from-teal-50 to-cyan-50 border-b border-teal-100">
                  <div className="flex items-center justify-between">
                    {canWrite && (
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-500 hover:bg-gray-100" onClick={() => moveUpdate(updateIndex, "up")} disabled={updateIndex === 0}>
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-500 hover:bg-gray-100" onClick={() => moveUpdate(updateIndex, "down")} disabled={updateIndex === updates.length - 1}>
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-amber-600 hover:bg-amber-50" onClick={() => startEdit(update)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-purple-600 hover:bg-purple-50" onClick={() => reprocess(update)} disabled={!!processingId}>
                          {processingId === update.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500 hover:bg-red-50" onClick={() => setDeleteTarget(update.id)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                    {!canWrite && <div />}
                    <div className="flex-1 text-center">
                      {parsed.title && (
                        <h3 className="font-bold text-sm text-teal-800">{parsed.title}</h3>
                      )}
                      <p className="text-xs text-gray-400 mt-0.5">
                        {new Date(update.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Africa/Cairo" })}
                      </p>
                    </div>
                    {canWrite && <div className="w-24" />}
                  </div>
                </div>

                {/* Topics */}
                <div className="p-3 space-y-3">
                  {parsed.topics.map((topic, tidx) => (
                    <div key={tidx}>
                      {/* Topic header - only show if multiple topics */}
                      {parsed.topics.length > 1 && (
                        <div className="flex items-center gap-2 mb-2 px-1">
                          <Tag className="h-4 w-4 text-teal-500" />
                          <span className="font-bold text-sm text-teal-700">{topic.topicName}</span>
                        </div>
                      )}

                      {/* Branches */}
                      <div className="space-y-1.5">
                        {topic.branches.map((branch, bidx) => {
                          const key = `${update.id}-${tidx}-${bidx}`;
                          return (
                            <Collapsible key={key} open={expandedSections.has(key)} onOpenChange={() => toggleSection(key)}>
                              <CollapsibleTrigger className="w-full">
                                <div className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                                  branch.available
                                    ? "bg-white border-teal-200 hover:border-teal-300 hover:shadow-sm"
                                    : "bg-red-50/50 border-red-200 hover:border-red-300"
                                }`}>
                                  <div className="flex items-center gap-2">
                                    {branch.available ? (
                                      <CheckCircle2 className="h-5 w-5 text-teal-500" />
                                    ) : (
                                      <XCircle className="h-5 w-5 text-red-400" />
                                    )}
                                    <span className="font-bold text-sm text-gray-800">{branch.name}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {expandedSections.has(key) ? (
                                      <ChevronUp className="h-4 w-4 text-gray-400" />
                                    ) : (
                                      <ChevronDown className="h-4 w-4 text-gray-400" />
                                    )}
                                  </div>
                                </div>
                              </CollapsibleTrigger>
                              <CollapsibleContent>
                                <div className={`mx-2 p-3 rounded-b-xl border border-t-0 ${
                                  branch.available ? "bg-teal-50/30 border-teal-200" : "bg-red-50/30 border-red-200"
                                }`}>
                                  {branch.notes && (
                                    <div className={`flex items-center gap-2 text-sm mb-2 ${
                                      branch.available ? "text-amber-600" : "text-red-500"
                                    }`}>
                                      <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                                      <span>{branch.notes}</span>
                                    </div>
                                  )}
                                  {branch.products.length > 0 && (
                                    <div className="space-y-1">
                                      {branch.products.map((product, pidx) => (
                                        <div key={pidx} className="flex items-center gap-2 text-sm text-gray-700">
                                          <CheckCircle2 className="h-4 w-4 text-teal-400 flex-shrink-0" />
                                          <span>{product}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </CollapsibleContent>
                            </Collapsible>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {/* Supply section */}
                  {parsed.supply.length > 0 && (
                    <div className="pt-3 border-t border-teal-200">
                      <div className="flex items-center gap-2 justify-center mb-2">
                        <span className="font-bold text-sm text-gray-700">توريد اليوم</span>
                        <Truck className="h-5 w-5 text-amber-500" />
                      </div>
                      {parsed.supply.map((s, idx) => {
                        const key = `${update.id}-supply-${idx}`;
                        return (
                          <Collapsible key={key} open={expandedSections.has(key)} onOpenChange={() => toggleSection(key)}>
                            <CollapsibleTrigger className="w-full">
                              <div className="flex items-center justify-between p-2.5 rounded-lg bg-amber-50 border border-amber-200 hover:border-amber-300 mb-1 transition-all">
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="h-4 w-4 text-amber-500" />
                                  <span className="font-semibold text-sm text-gray-700">{s.label}</span>
                                </div>
                                <ChevronDown className="h-4 w-4 text-gray-400" />
                              </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <div className="mx-2 p-2.5 rounded-b-lg bg-amber-50/50 border border-t-0 border-amber-200 space-y-1">
                                {s.items.map((item, iidx) => (
                                  <div key={iidx} className="flex items-center gap-2 text-sm text-gray-600">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" />
                                    <span>{item}</span>
                                  </div>
                                ))}
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        );
                      })}
                    </div>
                  )}

                  {/* General Notes */}
                  {parsed.generalNotes.length > 0 && (
                    <div className="pt-3 border-t border-gray-200">
                      <div className="flex items-center gap-2 justify-center mb-2">
                        <span className="font-bold text-sm text-gray-700">ملاحظات عامة</span>
                        <StickyNote className="h-4 w-4 text-blue-500" />
                      </div>
                      <div className="space-y-1.5">
                        {parsed.generalNotes.map((note, nidx) => (
                          <div key={nidx} className="flex items-center gap-2 text-sm text-gray-600 bg-blue-50/50 rounded-lg p-2 border border-blue-100">
                            <AlertTriangle className="h-3.5 w-3.5 text-blue-400 flex-shrink-0" />
                            <span>{note}</span>
                            <AlertTriangle className="h-3.5 w-3.5 text-blue-400 flex-shrink-0" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        )}
       </div>
        <QuickNavigation
          currentChat="daily"
          onBackToSelection={() => navigate("/")}
          zoneChatAvailable={true}
          magazineVisible={true}
        />
      </div>}

      {/* Delete dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف التحديث؟</AlertDialogTitle>
            <AlertDialogDescription>سيتم حذف التحديث نهائياً.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && deleteUpdate(deleteTarget)}>حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
