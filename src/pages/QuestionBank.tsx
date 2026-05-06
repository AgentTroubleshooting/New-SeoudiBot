import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Loader2, Plus, Pencil, Trash2, Save, X, Search,
  CheckCircle, Settings, AlertTriangle, HelpCircle, MinusCircle, PlusCircle,
  ArrowUp, ArrowDown, GripVertical, Tag, Send
} from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TestControlPanel } from "@/components/admin/TestControlPanel";
import { EmployeeStructurePanel } from "@/components/admin/EmployeeStructurePanel";
import { TestReportsPanel } from "@/components/admin/TestReportsPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface TestQuestion {
  id: string;
  question_text: string;
  question_type: string;
  category: string | null;
  lob: string[] | null;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  correct_answer: string;
  is_active: boolean;
  created_at: string;
  time_override: number | null;
}

interface TestSettings {
  total_questions: number;
  time_per_question: number;
  total_time_minutes: number;
  timer_mode: "per_question" | "total";
}

interface OptionItem {
  id: string;
  text: string;
  isCorrect: boolean;
}

const QUESTION_TYPES = [
  { value: "mcq", label: "Multiple Choice (MCQ)" },
  { value: "true_false", label: "True / False" },
  { value: "open_text", label: "Open Text" },
];

const CATEGORIES = [
  "school_visits", "fish", "express", "ota_edit", "branches",
  "meat", "hot_food", "bank_points", "general", "returns",
  "complaints", "digital_substitution", "one_hour_delivery",
];

const LOBS = [
  { value: "voice", label: "Voice" },
  { value: "whatsapp", label: "Whatsapp" },
  { value: "adb", label: "ADB" },
  { value: "complaint", label: "Complaint" },
  { value: "vip", label: "VIP" },
  { value: "seoudi_app", label: "SEOUDI App & Social Media" },
];

const ALL_OPTION_KEYS = ["a", "b", "c", "d", "e"] as const;

const LETTERS = ["A", "B", "C", "D", "E"];

let optionIdCounter = 0;
const genId = () => `opt_${++optionIdCounter}_${Date.now()}`;

// Convert DB question to options array
const questionToOptions = (q: { option_a: string; option_b: string; option_c: string; option_d: string; option_e: string; correct_answer: string }): OptionItem[] => {
  const opts: OptionItem[] = [];
  ALL_OPTION_KEYS.forEach(key => {
    const val = (q as any)[`option_${key}`];
    if (val && val.trim() !== "" && val !== "-") {
      opts.push({ id: genId(), text: val, isCorrect: q.correct_answer === key });
    }
  });
  return opts;
};

// Convert options array back to DB fields
const optionsToDbFields = (options: OptionItem[]) => {
  const fields: Record<string, string> = {};
  let correctAnswer = "a";
  ALL_OPTION_KEYS.forEach((key, i) => {
    if (i < options.length) {
      fields[`option_${key}`] = options[i].text || "-";
      if (options[i].isCorrect) correctAnswer = key;
    } else {
      fields[`option_${key}`] = "-";
    }
  });
  return { ...fields, correct_answer: correctAnswer };
};

const emptyQuestion: Omit<TestQuestion, "id" | "created_at"> = {
  question_text: "",
  question_type: "mcq",
  category: null,
  lob: null,
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  option_e: "",
  correct_answer: "a",
  is_active: true,
  time_override: null,
};

