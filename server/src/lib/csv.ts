/**
 * Minimal RFC 4180 CSV writer. Values are quoted only when they contain a
 * delimiter, quote, or newline so plain data stays readable.
 */
export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(','));
  return `${lines.join('\r\n')}\r\n`;
}
