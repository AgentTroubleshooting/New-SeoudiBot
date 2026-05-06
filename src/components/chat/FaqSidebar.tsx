import { useState, useEffect } from "react";
import { ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Pencil, Trash2, Eye, EyeOff, Plus, Save, X, ArrowUp, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// Category styling map
const CATEGORY_STYLE: Record<string, { icon: string; color: string; bgColor: string; borderColor: string; textColor: string; hoverBg: string }> = {
  ramadan: { icon: "🌙", color: "from-amber-500 to-yellow-500", bgColor: "bg-amber-50", borderColor: "border-amber-200", textColor: "text-amber-700", hoverBg: "hover:bg-amber-100" },
  ramadan_cartons: { icon: "🌙", color: "from-amber-500 to-yellow-500", bgColor: "bg-amber-50", borderColor: "border-amber-200", textColor: "text-amber-700", hoverBg: "hover:bg-amber-100" },
  ramadan_yameesh: { icon: "🌙", color: "from-amber-500 to-yellow-500", bgColor: "bg-amber-50", borderColor: "border-amber-200", textColor: "text-amber-700", hoverBg: "hover:bg-amber-100" },
  express: { icon: "⚡", color: "from-rose-500 to-pink-500", bgColor: "bg-rose-50", borderColor: "border-rose-200", textColor: "text-rose-700", hoverBg: "hover:bg-rose-100" },
  express_orders: { icon: "⚡", color: "from-rose-500 to-pink-500", bgColor: "bg-rose-50", borderColor: "border-rose-200", textColor: "text-rose-700", hoverBg: "hover:bg-rose-100" },
  points: { icon: "💳", color: "from-violet-500 to-purple-500", bgColor: "bg-violet-50", borderColor: "border-violet-200", textColor: "text-violet-700", hoverBg: "hover:bg-violet-100" },
  bank_points: { icon: "💳", color: "from-violet-500 to-purple-500", bgColor: "bg-violet-50", borderColor: "border-violet-200", textColor: "text-violet-700", hoverBg: "hover:bg-violet-100" },
  returns_policy: { icon: "↩️", color: "from-cyan-500 to-blue-500", bgColor: "bg-cyan-50", borderColor: "border-cyan-200", textColor: "text-cyan-700", hoverBg: "hover:bg-cyan-100" },
  complaints: { icon: "📋", color: "from-orange-500 to-amber-500", bgColor: "bg-orange-50", borderColor: "border-orange-200", textColor: "text-orange-700", hoverBg: "hover:bg-orange-100" },
  meats_poultry: { icon: "🥩", color: "from-red-500 to-rose-500", bgColor: "bg-red-50", borderColor: "border-red-200", textColor: "text-red-700", hoverBg: "hover:bg-red-100" },
  meat: { icon: "🥩", color: "from-red-500 to-rose-500", bgColor: "bg-red-50", borderColor: "border-red-200", textColor: "text-red-700", hoverBg: "hover:bg-red-100" },
  hot_food: { icon: "🍕", color: "from-orange-500 to-amber-500", bgColor: "bg-orange-50", borderColor: "border-orange-200", textColor: "text-orange-700", hoverBg: "hover:bg-orange-100" },
  branches: { icon: "🏪", color: "from-emerald-500 to-teal-500", bgColor: "bg-emerald-50", borderColor: "border-emerald-200", textColor: "text-emerald-700", hoverBg: "hover:bg-emerald-100" },
  fish: { icon: "🐟", color: "from-cyan-500 to-blue-500", bgColor: "bg-cyan-50", borderColor: "border-cyan-200", textColor: "text-cyan-700", hoverBg: "hover:bg-cyan-100" },
  ota_edit: { icon: "✏️", color: "from-indigo-500 to-blue-500", bgColor: "bg-indigo-50", borderColor: "border-indigo-200", textColor: "text-indigo-700", hoverBg: "hover:bg-indigo-100" },
  follow_up: { icon: "📦", color: "from-blue-500 to-indigo-500", bgColor: "bg-blue-50", borderColor: "border-blue-200", textColor: "text-blue-700", hoverBg: "hover:bg-blue-100" },
  one_hour_delivery: { icon: "🚀", color: "from-pink-500 to-rose-500", bgColor: "bg-pink-50", borderColor: "border-pink-200", textColor: "text-pink-700", hoverBg: "hover:bg-pink-100" },
  school_visits: { icon: "🏫", color: "from-purple-500 to-violet-500", bgColor: "bg-purple-50", borderColor: "border-purple-200", textColor: "text-purple-700", hoverBg: "hover:bg-purple-100" },
  digital_substitution: { icon: "📱", color: "from-teal-500 to-cyan-500", bgColor: "bg-teal-50", borderColor: "border-teal-200", textColor: "text-teal-700", hoverBg: "hover:bg-teal-100" },
  tickets: { icon: "🎫", color: "from-indigo-500 to-blue-500", bgColor: "bg-indigo-50", borderColor: "border-indigo-200", textColor: "text-indigo-700", hoverBg: "hover:bg-indigo-100" },
  ready_meals: { icon: "🍕", color: "from-orange-500 to-amber-500", bgColor: "bg-orange-50", borderColor: "border-orange-200", textColor: "text-orange-700", hoverBg: "hover:bg-orange-100" },
  delivery: { icon: "🚚", color: "from-green-500 to-emerald-500", bgColor: "bg-green-50", borderColor: "border-green-200", textColor: "text-green-700", hoverBg: "hover:bg-green-100" },
  general_info: { icon: "ℹ️", color: "from-emerald-400 to-teal-400", bgColor: "bg-emerald-50", borderColor: "border-emerald-200", textColor: "text-emerald-700", hoverBg: "hover:bg-emerald-100" },
};

const DEFAULT_STYLE = { icon: "📌", color: "from-gray-500 to-gray-600", bgColor: "bg-gray-50", borderColor: "border-gray-200", textColor: "text-gray-700", hoverBg: "hover:bg-gray-100" };

interface FaqCategory {
  id: string;
  dbId: string;
  label: string;
  questions: string[];
  style: typeof DEFAULT_STYLE;
  is_active: boolean;
  category_key: string;
  sort_order: number;
  icon: string;
}

interface FaqSidebarProps {
  onQuestionClick: (question: string) => void;
  disabled?: boolean;
}

export function FaqSidebar({ onQuestionClick, disabled }: FaqSidebarProps) {
  const { isAdmin } = useAuth();
  const [categories, setCategories] = useState<FaqCategory[]>([]);
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(true);
  const [adminMode, setAdminMode] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editingQuestion, setEditingQuestion] = useState<{ catDbId: string; qIndex: number } | null>(null);
  const [editQuestionText, setEditQuestionText] = useState("");
  const [addingQuestionCat, setAddingQuestionCat] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState("");

  useEffect(() => {
    fetchCategories();
  }, [adminMode]);

  const fetchCategories = async () => {
    try {
      let query = supabase
        .from("faq_categories")
        .select("*")
        .order("sort_order", { ascending: true });

      // If not admin mode, only show active
      if (!adminMode) {
        query = query.eq("is_active", true);
      }

      const { data, error } = await query;
      if (error) throw error;
      setCategories((data || []).map((d: any) => ({
        id: d.category_key,
        dbId: d.id,
        label: d.label,
        questions: Array.isArray(d.questions) ? d.questions : JSON.parse(d.questions || "[]"),
        style: CATEGORY_STYLE[d.category_key] || DEFAULT_STYLE,
        is_active: d.is_active,
        category_key: d.category_key,
        sort_order: d.sort_order,
        icon: d.icon || "📌",
      })));
    } catch (e) {
      console.error("Failed to load FAQ categories:", e);
    }
  };

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories(prev =>
      prev.includes(categoryId)
        ? prev.filter(id => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const handleToggleActive = async (cat: FaqCategory) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "toggleCategoryActive", categoryId: cat.dbId, isActive: !cat.is_active },
      });
      if (error) throw error;
      setCategories(prev => prev.map(c => c.dbId === cat.dbId ? { ...c, is_active: !c.is_active } : c));
      toast.success(cat.is_active ? "تم إخفاء القسم" : "تم إظهار القسم");
    } catch {
      toast.error("فشل التحديث");
    }
  };

  const handleDelete = async (cat: FaqCategory) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteCategory", categoryId: cat.dbId },
      });
      if (error) throw error;
      setCategories(prev => prev.filter(c => c.dbId !== cat.dbId));
      toast.success("تم حذف القسم");
    } catch {
      toast.error("فشل الحذف");
    }
  };

  const startEdit = (cat: FaqCategory) => {
    setEditingId(cat.dbId);
    setEditLabel(cat.label);
  };

  const saveEdit = async (cat: FaqCategory) => {
    if (!editLabel.trim()) return;
    try {
      const payload = {
        category_key: cat.category_key,
        label: editLabel.trim(),
        icon: cat.icon,
        questions: cat.questions,
        sort_order: cat.sort_order,
        is_active: cat.is_active,
      };
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "updateCategory", categoryId: cat.dbId, payload },
      });
      if (error) throw error;
      setCategories(prev => prev.map(c => c.dbId === cat.dbId ? { ...c, label: editLabel.trim() } : c));
      setEditingId(null);
      toast.success("تم تحديث الاسم");
    } catch {
      toast.error("فشل التحديث");
    }
  };

  const moveCategory = async (index: number, direction: "up" | "down") => {
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= categories.length) return;
    const updated = [...categories];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    const reordered = updated.map((c, i) => ({ ...c, sort_order: i + 1 }));
    setCategories(reordered);
    try {
      await secureInvoke("admin-stats", {
        body: { action: "reorderCategories", updates: reordered.map(c => ({ id: c.dbId, sort_order: c.sort_order })) },
      });
    } catch {
      console.error("Failed to reorder");
    }
  };

  const saveQuestions = async (cat: FaqCategory, newQuestions: string[]) => {
    try {
      const payload = {
        category_key: cat.category_key,
        label: cat.label,
        icon: cat.icon,
        questions: newQuestions,
        sort_order: cat.sort_order,
        is_active: cat.is_active,
      };
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "updateCategory", categoryId: cat.dbId, payload },
      });
      if (error) throw error;
      setCategories(prev => prev.map(c => c.dbId === cat.dbId ? { ...c, questions: newQuestions } : c));
      return true;
    } catch {
      toast.error("فشل تحديث الأسئلة");
      return false;
    }
  };

  const handleDeleteQuestion = async (cat: FaqCategory, qIndex: number) => {
    const newQ = cat.questions.filter((_, i) => i !== qIndex);
    if (await saveQuestions(cat, newQ)) toast.success("تم حذف السؤال");
  };

  const handleSaveEditQuestion = async (cat: FaqCategory) => {
    if (!editingQuestion || !editQuestionText.trim()) return;
    const newQ = [...cat.questions];
    newQ[editingQuestion.qIndex] = editQuestionText.trim();
    if (await saveQuestions(cat, newQ)) {
      setEditingQuestion(null);
      toast.success("تم تعديل السؤال");
    }
  };

  const handleAddQuestion = async (cat: FaqCategory) => {
    if (!newQuestionText.trim()) return;
    const newQ = [...cat.questions, newQuestionText.trim()];
    if (await saveQuestions(cat, newQ)) {
      setNewQuestionText("");
      setAddingQuestionCat(null);
      toast.success("تم إضافة السؤال");
    }
  };

  const moveQuestion = async (cat: FaqCategory, qIndex: number, direction: "up" | "down") => {
    const newIndex = direction === "up" ? qIndex - 1 : qIndex + 1;
    if (newIndex < 0 || newIndex >= cat.questions.length) return;
    const newQ = [...cat.questions];
    [newQ[qIndex], newQ[newIndex]] = [newQ[newIndex], newQ[qIndex]];
    await saveQuestions(cat, newQ);
  };

  return (
    <div className="hidden lg:flex h-full" dir="rtl">
      {/* Toggle button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-center w-6 bg-gray-50 border-x border-gray-200 hover:bg-gray-100 transition-colors flex-shrink-0"
      >
        {isOpen ? (
          <ChevronLeft className="h-4 w-4 text-gray-400" />
        ) : (
          <ChevronRight className="h-4 w-4 text-gray-400" />
        )}
      </button>

      {/* Sidebar content */}
      <div
        className={cn(
          "flex flex-col bg-white border-l border-gray-200 transition-all duration-300 overflow-hidden",
          isOpen ? "w-72" : "w-0"
        )}
      >
        <div className="p-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-gray-700 flex items-center gap-2">
              <span className="text-lg">💡</span>
              الأسئلة الشائعة
            </h2>
            {isAdmin && (
              <button
                onClick={() => setAdminMode(!adminMode)}
                className={cn(
                  "p-1.5 rounded-lg transition-colors",
                  adminMode ? "bg-primary text-white" : "hover:bg-gray-100 text-gray-400"
                )}
                title="وضع الإدارة"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50/50">
          {categories.map((category, idx) => (
            <div
              key={category.dbId}
              className={cn(
                "rounded-xl overflow-hidden border shadow-sm transition-opacity",
                category.style.bgColor, category.style.borderColor,
                !category.is_active && adminMode && "opacity-50"
              )}
            >
              {/* Category header */}
              <div className={cn("flex items-center gap-1 p-3", category.style.hoverBg)}>
                {/* Reorder arrows in admin mode */}
                {adminMode && (
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button onClick={() => moveCategory(idx, "up")} disabled={idx === 0} className="p-0.5 rounded hover:bg-white/50 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                    <button onClick={() => moveCategory(idx, "down")} disabled={idx === categories.length - 1} className="p-0.5 rounded hover:bg-white/50 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
                  </div>
                )}

                <button
                  onClick={() => toggleCategory(category.id)}
                  className="flex-1 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <div className={cn("p-1.5 rounded-lg bg-gradient-to-br text-white", category.style.color)}>
                      <span className="text-sm">{category.style.icon}</span>
                    </div>
                    {editingId === category.dbId ? (
                      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                        <Input
                          value={editLabel}
                          onChange={e => setEditLabel(e.target.value)}
                          className="h-7 text-xs w-28"
                          dir="rtl"
                          autoFocus
                          onKeyDown={e => { if (e.key === "Enter") saveEdit(category); if (e.key === "Escape") setEditingId(null); }}
                        />
                        <button onClick={() => saveEdit(category)} className="p-1 rounded hover:bg-white/50 text-emerald-600"><Save className="h-3.5 w-3.5" /></button>
                        <button onClick={() => setEditingId(null)} className="p-1 rounded hover:bg-white/50 text-gray-400"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    ) : (
                      <span className={cn("font-semibold text-sm", category.style.textColor)}>{category.label}</span>
                    )}
                  </div>
                  {!adminMode && (
                    expandedCategories.includes(category.id) ? (
                      <ChevronUp className={cn("h-4 w-4", category.style.textColor)} />
                    ) : (
                      <ChevronDown className={cn("h-4 w-4", category.style.textColor)} />
                    )
                  )}
                </button>

                {/* Admin actions */}
                {adminMode && editingId !== category.dbId && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button onClick={() => startEdit(category)} className="p-1 rounded hover:bg-white/50 text-gray-500" title="تعديل"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => handleToggleActive(category)} className="p-1 rounded hover:bg-white/50" title={category.is_active ? "إخفاء" : "إظهار"}>
                      {category.is_active ? <EyeOff className="h-3.5 w-3.5 text-gray-500" /> : <Eye className="h-3.5 w-3.5 text-emerald-500" />}
                    </button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <button className="p-1 rounded hover:bg-white/50 text-red-500" title="حذف"><Trash2 className="h-3.5 w-3.5" /></button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>حذف "{category.label}"؟</AlertDialogTitle>
                          <AlertDialogDescription>سيتم حذف القسم وجميع أسئلته نهائياً.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>إلغاء</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(category)} className="bg-red-600 hover:bg-red-700">حذف</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
              </div>

              {/* Questions */}
              {expandedCategories.includes(category.id) && (
                <div className="px-3 pb-3 space-y-2 animate-in fade-in-0 slide-in-from-top-2 duration-200">
                  {category.questions.map((question, qIndex) => (
                    <div key={qIndex} className="flex items-start gap-1">
                      {/* Reorder arrows for questions */}
                      {adminMode && (
                        <div className="flex flex-col gap-0.5 shrink-0 mt-1.5">
                          <button onClick={() => moveQuestion(category, qIndex, "up")} disabled={qIndex === 0} className="p-0.5 rounded hover:bg-white/50 disabled:opacity-30"><ArrowUp className="h-2.5 w-2.5" /></button>
                          <button onClick={() => moveQuestion(category, qIndex, "down")} disabled={qIndex === category.questions.length - 1} className="p-0.5 rounded hover:bg-white/50 disabled:opacity-30"><ArrowDown className="h-2.5 w-2.5" /></button>
                        </div>
                      )}

                      {editingQuestion?.catDbId === category.dbId && editingQuestion.qIndex === qIndex ? (
                        <div className="flex-1 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                          <Input
                            value={editQuestionText}
                            onChange={e => setEditQuestionText(e.target.value)}
                            className="h-7 text-xs flex-1"
                            dir="rtl"
                            autoFocus
                            onKeyDown={e => { if (e.key === "Enter") handleSaveEditQuestion(category); if (e.key === "Escape") setEditingQuestion(null); }}
                          />
                          <button onClick={() => handleSaveEditQuestion(category)} className="p-1 rounded hover:bg-white/50 text-emerald-600"><Save className="h-3 w-3" /></button>
                          <button onClick={() => setEditingQuestion(null)} className="p-1 rounded hover:bg-white/50 text-gray-400"><X className="h-3 w-3" /></button>
                        </div>
                      ) : (
                        <button
                          onClick={() => adminMode ? null : onQuestionClick(question)}
                          disabled={disabled}
                          className={cn(
                            "flex-1 text-right p-2.5 bg-white rounded-lg text-xs text-gray-600 transition-all border disabled:opacity-50 leading-relaxed shadow-sm",
                            category.style.borderColor, category.style.hoverBg, "hover:text-gray-800",
                            adminMode && "cursor-default"
                          )}
                        >
                          {question}
                        </button>
                      )}

                      {/* Admin actions for questions */}
                      {adminMode && !(editingQuestion?.catDbId === category.dbId && editingQuestion?.qIndex === qIndex) && (
                        <div className="flex items-center gap-0.5 shrink-0 mt-1.5">
                          <button onClick={() => { setEditingQuestion({ catDbId: category.dbId, qIndex }); setEditQuestionText(question); }} className="p-1 rounded hover:bg-white/50 text-gray-500" title="تعديل"><Pencil className="h-3 w-3" /></button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <button className="p-1 rounded hover:bg-white/50 text-red-500" title="حذف"><Trash2 className="h-3 w-3" /></button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>حذف السؤال؟</AlertDialogTitle>
                                <AlertDialogDescription>سيتم حذف هذا السؤال نهائياً.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDeleteQuestion(category, qIndex)} className="bg-red-600 hover:bg-red-700">حذف</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Add question button/form */}
                  {adminMode && (
                    addingQuestionCat === category.dbId ? (
                      <div className="flex items-center gap-1 mt-1">
                        <Input
                          value={newQuestionText}
                          onChange={e => setNewQuestionText(e.target.value)}
                          placeholder="اكتب السؤال الجديد..."
                          className="h-7 text-xs flex-1"
                          dir="rtl"
                          autoFocus
                          onKeyDown={e => { if (e.key === "Enter") handleAddQuestion(category); if (e.key === "Escape") { setAddingQuestionCat(null); setNewQuestionText(""); } }}
                        />
                        <button onClick={() => handleAddQuestion(category)} className="p-1 rounded hover:bg-white/50 text-emerald-600"><Save className="h-3.5 w-3.5" /></button>
                        <button onClick={() => { setAddingQuestionCat(null); setNewQuestionText(""); }} className="p-1 rounded hover:bg-white/50 text-gray-400"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setAddingQuestionCat(category.dbId); setNewQuestionText(""); }}
                        className={cn("w-full flex items-center justify-center gap-1 p-2 rounded-lg border border-dashed text-xs transition-all", category.style.borderColor, category.style.textColor, category.style.hoverBg)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        إضافة سؤال
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
