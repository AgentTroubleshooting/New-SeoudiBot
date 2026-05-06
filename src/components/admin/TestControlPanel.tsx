import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import {
  Lock, Unlock, Calendar, Clock, Loader2, ListChecks, Filter,
  ChevronDown, ChevronUp, CheckSquare, Square
} from "lucide-react";

interface TestConfig {
  enabled: boolean;
  schedule_enabled: boolean;
  schedule_start: string | null;
  schedule_end: string | null;
  selected_categories: string[];
  selected_question_ids: string[];
  selection_mode: "all" | "categories" | "manual" | "both";
}

interface QuestionItem {
  id: string;
  question_text: string;
  category: string | null;
  is_active: boolean;
  question_type: string;
}

const CATEGORIES = [
  "school_visits", "fish", "express", "ota_edit", "branches",
  "meat", "hot_food", "bank_points", "general", "returns",
  "complaints", "digital_substitution", "one_hour_delivery",
];

export function TestControlPanel() {
  const [config, setConfig] = useState<TestConfig>({
    enabled: true,
    schedule_enabled: false,
    schedule_start: null,
    schedule_end: null,
    selected_categories: [],
    selected_question_ids: [],
    selection_mode: "all",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [showQuestions, setShowQuestions] = useState(false);
  const [questionSearch, setQuestionSearch] = useState("");

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getSettings", key: "test_config" },
      });
      if (error) throw error;
      if (data?.value) {
        const v = data.value as any;
        setConfig({
          enabled: v.enabled ?? true,
          schedule_enabled: v.schedule_enabled ?? false,
          schedule_start: v.schedule_start ?? null,
          schedule_end: v.schedule_end ?? null,
          selected_categories: v.selected_categories ?? [],
          selected_question_ids: v.selected_question_ids ?? [],
          selection_mode: v.selection_mode ?? "all",
        });
      }
    } catch (error) {
      console.error("Error fetching test config:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchQuestions = async () => {
    if (questions.length > 0) return;
    setLoadingQuestions(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getQuestions" },
      });
      if (error) throw error;
      setQuestions((data?.questions as unknown as QuestionItem[]) || []);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load questions");
    } finally {
      setLoadingQuestions(false);
    }
  };

  const saveConfig = async (newConfig: TestConfig) => {
    setSaving(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "test_config", value: newConfig },
      });
      if (error) throw error;
      setConfig(newConfig);
      toast.success("Test settings updated successfully");
    } catch (error) {
      console.error("Error saving test config:", error);
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = (checked: boolean) => {
    saveConfig({ ...config, enabled: checked });
  };

  const handleToggleSchedule = (checked: boolean) => {
    saveConfig({ ...config, schedule_enabled: checked });
  };

  const handleSaveSchedule = () => {
    if (config.schedule_enabled && (!config.schedule_start || !config.schedule_end)) {
      toast.error("Please set both start and end times");
      return;
    }
    if (config.schedule_enabled && config.schedule_start && config.schedule_end && config.schedule_start >= config.schedule_end) {
      toast.error("End time must be after start time");
      return;
    }
    saveConfig(config);
  };

  const handleSelectionModeChange = (mode: TestConfig["selection_mode"]) => {
    const newConfig = { ...config, selection_mode: mode };
    if (mode === "all") {
      newConfig.selected_categories = [];
      newConfig.selected_question_ids = [];
    }
    saveConfig(newConfig);
  };

  const toggleCategory = (cat: string) => {
    const newCats = config.selected_categories.includes(cat)
      ? config.selected_categories.filter(c => c !== cat)
      : [...config.selected_categories, cat];
    saveConfig({ ...config, selected_categories: newCats });
  };

  const toggleQuestion = (qId: string) => {
    const newIds = config.selected_question_ids.includes(qId)
      ? config.selected_question_ids.filter(id => id !== qId)
      : [...config.selected_question_ids, qId];
    setConfig(prev => ({ ...prev, selected_question_ids: newIds }));
  };

  const saveSelectedQuestions = () => {
    saveConfig(config);
  };

  const selectAllFiltered = () => {
    const filteredIds = filteredQuestions.map(q => q.id);
    const newIds = [...new Set([...config.selected_question_ids, ...filteredIds])];
    setConfig(prev => ({ ...prev, selected_question_ids: newIds }));
  };

  const deselectAllFiltered = () => {
    const filteredIds = new Set(filteredQuestions.map(q => q.id));
    const newIds = config.selected_question_ids.filter(id => !filteredIds.has(id));
    setConfig(prev => ({ ...prev, selected_question_ids: newIds }));
  };

  const activeQuestions = questions.filter(q => q.is_active);
  const filteredQuestions = activeQuestions.filter(q => {
    if (questionSearch && !q.question_text.toLowerCase().includes(questionSearch.toLowerCase())) return false;
    return true;
  });

  // Count how many questions will be in the test based on selection
  const getSelectedCount = () => {
    if (config.selection_mode === "all") return activeQuestions.length;
    if (config.selection_mode === "categories") {
      return activeQuestions.filter(q => q.category && config.selected_categories.includes(q.category)).length;
    }
    if (config.selection_mode === "manual") {
      return config.selected_question_ids.length;
    }
    // both
    const catIds = new Set(activeQuestions.filter(q => q.category && config.selected_categories.includes(q.category)).map(q => q.id));
    const manualIds = new Set(config.selected_question_ids);
    return new Set([...catIds, ...manualIds]).size;
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-5">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-violet-100 rounded-xl">
          {config.enabled ? (
            <Unlock className="h-5 w-5 text-violet-600" />
          ) : (
            <Lock className="h-5 w-5 text-red-500" />
          )}
        </div>
        <h3 className="font-semibold text-gray-800">Test Access Control</h3>
      </div>

      {/* Manual Toggle */}
      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
        <div>
          <p className="font-medium text-gray-700">Enable Test</p>
          <p className="text-xs text-gray-500">
            {config.enabled ? "Test is currently open for agents" : "Test is currently closed"}
          </p>
        </div>
        <Switch
          checked={config.enabled}
          onCheckedChange={handleToggleEnabled}
          disabled={saving}
        />
      </div>

      {/* Schedule Toggle */}
      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-500" />
          <div>
            <p className="font-medium text-gray-700">Schedule / Deadline</p>
            <p className="text-xs text-gray-500">Auto open/close at specific times</p>
          </div>
        </div>
        <Switch
          checked={config.schedule_enabled}
          onCheckedChange={handleToggleSchedule}
          disabled={saving}
        />
      </div>

      {/* Schedule Date/Time Inputs */}
      {config.schedule_enabled && (
        <div className="space-y-3 p-4 bg-violet-50 rounded-xl border border-violet-200">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="h-4 w-4 text-violet-600" />
            <p className="text-sm font-medium text-violet-700">Set Schedule & Deadline</p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-600 mb-1 block">Start Date & Time</Label>
              <Input
                type="datetime-local"
                value={config.schedule_start || ""}
                onChange={(e) => setConfig(prev => ({ ...prev, schedule_start: e.target.value }))}
                className="text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600 mb-1 block">Deadline (End Date & Time)</Label>
              <Input
                type="datetime-local"
                value={config.schedule_end || ""}
                onChange={(e) => setConfig(prev => ({ ...prev, schedule_end: e.target.value }))}
                className="text-sm"
              />
            </div>
          </div>

          <Button
            onClick={handleSaveSchedule}
            size="sm"
            className="w-full bg-violet-600 hover:bg-violet-700"
            disabled={saving}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Save Schedule
          </Button>

          {config.schedule_start && config.schedule_end && (
            <p className="text-xs text-violet-600 text-center">
              Test will be open from{" "}
              <strong>{new Date(config.schedule_start).toLocaleString("en-US")}</strong>
              {" "}to{" "}
              <strong>{new Date(config.schedule_end).toLocaleString("en-US")}</strong>
            </p>
          )}
        </div>
      )}

      {/* Question Selection */}
      <div className="space-y-3 p-4 bg-blue-50 rounded-xl border border-blue-200">
        <div className="flex items-center gap-2 mb-2">
          <ListChecks className="h-4 w-4 text-blue-600" />
          <p className="text-sm font-medium text-blue-700">Question Selection</p>
          <span className="ml-auto text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
            {getSelectedCount()} questions selected
          </span>
        </div>

        {/* Selection Mode */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { mode: "all" as const, label: "All Active", icon: "📋" },
            { mode: "categories" as const, label: "By Category", icon: "📂" },
            { mode: "manual" as const, label: "Manual Pick", icon: "✅" },
            { mode: "both" as const, label: "Category + Manual", icon: "🔗" },
          ].map(({ mode, label, icon }) => (
            <button
              key={mode}
              onClick={() => handleSelectionModeChange(mode)}
              className={`p-2 rounded-lg text-xs font-medium border transition-all ${
                config.selection_mode === mode
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-600 border-gray-200 hover:border-blue-300"
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>

        {/* Category Selection */}
        {(config.selection_mode === "categories" || config.selection_mode === "both") && (
          <div className="space-y-2">
            <p className="text-xs text-gray-600 font-medium">Select Categories:</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => toggleCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    config.selected_categories.includes(cat)
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white text-gray-600 border-gray-200 hover:border-blue-300"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Manual Question Selection */}
        {(config.selection_mode === "manual" || config.selection_mode === "both") && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-gray-600 font-medium">Select Questions Manually:</p>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-7 gap-1"
                onClick={() => {
                  if (!showQuestions) fetchQuestions();
                  setShowQuestions(!showQuestions);
                }}
              >
                {showQuestions ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {showQuestions ? "Hide" : "Show"} Questions
              </Button>
            </div>

            {showQuestions && (
              <div className="space-y-2">
                {loadingQuestions ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                  </div>
                ) : (
                  <>
                    <Input
                      placeholder="Search questions..."
                      value={questionSearch}
                      onChange={e => setQuestionSearch(e.target.value)}
                      className="text-xs h-8"
                    />
                    <div className="flex items-center gap-2 mb-1">
                      <Button variant="outline" size="sm" className="text-xs h-6 px-2" onClick={selectAllFiltered}>
                        Select All
                      </Button>
                      <Button variant="outline" size="sm" className="text-xs h-6 px-2" onClick={deselectAllFiltered}>
                        Deselect All
                      </Button>
                      <span className="text-xs text-gray-500 ml-auto">
                        {config.selected_question_ids.length} selected
                      </span>
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-1 border border-gray-200 rounded-lg p-2 bg-white">
                      {filteredQuestions.map(q => (
                        <label
                          key={q.id}
                          className={`flex items-start gap-2 p-2 rounded-lg cursor-pointer transition-colors text-xs ${
                            config.selected_question_ids.includes(q.id) ? "bg-blue-50" : "hover:bg-gray-50"
                          }`}
                        >
                          <Checkbox
                            checked={config.selected_question_ids.includes(q.id)}
                            onCheckedChange={() => toggleQuestion(q.id)}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-gray-800 line-clamp-2">{q.question_text}</p>
                            {q.category && (
                              <span className="text-[10px] text-gray-400">{q.category}</span>
                            )}
                          </div>
                        </label>
                      ))}
                      {filteredQuestions.length === 0 && (
                        <p className="text-xs text-gray-400 text-center py-2">No questions found</p>
                      )}
                    </div>
                    <Button
                      onClick={saveSelectedQuestions}
                      size="sm"
                      className="w-full bg-blue-600 hover:bg-blue-700 text-xs"
                      disabled={saving}
                    >
                      {saving ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                      Save Question Selection
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
