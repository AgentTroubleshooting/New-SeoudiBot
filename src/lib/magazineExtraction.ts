export interface PageRange {
  from: number;
  to: number;
}

export interface PerPageCount {
  page_number: number;
  products_count: number;
}

export interface MagazineExtractionOverview {
  total_pages: number;
  products_count: number;
  extracted_pages: number[];
  missing_pages: number[];
  extracted_ranges: PageRange[];
  missing_ranges: PageRange[];
  fully_extracted_until: number;
  skipped_pages: number[];
  per_page_counts: PerPageCount[];
}

export interface SuspiciousPage {
  page_number: number;
  reason: string;
  products_count: number;
}

export interface MagazinePageRow {
  pageNumber: number;
  extracted: boolean;
  skipped: boolean;
  productsCount: number;
}

export function formatPageRanges(ranges: PageRange[]) {
  if (!ranges.length) return "لا يوجد";
  return ranges
    .map((range) => (range.from === range.to ? `ص${range.from}` : `ص${range.from} → ص${range.to}`))
    .join("، ");
}

export function buildMagazinePageRows(overview: MagazineExtractionOverview): MagazinePageRow[] {
  const countsMap = new Map(overview.per_page_counts.map((item) => [item.page_number, item.products_count]));
  const extractedSet = new Set(overview.extracted_pages);
  const skippedSet = new Set(overview.skipped_pages || []);

  return Array.from({ length: overview.total_pages }, (_, index) => {
    const pageNumber = index + 1;
    return {
      pageNumber,
      extracted: extractedSet.has(pageNumber),
      skipped: skippedSet.has(pageNumber),
      productsCount: countsMap.get(pageNumber) || 0,
    };
  });
}

/**
 * Detect pages that may have been extracted incorrectly:
 * - Pages with 0 or very few products compared to neighbours
 * - Outlier pages far from the main extraction cluster
 */
export function detectSuspiciousPages(overview: MagazineExtractionOverview): SuspiciousPage[] {
  const suspicious: SuspiciousPage[] = [];
  const counts = new Map(overview.per_page_counts.map((p) => [p.page_number, p.products_count]));

  if (overview.extracted_pages.length < 3) return suspicious;

  // Calculate median product count
  const sortedCounts = overview.per_page_counts.map((p) => p.products_count).sort((a, b) => a - b);
  const median = sortedCounts[Math.floor(sortedCounts.length / 2)];
  const threshold = Math.max(2, Math.floor(median * 0.15));

  // Find pages with suspiciously low product count
  for (const { page_number, products_count } of overview.per_page_counts) {
    if (products_count <= threshold && median > 3) {
      suspicious.push({
        page_number,
        reason: `عدد المنتجات قليل جداً (${products_count}) مقارنة بالمتوسط (${median})`,
        products_count,
      });
    }
  }

  // Detect outlier pages (far from main cluster)
  if (overview.extracted_pages.length > 5) {
    const pages = [...overview.extracted_pages];
    // Find main contiguous cluster
    let longestStart = 0, longestLen = 1, curStart = 0, curLen = 1;
    for (let i = 1; i < pages.length; i++) {
      if (pages[i] === pages[i - 1] + 1) {
        curLen++;
      } else {
        if (curLen > longestLen) { longestStart = curStart; longestLen = curLen; }
        curStart = i; curLen = 1;
      }
    }
    if (curLen > longestLen) { longestStart = curStart; longestLen = curLen; }

    const clusterMin = pages[longestStart];
    const clusterMax = pages[longestStart + longestLen - 1];

    for (const p of pages) {
      if (p < clusterMin || p > clusterMax) {
        const gap = p < clusterMin ? clusterMin - p : p - clusterMax;
        if (gap > 5) {
          const already = suspicious.find((s) => s.page_number === p);
          if (!already) {
            suspicious.push({
              page_number: p,
              reason: `صفحة بعيدة عن النطاق الرئيسي (ص${clusterMin}-${clusterMax})`,
              products_count: counts.get(p) || 0,
            });
          }
        }
      }
    }
  }

  return suspicious.sort((a, b) => a.page_number - b.page_number);
}

export function getCoverageText(overview: MagazineExtractionOverview) {
  if (!overview.total_pages) return "لا توجد صفحات";
  if (overview.fully_extracted_until <= 0) return "لم يبدأ الاستخراج بعد";
  if (overview.fully_extracted_until >= overview.total_pages) {
    return `مكتمل بالكامل حتى ص${overview.total_pages}`;
  }

  return `مكتمل بشكل متصل حتى ص${overview.fully_extracted_until}`;
}