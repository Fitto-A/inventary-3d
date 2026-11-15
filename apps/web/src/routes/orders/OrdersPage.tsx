import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, ClipboardList, PackageCheck, Plus } from 'lucide-react';
import clsx from 'clsx';
import {
  ORDER_STATUS,
  deliverOrder,
  formatMoney,
  listOrders,
  setOrderStatus,
  type OrderStatus,
  type OrderWithItems,
  type VariantStockRow,
} from '@inv3d/core';
import { Field, Modal, Select, Tabs } from '../../components/forms';
import { Options } from '../../components/pickers';
import { ColorList, useVariantColors } from '../../components/VariantColors';
import { Button, EditButton, Card, EmptyState, ErrorMessage, PageHeader } from '../../components/ui';
import { useSaveMutation, useTable, useVariantStock } from '../../lib/data';
import { DUE_TONE_CLASS, dueLabel } from '../../lib/dates';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';
import { OrderForm } from './OrderForm';

const OPEN: OrderStatus[] = ['pending', 'in_production', 'ready'];
const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: 'bg-warning-soft text-warning',
  in_production: 'bg-info-soft text-info',
  ready: 'bg-success-soft text-success',
  delivered: 'bg-canvas text-muted',
  cancelled: 'bg-canvas text-muted',
};

export const COLUMN_DOT: Record<OrderStatus, string> = {
  pending: 'bg-warning',
  in_production: 'bg-info',
  ready: 'bg-success',
  delivered: 'bg-muted',
  cancelled: 'bg-muted',
};

const EMPTY_COLUMN: Partial<Record<OrderStatus, string>> = {
  pending: 'Ningún pedido esperando.',
  in_production: 'Nada imprimiéndose.',
  ready: 'Nada listo para entregar.',
};

/** El paso que sigue para un pedido abierto. "Listo" se entrega desde el modal de entrega. */
const NEXT_STEP: Partial<Record<OrderStatus, { label: string; to: Exclude<OrderStatus, 'delivered'> }>> = {
  pending: { label: 'A impresión', to: 'in_production' },
  in_production: { label: 'Marcar listo', to: 'ready' },
};

export function orderTotal(order: OrderWithItems, variants: Map<string, VariantStockRow>): number {
  const subtotal = order.order_items.reduce(
    (s, i) => s + i.quantity * (i.unit_price ?? (i.variant_id ? (variants.get(i.variant_id)?.list_price ?? 0) : 0)),
    0,
  );
  return subtotal - order.discount_amount;
}

