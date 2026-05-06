import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { MagazineControlPanel } from "@/components/admin/MagazineControlPanel";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { secureInvoke } from "@/lib/secureInvoke";
import {
  buildMagazinePageRows,
  formatPageRanges,
  getCoverageText,
  type MagazineExtractionOverview,
  detectSuspiciousPages,
  type SuspiciousPage,
} from "@/lib/magazineExtraction";
import { toast } from "sonner";
import {
  Upload,
  Trash2,
  Loader2,
  BookOpen,
  Eye,
  Image as ImageIcon,
  Sparkles,
  CheckCircle,
  AlertCircle,
  ListChecks,
  RefreshCw,
  Zap,
  AlertTriangle,
  EyeOff,
  EyeIcon,
  Ban,
  RotateCcw,
  PlayCircle,
} from "lucide-react";
import { MagazinePageDetailRow } from "@/components/admin/MagazinePageDetailRow";
import { Switch } from "@/components/ui/switch";

interface Magazine {
  id: string;
  title: string;
  description: string | null;
  file_url: string;
  cover_url: string | null;
  is_active: boolean;
  created_at: string;
  extraction_status?: string;
}

interface ExtractionStats {
  products_count: number;
  pages_extracted: number[];
  min_page: number | null;
  max_page: number | null;
}

