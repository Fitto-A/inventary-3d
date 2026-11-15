import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { ArrowRight, Minus, Plus, Printer, ShoppingCart } from 'lucide-react';
import { createCustomer, formatMoney, registerSale, type VariantStockRow } from '@inv3d/core';
import { CustomerField, NEW_CUSTOMER, Options, VariantPicker } from '../../components/pickers';
import { Field, NumberInput, Notice, Select, Tabs, Textarea } from '../../components/forms';
import { Button, DeleteButton, Card, EmptyState, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { today, useSaveMutation, useTable, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { ColorList, useVariantColors } from '../../components/VariantColors';
import { QuickProductionModal } from './QuickProductionModal';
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
  const colorsOf = useVariantColors();

  const [lines, setLines] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState<number | null>(null);
  const [soldOn, setSoldOn] = useState(today());
  const [customer, setCustomer] = useState({ id: '', newName: '' });
  const [channelId, setChannelId] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [notes, setNotes] = useState('');
  const [freeLine, setFreeLine] = useState<{ description: string; price: number | null } | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  /** Variante sin stock suficiente cuya producción se está registrando desde la venta. */
  const [producing, setProducing] = useState<{ variant: VariantStockRow; missing: number } | null>(null);

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
  const units = lines.reduce((s, l) => s + l.quantity, 0);
  const total = subtotal - (discount ?? 0);

  // Stock al día (no el de cuando se agregó la línea): lo que hay y lo que no está reservado para pedidos.
  const stockNow = useMemo(() => new Map((stock.data ?? []).map((v) => [v.variant_id, v])), [stock.data]);
  const onHandOf = (l: CartLine) => (l.variant ? Math.max(stockNow.get(l.variant.variant_id)?.on_hand ?? l.variant.on_hand, 0) : Infinity);
  // El stock no puede quedar en negativo: la base frena la venta, así que se avisa antes.
  const short = lines.some((l) => l.quantity > onHandOf(l));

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
          <section aria-labelledby="cart-title">
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <h2 id="cart-title" className="font-semibold">
                Lo que vendés
              </h2>
              <p className="text-xs text-muted tabular-nums">
                {units} {units === 1 ? 'unidad' : 'unidades'}
              </p>
            </div>
            <ul className="space-y-2.5">
              {lines.map((l) => {
                const onHand = onHandOf(l);
                const free = l.variant ? (stockNow.get(l.variant.variant_id)?.available ?? l.variant.available) : Infinity;
                const listPrice = l.variant?.list_price ?? 0;
                return (
                  <li
                    key={l.key}
                    className={clsx('overflow-hidden rounded-xl border bg-raised', l.quantity > onHand ? 'border-danger/50' : 'border-line')}
                  >
                    <div className="flex items-start gap-4 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{l.description}</p>
                        {l.variant && <ColorList colors={colorsOf(l.variant.variant_id)} className="mt-0.5 text-sm text-muted" />}
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                          {l.variant ? (
                            <>
                              <span className="rounded-md bg-surface px-1.5 py-0.5 font-medium tracking-wide text-ink ring-1 ring-line">
                                {l.variant.sku}
                              </span>
                              {l.quantity <= onHand && (
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  Stock {onHand}
                                  <ArrowRight className="size-3" aria-label="pasa a" />
                                  <span className="font-semibold text-ink">{onHand - l.quantity}</span>
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="rounded-md bg-accent-soft px-1.5 py-0.5 font-medium text-accent-text">Fuera del catálogo</span>
                          )}
                        </p>
                        {l.quantity > onHand ? (
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <p className="text-xs font-medium text-danger">
                              {onHand === 0 ? 'No hay stock.' : `Hay ${onHand} en stock.`} Faltan {l.quantity - onHand}.
                            </p>
                            <button
                              type="button"
                              onClick={() => l.variant && setProducing({ variant: stockNow.get(l.variant.variant_id) ?? l.variant, missing: l.quantity - onHand })}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-line transition-colors hover:bg-brand-50 hover:ring-brand-200"
                            >
                              <Printer className="size-3.5" />
                              Registrar producción
                            </button>
                          </div>
                        ) : (
                          l.quantity > free && (
                            <p className="mt-1.5 text-xs font-medium text-warning">
                              {free <= 0 ? 'Todo el stock está' : `Solo ${free} sin reservar: el resto está`} reservado para pedidos.
                            </p>
                          )
                        )}
                      </div>
                      <DeleteButton label={`Quitar ${l.description}`} className="-mr-1 p-2" onClick={() => setLines((p) => p.filter((x) => x.key !== l.key))} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 py-2.5">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <span id={`${l.key}-qty`}>Cantidad</span>
                        <div role="group" aria-labelledby={`${l.key}-qty`} className="flex items-center rounded-[10px] border border-line bg-surface">
                          <button
                            type="button"
                            aria-label="Restar"
                            disabled={l.quantity <= 1}
                            onClick={() => update(l.key, { quantity: Math.max(1, l.quantity - 1) })}
                            className="rounded-l-[10px] p-2 text-muted hover:bg-raised hover:text-ink disabled:opacity-40"
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">
                            {l.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Sumar"
                            title={l.quantity >= onHand ? 'No hay más en stock' : undefined}
                            disabled={l.quantity >= onHand}
                            onClick={() => update(l.key, { quantity: l.quantity + 1 })}
                            className="rounded-r-[10px] p-2 text-muted hover:bg-raised hover:text-ink disabled:opacity-40"
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-sm font-medium">
                        Precio
                        <span className="block w-28">
                          <NumberInput value={l.unitPrice} min={0} onChange={(v) => update(l.key, { unitPrice: v ?? 0 })} />
                        </span>
                      </label>
                      {l.variant && l.unitPrice !== listPrice && (
                        <button
                          type="button"
                          onClick={() => update(l.key, { unitPrice: listPrice })}
                          className="text-xs font-medium text-accent-text underline-offset-2 hover:underline"
                        >
                          Volver a lista ({money(listPrice)})
                        </button>
                      )}

                      <p className="ml-auto text-right">
                        <span className="sr-only">Subtotal de la línea: </span>
                        <span className="font-semibold tabular-nums">{money(l.quantity * l.unitPrice)}</span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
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
            <Button variant="outline" onClick={() => setFreeLine({ description: '', price: null })}>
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
        {short && <ErrorMessage error="Hay productos sin stock suficiente en el carrito. Registrá su producción, bajá la cantidad o quitalos para registrar la venta." />}
        <ErrorMessage error={save.error} />
        {saved !== null && <Notice>Venta #{saved} registrada.</Notice>}

        <Button className="w-full py-3" disabled={lines.length === 0 || total < 0 || short} loading={save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending ? 'Guardando…' : `Registrar venta · ${money(Math.max(total, 0))}`}
        </Button>
      </Card>

      <QuickProductionModal variant={producing?.variant ?? null} missing={producing?.missing ?? 0} onClose={() => setProducing(null)} />
    </div>
  );
}
