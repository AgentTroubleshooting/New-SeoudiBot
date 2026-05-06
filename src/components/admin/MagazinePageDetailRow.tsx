import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TableCell, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronLeft, Loader2, Ban, RotateCcw, Trash2, PlayCircle } from "lucide-react";
import type { MagazinePageRow } from "@/lib/magazineExtraction";

interface Product {
  id: string;
  product_name: string;
  price_before_discount: string | null;
  price_after_discount: string | null;
  category: string | null;
}

interface Props {
  row: MagazinePageRow;
  magazineId: string;
  deletingPages: boolean;
  onDeletePage: (pageNumber: number) => void;
  onToggleSkip: (pageNumber: number, currentlySkipped: boolean) => void;
  onExtractPage?: (pageNumber: number) => void;
}

export function MagazinePageDetailRow({ row, magazineId, deletingPages, onDeletePage, onToggleSkip, onExtractPage }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const toggleExpand = async () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (!loaded) {
      setLoading(true);
      const { data } = await supabase
        .from("magazine_products")
        .select("id, product_name, price_before_discount, price_after_discount, category")
        .eq("magazine_id", magazineId)
        .eq("page_number", row.pageNumber)
        .order("product_name");
      setProducts((data as Product[]) || []);
      setLoaded(true);
      setLoading(false);
    }
  };

  return (
    <>
      <TableRow className={row.skipped ? "opacity-50 bg-muted/30" : "cursor-pointer hover:bg-muted/40"} onClick={!row.skipped ? toggleExpand : undefined}>
        <TableCell className="font-medium w-[15%]">
          <div className="flex items-center gap-1.5">
            {!row.skipped && row.extracted && (
              expanded ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronLeft className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            ص{row.pageNumber}
          </div>
        </TableCell>
        <TableCell className="text-center w-[20%]">
          <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-bold ${
            row.skipped
              ? "bg-gray-200 text-gray-500"
              : row.extracted
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700"
          }`}>
            {row.skipped ? "متخطاة (غلاف/إعلان)" : row.extracted ? "مستخرجة" : "ناقصة"}
          </span>
        </TableCell>
        <TableCell className="text-center w-[20%]">{row.skipped ? "—" : row.productsCount || "—"}</TableCell>
        <TableCell className="text-center w-[45%]" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-1">
            {row.skipped ? (
              <Button variant="ghost" size="sm" onClick={() => onToggleSkip(row.pageNumber, true)} disabled={deletingPages} className="gap-1 text-xs">
                <RotateCcw className="h-3.5 w-3.5" /> إعادة تفعيل
              </Button>
            ) : (
              <>
                {row.extracted ? (
                  <Button variant="ghost" size="sm" onClick={() => onDeletePage(row.pageNumber)} className="text-destructive hover:text-destructive text-xs">
                    <Trash2 className="h-3 w-3 ml-1" /> حذف
                  </Button>
                ) : onExtractPage ? (
                  <Button variant="ghost" size="sm" onClick={() => onExtractPage(row.pageNumber)} className="gap-1 text-xs text-emerald-600 hover:text-emerald-700">
                    <PlayCircle className="h-3.5 w-3.5" /> استخراج
                  </Button>
                ) : null}
                <Button variant="ghost" size="sm" onClick={() => onToggleSkip(row.pageNumber, false)} disabled={deletingPages} className="gap-1 text-xs text-muted-foreground" title="تخطي هذه الصفحة (غلاف أو إعلان)">
                  <Ban className="h-3.5 w-3.5" /> تخطي
                </Button>
              </>
            )}
          </div>
        </TableCell>
      </TableRow>

      {expanded && !row.skipped && (
        <TableRow>
          <TableCell colSpan={4} className="p-0">
            <div className="bg-muted/20 border-t border-b px-6 py-3">
              {loading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : products.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">لا توجد منتجات في هذه الصفحة</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-muted-foreground border-b">
                      <th className="py-1.5 text-right font-medium">#</th>
                      <th className="py-1.5 text-right font-medium">اسم المنتج</th>
                      <th className="py-1.5 text-right font-medium">السعر قبل الخصم</th>
                      <th className="py-1.5 text-right font-medium">السعر بعد الخصم</th>
                      <th className="py-1.5 text-right font-medium">التصنيف</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p, i) => (
                      <tr key={p.id} className="border-b last:border-0">
                        <td className="py-1.5 text-muted-foreground">{i + 1}</td>
                        <td className="py-1.5 font-medium">{p.product_name}</td>
                        <td className="py-1.5">{p.price_before_discount || "—"}</td>
                        <td className="py-1.5">{p.price_after_discount || "—"}</td>
                        <td className="py-1.5 text-muted-foreground">{p.category || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
