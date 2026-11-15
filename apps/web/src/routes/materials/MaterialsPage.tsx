import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Star } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatNumber, printerHourlyCost, type Tables } from '@inv3d/core';
import { ListEditor } from '../../components/ListEditor';
import { Checkbox, Field, Modal, NumberInput, Select, TableShell, Tabs, Td, Textarea, Th } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, EditButton, Card, CardHeader, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { friendlyError, tableApi, today, useSaveMutation, useSettings, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';

export function MaterialsPage() {
  const [tab, setTab] = useState<'filament' | 'supplies' | 'printers'>('filament');
  return (
    <>
      <PageHeader title="Materiales" description="Lo que alimenta el costo de cada producto: filamento, insumos e impresoras." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'filament', label: 'Filamento' },
          { value: 'supplies', label: 'Insumos' },
          { value: 'printers', label: 'Impresoras' },
        ]}
      />
      {tab === 'filament' && <FilamentTab />}
      {tab === 'supplies' && (
        <ListEditor
          table="supplies"
          title="Insumos"
          description="Packaging, imanes, tornillos… Se suman a las recetas por unidad."
          defaults={{ unit: 'u', active: true }}
          columns={[
            { key: 'name', label: 'Nombre', type: 'text', required: true },
            { key: 'unit', label: 'Unidad', type: 'text', hint: 'u, m, par…' },
            { key: 'unit_cost', label: 'Costo unitario', type: 'money' },
            { key: 'notes', label: 'Notas', type: 'text' },
            { key: 'active', label: 'Activo', type: 'boolean' },
          ]}
        />
      )}
      {tab === 'printers' && <PrintersTab />}
    </>
  );
}

// Filamento ---------------------------------------------------------------------------------

