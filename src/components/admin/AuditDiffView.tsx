import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock3,
  Edit3,
  Fish,
  MapPin,
  Minus,
  Plus,
  StickyNote,
  Truck,
} from "lucide-react";

type RawValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | RawValue[]
  | { [key: string]: RawValue };

interface RawBranch {
  name?: RawValue;
  available?: boolean;
  products?: RawValue[];
  notes?: RawValue;
}

interface RawTopic {
  topicName?: RawValue;
  branches?: RawBranch[];
}

interface RawSupplyItem {
  label?: RawValue;
  items?: RawValue[];
}

interface ParsedContent {
  title?: string;
  topics?: RawTopic[];
  supply?: RawSupplyItem[];
  generalNotes?: RawValue[];
}

interface NormalizedBranch {
  name: string;
  topicName: string;
  available: boolean | null;
  products: string[];
  notes: string[];
}

interface NormalizedSupplyItem {
  label: string;
  items: string[];
}

interface NormalizedContent {
  title: string;
  topics: Array<{
    topicName: string;
    branches: NormalizedBranch[];
  }>;
  supply: NormalizedSupplyItem[];
  generalNotes: string[];
}

interface DiffGroup {
  type: "added" | "removed" | "modified";
  title: string;
  subtitle?: string;
  summary: string;
  details: string[];
  beforeBranch?: NormalizedBranch;
  afterBranch?: NormalizedBranch;
  beforeList?: string[];
  afterList?: string[];
  beforeText?: string;
  afterText?: string;
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function normalizeText(value: RawValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    const text = String(value).replace(/\s+/g, " ").trim();

    if (text.startsWith("{") && text.endsWith("}")) {
      try {
        return normalizeText(JSON.parse(text) as RawValue);
      } catch {
        return text;
      }
    }

    return text;
  }

  if (Array.isArray(value)) {
    return unique(value.map(normalizeText)).join("، ");
  }

  // Handle product objects like {"productName":"بلطي","details":"600/900"}
  if (typeof value === "object" && !Array.isArray(value)) {
    const productName = normalizeText(value.productName || value.name || value.label || value.text || value.title);
    const details = normalizeText(value.details || value.description || value.value);
    if (productName && details) return `${productName} ${details}`;
    if (productName) return productName;
    if (details) return details;
  }

  const preferredKeys = ["productName", "name", "details", "label", "value", "text", "title", "description"] as const;
  const pieces = preferredKeys
    .map((key) => normalizeText(value[key]))
    .filter(Boolean);

  if (pieces.length > 0) {
    return unique(pieces).join(" ");
  }

  if (Array.isArray(value.items)) {
    return normalizeText(value.items);
  }

  const fallback = Object.entries(value)
    .filter(([key]) => !["available", "branches", "products", "notes", "topicName"].includes(key))
    .map(([, entryValue]) => normalizeText(entryValue))
    .filter(Boolean);

  return unique(fallback).join(" — ");
}

function normalizeList(values: RawValue[] | undefined): string[] {
  if (!Array.isArray(values)) return [];

  const normalized = values.flatMap((value) => {
    if (Array.isArray(value)) return normalizeList(value);
    const text = normalizeText(value);
    return text ? [text] : [];
  });

  return unique(normalized);
}

function parseContent(raw: string | null): ParsedContent | null {
  if (!raw?.trim()) return null;

  try {
    let payload = raw.trim();
    let title = "";
    const separatorIndex = raw.indexOf("\n===\n");

    if (separatorIndex !== -1) {
      title = raw.slice(0, separatorIndex).trim();
      payload = raw.slice(separatorIndex + 5).trim();
    }

    if (!payload) {
      return {
        title,
        topics: [],
        supply: [],
        generalNotes: [],
      };
    }

    try {
      const parsed = JSON.parse(payload) as ParsedContent;
      return {
        title,
        topics: parsed.topics ?? [],
        supply: parsed.supply ?? [],
        generalNotes: parsed.generalNotes ?? [],
      };
    } catch {
      return {
        title,
        topics: [],
        supply: [],
        generalNotes: [payload],
      };
    }
  } catch {
    return null;
  }
}

