// Minimal, dependency-free CSV parser. Handles the common Google Sheets /
// Excel export shape: comma-delimited, optional double-quoted fields, escaped
// quotes ("") inside quoted fields, and embedded commas / newlines. Line
// endings may be LF or CRLF.

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

// Tokenize into a matrix of raw cell strings.
function toMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  // Strip a UTF-8 BOM if present.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  while (i < text.length) {
    const c = text[i];

    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }

    if (c === '"') {
      inQuotes = true;
      i += 1;
    } else if (c === ",") {
      row.push(field);
      field = "";
      i += 1;
    } else if (c === "\n" || c === "\r") {
      // End the row; swallow a following \n after \r.
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
      if (c === "\r" && text[i + 1] === "\n") i += 2;
      else i += 1;
    } else {
      field += c;
      i += 1;
    }
  }
  // Flush trailing field/row (files without a final newline).
  row.push(field);
  rows.push(row);

  // Drop fully empty trailing rows.
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

export function parseCsv(text: string): ParsedCsv {
  const matrix = toMatrix(text);
  if (matrix.length === 0) return { headers: [], rows: [] };

  const headers = matrix[0].map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (cells[c] ?? "").trim();
    }
    rows.push(obj);
  }
  return { headers, rows };
}
