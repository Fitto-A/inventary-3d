import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AtSign, Mail, Pencil, Phone, Plus, Search, Users } from 'lucide-react';
import { ORDER_STATUS, formatMoney, normalizeText, type Database } from '@inv3d/core';
import { Field, Modal, TableShell, Td, Textarea, Th } from '../../components/forms';
import { Button, Card, EmptyState, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { friendlyError, tableApi, useSaveMutation, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';

type CustomerRow = Database['public']['Views']['customer_summary']['Row'];

export function CustomersPage() {
  const business = useBusiness();
  const customers = useView('customer_summary');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<CustomerRow | 'new' | null>(null);
  const [viewing, setViewing] = useState<CustomerRow | null>(null);

  const rows = (customers.data ?? [])
    .filter((c) => !search || normalizeText(`${c.name} ${c.phone ?? ''} ${c.instagram ?? ''} ${c.email ?? ''}`).includes(normalizeText(search)))
    .sort((a, b) => (b.total_spent ?? 0) - (a.total_spent ?? 0) || (a.name ?? '').localeCompare(b.name ?? ''));

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Quién te compra, cuánto y cuándo fue la última vez."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nuevo cliente
          </Button>
        }
      />
      <div className="relative mb-4 w-full sm:w-72">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input placeholder="Buscar por nombre o contacto" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <ErrorMessage error={customers.error} />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Users className="size-6" />} title={customers.data?.length ? 'Sin resultados' : 'Todavía no hay clientes'}>
            Se crean al cargar una venta o un pedido, o desde acá.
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
              <tr key={c.customer_id} className="cursor-pointer hover:bg-canvas/60" onClick={() => setViewing(c)}>
                <Td className="font-medium">{c.name}</Td>
                <Td className="text-muted">
                  <span className="flex flex-wrap gap-x-3 text-xs">
                    {c.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="size-3" />
                        {c.phone}
                      </span>
                    )}
                    {c.instagram && (
                      <span className="inline-flex items-center gap-1">
                        <AtSign className="size-3" />
                        {c.instagram}
                      </span>
                    )}
                    {c.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="size-3" />
                        {c.email}
                      </span>
                    )}
                    {!c.phone && !c.instagram && !c.email && '—'}
                  </span>
                </Td>
                <Td align="right">{c.purchases}</Td>
                <Td align="right" className="font-semibold">
                  {formatMoney(c.total_spent, business)}
                </Td>
                <Td className="text-muted">{formatDay(c.last_purchase_on, business.locale)}</Td>
                <Td align="right">{c.open_orders || '—'}</Td>
                <Td align="right">
                  <Button
                    variant="ghost"
                    className="px-2 py-1"
                    aria-label="Editar"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(c);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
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
              className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => window.confirm(`¿Borrar a ${customer.name}?`) && remove.mutate(undefined)}
            >
              Borrar
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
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

  return (
    <Modal open size="lg" title={customer.name ?? 'Cliente'} onClose={onClose}>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-canvas px-3 py-2">
          <p className="text-xs text-muted">Compras</p>
          <p className="text-lg font-semibold">{customer.purchases}</p>
        </div>
        <div className="rounded-lg bg-canvas px-3 py-2">
          <p className="text-xs text-muted">Total</p>
          <p className="text-lg font-semibold">{formatMoney(customer.total_spent, business)}</p>
        </div>
        <div className="rounded-lg bg-canvas px-3 py-2">
          <p className="text-xs text-muted">Ticket promedio</p>
          <p className="text-lg font-semibold">
            {customer.purchases ? formatMoney((customer.total_spent ?? 0) / customer.purchases, business) : '—'}
          </p>
        </div>
      </div>
      {customer.notes && <p className="mb-4 text-sm text-muted">{customer.notes}</p>}

      <h3 className="mb-2 text-sm font-semibold">Ventas</h3>
      <ul className="mb-5 divide-y divide-line rounded-lg ring-1 ring-line">
        {history.data?.sales.length === 0 && <li className="px-3 py-2 text-sm text-muted">Sin ventas.</li>}
        {history.data?.sales.map((s) => (
          <li key={s.id} className="flex justify-between gap-3 px-3 py-2 text-sm">
            <span className={s.status === 'voided' ? 'text-muted line-through' : undefined}>
              #{s.number} · {formatDay(s.sold_on, business.locale)}
              <span className="block text-xs text-muted">{s.sale_items.map((i) => `${i.quantity}× ${i.description}`).join(', ')}</span>
            </span>
            <span className="font-medium tabular-nums">{formatMoney(s.total, business)}</span>
          </li>
        ))}
      </ul>

      <h3 className="mb-2 text-sm font-semibold">Pedidos</h3>
      <ul className="divide-y divide-line rounded-lg ring-1 ring-line">
        {history.data?.orders.length === 0 && <li className="px-3 py-2 text-sm text-muted">Sin pedidos.</li>}
        {history.data?.orders.map((o) => (
          <li key={o.id} className="flex justify-between px-3 py-2 text-sm">
            <span>
              #{o.number} · {formatDay(o.ordered_on, business.locale)}
            </span>
            <span className="text-muted">{ORDER_STATUS[o.status].label}</span>
          </li>
        ))}
      </ul>
      <ErrorMessage error={history.error} />
    </Modal>
  );
}