export function normalizeContent(content: string | ParsedContent | null): NormalizedContent | null {
  let parsed: ParsedContent | null;

  if (content === null) {
    parsed = null;
  } else if (typeof content === "string") {
    parsed = parseContent(content);
  } else {
    parsed = content;
  }

  if (!parsed) return null;

  const topics = (parsed.topics ?? [])
    .map((topic) => {
      const topicName = normalizeText(topic.topicName) || "بدون تصنيف";
      const branches = uniqueBranches(
        (topic.branches ?? []).map((branch) => ({
          name: normalizeText(branch.name) || "فرع بدون اسم",
          topicName,
          available: typeof branch.available === "boolean" ? branch.available : null,
          products: normalizeList(branch.products),
          notes: normalizeText(branch.notes) ? [normalizeText(branch.notes)] : [],
        }))
      );

      return { topicName, branches };
    })
    .filter((topic) => topic.branches.length > 0);

  const supply = (parsed.supply ?? [])
    .map((item) => ({
      label: normalizeText(item.label) || "توريد",
      items: normalizeList(item.items),
    }))
    .filter((item) => item.items.length > 0 || item.label);

  const generalNotes = unique(
    (parsed.generalNotes ?? []).flatMap((note) => {
      if (Array.isArray(note)) return normalizeList(note);
      const text = normalizeText(note);
      return text ? [text] : [];
    })
  );

  return {
    title: parsed.title?.trim() || "",
    topics,
    supply,
    generalNotes,
  };
}

function uniqueBranches(branches: NormalizedBranch[]): NormalizedBranch[] {
  const seen = new Set<string>();
  return branches.filter((branch) => {
    const key = `${branch.topicName}::${branch.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function availabilityLabel(value: boolean | null): string {
  if (value === null) return "غير محدد";
  return value ? "متاح" : "غير متاح";
}

function countLabel(count: number): string {
  if (count === 0) return "بدون أصناف";
  if (count === 1) return "صنف واحد";
  if (count === 2) return "صنفين";
  return `${count} أصناف`;
}

function branchCard(branch: NormalizedBranch) {
  return (
    <div className="rounded-lg border border-border/50 bg-background p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-sm font-bold text-foreground">{branch.name}</span>
        <Badge variant="outline" className="text-[10px]">
          {branch.topicName}
        </Badge>
        <Badge variant="outline" className="text-[10px]">
          {countLabel(branch.products.length)}
        </Badge>
        {branch.available !== null && (
          <Badge
            variant="outline"
            className={`text-[10px] ${branch.available ? "text-emerald-700 border-emerald-200 bg-emerald-50" : "text-destructive border-destructive/20 bg-destructive/10"}`}
          >
            {availabilityLabel(branch.available)}
          </Badge>
        )}
      </div>

      {branch.products.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {branch.products.map((product, index) => (
            <Badge key={`${product}-${index}`} variant="outline" className="text-[10px] font-normal">
              {product}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">لا توجد أصناف مسجلة</p>
      )}

      {branch.notes.length > 0 && (
        <div className="rounded-md bg-muted/40 p-2 text-xs text-foreground">
          <div className="mb-1 flex items-center gap-1 text-muted-foreground">
            <StickyNote className="h-3 w-3" />
            <span>ملاحظات</span>
          </div>
          <ul className="space-y-1 list-disc list-inside">
            {branch.notes.map((note, index) => (
              <li key={`${note}-${index}`}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function listCard(title: string, items: string[], icon: "notes" | "supply") {
  const Icon = icon === "notes" ? StickyNote : Truck;

  return (
    <div className="rounded-lg border border-border/50 bg-background p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-sm font-bold text-foreground">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        <span>{title}</span>
      </div>
      {items.length > 0 ? (
        <ul className="space-y-1 text-xs text-foreground list-disc list-inside">
          {items.map((item, index) => (
            <li key={`${item}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">لا يوجد</p>
      )}
    </div>
  );
}

