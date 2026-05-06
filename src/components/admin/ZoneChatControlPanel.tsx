import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { MapPin, MapPinOff, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function ZoneChatControlPanel() {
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
        body: { action: "getSettings", key: "zone_chat_enabled" },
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
      console.error("Error fetching zone chat config:", error);
    } finally {
      setLoading(false);
    }
  };

  const saveConfig = async (newEnabled: boolean, newReason?: string) => {
    setSaving(true);
    try {
      const value = { enabled: newEnabled, reason: newReason ?? reason };
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "zone_chat_enabled", value },
      });
      if (error) throw error;
      setEnabled(newEnabled);
      if (newReason !== undefined) setReason(newReason);
      toast.success(newEnabled ? "Zone Chat enabled for agents" : "Zone Chat disabled for agents");
    } catch (error) {
      console.error("Error saving zone chat config:", error);
      toast.error("Failed to save settings");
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
        <div className="p-2 bg-blue-100 rounded-xl">
          {enabled ? (
            <MapPin className="h-5 w-5 text-blue-600" />
          ) : (
            <MapPinOff className="h-5 w-5 text-red-500" />
          )}
        </div>
        <h3 className="font-semibold text-gray-800">Zone Chat Access</h3>
      </div>

      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
        <div>
          <p className="font-medium text-gray-700">Enable Zone Chat</p>
          <p className="text-xs text-gray-500">
            {enabled ? "Zone Chat is open for agents" : "Zone Chat is currently closed"}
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
            placeholder="e.g. Zone Chat is under maintenance..."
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