export default function MagazineManagement() {
  const navigate = useNavigate();
  const [magazines, setMagazines] = useState<Magazine[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState("Magazine");
  const [description, setDescription] = useState("");
  const pdfRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [pageFrom, setPageFrom] = useState<string>("");
  const [pageTo, setPageTo] = useState<string>("");
  const [extractTimer, setExtractTimer] = useState(0);
  const [extractionStats, setExtractionStats] = useState<Record<string, ExtractionStats>>({});
  const [overviewByMagazine, setOverviewByMagazine] = useState<Record<string, MagazineExtractionOverview>>({});
  const [managingMagazine, setManagingMagazine] = useState<Magazine | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [deletingPages, setDeletingPages] = useState(false);
  const [deleteFromPage, setDeleteFromPage] = useState("");
  const [deleteToPage, setDeleteToPage] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dialogExtractSingle, setDialogExtractSingle] = useState("");
  const [dialogExtractFrom, setDialogExtractFrom] = useState("");
  const [dialogExtractTo, setDialogExtractTo] = useState("");

  const currentOverview = managingMagazine ? overviewByMagazine[managingMagazine.id] : null;
  const suspiciousPages = currentOverview ? detectSuspiciousPages(currentOverview) : [];

  // Magazine topic visibility (separate from enabled/disabled)
  const [magazineVisible, setMagazineVisible] = useState(true);
  const [visibilityLoading, setVisibilityLoading] = useState(true);
  const [visibilitySaving, setVisibilitySaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await secureInvoke("admin-stats", {
          body: { action: "getSettings", key: "magazine_topic_visible" },
        });
        const val = data?.value;
        if (val === true || val === false) {
          setMagazineVisible(val);
        } else {
          setMagazineVisible(true); // default if never set
        }
      } catch {
        // default visible
      } finally {
        setVisibilityLoading(false);
      }
    })();
  }, []);

  const toggleMagazineVisibility = async (visible: boolean) => {
    setVisibilitySaving(true);
    try {
      const { error } = await secureInvoke("admin-stats", {
        body: { action: "saveSettings", key: "magazine_topic_visible", value: visible },
      });
      if (error) throw error;
      setMagazineVisible(visible);
      toast.success(visible ? "تم إظهار توبيك المجلة للمستخدمين" : "تم إخفاء توبيك المجلة من واجهة المستخدمين");
    } catch {
      toast.error("تعذر حفظ الإعداد");
    } finally {
      setVisibilitySaving(false);
    }
  };

  const handleExtractMissing = async () => {
    if (!managingMagazine || !currentOverview || currentOverview.missing_ranges.length === 0) return;

    // Extract in batches by missing ranges
    const ranges = currentOverview.missing_ranges;
    toast.info(`جاري استخراج ${currentOverview.missing_pages.length} صفحة ناقصة (${ranges.length} دفعة)...`);
    setManagingMagazine(null); // Close dialog

    for (const range of ranges) {
      setPageFrom(String(range.from));
      setPageTo(String(range.to));
      await handleExtract(managingMagazine);
    }

    setPageFrom("");
    setPageTo("");
    toast.success("اكتملت عملية استخراج الصفحات الناقصة!");
  };

  const handleExtractSuspicious = async () => {
    if (!managingMagazine || suspiciousPages.length === 0) return;

    const pages = suspiciousPages.map((p) => p.page_number);
    const min = Math.min(...pages);
    const max = Math.max(...pages);

    if (!confirm(`سيتم حذف وإعادة استخراج الصفحات المشتبه فيها (${pages.join("، ")}).\nهل أنت متأكد؟`)) return;

    // Delete suspicious pages first
    for (const page of pages) {
      await secureInvoke("magazine-extraction-admin", {
        body: {
          action: "deletePages",
          magazineId: managingMagazine.id,
          fileUrl: managingMagazine.file_url,
          fromPage: page,
          toPage: page,
        },
      });
    }

    setManagingMagazine(null);
    setPageFrom(String(min));
    setPageTo(String(max));
    await handleExtract(managingMagazine);
    setPageFrom("");
    setPageTo("");
  };

  const loadMagazineOverview = async (mag: Magazine, force = false) => {
    if (!force && overviewByMagazine[mag.id]) return overviewByMagazine[mag.id];

    setOverviewLoading(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: {
          action: "getOverview",
          magazineId: mag.id,
          fileUrl: mag.file_url,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const overview = data?.overview as MagazineExtractionOverview | undefined;
      if (!overview) throw new Error("تعذر تحميل تفاصيل الصفحات");

      setOverviewByMagazine((prev) => ({ ...prev, [mag.id]: overview }));
      return overview;
    } catch (err: any) {
      toast.error(err.message || "تعذر تحميل إدارة الصفحات");
      return null;
    } finally {
      setOverviewLoading(false);
    }
  };

  const openManagementDialog = (mag: Magazine) => {
    navigate(`/magazine-pages?id=${mag.id}`);
  };

  const deletePageRange = async (fromPage: number, toPage: number) => {
    if (!managingMagazine) return;
    setDeletingPages(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: {
          action: "deletePages",
          magazineId: managingMagazine.id,
          fileUrl: managingMagazine.file_url,
          fromPage,
          toPage,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const overview = data?.overview as MagazineExtractionOverview | undefined;
      if (overview) {
        setOverviewByMagazine((prev) => ({ ...prev, [managingMagazine.id]: overview }));
      }

      toast.success(
        fromPage === toPage
          ? `تم حذف بيانات الصفحة ${fromPage}`
          : `تم حذف بيانات الصفحات من ${fromPage} إلى ${toPage}`,
      );

      setDeleteFromPage("");
      setDeleteToPage("");
      await fetchMagazines();
      await fetchExtractionStats([managingMagazine.id]);
    } catch (err: any) {
      toast.error(err.message || "تعذر حذف الصفحات");
    } finally {
      setDeletingPages(false);
    }
  };

  const handleDeletePageRange = async () => {
    const from = Number(deleteFromPage);
    const to = Number(deleteToPage || deleteFromPage);

    if (!Number.isInteger(from) || from < 1 || !Number.isInteger(to) || to < 1) {
      toast.error("اكتب رقم صفحة صحيح");
      return;
    }

    const fromPage = Math.min(from, to);
    const toPage = Math.max(from, to);

    if (!confirm(`سيتم حذف بيانات الصفحات من ${fromPage} إلى ${toPage}. هل أنت متأكد؟`)) return;

    await deletePageRange(fromPage, toPage);
  };

  const handleDeleteSinglePage = async (pageNumber: number) => {
    if (!confirm(`سيتم حذف بيانات الصفحة ${pageNumber}. هل أنت متأكد؟`)) return;
    await deletePageRange(pageNumber, pageNumber);
  };

  const handleToggleSkipPage = async (pageNumber: number, currentlySkipped: boolean) => {
    if (!managingMagazine) return;
    const action = currentlySkipped ? "unskipPage" : "skipPage";
    const msg = currentlySkipped
      ? `سيتم إعادة تفعيل الصفحة ${pageNumber}. هل أنت متأكد؟`
      : `سيتم تخطي الصفحة ${pageNumber} (غلاف/إعلان). هل أنت متأكد؟`;
    if (!confirm(msg)) return;

    setDeletingPages(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: {
          action,
          magazineId: managingMagazine.id,
          fileUrl: managingMagazine.file_url,
          pageNumber,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const overview = data?.overview as MagazineExtractionOverview | undefined;
      if (overview) {
        setOverviewByMagazine((prev) => ({ ...prev, [managingMagazine.id]: overview }));
      }

      toast.success(
        currentlySkipped
          ? `تم إعادة تفعيل الصفحة ${pageNumber}`
          : `تم تخطي الصفحة ${pageNumber} (غلاف/إعلان)`,
      );
      await fetchMagazines();
      await fetchExtractionStats([managingMagazine.id]);
    } catch (err: any) {
      toast.error(err.message || "تعذر تحديث حالة الصفحة");
    } finally {
      setDeletingPages(false);
    }
  };

  const handleStopExtract = () => {
    abortRef.current?.abort();
    if (timerRef.current) clearInterval(timerRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setExtractingId(null);
    setExtractTimer(0);
    toast.info("تم إيقاف الاستخراج");
  };

  const handleExtract = async (mag: Magazine) => {
    setExtractingId(mag.id);
    setExtractTimer(0);
    abortRef.current = new AbortController();
    timerRef.current = setInterval(() => setExtractTimer((t) => t + 1), 1000);

    // Timeout safety: if 5 min pass, auto-check status
    timeoutRef.current = setTimeout(async () => {
      toast.warning("الاستخراج أخذ أكثر من 10 دقائق... جاري فحص الحالة");
      const { data: magData } = await supabase
        .from("magazines")
        .select("extraction_status")
        .eq("id", mag.id)
        .single();
      if (magData?.extraction_status === "done") {
        toast.success("الاستخراج اكتمل بالفعل!");
        fetchMagazines();
      } else if (magData?.extraction_status === "error") {
        toast.error("حصل خطأ أثناء الاستخراج. جرب تاني.");
      } else {
        toast.info("العملية لسه شغالة... استنى شوية كمان أو جرب تاني لاحقاً");
      }
      if (timerRef.current) clearInterval(timerRef.current);
      setExtractingId(null);
      setExtractTimer(0);
    }, 10 * 60 * 1000);

    try {
      const startTime = Date.now();
      const { data, error } = await supabase.functions.invoke("extract-magazine", {
        body: {
          magazine_id: mag.id,
          file_url: mag.file_url,
          page_from: pageFrom ? parseInt(pageFrom) : undefined,
          page_to: pageTo ? parseInt(pageTo) : undefined,
        },
      });
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`تم استخراج ${data?.products_count || 0} منتج في ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}!`);
      fetchMagazines();
    } catch (err: any) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      // Auto-diagnose the error
      const msg = err.message || "Unknown";
      if (msg.includes("WORKER_LIMIT") || msg.includes("compute resources")) {
        toast.error("المجلة كبيرة جداً على الذاكرة. جرب مجلة أصغر أو تواصل مع الدعم.");
      } else if (msg.includes("429") || msg.includes("Rate limit")) {
        toast.error("تم تجاوز الحد المسموح. استنى دقيقة وجرب تاني.");
      } else if (msg.includes("402") || msg.includes("Credits")) {
        toast.error("الرصيد خلص. شحن الحساب وجرب تاني.");
      } else if (msg.includes("400")) {
        toast.error("مشكلة في صيغة الملف. تأكد إن الملف PDF صحيح.");
      } else {
        toast.error("خطأ في الاستخراج: " + msg);
      }
    }
    if (timerRef.current) clearInterval(timerRef.current);
    setExtractingId(null);
    setExtractTimer(0);
    fetchExtractionStats(magazines.map(m => m.id));
  };

  const fetchMagazines = async () => {
    setLoading(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: { action: "listMagazines" },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const allMagazines = ((data?.magazines as Magazine[] | undefined) || []);
      setMagazines(allMagazines);

      if (allMagazines.length > 0) {
        fetchExtractionStats(allMagazines.map((mag) => mag.id));
      } else {
        setExtractionStats({});
      }
    } catch (err: any) {
      setMagazines([]);
      setExtractionStats({});
      toast.error(err.message || "تعذر تحميل المجلات");
    } finally {
      setLoading(false);
    }
  };

  const fetchExtractionStats = async (magIds: string[]) => {
    if (magIds.length === 0) {
      setExtractionStats({});
      return;
    }

    const { data } = await supabase
      .from("magazine_products")
      .select("magazine_id, page_number")
      .in("magazine_id", magIds);
    
    if (!data) return;
    const stats: Record<string, ExtractionStats> = {};
    for (const id of magIds) {
      const products = data.filter((p: any) => p.magazine_id === id);
      const pages = [...new Set(products.map((p: any) => p.page_number).filter(Boolean))] as number[];
      pages.sort((a, b) => a - b);
      stats[id] = {
        products_count: products.length,
        pages_extracted: pages,
        min_page: pages.length > 0 ? pages[0] : null,
        max_page: pages.length > 0 ? pages[pages.length - 1] : null,
      };
    }
    setExtractionStats(stats);
  };

  useEffect(() => { fetchMagazines(); }, []);

  const handleUpload = async () => {
    if (!pdfFile) {
      toast.error("اختر ملف PDF أولاً");
      return;
    }

    setUploading(true);
    try {
      const ts = Date.now();

      const pdfPath = `editions/${ts}.pdf`;
      const { error: pdfErr } = await supabase.storage
        .from("magazines")
        .upload(pdfPath, pdfFile, { upsert: true });
      if (pdfErr) throw pdfErr;
      const { data: pdfUrl } = supabase.storage.from("magazines").getPublicUrl(pdfPath);

      let coverUrl: string | null = null;
      if (coverFile) {
        const coverPath = `editions/${ts}_cover.jpg`;
        const { error: coverErr } = await supabase.storage
          .from("magazines")
          .upload(coverPath, coverFile, { upsert: true });
        if (coverErr) throw coverErr;
        const { data: cUrl } = supabase.storage.from("magazines").getPublicUrl(coverPath);
        coverUrl = cUrl.publicUrl;
      }

      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: {
          action: "createMagazine",
          title: title.trim() || "Magazine",
          description: description.trim() || null,
          fileUrl: pdfUrl.publicUrl,
          coverUrl,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const newMag = data?.magazine as Magazine | undefined;
      if (!newMag?.id) throw new Error("تعذر إنشاء سجل المجلة");

      toast.success("تم رفع المجلة بنجاح! جاري استخراج البيانات تلقائياً...");
      setTitle("Magazine");
      setDescription("");
      setPdfFile(null);
      setCoverFile(null);
      if (pdfRef.current) pdfRef.current.value = "";
      if (coverRef.current) coverRef.current.value = "";
      await fetchMagazines();

      handleExtract({
        ...newMag,
        extraction_status: newMag.extraction_status || "pending",
      });
    } catch (err: any) {
      toast.error("حصل خطأ: " + (err.message || "Unknown error"));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (mag: Magazine) => {
    if (!confirm(`هل أنت متأكد من حذف "${mag.title}"؟\nسيتم حذف كل المنتجات المستخرجة أيضاً.`)) return;
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: {
          action: "deleteMagazine",
          magazineId: mag.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success("تم حذف المجلة وكل البيانات المستخرجة");
      fetchMagazines();
    } catch (err: any) {
      toast.error(err.message || "تعذر حذف المجلة");
    }
  };

  const handleToggleActive = async (mag: Magazine) => {
    try {
      const nextIsActive = !mag.is_active;
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: {
          action: "toggleActive",
          magazineId: mag.id,
          isActive: nextIsActive,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success(nextIsActive ? "تم تفعيل المجلة" : "تم إلغاء تفعيل المجلة");
      fetchMagazines();
    } catch (err: any) {
      toast.error(err.message || "تعذر تحديث حالة المجلة");
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-rose-500" />
          Magazine Management
        </h1>

        {/* Magazine Access Control */}
        <MagazineControlPanel />

        {/* Magazine Chat & Feedback Link */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-rose-100 rounded-xl">
                <BookOpen className="h-5 w-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">Magazine Chat & Feedback</h3>
                <p className="text-xs text-gray-500">عرض محادثات وملاحظات شات المجلة</p>
              </div>
            </div>
            <Button variant="outline" onClick={() => navigate("/magazine-conversations")} className="gap-2">
              <Eye className="h-4 w-4" /> عرض
            </Button>
          </div>
        </div>

        {/* Magazine Topic Visibility */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-xl">
              {magazineVisible ? <EyeIcon className="h-5 w-5 text-purple-600" /> : <EyeOff className="h-5 w-5 text-purple-500" />}
            </div>
            <h3 className="font-semibold text-gray-800">Magazine Topic Visibility</h3>
          </div>
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
            <div>
              <p className="font-medium text-gray-700">إظهار توبيك المجلة</p>
              <p className="text-xs text-gray-500">
                {magazineVisible
                  ? "التوبيك ظاهر للمستخدمين في الصفحة الرئيسية"
                  : "التوبيك مخفي تماماً من واجهة المستخدمين"}
              </p>
            </div>
            <Switch
              checked={magazineVisible}
              onCheckedChange={toggleMagazineVisibility}
              disabled={visibilitySaving || visibilityLoading}
            />
          </div>
        </div>

        {/* Upload Section */}
        <div className="bg-white rounded-2xl border p-6 space-y-4">
          <h2 className="font-semibold text-lg">رفع مجلة جديدة</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">العنوان</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="عنوان المجلة"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">ملف PDF *</label>
              <Input
                ref={pdfRef}
                type="file"
                accept=".pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">الوصف</label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="وصف المجلة..."
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">صورة الغلاف (اختياري)</label>
              <Input
                ref={coverRef}
                type="file"
                accept="image/*"
                onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
              />
              <p className="text-xs text-gray-400">لو مرفعتش صورة، هتظهر بدون غلاف</p>
            </div>
          </div>

          <Button
            onClick={handleUpload}
            disabled={uploading || !pdfFile}
            className="gap-2 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? "جاري الرفع..." : "رفع المجلة"}
          </Button>
        </div>

        {/* Existing Magazines */}
        <div className="bg-white rounded-2xl border p-6 space-y-4">
          <h2 className="font-semibold text-lg">المجلات الحالية</h2>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : magazines.length === 0 ? (
            <p className="text-gray-400 text-center py-8">لا توجد مجلات</p>
          ) : (
            <div className="space-y-3">
              {magazines.map((mag) => (
                <div key={mag.id} className="flex items-center gap-4 p-4 rounded-xl border hover:bg-gray-50 transition-colors">
                  {/* Cover thumbnail */}
                  <div className="w-16 h-20 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0 flex items-center justify-center">
                    {mag.cover_url ? (
                      <img src={mag.cover_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="h-6 w-6 text-gray-300" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold truncate">{mag.title}</h3>
                      {mag.is_active && (
                        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-bold">Active</span>
                      )}
                    </div>
                    {mag.description && (
                      <p className="text-sm text-gray-500 truncate">{mag.description}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">
                      {new Date(mag.created_at).toLocaleDateString("ar-EG")}
                    </p>
                    {extractionStats[mag.id] && extractionStats[mag.id].products_count > 0 && (
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          📦 {extractionStats[mag.id].products_count} منتج
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold">
                          📄 {extractionStats[mag.id].pages_extracted.length} صفحة موجودة
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold">
                          آخر صفحة موجودة: ص{extractionStats[mag.id].max_page}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col gap-2 flex-shrink-0">
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(mag.file_url, "_blank")}
                        className="gap-1"
                      >
                        <Eye className="h-3.5 w-3.5" /> عرض
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleExtract(mag)}
                        disabled={extractingId === mag.id}
                        className="gap-1"
                      >
                        {extractingId === mag.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : mag.extraction_status === "done" ? (
                          <CheckCircle className="h-3.5 w-3.5 text-green-500" />
                        ) : mag.extraction_status === "error" ? (
                          <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {extractingId === mag.id
                          ? `⏱ ${Math.floor(extractTimer / 60)}:${String(extractTimer % 60).padStart(2, "0")} / ~10:00 متوقع`
                          : mag.extraction_status === "done" ? "إعادة الاستخراج" : "استخراج البيانات"}
                      </Button>
                      {extractingId === mag.id && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={handleStopExtract}
                          className="gap-1"
                        >
                          ⛔ إيقاف
                        </Button>
                      )}
                      <Button
                         variant="outline"
                         size="sm"
                         onClick={() => openManagementDialog(mag)}
                         className="gap-1"
                       >
                         <ListChecks className="h-3.5 w-3.5" /> إدارة الصفحات
                       </Button>
                       <Button
                        variant={mag.is_active ? "secondary" : "default"}
                        size="sm"
                        onClick={() => handleToggleActive(mag)}
                      >
                        {mag.is_active ? "إلغاء التفعيل" : "تفعيل"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(mag)}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {/* Page range */}
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-gray-500">صفحات:</span>
                      <span className="text-gray-400">(فارغ = الكل)</span>
                      <Input
                        type="number"
                        min={1}
                        placeholder="إلى"
                        value={pageTo}
                        onChange={(e) => setPageTo(e.target.value)}
                        className="w-14 h-7 text-xs text-center"
                      />
                      <span className="text-gray-400">←</span>
                      <Input
                        type="number"
                        min={1}
                        placeholder="من"
                        value={pageFrom}
                        onChange={(e) => setPageFrom(e.target.value)}
                        className="w-14 h-7 text-xs text-center"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

    </AdminLayout>
  );
}