export function ReadableContent({ content }: { content: string | null }) {
  const normalized = normalizeContent(content);

  if (!normalized) {
    return null;
  }

  const hasVisibleContent =
    Boolean(normalized.title) ||
    normalized.topics.length > 0 ||
    normalized.supply.length > 0 ||
    normalized.generalNotes.length > 0;

  if (!hasVisibleContent) {
    return <p className="text-xs text-muted-foreground">لا يوجد محتوى لعرضه</p>;
  }

  return (
    <div className="space-y-3" dir="rtl">
      {normalized.title && <h3 className="text-lg font-bold text-foreground">{normalized.title}</h3>}

      {normalized.topics.map((topic) => (
        <div key={topic.topicName} className="rounded-xl border border-border/50 bg-muted/20 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Fish className="h-4 w-4 text-muted-foreground" />
            <span>{topic.topicName}</span>
          </div>

          <div className="space-y-2">
            {topic.branches.map((branch) => (
              <div key={`${branch.topicName}-${branch.name}`}>{branchCard(branch)}</div>
            ))}
          </div>
        </div>
      ))}

      {normalized.supply.length > 0 && (
        <div className="space-y-2">
          {normalized.supply.map((item) => (
            <div key={item.label}>{listCard(item.label, item.items, "supply")}</div>
          ))}
        </div>
      )}

      {normalized.generalNotes.length > 0 && listCard("ملاحظات عامة", normalized.generalNotes, "notes")}
    </div>
  );
}

function buildBranchSummary(
  beforeBranch: NormalizedBranch,
  afterBranch: NormalizedBranch,
  addedProducts: string[],
  removedProducts: string[]
): string {
  if (addedProducts.length > 0 || removedProducts.length > 0) {
    return `عدد الأصناف كان ${beforeBranch.products.length} وبقى ${afterBranch.products.length}`;
  }

  if (beforeBranch.available !== afterBranch.available) {
    return `حالة الفرع اتغيرت من ${availabilityLabel(beforeBranch.available)} إلى ${availabilityLabel(afterBranch.available)}`;
  }

  if (beforeBranch.notes.join("، ") !== afterBranch.notes.join("، ")) {
    return "تم تعديل الملاحظات الخاصة بالفرع";
  }

  if (beforeBranch.topicName !== afterBranch.topicName) {
    return `الفرع انتقل من ${beforeBranch.topicName} إلى ${afterBranch.topicName}`;
  }

  return "تم تعديل بيانات الفرع";
}

