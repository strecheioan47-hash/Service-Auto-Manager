// Romanian/Italian Excel uses ";" as the list separator, so a comma-separated
// file would open with everything squashed into one column.
const SEP = ';';

function csvEscape(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[";,\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const lines = [headers.map(csvEscape).join(SEP), ...rows.map((row) => row.map(csvEscape).join(SEP))];
  // Leading BOM so Excel opens UTF-8 (diacritics) correctly.
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
