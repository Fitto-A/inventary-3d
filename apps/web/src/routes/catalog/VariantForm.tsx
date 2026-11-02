import { useState } from 'react';
import { X } from 'lucide-react';
import { buildSku, isValidSku, type Tables } from '@inv3d/core';
import { Checkbox, Field, Modal, NumberInput, Select, Textarea } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, ErrorMessage, Input } from '../../components/ui';
import { friendlyError, useSaveMutation, useSettings, useTable } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

export function ColorSwatch({ hex, className = 'size-4' }: { hex: string | null; className?: string }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ring-1 ring-inset ring-ink/15 ${className}`}
      style={{ background: hex ?? 'repeating-linear-gradient(45deg,#e7e5e0 0 3px,#fff 3px 6px)' }}
    />
  );
}

/** Alta o edición de una variante: colores en orden, SKU sugerido, aviso de stock y ubicación. */
export function VariantForm({
  product,
  variant,
  onClose,
}: {
  product: Tables<'products'>;
  variant: Tables<'variants'> | null;
  onClose: () => void;
}) {
  const business = useBusiness();
  const colors = useTable('colors');
  const locations = useTable('locations');
  const variantColors = useTable('variant_colors', 'position');
  const settings = useSettings();

  const initialColors = variant
    ? (variantColors.data ?? []).filter((vc) => vc.variant_id === variant.id).sort((a, b) => a.position - b.position).map((vc) => vc.color_id)
    : [];
  const [picked, setPicked] = useState<string[] | null>(null);
  const colorIds = picked ?? initialColors;
  const [sku, setSku] = useState<string | null>(variant?.sku ?? null);
  const [threshold, setThreshold] = useState<number | null>(variant?.low_stock_threshold ?? null);
  const [locationId, setLocationId] = useState(variant?.default_location_id ?? '');
  const [price, setPrice] = useState<number | null>(variant?.list_price ?? null);
  const [notes, setNotes] = useState(variant?.notes ?? '');
  const [active, setActive] = useState(variant?.active ?? true);

  const colorById = new Map((colors.data ?? []).map((c) => [c.id, c]));
  const suggestedSku = buildSku(product.code, colorIds.map((id) => colorById.get(id)?.code ?? ''));
  const effectiveSku = sku ?? suggestedSku;
  const effectiveThreshold = threshold ?? settings.data?.default_low_stock ?? 1;

  const save = useSaveMutation(async () => {
    if (!isValidSku(effectiveSku)) throw new Error('El SKU sólo puede tener letras, números y guiones (ej.: LIZ-NEG-ROJ).');
    const values = {
      sku: effectiveSku,
      low_stock_threshold: effectiveThreshold,
      default_location_id: locationId || null,
      list_price: price,
      notes: notes.trim() || null,
      active,
    };
    let id = variant?.id;
    if (id) {
      const { error } = await supabase.from('variants').update(values).eq('id', id);
      if (error) throw new Error(friendlyError(error.message));
    } else {
      const { data, error } = await supabase
        .from('variants')
        .insert({ ...values, business_id: business.id, product_id: product.id })
        .select('id')
        .single();
      if (error) throw new Error(friendlyError(error.message));
      id = data.id;
    }
    if (picked) {
      await supabase.from('variant_colors').delete().eq('variant_id', id);
      if (picked.length) {
        const { error } = await supabase
          .from('variant_colors')
          .insert(picked.map((color_id, i) => ({ business_id: business.id, variant_id: id!, color_id, position: i + 1 })));
        if (error) throw new Error(friendlyError(error.message));
      }
    }
  }, onClose);

  return (
    <Modal
      open
      title={variant ? `Variante ${variant.sku}` : `Nueva variante de ${product.name}`}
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
      <div className="space-y-4">
        <Field label="Colores (en orden)" hint="El primero es el principal. Si el color no existe, agregalo en Configuración → Colores.">
          <div className="space-y-2">
            {colorIds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {colorIds.map((id, i) => {
                  const c = colorById.get(id);
                  return (
                    <span key={`${id}${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-canvas py-1 pl-2 pr-1 text-sm ring-1 ring-line">
                      <ColorSwatch hex={c?.hex ?? null} />
                      {c?.name}
                      <button
                        type="button"
                        aria-label={`Quitar ${c?.name}`}
                        onClick={() => setPicked(colorIds.filter((_, j) => j !== i))}
                        className="rounded-full p-0.5 text-muted hover:bg-line hover:text-ink"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {colors.data
                ?.filter((c) => c.active)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.name}
                    onClick={() => setPicked([...colorIds, c.id])}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted ring-1 ring-line hover:bg-canvas hover:text-ink"
                  >
                    <ColorSwatch hex={c.hex} className="size-3.5" />
                    {c.name}
                  </button>
                ))}
            </div>
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU" hint={sku !== null && sku !== suggestedSku ? `Sugerido: ${suggestedSku}` : undefined}>
            <Input value={effectiveSku} onChange={(e) => setSku(e.target.value.toUpperCase().replace(/\s+/g, ''))} className="font-mono" />
          </Field>
          <Field label="Avisar con" hint="0 = se hace a pedido">
            <NumberInput min={0} step={1} value={effectiveThreshold} onChange={(v) => setThreshold(Math.max(0, Math.round(v ?? 0)))} />
          </Field>
          <Field label="Ubicación habitual">
            <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              <Options items={locations.data} empty="La principal" />
            </Select>
          </Field>
          <Field label="Precio propio" hint="Vacío = precio del producto">
            <NumberInput allowEmpty min={0} value={price} onChange={setPrice} placeholder={String(product.list_price ?? '')} />
          </Field>
        </div>
        <Field label="Notas">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {variant && <Checkbox label="Activa" checked={active} onChange={setActive} />}
        {!variant && <p className="text-xs text-muted">La variante arranca con stock 0: cargá lo impreso en Producción o un ajuste desde Stock.</p>}
        <ErrorMessage error={save.error} />
      </div>
    </Modal>
  );
}