export default function QuestionBank() {
  const navigate = useNavigate();
  const { isLoading: authLoading, isAdmin, isLoggedIn } = useAuth();
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [activeLob, setActiveLob] = useState<string>("all");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Omit<TestQuestion, "id" | "created_at"> & { id?: string }>(emptyQuestion);
  const [saving, setSaving] = useState(false);

  // Options array for reorder/delete
  const [options, setOptions] = useState<OptionItem[]>([]);

  // Settings
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<TestSettings>({ total_questions: 20, time_per_question: 10, total_time_minutes: 10, timer_mode: "total" });
  const [savingSettings, setSavingSettings] = useState(false);
  const [sendingQuiz, setSendingQuiz] = useState(false);

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || !isAdmin)) navigate("/");
  }, [authLoading, isLoggedIn, isAdmin, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchQuestions();
      fetchSettings();
    }
  }, [isAdmin]);

  const fetchQuestions = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getQuestions" },
      });
      if (error) throw error;
      setQuestions((data?.questions as unknown as TestQuestion[]) || []);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load questions");
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getSettings", key: "test_settings" },
      });
      if (error) throw error;
      if (data?.value) {
        const val = data.value as any;
        setSettings({
          total_questions: val.total_questions ?? 20,
          time_per_question: val.time_per_question ?? 10,
          total_time_minutes: val.total_time_minutes ?? 10,
          timer_mode: val.timer_mode ?? "total",
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "test_settings", value: settings },
      });
      if (error) throw error;
      toast.success("Test settings saved");
      setSettingsOpen(false);
    } catch (e) {
      console.error(e);
      toast.error("Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const openAddDialog = () => {
    setEditingQuestion({ ...emptyQuestion, lob: activeLob !== "all" ? [activeLob] : null });
    setOptions([
      { id: genId(), text: "", isCorrect: true },
      { id: genId(), text: "", isCorrect: false },
    ]);
    setDialogOpen(true);
  };

  const openEditDialog = (q: TestQuestion) => {
    setEditingQuestion({ ...q });
    const opts = questionToOptions(q);
    if (q.question_type === "true_false" && opts.length === 0) {
      setOptions([
        { id: genId(), text: "صح", isCorrect: q.correct_answer === "a" },
        { id: genId(), text: "خطأ", isCorrect: q.correct_answer !== "a" },
      ]);
    } else if (opts.length === 0) {
      setOptions([
        { id: genId(), text: "", isCorrect: true },
        { id: genId(), text: "", isCorrect: false },
      ]);
    } else {
      setOptions(opts);
    }
    setDialogOpen(true);
  };

  // Options manipulation
  const addOptionItem = () => {
    if (options.length >= 5) return;
    setOptions(prev => [...prev, { id: genId(), text: "", isCorrect: false }]);
  };

  const removeOptionItem = (id: string) => {
    if (options.length <= 2) {
      toast.error("Minimum 2 options required");
      return;
    }
    setOptions(prev => {
      const next = prev.filter(o => o.id !== id);
      if (!next.some(o => o.isCorrect) && next.length > 0) {
        next[0].isCorrect = true;
      }
      return next;
    });
  };

  const moveOption = (index: number, direction: "up" | "down") => {
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= options.length) return;
    setOptions(prev => {
      const next = [...prev];
      [next[index], next[newIndex]] = [next[newIndex], next[index]];
      return next;
    });
  };

  const setCorrectOption = (id: string) => {
    setOptions(prev => prev.map(o => ({ ...o, isCorrect: o.id === id })));
  };

  const updateOptionText = (id: string, text: string) => {
    setOptions(prev => prev.map(o => o.id === id ? { ...o, text } : o));
  };

  const handleSaveQuestion = async () => {
    if (!editingQuestion.question_text.trim()) {
      toast.error("Question text is required");
      return;
    }

    let payload: any = {
      question_text: editingQuestion.question_text,
      question_type: editingQuestion.question_type,
      category: editingQuestion.category || null,
      lob: editingQuestion.lob || null,
      is_active: editingQuestion.is_active,
      time_override: editingQuestion.time_override || null,
    };

    if (editingQuestion.question_type === "open_text") {
      payload.option_a = "-";
      payload.option_b = "-";
      payload.option_c = "-";
      payload.option_d = "-";
      payload.option_e = "-";
      payload.correct_answer = editingQuestion.correct_answer;
    } else {
      if (options.filter(o => o.text.trim()).length < 2) {
        toast.error("At least 2 options with text are required");
        return;
      }
      if (!options.some(o => o.isCorrect)) {
        toast.error("Please select a correct answer");
        return;
      }
      const dbFields = optionsToDbFields(options);
      payload = { ...payload, ...dbFields };
    }

    setSaving(true);
    try {
      if (editingQuestion.id) {
        const { error } = await secureInvoke("admin-stats", {
          body: { action: "updateQuestion", questionId: editingQuestion.id, payload },
        });
        if (error) throw error;
        toast.success("Question updated");
      } else {
        const { error } = await secureInvoke("admin-stats", {
          body: { action: "createQuestion", payload },
        });
        if (error) throw error;
        toast.success("Question added");
      }
      setDialogOpen(false);
      fetchQuestions();
    } catch (e) {
      console.error(e);
      toast.error("Failed to save question");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "deleteQuestion", questionId: id },
      });
      if (error) throw error;
      setQuestions(questions.filter(q => q.id !== id));
      toast.success("Question deleted");
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete question");
    }
  };

  const handleToggleActive = async (id: string, current: boolean) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "toggleQuestionActive", questionId: id, isActive: !current },
      });
      if (error) throw error;
      setQuestions(questions.map(q => q.id === id ? { ...q, is_active: !current } : q));
    } catch (e) {
      console.error(e);
      toast.error("Failed to update");
    }
  };

  const handleToggleLob = async (questionId: string, lobValue: string) => {
    const question = questions.find(q => q.id === questionId);
    if (!question) return;
    const currentLobs = question.lob || [];
    const newLobs = currentLobs.includes(lobValue)
      ? currentLobs.filter(l => l !== lobValue)
      : [...currentLobs, lobValue];
    const finalLobs = newLobs.length > 0 ? newLobs : null;
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "updateQuestion", questionId, payload: { lob: finalLobs } },
      });
      if (error) throw error;
      setQuestions(questions.map(q => q.id === questionId ? { ...q, lob: finalLobs } : q));
      toast.success("LOBs updated");
    } catch (e) {
      console.error(e);
      toast.error("Failed to update LOBs");
    }
  };

  const handleClearLobs = async (questionId: string) => {
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "updateQuestion", questionId, payload: { lob: null } },
      });
      if (error) throw error;
      setQuestions(questions.map(q => q.id === questionId ? { ...q, lob: null } : q));
      toast.success("LOBs cleared");
    } catch (e) {
      console.error(e);
      toast.error("Failed to clear LOBs");
    }
  };

  const handleSendQuiz = async (lobValue: string) => {
    // Get all active questions that are currently in the "all" bank but not assigned to this LOB
    const lobQuestionsList = questions.filter(q => q.lob && q.lob.includes(lobValue) && q.is_active);
    if (lobQuestionsList.length === 0) {
      toast.error("لا توجد أسئلة مخصصة لهذا القسم. أضف أسئلة أولاً.");
      return;
    }

    setSendingQuiz(true);
    try {
      // Enable the test
      const { error } = await secureInvoke("admin-stats", {
        body: {
          action: "saveSettings",
          key: "test_config",
          value: { enabled: true, reason: "" },
        },
      });
      if (error) throw error;
      toast.success(`تم إرسال الكويز لفريق ${getLobLabel(lobValue)} (${lobQuestionsList.length} سؤال) وتفعيل الاختبار ✅`);
    } catch (e) {
      console.error(e);
      toast.error("فشل إرسال الكويز");
    } finally {
      setSendingQuiz(false);
    }
  };

  const filtered = questions.filter(q => {
    if (activeLob !== "all" && !(q.lob && q.lob.includes(activeLob))) return false;
    if (search && !q.question_text.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterType !== "all" && q.question_type !== filterType) return false;
    if (filterCategory !== "all" && q.category !== filterCategory) return false;
    return true;
  });

  const lobQuestions = activeLob === "all" ? questions : questions.filter(q => q.lob && q.lob.includes(activeLob));
  const activeCount = lobQuestions.filter(q => q.is_active).length;
  const draftCount = lobQuestions.filter(q => !q.is_active).length;
  const readinessPercent = lobQuestions.length > 0 ? Math.round((activeCount / lobQuestions.length) * 100) : 0;

  const getCorrectAnswerText = (q: TestQuestion) => {
    if (q.question_type === "open_text") return q.correct_answer || "Open text";
    const map: Record<string, string> = { a: q.option_a, b: q.option_b, c: q.option_c, d: q.option_d, e: q.option_e };
    return map[q.correct_answer] || q.correct_answer;
  };

  const getLobLabel = (lobValue: string) => {
    return LOBS.find(l => l.value === lobValue)?.label || lobValue;
  };

  // Generate QID prefix based on LOB
  const getQidPrefix = (lob: string | null) => {
    if (!lob) return "Q";
    const map: Record<string, string> = {
      voice: "V", whatsapp: "W", adb: "A", complaint: "C", vip: "P", seoudi_app: "S"
    };
    return map[lob] || "Q";
  };

  if (authLoading || !isAdmin) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-purple" />
        </div>
      </AdminLayout>
    );
  }

  const headerButtons = (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)} className="gap-2">
        <Settings className="h-4 w-4" />
        Test Settings
      </Button>
      <Button size="sm" onClick={openAddDialog} className="gap-2 bg-purple text-purple-foreground hover:bg-purple/90">
        <Plus className="h-4 w-4" />
        Add Question
      </Button>
    </div>
  );

  return (
    <AdminLayout headerExtra={headerButtons}>

      <div className="max-w-7xl mx-auto p-6">
        <h1 className="text-2xl font-bold text-foreground mb-6">🎓 Quizzes</h1>

        <Tabs defaultValue="question-bank" className="w-full">
          <TabsList className="grid grid-cols-4 gap-3 mb-6 h-auto bg-transparent p-0">
            {[
              { value: "structure", icon: "📋", label: "Structure", bg: "bg-teal-50", border: "border-teal-200", iconBg: "bg-teal-600", text: "text-teal-700" },
              { value: "question-bank", icon: "❓", label: "Question Bank", bg: "bg-rose-50", border: "border-rose-200", iconBg: "bg-rose-500", text: "text-rose-600" },
              { value: "lob-quizzes", icon: "🎯", label: "LOB Quizzes", bg: "bg-blue-50", border: "border-blue-200", iconBg: "bg-blue-500", text: "text-blue-600" },
              { value: "test-reports", icon: "📊", label: "Test Reports", bg: "bg-purple-50", border: "border-purple-200", iconBg: "bg-purple-500", text: "text-purple-600" },
            ].map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all duration-200 shadow-sm hover:shadow-md data-[state=active]:shadow-lg data-[state=active]:ring-2 data-[state=active]:ring-offset-1 ${tab.border} ${tab.bg} data-[state=active]:ring-current`}
              >
                <div className={`w-9 h-9 rounded-lg ${tab.iconBg} flex items-center justify-center text-white text-base`}>
                  {tab.icon}
                </div>
                <span className={`text-xs font-semibold ${tab.text}`}>{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Tab 1: Structure */}
          <TabsContent value="structure">
            <EmployeeStructurePanel />
          </TabsContent>

          {/* Tab 2: Question Bank */}
          <TabsContent value="question-bank">
            {/* LOB Tabs */}
            <div className="mb-6">
              <h2 className="text-xl font-bold text-primary mb-4 italic">Monthly Quiz</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setActiveLob("all")}
                  className={`px-5 py-2 rounded-lg text-sm font-semibold border-2 transition-all ${
                    activeLob === "all"
                      ? "bg-primary text-primary-foreground border-primary shadow-md"
                      : "bg-background text-foreground border-border hover:border-primary/50"
                  }`}
                >
                  All
                </button>
                {LOBS.map(lob => {
                  const count = questions.filter(q => q.lob && q.lob.includes(lob.value)).length;
                  return (
                    <button
                      key={lob.value}
                      onClick={() => setActiveLob(lob.value)}
                      className={`px-5 py-2 rounded-lg text-sm font-semibold border-2 transition-all ${
                        activeLob === lob.value
                          ? "bg-primary text-primary-foreground border-primary shadow-md"
                          : "bg-background text-foreground border-border hover:border-primary/50"
                      }`}
                    >
                      {lob.label}
                      {count > 0 && (
                        <span className="ml-1.5 text-xs opacity-75">({count})</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* LOB Stats */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold text-foreground">
                  {activeLob === "all" ? "All Questions" : `${getLobLabel(activeLob)} Team Question Bank`}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span>Total Questions: <strong className="text-primary">{lobQuestions.length}</strong></span>
                <span>Active: <strong className="text-green-600">{activeCount}</strong></span>
                <span>Draft: <strong className="text-amber-600">{draftCount}</strong></span>
                <span>Quiz Readiness: <strong className={readinessPercent >= 80 ? "text-green-600" : readinessPercent >= 50 ? "text-amber-600" : "text-red-600"}>{readinessPercent}%</strong></span>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="glass-card rounded-2xl p-5 mb-6 border border-white/40">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search questions..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <Select value={filterType} onValueChange={setFilterType}>
                  <SelectTrigger><SelectValue placeholder="Question Type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {QUESTION_TYPES.map(t => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {CATEGORIES.map(c => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Questions List */}
            <div className="space-y-3">
              {loading ? (
                <div className="bg-card rounded-2xl border border-border p-12 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
                  <p className="text-muted-foreground">Loading questions...</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="glass-card rounded-2xl p-12 text-center border border-white/40">
                  <HelpCircle className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <p className="text-muted-foreground">No questions found</p>
                </div>
              ) : (
                filtered.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`bg-card rounded-xl border p-5 transition-all hover:shadow-md ${
                      q.is_active ? "border-border" : "border-destructive/30 bg-destructive/5"
                    }`}
                  >
                    {/* Question Header */}
                    <div className="flex items-center gap-3 mb-3 flex-wrap">
                      <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-primary text-primary-foreground">
                        QID: {getQidPrefix(q.lob?.[0] || null)}-{String(idx + 1).padStart(3, '0')}
                      </span>
                      {q.category && (
                        <span className="text-xs text-muted-foreground">
                          Category: <strong>{q.category}</strong>
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        Type: <strong>
                          {q.question_type === "mcq" ? "Multiple Choice" : q.question_type === "open_text" ? "Open Ended" : "True / False"}
                        </strong>
                      </span>
                      {q.lob && q.lob.length > 0 && activeLob === "all" && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-accent text-accent-foreground font-medium">
                          {q.lob.map(l => getLobLabel(l)).join(", ")}
                        </span>
                      )}
                      {!q.is_active && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/10 text-destructive font-medium">
                          Inactive
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-foreground mb-3" dir="rtl">
                      {q.question_text}
                    </p>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 text-xs text-green-600">
                        <CheckCircle className="h-3 w-3" />
                        <span dir="rtl">{getCorrectAnswerText(q)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button size="sm" variant="outline" className="gap-1 text-xs h-8">
                              <Tag className="h-3 w-3" />
                              {q.lob && q.lob.length > 0 ? q.lob.map(l => getLobLabel(l)).join(", ") : "Assign LOB"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-52 p-2" align="end">
                            <p className="text-xs font-medium text-muted-foreground mb-2 px-2">Select LOBs:</p>
                            <div className="space-y-1">
                              {LOBS.map(lob => {
                                const isSelected = q.lob?.includes(lob.value) || false;
                                return (
                                  <button
                                    key={lob.value}
                                    onClick={() => handleToggleLob(q.id, lob.value)}
                                    className={`w-full text-left text-xs px-3 py-2 rounded-md transition-colors flex items-center gap-2 ${
                                      isSelected ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted"
                                    }`}
                                  >
                                    <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                                      isSelected ? "bg-primary border-primary text-primary-foreground" : "border-border"
                                    }`}>
                                      {isSelected && "✓"}
                                    </span>
                                    {lob.label}
                                  </button>
                                );
                              })}
                              {q.lob && q.lob.length > 0 && (
                                <button
                                  onClick={() => handleClearLobs(q.id)}
                                  className="w-full text-left text-xs px-3 py-2 rounded-md text-destructive hover:bg-destructive/10 mt-1 border-t border-border pt-2"
                                >
                                  Clear All
                                </button>
                              )}
                            </div>
                          </PopoverContent>
                        </Popover>
                        <Switch
                          checked={q.is_active}
                          onCheckedChange={() => handleToggleActive(q.id, q.is_active)}
                          className="scale-75"
                        />
                        <Button
                          size="sm"
                          className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1 text-xs h-8"
                          onClick={() => openEditDialog(q)}
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="destructive" className="gap-1 text-xs h-8">
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle className="flex items-center gap-2">
                                <AlertTriangle className="h-5 w-5 text-destructive" />
                                Delete Question?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently delete this question from the bank.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(q.id)} className="bg-destructive hover:bg-destructive/90">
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
          </TabsContent>

          {/* Tab 3: LOB Quizzes */}
          <TabsContent value="lob-quizzes">
            {/* Test Control Panel */}
            <div className="mb-6">
              <TestControlPanel />
            </div>

            {/* LOB Cards with Send Quiz */}
            <h2 className="text-xl font-bold text-foreground mb-4">إرسال كويز حسب الـ LOB</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {LOBS.map(lob => {
                const lobCount = questions.filter(q => q.lob && q.lob.includes(lob.value) && q.is_active).length;
                return (
                  <div key={lob.value} className="bg-card rounded-xl border border-border p-5 space-y-3">
                    <h3 className="text-lg font-bold text-foreground">{lob.label}</h3>
                    <p className="text-sm text-muted-foreground">
                      أسئلة نشطة: <strong className="text-primary">{lobCount}</strong>
                    </p>
                    <Button
                      className="w-full gap-2"
                      disabled={sendingQuiz || lobCount === 0}
                      onClick={() => handleSendQuiz(lob.value)}
                    >
                      {sendingQuiz ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      ابعت الكويز ({lobCount} سؤال)
                    </Button>
                  </div>
                );
              })}
            </div>
          </TabsContent>

          {/* Tab 4: Test Reports */}
          <TabsContent value="test-reports">
            <TestReportsPanel />
          </TabsContent>
        </Tabs>
      </div>

      {/* Add/Edit Question Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingQuestion.id ? <Pencil className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              {editingQuestion.id ? "Edit Question" : "Add New Question"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* LOB Selection */}
            <div>
              <Label className="mb-2 block">LOB (Line of Business)</Label>
              <div className="flex flex-wrap gap-2">
                {LOBS.map(l => {
                  const isSelected = editingQuestion.lob?.includes(l.value) || false;
                  return (
                    <button
                      key={l.value}
                      type="button"
                      onClick={() => {
                        const currentLobs = editingQuestion.lob || [];
                        const newLobs = isSelected
                          ? currentLobs.filter(v => v !== l.value)
                          : [...currentLobs, l.value];
                        setEditingQuestion(prev => ({ ...prev, lob: newLobs.length > 0 ? newLobs : null }));
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-foreground border-border hover:border-primary/50"
                      }`}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question Type */}
            <div>
              <Label className="mb-2 block">Question Type</Label>
              <Select
                value={editingQuestion.question_type}
                onValueChange={v => {
                  setEditingQuestion(prev => ({ ...prev, question_type: v }));
                  if (v === "true_false") {
                    setOptions([
                      { id: genId(), text: "صح", isCorrect: true },
                      { id: genId(), text: "خطأ", isCorrect: false },
                    ]);
                  } else if (v === "mcq") {
                    if (editingQuestion.id) {
                      const original = questions.find(q => q.id === editingQuestion.id);
                      if (original) {
                        const originalOpts = questionToOptions(original);
                        if (originalOpts.length >= 2) {
                          setOptions(originalOpts);
                        } else {
                          setOptions([
                            { id: genId(), text: "", isCorrect: true },
                            { id: genId(), text: "", isCorrect: false },
                          ]);
                        }
                      }
                    } else {
                      setOptions([
                        { id: genId(), text: "", isCorrect: true },
                        { id: genId(), text: "", isCorrect: false },
                      ]);
                    }
                  }
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {QUESTION_TYPES.map(t => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Category */}
            <div>
              <Label className="mb-2 block">Category</Label>
              <Select
                value={editingQuestion.category || "none"}
                onValueChange={v => setEditingQuestion(prev => ({ ...prev, category: v === "none" ? null : v }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Category</SelectItem>
                  {CATEGORIES.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Question Text */}
            <div>
              <Label className="mb-2 block">Question Text</Label>
              <Textarea
                value={editingQuestion.question_text}
                onChange={e => setEditingQuestion(prev => ({ ...prev, question_text: e.target.value }))}
                placeholder="Enter the question..."
                dir="rtl"
                rows={3}
              />
            </div>

            {/* Options */}
            {editingQuestion.question_type === "open_text" ? (
              <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
                <p className="text-sm text-amber-700 mb-2">This is an open text question — no options needed.</p>
                <div>
                  <Label className="mb-1 block text-sm">Expected Answer (for reference)</Label>
                  <Textarea
                    value={editingQuestion.correct_answer}
                    onChange={e => setEditingQuestion(prev => ({ ...prev, correct_answer: e.target.value }))}
                    placeholder="Type the expected answer..."
                    dir="rtl"
                    rows={2}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">
                    Options ({options.length})
                  </Label>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 text-xs px-2"
                      onClick={addOptionItem}
                      disabled={options.length >= 5}
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  {options.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                        opt.isCorrect
                          ? "border-emerald-300 bg-emerald-50/50"
                          : "border-gray-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveOption(idx, "up")}
                          disabled={idx === 0}
                          className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                        >
                          <ArrowUp className="h-3 w-3 text-gray-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveOption(idx, "down")}
                          disabled={idx === options.length - 1}
                          className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                        >
                          <ArrowDown className="h-3 w-3 text-gray-500" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCorrectOption(opt.id)}
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                          opt.isCorrect
                            ? "bg-emerald-500 text-white shadow-sm"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                        title="Click to set as correct answer"
                      >
                        {LETTERS[idx]}
                      </button>

                      <Input
                        value={opt.text}
                        onChange={e => updateOptionText(opt.id, e.target.value)}
                        placeholder={`Option ${LETTERS[idx]}`}
                        dir="rtl"
                        className="flex-1"
                      />

                      <button
                        type="button"
                        onClick={() => removeOptionItem(opt.id)}
                        disabled={options.length <= 2}
                        className="p-1.5 rounded-full hover:bg-red-100 text-gray-400 hover:text-red-500 disabled:opacity-30 disabled:hover:bg-transparent transition-colors shrink-0"
                        title="Remove option"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-gray-400">
                  Click on a letter circle to set correct answer • Use arrows to reorder • Click trash to delete
                </p>
              </div>
            )}

            {/* Custom Time Override */}
            <div className="p-3 bg-gray-50 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm">Custom Time (seconds)</Label>
                <Switch
                  checked={editingQuestion.time_override !== null && editingQuestion.time_override > 0}
                  onCheckedChange={v => setEditingQuestion(prev => ({
                    ...prev,
                    time_override: v ? settings.time_per_question : null,
                  }))}
                />
              </div>
              {editingQuestion.time_override !== null && editingQuestion.time_override > 0 && (
                <div className="flex items-center gap-3">
                  <Slider
                    value={[editingQuestion.time_override]}
                    onValueChange={v => setEditingQuestion(prev => ({ ...prev, time_override: v[0] }))}
                    min={5}
                    max={300}
                    step={5}
                    className="flex-1"
                  />
                  <span className="text-sm font-bold text-violet-600 min-w-[3rem] text-center">
                    {editingQuestion.time_override}s
                  </span>
                </div>
              )}
              {editingQuestion.time_override === null && (
                <p className="text-xs text-gray-400">Uses default: {settings.time_per_question}s</p>
              )}
            </div>

            {/* Active */}
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
              <Label>Active</Label>
              <Switch
                checked={editingQuestion.is_active}
                onCheckedChange={v => setEditingQuestion(prev => ({ ...prev, is_active: v }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveQuestion} disabled={saving} className="bg-violet-600 hover:bg-violet-700 gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Test Settings Dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Test Settings
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Number of Questions</Label>
                <span className="text-lg font-bold text-violet-600">{settings.total_questions}</span>
              </div>
              <Slider
                value={[settings.total_questions]}
                onValueChange={v => setSettings(prev => ({ ...prev, total_questions: v[0] }))}
                min={5}
                max={50}
                step={1}
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>5</span>
                <span>50</span>
              </div>
            </div>

            {/* Timer Mode Toggle */}
            <div>
              <Label className="mb-2 block">Timer Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSettings(prev => ({ ...prev, timer_mode: "total" }))}
                  className={`p-3 rounded-lg text-sm font-medium border transition-all ${
                    settings.timer_mode === "total"
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-white text-gray-600 border-gray-200 hover:border-amber-300"
                  }`}
                >
                  ⏱️ Total Quiz Time
                </button>
                <button
                  onClick={() => setSettings(prev => ({ ...prev, timer_mode: "per_question" }))}
                  className={`p-3 rounded-lg text-sm font-medium border transition-all ${
                    settings.timer_mode === "per_question"
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-white text-gray-600 border-gray-200 hover:border-amber-300"
                  }`}
                >
                  ⏲️ Per Question
                </button>
              </div>
            </div>

            {settings.timer_mode === "total" ? (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label>Total Quiz Time (minutes)</Label>
                  <span className="text-lg font-bold text-amber-600">{settings.total_time_minutes} min</span>
                </div>
                <Slider
                  value={[settings.total_time_minutes]}
                  onValueChange={v => setSettings(prev => ({ ...prev, total_time_minutes: v[0] }))}
                  min={1}
                  max={60}
                  step={1}
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                  <span>1 min</span>
                  <span>60 min</span>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label>Time per Question (seconds)</Label>
                  <span className="text-lg font-bold text-amber-600">{settings.time_per_question}s</span>
                </div>
                <Slider
                  value={[settings.time_per_question]}
                  onValueChange={v => setSettings(prev => ({ ...prev, time_per_question: v[0] }))}
                  min={5}
                  max={120}
                  step={5}
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                  <span>5s</span>
                  <span>120s</span>
                </div>
              </div>
            )}

            <div className="bg-violet-50 rounded-xl p-3 border border-violet-200 text-sm text-violet-700">
              <p>The test will pick <strong>{settings.total_questions}</strong> random questions from the active pool ({activeCount} available) with{" "}
                {settings.timer_mode === "total" 
                  ? <><strong>{settings.total_time_minutes} minutes</strong> total time for the entire quiz.</>
                  : <><strong>{settings.time_per_question}s</strong> per question.</>
                }
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSettingsOpen(false)}>Cancel</Button>
            <Button onClick={saveSettings} disabled={savingSettings} className="bg-violet-600 hover:bg-violet-700 gap-2">
              {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