export function OrdersPage() {
  const business = useBusiness();
  const orders = useQuery({ queryKey: ['orders', business.id], queryFn: () => listOrders(supabase, business.id) });
  const stock = useVariantStock();
  const variants = useMemo(() => new Map((stock.data ?? []).map((v) => [v.variant_id, v])), [stock.data]);

  const [view, setView] = useState<'open' | 'delivered' | 'cancelled'>('open');
  const [editing, setEditing] = useState<OrderWithItems | 'new' | null>(null);
  const [delivering, setDelivering] = useState<OrderWithItems | null>(null);

  const changeStatus = useSaveMutation(({ id, status }: { id: string; status: Exclude<OrderStatus, 'delivered'> }) =>
    setOrderStatus(supabase, id, status),
  );

  const list = orders.data ?? [];
  const visible = list.filter((o) => (view === 'open' ? OPEN.includes(o.status) : o.status === view));

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Encargos de clientes. Reservan stock y, al entregarlos, se convierten en venta."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nuevo pedido
          </Button>
        }
      />
      <Tabs
        value={view}
        onChange={setView}
        tabs={[
          { value: 'open', label: `Abiertos (${list.filter((o) => OPEN.includes(o.status)).length})` },
          { value: 'delivered', label: 'Entregados' },
          { value: 'cancelled', label: 'Cancelados' },
        ]}
      />
      <ErrorMessage error={orders.error ?? changeStatus.error} />

      {visible.length === 0 ? (
        <Card>
          <EmptyState icon={<ClipboardList className="size-6" />} title={view === 'open' ? 'No hay pedidos abiertos' : 'No hay pedidos'} />
        </Card>
      ) : view === 'open' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {OPEN.map((status) => {
            const column = visible.filter((o) => o.status === status);
            return (
              <div key={status} className="rounded-2xl border border-line bg-raised/70 p-3">
                <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold">
                  <span className={clsx('size-2 rounded-full', COLUMN_DOT[status])} aria-hidden />
                  {ORDER_STATUS[status].label}
                  <span className="ml-auto text-muted tabular-nums">{column.length}</span>
                </h2>
                <div className="space-y-3">
                  {column.map((o) => (
                    <OrderCard
                      key={o.id}
                      order={o}
                      inColumn
                      variants={variants}
                      onEdit={() => setEditing(o)}
                      onDeliver={() => setDelivering(o)}
                      onStatus={(s) => changeStatus.mutate({ id: o.id, status: s })}
                    />
                  ))}
                  {column.length === 0 && <p className="px-1 pb-1 text-xs text-muted">{EMPTY_COLUMN[status]}</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((o) => (
            <OrderCard key={o.id} order={o} variants={variants} onEdit={() => setEditing(o)} onStatus={(s) => changeStatus.mutate({ id: o.id, status: s })} />
          ))}
        </div>
      )}

      {editing && <OrderForm order={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {delivering && <DeliverModal order={delivering} total={orderTotal(delivering, variants)} onClose={() => setDelivering(null)} />}
    </>
  );
}

const DELIVER = '__deliver';

function OrderCard({
  order,
  variants,
  inColumn,
  onEdit,
  onDeliver,
  onStatus,
}: {
  order: OrderWithItems;
  variants: Map<string, VariantStockRow>;
  /** En el tablero de abiertos la columna ya dice el estado. */
  inColumn?: boolean;
  onEdit: () => void;
  onDeliver?: () => void;
  onStatus: (s: Exclude<OrderStatus, 'delivered'>) => void;
}) {
  const business = useBusiness();
  const colorsOf = useVariantColors();
  const open = OPEN.includes(order.status);
  const due = open && order.due_on ? dueLabel(order.due_on) : null;
  const next = NEXT_STEP[order.status];
  const canDeliver = Boolean(onDeliver && open);

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            <span className="text-accent-text">#{order.number}</span> {order.customers?.name ?? 'Sin cliente'}
          </p>
          <p className="text-xs text-muted">Pedido el {formatDay(order.ordered_on, business.locale)}</p>
        </div>
        <div className="-mt-1 -mr-1 flex shrink-0 items-center gap-1">
          {!inColumn && (
            <span className={clsx('rounded-full px-2 py-0.5 text-xs font-semibold', STATUS_STYLE[order.status])}>{ORDER_STATUS[order.status].label}</span>
          )}
          {order.status !== 'delivered' && (
            <EditButton label={`Editar pedido #${order.number}`} onClick={onEdit} />
          )}
        </div>
      </div>

      {order.due_on && (
        <p
          className={clsx(
            'mt-2 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold',
            due && due.tone !== 'later' ? `px-2 py-0.5 ${DUE_TONE_CLASS[due.tone]}` : 'text-muted',
          )}
        >
          <CalendarClock className="size-3.5" />
          Entrega {formatDay(order.due_on, business.locale)}
          {due && due.tone !== 'later' && `, ${due.text.toLowerCase()}`}
        </p>
      )}

      <ul className="mt-3 space-y-1 text-sm">
        {order.order_items.map((i) => {
          const v = i.variant_id ? variants.get(i.variant_id) : undefined;
          return (
            <li key={i.id} className="flex justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="font-semibold tabular-nums">{i.quantity}×</span>
                <ColorList colors={colorsOf(i.variant_id)} compact />
                <span className="truncate">{v ? v.product_name : i.description}</span>
              </span>
              {open && v && v.to_print > 0 && (
                <span className="shrink-0 rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-700">imprimir {v.to_print}</span>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
        Total <span className="font-semibold text-ink tabular-nums">{formatMoney(orderTotal(order, variants), business)}</span>
        {order.deposit_amount > 0 && `, seña ${formatMoney(order.deposit_amount, business)}`}
      </p>
      {order.notes && <p className="mt-1 text-xs text-muted">{order.notes}</p>}

      {order.status !== 'delivered' && (
        <div className="mt-3 flex items-center gap-2">
          {next ? (
            <Button variant="secondary" className="min-w-0 flex-1 px-3 py-1.5" onClick={() => onStatus(next.to)}>
              <ArrowRight className="size-4 shrink-0" />
              <span className="truncate">{next.label}</span>
            </Button>
          ) : canDeliver ? (
            <Button className="min-w-0 flex-1 px-3 py-1.5" onClick={onDeliver}>
              <PackageCheck className="size-4" />
              Entregar y cobrar
            </Button>
          ) : (
            <span className="flex-1" />
          )}
          <Select
            aria-label="Mover a otro estado"
            className="w-32! shrink-0 py-1.5 text-xs"
            value={order.status}
            onChange={(e) => {
              if (e.target.value === DELIVER) onDeliver?.();
              else onStatus(e.target.value as Exclude<OrderStatus, 'delivered'>);
            }}
          >
            {(['pending', 'in_production', 'ready', 'cancelled'] as const).map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS[s].label}
              </option>
            ))}
            {canDeliver && <option value={DELIVER}>Entregar…</option>}
          </Select>
        </div>
      )}
    </Card>
  );
}


function DeliverModal({ order, total, onClose }: { order: OrderWithItems; total: number; onClose: () => void }) {
  const business = useBusiness();
  const payments = useTable('payment_methods', 'sort_order');
  const channels = useTable('sales_channels', 'sort_order');
  const locations = useTable('locations');
  const [paymentId, setPaymentId] = useState('');
  const [channelId, setChannelId] = useState(() => channels.data?.find((c) => c.name.toLowerCase() === 'encargo')?.id ?? '');
  const [locationId, setLocationId] = useState('');

  const deliver = useSaveMutation(
    () =>
      deliverOrder(supabase, order.id, {
        paymentMethodId: paymentId || undefined,
        channelId: channelId || undefined,
        locationId: locationId || undefined,
      }),
    onClose,
  );

  return (
    <Modal
      open
      title={`Entregar pedido #${order.number}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={deliver.isPending} onClick={() => deliver.mutate(undefined)}>
            Registrar venta y entregar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Se crea una venta por {formatMoney(total, business)} con los ítems del pedido y se descuenta el stock.
          {order.deposit_amount > 0 && ` Ya dejó una seña de ${formatMoney(order.deposit_amount, business)}: resta cobrar ${formatMoney(total - order.deposit_amount, business)}.`}
        </p>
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
        <Field label="Sale de">
          <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <Options items={locations.data} empty="Ubicación habitual de cada variante" />
          </Select>
        </Field>
        <ErrorMessage error={deliver.error} />
      </div>
    </Modal>
  );
}
