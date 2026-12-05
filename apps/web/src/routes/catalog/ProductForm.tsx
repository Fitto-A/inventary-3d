import { useRef, useState } from 'react';
import { productSchema, suggestedPrice, suggestProductCode, type Tables } from '@inv3d/core';
import { Checkbox, Field, Modal, NumberInput, Select, Textarea } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, ErrorMessage, Input } from '../../components/ui';
import { friendlyError, useSaveMutation, useSettings, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { MakerWorldLink, MakerWorldRecipe, useMakerWorldImport } from './MakerWorldImport';
import { PriceField } from './PriceField';

export function ProductForm({
  product,
  onClose,
  onCreated,
}: {
  product: Tables<'products'> | null;
  onClose: () => void;
  onCreated?: (id: string) => void;
}) {
  const business = useBusiness();
  const categories = useTable('categories');
  const tags = useTable('tags', 'sort_order');
  const productTags = useTable('product_tags', 'product_id');
  const settings = useSettings();
  const productCosts = useView('product_costs');

  const [code, setCode] = useState(product?.code ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [price, setPrice] = useState<number | null>(product?.list_price ?? null);
  const [description, setDescription] = useState(product?.description ?? '');
  const [notes, setNotes] = useState(product?.notes ?? '');
  const [active, setActive] = useState(product?.active ?? true);
  const [colorSlots, setColorSlots] = useState(product?.color_slots ?? 0);
  const [slotLabels, setSlotLabels] = useState<string[]>(product?.color_slot_labels ?? []);
  const [withVariant, setWithVariant] = useState(true);
  const [selectedTags, setSelectedTags] = useState<string[] | null>(null);

  // Lo autocompletado por una importación anterior se puede reemplazar; lo escrito a mano, no.
  const filled = useRef({ code: '', name: '' });
  const importer = useMakerWorldImport((_design, importedName, filamentCount) => {
    const previous = filled.current;
    const nextName = !name || name === previous.name ? importedName : name;
    const next = { code: suggestProductCode(nextName), name: importedName };
    filled.current = next;
    setCode((v) => (!v || v === previous.code ? next.code : v));
    setName(nextName);
    if (filamentCount > 1) setColorSlots((v) => v || filamentCount);
  });

  /** Con un diseño importado, el código sigue al nombre salvo que se haya escrito a mano. */
  function changeName(value: string) {
    setName(value);
    if (!importer.design || (code && code !== filled.current.code)) return;
    const next = suggestProductCode(value);
    filled.current.code = next;
    setCode(next);
  }

  /** Alterna entre la traducción y el título original; sigue contando como autocompletado. */
  function pickName(value: string) {
    filled.current.name = value;
    changeName(value);
  }

  const savedCost = productCosts.data?.find((c) => c.product_id === product?.id);
  const importedCost = importer.unitCost;
  const suggested = product
    ? (savedCost?.unit_cost ?? 0) > 0
      ? (savedCost?.suggested_price ?? null)
      : null
    : importedCost != null && importedCost > 0
      ? suggestedPrice(importedCost, settings.data?.target_margin ?? 0.5)
      : null;
  const missingForPrice = product
    ? 'Sin sugerido: falta una receta con costo'
    : importer.design
      ? 'Sugerido: elegí materiales con costo'
      : 'Sugerido: al importar o cargar una receta';

  const currentTags = selectedTags ?? (productTags.data ?? []).filter((t) => t.product_id === product?.id).map((t) => t.tag_id);
  const groups = [...new Set((tags.data ?? []).map((t) => t.tag_group))];

  const save = useSaveMutation(async () => {
    const parsed = productSchema.safeParse({
      code,
      name,
      category_id: categoryId || null,
      list_price: price,
      description,
      notes,
      color_slots: colorSlots,
      color_slot_labels: Array.from({ length: colorSlots }, (_, i) => slotLabels[i] ?? ''),
    });
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Datos inválidos');
    const values = {
      ...parsed.data,
      description: parsed.data.description || null,
      notes: parsed.data.notes || null,
      category_id: parsed.data.category_id ?? null,
      list_price: parsed.data.list_price ?? null,
      active,
    };

    const imported = product ? null : importer.toSave();
    if (imported) {
      // Producto y receta juntos, en una sola transacción.
      const { data, error } = await supabase.rpc('create_product_with_recipe', {
        p_business_id: business.id,
        p_product: { ...values, source_url: imported.source_url },
        p_recipe: imported.recipe,
        p_tag_ids: selectedTags ?? [],
        p_with_variant: withVariant,
      });
      if (error) throw new Error(friendlyError(error.message));
      return data;
    }

    let id = product?.id;
    if (id) {
      const { error } = await supabase.from('products').update(values).eq('id', id);
      if (error) throw new Error(friendlyError(error.message));
    } else {
      const { data, error } = await supabase.from('products').insert({ ...values, business_id: business.id }).select('id').single();
      if (error) throw new Error(friendlyError(error.message));
      id = data.id;
      if (withVariant && values.color_slots === 0) {
        const { error: vErr } = await supabase.from('variants').insert({
          business_id: business.id,
          product_id: id,
          sku: values.code,
          low_stock_threshold: settings.data?.default_low_stock ?? 1,
        });
        if (vErr) throw new Error(friendlyError(vErr.message));
      }
    }

    if (selectedTags) {
      await supabase.from('product_tags').delete().eq('product_id', id);
      if (selectedTags.length) {
        const { error } = await supabase
          .from('product_tags')
          .insert(selectedTags.map((tag_id) => ({ business_id: business.id, product_id: id!, tag_id })));
        if (error) throw new Error(friendlyError(error.message));
      }
    }
    return id;
  }, (id) => {
    if (!product) onCreated?.(id);
    onClose();
  });

  return (
    <Modal
      open
      size={product ? 'md' : 'lg'}
      title={product ? `Editar ${product.name}` : 'Nuevo producto'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending} disabled={importer.fetching} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!product && <MakerWorldLink importer={importer} />}
        <div className="grid grid-cols-3 gap-3">
          <Field label="Código" hint="Corto, para el SKU">
            <Input value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="PULPO" />
          </Field>
          <div className="col-span-2 space-y-1.5">
            <Field label="Nombre">
              <Input value={name} onChange={(e) => changeName(e.target.value)} placeholder="Pulpo articulado" />
            </Field>
            {importer.design && importer.translatedName && (
              <p className="text-xs break-words text-muted">
                Original: {importer.design.title}{' '}
                <button
                  type="button"
                  className="font-semibold text-accent-text hover:underline"
                  onClick={() => pickName(name === importer.design!.title ? importer.translatedName! : importer.design!.title)}
                >
                  {name === importer.design.title ? 'Usar traducción' : 'Usar original'}
                </button>
              </p>
            )}
          </div>
          <Field label="Categoría" className="col-span-2">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <Options items={categories.data} empty="Sin categoría" />
            </Select>
          </Field>
          <PriceField value={price} onChange={setPrice} suggested={suggested} missing={missingForPrice} />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Colores por unidad" hint="0 = sin colores">
            <NumberInput min={0} max={8} step={1} value={colorSlots} onChange={(v) => setColorSlots(Math.min(8, Math.max(0, Math.round(v ?? 0))))} />
          </Field>
          {colorSlots > 0 && (
            <Field label="Nombre de cada parte" hint="Opcional. Ej.: Cuerpo, Rueda" className="col-span-2">
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: colorSlots }, (_, i) => (
                  <Input
                    key={i}
                    aria-label={`Nombre del color ${i + 1}`}
                    placeholder={`Color ${i + 1}`}
                    value={slotLabels[i] ?? ''}
                    onChange={(e) =>
                      setSlotLabels((prev) => Array.from({ length: Math.max(prev.length, i + 1) }, (_, j) => (j === i ? e.target.value : (prev[j] ?? ''))))
                    }
                  />
                ))}
              </div>
            </Field>
          )}
        </div>
        <p className="-mt-2 text-xs text-muted">
          Con colores, cada combinación se crea sola la primera vez que la producís o la encargás.
        </p>

        {groups.map((group) => (
          <Field key={group} label={group}>
            <div className="flex flex-wrap gap-2">
              {tags.data
                ?.filter((t) => t.tag_group === group)
                .map((t) => {
                  const on = currentTags.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTags(on ? currentTags.filter((x) => x !== t.id) : [...currentTags, t.id])}
                      className={
                        on
                          ? 'rounded-full bg-brand-500 px-3 py-1 text-sm font-medium text-on-brand'
                          : 'rounded-full bg-canvas px-3 py-1 text-sm text-muted ring-1 ring-line hover:text-ink'
                      }
                    >
                      {t.name}
                    </button>
                  );
                })}
            </div>
          </Field>
        ))}

        {!product && <MakerWorldRecipe importer={importer} />}

        <Field label="Descripción">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Notas internas">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {product ? (
          <Checkbox label="Activo (aparece para vender y producir)" checked={active} onChange={setActive} />
        ) : (
          colorSlots === 0 && <Checkbox label="Crear también una variante sin color (SKU = código)" checked={withVariant} onChange={setWithVariant} />
        )}
        <ErrorMessage error={save.error} />
      </div>
    </Modal>
  );
}
