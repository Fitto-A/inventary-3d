// Exportación a CSV pensada para abrir en Excel o Google Sheets en español:
// separador ";" y coma decimal cuando el formato regional la usa.

export type CsvValue = string | number | null | undefined;

export function downloadCsv(filename: string, headers: string[], rows: CsvValue[][], locale = 'es-AR') {
  const decimalComma = (1.5).toLocaleString(locale).includes(',');
  const cell = (v: CsvValue) => {
    if (v == null) return '';
    if (typeof v === 'number') {
      const s = String(Math.round(v * 100) / 100);
      return decimalComma ? s.replace('.', ',') : s;
    }
    return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const csv = [headers, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  // BOM para que Excel reconozca UTF-8 (acentos).
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
