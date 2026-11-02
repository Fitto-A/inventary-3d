import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, FileSpreadsheet, TriangleAlert, Upload } from 'lucide-react';
import {
  importWorkbook,
  parseInventoryWorkbook,
  summarizeImport,
  workbookToData,
  type ParsedWorkbook,
} from '@inv3d/core';
import { Button, Card, ErrorMessage } from '../../components/ui';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

async function readWorkbook(file: File): Promise<ParsedWorkbook> {
  // ExcelJS pesa ~1 MB: se carga sólo cuando hace falta.
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  return parseInventoryWorkbook(workbookToData(wb));
}

const SUMMARY_LABELS: [keyof ReturnType<typeof summarizeImport>, string][] = [
  ['products', 'Productos'],
  ['variants', 'Variantes (SKU)'],
  ['initialStock', 'Unidades de stock inicial'],
  ['recipes', 'Recetas de costo'],
  ['supplies', 'Insumos'],
  ['materialLots', 'Rollos de filamento'],
  ['productionUnits', 'Unidades producidas'],
  ['sales', 'Ventas'],
  ['orders', 'Pedidos'],
];

export function ImportCard() {
  const business = useBusiness();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const parse = useMutation({ mutationFn: readWorkbook });
  const save = useMutation({
    mutationFn: (parsed: ParsedWorkbook) => importWorkbook(supabase, business.id, parsed.payload),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const canImport = business.role === 'owner' || business.role === 'admin';
  const parsed = parse.data;
  const summary = parsed ? summarizeImport(parsed.payload) : null;

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    save.reset();
    parse.mutate(file);
  };

  return (
    <Card>
      <div className="flex items-start gap-4 border-b border-line px-5 py-4">
        <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
          <FileSpreadsheet className="size-5" />
        </div>
        <div>
          <h2 className="font-semibold">Importar desde la planilla</h2>
          <p className="mt-0.5 text-sm text-muted">
            Carga productos, variantes, costos, filamento, producción, ventas y pedidos de la planilla de Google Sheets
            (descargala como .xlsx). Sólo funciona en un negocio sin productos ni ventas.
          </p>
        </div>
      </div>

      <div className="space-y-5 px-5 py-5">
        {!canImport && <p className="text-sm text-muted">Sólo el dueño o un administrador pueden importar.</p>}

        {canImport && !save.isSuccess && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onFile(e.dataTransfer.files[0]);
            }}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line bg-canvas/50 px-6 py-8 text-center"
          >
            <Upload className="size-6 text-muted" />
            <p className="text-sm text-muted">
              {fileName ? <span className="font-medium text-ink">{fileName}</span> : 'Arrastrá el archivo acá o'}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={parse.isPending || save.isPending}>
              {fileName ? 'Elegir otro archivo' : 'Elegir archivo'}
            </Button>
          </div>
        )}

        {parse.isPending && <p className="text-sm text-muted">Leyendo la planilla…</p>}
        <ErrorMessage error={parse.error} />

        {summary && parsed && !save.isSuccess && (
          <>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Se va a importar</h3>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SUMMARY_LABELS.map(([key, label]) => (
                  <div key={key} className="rounded-lg bg-canvas px-3 py-2">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="text-lg font-semibold tabular-nums">{summary[key]}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {parsed.warnings.length > 0 && (
              <div className="rounded-lg bg-amber-50 px-4 py-3">
                <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-800">
                  <TriangleAlert className="size-4" />
                  {parsed.warnings.length === 1 ? '1 aviso' : `${parsed.warnings.length} avisos`}
                </p>
                <ul className="list-disc space-y-0.5 pl-6 text-sm text-amber-800">
                  {parsed.warnings.map((w, i) => (
                    <li key={i}>
                      <span className="font-medium">
                        {w.sheet}
                        {w.row ? ` (fila ${w.row})` : ''}:
                      </span>{' '}
                      {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ErrorMessage error={save.error} />
            <Button onClick={() => save.mutate(parsed)} disabled={save.isPending}>
              {save.isPending ? 'Importando…' : `Importar a ${business.name}`}
            </Button>
          </>
        )}

        {save.isSuccess && (
          <div className="rounded-lg bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
            <p className="flex items-center gap-2 font-semibold">
              <CircleCheck className="size-4" />
              Listo: se importaron {save.data.products} productos, {save.data.variants} variantes, {save.data.sales} ventas y{' '}
              {save.data.orders} pedidos.
            </p>
            <p className="mt-2">
              <Link to="/" className="font-medium underline">
                Ir al inicio
              </Link>{' '}
              ·{' '}
              <Link to="/stock" className="font-medium underline">
                Ver el stock
              </Link>
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
