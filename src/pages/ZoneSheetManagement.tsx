import { useState, useEffect, useMemo } from "react";

import { AdminLayout } from "@/components/layout/AdminLayout";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToExcel } from "@/lib/excelExport";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Search, Plus, Pencil, Trash2, Loader2, RefreshCw, Filter, Download, Upload, AlertTriangle } from "lucide-react";

interface BranchRegion {
  id: string;
  governorate: string;
  neighborhood: string;
  region: string;
  branch: string;
  delivery_times: string[];
  source: string | null;
}

const EMPTY_FORM: Omit<BranchRegion, "id"> = {
  governorate: "",
  neighborhood: "",
  region: "",
  branch: "",
  delivery_times: [],
  source: "branches",
};

export default function ZoneSheetManagement() {
  const { user } = useAuth();
  const [data, setData] = useState<BranchRegion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [timesInput, setTimesInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const fileInputRef = useState<HTMLInputElement | null>(null);

  const fetchData = async () => {
    setLoading(true);
    // Fetch all records using pagination to handle >1000 rows
    let allRows: BranchRegion[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: rows, error } = await supabase
        .from("branch_regions")
        .select("*")
        .order("branch")
        .order("region")
        .order("neighborhood")
        .range(from, from + pageSize - 1);
      if (error) { toast.error("خطأ في تحميل البيانات"); break; }
      if (!rows || rows.length === 0) break;
      allRows = [...allRows, ...rows.map(r => ({
        ...r,
        delivery_times: Array.isArray(r.delivery_times) ? r.delivery_times as string[] : [],
      }))];
      if (rows.length < pageSize) break;
      from += pageSize;
    }
    setData(allRows);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const branches = useMemo(() => {
    const set = new Set(data.map(d => d.branch));
    return Array.from(set).sort();
  }, [data]);

  const filtered = useMemo(() => {
    let result = data;
    if (branchFilter !== "all") result = result.filter(d => d.branch === branchFilter);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      result = result.filter(d =>
        d.governorate.toLowerCase().includes(s) ||
        d.neighborhood.toLowerCase().includes(s) ||
        d.region.toLowerCase().includes(s) ||
        d.branch.toLowerCase().includes(s)
      );
    }
    return result;
  }, [data, search, branchFilter]);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setTimesInput("");
    setDialogOpen(true);
  };

  const openEdit = (item: BranchRegion) => {
    setEditingId(item.id);
    setForm({
      governorate: item.governorate,
      neighborhood: item.neighborhood,
      region: item.region,
      branch: item.branch,
      delivery_times: item.delivery_times,
      source: item.source,
    });
    setTimesInput(item.delivery_times.join("\n"));
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.neighborhood.trim() || !form.branch.trim()) {
      toast.error("الحي والفرع مطلوبين");
      return;
    }
    setSaving(true);
    const times = timesInput.split("\n").map(t => t.trim()).filter(Boolean);
    const payload = {
      governorate: form.governorate.trim(),
      neighborhood: form.neighborhood.trim(),
      region: form.region.trim(),
      branch: form.branch.trim(),
      delivery_times: times,
      source: form.source || "branches",
    };

    if (editingId) {
      const { error } = await supabase.from("branch_regions").update(payload).eq("id", editingId);
      if (error) toast.error("خطأ في التحديث");
      else { toast.success("تم التحديث"); setDialogOpen(false); fetchData(); }
    } else {
      const { error } = await supabase.from("branch_regions").insert(payload);
      if (error) toast.error("خطأ في الإضافة");
      else { toast.success("تمت الإضافة"); setDialogOpen(false); fetchData(); }
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("branch_regions").delete().eq("id", id);
    if (error) toast.error("خطأ في الحذف");
    else { toast.success("تم الحذف"); fetchData(); }
  };

  const handleClearAll = async () => {
    setClearing(true);
    try {
      // Delete in batches to handle large datasets
      let deleted = 0;
      while (true) {
        const { data: batch } = await supabase
          .from("branch_regions")
          .select("id")
          .limit(500);
        if (!batch || batch.length === 0) break;
        const ids = batch.map(r => r.id);
        const { error } = await supabase.from("branch_regions").delete().in("id", ids);
        if (error) { toast.error("خطأ في المسح"); break; }
        deleted += ids.length;
      }
      toast.success(`تم مسح ${deleted} سجل بنجاح`);
      fetchData();
    } catch (e) {
      toast.error("حدث خطأ أثناء المسح");
    }
    setClearing(false);
  };

  const handleUploadExcel = async (file: File) => {
    setUploading(true);
    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      
      // Parse the main sheet (first sheet)
      const mainSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows: any[][] = XLSX.utils.sheet_to_json(mainSheet, { header: 1 });
      
      if (rows.length < 2) {
        toast.error("الملف فارغ أو لا يحتوي على بيانات");
        setUploading(false);
        return;
      }

      // Detect header row - find columns
      const headerRow = rows[0] as string[];
      const colMap = {
        governorate: headerRow.findIndex(h => h && (String(h).includes("المحافظ") || String(h).includes("Governorate"))),
        neighborhood: headerRow.findIndex(h => h && (String(h).includes("الحى") || String(h).includes("الحي"))),
        region: headerRow.findIndex(h => h && (String(h).includes("المنطق") || String(h).includes("Area"))),
        branch: headerRow.findIndex(h => h && (String(h).includes("الفرع") || String(h).includes("Store"))),
      };

      // Find delivery time columns
      const timeColStart = headerRow.findIndex(h => h && String(h).includes("ميعاد التوصيل"));
      const timeCols: number[] = [];
      if (timeColStart >= 0) {
        for (let i = timeColStart; i < headerRow.length; i++) {
          if (headerRow[i] && String(headerRow[i]).includes("ميعاد")) timeCols.push(i);
        }
      }

      if (colMap.neighborhood < 0 || colMap.branch < 0) {
        toast.error("لم يتم العثور على أعمدة الحي والفرع في الملف");
        setUploading(false);
        return;
      }

      // Parse data rows
      const records: { governorate: string; neighborhood: string; region: string; branch: string; delivery_times: string[]; source: string }[] = [];
      
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        
        const neighborhood = String(row[colMap.neighborhood] ?? "").trim();
        const branch = String(row[colMap.branch >= 0 ? colMap.branch : 0] ?? "").trim();
        
        if (!neighborhood && !branch) continue;
        if (!neighborhood || !branch) continue;

        const governorate = colMap.governorate >= 0 ? String(row[colMap.governorate] ?? "").trim() : "";
        const region = colMap.region >= 0 ? String(row[colMap.region] ?? "").trim() : "";
        
        const times: string[] = [];
        for (const col of timeCols) {
          const val = row[col];
          if (val != null && String(val).trim()) {
            times.push(String(val).trim());
          }
        }

        records.push({
          governorate,
          neighborhood,
          region,
          branch,
          delivery_times: times,
          source: "branches",
        });
      }

      if (records.length === 0) {
        toast.error("لم يتم العثور على بيانات صالحة في الملف");
        setUploading(false);
        return;
      }

      // Insert in batches of 100
      let inserted = 0;
      const batchSize = 100;
      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);
        const { error } = await supabase.from("branch_regions").insert(batch);
        if (error) {
          console.error("Insert error at batch", i, error);
          toast.error(`خطأ في الإدخال عند السجل ${i + 1}`);
          break;
        }
        inserted += batch.length;
      }

      toast.success(`تم رفع ${inserted} سجل بنجاح من ${records.length}`);
      fetchData();
    } catch (e) {
      console.error("Upload error:", e);
      toast.error("حدث خطأ أثناء قراءة الملف");
    }
    setUploading(false);
  };

  return (
    <AdminLayout userName={user?.name} onRefresh={fetchData}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h1 className="text-2xl font-bold text-foreground">إدارة شيت الزون</h1>
          <div className="flex items-center gap-2">
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              id="zone-upload"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) handleUploadExcel(file);
                e.target.value = "";
              }}
            />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="gap-2" disabled={clearing || data.length === 0}>
                  {clearing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  مسح كل الزون
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent dir="rtl">
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-destructive" />
                    تأكيد مسح كل البيانات
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    هذا الإجراء سيحذف جميع سجلات شيت الزون ({data.length} سجل). لا يمكن التراجع عن هذا الإجراء.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>إلغاء</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearAll} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    نعم، امسح الكل
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button variant="outline" onClick={() => document.getElementById("zone-upload")?.click()} disabled={uploading} className="gap-2">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              رفع شيت جديد
            </Button>
            <Button variant="outline" onClick={() => {
              const maxTimes = Math.max(...filtered.map(d => d.delivery_times.length), 0);
              const headers = ["المحافظة", "الحي", "المنطقة", "الفرع", ...Array.from({ length: maxTimes }, (_, i) => `ميعاد التوصيل ${i + 1}`)];
              const rows = filtered.map(d => [
                d.governorate, d.neighborhood, d.region, d.branch,
                ...Array.from({ length: maxTimes }, (_, i) => d.delivery_times[i] || "")
              ]);
              exportToExcel([headers, ...rows], "Zone Sheet", `Zone_Sheet_${new Date().toISOString().slice(0, 10)}.xlsx`);
            }} className="gap-2">
              <Download className="h-4 w-4" />
              تحميل إكسيل
            </Button>
            <Button onClick={openAdd} className="gap-2">
              <Plus className="h-4 w-4" />
              إضافة منطقة
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="بحث بالمحافظة أو الحي أو المنطقة أو الفرع..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pr-10"
              dir="rtl"
            />
          </div>
          <Select value={branchFilter} onValueChange={setBranchFilter}>
            <SelectTrigger className="w-[200px]">
              <Filter className="h-4 w-4 ml-2" />
              <SelectValue placeholder="كل الفروع" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفروع</SelectItem>
              {branches.map(b => (
                <SelectItem key={b} value={b}>{b}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">
            {filtered.length} / {data.length} سجل
          </span>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <div className="max-h-[65vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-right sticky top-0 bg-muted/90 z-10">المحافظة</TableHead>
                    <TableHead className="text-right sticky top-0 bg-muted/90 z-10">الحي</TableHead>
                    <TableHead className="text-right sticky top-0 bg-muted/90 z-10">المنطقة</TableHead>
                    <TableHead className="text-right sticky top-0 bg-muted/90 z-10">الفرع</TableHead>
                    <TableHead className="text-right sticky top-0 bg-muted/90 z-10">مواعيد التوصيل</TableHead>
                    <TableHead className="text-center sticky top-0 bg-muted/90 z-10 w-[100px]">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(item => (
                    <TableRow key={item.id}>
                      <TableCell className="text-right text-sm">{item.governorate}</TableCell>
                      <TableCell className="text-right text-sm max-w-[200px] truncate" title={item.neighborhood}>
                        {item.neighborhood}
                      </TableCell>
                      <TableCell className="text-right text-sm">{item.region}</TableCell>
                      <TableCell className="text-right text-sm">{item.branch}</TableCell>
                      <TableCell className="text-right text-xs">
                        {item.delivery_times.length > 0
                          ? item.delivery_times.map((t, i) => (
                              <span key={i} className="inline-block bg-primary/10 text-primary rounded px-1.5 py-0.5 m-0.5">
                                {t}
                              </span>
                            ))
                          : <span className="text-muted-foreground">—</span>
                        }
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(item)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent dir="rtl">
                              <AlertDialogHeader>
                                <AlertDialogTitle>تأكيد الحذف</AlertDialogTitle>
                                <AlertDialogDescription>
                                  هل أنت متأكد من حذف "{item.neighborhood}" في فرع "{item.branch}"؟
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(item.id)} className="bg-destructive text-destructive-foreground">
                                  حذف
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        لا توجد نتائج
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle>{editingId ? "تعديل منطقة" : "إضافة منطقة جديدة"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">المحافظة</label>
              <Input value={form.governorate} onChange={e => setForm({ ...form, governorate: e.target.value })} dir="rtl" />
            </div>
            <div>
              <label className="text-sm font-medium">الحي *</label>
              <Input value={form.neighborhood} onChange={e => setForm({ ...form, neighborhood: e.target.value })} dir="rtl" />
            </div>
            <div>
              <label className="text-sm font-medium">المنطقة</label>
              <Input value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} dir="rtl" />
            </div>
            <div>
              <label className="text-sm font-medium">الفرع *</label>
              <Input value={form.branch} onChange={e => setForm({ ...form, branch: e.target.value })} dir="rtl" />
            </div>
            <div>
              <label className="text-sm font-medium">مواعيد التوصيل (كل ميعاد في سطر)</label>
              <textarea
                className="w-full min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={timesInput}
                onChange={e => setTimesInput(e.target.value)}
                dir="rtl"
                placeholder={"من 8 ص الي 10 ص\nمن 11 ص الي 1 م\nمن 2 م الي 4 م"}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={saving} className="gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingId ? "حفظ التعديلات" : "إضافة"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
