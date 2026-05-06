import { useEffect, useState, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { secureInvoke } from "@/lib/secureInvoke";
import {
  buildMagazinePageRows,
  formatPageRanges,
  getCoverageText,
  type MagazineExtractionOverview,
  detectSuspiciousPages,
} from "@/lib/magazineExtraction";
import { toast } from "sonner";
import {
  Loader2,
  RefreshCw,
  Zap,
  AlertTriangle,
  Trash2,
  PlayCircle,
  ArrowRight,
} from "lucide-react";
import { MagazinePageDetailRow } from "@/components/admin/MagazinePageDetailRow";

export default function MagazinePages() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const magazineId = searchParams.get("id") || "";
  const [magazine, setMagazine] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<MagazineExtractionOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [deletingPages, setDeletingPages] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [extractTimer, setExtractTimer] = useState(0);
  const [pageFrom, setPageFrom] = useState("");
  const [pageTo, setPageTo] = useState("");
  const [dialogExtractSingle, setDialogExtractSingle] = useState("");
  const [dialogExtractFrom, setDialogExtractFrom] = useState("");
  const [dialogExtractTo, setDialogExtractTo] = useState("");
  const [deleteFromPage, setDeleteFromPage] = useState("");
  const [deleteToPage, setDeleteToPage] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suspiciousPages = overview ? detectSuspiciousPages(overview) : [];

  useEffect(() => {
    if (!magazineId) { navigate("/magazine-management"); return; }
    (async () => {
      try {
        const { data, error } = await secureInvoke("magazine-extraction-admin", {
          body: { action: "getMagazine", magazineId },
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        const currentMagazine = data?.magazine;
        if (!currentMagazine) {
          navigate("/magazine-management");
          return;
        }

        setMagazine(currentMagazine);
        loadOverview(currentMagazine);
      } catch (err: any) {
        toast.error(err.message || "تعذر تحميل المجلة");
        navigate("/magazine-management");
      } finally {
        setLoading(false);
      }
    })();
  }, [magazineId]);

  const loadOverview = async (mag: any, force = true) => {
    setOverviewLoading(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: { action: "getOverview", magazineId: mag.id, fileUrl: mag.file_url },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setOverview(data?.overview as MagazineExtractionOverview);
    } catch (err: any) {
      toast.error(err.message || "تعذر تحميل البيانات");
    } finally {
      setOverviewLoading(false);
    }
  };

  const handleExtract = async (fromPage?: number, toPage?: number) => {
    if (!magazine) return;
    setExtractingId(magazine.id);
    setExtractTimer(0);
    abortRef.current = new AbortController();
    timerRef.current = setInterval(() => setExtractTimer((t) => t + 1), 1000);
    timeoutRef.current = setTimeout(() => {
      toast.warning("الاستخراج أخذ أكثر من 10 دقائق...");
      if (timerRef.current) clearInterval(timerRef.current);
      setExtractingId(null);
      setExtractTimer(0);
    }, 10 * 60 * 1000);

    try {
      const { data, error } = await supabase.functions.invoke("extract-magazine", {
        body: {
          magazine_id: magazine.id,
          file_url: magazine.file_url,
          page_from: fromPage,
          page_to: toPage,
        },
      });
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`تم استخراج ${data?.products_count || 0} منتج!`);
      loadOverview(magazine);
    } catch (err: any) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      toast.error("خطأ في الاستخراج: " + (err.message || "Unknown"));
    }
    if (timerRef.current) clearInterval(timerRef.current);
    setExtractingId(null);
    setExtractTimer(0);
  };

  const deletePageRange = async (fromPage: number, toPage: number) => {
    if (!magazine) return;
    setDeletingPages(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: { action: "deletePages", magazineId: magazine.id, fileUrl: magazine.file_url, fromPage, toPage },
      });
      if (error) throw error;
      if (data?.overview) setOverview(data.overview as MagazineExtractionOverview);
      toast.success(fromPage === toPage ? `تم حذف بيانات الصفحة ${fromPage}` : `تم حذف الصفحات من ${fromPage} إلى ${toPage}`);
    } catch (err: any) {
      toast.error(err.message || "تعذر حذف الصفحات");
    } finally {
      setDeletingPages(false);
    }
  };

  const handleDeleteSinglePage = async (pageNumber: number) => {
    if (!confirm(`سيتم حذف بيانات الصفحة ${pageNumber}. هل أنت متأكد؟`)) return;
    await deletePageRange(pageNumber, pageNumber);
  };

  const handleToggleSkipPage = async (pageNumber: number, currentlySkipped: boolean) => {
    if (!magazine) return;
    const action = currentlySkipped ? "unskipPage" : "skipPage";
    if (!confirm(currentlySkipped ? `إعادة تفعيل الصفحة ${pageNumber}؟` : `تخطي الصفحة ${pageNumber} (غلاف/إعلان)؟`)) return;
    setDeletingPages(true);
    try {
      const { data, error } = await secureInvoke("magazine-extraction-admin", {
        body: { action, magazineId: magazine.id, fileUrl: magazine.file_url, pageNumber },
      });
      if (error) throw error;
      if (data?.overview) setOverview(data.overview as MagazineExtractionOverview);
      toast.success(currentlySkipped ? `تم إعادة تفعيل الصفحة ${pageNumber}` : `تم تخطي الصفحة ${pageNumber}`);
    } catch (err: any) {
      toast.error(err.message || "تعذر تحديث الحالة");
    } finally {
      setDeletingPages(false);
    }
  };

  const handleExtractMissing = async () => {
    if (!overview || overview.missing_ranges.length === 0) return;
    toast.info(`جاري استخراج ${overview.missing_pages.length} صفحة ناقصة...`);
    for (const range of overview.missing_ranges) {
      await handleExtract(range.from, range.to);
    }
    toast.success("اكتملت عملية استخراج الصفحات الناقصة!");
  };

  const handleExtractSuspicious = async () => {
    if (suspiciousPages.length === 0) return;
    const pages = suspiciousPages.map((p) => p.page_number);
    if (!confirm(`سيتم حذف وإعادة استخراج الصفحات (${pages.join("، ")}).\nهل أنت متأكد؟`)) return;
    for (const page of pages) {
      await deletePageRange(page, page);
    }
    for (const page of pages) {
      await handleExtract(page, page);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-3 h-full">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/magazine-management")} className="gap-1">
              <ArrowRight className="h-4 w-4" /> رجوع
            </Button>
            <h1 className="text-lg font-bold">{magazine?.title || "إدارة الصفحات"}</h1>
          </div>
          <Button variant="outline" size="sm" onClick={() => magazine && loadOverview(magazine)} className="gap-1">
            <RefreshCw className="h-3.5 w-3.5" /> تحديث
          </Button>
        </div>

        {overviewLoading && !overview ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : overview ? (
          <>
            {/* Compact Stats Row */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border px-3 py-1 font-medium">إجمالي: <strong>{overview.total_pages}</strong></span>
              <span className="rounded-full bg-emerald-100 text-emerald-700 px-3 py-1 font-medium">مستخرجة: <strong>{overview.extracted_pages.length}</strong></span>
              <span className="rounded-full bg-amber-100 text-amber-700 px-3 py-1 font-medium">ناقصة: <strong>{overview.missing_pages.length}</strong></span>
              <span className="rounded-full bg-muted px-3 py-1 font-medium">متخطاة: <strong>{(overview.skipped_pages || []).length}</strong></span>
              <span className="rounded-full border px-3 py-1 text-muted-foreground">{getCoverageText(overview)}</span>

              {overview.missing_pages.length > 0 && (
                <Button size="sm" onClick={handleExtractMissing} disabled={!!extractingId} className="gap-1 h-7 text-xs bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white">
                  <Zap className="h-3 w-3" /> استخراج الناقص
                </Button>
              )}

              <Button variant="destructive" size="sm" onClick={async () => {
                if (!confirm(`سيتم حذف كل المنتجات (${overview.products_count} منتج). هل أنت متأكد؟`)) return;
                await deletePageRange(1, overview.total_pages);
              }} disabled={deletingPages || !overview.products_count} className="gap-1 h-7 text-xs">
                <Trash2 className="h-3 w-3" /> حذف الكل
              </Button>
            </div>

            {/* Quick Extraction Controls - Compact */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">استخراج:</span>
              <Input type="number" min={1} value={dialogExtractSingle} onChange={(e) => setDialogExtractSingle(e.target.value)} placeholder="صفحة" className="w-20 h-7 text-xs" />
              <Button size="sm" disabled={!dialogExtractSingle || !!extractingId} onClick={() => {
                const p = Number(dialogExtractSingle);
                setDialogExtractSingle("");
                handleExtract(p, p);
              }} className="gap-1 h-7 text-xs">
                <PlayCircle className="h-3 w-3" /> استخراج
              </Button>

              <span className="text-muted-foreground mr-2">|</span>
              <span className="text-muted-foreground">نطاق:</span>
              <Input type="number" min={1} value={dialogExtractFrom} onChange={(e) => setDialogExtractFrom(e.target.value)} placeholder="من" className="w-16 h-7 text-xs" />
              <span className="text-muted-foreground">→</span>
              <Input type="number" min={1} value={dialogExtractTo} onChange={(e) => setDialogExtractTo(e.target.value)} placeholder="إلى" className="w-16 h-7 text-xs" />
              <Button size="sm" disabled={!dialogExtractFrom || !dialogExtractTo || !!extractingId} onClick={() => {
                const f = Number(dialogExtractFrom), t = Number(dialogExtractTo);
                setDialogExtractFrom(""); setDialogExtractTo("");
                handleExtract(f, t);
              }} className="gap-1 h-7 text-xs">
                <PlayCircle className="h-3 w-3" /> استخراج
              </Button>

              {extractingId && (
                <span className="text-xs text-muted-foreground">
                  ⏱ {Math.floor(extractTimer / 60)}:{String(extractTimer % 60).padStart(2, "0")}
                </span>
              )}
            </div>

            {/* Suspicious Pages - Compact */}
            {suspiciousPages.length > 0 && (
              <div className="flex items-center gap-2 text-xs rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 flex-shrink-0" />
                <span className="text-amber-800 font-medium">مشتبه فيها ({suspiciousPages.length}): </span>
                <span className="text-amber-600">{suspiciousPages.map(s => `ص${s.page_number}`).join("، ")}</span>
                <Button size="sm" variant="outline" onClick={handleExtractSuspicious} disabled={!!extractingId} className="gap-1 h-6 text-[11px] border-amber-300 text-amber-700 hover:bg-amber-100 mr-auto">
                  <RefreshCw className="h-3 w-3" /> إعادة استخراج
                </Button>
              </div>
            )}

            {/* Main Table - Takes remaining space */}
            <div className="rounded-xl border bg-card flex-1 overflow-hidden">
              <div className="overflow-auto" style={{ maxHeight: "calc(100vh - 260px)" }}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right w-[15%]">الصفحة</TableHead>
                      <TableHead className="text-center w-[20%]">الحالة</TableHead>
                      <TableHead className="text-center w-[20%]">عدد المنتجات</TableHead>
                      <TableHead className="text-center w-[45%]">إجراء</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {buildMagazinePageRows(overview).map((row) => (
                      <MagazinePageDetailRow
                        key={row.pageNumber}
                        row={row}
                        magazineId={magazine.id}
                        deletingPages={deletingPages}
                        onDeletePage={handleDeleteSinglePage}
                        onToggleSkip={handleToggleSkipPage}
                        onExtractPage={(pageNum) => handleExtract(pageNum, pageNum)}
                      />
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
            لا توجد بيانات متاحة حالياً لهذه المجلة.
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
