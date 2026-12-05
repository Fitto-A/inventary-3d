import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { defaultWasteGrams, followWaste, formatMinutes, formatMoney, recipeCost, type Tables } from '@inv3d/core';
import { Checkbox, DurationInput, Field, Modal, NumberInput, Select, Textarea } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, DeleteButton, ErrorMessage, Input } from '../../components/ui';
import { friendlyError, useSaveMutation, useSettings, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

interface MaterialLine {
  material_id: string;
  grams: number;
  waste_grams: number;
}
interface PlateItem {
  material_id: string;
  grams: number;
}
interface PlateLine {
  minutes: number;
  items: PlateItem[];
}
interface SupplyLine {
  supply_id: string;
  quantity: number;
}

export function useCostInputs() {
  const materialCosts = useView('material_unit_costs');
  const printerCosts = useView('printer_hourly_costs');
  const supplies = useTable('supplies');
  const settings = useSettings();
  return useMemo(() => {
    const materialCost = new Map((materialCosts.data ?? []).map((m) => [m.material_id!, m.unit_cost ?? 0]));
    const printerCost = new Map((printerCosts.data ?? []).map((p) => [p.printer_id!, p.hourly_cost ?? 0]));
    const defaultPrinter = printerCosts.data?.find((p) => p.is_default);
    const supplyCost = new Map((supplies.data ?? []).map((s) => [s.id, s.unit_cost]));
    return {
      materialCost,
      printerHourly: (printerId: string | null) => (printerId ? printerCost.get(printerId) : defaultPrinter?.hourly_cost) ?? 0,
      defaultPrinterName: defaultPrinter?.name ?? null,
      supplyCost,
      laborHourCost: settings.data?.labor_hour_cost ?? 0,
      defaults: { wastePct: settings.data?.default_waste_pct ?? 0, laborMinutes: settings.data?.default_labor_minutes ?? 0 },
    };
  }, [materialCosts.data, printerCosts.data, supplies.data, settings.data]);
}

export function RecipeForm({
  product,
  recipe,
  onClose,
}: {
  product: Tables<'products'>;
  recipe: Tables<'recipes'> | null;
  onClose: () => void;
}) {
  const business = useBusiness();
  const materials = useTable('materials');
  const supplies = useTable('supplies');
  const printers = useTable('printers');
  const recipeMaterials = useTable('recipe_materials', 'id');
  const recipeSupplies = useTable('recipe_supplies', 'id');
  const inputs = useCostInputs();
  const money = (v: number) => formatMoney(v, business);

  const [name, setName] = useState(recipe?.name ?? 'Estándar');
  const [unitsPerPlate, setUnitsPerPlate] = useState<number | null>(recipe?.units_per_plate ?? 1);
  const [plateMinutes, setPlateMinutes] = useState(recipe?.plate_minutes ?? 60);
  const [printerId, setPrinterId] = useState(recipe?.printer_id ?? '');
  // undefined = receta nueva sin tocar: usa el valor por defecto del negocio.
  const [laborEdit, setLaborMinutes] = useState<number | null | undefined>(recipe?.labor_minutes);
  const [extraCost, setExtraCost] = useState<number | null>(recipe?.extra_cost ?? 0);
  const [notes, setNotes] = useState(recipe?.notes ?? '');
  const laborMinutes = laborEdit === undefined ? inputs.defaults.laborMinutes : laborEdit;
  const { wastePct } = inputs.defaults;
  const [isDefault, setIsDefault] = useState(!recipe || product.default_recipe_id === recipe.id);
  const [mats, setMats] = useState<MaterialLine[] | null>(null);
  const [sups, setSups] = useState<SupplyLine[] | null>(null);

  const materialLines: MaterialLine[] =
    mats ??
    (recipe
      ? (recipeMaterials.data ?? []).filter((m) => m.recipe_id === recipe.id).map(({ material_id, grams, waste_grams }) => ({ material_id, grams, waste_grams }))
      : materials.data?.[0]
        ? [{ material_id: materials.data[0].id, grams: 0, waste_grams: 0 }]
        : []);
  const supplyLines: SupplyLine[] =
    sups ?? (recipe ? (recipeSupplies.data ?? []).filter((s) => s.recipe_id === recipe.id).map(({ supply_id, quantity }) => ({ supply_id, quantity })) : []);

  const firstMaterialId = materials.data?.[0]?.id ?? '';
  const newPlate = (): PlateLine => ({ minutes: 60, items: [{ material_id: firstMaterialId, grams: 0 }] });
  const [showPlates, setShowPlates] = useState(false);
  const [plates, setPlates] = useState<PlateLine[]>(() => [
    { minutes: 60, items: [{ material_id: '', grams: 0 }] },
    { minutes: 60, items: [{ material_id: '', grams: 0 }] },
  ]);
  const [platesUnits, setPlatesUnits] = useState<number | null>(1);
  const withMaterial = (items: PlateItem[]) => items.map((i) => ({ ...i, material_id: i.material_id || firstMaterialId }));
  const platesTotals = useMemo(() => {
    const minutes = plates.reduce((s, p) => s + p.minutes, 0);
    const grams = plates.reduce((s, p) => s + p.items.reduce((a, i) => a + i.grams, 0), 0);
    return { minutes, grams, valid: minutes > 0 && grams > 0 && !!platesUnits && platesUnits > 0 && !!firstMaterialId };
  }, [plates, platesUnits, firstMaterialId]);

  function applyPlates() {
    const units = platesUnits ?? 1;
    const grams = new Map<string, number>();
    for (const p of plates) for (const i of withMaterial(p.items)) if (i.grams > 0) grams.set(i.material_id, (grams.get(i.material_id) ?? 0) + i.grams);
    const previous = new Map(materialLines.map((m) => [m.material_id, m]));
    setPlateMinutes(platesTotals.minutes);
    setUnitsPerPlate(units);
    setMats(
      [...grams].map(([material_id, g]) => {
        const line = previous.get(material_id);
        const perUnit = g / units;
        return { material_id, grams: perUnit, waste_grams: line ? followWaste(line, perUnit, wastePct) : defaultWasteGrams(perUnit, wastePct) };
      }),
    );
  }

  const breakdown = recipeCost({
    unitsPerPlate: unitsPerPlate || 1,
    plateMinutes,
    materials: materialLines.map((m) => ({ grams: m.grams, wasteGrams: m.waste_grams, unitCost: inputs.materialCost.get(m.material_id) ?? 0 })),
    supplies: supplyLines.map((s) => ({ quantity: s.quantity, unitCost: inputs.supplyCost.get(s.supply_id) ?? 0 })),
    printerHourlyCost: inputs.printerHourly(printerId || null),
    laborMinutes: laborMinutes ?? 0,
    laborHourCost: inputs.laborHourCost,
    extraCost: extraCost ?? 0,
  });
  const price = product.list_price ?? 0;

  const save = useSaveMutation(async () => {
    if (!name.trim()) throw new Error('Poné un nombre a la receta.');
    if (!unitsPerPlate || unitsPerPlate <= 0) throw new Error('Las unidades por placa tienen que ser mayores a 0.');
    if (!(plateMinutes > 0)) throw new Error('El tiempo de la placa tiene que ser mayor a 0.');
    if (!materialLines.length) throw new Error('Agregá al menos un material con sus gramos.');
    if (materialLines.some((m) => !(m.grams > 0))) throw new Error('Los gramos de cada material tienen que ser mayores a 0.');
    const values = {
      name: name.trim(),
      units_per_plate: unitsPerPlate,
      plate_minutes: plateMinutes,
      printer_id: printerId || null,
      labor_minutes: laborMinutes ?? 0,
      extra_cost: extraCost ?? 0,
      notes: notes.trim() || null,
    };
    let id = recipe?.id;
    if (id) {
      const { error } = await supabase.from('recipes').update(values).eq('id', id);
      if (error) throw new Error(friendlyError(error.message));
    } else {
      const { data, error } = await supabase.from('recipes').insert({ ...values, business_id: business.id, product_id: product.id }).select('id').single();
      if (error) throw new Error(friendlyError(error.message));
      id = data.id;
    }
    if (mats || !recipe) {
      await supabase.from('recipe_materials').delete().eq('recipe_id', id);
      const rows = materialLines.filter((m) => m.grams > 0 || m.waste_grams > 0);
      if (rows.length) {
        const { error } = await supabase.from('recipe_materials').insert(rows.map((m) => ({ ...m, business_id: business.id, recipe_id: id! })));
        if (error) throw new Error(friendlyError(error.message));
      }
    }
    if (sups) {
      await supabase.from('recipe_supplies').delete().eq('recipe_id', id);
      if (sups.length) {
        const { error } = await supabase.from('recipe_supplies').insert(sups.map((s) => ({ ...s, business_id: business.id, recipe_id: id! })));
        if (error) throw new Error(friendlyError(error.message));
      }
    }
    if (isDefault && product.default_recipe_id !== id) {
      const { error } = await supabase.from('products').update({ default_recipe_id: id }).eq('id', product.id);
      if (error) throw new Error(friendlyError(error.message));
    }
  }, onClose);

  return (
    <Modal
      open
      size="xl"
      title={recipe ? `Receta: ${recipe.name}` : `Nueva receta para ${product.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" disabled={save.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending ? 'Guardando…' : 'Guardar receta'}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre" hint="Ej.: Lámina completa, Simple, Bicolor">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Impresora" hint={!printerId && inputs.defaultPrinterName ? `Por defecto: ${inputs.defaultPrinterName}` : undefined}>
              <Select value={printerId} onChange={(e) => setPrinterId(e.target.value)}>
                <Options items={printers.data} empty="La impresora por defecto" />
              </Select>
            </Field>
            <Field label="Tiempo de la placa">
              <DurationInput minutes={plateMinutes} onChange={setPlateMinutes} />
            </Field>
            <Field label="Unidades por placa" hint={`${formatMinutes(breakdown.minutesPerUnit)} por unidad`}>
              <NumberInput min={1} value={unitsPerPlate} onChange={setUnitsPerPlate} />
            </Field>
          </div>

          <div className="rounded-xl border border-line p-3">
            {!showPlates ? (
              <button type="button" className="text-sm font-medium text-brand hover:underline" onClick={() => setShowPlates(true)}>
                ¿El producto necesita varias placas? Calcular desde las placas
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">Calcular desde varias placas</p>
                  <button type="button" className="text-xs text-muted hover:underline" onClick={() => setShowPlates(false)}>
                    Cerrar
                  </button>
                </div>
                {plates.map((p, pi) => (
                  <div key={pi} className="space-y-2 rounded-lg bg-canvas p-3">
                    <div className="flex items-end justify-between gap-2">
                      <Field label={`Placa ${pi + 1}: tiempo`}>
                        <DurationInput minutes={p.minutes} onChange={(v) => setPlates(plates.map((x, j) => (j === pi ? { ...x, minutes: v } : x)))} />
                      </Field>
                      {plates.length > 1 && <DeleteButton label="Quitar placa" className="mb-0.5 p-2" onClick={() => setPlates(plates.filter((_, j) => j !== pi))} />}
                    </div>
                    {p.items.map((it, ii) => (
                      <div key={ii} className="flex items-end gap-2">
                        <Field label="Material" className="min-w-32 flex-1">
                          <Select
                            value={it.material_id}
                            onChange={(e) => setPlates(plates.map((x, j) => (j === pi ? { ...x, items: x.items.map((y, k) => (k === ii ? { ...y, material_id: e.target.value } : y)) } : x)))}
                          >
                            <Options items={materials.data} />
                          </Select>
                        </Field>
                        <Field label="Gramos de la placa" className="w-36">
                          <NumberInput
                            min={0}
                            value={it.grams}
                            onChange={(v) => setPlates(plates.map((x, j) => (j === pi ? { ...x, items: x.items.map((y, k) => (k === ii ? { ...y, grams: v ?? 0 } : y)) } : x)))}
                          />
                        </Field>
                        {p.items.length > 1 && (
                          <DeleteButton
                            label="Quitar material"
                            className="mb-0.5 p-2"
                            onClick={() => setPlates(plates.map((x, j) => (j === pi ? { ...x, items: x.items.filter((_, k) => k !== ii) } : x)))}
                          />
                        )}
                      </div>
                    ))}
                    {materials.data && materials.data.length > 0 && (
                      <Button
                        variant="outline"
                        onClick={() => setPlates(plates.map((x, j) => (j === pi ? { ...x, items: [...x.items, { material_id: materials.data[0]!.id, grams: 0 }] } : x)))}
                      >
                        <Plus className="size-4" />
                        Otro material en esta placa
                      </Button>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-end gap-3">
                  <Button variant="outline" onClick={() => setPlates([...plates, newPlate()])}>
                    <Plus className="size-4" />
                    Otra placa
                  </Button>
                  <Field label="Productos terminados que rinden estas placas" className="w-64">
                    <NumberInput min={1} value={platesUnits} onChange={setPlatesUnits} />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <p className="text-muted">
                    Total: {formatMinutes(platesTotals.minutes)} · {platesTotals.grams.toFixed(1)} g
                  </p>
                  <Button disabled={!platesTotals.valid} onClick={applyPlates}>
                    Aplicar a la receta
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Material por unidad</p>
            <div className="space-y-2">
              {materialLines.map((m, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <Field label="Material" className="min-w-32 flex-1">
                    <Select value={m.material_id} onChange={(e) => setMats(materialLines.map((x, j) => (j === i ? { ...x, material_id: e.target.value } : x)))}>
                      <Options items={materials.data} />
                    </Select>
                  </Field>
                  <Field label="Gramos" className="w-28">
                    <NumberInput min={0} value={m.grams} onChange={(v) => setMats(materialLines.map((x, j) => (j === i ? { ...x, grams: v ?? 0, waste_grams: followWaste(x, v ?? 0, wastePct) } : x)))} />
                  </Field>
                  <Field label="Merma (g)" className="w-28">
                    <NumberInput min={0} value={m.waste_grams} onChange={(v) => setMats(materialLines.map((x, j) => (j === i ? { ...x, waste_grams: v ?? 0 } : x)))} />
                  </Field>
                  <DeleteButton label="Quitar material" className="mb-0.5 p-2" onClick={() => setMats(materialLines.filter((_, j) => j !== i))} />
                </div>
              ))}
            </div>
            {materials.data && materials.data.length > 0 && (
              <Button variant="outline" className="mt-1" onClick={() => setMats([...materialLines, { material_id: materials.data[0]!.id, grams: 0, waste_grams: 0 }])}>
                <Plus className="size-4" />
                Otro material
              </Button>
            )}
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Insumos por unidad (packaging, imanes, tornillos…)</p>
            <div className="space-y-2">
              {supplyLines.map((s, i) => (
                <div key={i} className="flex items-end gap-2">
                  <Field label="Insumo" className="flex-1">
                    <Select value={s.supply_id} onChange={(e) => setSups(supplyLines.map((x, j) => (j === i ? { ...x, supply_id: e.target.value } : x)))}>
                      <Options items={supplies.data} />
                    </Select>
                  </Field>
                  <Field label="Cantidad" className="w-28">
                    <NumberInput min={0} value={s.quantity} onChange={(v) => setSups(supplyLines.map((x, j) => (j === i ? { ...x, quantity: v ?? 1 } : x)))} />
                  </Field>
                  <DeleteButton label="Quitar insumo" className="mb-0.5 p-2" onClick={() => setSups(supplyLines.filter((_, j) => j !== i))} />
                </div>
              ))}
            </div>
            {supplies.data && supplies.data.length > 0 ? (
              <Button
                variant="outline"
                className="mt-1"
                onClick={() => setSups([...supplyLines, { supply_id: supplies.data.find((x) => !supplyLines.some((s) => s.supply_id === x.id))?.id ?? supplies.data[0]!.id, quantity: 1 }])}
              >
                <Plus className="size-4" />
                Agregar insumo
              </Button>
            ) : (
              <p className="text-xs text-muted">Cargá insumos en Materiales → Insumos.</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mano de obra (min por unidad)" hint="Post-procesado, armado, pintura">
              <NumberInput min={0} value={laborMinutes} onChange={setLaborMinutes} />
            </Field>
            <Field label="Costo extra por unidad" hint="Diseño o licencia amortizada, etc.">
              <NumberInput min={0} value={extraCost} onChange={setExtraCost} />
            </Field>
          </div>
          <Field label="Notas">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Checkbox label="Usar esta receta para el costo del producto" checked={isDefault} onChange={setIsDefault} />
          <ErrorMessage error={save.error} />
        </div>

        <aside className="h-fit rounded-xl bg-canvas p-4 lg:sticky lg:top-0">
          <p className="text-sm font-semibold">Costo por unidad</p>
          <dl className="mt-3 space-y-1.5 text-sm">
            {(
              [
                ['Material', breakdown.materialCost, `${breakdown.grams.toFixed(1)} g`],
                ['Máquina', breakdown.machineCost, formatMinutes(breakdown.minutesPerUnit)],
                ['Insumos', breakdown.suppliesCost, null],
                ['Mano de obra', breakdown.laborCost, null],
                ['Extra', breakdown.extraCost, null],
              ] as const
            ).map(([label, value, hint]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-muted">
                  {label}
                  {hint && <span className="ml-1 text-xs">({hint})</span>}
                </dt>
                <dd className="tabular-nums">{money(value)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(breakdown.totalCost)}</dd>
            </div>
          </dl>
          {price > 0 && (
            <p className="mt-3 text-sm text-muted">
              Con precio {money(price)}: margen{' '}
              <span className="font-semibold text-ink">{(((price - breakdown.totalCost) / price) * 100).toFixed(1)}%</span>
            </p>
          )}
          {inputs.laborHourCost === 0 && (laborMinutes ?? 0) > 0 && (
            <p className="mt-2 text-xs text-warning">El costo de mano de obra por hora está en 0 (Configuración → Parámetros).</p>
          )}
        </aside>
      </div>
    </Modal>
  );
}
