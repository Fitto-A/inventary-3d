import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AtSign, Mail, MessageCircle, Plus, Users } from 'lucide-react';
import clsx from 'clsx';
import { ORDER_STATUS, formatMoney, normalizeText, type Database } from '@inv3d/core';
import { Field, Modal, TableShell, Td, Textarea, Th, useConfirm } from '../../components/forms';
import { Button, EditButton, Card, EmptyState, ErrorMessage, FilterChip, Input, PageHeader, SearchInput } from '../../components/ui';
import { friendlyError, tableApi, useSaveMutation, useView } from '../../lib/data';
import { daysAgo, sinceLabel } from '../../lib/dates';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { COLUMN_DOT } from '../orders/OrdersPage';
import { formatDay } from '../sell/SalesHistory';

type CustomerRow = Database['public']['Views']['customer_summary']['Row'];
type Quick = 'all' | 'open' | 'dormant';

/** Compraron alguna vez pero no en los últimos 90 días: para volver a escribirles. */
const DORMANT_DAYS = 90;

export function CustomersPage() {
  const business = useBusiness();
  const customers = useView('customer_summary');
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState<Quick>('all');
  const [editing, setEditing] = useState<CustomerRow | 'new' | null>(null);
  const [viewing, setViewing] = useState<CustomerRow | null>(null);

  const cutoff = daysAgo(DORMANT_DAYS);
  const isDormant = (c: CustomerRow) => !!c.last_purchase_on && c.last_purchase_on < cutoff;
  const base = (customers.data ?? [])
    .filter((c) => !search || normalizeText(`${c.name} ${c.phone ?? ''} ${c.instagram ?? ''} ${c.email ?? ''}`).includes(normalizeText(search)))
    .sort((a, b) => (b.total_spent ?? 0) - (a.total_spent ?? 0) || (a.name ?? '').localeCompare(b.name ?? ''));
  const matches: Record<Quick, (c: CustomerRow) => boolean> = {
    all: () => true,
    open: (c) => (c.open_orders ?? 0) > 0,
    dormant: isDormant,
  };
  const count = (q: Quick) => base.filter(matches[q]).length;
  const rows = base.filter(matches[quick]);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Quién te compra, cuánto y cuándo fue la última vez. Tocá un cliente para ver su historial."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nuevo cliente
          </Button>
        }
      />
      <div className="mb-3">
        <SearchInput placeholder="Buscar por nombre o contacto" value={search} onChange={setSearch} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip active={quick === 'all'} onClick={() => setQuick('all')} count={base.length}>
          Todos
        </FilterChip>
        <FilterChip active={quick === 'open'} onClick={() => setQuick('open')} count={count('open')} tone="warning">
          Con pedidos abiertos
        </FilterChip>
        <FilterChip active={quick === 'dormant'} onClick={() => setQuick('dormant')} count={count('dormant')}>
          Sin comprar hace 3 meses
        </FilterChip>
      </div>
      <ErrorMessage error={customers.error} />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Users className="size-6" />} title={customers.data?.length ? 'Ningún cliente coincide' : 'Todavía no hay clientes'}>
            {customers.data?.length ? 'Probá con otra búsqueda o sacá el filtro.' : 'Se crean al cargar una venta o un pedido, o desde acá.'}
          </EmptyState>
        ) : (
          <TableShell
            head={
              <>
                <Th>Cliente</Th>
                <Th>Contacto</Th>
                <Th align="right">Compras</Th>
                <Th align="right">Total</Th>
                <Th>Última compra</Th>
                <Th align="right">Pedidos abiertos</Th>
                <Th />
              </>
            }
          >
            {rows.map((c) => (
              <tr key={c.customer_id} className="cursor-pointer hover:bg-raised" onClick={() => setViewing(c)}>
                <Td className="font-semibold">{c.name}</Td>
                <Td>
                  <ContactLinks customer={c} />
                </Td>
                <Td align="right">{c.purchases}</Td>
                <Td align="right" className="font-semibold">
                  {formatMoney(c.total_spent, business)}
                </Td>
                <Td className={isDormant(c) ? 'font-medium text-warning' : 'text-muted'}>
                  <span title={formatDay(c.last_purchase_on, business.locale)}>{c.last_purchase_on ? sinceLabel(c.last_purchase_on) : '—'}</span>
                </Td>
                <Td align="right">
                  {c.open_orders ? (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">{c.open_orders}</span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                <Td align="right">
                  <EditButton
                    label={`Editar ${c.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(c);
                    }}
                  />
                </Td>
              </tr>
            ))}
          </TableShell>
        )}
      </Card>

      {editing && <CustomerForm customer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {viewing && <CustomerDetail customer={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** Teléfono, Instagram y email como enlaces para escribirle al cliente. */
function ContactLinks({ customer: c }: { customer: CustomerRow }) {
  const digits = c.phone?.replace(/\D/g, '') ?? '';
  const handle = c.instagram?.replace(/^@/, '').trim() ?? '';
  const links: { href: string; icon: ReactNode; text: string; title: string }[] = [];
  if (c.phone) links.push({ href: `https://wa.me/${digits}`, icon: <MessageCircle className="size-3.5" />, text: c.phone, title: 'Escribir por WhatsApp' });
  if (handle) links.push({ href: `https://instagram.com/${encodeURIComponent(handle)}`, icon: <AtSign className="size-3.5" />, text: handle, title: 'Abrir Instagram' });
  if (c.email) links.push({ href: `mailto:${c.email}`, icon: <Mail className="size-3.5" />, text: c.email, title: 'Mandar un email' });
  if (links.length === 0) return <span className="text-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {links.map((l) => (
        <a
          key={l.href}
          href={l.href}
          target="_blank"
          rel="noreferrer"
          title={l.title}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-ink ring-1 ring-line hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200"
        >
          {l.icon}
          {l.text}
        </a>
      ))}
    </span>
  );
}

function CustomerForm({ customer, onClose }: { customer: CustomerRow | null; onClose: () => void }) {
  const business = useBusiness();
  const [v, setV] = useState({
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    email: customer?.email ?? '',
    instagram: customer?.instagram ?? '',
    notes: customer?.notes ?? '',
  });
  const canDelete = business.role === 'owner' || business.role === 'admin';
  const api = tableApi('customers', business.id);

  const save = useSaveMutation(async () => {
    if (!v.name.trim()) throw new Error('Poné el nombre.');
    const values = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() || null])) as typeof v;
    if (customer) await api.update(customer.customer_id!, values);
    else await api.insert(values);
  }, onClose);
  const remove = useSaveMutation(() => api.remove(customer!.customer_id!), onClose);
  const { confirm, dialog } = useConfirm();

  return (
    <Modal
      open
      title={customer ? `Editar ${customer.name}` : 'Nuevo cliente'}
      onClose={onClose}
      footer={
        <>
          {customer && canDelete && (
            <Button
              variant="ghost"
              className="mr-auto text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() =>
                confirm({
                  title: `¿Borrar a ${customer.name}?`,
                  onConfirm: () => remove.mutate(undefined),
                })
              }
            >
              Borrar
            </Button>
          )}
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
        <Field label="Nombre" className="sm:col-span-2">
          <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Teléfono / WhatsApp">
          <Input type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
        </Field>
        <Field label="Instagram">
          <Input value={v.instagram} onChange={(e) => setV({ ...v, instagram: e.target.value })} placeholder="@usuario" />
        </Field>
        <Field label="Email" className="sm:col-span-2">
          <Input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <ErrorMessage error={save.error ?? (remove.error ? new Error(friendlyError((remove.error as Error).message)) : null)} />
        </div>
      </div>
      {dialog}
    </Modal>
  );
}

