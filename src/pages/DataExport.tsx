import { useState } from "react";
import { Download, Loader2, Database } from "lucide-react";
import { secureInvoke } from "@/lib/secureInvoke";
import { exportToExcel } from "@/lib/excelExport";
import { Button } from "@/components/ui/button";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { toast } from "sonner";

const DataExport = () => {
  const [loading, setLoading] = useState(false);

  const handleExportAll = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("admin-stats", {
        body: { action: "exportAllData" },
      });
      if (error) throw error;

      const tables = data?.tables || {};
      const tableNames = Object.keys(tables);

      if (tableNames.length === 0) {
        toast.error("لا يوجد بيانات للتصدير");
        return;
      }

      // Export each table as a separate Excel file
      for (const tableName of tableNames) {
        const rows = tables[tableName];
        if (!rows || rows.length === 0) continue;

        // Build header from first row keys
        const headers = Object.keys(rows[0]);
        const excelData: (string | number | boolean | null)[][] = [
          headers,
          ...rows.map((row: any) =>
            headers.map((h) => {
              const val = row[h];
              if (val === null || val === undefined) return "";
              if (typeof val === "object") return JSON.stringify(val);
              return val;
            })
          ),
        ];

        await exportToExcel(
          excelData,
          tableName,
          `${tableName}_${new Date().toISOString().split("T")[0]}.xlsx`
        );

        // Small delay between downloads so browser doesn't block them
        await new Promise((r) => setTimeout(r, 500));
      }

      toast.success(`تم تصدير ${tableNames.filter(t => tables[t]?.length > 0).length} جدول بنجاح`);
    } catch (error) {
      console.error("Export error:", error);
      toast.error("حدث خطأ أثناء التصدير");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-2xl mx-auto py-12">
        <div className="bg-card rounded-xl border border-border/50 shadow-card p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
            <Database className="h-8 w-8 text-primary" />
          </div>

          <div>
            <h1 className="text-2xl font-bold mb-2">تصدير كل البيانات</h1>
            <p className="text-muted-foreground text-sm">
              سيتم تحميل كل جداول قاعدة البيانات كملفات Excel منفصلة
            </p>
          </div>

          <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground text-right" dir="rtl">
            <p className="font-semibold mb-2">الجداول المشمولة:</p>
            <ul className="grid grid-cols-2 gap-1 list-disc list-inside">
              <li>knowledge_base</li>
              <li>employees</li>
              <li>chat_sessions</li>
              <li>chat_messages</li>
              <li>chat_feedback</li>
              <li>ai_usage_logs</li>
              <li>faq_categories</li>
              <li>test_questions</li>
              <li>test_attempts</li>
              <li>agent_credentials</li>
              <li>question_analytics</li>
              <li>quiz_results</li>
              <li>simulation_sessions</li>
            </ul>
          </div>

          <Button
            size="lg"
            onClick={handleExportAll}
            disabled={loading}
            className="gap-2 px-8"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                جاري التصدير...
              </>
            ) : (
              <>
                <Download className="h-5 w-5" />
                تحميل كل البيانات (Excel)
              </>
            )}
          </Button>
        </div>
      </div>
    </AdminLayout>
  );
};

export default DataExport;
