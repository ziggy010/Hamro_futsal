// CSV helpers for admin exports. Values starting with = + - @ are prefixed
// with ' so spreadsheet apps don't run them as formulas.
export function csvCell(value: unknown) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: unknown[][]) {
  // The BOM makes Excel open the file as UTF-8 (names in Nepali etc.).
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
