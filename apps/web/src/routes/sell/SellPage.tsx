import { useMemo, useState } from 'react';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { createCustomer, formatMoney, registerSale, type VariantStockRow } from '@inv3d/core';
import { CustomerField, NEW_CUSTOMER, Options, VariantPicker } from '../../components/pickers';
import { Field, NumberInput, Notice, Select, Tabs, Textarea } from '../../components/forms';
import { Button, Card, EmptyState, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { today, useSaveMutation, useTable, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { SalesHistory } from './SalesHistory';

interface CartLine {
  key: string;
  variant: VariantStockRow | null;
  description: string;
  quantity: number;
  unitPrice: number;
}

let lineSeq = 0;

export function SellPage() {
  const [tab, setTab] = useState<'new' | 'history'>('new');
  return (
    <>
      <PageHeader title="Vender" description="Cargá una venta: el stock se descuenta solo y el costo queda guardado." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'new', label: 'Nueva venta' },
          { value: 'history', label: 'Ventas' },
        ]}
      />
      {tab === 'new' ? <NewSale onSaved={() => undefined} /> : <SalesHistory />}
    </>
  );
}

function NewSale({ onSaved }: { onSaved: () => void }) {
  const business = useBusiness();
  const money = (v: number) => formatMoney(v, business);
  const channels = useTable('sales_channels', 'sort_order');
  const payments = useTable('payment_methods', 'sort_order');
  const stock = useVariantStock();

  const [lines, setLines] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState<number | null>(null);
  const [soldOn, setSoldOn] = useState(today());
  const [customer, setCustomer] = useState({ id: '', newName: '' });
  const [channelId, setChannelId] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [notes, setNotes] = useState('');
  const [freeLine, setFreeLine] = useState<{ description: string; price: number | null } | null>(null);
  const [saved, setSaved] = useState<number | null>(null);

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
  const total = subtotal - (discount ?? 0);

  const available = useMemo(() => new Map((stock.data ?? []).map((v) => [v.variant_id, v.available])), [stock.data]);

  const addVariant = (v: VariantStockRow) => {
    setSaved(null);
    setLines((prev) => {
      const existing = prev.find((l) => l.variant?.variant_id === v.variant_id);
      if (existing) return prev.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { key: `l${++lineSeq}`, variant: v, description: v.product_name, quantity: 1, unitPrice: v.list_price ?? 0 }];
    });
  };

  const update = (key: string, patch: Partial<CartLine>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const save = useSaveMutation(
    async () => {
      let customerId = customer.id || undefined;
      if (customer.id === NEW_CUSTOMER) {
        customerId = customer.newName.trim() ? await createCustomer(supabase, business.id, customer.newName) : undefined;
      }
      return registerSale(supabase, business.id, {
        sold_on: soldOn,
        customer_id: customerId,
        channel_id: channelId || undefined,
        payment_method_id: paymentId || undefined,
        discount_amount: discount ?? 0,
        notes: notes.trim() || undefined,
        items: lines.map((l) =>
          l.variant
            ? { variant_id: l.variant.variant_id, quantity: l.quantity, unit_price: l.unitPrice }
            : { description: l.description, quantity: l.quantity, unit_price: l.unitPrice },
        ),
      });
    },
    (result) => {
      setSaved(result.number);
      setLines([]);
      setDiscount(null);
      setNotes('');
      setCustomer({ id: '', newName: '' });
      onSaved();
    },
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <Card className="p-5">
        <div className="mb-4">
          <VariantPicker onPick={addVariant} autoFocus />
        </div>

        {lines.length === 0 ? (
          <EmptyState icon={<ShoppingCart className="size-6" />} title="El carrito está vacío">
            Buscá un producto arriba y apretá Enter para agregarlo.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((l) => {
              const left = l.variant ? (available.get(l.variant.variant_id) ?? 0) : null;
              return (
                <li key={l.key} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.description}</p>
                    <p className="truncate text-xs text-muted">
                      {l.variant ? `${l.variant.sku}${l.variant.colors ? ` · ${l.variant.colors}` : ''}` : 'Línea libre'}
                    </p>
                    {left !== null && l.quantity > left && (
                      <p className="text-xs font-medium text-amber-600">
                        {left <= 0 ? 'No hay stock disponible' : `Quedan ${left} disponibles`}: el stock va a quedar en negativo.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" className="px-2" aria-label="Restar" onClick={() => update(l.key, { quantity: Math.max(1, l.quantity - 1) })}>
                      <Minus className="size-4" />
                    </Button>
                    <span className="w-8 text-center text-sm font-semibold tabular-nums">{l.quantity}</span>
                    <Button variant="ghost" className="px-2" aria-label="Sumar" onClick={() => update(l.key, { quantity: l.quantity + 1 })}>
                      <Plus className="size-4" />
                    </Button>
                  </div>
                  <div className="w-28">
                    <NumberInput aria-label="Precio unitario" value={l.unitPrice} min={0} onChange={(v) => update(l.key, { unitPrice: v ?? 0 })} />
                    {l.variant && l.unitPrice !== (l.variant.list_price ?? 0) && (
                      <p className="mt-0.5 text-right text-xs text-muted">Lista {money(l.variant.list_price ?? 0)}</p>
                    )}
                  </div>
                  <p className="w-24 text-right text-sm font-semibold tabular-nums">{money(l.quantity * l.unitPrice)}</p>
                  <Button variant="ghost" className="px-2" aria-label="Quitar" onClick={() => setLines((p) => p.filter((x) => x.key !== l.key))}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 border-t border-line pt-4">
          {freeLine ? (
            <div className="flex flex-wrap items-end gap-2">
              <Input
                label="Línea libre"
                placeholder="Ej.: Llavero personalizado"
                value={freeLine.description}
                onChange={(e) => setFreeLine({ ...freeLine, description: e.target.value })}
                className="min-w-48"
              />
              <div className="w-32">
                <NumberInput aria-label="Precio" placeholder="Precio" allowEmpty value={freeLine.price} onChange={(price) => setFreeLine({ ...freeLine, price })} />
              </div>
              <Button
                variant="secondary"
                disabled={!freeLine.description.trim() || freeLine.price == null}
                onClick={() => {
                  setLines((p) => [...p, { key: `l${++lineSeq}`, variant: null, description: freeLine.description.trim(), quantity: 1, unitPrice: freeLine.price ?? 0 }]);
                  setFreeLine(null);
                }}
              >
                Agregar
              </Button>
              <Button variant="ghost" onClick={() => setFreeLine(null)}>
                Cancelar
              </Button>
            </div>
          ) : (
            <Button variant="ghost" onClick={() => setFreeLine({ description: '', price: null })}>
              <Plus className="size-4" />
              Agregar algo que no está en el catálogo
            </Button>
          )}
        </div>
      </Card>

      <Card className="h-fit space-y-4 p-5 lg:sticky lg:top-6">
        <Field label="Fecha">
          <Input type="date" value={soldOn} onChange={(e) => setSoldOn(e.target.value)} />
        </Field>
        <Field label="Cliente">
          <CustomerField value={customer.id} newName={customer.newName} onChange={(id, newName) => setCustomer({ id, newName })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Medio de pago">
            <Select value={paymentId} onChange={(e) => setPaymentId(e.target.value)}>
              <Options items={payments.data} empty="—" />
            </Select>
          </Field>
          <Field label="Canal">
            <Select value={channelId} onChange={(e) => setChannelId(e.target.value)}>
              <Options items={channels.data} empty="—" />
            </Select>
          </Field>
        </div>
        <Field label="Notas">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <dl className="space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd className="tabular-nums">{money(subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted">Descuento / promo</dt>
            <dd className="w-32">
              <NumberInput aria-label="Descuento" allowEmpty min={0} placeholder="0" value={discount} onChange={setDiscount} />
            </dd>
          </div>
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{money(total)}</dd>
          </div>
        </dl>

        {total < 0 && <ErrorMessage error="El descuento supera el subtotal." />}
        <ErrorMessage error={save.error} />
        {saved !== null && <Notice>Venta #{saved} registrada.</Notice>}

        <Button className="w-full py-3" disabled={lines.length === 0 || total < 0 || save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending ? 'Guardando…' : `Registrar venta · ${money(Math.max(total, 0))}`}
        </Button>
      </Card>
    </div>
  );
}
