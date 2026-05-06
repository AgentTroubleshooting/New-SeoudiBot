import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Loader2, Plus, Pencil, Trash2, Save, Search,
  HelpCircle, Settings, AlertTriangle, ArrowUp, ArrowDown,
  MessageCircle, PlusCircle, MinusCircle, GripVertical
} from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

interface FaqCategory {
  id: string;
  category_key: string;
  label: string;
  icon: string;
  questions: string[];
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

const EMOJI_OPTIONS = [
  "📌", "🌙", "⚡", "💳", "↩️", "📋", "🥩", "🐟", "🍕", "🏪",
  "✏️", "📦", "🎫", "🚀", "📱", "🏫", "ℹ️", "🚚", "🔥", "⭐",
  "💡", "🎯", "📞", "🛒", "💰", "🏷️", "📊", "🔧", "❓", "✅",
];

export default function FaqManagement() {
  const navigate = useNavigate();
  const { isLoading: authLoading, isAdmin, isLoggedIn } = useAuth();
  const [categories, setCategories] = useState<FaqCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<FaqCategory> & { questions: string[] }>({
    category_key: "",
    label: "",
    icon: "📌",
    questions: [""],
    sort_order: 0,
    is_active: true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || !isAdmin)) navigate("/");
  }, [authLoading, isLoggedIn, isAdmin, navigate]);

  useEffect(() => {
    if (isAdmin) fetchCategories();
  }, [isAdmin]);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getAllCategories" },
      });
      if (error) throw error;
      const parsed = (data?.categories || []).map((d: any) => ({
        ...d,
        questions: Array.isArray(d.questions) ? d.questions : JSON.parse(d.questions || "[]"),
      }));
      setCategories(parsed);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load FAQ categories");
    } finally {
      setLoading(false);
    }
  };

  const openAddDialog = () => {
    setEditing({
      category_key: "",
      label: "",
      icon: "📌",
      questions: [""],
      sort_order: categories.length + 1,
      is_active: true,
    });
    setDialogOpen(true);
  };

  const openEditDialog = (cat: FaqCategory) => {
    setEditing({ ...cat });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!editing.label?.trim()) {
      toast.error("Category label is required");
      return;
    }
    if (!editing.category_key?.trim()) {
      toast.error("Category key is required");
      return;
    }
    const validQuestions = (editing.questions || []).filter(q => q.trim());
    if (validQuestions.length === 0) {
      toast.error("At least one question is required");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        category_key: editing.category_key!.trim(),
        label: editing.label!.trim(),
        icon: editing.icon || "📌",
        questions: validQuestions,
        sort_order: editing.sort_order || 0,
        is_active: editing.is_active ?? true,
      };

      if (editing.id) {
        const { error } = await secureInvoke("admin-stats", {
          body: { action: "updateCategory", categoryId: editing.id, payload },
        });
        if (error) throw error;
        toast.success("Category updated");
      } else {
        const { error } = await secureInvoke("admin-stats", {
          body: { action: "createCategory", payload },
        });
        if (error) throw error;
        toast.success("Category added");
      }
      setDialogOpen(false);
      fetchCategories();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteCategory", categoryId: id },
      });
      if (error) throw error;
      setCategories(prev => prev.filter(c => c.id !== id));
      toast.success("Category deleted");
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete");
    }
  };

  const handleToggleActive = async (id: string, current: boolean) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "toggleCategoryActive", categoryId: id, isActive: !current },
      });
      if (error) throw error;
      setCategories(prev => prev.map(c => c.id === id ? { ...c, is_active: !current } : c));
    } catch (e) {
      console.error(e);
      toast.error("Failed to update");
    }
  };

  const moveCategory = async (index: number, direction: "up" | "down") => {
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= categories.length) return;

    const updated = [...categories];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    const updates = updated.map((c, i) => ({ ...c, sort_order: i + 1 }));
    setCategories(updates);

    try {
      await secureInvoke("admin-stats", {
        body: { action: "reorderCategories", updates: updates.map(c => ({ id: c.id, sort_order: c.sort_order })) },
      });
    } catch (e) {
      console.error(e);
    }
  };

  // Question management within dialog
  const addQuestion = () => {
    setEditing(prev => ({ ...prev, questions: [...(prev.questions || []), ""] }));
  };

  const removeQuestion = (idx: number) => {
    setEditing(prev => ({
      ...prev,
      questions: (prev.questions || []).filter((_, i) => i !== idx),
    }));
  };

  const updateQuestion = (idx: number, text: string) => {
    setEditing(prev => ({
      ...prev,
      questions: (prev.questions || []).map((q, i) => i === idx ? text : q),
    }));
  };

  const moveQuestion = (idx: number, direction: "up" | "down") => {
    const newIdx = direction === "up" ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= (editing.questions || []).length) return;
    setEditing(prev => {
      const next = [...(prev.questions || [])];
      [next[idx], next[newIdx]] = [next[newIdx], next[idx]];
      return { ...prev, questions: next };
    });
  };

  const filtered = categories.filter(c => {
    if (search && !c.label.toLowerCase().includes(search.toLowerCase()) &&
        !c.category_key.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const totalQuestions = categories.reduce((sum, c) => sum + c.questions.length, 0);
  const activeCount = categories.filter(c => c.is_active).length;

  if (authLoading || !isAdmin) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  const headerButtons = (
    <Button size="sm" onClick={openAddDialog} className="gap-2 bg-primary hover:bg-primary/90">
      <Plus className="h-4 w-4" />
      Add Category
    </Button>
  );

  return (
    <AdminLayout headerExtra={headerButtons}>

      <div className="max-w-7xl mx-auto p-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">Total Categories</p>
            <p className="text-2xl font-bold text-gray-800">{categories.length}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">Active</p>
            <p className="text-2xl font-bold text-emerald-600">{activeCount}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">Total Questions</p>
            <p className="text-2xl font-bold text-violet-600">{totalQuestions}</p>
          </div>
        </div>

        {/* Search */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search categories..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Categories List */}
        <div className="space-y-3">
          {loading ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto mb-4" />
              <p className="text-gray-500">Loading categories...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <MessageCircle className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No categories found</p>
            </div>
          ) : (
            filtered.map((cat, idx) => (
              <div
                key={cat.id}
                className={`bg-white rounded-xl border p-4 transition-all hover:shadow-md ${
                  cat.is_active ? "border-gray-200" : "border-red-200 bg-red-50/30"
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Reorder */}
                  <div className="flex flex-col gap-0.5 shrink-0 mt-1">
                    <button
                      onClick={() => moveCategory(idx, "up")}
                      disabled={idx === 0}
                      className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="h-3 w-3 text-gray-500" />
                    </button>
                    <button
                      onClick={() => moveCategory(idx, "down")}
                      disabled={idx === filtered.length - 1}
                      className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="h-3 w-3 text-gray-500" />
                    </button>
                  </div>

                  {/* Icon */}
                  <span className="text-2xl shrink-0 mt-0.5">{cat.icon}</span>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-bold text-gray-800">{cat.label}</h3>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 font-mono">
                        {cat.category_key}
                      </span>
                      {!cat.is_active && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-600">
                          Inactive
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-sm text-gray-500">
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{cat.questions.length} questions</span>
                    </div>
                    {/* Show first 3 questions as preview */}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {cat.questions.slice(0, 3).map((q, i) => (
                        <span key={i} className="text-xs bg-gray-50 border border-gray-100 rounded-lg px-2 py-1 text-gray-600 truncate max-w-[200px]" dir="rtl">
                          {q}
                        </span>
                      ))}
                      {cat.questions.length > 3 && (
                        <span className="text-xs text-gray-400">+{cat.questions.length - 3} more</span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Switch
                      checked={cat.is_active}
                      onCheckedChange={() => handleToggleActive(cat.id, cat.is_active)}
                      className="scale-75"
                    />
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(cat)}>
                      <Pencil className="h-4 w-4 text-gray-500" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-red-500" />
                            Delete Category?
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently delete "{cat.label}" and all its questions.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(cat.id)} className="bg-red-600 hover:bg-red-700">
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editing.id ? <Pencil className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              {editing.id ? "Edit Category" : "Add New Category"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Icon */}
            <div>
              <Label className="mb-2 block">Icon</Label>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_OPTIONS.map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setEditing(prev => ({ ...prev, icon: emoji }))}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center text-lg transition-all ${
                      editing.icon === emoji
                        ? "bg-emerald-100 border-2 border-emerald-500 scale-110"
                        : "bg-gray-50 border border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* Label */}
            <div>
              <Label className="mb-2 block">Category Label (Arabic)</Label>
              <Input
                value={editing.label || ""}
                onChange={e => setEditing(prev => ({ ...prev, label: e.target.value }))}
                placeholder="e.g. رمضان 2026"
                dir="rtl"
              />
            </div>

            {/* Key */}
            <div>
              <Label className="mb-2 block">Category Key (English, no spaces)</Label>
              <Input
                value={editing.category_key || ""}
                onChange={e => setEditing(prev => ({ ...prev, category_key: e.target.value.replace(/\s/g, "_").toLowerCase() }))}
                placeholder="e.g. ramadan_cartons"
                className="font-mono"
              />
            </div>

            {/* Sort Order */}
            <div>
              <Label className="mb-2 block">Sort Order</Label>
              <Input
                type="number"
                value={editing.sort_order || 0}
                onChange={e => setEditing(prev => ({ ...prev, sort_order: parseInt(e.target.value) || 0 }))}
                min={0}
              />
            </div>

            {/* Questions */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Questions ({(editing.questions || []).length})</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addQuestion}
                  className="h-7 gap-1 text-xs px-2"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Add Question
                </Button>
              </div>
              <div className="space-y-2">
                {(editing.questions || []).map((q, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 rounded-lg border border-gray-200 bg-white">
                    {/* Reorder */}
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveQuestion(idx, "up")}
                        disabled={idx === 0}
                        className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30 transition-colors"
                      >
                        <ArrowUp className="h-3 w-3 text-gray-500" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQuestion(idx, "down")}
                        disabled={idx === (editing.questions || []).length - 1}
                        className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30 transition-colors"
                      >
                        <ArrowDown className="h-3 w-3 text-gray-500" />
                      </button>
                    </div>

                    <span className="text-xs font-bold text-gray-400 shrink-0 w-5 text-center">
                      {idx + 1}
                    </span>

                    <Input
                      value={q}
                      onChange={e => updateQuestion(idx, e.target.value)}
                      placeholder="Enter question..."
                      dir="rtl"
                      className="flex-1"
                    />

                    <button
                      type="button"
                      onClick={() => removeQuestion(idx)}
                      disabled={(editing.questions || []).length <= 1}
                      className="p-1.5 rounded-full hover:bg-red-100 text-gray-400 hover:text-red-500 disabled:opacity-30 transition-colors shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Active */}
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
              <Label>Active</Label>
              <Switch
                checked={editing.is_active ?? true}
                onCheckedChange={v => setEditing(prev => ({ ...prev, is_active: v }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700 gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
