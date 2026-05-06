/**
 * Parses raw branch/product text into structured data.
 * 
 * Expected input pattern:
 *   Branch Name
 *   **
 *   product 1
 *   product 2
 *   ------ (optional separator)
 *   Next Branch
 *   **
 *   ...
 */

export interface BranchData {
  branch: string;
  products: string[];
}

export function parseBranchUpdates(rawText: string): BranchData[] | null {
  const lines = rawText.split("\n").map(l => l.trim()).filter(Boolean);

  // Pattern 1: Already formatted (📍 branch + • products)
  const hasFormatted = lines.some(l => l.startsWith("📍"));
  if (hasFormatted) {
    const branches: BranchData[] = [];
    let current: BranchData | null = null;
    for (const line of lines) {
      if (line.startsWith("📍")) {
        if (current) branches.push(current);
        current = { branch: line.replace(/^📍\s*/, ""), products: [] };
      } else if (current && line.startsWith("•")) {
        current.products.push(line.replace(/^•\s*/, ""));
      } else if (current) {
        current.products.push(line);
      }
    }
    if (current) branches.push(current);
    return branches.length > 0 ? branches : null;
  }

  // Pattern 2: Raw input (branch name then ** then products)
  const hasPattern = lines.some(l => l === "**");
  if (!hasPattern) return null;

  const branches: BranchData[] = [];
  let currentBranch: string | null = null;
  let currentProducts: string[] = [];
  let expectProducts = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^-{3,}$/.test(line)) continue;
    
    if (line === "**") {
      expectProducts = true;
      continue;
    }

    if (expectProducts) {
      const nextLine = lines[i + 1]?.trim();
      if (nextLine === "**") {
        if (currentBranch) branches.push({ branch: currentBranch, products: currentProducts });
        currentBranch = line;
        currentProducts = [];
        expectProducts = false;
      } else {
        currentProducts.push(line);
      }
    } else {
      if (currentBranch) branches.push({ branch: currentBranch, products: currentProducts });
      currentBranch = line;
      currentProducts = [];
      expectProducts = false;
    }
  }

  if (currentBranch) branches.push({ branch: currentBranch, products: currentProducts });
  return branches.length > 0 ? branches : null;
}

/**
 * Formats raw text into a clean structured format when saving.
 */
export function formatBranchText(rawText: string): string {
  const branches = parseBranchUpdates(rawText);
  if (!branches) return rawText; // Return as-is if no pattern detected

  return branches.map(b => {
    const header = `📍 ${b.branch}`;
    if (b.products.length === 0) return header;
    const items = b.products.map(p => `• ${p.replace(/^[•\-\*]\s*/, "")}`).join("\n");
    return `${header}\n${items}`;
  }).join("\n\n");
}
