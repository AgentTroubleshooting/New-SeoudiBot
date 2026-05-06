import { useState, useEffect } from "react";
import { Switch } from "@/components/ui/switch";
import { secureInvoke } from "@/lib/secureInvoke";
import { toast } from "sonner";
import { BookOpen, BookX, Loader2, MessageCircleOff, MessageCircle } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function MagazineControlPanel() {
  const [enabled, setEnabled] = useState(true);
  const [reason, setReason] = useState("");
  const [chatEnabled, setChatEnabled] = useState(true);
  const [chatReason, setChatReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingChat, setSavingChat] = useState(false);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const [magRes, chatRes] = await Promise.all([
        secureInvoke("admin-stats", { body: { action: "getSettings", key: "magazine_enabled" } }),
        secureInvoke("admin-stats", { body: { action: "getSettings", key: "magazine_chat_enabled" } }),
      ]);

      const val = magRes.data?.value;
      if (val !== null && val !== undefined) {
        if (typeof val === "object" && val !== null) {
          setEnabled((val as any).enabled !== false);
          setReason((val as any).reason || "");
        } else {
          setEnabled(val === true);
        }
      }

      const chatVal = chatRes.data?.value;
      if (chatVal !== null && chatVal !== undefined) {
        if (typeof chatVal === "object" && chatVal !== null) {
          setChatEnabled((chatVal as any).enabled !== false);
          setChatReason((chatVal as any).reason || "");
        } else {
          setChatEnabled(chatVal === true);
        }
      }
    } catch (error) {
      console.error("Error fetching magazine config:", error);
    } finally {
      setLoading(false);
    }
  };

  const saveConfig = async (newEnabled: boolean, newReason?: string) => {
    setSaving(true);
    try {
      const value = { enabled: newEnabled, reason: newReason ?? reason };
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "magazine_enabled", value },
      });
      if (error) throw error;
      setEnabled(newEnabled);
      if (newReason !== undefined) setReason(newReason);
      toast.success(newEnabled ? "المجلة مفعلة للموظفين" : "المجلة مغلقة للموظفين");
    } catch (error) {
      console.error("Error saving magazine config:", error);
      toast.error("فشل في حفظ الإعدادات");
    } finally {
      setSaving(false);
    }
  };

  const saveChatConfig = async (newEnabled: boolean, newReason?: string) => {
    setSavingChat(true);
    try {
      const value = { enabled: newEnabled, reason: newReason ?? chatReason };
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "magazine_chat_enabled", value },
      });
      if (error) throw error;
      setChatEnabled(newEnabled);
      if (newReason !== undefined) setChatReason(newReason);
      toast.success(newEnabled ? "شات المجلة مفعل" : "شات المجلة مغلق");
    } catch (error) {
      console.error("Error saving chat config:", error);
      toast.error("فشل في حفظ الإعدادات");
    } finally {
      setSavingChat(false);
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
        <div className="p-2 bg-rose-100 rounded-xl">
          {enabled ? (
            <BookOpen className="h-5 w-5 text-rose-600" />
          ) : (
            <BookX className="h-5 w-5 text-red-500" />
          )}
        </div>
        <h3 className="font-semibold text-gray-800">Magazine Access Control</h3>
      </div>

      {/* Magazine Access Toggle */}
      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
        <div>
          <p className="font-medium text-gray-700">تفعيل المجلة (عرض + تحميل)</p>
          <p className="text-xs text-gray-500">
            {enabled ? "المجلة مفعلة - العرض والتحميل متاح للموظفين" : "المجلة مغلقة بالكامل"}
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
          <p className="text-sm font-medium text-red-700">رسالة الإغلاق (اختياري)</p>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: المجلة تحت الصيانة، جرب تاني بعدين..."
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
            حفظ الرسالة
          </Button>
        </div>
      )}

      {/* Magazine Chat Toggle */}
      {enabled && (
        <>
          <div className="border-t border-gray-200 pt-4">
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-lg bg-orange-100">
                  {chatEnabled ? (
                    <MessageCircle className="h-4 w-4 text-orange-600" />
                  ) : (
                    <MessageCircleOff className="h-4 w-4 text-red-500" />
                  )}
                </div>
                <div>
                  <p className="font-medium text-gray-700">تفعيل شات المجلة</p>
                  <p className="text-xs text-gray-500">
                    {chatEnabled ? "الشات مفعل - الموظفين يقدروا يسألوا عن المنتجات" : "الشات مغلق - بس العرض والتحميل متاح"}
                  </p>
                </div>
              </div>
              <Switch
                checked={chatEnabled}
                onCheckedChange={(checked) => saveChatConfig(checked)}
                disabled={savingChat}
              />
            </div>
          </div>

          {!chatEnabled && (
            <div className="p-4 bg-orange-50 rounded-xl border border-orange-200 space-y-3">
              <p className="text-sm font-medium text-orange-700">رسالة إغلاق الشات (اختياري)</p>
              <Textarea
                value={chatReason}
                onChange={(e) => setChatReason(e.target.value)}
                placeholder="مثال: الشات مغلق مؤقتاً، هيرجع قريب..."
                className="text-sm resize-none"
                rows={2}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => saveChatConfig(false, chatReason)}
                disabled={savingChat}
                className="w-full"
              >
                {savingChat ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                حفظ الرسالة
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