export function computeDiff(oldContent: string | null, newContent: string | null): DiffGroup[] {
  const before = normalizeContent(oldContent);
  const after = normalizeContent(newContent);

  if (!before || !after) return [];

  const groups: DiffGroup[] = [];

  // --- Title change ---
  if (before.title !== after.title) {
    groups.push({
      type: "modified",
      title: "العنوان",
      summary: "تم تغيير عنوان التحديث",
      details: [`قبل: ${before.title || "بدون عنوان"}`, `بعد: ${after.title || "بدون عنوان"}`],
      beforeText: before.title || "بدون عنوان",
      afterText: after.title || "بدون عنوان",
    });
  }

  // --- Detect topic renames ---
  // A topic rename = same set of branch names, different topicName
  const beforeTopicMap = new Map(before.topics.map((t) => [t.topicName, t]));
  const afterTopicMap = new Map(after.topics.map((t) => [t.topicName, t]));
  const topicRenameMap = new Map<string, string>(); // oldTopicName → newTopicName

  const unmatchedBeforeTopics = [...before.topics].filter((t) => !afterTopicMap.has(t.topicName));
  const unmatchedAfterTopics = [...after.topics].filter((t) => !beforeTopicMap.has(t.topicName));

  for (const bTopic of unmatchedBeforeTopics) {
    const bBranchNames = new Set(bTopic.branches.map((b) => b.name));
    const match = unmatchedAfterTopics.find((aTopic) => {
      const aBranchNames = new Set(aTopic.branches.map((b) => b.name));
      if (bBranchNames.size !== aBranchNames.size) return false;
      for (const name of bBranchNames) {
        if (!aBranchNames.has(name)) return false;
      }
      return true;
    });

    if (match) {
      topicRenameMap.set(bTopic.topicName, match.topicName);
      // Remove from unmatched lists
      const idx = unmatchedAfterTopics.indexOf(match);
      if (idx >= 0) unmatchedAfterTopics.splice(idx, 1);
    }
  }

  // Show topic renames as single diff entries
  for (const [oldName, newName] of topicRenameMap) {
    groups.push({
      type: "modified",
      title: "تغيير اسم التصنيف",
      summary: `التصنيف اتغير من "${oldName}" إلى "${newName}"`,
      details: [`قبل: ${oldName}`, `بعد: ${newName}`],
      beforeText: oldName,
      afterText: newName,
    });
  }

  // --- Build branch maps, accounting for topic renames ---
  const beforeBranches = before.topics.flatMap((topic) =>
    topic.branches.map((b) => ({ ...b, topicName: topicRenameMap.get(b.topicName) || b.topicName }))
  );
  const afterBranches = after.topics.flatMap((topic) => topic.branches);

  const beforeBranchMap = new Map(beforeBranches.map((b) => [b.name, b]));
  const afterBranchMap = new Map(afterBranches.map((b) => [b.name, b]));

  // --- Detect branch renames ---
  // A branch rename = old branch gone + new branch appeared with very similar products
  const missingBranches = beforeBranches.filter((b) => !afterBranchMap.has(b.name));
  const newBranches = afterBranches.filter((b) => !beforeBranchMap.has(b.name));
  const branchRenameMap = new Map<string, string>(); // oldName → newName

  for (const oldBranch of [...missingBranches]) {
    if (oldBranch.products.length === 0) continue;
    const oldSet = new Set(oldBranch.products.map((p) => p.replace(/\s+/g, " ").trim()));

    let bestMatch: NormalizedBranch | null = null;
    let bestOverlap = 0;

    for (const newBranch of newBranches) {
      if (branchRenameMap.has(newBranch.name)) continue;
      const newSet = new Set(newBranch.products.map((p) => p.replace(/\s+/g, " ").trim()));
      let overlap = 0;
      for (const p of oldSet) {
        if (newSet.has(p)) overlap++;
      }
      const similarity = overlap / Math.max(oldSet.size, newSet.size);
      if (similarity >= 0.7 && overlap > bestOverlap) {
        bestOverlap = overlap;
        bestMatch = newBranch;
      }
    }

    if (bestMatch) {
      branchRenameMap.set(oldBranch.name, bestMatch.name);
      groups.push({
        type: "modified",
        title: `تغيير اسم فرع`,
        subtitle: oldBranch.topicName,
        summary: `تم تغيير اسم الفرع من "${oldBranch.name}" إلى "${bestMatch.name}"`,
        details: [`قبل: ${oldBranch.name}`, `بعد: ${bestMatch.name}`],
        beforeText: oldBranch.name,
        afterText: bestMatch.name,
      });
    }
  }

  const renamedOldNames = new Set(branchRenameMap.keys());
  const renamedNewNames = new Set(branchRenameMap.values());

  // --- Compare matched branches (skip topic-rename-only diffs) ---
  for (const [branchName, afterBranch] of afterBranchMap) {
    if (renamedNewNames.has(branchName)) continue; // handled as rename
    const beforeBranch = beforeBranchMap.get(branchName);

    if (!beforeBranch) {
      groups.push({
        type: "added",
        title: `اتضاف فرع ${afterBranch.name}`,
        subtitle: afterBranch.topicName,
        summary: `اتضاف ${countLabel(afterBranch.products.length)} في الفرع الجديد`,
        details:
          afterBranch.products.length > 0
            ? [`الأصناف الجديدة: ${afterBranch.products.join("، ")}`]
            : ["تمت إضافة الفرع بدون أصناف"],
        afterBranch,
      });
      continue;
    }

    // Skip if the only difference is the topicName (already covered by topic rename)
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    const beforeSet = new Set(beforeBranch.products.map(norm));
    const afterSet = new Set(afterBranch.products.map(norm));
    const addedProducts = afterBranch.products.filter((p) => !beforeSet.has(norm(p)));
    const removedProducts = beforeBranch.products.filter((p) => !afterSet.has(norm(p)));
    const beforeNotes = beforeBranch.notes.join("، ");
    const afterNotes = afterBranch.notes.join("، ");

    const details: string[] = [];

    // Only show topic change if it's NOT covered by a topic rename
    if (beforeBranch.topicName !== afterBranch.topicName && !topicRenameMap.has(beforeBranch.topicName)) {
      details.push(`التصنيف اتغير من ${beforeBranch.topicName} إلى ${afterBranch.topicName}`);
    }

    if (addedProducts.length > 0 || removedProducts.length > 0) {
      details.push(`عدد الأصناف: ${beforeBranch.products.length} → ${afterBranch.products.length}`);
    }
    if (addedProducts.length > 0) {
      details.push(`اتضاف: ${addedProducts.join("، ")}`);
    }
    if (removedProducts.length > 0) {
      details.push(`اتحذف: ${removedProducts.join("، ")}`);
    }
    if (beforeBranch.available !== afterBranch.available) {
      details.push(`الحالة: ${availabilityLabel(beforeBranch.available)} → ${availabilityLabel(afterBranch.available)}`);
    }
    if (beforeNotes !== afterNotes) {
      details.push(`الملاحظات: ${beforeNotes || "—"} → ${afterNotes || "—"}`);
    }

    if (details.length > 0) {
      groups.push({
        type: "modified",
        title: `فرع ${afterBranch.name}`,
        subtitle: afterBranch.topicName,
        summary: buildBranchSummary(beforeBranch, afterBranch, addedProducts, removedProducts),
        details,
        beforeBranch,
        afterBranch,
      });
    }
  }

  // --- Removed branches (not renamed) ---
  for (const [branchName, beforeBranch] of beforeBranchMap) {
    if (afterBranchMap.has(branchName) || renamedOldNames.has(branchName)) continue;

    groups.push({
      type: "removed",
      title: `اتحذف فرع ${beforeBranch.name}`,
      subtitle: beforeBranch.topicName,
      summary: `تم حذف الفرع بالكامل وكان فيه ${countLabel(beforeBranch.products.length)}`,
      details:
        beforeBranch.products.length > 0
          ? [`الأصناف التي تم حذفها: ${beforeBranch.products.join("، ")}`]
          : ["تم حذف الفرع بالكامل"],
      beforeBranch,
    });
  }

  // --- Supply ---
  const beforeSupply = unique(before.supply.flatMap((item) => item.items.map((entry) => `${item.label}: ${entry}`)));
  const afterSupply = unique(after.supply.flatMap((item) => item.items.map((entry) => `${item.label}: ${entry}`)));

  if (beforeSupply.join("||") !== afterSupply.join("||")) {
    groups.push({
      type: "modified",
      title: "التوريد",
      summary: "في عناصر توريد اتغيرت",
      details: [
        `قبل: ${beforeSupply.length > 0 ? beforeSupply.join("، ") : "لا يوجد"}`,
        `بعد: ${afterSupply.length > 0 ? afterSupply.join("، ") : "لا يوجد"}`,
      ],
      beforeList: beforeSupply,
      afterList: afterSupply,
    });
  }

  // --- General notes ---
  if (before.generalNotes.join("||") !== after.generalNotes.join("||")) {
    groups.push({
      type: "modified",
      title: "الملاحظات العامة",
      summary: "الملاحظات العامة اتغيرت",
      details: [
        `قبل: ${before.generalNotes.length > 0 ? before.generalNotes.join("، ") : "لا يوجد"}`,
        `بعد: ${after.generalNotes.length > 0 ? after.generalNotes.join("، ") : "لا يوجد"}`,
      ],
      beforeList: before.generalNotes,
      afterList: after.generalNotes,
    });
  }

  return groups;
}

