import { useState } from 'react';
import { registerProduction, type VariantStockRow } from '@inv3d/core';
import { Field, Modal, NumberInput, Select } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, ErrorMessage, Input } from '../../components/ui';
import { today, useSaveMutation, useTable } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

/**
 * Registrar la producción de una variante sin salir de la venta: el carrito queda como está
 * y, al guardar, el stock se actualiza y la venta se puede registrar.
 */
export function QuickProductionModal({
  variant,
  missing,
  onClose,
}: {
  variant: VariantStockRow | null;
  /** Unidades que faltan para cubrir la venta: es la cantidad sugerida. */
  missing: number;
  onClose: () => void;
}) {
  const business = useBusiness();
  const printers = useTable('printers');
  const [quantity, setQuantity] = useState<number | null>(null);
  const [producedOn, setProducedOn] = useState(today());
  const [printerId, setPrinterId] = useState<string | null>(null);

  const defaultPrinter = printers.data?.find((p) => p.is_default && p.active)?.id ?? '';
  const effectivePrinter = printerId ?? defaultPrinter;
  const qty = quantity ?? missing;

  const close = () => {
    setQuantity(null);
    setPrinterId(null);
    save.reset();
    onClose();
  };

  const save = useSaveMutation(
    () =>
      registerProduction(supabase, business.id, {
        produced_on: producedOn,
        printer_id: effectivePrinter || undefined,
        items: [{ variant_id: variant!.variant_id, quantity: qty, failed_quantity: 0 }],
      }),
    close,
  );

  return (
    <Modal
      open={!!variant}
      title="Registrar producción"
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button disabled={qty <= 0} loading={save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending ? 'Guardando…' : `Registrar ${qty} ${qty === 1 ? 'unidad' : 'unidades'}`}
          </Button>
        </>
      }
    >
      {variant && (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-raised px-4 py-3">
            <p className="font-semibold">{variant.product_name}</p>
            {variant.colors && <p className="text-sm text-muted">{variant.colors}</p>}
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="rounded-md bg-surface px-1.5 py-0.5 font-medium tracking-wide text-ink ring-1 ring-line">{variant.sku}</span>
              <span className="tabular-nums">
                Stock {Math.max(variant.on_hand, 0)} · faltan {missing} para esta venta
              </span>
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Unidades buenas">
              <NumberInput min={1} step={1} value={qty} onChange={(v) => setQuantity(Math.max(0, Math.round(v ?? 0)))} />
            </Field>
            <Field label="Fecha">
              <Input type="date" value={producedOn} onChange={(e) => setProducedOn(e.target.value)} />
            </Field>
            <Field label="Impresora">
              <Select value={effectivePrinter} onChange={(e) => setPrinterId(e.target.value)}>
                <Options items={printers.data} empty="—" />
              </Select>
            </Field>
          </div>

          <p className="text-xs text-muted">
            Se suman al stock y el carrito queda como está. Para anotar fallidas o varias variantes juntas, usá la sección Producción.
          </p>
          <ErrorMessage error={save.error} />
        </div>
      )}
    </Modal>
  );
}
