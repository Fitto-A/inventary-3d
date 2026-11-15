import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Plus, Printer, X } from 'lucide-react';
import { choiceFromVariant, listProductionRuns, registerProduction, variantRef, type VariantChoice, type VariantStockRow } from '@inv3d/core';
import { Field, NumberInput, Notice, Select, TableShell, Td, Textarea, Th } from '../../components/forms';
import { Options, VariantOrCombinationPicker } from '../../components/pickers';
import { ColorList, useColorChips, useVariantColors } from '../../components/VariantColors';
import { Button, DeleteButton, Card, EmptyState, ErrorMessage, Input, PageHeader, StockBadge } from '../../components/ui';
import { today, useSaveMutation, useTable, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';

interface Line {
  variant: VariantChoice;
  quantity: number;
  failed: number;
  /** Las fallidas son raras: el campo se muestra sólo si se pide. */
  showFailed: boolean;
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
  const colorsOf = useVariantColors();
  const chipsOf = useColorChips();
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

  const add = (variant: VariantChoice, quantity = 1) => {
    setSaved(false);
    setLines((prev) =>
      prev.some((l) => l.variant.key === variant.key)
        ? prev.map((l) => (l.variant.key === variant.key ? { ...l, quantity: l.quantity + quantity } : l))
        : [...prev, { variant, quantity, failed: 0, showFailed: false }],
    );
  };

  const save = useSaveMutation(
    () =>
      registerProduction(supabase, business.id, {
        produced_on: producedOn,
        printer_id: effectivePrinter || undefined,
        location_id: locationId || undefined,
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({ ...variantRef(l.variant), quantity: l.quantity, failed_quantity: l.failed })),
      }),
    () => {
      setLines([]);
      setNotes('');
      setSaved(true);
    },
  );

  const units = lines.reduce((s, l) => s + l.quantity, 0);
  const patch = (l: Line, p: Partial<Line>) => setLines((prev) => prev.map((x) => (x === l ? { ...x, ...p } : x)));

  return (
    <>
      <PageHeader title="Producción" description="Registrá lo que imprimiste. Las unidades buenas se suman al stock." />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="p-5">
          <div>
            <VariantOrCombinationPicker onPick={(v) => add(v)} placeholder="Agregar lo impreso: producto, color o SKU…" />
          </div>

          {lines.length === 0 ? (
            <EmptyState icon={<Printer className="size-6" />} title="Nada cargado todavía">
              Buscá lo que imprimiste, sumalo desde las sugerencias o elegí producto + colores si es una combinación nueva.
            </EmptyState>
          ) : (
            <section className="mt-6" aria-labelledby="printed-title">
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <h2 id="printed-title" className="font-semibold">
                  Lo que imprimiste
                </h2>
                <p className="text-xs text-muted tabular-nums">
                  {lines.length} {lines.length === 1 ? 'variante' : 'variantes'}
                </p>
              </div>
              <ul className="space-y-2.5">
                {lines.map((l) => (
                  <li key={l.variant.key} className="overflow-hidden rounded-xl border border-line bg-raised">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="truncate font-semibold">{l.variant.product_name}</p>
                        <ColorList colors={chipsOf(l.variant.color_ids)} className="mt-0.5 text-sm text-muted" />
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="rounded-md bg-surface px-1.5 py-0.5 font-medium tracking-wide text-ink ring-1 ring-line">{l.variant.sku}</span>
                          {l.variant.variant_id ? (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              Stock {l.variant.on_hand}
                              <ArrowRight className="size-3" aria-label="pasa a" />
                              <span className="font-semibold text-ink">{l.variant.on_hand + l.quantity}</span>
                            </span>
                          ) : (
                            <span className="rounded-md bg-brand-50 px-1.5 py-0.5 font-medium text-brand-700">Combinación nueva</span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-2 text-sm font-medium">
                          Buenas
                          {/* El control trae w-full: el ancho lo fija el contenedor. */}
                          <span className="block w-20">
                            <NumberInput
                              min={0}
                              step={1}
                              value={l.quantity}
                              onChange={(v) => patch(l, { quantity: Math.max(0, Math.round(v ?? 0)) })}
                            />
                          </span>
                        </label>
                        <DeleteButton label={`Quitar ${l.variant.product_name}`} className="p-2" onClick={() => setLines((p) => p.filter((x) => x !== l))} />
                      </div>
                    </div>
                    <div className="flex min-h-10 items-center border-t border-line px-4 py-1.5">
                      {l.showFailed ? (
                        <div className="flex items-center gap-2">
                          <label className="flex items-center gap-2 text-xs font-medium text-muted">
                            Fallidas
                            <span className="block w-20">
                              <NumberInput
                                min={0}
                                step={1}
                                value={l.failed}
                                onChange={(v) => patch(l, { failed: Math.max(0, Math.round(v ?? 0)) })}
                              />
                            </span>
                          </label>
                          <button
                            type="button"
                            aria-label="Quitar fallidas"
                            onClick={() => patch(l, { failed: 0, showFailed: false })}
                            className="rounded-md p-1 text-muted hover:bg-surface hover:text-ink"
                          >
                            <X className="size-3.5" />
                          </button>
                          <span className="text-xs text-muted">No suman al stock.</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => patch(l, { showFailed: true })}
                          className="text-xs font-medium text-accent-text underline-offset-2 hover:underline"
                        >
                          + Anotar fallidas
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-5 space-y-3 border-t border-line pt-5">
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
            <Field label="Notas">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej.: placa doble, cambio de filamento…" />
            </Field>
            <ErrorMessage error={save.error} />
            {saved && <Notice>Producción registrada. El stock ya está actualizado.</Notice>}
            <Button
              disabled={lines.length === 0 || lines.every((l) => l.quantity + l.failed === 0)}
              loading={save.isPending}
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
                    <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => add(choiceFromVariant(v), qty)}>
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
                  <ul className="space-y-1.5">
                    {r.production_items.map((i) => (
                      <li key={i.id} className="flex items-center gap-2">
                        <ColorList colors={colorsOf(i.variant_id)} compact />
                        <span className="rounded-md bg-raised px-1.5 py-0.5 text-xs font-medium tracking-wide ring-1 ring-line">
                          {i.variants?.sku ?? '—'}
                        </span>
                        <span className="text-xs text-muted tabular-nums">×{i.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  {r.notes && <p className="mt-1.5 text-xs text-muted italic">{r.notes}</p>}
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
