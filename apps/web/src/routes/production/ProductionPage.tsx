import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { listProductionRuns, registerProduction, type VariantStockRow } from '@inv3d/core';
import { Field, NumberInput, Notice, Select, TableShell, Td, Textarea, Th } from '../../components/forms';
import { Options, VariantPicker } from '../../components/pickers';
import { Button, Card, EmptyState, ErrorMessage, Input, PageHeader, StockBadge } from '../../components/ui';
import { today, useSaveMutation, useTable, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';

interface Line {
  variant: VariantStockRow;
  quantity: number;
  failed: number;
}

/** Cuánto conviene imprimir: lo que falta para pedidos o para superar el aviso. */
function suggestedQuantity(v: VariantStockRow): number {
  const forOrders = v.to_print;
  const forAlert = v.low_stock_threshold > 0 ? v.low_stock_threshold + 1 - Math.max(v.on_hand, 0) : 0;
  return Math.max(forOrders, forAlert, 0);
}

export function ProductionPage() {
  const business = useBusiness();
  const printers = useTable('printers');
  const locations = useTable('locations');
  const stock = useVariantStock();
  const runs = useQuery({ queryKey: ['production_runs', business.id], queryFn: () => listProductionRuns(supabase, business.id) });

  const [lines, setLines] = useState<Line[]>([]);
  const [producedOn, setProducedOn] = useState(today());
  const [printerId, setPrinterId] = useState<string | null>(null);
  const [locationId, setLocationId] = useState('');
  const [notes, setNotes] = useState('');
  const [saved, setSaved] = useState(false);

  const defaultPrinter = printers.data?.find((p) => p.is_default && p.active)?.id ?? '';
  const effectivePrinter = printerId ?? defaultPrinter;

  const suggestions = useMemo(
    () =>
      (stock.data ?? [])
        .filter((v) => v.active && suggestedQuantity(v) > 0)
        .sort((a, b) => b.to_print - a.to_print || a.on_hand - b.on_hand),
    [stock.data],
  );

  const add = (variant: VariantStockRow, quantity = 1) => {
    setSaved(false);
    setLines((prev) =>
      prev.some((l) => l.variant.variant_id === variant.variant_id)
        ? prev.map((l) => (l.variant.variant_id === variant.variant_id ? { ...l, quantity: l.quantity + quantity } : l))
        : [...prev, { variant, quantity, failed: 0 }],
    );
  };

  const save = useSaveMutation(
    () =>
      registerProduction(supabase, business.id, {
        produced_on: producedOn,
        printer_id: effectivePrinter || undefined,
        location_id: locationId || undefined,
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({ variant_id: l.variant.variant_id, quantity: l.quantity, failed_quantity: l.failed })),
      }),
    () => {
      setLines([]);
      setNotes('');
      setSaved(true);
    },
  );

  const units = lines.reduce((s, l) => s + l.quantity, 0);

  return (
    <>
      <PageHeader title="Producción" description="Registrá lo que imprimiste. Las unidades buenas se suman al stock." />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Fecha">
              <Input type="date" value={producedOn} onChange={(e) => setProducedOn(e.target.value)} />
            </Field>
            <Field label="Impresora">
              <Select value={effectivePrinter} onChange={(e) => setPrinterId(e.target.value)}>
                <Options items={printers.data} empty="—" />
              </Select>
            </Field>
            <Field label="Guardar en">
              <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                <Options items={locations.data} empty="Ubicación habitual" />
              </Select>
            </Field>
          </div>

          <div className="mt-5">
            <VariantPicker onPick={(v) => add(v)} placeholder="Agregar lo impreso: producto, color o SKU…" />
          </div>

          {lines.length === 0 ? (
            <EmptyState icon={<Printer className="size-6" />} title="Nada cargado todavía">
              Buscá las variantes que imprimiste o sumalas desde las sugerencias.
            </EmptyState>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 font-medium">Variante</th>
                  <th className="w-28 py-2 font-medium">Buenas</th>
                  <th className="w-28 py-2 font-medium">Fallidas</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lines.map((l) => (
                  <tr key={l.variant.variant_id}>
                    <td className="py-2 pr-3">
                      <p className="font-medium">{l.variant.product_name}</p>
                      <p className="text-xs text-muted">
                        {l.variant.sku} · stock actual {l.variant.on_hand}
                      </p>
                    </td>
                    <td className="py-2 pr-2">
                      <NumberInput
                        aria-label="Cantidad buena"
                        min={0}
                        step={1}
                        value={l.quantity}
                        onChange={(v) => setLines((p) => p.map((x) => (x === l ? { ...x, quantity: Math.max(0, Math.round(v ?? 0)) } : x)))}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <NumberInput
                        aria-label="Cantidad fallida"
                        min={0}
                        step={1}
                        value={l.failed}
                        onChange={(v) => setLines((p) => p.map((x) => (x === l ? { ...x, failed: Math.max(0, Math.round(v ?? 0)) } : x)))}
                      />
                    </td>
                    <td className="py-2 text-right">
                      <Button variant="ghost" className="px-2" aria-label="Quitar" onClick={() => setLines((p) => p.filter((x) => x !== l))}>
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="mt-4 space-y-3">
            <Field label="Notas">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej.: placa doble, cambio de filamento…" />
            </Field>
            <ErrorMessage error={save.error} />
            {saved && <Notice>Producción registrada. El stock ya está actualizado.</Notice>}
            <Button
              disabled={lines.length === 0 || lines.every((l) => l.quantity + l.failed === 0) || save.isPending}
              onClick={() => save.mutate(undefined)}
            >
              {save.isPending ? 'Guardando…' : `Registrar ${units} ${units === 1 ? 'unidad' : 'unidades'}`}
            </Button>
          </div>
        </Card>

        <Card className="h-fit">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-semibold">Sugerido para imprimir</h2>
            <p className="text-xs text-muted">Pedidos abiertos y variantes bajo el aviso</p>
          </div>
          {suggestions.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No hace falta imprimir nada por ahora.</p>
          ) : (
            <ul className="max-h-[480px] divide-y divide-line overflow-y-auto">
              {suggestions.map((v) => {
                const qty = suggestedQuantity(v);
                return (
                  <li key={v.variant_id} className="flex items-center gap-3 px-5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{v.product_name}</p>
                      <p className="flex items-center gap-2 truncate text-xs text-muted">
                        {v.sku}
                        {v.to_print > 0 ? <span className="font-medium text-brand-700">{v.to_print} para pedidos</span> : <StockBadge status={v.status} />}
                      </p>
                    </div>
                    <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => add(v, qty)}>
                      <Plus className="size-3.5" />
                      {qty}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <h2 className="mb-3 mt-8 font-semibold">Últimas producciones</h2>
      <Card className="overflow-hidden">
        {runs.data?.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Todavía no hay producción registrada.</p>
        ) : (
          <TableShell
            head={
              <>
                <Th>N°</Th>
                <Th>Fecha</Th>
                <Th>Impresora</Th>
                <Th>Variantes</Th>
                <Th align="right">Buenas</Th>
                <Th align="right">Fallidas</Th>
              </>
            }
          >
            {runs.data?.map((r) => (
              <tr key={r.id}>
                <Td className="font-medium">#{r.number}</Td>
                <Td>{formatDay(r.produced_on, business.locale)}</Td>
                <Td className="text-muted">{r.printers?.name ?? '—'}</Td>
                <Td>
                  <span className="text-xs">
                    {r.production_items.map((i) => `${i.variants?.sku} ×${i.quantity}`).join(', ')}
                  </span>
                  {r.notes && <span className="block text-xs text-muted">{r.notes}</span>}
                </Td>
                <Td align="right">{r.production_items.reduce((s, i) => s + i.quantity, 0)}</Td>
                <Td align="right" className="text-muted">
                  {r.production_items.reduce((s, i) => s + i.failed_quantity, 0) || '—'}
                </Td>
              </tr>
            ))}
          </TableShell>
        )}
      </Card>
    </>
  );
}