function CustomerDetail({ customer, onClose }: { customer: CustomerRow; onClose: () => void }) {
  const business = useBusiness();
  const history = useQuery({
    queryKey: ['customer_history', customer.customer_id],
    queryFn: async () => {
      const [sales, orders] = await Promise.all([
        supabase
          .from('sales')
          .select('id, number, sold_on, total, status, sale_items (quantity, description)')
          .eq('customer_id', customer.customer_id!)
          .order('sold_on', { ascending: false }),
        supabase.from('orders').select('id, number, ordered_on, status').eq('customer_id', customer.customer_id!).order('ordered_on', { ascending: false }),
      ]);
      if (sales.error) throw sales.error;
      if (orders.error) throw orders.error;
      return { sales: sales.data, orders: orders.data };
    },
  });

  const figures = [
    { label: 'Compras', value: String(customer.purchases ?? 0) },
    { label: 'Total', value: formatMoney(customer.total_spent, business) },
    { label: 'Ticket promedio', value: customer.purchases ? formatMoney((customer.total_spent ?? 0) / customer.purchases, business) : '—' },
  ];

  return (
    <Modal open size="lg" title={customer.name ?? 'Cliente'} onClose={onClose}>
      <div className="mb-4">
        <ContactLinks customer={customer} />
      </div>
      <div className="mb-5 grid grid-cols-3 divide-x divide-line rounded-xl bg-raised ring-1 ring-line">
        {figures.map((f) => (
          <div key={f.label} className="min-w-0 px-4 py-3">
            <p className="text-xs text-muted">{f.label}</p>
            <p className="truncate font-display text-xl font-bold tabular-nums">{f.value}</p>
          </div>
        ))}
      </div>
      {customer.notes && <p className="mb-4 rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted">{customer.notes}</p>}

      <h3 className="mb-2 text-sm font-semibold">Pedidos</h3>
      <ul className="mb-5 divide-y divide-line rounded-xl ring-1 ring-line">
        {history.data?.orders.length === 0 && <li className="px-3 py-2.5 text-sm text-muted">Sin pedidos.</li>}
        {history.data?.orders.map((o) => (
          <li key={o.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
            <span>
              <span className="font-semibold">#{o.number}</span> <span className="text-muted">{formatDay(o.ordered_on, business.locale)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <span className={clsx('size-2 rounded-full', COLUMN_DOT[o.status])} aria-hidden />
              {ORDER_STATUS[o.status].label}
            </span>
          </li>
        ))}
      </ul>

      <h3 className="mb-2 text-sm font-semibold">Ventas</h3>
      <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
        {history.data?.sales.length === 0 && <li className="px-3 py-2.5 text-sm text-muted">Sin ventas.</li>}
        {history.data?.sales.map((s) => (
          <li key={s.id} className="flex justify-between gap-3 px-3 py-2.5 text-sm">
            <span className={s.status === 'voided' ? 'text-muted line-through' : undefined}>
              <span className="font-semibold">#{s.number}</span> <span className="text-muted">{formatDay(s.sold_on, business.locale)}</span>
              <span className="block text-xs text-muted">{s.sale_items.map((i) => `${i.quantity}× ${i.description}`).join(', ')}</span>
            </span>
            <span className="font-semibold tabular-nums">{formatMoney(s.total, business)}</span>
          </li>
        ))}
      </ul>
      <ErrorMessage error={history.error} />
    </Modal>
  );
}