function FilamentTab() {
  const business = useBusiness();
  const materials = useTable('materials');
  const lots = useTable('material_lots', 'purchased_on');
  const unitCosts = useView('material_unit_costs');
  const [lotForm, setLotForm] = useState<Tables<'material_lots'> | 'new' | null>(null);
  const [showFinished, setShowFinished] = useState(false);

  const toggle = useSaveMutation((lot: Tables<'material_lots'>) => tableApi('material_lots', business.id).update(lot.id, { in_stock: !lot.in_stock }));
  const brands = useTable('filament_brands', 'name');
  const materialName = new Map((materials.data ?? []).map((m) => [m.id, m.name]));
  const brandName = new Map((brands.data ?? []).map((b) => [b.id, b.name]));
  const sorted = [...(lots.data ?? [])].reverse().filter((l) => showFinished || l.in_stock);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {unitCosts.data?.map((m) => (
          <Card key={m.material_id} className="p-4">
            <p className="text-sm font-semibold">{m.name}</p>
            <p className="mt-1 font-display text-[1.65rem] leading-tight font-bold tabular-nums">
              {formatMoney((m.unit_cost ?? 0) * 1000, business)}
              <span className="font-sans text-sm font-normal text-muted"> / {m.unit === 'ml' ? 'litro' : 'kg'}</span>
            </p>
            {m.lots_in_stock ? (
              <p className="mt-1 text-xs text-muted">Promedio de {m.lots_in_stock} {m.lots_in_stock === 1 ? 'rollo' : 'rollos'} en uso</p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-warning">Sin rollos en uso: promedio de todas las compras</p>
            )}
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="Rollos y botellas"
          hint="Cuando se termina uno, marcalo como terminado: deja de contar para el costo promedio."
          action={
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
              <Checkbox label="Ver terminados" checked={showFinished} onChange={setShowFinished} />
              <Button onClick={() => setLotForm('new')}>
                <Plus className="size-4" />
                Nueva compra
              </Button>
            </div>
          }
        />
        <ErrorMessage error={toggle.error} />
        <TableShell
          head={
            <>
              <Th>Fecha</Th>
              <Th>Material</Th>
              <Th>Marca</Th>
              <Th>Color</Th>
              <Th align="right">Cantidad</Th>
              <Th align="right">Precio</Th>
              <Th align="center">Estado</Th>
              <Th />
            </>
          }
        >
          {sorted.map((l) => (
            <tr key={l.id} className={clsx(!l.in_stock && 'text-muted')}>
              <Td>{formatDay(l.purchased_on, business.locale)}</Td>
              <Td>{materialName.get(l.material_id)}</Td>
              <Td>{(l.brand_id && brandName.get(l.brand_id)) || '—'}</Td>
              <Td>{l.color_name ?? '—'}</Td>
              <Td align="right">{formatNumber(l.quantity)}</Td>
              <Td align="right">{formatMoney(l.price, business)}</Td>
              <Td align="center">
                <button
                  type="button"
                  onClick={() => toggle.mutate(l)}
                  disabled={toggle.isPending}
                  title={l.in_stock ? 'Marcar como terminado' : 'Volver a ponerlo en uso'}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50',
                    l.in_stock ? 'bg-success-soft text-success hover:bg-success-soft/70' : 'bg-raised text-muted ring-1 ring-line hover:text-ink',
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current" aria-hidden />
                  {l.in_stock ? 'En uso' : 'Terminado'}
                </button>
              </Td>
              <Td align="right">
                <EditButton label="Editar rollo" onClick={() => setLotForm(l)} />
              </Td>
            </tr>
          ))}
        </TableShell>
      </Card>

      <ListEditor
        table="materials"
        title="Tipos de material"
        description="El costo de cada receta usa el promedio de los lotes en stock de su material."
        defaults={{ active: true }}
        columns={[
          { key: 'name', label: 'Nombre', type: 'text', required: true, hint: 'PLA, PETG, TPU, Resina estándar…' },
          { key: 'active', label: 'Activo', type: 'boolean' },
        ]}
      />

      <ListEditor
        table="filament_brands"
        title="Marcas de filamento"
        description="Las que se eligen al cargar un rollo. Una marca que ya usa algún rollo no se puede borrar: desactivala para que no aparezca más."
        order="name"
        defaults={{ active: true }}
        columns={[
          { key: 'name', label: 'Nombre', type: 'text', required: true, hint: 'Filar, Bambu Lab, Hellbot…' },
          { key: 'active', label: 'Activa', type: 'boolean' },
        ]}
      />

      {lotForm && (
        <LotForm lot={lotForm === 'new' ? null : lotForm} materials={materials.data ?? []} brands={brands.data ?? []} onClose={() => setLotForm(null)} />
      )}
    </div>
  );
}

function LotForm({
  lot,
  materials,
  brands,
  onClose,
}: {
  lot: Tables<'material_lots'> | null;
  materials: Tables<'materials'>[];
  brands: Tables<'filament_brands'>[];
  onClose: () => void;
}) {
  const business = useBusiness();
  const [v, setV] = useState({
    material_id: lot?.material_id ?? materials[0]?.id ?? '',
    purchased_on: lot?.purchased_on ?? today(),
    brand_id: lot?.brand_id ?? '',
    supplier: lot?.supplier ?? '',
    color_name: lot?.color_name ?? '',
    quantity: lot?.quantity ?? 1000,
    price: lot?.price ?? (null as number | null),
    in_stock: lot?.in_stock ?? true,
    notes: lot?.notes ?? '',
  });
  const unit = materials.find((m) => m.id === v.material_id)?.unit ?? 'g';

  const save = useSaveMutation(async () => {
    if (!v.material_id) throw new Error('Elegí el material.');
    if (v.price == null) throw new Error('Cargá el precio.');
    const values = { ...v, price: v.price, brand_id: v.brand_id || null, supplier: v.supplier || null, color_name: v.color_name || null, notes: v.notes || null };
    const api = tableApi('material_lots', business.id);
    if (lot) await api.update(lot.id, values);
    else await api.insert(values);
  }, onClose);

  return (
    <Modal
      open
      title={lot ? 'Editar compra' : 'Nueva compra de material'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Material">
          <Select value={v.material_id} onChange={(e) => setV({ ...v, material_id: e.target.value })}>
            <Options items={materials} />
          </Select>
        </Field>
        <Field label="Fecha de compra">
          <Input type="date" value={v.purchased_on} onChange={(e) => setV({ ...v, purchased_on: e.target.value })} />
        </Field>
        <Field
          label="Marca"
          hint={brands.some((b) => b.active) ? undefined : 'Cargá las marcas en "Marcas de filamento", debajo de los rollos.'}
        >
          <Select value={v.brand_id} onChange={(e) => setV({ ...v, brand_id: e.target.value })}>
            <option value="">Sin marca</option>
            {/* Una marca desactivada sigue apareciendo si es la que ya tiene este rollo. */}
            {brands
              .filter((b) => b.active || b.id === lot?.brand_id)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Color">
          <Input value={v.color_name} onChange={(e) => setV({ ...v, color_name: e.target.value })} />
        </Field>
        <Field label={`Cantidad (${unit})`}>
          <NumberInput min={1} value={v.quantity} onChange={(q) => setV({ ...v, quantity: q ?? 1000 })} />
        </Field>
        <Field label="Precio pagado">
          <NumberInput allowEmpty min={0} value={v.price} onChange={(price) => setV({ ...v, price })} />
        </Field>
        <Field label="Proveedor" className="col-span-2">
          <Input value={v.supplier} onChange={(e) => setV({ ...v, supplier: e.target.value })} placeholder="Mercado Libre, distribuidor…" />
        </Field>
        <Field label="Notas" className="col-span-2">
          <Textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </Field>
        <div className="col-span-2">
          <Checkbox label="En stock (cuenta para el costo promedio)" checked={v.in_stock} onChange={(in_stock) => setV({ ...v, in_stock })} />
        </div>
        <div className="col-span-2">
          <ErrorMessage error={save.error} />
        </div>
      </div>
    </Modal>
  );
}

// Impresoras ----------------------------------------------------------------------------------

function PrintersTab() {
  const business = useBusiness();
  const printers = useTable('printers');
  const costs = useView('printer_hourly_costs');
  const settings = useSettings();
  const [editing, setEditing] = useState<Tables<'printers'> | 'new' | null>(null);
  const costOf = new Map((costs.data ?? []).map((c) => [c.printer_id, c]));
  const money = (v: number | null | undefined) => formatMoney(v, business);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Precio del kWh: <span className="font-medium text-ink">{money(settings.data?.kwh_price ?? 0)}</span> (se cambia en Configuración → Parámetros).
        </p>
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" />
          Nueva impresora
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {printers.data?.map((p) => {
          const c = costOf.get(p.id);
          return (
            <Card key={p.id} className={clsx('p-5', !p.active && 'opacity-60')}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="flex items-center gap-2 font-semibold">
                    {p.name}
                    {p.is_default && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                        <Star className="size-3" />
                        Por defecto
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted">{p.technology === 'resin' ? 'Resina' : 'FDM'}</p>
                </div>
                <EditButton label={`Editar ${p.name}`} onClick={() => setEditing(p)} />
              </div>
              <p className="mt-3 font-display text-[1.65rem] leading-tight font-bold tabular-nums">
                {money(c?.hourly_cost)}
                <span className="font-sans text-sm font-normal text-muted"> / hora</span>
              </p>
              {c?.is_overridden ? (
                <p className="mt-1 text-xs text-warning">Valor fijo cargado a mano. Completá los datos y desactivalo para que se calcule.</p>
              ) : (
                <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-raised px-3 py-2 text-xs">
                  <div>
                    <dt className="text-muted">Amortización</dt>
                    <dd className="tabular-nums">{money(c?.amortization_per_hour)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Energía</dt>
                    <dd className="tabular-nums">{money(c?.energy_per_hour)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Mantenimiento</dt>
                    <dd className="tabular-nums">{money(c?.maintenance_per_hour)}</dd>
                  </div>
                </dl>
              )}
            </Card>
          );
        })}
      </div>
      {editing && <PrinterForm printer={editing === 'new' ? null : editing} kwhPrice={settings.data?.kwh_price ?? 0} onClose={() => setEditing(null)} />}
    </>
  );
}

function PrinterForm({ printer, kwhPrice, onClose }: { printer: Tables<'printers'> | null; kwhPrice: number; onClose: () => void }) {
  const business = useBusiness();
  const models = usePrinterModels();
  const printers = useTable('printers');
  const [v, setV] = useState({
    name: printer?.name ?? '',
    model_id: printer?.model_id ?? '',
    technology: printer?.technology ?? ('fdm' as 'fdm' | 'resin'),
    purchase_price: printer?.purchase_price ?? 0,
    lifetime_hours: printer?.lifetime_hours ?? 5000,
    power_watts: printer?.power_watts ?? 120,
    maintenance_per_hour: printer?.maintenance_per_hour ?? 0,
    hourly_cost_override: printer?.hourly_cost_override ?? null,
    is_default: printer?.is_default ?? !(printers.data ?? []).some((p) => p.is_default),
    active: printer?.active ?? true,
    notes: printer?.notes ?? '',
  });
  const useOverride = v.hourly_cost_override != null;
  const preview = printerHourlyCost(
    {
      purchasePrice: v.purchase_price,
      lifetimeHours: v.lifetime_hours,
      powerWatts: v.power_watts,
      maintenancePerHour: v.maintenance_per_hour,
      hourlyCostOverride: v.hourly_cost_override,
    },
    kwhPrice,
  );

  const applyModel = (id: string) => {
    const m = models.data?.find((x) => x.id === id);
    setV((prev) => ({
      ...prev,
      model_id: id,
      ...(m && {
        name: prev.name || `${m.brand} ${m.model}`,
        technology: m.technology,
        power_watts: m.power_watts,
        lifetime_hours: m.lifetime_hours,
      }),
    }));
  };

  const save = useSaveMutation(async () => {
    if (!v.name.trim()) throw new Error('Poné un nombre.');
    if (v.lifetime_hours <= 0) throw new Error('La vida útil tiene que ser mayor a 0.');
    const values = { ...v, name: v.name.trim(), model_id: v.model_id || null, notes: v.notes.trim() || null };
    if (values.is_default) {
      let others = supabase.from('printers').update({ is_default: false }).eq('business_id', business.id).eq('is_default', true);
      if (printer) others = others.neq('id', printer.id);
      const { error } = await others;
      if (error) throw new Error(friendlyError(error.message));
    }
    const api = tableApi('printers', business.id);
    if (printer) await api.update(printer.id, values);
    else await api.insert(values);
  }, onClose);

  return (
    <Modal
      open
      size="lg"
      title={printer ? `Editar ${printer.name}` : 'Nueva impresora'}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-sm">
            Costo por hora: <span className="font-semibold">{formatMoney(preview.hourlyCost, business)}</span>
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Modelo" hint="Carga valores de referencia que podés ajustar" className="sm:col-span-2">
          <Select value={v.model_id} onChange={(e) => applyModel(e.target.value)}>
            <option value="">Otro / sin plantilla</option>
            {models.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.brand} {m.model} ({m.technology === 'resin' ? 'resina' : 'FDM'}, ~{m.power_watts} W)
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nombre">
          <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Tecnología">
          <Select value={v.technology} onChange={(e) => setV({ ...v, technology: e.target.value as 'fdm' | 'resin' })}>
            <option value="fdm">FDM (filamento)</option>
            <option value="resin">Resina</option>
          </Select>
        </Field>
        <Field label="Precio de compra" hint={`Amortización: ${formatMoney(preview.amortizationPerHour, business)}/h`}>
          <NumberInput min={0} value={v.purchase_price} onChange={(x) => setV({ ...v, purchase_price: x ?? 0 })} />
        </Field>
        <Field label="Vida útil (horas)">
          <NumberInput min={1} value={v.lifetime_hours} onChange={(x) => setV({ ...v, lifetime_hours: x ?? 5000 })} />
        </Field>
        <Field label="Consumo promedio (W)" hint={`Energía: ${formatMoney(preview.energyPerHour, business)}/h con kWh a ${formatMoney(kwhPrice, business)}`}>
          <NumberInput min={0} value={v.power_watts} onChange={(x) => setV({ ...v, power_watts: x ?? 0 })} />
        </Field>
        <Field label="Mantenimiento por hora" hint="Picos, correas, PEI… prorrateado">
          <NumberInput min={0} value={v.maintenance_per_hour} onChange={(x) => setV({ ...v, maintenance_per_hour: x ?? 0 })} />
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <Checkbox
            label="Usar un costo por hora fijo en lugar de calcularlo"
            checked={useOverride}
            onChange={(on) => setV({ ...v, hourly_cost_override: on ? Math.round(preview.hourlyCost * 100) / 100 : null })}
          />
          {useOverride && (
            <NumberInput min={0} aria-label="Costo por hora fijo" value={v.hourly_cost_override} onChange={(x) => setV({ ...v, hourly_cost_override: x ?? 0 })} />
          )}
        </div>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </Field>
        <Checkbox label="Impresora por defecto" checked={v.is_default} onChange={(is_default) => setV({ ...v, is_default })} />
        <Checkbox label="Activa" checked={v.active} onChange={(active) => setV({ ...v, active })} />
        <div className="sm:col-span-2">
          <ErrorMessage error={save.error} />
        </div>
      </div>
    </Modal>
  );
}

/** Plantilla global de modelos (no pertenece a ningún negocio). */
function usePrinterModels() {
  return useQuery({
    queryKey: ['printer_models'],
    queryFn: async () => {
      const { data, error } = await supabase.from('printer_models').select('*').order('brand').order('model');
      if (error) throw error;
      return data;
    },
    staleTime: Infinity,
  });
}
