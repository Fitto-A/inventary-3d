// Convierte un libro leído con ExcelJS a matrices de valores simples. Se tipa en forma
// estructural para que core no dependa de ExcelJS (lo cargan el panel y los tests).

export type Cell = string | number | boolean | Date | null;
export type SheetMatrix = Cell[][];
export type WorkbookData = Record<string, SheetMatrix>;

interface ExcelCellLike {
  value: unknown;
}
interface ExcelRowLike {
  eachCell(opts: { includeEmpty: boolean }, cb: (cell: ExcelCellLike, col: number) => void): void;
}
interface ExcelSheetLike {
  name: string;
  eachRow(opts: { includeEmpty: boolean }, cb: (row: ExcelRowLike, rowNumber: number) => void): void;
}
export interface ExcelWorkbookLike {
  worksheets: ExcelSheetLike[];
}

export function cellValue(value: unknown): Cell {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    // Fórmula: usamos el último resultado calculado.
    if ('formula' in v || 'sharedFormula' in v) return cellValue(v.result);
    if (Array.isArray(v.richText)) return (v.richText as { text: string }[]).map((t) => t.text).join('');
    if (typeof v.text === 'string') return v.text;
    if ('error' in v) return null;
  }
  return null;
}

export function workbookToData(wb: ExcelWorkbookLike): WorkbookData {
  const data: WorkbookData = {};
  for (const ws of wb.worksheets) {
    const rows: SheetMatrix = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells: Cell[] = [];
      row.eachCell({ includeEmpty: false }, (cell, col) => {
        cells[col - 1] = cellValue(cell.value);
      });
      rows[rowNumber - 1] = Array.from(cells, (c) => c ?? null);
    });
    data[ws.name] = Array.from(rows, (r) => r ?? []);
  }
  return data;
}
