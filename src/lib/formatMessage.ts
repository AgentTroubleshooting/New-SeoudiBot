// Shared markdown-to-HTML formatter for chat messages

const isTableSeparator = (line: string): boolean => /^\|[\s\-:|]+\|$/.test(line.trim());

const isTableRow = (line: string): boolean => {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.split('|').length >= 3;
};

const isDeliveryTimesTable = (rows: string[]): boolean => {
  return rows.some(r => r.includes('ميعاد التوصيل'));
};

const convertTableToHtml = (lines: string[]): string => {
  const dataRows = lines.filter(l => !isTableSeparator(l));
  if (dataRows.length === 0) return '';

  const parseRow = (line: string) =>
    line.trim().split('|').slice(1, -1).map(cell => cell.trim());

  const isDeliveryTable = isDeliveryTimesTable(dataRows);

  let html = '<div class="overflow-x-auto my-0"><table class="border-collapse text-xs" dir="rtl">';

  if (isDeliveryTable) {
    // All rows as body, no header
    html += '<tbody>';
    dataRows.forEach((row) => {
      const cells = parseRow(row);
      html += '<tr>';
      cells.forEach(cell => {
        html += `<td class="px-2 py-0.5 border border-gray-300 text-right text-gray-800 whitespace-nowrap">${cell}</td>`;
      });
      html += '</tr>';
    });
    html += '</tbody>';
  } else {
    const headerCells = parseRow(dataRows[0]);
    const bodyRows = dataRows.slice(1);
    html += '<thead><tr>';
    headerCells.forEach(cell => {
      html += `<th class="bg-white font-bold px-2 py-0.5 border border-gray-300 border-t-2 border-t-emerald-500 text-right text-gray-900 whitespace-nowrap">${cell}</th>`;
    });
    html += '</tr></thead><tbody>';
    bodyRows.forEach((row) => {
      const cells = parseRow(row);
      html += '<tr>';
      cells.forEach(cell => {
        html += `<td class="px-2 py-0.5 border border-gray-300 text-right text-gray-800 whitespace-nowrap">${cell}</td>`;
      });
      html += '</tr>';
    });
    html += '</tbody>';
  }

  html += '</table></div>';
  return html;
};

const wrapInfoCards = (html: string): string => {
  const emojiHeaderPattern = /^([\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}✨⭐🔹🔸📍📌🏪💳📋⚡📦🐟✏️📱🏫]+)\s*(.+?):\s*$/mu;
  
  const lines = html.split('\n');
  const result: string[] = [];
  let cardBuffer: string[] = [];
  let cardEmoji = '';
  let cardTitle = '';

  const flushCard = () => {
    if (cardBuffer.length > 0) {
      const content = cardBuffer.join('\n');
      result.push(
        `<div class="my-2 p-3 rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 shadow-sm">` +
        `<div class="flex items-center gap-2 mb-2 font-bold text-emerald-800 text-sm border-b border-emerald-200 pb-2">` +
        `<span class="text-lg">${cardEmoji}</span><span>${cardTitle}</span></div>` +
        `<div class="text-sm text-gray-700 leading-relaxed">${content}</div></div>`
      );
      cardBuffer = [];
      cardEmoji = '';
      cardTitle = '';
    }
  };

  for (const line of lines) {
    const match = line.match(emojiHeaderPattern);
    if (match) {
      flushCard();
      cardEmoji = match[1];
      cardTitle = match[2];
    } else if (cardEmoji && line.trim()) {
      cardBuffer.push(line);
    } else {
      flushCard();
      result.push(line);
    }
  }
  flushCard();

  return result.join('\n');
};

const formatBulletPoints = (html: string): string => {
  return html.replace(
    /^[-•]\s+(.+)$/gm,
    '<div class="flex items-start gap-2 my-1"><span class="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0"></span><span>$1</span></div>'
  );
};

export const formatMessage = (text: string): string => {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const lines = escaped.split('\n');
  const result: string[] = [];
  let tableBuffer: string[] = [];

  const flushTable = () => {
    if (tableBuffer.length >= 2) {
      result.push(convertTableToHtml(tableBuffer));
    } else {
      tableBuffer.forEach(l => result.push(l));
    }
    tableBuffer = [];
  };

  for (const line of lines) {
    if (isTableRow(line) || isTableSeparator(line)) {
      tableBuffer.push(line);
    } else {
      if (tableBuffer.length > 0) flushTable();
      result.push(line);
    }
  }
  if (tableBuffer.length > 0) flushTable();

  // Remove empty lines around hr separators to prevent whitespace
  let formatted = result.join('\n')
    .replace(/^---+$/gm, '<hr class="my-0 border-t border-gray-300" />')
    .replace(/\n+(<hr[^>]*\/>)\n+/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-bold text-gray-900">$1</strong>')
    .replace(/\*([^*]+)\*/g, '$1');

  formatted = formatBulletPoints(formatted);
  formatted = wrapInfoCards(formatted);

  return formatted;
};
