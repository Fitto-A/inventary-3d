import { useState } from 'react';
import { Plus } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatNumber, type Tables } from '@inv3d/core';
import { ListEditor } from '../../components/ListEditor';
import { Checkbox, Field, Modal, NumberInput, Select, TableShell, Tabs, Td, Textarea, Th } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, EditButton, Card, CardHeader, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { tableApi, today, useSaveMutation, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { formatDay } from '../sell/SalesHistory';
import { PrintersTab } from './PrintersTab';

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
