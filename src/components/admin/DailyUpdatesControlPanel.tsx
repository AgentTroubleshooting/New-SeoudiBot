import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function DailyUpdatesControlPanel() {
  const [enabled, setEnabled] = useState(true);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "getSettings", key: "daily_updates_enabled" },
      });
      if (error) throw error;
      const val = data?.value;
      if (val !== null && val !== undefined) {
        if (typeof val === "object" && val !== null) {
          const cfg = val as any;
          setEnabled(cfg.enabled !== false);
          setReason(cfg.reason || "");
        } else {
          setEnabled(val === true);
        }
      }
    } catch (error) {
      console.error("Error fetching daily updates config:", error);
    } finally {
      setLoading(false);
    }
  };

  const saveConfig = async (newEnabled: boolean, newReason?: string) => {
    setSaving(true);
    try {
      const value = { enabled: newEnabled, reason: newReason ?? reason };
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "daily_updates_enabled", value },
      });
      if (error) throw error;
      setEnabled(newEnabled);
      if (newReason !== undefined) setReason(newReason);
      toast.success(newEnabled ? "التحديثات اليومية مفتوحة للموظفين" : "التحديثات اليومية مغلقة");
    } catch (error) {
      console.error("Error saving daily updates config:", error);
      toast.error("فشل في حفظ الإعدادات");
    } finally {
      setSaving(false);
    }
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
    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-amber-100 rounded-xl">
          {enabled ? (
            <Bell className="h-5 w-5 text-amber-600" />
          ) : (
            <BellOff className="h-5 w-5 text-red-500" />
          )}
        </div>
        <h3 className="font-semibold text-gray-800">Daily Updates Access</h3>
      </div>

      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
        <div>
          <p className="font-medium text-gray-700">Enable Daily Updates</p>
          <p className="text-xs text-gray-500">
            {enabled ? "Daily Updates is open for agents" : "Daily Updates is currently closed"}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => saveConfig(checked)}
          disabled={saving}
        />
      </div>

      {!enabled && (
        <div className="p-4 bg-red-50 rounded-xl border border-red-200 space-y-3">
          <p className="text-sm font-medium text-red-700">Disable Message (optional)</p>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Daily Updates is under maintenance..."
            className="text-sm resize-none"
            rows={2}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => saveConfig(false, reason)}
            disabled={saving}
            className="w-full"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Save Message
          </Button>
        </div>
      )}
    </div>
  );
}
