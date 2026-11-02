import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adjustStock, transferStock, type VariantStockRow } from '@inv3d/core';
import { Field, Modal, NumberInput, Select, Tabs } from '../components/forms';
import { Options } from '../components/pickers';
import { Button, ErrorMessage, Input } from '../components/ui';
import { useSaveMutation, useTable } from '../lib/data';
import { useBusiness } from '../lib/session';
import { supabase } from '../lib/supabase';

type Mode = 'count' | 'waste' | 'return' | 'transfer';

/** Ajustes de inventario y transferencias entre ubicaciones de una variante. */
export function StockAdjustModal({ variant, onClose }: { variant: VariantStockRow; onClose: () => void }) {
  const business = useBusiness();
  const locations = useTable('locations');
  const byLocation = useQuery({
    queryKey: ['stock_by_location', variant.variant_id],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_by_location').select('*').eq('variant_id', variant.variant_id);
      if (error) throw error;
      return data;
    },
  });

  const [mode, setMode] = useState<Mode>('count');
  const [locationId, setLocationId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [counted, setCounted] = useState<number | null>(null);
  const [quantity, setQuantity] = useState<number | null>(1);
  const [note, setNote] = useState('');

  const onHandAt = (id: string) => byLocation.data?.find((r) => r.location_id === id)?.on_hand ?? 0;
  const defaultLocation = locations.data?.find((l) => l.is_default)?.id ?? locations.data?.[0]?.id ?? '';
  const effectiveLocation = locationId || defaultLocation;
  const countDiff = counted == null ? 0 : counted - onHandAt(effectiveLocation);

  const save = useSaveMutation(async () => {
    const qty = Math.round(quantity ?? 0);
    const base = { variantId: variant.variant_id, locationId: effectiveLocation, note: note.trim() || undefined };
    if (mode === 'count') {
      if (countDiff === 0) throw new Error('El conteo coincide con el stock: no hay nada que ajustar.');
      return adjustStock(supabase, business.id, { ...base, quantity: countDiff, kind: 'adjustment' });
    }
    if (qty <= 0) throw new Error('La cantidad tiene que ser mayor a 0.');
    if (mode === 'waste') return adjustStock(supabase, business.id, { ...base, quantity: -qty, kind: 'waste' });
    if (mode === 'return') return adjustStock(supabase, business.id, { ...base, quantity: qty, kind: 'return' });
    if (!toLocationId || toLocationId === effectiveLocation) throw new Error('Elegí una ubicación de destino distinta.');
    return transferStock(supabase, business.id, {
      variantId: variant.variant_id,
      fromLocationId: effectiveLocation,
      toLocationId,
      quantity: qty,
      note: base.note,
    });
  }, onClose);

  return (
    <Modal
      open
      title={`Stock de ${variant.sku}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-muted">
        {variant.product_name}
        {variant.colors && ` · ${variant.colors}`} — total {variant.on_hand} u.
        {byLocation.data && byLocation.data.length > 0 && (
          <>
            {' '}
            (
            {byLocation.data
              .filter((r) => r.on_hand !== 0)
              .map((r) => `${locations.data?.find((l) => l.id === r.location_id)?.name ?? '?'}: ${r.on_hand}`)
              .join(' · ')}
            )
          </>
        )}
      </p>
      <Tabs
        value={mode}
        onChange={setMode}
        tabs={[
          { value: 'count', label: 'Conteo' },
          { value: 'waste', label: 'Baja' },
          { value: 'return', label: 'Devolución' },
          { value: 'transfer', label: 'Mover' },
        ]}
      />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={mode === 'transfer' ? 'Desde' : 'Ubicación'}>
            <Select value={effectiveLocation} onChange={(e) => setLocationId(e.target.value)}>
              <Options items={locations.data} />
            </Select>
          </Field>
          {mode === 'count' ? (
            <Field label="Unidades contadas" hint={counted != null ? `Ajuste: ${countDiff > 0 ? '+' : ''}${countDiff}` : `Hoy figuran ${onHandAt(effectiveLocation)}`}>
              <NumberInput allowEmpty min={0} step={1} value={counted} onChange={setCounted} />
            </Field>
          ) : mode === 'transfer' ? (
            <Field label="Hacia">
              <Select value={toLocationId} onChange={(e) => setToLocationId(e.target.value)}>
                <Options items={locations.data?.filter((l) => l.id !== effectiveLocation)} empty="Elegí…" />
              </Select>
            </Field>
          ) : (
            <Field label="Cantidad" hint={mode === 'waste' ? 'Rotura, regalo, muestra…' : 'Vuelve al stock'}>
              <NumberInput min={1} step={1} value={quantity} onChange={setQuantity} />
            </Field>
          )}
          {mode === 'transfer' && (
            <Field label="Cantidad">
              <NumberInput min={1} step={1} value={quantity} onChange={setQuantity} />
            </Field>
          )}
        </div>
        <Field label="Motivo / nota">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorMessage error={save.error} />
      </div>
    </Modal>
  );
}
