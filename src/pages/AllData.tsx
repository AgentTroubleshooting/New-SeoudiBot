import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { secureInvoke } from "@/lib/secureInvoke";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Search, ChevronDown, ChevronRight, Database, FileText, Tag,
  Plus, Pencil, Trash2, Save, X, Loader2, ArrowRightLeft, Download,
  Eye, EyeOff, Type
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  DialogDescription
} from "@/components/ui/dialog";

interface KBItem {
  id: string;
  title: string;
  category: string;
  content: string;
  keywords: string[] | null;
  is_active: boolean;
  aliases: string[] | null;
  entities: string[] | null;
  intent_type: string | null;
  topic_id: string | null;
  channel: string | null;
  priority: number | null;
}

interface CategoryGroup {
  category: string;
  items: KBItem[];
}

const EMPTY_FORM = { category: "", title: "", content: "", keywords: "", aliases: "", entities: "", intent_type: "", topic_id: "", channel: "", priority: "0" };

export default function AllData() {
  const navigate = useNavigate();
  const { isLoading: authLoading, isAdmin, isLoggedIn } = useAuth();
  const [data, setData] = useState<KBItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  // CRUD state
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<KBItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KBItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || !isAdmin)) navigate("/");
  }, [authLoading, isLoggedIn, isAdmin, navigate]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const { data: result, error } = await secureInvoke("admin-stats", {
        body: { action: "getAllKnowledgeBase" },
      });
      if (error) throw error;
      setData(result?.items || []);
    } catch (e) {
      console.error(e);
      toast.error("فشل تحميل البيانات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) fetchAll();
  }, [isAdmin, fetchAll]);

  // Filtering & grouping
  const filtered = data.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      (item.keywords || []).some((k) => k.toLowerCase().includes(q))
    );
  });

  const grouped: CategoryGroup[] = [];
  const catMap = new Map<string, KBItem[]>();
  for (const item of filtered) {
    if (!catMap.has(item.category)) catMap.set(item.category, []);
    catMap.get(item.category)!.push(item);
  }
  for (const [category, items] of catMap) {
    grouped.push({ category, items });
  }
  grouped.sort((a, b) => a.category.localeCompare(b.category));

  const toggleCategory = (cat: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  };

  const toggleItem = (id: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const expandAll = () => setExpandedCategories(new Set(grouped.map((g) => g.category)));
  const collapseAll = () => { setExpandedCategories(new Set()); setExpandedItems(new Set()); };

  // ── CRUD handlers ──
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<string | null>(null);
  const [deletingCategory, setDeletingCategory] = useState(false);

  // Transfer state
  const [transferItem, setTransferItem] = useState<KBItem | null>(null);
  const [transferCategory, setTransferCategory] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Rename category state
  const [renameCategory, setRenameCategory] = useState<string | null>(null);
  const [renameCategoryValue, setRenameCategoryValue] = useState("");
  const [renaming, setRenaming] = useState(false);

  // Hide toggling state
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());

  const openAddDialog = (prefilledCategory = "") => {
    setForm({ ...EMPTY_FORM, category: prefilledCategory });
    setEditingItem(null);
    setShowAddDialog(true);
  };

  const openEditDialog = (item: KBItem) => {
    setForm({
      category: item.category,
      title: item.title,
      content: item.content,
      keywords: (item.keywords || []).join(", "),
      aliases: (item.aliases || []).join(", "),
      entities: (item.entities || []).join(", "),
      intent_type: item.intent_type || "",
      topic_id: item.topic_id || "",
      channel: item.channel || "",
      priority: String(item.priority ?? 0),
    });
    setEditingItem(item);
    setShowAddDialog(true);
  };

  const closeDialog = () => {
    setShowAddDialog(false);
    setEditingItem(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async () => {
    if (!form.category.trim() || !form.title.trim() || !form.content.trim()) {
      toast.error("الكاتيجوري والعنوان والمحتوى مطلوبين");
      return;
    }
    setSaving(true);
    try {
      const toArr = (s: string) => s.split(",").map((k) => k.trim()).filter(Boolean);
      const keywords = toArr(form.keywords);
      const aliases = toArr(form.aliases);
      const entities = toArr(form.entities);
      const metaPayload = {
        category: form.category.trim(),
        title: form.title.trim(),
        content: form.content.trim(),
        keywords,
        aliases,
        entities,
        intent_type: form.intent_type.trim() || null,
        topic_id: form.topic_id.trim() || null,
        channel: form.channel.trim() || null,
        priority: parseInt(form.priority) || 0,
      };

      if (editingItem) {
        const { error } = await secureInvoke("admin-stats", {
          body: { action: "updateKBItem", itemId: editingItem.id, payload: metaPayload },
        });
        if (error) throw error;
        toast.success("تم التعديل بنجاح ✅");
      } else {
        const { error } = await secureInvoke("admin-stats", {
          body: { action: "createKBItem", ...metaPayload },
        });
        if (error) throw error;
        toast.success("تم الإضافة بنجاح ✅");
      }
      closeDialog();
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteKBItem", itemId: deleteTarget.id },
      });
      if (error) throw error;
      toast.success("تم المسح بنجاح 🗑️");
      setDeleteTarget(null);
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ أثناء المسح");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    setDeletingCategory(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteKBCategory", category: deleteCategoryTarget },
      });
      if (error) throw error;
      toast.success(`تم مسح كاتيجوري "${deleteCategoryTarget}" بالكامل 🗑️`);
      setDeleteCategoryTarget(null);
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ أثناء مسح الكاتيجوري");
    } finally {
      setDeletingCategory(false);
    }
  };

  const handleTransfer = async () => {
    if (!transferItem || !transferCategory.trim()) return;
    setTransferring(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: {
          action: "updateKBItem",
          itemId: transferItem.id,
          payload: { category: transferCategory.trim() },
        },
      });
      if (error) throw error;
      toast.success(`تم نقل "${transferItem.title}" إلى "${transferCategory}" ✅`);
      setTransferItem(null);
      setTransferCategory("");
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ أثناء النقل");
    } finally {
      setTransferring(false);
    }
  };

  const handleExportAll = () => {
    // Always export ALL data, not filtered
    const allGrouped: CategoryGroup[] = [];
    const allCatMap = new Map<string, KBItem[]>();
    for (const item of data) {
      if (!allCatMap.has(item.category)) allCatMap.set(item.category, []);
      allCatMap.get(item.category)!.push(item);
    }
    for (const [category, items] of allCatMap) {
      allGrouped.push({ category, items });
    }
    allGrouped.sort((a, b) => a.category.localeCompare(b.category));

    const lines: string[] = [];
    lines.push("=== Knowledge Base Export ===");
    lines.push(`Total: ${data.length} items in ${allGrouped.length} categories`);
    lines.push(`Date: ${new Date().toLocaleDateString("ar-EG")}`);
    lines.push("");

    for (const group of allGrouped) {
      lines.push("═".repeat(60));
      lines.push(`📁 ${group.category} (${group.items.length} items)`);
      lines.push("═".repeat(60));
      for (const item of group.items) {
        lines.push("");
        lines.push(`  📄 ${item.title}`);
        lines.push(`  ${"─".repeat(40)}`);
        lines.push(`  ${item.content.replace(/\n/g, "\n  ")}`);
        if (item.keywords?.length) {
          lines.push(`  🏷️ Keywords: ${item.keywords.join(", ")}`);
        }
        if (!item.is_active) lines.push("  ⚠️ Hidden");
        lines.push("");
      }
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `knowledge-base-export-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("تم تصدير البيانات بنجاح 📥");
  };

  const handleRenameCategory = async () => {
    if (!renameCategory || !renameCategoryValue.trim()) return;
    setRenaming(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "renameKBCategory", oldName: renameCategory, newName: renameCategoryValue.trim() },
      });
      if (error) throw error;
      toast.success(`تم تغيير اسم الكاتيجوري إلى "${renameCategoryValue.trim()}" ✅`);
      setRenameCategory(null);
      setRenameCategoryValue("");
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ أثناء تغيير الاسم");
    } finally {
      setRenaming(false);
    }
  };

  const handleToggleCategoryVisibility = async (category: string, currentlyAllActive: boolean) => {
    const newState = !currentlyAllActive;
    setTogglingIds((prev) => new Set(prev).add(`cat-${category}`));
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "toggleKBCategory", category, is_active: newState },
      });
      if (error) throw error;
      toast.success(newState ? `تم إظهار "${category}" ✅` : `تم إخفاء "${category}" 🙈`);
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ أثناء التبديل");
    } finally {
      setTogglingIds((prev) => { const n = new Set(prev); n.delete(`cat-${category}`); return n; });
    }
  };

  const handleToggleItemVisibility = async (item: KBItem) => {
    setTogglingIds((prev) => new Set(prev).add(item.id));
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "updateKBItem", itemId: item.id, payload: { is_active: !item.is_active } },
      });
      if (error) throw error;
      toast.success(item.is_active ? `تم إخفاء "${item.title}" 🙈` : `تم إظهار "${item.title}" ✅`);
      await fetchAll();
    } catch (e) {
      console.error(e);
      toast.error("حصل خطأ");
    } finally {
      setTogglingIds((prev) => { const n = new Set(prev); n.delete(item.id); return n; });
    }
  };

  const totalItems = filtered.length;
  const totalCategories = grouped.length;

  return (
    <AdminLayout onRefresh={fetchAll}>
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Database className="h-6 w-6 text-primary" />
              All Data — قاعدة البيانات الكاملة
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              كل البيانات اللي الشات بيجاوب منها — {totalCategories} كاتيجوري، {totalItems} عنصر
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => openAddDialog()} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add New Category
            </Button>
            <Button size="sm" variant="outline" onClick={handleExportAll} className="gap-1.5">
              <Download className="h-4 w-4" />
              Export All Data
            </Button>
            <button
              onClick={expandAll}
              className="px-3 py-1.5 text-xs rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
            >
              Open All Categories
            </button>
            <button
              onClick={collapseAll}
              className="px-3 py-1.5 text-xs rounded-lg bg-muted text-muted-foreground hover:bg-muted/80 transition-colors font-medium"
            >
              إغلاق الكل
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="ابحث في كل البيانات... (عنوان، محتوى، كاتيجوري، كلمات مفتاحية)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pr-10 text-right"
            dir="rtl"
          />
        </div>

        {loading ? (
          <div className="text-center py-20 text-muted-foreground">جاري التحميل...</div>
        ) : grouped.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">لا توجد نتائج</div>
        ) : (
          <div className="space-y-3">
            {grouped.map((group) => {
              const isExpanded = expandedCategories.has(group.category);
              return (
                <div
                  key={group.category}
                  className="rounded-xl border border-border/60 bg-card overflow-hidden shadow-sm"
                >
                  {/* Category header */}
                  <div className="flex items-center justify-between px-5 py-4 hover:bg-accent/30 transition-colors">
                    <button
                      onClick={() => toggleCategory(group.category)}
                      className="flex items-center gap-3 flex-1"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-primary" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                      <span className="font-bold text-foreground text-base">{group.category}</span>
                      <Badge variant="secondary" className="text-xs">
                        {group.items.length}
                      </Badge>
                    </button>
                    <div className="flex items-center gap-1">
                      {(() => {
                        const allActive = group.items.every((i) => i.is_active);
                        const isToggling = togglingIds.has(`cat-${group.category}`);
                        return (
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn("h-8 w-8", allActive ? "text-muted-foreground hover:text-orange-500" : "text-orange-500 hover:text-orange-600")}
                            title={allActive ? "Hide Category" : "Show Category"}
                            disabled={isToggling}
                            onClick={(e) => { e.stopPropagation(); handleToggleCategoryVisibility(group.category, allActive); }}
                          >
                            {isToggling ? <Loader2 className="h-4 w-4 animate-spin" /> : allActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        );
                      })()}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-blue-500"
                        title="Rename Category"
                        onClick={(e) => { e.stopPropagation(); setRenameCategory(group.category); setRenameCategoryValue(group.category); }}
                      >
                        <Type className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => { e.stopPropagation(); openAddDialog(group.category); }}
                        className="text-primary hover:text-primary/80 gap-1 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        إضافة
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={(e) => { e.stopPropagation(); setDeleteCategoryTarget(group.category); }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Items */}
                  {isExpanded && (
                    <div className="border-t border-border/40">
                      {group.items.map((item) => {
                        const itemExpanded = expandedItems.has(item.id);
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              "border-b border-border/20 last:border-b-0",
                              !item.is_active && "opacity-50"
                            )}
                          >
                            <div className="flex items-center px-6 py-3 hover:bg-accent/20 transition-colors">
                              <button
                                onClick={() => toggleItem(item.id)}
                                className="flex items-center gap-2 flex-1 min-w-0 text-right"
                                dir="rtl"
                              >
                                <FileText className="h-3.5 w-3.5 text-primary/60 shrink-0" />
                                <span className="text-sm font-medium text-foreground truncate">
                                  {item.title}
                                </span>
                                {!item.is_active && (
                                  <Badge variant="outline" className="text-[10px] text-orange-500 border-orange-300">
                                    Hidden
                                  </Badge>
                                )}
                              </button>
                              <div className="flex items-center gap-1 shrink-0 ml-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={cn("h-7 w-7", item.is_active ? "text-muted-foreground hover:text-orange-500" : "text-orange-500 hover:text-orange-600")}
                                  title={item.is_active ? "Hide" : "Show"}
                                  disabled={togglingIds.has(item.id)}
                                  onClick={() => handleToggleItemVisibility(item)}
                                >
                                  {togglingIds.has(item.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : item.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-blue-500"
                                  title="نقل لكاتيجوري تانية"
                                  onClick={() => { setTransferItem(item); setTransferCategory(""); }}
                                >
                                  <ArrowRightLeft className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-primary"
                                  onClick={() => openEditDialog(item)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() => setDeleteTarget(item)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                                {itemExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                              </div>
                            </div>

                            {itemExpanded && (
                              <div className="px-6 pb-4 space-y-3" dir="rtl">
                                <div className="bg-muted/50 rounded-lg p-4 text-sm text-foreground whitespace-pre-wrap leading-relaxed border border-border/30">
                                  {item.content}
                                </div>
                                {/* Metadata badges */}
                                <div className="flex flex-wrap gap-2 text-[11px]">
                                  {item.intent_type && <Badge variant="secondary" className="text-[10px]">🎯 {item.intent_type}</Badge>}
                                  {item.topic_id && <Badge variant="secondary" className="text-[10px]">📂 {item.topic_id}</Badge>}
                                  {item.channel && <Badge variant="secondary" className="text-[10px]">📡 {item.channel}</Badge>}
                                  {(item.priority ?? 0) > 0 && <Badge variant="secondary" className="text-[10px]">⚡ Priority: {item.priority}</Badge>}
                                </div>
                                {item.keywords && item.keywords.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 items-center">
                                    <Tag className="h-3 w-3 text-muted-foreground" />
                                    {item.keywords.map((kw, i) => (
                                      <Badge key={i} variant="outline" className="text-[10px] font-normal text-muted-foreground">
                                        {kw}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                                {item.aliases && item.aliases.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 items-center">
                                    <span className="text-[10px] text-muted-foreground">🔗 Aliases:</span>
                                    {item.aliases.map((a, i) => (
                                      <Badge key={i} variant="outline" className="text-[10px] font-normal text-muted-foreground border-blue-300">
                                        {a}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                                {item.entities && item.entities.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 items-center">
                                    <span className="text-[10px] text-muted-foreground">🏷️ Entities:</span>
                                    {item.entities.map((e, i) => (
                                      <Badge key={i} variant="outline" className="text-[10px] font-normal text-muted-foreground border-green-300">
                                        {e}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Add / Edit Dialog ── */}
      <Dialog open={showAddDialog} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>{editingItem ? "تعديل العنصر" : "إضافة عنصر جديد"}</DialogTitle>
            <DialogDescription>
              {editingItem ? "عدّل البيانات واضغط حفظ" : "أدخل بيانات العنصر الجديد"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">الكاتيجوري</label>
              <Input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="مثلاً: digital_substitution"
                dir="ltr"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">العنوان</label>
              <Input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="عنوان السؤال أو الموضوع"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">المحتوى (الإجابة)</label>
              <Textarea
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                placeholder="اكتب الإجابة هنا..."
                rows={6}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                كلمات مفتاحية <span className="text-muted-foreground font-normal">(مفصولة بفاصلة)</span>
              </label>
              <Input
                value={form.keywords}
                onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
                placeholder="كلمة1, كلمة2, كلمة3"
                dir="rtl"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                🔗 مرادفات (Aliases) <span className="text-muted-foreground font-normal">(مفصولة بفاصلة)</span>
              </label>
              <Input
                value={form.aliases}
                onChange={(e) => setForm((f) => ({ ...f, aliases: e.target.value }))}
                placeholder="مرادف1, مرادف2"
                dir="rtl"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                🏷️ كيانات (Entities) <span className="text-muted-foreground font-normal">(مفصولة بفاصلة)</span>
              </label>
              <Input
                value={form.entities}
                onChange={(e) => setForm((f) => ({ ...f, entities: e.target.value }))}
                placeholder="كاترينج, فرع, خط ساخن"
                dir="rtl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">🎯 نوع النية (Intent Type)</label>
                <Input
                  value={form.intent_type}
                  onChange={(e) => setForm((f) => ({ ...f, intent_type: e.target.value }))}
                  placeholder="policy, process, product_info"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">📂 Topic ID</label>
                <Input
                  value={form.topic_id}
                  onChange={(e) => setForm((f) => ({ ...f, topic_id: e.target.value }))}
                  placeholder="topic_id"
                  dir="ltr"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">📡 القناة (Channel)</label>
                <Input
                  value={form.channel}
                  onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))}
                  placeholder="stores, branches, all"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">⚡ الأولوية (Priority)</label>
                <Input
                  type="number"
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                  placeholder="0"
                  dir="ltr"
                />
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={closeDialog} disabled={saving}>
              إلغاء
            </Button>
            <Button onClick={handleSave} disabled={saving} className="gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {editingItem ? "حفظ التعديلات" : "إضافة"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm Dialog ── */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>تأكيد المسح</DialogTitle>
            <DialogDescription>
              هل متأكد إنك عايز تمسح "{deleteTarget?.title}"؟ الإجراء ده مش هيترجع.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting} className="gap-1.5">
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              مسح نهائي
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Category Confirm Dialog ── */}
      <Dialog open={!!deleteCategoryTarget} onOpenChange={(open) => !open && setDeleteCategoryTarget(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>مسح كاتيجوري كاملة</DialogTitle>
            <DialogDescription>
              هل متأكد إنك عايز تمسح كاتيجوري "{deleteCategoryTarget}" وكل العناصر اللي جواها؟ الإجراء ده مش هيترجع.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteCategoryTarget(null)} disabled={deletingCategory}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={handleDeleteCategory} disabled={deletingCategory} className="gap-1.5">
              {deletingCategory ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              مسح الكاتيجوري كلها
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Transfer Dialog ── */}
      <Dialog open={!!transferItem} onOpenChange={(open) => !open && setTransferItem(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>نقل لكاتيجوري تانية</DialogTitle>
            <DialogDescription>
              نقل "{transferItem?.title}" من "{transferItem?.category}" إلى كاتيجوري تانية
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground block">اختار الكاتيجوري الجديدة</label>
            <Select value={transferCategory} onValueChange={setTransferCategory}>
              <SelectTrigger>
                <SelectValue placeholder="اختار كاتيجوري..." />
              </SelectTrigger>
              <SelectContent>
                {grouped
                  .filter((g) => g.category !== transferItem?.category)
                  .map((g) => (
                    <SelectItem key={g.category} value={g.category}>
                      {g.category} ({g.items.length})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <div className="text-xs text-muted-foreground">أو اكتب اسم كاتيجوري جديدة:</div>
            <Input
              value={transferCategory}
              onChange={(e) => setTransferCategory(e.target.value)}
              placeholder="اسم كاتيجوري جديدة..."
              dir="ltr"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setTransferItem(null)} disabled={transferring}>
              إلغاء
            </Button>
            <Button onClick={handleTransfer} disabled={transferring || !transferCategory.trim()} className="gap-1.5">
              {transferring ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
              نقل
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Rename Category Dialog ── */}
      <Dialog open={!!renameCategory} onOpenChange={(open) => !open && setRenameCategory(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>Rename Category</DialogTitle>
            <DialogDescription>
              تغيير اسم كاتيجوري "{renameCategory}" — هيتغير في كل العناصر اللي جواها
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground block">الاسم الجديد</label>
            <Input
              value={renameCategoryValue}
              onChange={(e) => setRenameCategoryValue(e.target.value)}
              placeholder="اكتب الاسم الجديد..."
              dir="ltr"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setRenameCategory(null)} disabled={renaming}>
              إلغاء
            </Button>
            <Button onClick={handleRenameCategory} disabled={renaming || !renameCategoryValue.trim() || renameCategoryValue.trim() === renameCategory} className="gap-1.5">
              {renaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Type className="h-4 w-4" />}
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
