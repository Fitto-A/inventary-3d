import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { createCustomer, formatMoney, saveOrder, type OrderWithItems } from '@inv3d/core';
import { Field, Modal, NumberInput, Textarea } from '../../components/forms';
import { CustomerField, NEW_CUSTOMER, VariantOrCombinationPicker } from '../../components/pickers';
import { Button, ErrorMessage, Input } from '../../components/ui';
import { today, useSaveMutation, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

interface Line {
  key: string;
  variant_id: string | null;
  /** Combinación de colores que todavía no existe: se crea al guardar. */
  combo?: { product_id: string; color_ids: string[] };
  label: string;
  description: string;
  quantity: number;
  unit_price: number | null;
  list_price: number;
}

let seq = 0;

const isCatalog = (l: Line) => !!(l.variant_id || l.combo);

export function OrderForm({ order, onClose }: { order: OrderWithItems | null; onClose: () => void }) {
  const business = useBusiness();
  const stock = useVariantStock();
  const variantOf = (id: string | null) => (id ? stock.data?.find((v) => v.variant_id === id) : undefined);

  const [customer, setCustomer] = useState({ id: order?.customer_id ?? '', newName: '' });
  const [orderedOn, setOrderedOn] = useState(order?.ordered_on ?? today());
  const [dueOn, setDueOn] = useState(order?.due_on ?? '');
  const [deposit, setDeposit] = useState<number | null>(order?.deposit_amount || null);
  const [discount, setDiscount] = useState<number | null>(order?.discount_amount || null);
  const [notes, setNotes] = useState(order?.notes ?? '');
  const [lines, setLines] = useState<Line[]>(() =>
    (order?.order_items ?? []).map((i) => {
      const v = variantOf(i.variant_id);
      return {
        key: `o${++seq}`,
        variant_id: i.variant_id,
        label: v ? `${v.product_name}${v.colors ? ` (${v.colors})` : ''}` : (i.description ?? ''),
        description: i.description ?? '',
        quantity: i.quantity,
        unit_price: i.unit_price,
        list_price: v?.list_price ?? 0,
      };
    }),
  );

  const total = lines.reduce((s, l) => s + l.quantity * (l.unit_price ?? l.list_price), 0) - (discount ?? 0);
  const patch = (key: string, p: Partial<Line>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)));

  const save = useSaveMutation(async () => {
    let customerId: string | null = customer.id || null;
    if (customer.id === NEW_CUSTOMER) customerId = customer.newName.trim() ? await createCustomer(supabase, business.id, customer.newName) : null;
    if (lines.some((l) => !isCatalog(l) && !l.description.trim())) throw new Error('Las líneas libres necesitan una descripción.');
    return saveOrder(
      supabase,
      business.id,
      {
        customer_id: customerId,
        ordered_on: orderedOn,
        due_on: dueOn || null,
        deposit_amount: deposit ?? 0,
        discount_amount: discount ?? 0,
        notes: notes.trim() || null,
        items: lines.map((l) => ({
          variant_id: l.variant_id,
          ...l.combo,
          description: isCatalog(l) ? null : l.description.trim(),
          quantity: l.quantity,
          unit_price: l.unit_price,
        })),
      },
      order?.id,
    );
  }, onClose);

  return (
    <Modal
      open
      size="lg"
      title={order ? `Pedido #${order.number}` : 'Nuevo pedido'}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-sm text-muted">
            Total estimado <span className="font-semibold text-ink">{formatMoney(total, business)}</span>
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={lines.length === 0 || save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar pedido
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Cliente" className="sm:col-span-3">
            <CustomerField value={customer.id} newName={customer.newName} onChange={(id, newName) => setCustomer({ id, newName })} />
          </Field>
          <Field label="Fecha del pedido">
            <Input type="date" value={orderedOn} onChange={(e) => setOrderedOn(e.target.value)} />
          </Field>
          <Field label="Entregar el">
            <Input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
          </Field>
          <Field label="Seña">
            <NumberInput allowEmpty min={0} placeholder="0" value={deposit} onChange={setDeposit} />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Productos</p>
          <VariantOrCombinationPicker
            onPick={(v) =>
              setLines((prev) => [
                ...prev,
                {
                  key: `o${++seq}`,
                  variant_id: v.variant_id,
                  combo: v.variant_id ? undefined : { product_id: v.product_id, color_ids: v.color_ids },
                  label: `${v.product_name}${v.colors ? ` (${v.colors})` : ''}`,
                  description: '',
                  quantity: 1,
                  unit_price: null,
                  list_price: v.list_price ?? 0,
                },
              ])
            }
          />
          <ul className="mt-3 divide-y divide-line">
            {lines.map((l) => (
              <li key={l.key} className="flex flex-wrap items-center gap-2 py-2">
                {isCatalog(l) ? (
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {l.label}
                    {l.combo && <span className="ml-2 text-xs font-medium text-brand-700">nueva</span>}
                  </span>
                ) : (
                  <Input
                    className="min-w-40 flex-1"
                    placeholder="Descripción (no está en el catálogo)"
                    value={l.description}
                    onChange={(e) => patch(l.key, { description: e.target.value })}
                  />
                )}
                <div className="w-20">
                  <NumberInput aria-label="Cantidad" min={1} step={1} value={l.quantity} onChange={(v) => patch(l.key, { quantity: Math.max(1, Math.round(v ?? 1)) })} />
                </div>
                <div className="w-32">
                  <NumberInput
                    aria-label="Precio unitario"
                    allowEmpty
                    min={0}
                    placeholder={isCatalog(l) ? `Lista ${l.list_price}` : 'Precio'}
                    value={l.unit_price}
                    onChange={(v) => patch(l.key, { unit_price: v })}
                  />
                </div>
                <Button variant="ghost" className="px-2" aria-label="Quitar" onClick={() => setLines((p) => p.filter((x) => x.key !== l.key))}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            className="mt-1"
            onClick={() =>
              setLines((p) => [...p, { key: `o${++seq}`, variant_id: null, label: '', description: '', quantity: 1, unit_price: null, list_price: 0 }])
            }
          >
            <Plus className="size-4" />
            Línea libre
          </Button>
          <p className="mt-1 text-xs text-muted">Si dejás el precio vacío se cobra el precio de lista al momento de entregar.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Descuento">
            <NumberInput allowEmpty min={0} placeholder="0" value={discount} onChange={setDiscount} />
          </Field>
          <Field label="Notas" className="sm:col-span-2">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <ErrorMessage error={save.error} />
      </div>
    </Modal>
  );
}