const typeStyles = {
  added: {
    badge: "bg-emerald-100 text-emerald-700 border-emerald-200",
    card: "bg-emerald-50/60 border-emerald-200/60",
    dot: "bg-emerald-500",
    label: "إضافة",
    icon: Plus,
  },
  removed: {
    badge: "bg-destructive/10 text-destructive border-destructive/20",
    card: "bg-destructive/5 border-destructive/15",
    dot: "bg-destructive",
    label: "حذف",
    icon: Minus,
  },
  modified: {
    badge: "bg-primary/10 text-primary border-primary/20",
    card: "bg-primary/5 border-primary/15",
    dot: "bg-primary",
    label: "تعديل",
    icon: Edit3,
  },
} as const;

function SnapshotColumn({
  title,
  branch,
  list,
  text,
  emptyLabel,
}: {
  title: string;
  branch?: NormalizedBranch;
  list?: string[];
  text?: string;
  emptyLabel: string;
}) {
  return (
    <div className="rounded-xl border border-border/50 bg-background/90 p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
        <Clock3 className="h-3 w-3" />
        <span>{title}</span>
      </div>

      {branch ? (
        branchCard(branch)
      ) : list && list.length > 0 ? (
        <ul className="space-y-1 text-xs text-foreground list-disc list-inside">
          {list.map((item, index) => (
            <li key={`${item}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : text ? (
        <p className="text-sm text-foreground whitespace-pre-wrap">{text}</p>
      ) : (
        <p className="text-xs text-muted-foreground">{emptyLabel}</p>
      )}
    </div>
  );
}

interface AuditDiffViewProps {
  oldContent: string | null;
  newContent: string | null;
  action: string;
  performedBy?: string;
  performedAt?: string;
}

export function AuditDiffView({ oldContent, newContent, action, performedBy, performedAt }: AuditDiffViewProps) {
  const [expanded, setExpanded] = useState(false);

  if (action !== "updated") {
    const deletedAction = ["hidden", "auto_hidden", "bulk_deleted"].includes(action);
    const label = deletedAction ? "النسخة قبل الحذف" : "النسخة التي تمت إضافتها";
    const content = deletedAction ? oldContent : newContent;

    return (
      <div className="space-y-2 mt-1" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="outline" className="text-[10px]">
            {deletedAction ? "تم حذف / إخفاء التحديث" : "تمت إضافة التحديث"}
          </Badge>
          {(performedBy || performedAt) && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              {performedAt && (
                <span className="flex items-center gap-1">
                  <Clock3 className="h-3 w-3" />
                  {new Date(performedAt).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })}
                </span>
              )}
              {performedBy && <span>• {performedBy}</span>}
            </div>
          )}
        </div>
        <div className="rounded-xl border border-border/50 bg-muted/20 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">{label}</p>
          <ReadableContent content={content} />
        </div>
      </div>
    );
  }

  const groups = computeDiff(oldContent, newContent);

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-border/50 bg-muted/30 p-3 text-xs text-muted-foreground" dir="rtl">
        مفيش تعديل واضح في المحتوى نفسه — غالبًا التغيير كان في التنسيق أو الترتيب فقط.
      </div>
    );
  }

  const visibleGroups = expanded ? groups : groups.slice(0, 3);
  const hasMore = groups.length > 3;

  return (
    <div className="space-y-2 mt-1" dir="rtl">
      <Badge variant="outline" className="text-[10px]">
        {groups.length} تغييرات واضحة
      </Badge>

      {visibleGroups.map((group, index) => {
        const style = typeStyles[group.type];
        const Icon = style.icon;

        return (
          <div key={`${group.title}-${index}`} className={`rounded-xl border p-3 space-y-3 ${style.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={`border ${style.badge} text-[10px]`}>{style.label}</Badge>
                <div className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{group.title}</span>
                </div>
                {group.subtitle && (
                  <Badge variant="outline" className="text-[10px] font-medium">
                    {group.subtitle}
                  </Badge>
                )}
              </div>
              {(performedBy || performedAt) && (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  {performedAt && (
                    <span className="flex items-center gap-1">
                      <Clock3 className="h-3 w-3" />
                      {new Date(performedAt).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })}
                    </span>
                  )}
                  {performedBy && <span>• {performedBy}</span>}
                </div>
              )}
            </div>

            <p className="text-sm font-medium text-foreground">{group.summary}</p>

            <ul className="space-y-1 text-xs text-foreground list-disc list-inside pr-1">
              {group.details.map((detail, detailIndex) => (
                <li key={`${detail}-${detailIndex}`}>{detail}</li>
              ))}
            </ul>

            {(group.beforeBranch || group.afterBranch || group.beforeList || group.afterList || group.beforeText || group.afterText) && (
              <div className="grid gap-2 lg:grid-cols-2">
                <SnapshotColumn
                  title="قبل التعديل"
                  branch={group.beforeBranch}
                  list={group.beforeList}
                  text={group.beforeText}
                  emptyLabel={group.type === "added" ? "الفرع ماكانش موجود" : "لا يوجد"}
                />
                <SnapshotColumn
                  title="بعد التعديل"
                  branch={group.afterBranch}
                  list={group.afterList}
                  text={group.afterText}
                  emptyLabel={group.type === "removed" ? "الفرع اتحذف بالكامل" : "لا يوجد"}
                />
              </div>
            )}
          </div>
        );
      })}

      {hasMore && (
        <button
          onClick={() => setExpanded((value) => !value)}
          className="flex items-center gap-1 text-xs text-primary hover:opacity-80 transition-opacity"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3 w-3" />
              عرض أقل
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              عرض باقي التغييرات ({groups.length - 3})
            </>
          )}
        </button>
      )}
    </div>
  );
}
