import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Receipt } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, listSales, voidSale, type SaleWithDetails } from '@inv3d/core';
import { Field, Modal, TableShell, Td, Th } from '../../components/forms';
import { Button, Card, EmptyState, ErrorMessage, Input } from '../../components/ui';
import { useSaveMutation } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

export function formatDay(iso: string | null, locale: string) {
  return iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—';
}

export function SalesHistory() {
  const business = useBusiness();
  const money = (v: number) => formatMoney(v, business);
  const sales = useQuery({ queryKey: ['sales', business.id], queryFn: () => listSales(supabase, business.id, 100) });
  const [open, setOpen] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<SaleWithDetails | null>(null);
  const [reason, setReason] = useState('');

  const doVoid = useSaveMutation(
    () => voidSale(supabase, voiding!.id, reason.trim() || undefined),
    () => {
      setVoiding(null);
      setReason('');
    },
  );

  return (
    <Card className="overflow-hidden">
      <ErrorMessage error={sales.error} />
      {sales.data?.length === 0 ? (
        <EmptyState icon={<Receipt className="size-6" />} title="Todavía no hay ventas" />
      ) : (
        <TableShell
          head={
            <>
              <Th>N°</Th>
              <Th>Fecha</Th>
              <Th>Cliente</Th>
              <Th>Pago / canal</Th>
              <Th align="right">Unidades</Th>
              <Th align="right">Descuento</Th>
              <Th align="right">Total</Th>
              <Th />
            </>
          }
        >
          {sales.data?.map((s) => {
            const voided = s.status === 'voided';
            const expanded = open === s.id;
            return (
              <Fragment key={s.id}>
                <tr className={clsx('cursor-pointer hover:bg-canvas/60', voided && 'text-muted line-through')} onClick={() => setOpen(expanded ? null : s.id)}>
                  <Td>
                    <span className="flex items-center gap-1 font-medium">
                      {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}#{s.number}
                    </span>
                  </Td>
                  <Td>{formatDay(s.sold_on, business.locale)}</Td>
                  <Td>{s.customers?.name ?? '—'}</Td>
                  <Td className="text-muted">{[s.payment_methods?.name, s.sales_channels?.name].filter(Boolean).join(' · ') || '—'}</Td>
                  <Td align="right">{s.sale_items.reduce((a, i) => a + i.quantity, 0)}</Td>
                  <Td align="right">{s.discount_amount ? money(s.discount_amount) : '—'}</Td>
                  <Td align="right" className="font-semibold">
                    {money(s.total)}
                  </Td>
                  <Td align="right">
                    {voided ? (
                      <span className="text-xs font-medium no-underline">Anulada</span>
                    ) : (
                      <Button
                        variant="ghost"
                        className="px-2 py-1 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setVoiding(s);
                        }}
                      >
                        Anular
                      </Button>
                    )}
                  </Td>
                </tr>
                {expanded && (
                  <tr className="bg-canvas/50">
                    <td colSpan={8} className="px-5 py-3">
                      <ul className="space-y-1 text-sm">
                        {s.sale_items.map((i) => (
                          <li key={i.id} className="flex justify-between gap-4">
                            <span>
                              {i.quantity} × {i.description}
                              {i.unit_price !== i.list_price && <span className="text-muted"> (lista {money(i.list_price)})</span>}
                            </span>
                            <span className="tabular-nums">
                              {money(i.line_total ?? i.quantity * i.unit_price)}
                              <span className="ml-3 text-xs text-muted">costo {money(i.quantity * i.unit_cost)}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                      {s.fee_amount > 0 && <p className="mt-2 text-xs text-muted">Comisiones: {money(s.fee_amount)}</p>}
                      {s.notes && <p className="mt-1 text-xs text-muted">Notas: {s.notes}</p>}
                      {s.void_reason && <p className="mt-1 text-xs text-muted">Motivo de anulación: {s.void_reason}</p>}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </TableShell>
      )}

      <Modal
        open={voiding !== null}
        title={`Anular venta #${voiding?.number}`}
        onClose={() => setVoiding(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoiding(null)}>
              Volver
            </Button>
            <Button className="bg-red-600 hover:bg-red-700" disabled={doVoid.isPending} onClick={() => doVoid.mutate(undefined)}>
              Anular venta
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">El stock vendido vuelve a su ubicación. La venta queda registrada como anulada.</p>
          <Field label="Motivo (opcional)">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: error de carga" />
          </Field>
          <ErrorMessage error={doVoid.error} />
        </div>
      </Modal>
    </Card>
  );
}
