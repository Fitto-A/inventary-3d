import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowDownRight, ArrowUpRight, CalendarClock, FileSpreadsheet, Plus, Printer, ShoppingCart } from 'lucide-react';
import { ORDER_STATUS, formatMoney, formatNumber, listSalesMonthly, type OrderWithItems } from '@inv3d/core';
import { Button, Card, CardHeader, EmptyState, Figure, Figures, StockBadge } from '../components/ui';
import { useWorkload } from '../lib/data';
import { DUE_TONE_CLASS, dueLabel } from '../lib/dates';
import { useBusiness } from '../lib/session';
import { supabase } from '../lib/supabase';
import { ProductForm } from './catalog/ProductForm';

function monthStart(offset = 0): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).toISOString().slice(0, 10);
}

const byDue = (a: OrderWithItems, b: OrderWithItems) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.number - b.number;

export function DashboardPage() {
  const business = useBusiness();
  const money = (v: number | null | undefined) => formatMoney(v, business);
  const work = useWorkload();
  const navigate = useNavigate();
  const [creatingProduct, setCreatingProduct] = useState(false);

  const sales = useQuery({
    queryKey: ['sales_monthly', business.id],
    queryFn: () => listSalesMonthly(supabase, business.id, monthStart(-11)),
  });

  const current = sales.data?.find((m) => m.month === monthStart());
  const previous = sales.data?.find((m) => m.month === monthStart(-1));
  const variants = work.stock.data ?? [];
  const stockValue = variants.reduce((sum, v) => sum + Math.max(v.on_hand, 0) * (v.list_price ?? 0), 0);
  const revenueDelta = previous && previous.revenue > 0 ? ((current?.revenue ?? 0) - previous.revenue) / previous.revenue : null;

  const now = new Date();
  const dateTitle = now.toLocaleDateString(business.locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const monthName = now.toLocaleDateString(business.locale, { month: 'long' });
  const queue = [...work.toPrint].sort((a, b) => b.to_print - a.to_print);
  const maxToPrint = Math.max(1, ...queue.map((v) => v.to_print));
  const ordersWaiting = new Set(work.openOrders.filter((o) => o.order_items.some((i) => queue.some((v) => v.variant_id === i.variant_id))).map((o) => o.id));
  const upcoming = [...work.openOrders].sort(byDue).slice(0, 6);

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{business.name}</p>
          <h1 className="font-display text-[2rem] leading-[1.1] font-bold first-letter:uppercase">{dateTitle}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCreatingProduct(true)}>
            <Plus className="size-4" />
            Nuevo producto
          </Button>
          <Link to="/produccion">
            <Button variant="secondary">
              <Printer className="size-4" />
              Cargar impresión
            </Button>
          </Link>
          <Link to="/vender">
            <Button>
              <ShoppingCart className="size-4" />
              Nueva venta
            </Button>
          </Link>
        </div>
      </div>

      {work.stock.data?.length === 0 && (
        <Card className="mb-6 flex flex-col gap-4 border-brand-200 bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Empezá cargando tus datos</p>
            <p className="mt-0.5 text-sm text-muted">Si venís usando la planilla, importala y en un minuto tenés todo acá.</p>
          </div>
          <Link to="/configuracion">
            <Button>
              <FileSpreadsheet className="size-4" />
              Importar planilla
            </Button>
          </Link>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Cola de impresión: lo primero que hay que resolver en el día. */}
        <section aria-labelledby="queue-title" className="print-up layer-lines relative h-fit overflow-hidden rounded-2xl border border-brand-200 bg-brand-50">
          <div className="flex flex-wrap items-end justify-between gap-4 px-6 pt-6 pb-5">
            <div>
              <h2 id="queue-title" className="font-display text-2xl leading-tight font-bold">
                Para imprimir
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {queue.length
                  ? `${queue.length} ${queue.length === 1 ? 'variante' : 'variantes'} para ${ordersWaiting.size} ${ordersWaiting.size === 1 ? 'pedido' : 'pedidos'}`
                  : 'El stock alcanza para todos los pedidos abiertos.'}
              </p>
            </div>
            <p className="font-display text-6xl leading-[0.85] font-extrabold text-brand-600 tabular-nums">
              {work.unitsToPrint}
              <span className="ml-1.5 text-xl font-bold text-brand-700">u.</span>
            </p>
          </div>

          {queue.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-muted">
              Cuando un pedido necesite más de lo que hay en stock, aparece acá.
              <div className="mt-4">
                <Link to="/stock" className="font-semibold text-brand-700 hover:underline">
                  Revisar stock
                </Link>
              </div>
            </div>
          ) : (
            <ol className="mx-3 mb-3 divide-y divide-line rounded-xl border border-brand-200 bg-surface">
              {queue.slice(0, 7).map((v) => (
                <li key={v.variant_id} className="flex items-center gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{v.product_name}</p>
                    <p className="truncate text-xs text-muted">
                      {v.colors ?? 'Sin color'}, hay {Math.max(v.on_hand, 0)} y {v.reserved} {v.reserved === 1 ? 'reservada' : 'reservadas'}
                    </p>
                  </div>
                  {/* Barra hecha de capas: cuánto falta imprimir, relativo al más grande de la cola. */}
                  <span className="hidden h-3 w-28 overflow-hidden rounded-[3px] bg-raised sm:block" aria-hidden>
                    <span className="layer-fill block h-full" style={{ width: `${(v.to_print / maxToPrint) * 100}%` }} />
                  </span>
                  <p className="w-12 text-right font-display text-2xl leading-none font-bold tabular-nums">×{v.to_print}</p>
                </li>
              ))}
            </ol>
          )}

          {queue.length > 0 && (
            <div className="flex items-center justify-between gap-3 px-6 pt-1 pb-4">
              <p className="text-xs text-muted">{queue.length > 7 ? `Y ${queue.length - 7} más.` : 'Al cargar la impresión, se descuenta de esta lista.'}</p>
              <Link to="/produccion">
                <Button className="px-3 py-1.5">
                  <Printer className="size-4" />
                  Cargar impresión
                </Button>
              </Link>
            </div>
          )}
        </section>

        <Card className="h-fit">
          <CardHeader
            title="Pedidos por entregar"
            hint={work.openOrders.length ? `${work.openOrders.length} abiertos, ordenados por fecha de entrega` : undefined}
            action={
              <Link to="/pedidos" className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
                Ver pedidos
              </Link>
            }
          />
          {upcoming.length === 0 ? (
            <EmptyState title="No hay pedidos abiertos">Los encargos que cargues en Pedidos aparecen acá por fecha de entrega.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.map((o) => {
                const due = o.due_on ? dueLabel(o.due_on) : null;
                return (
                  <li key={o.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        #{o.number} {o.customers?.name ?? 'Sin cliente'}
                      </p>
                      <p className="text-xs text-muted">
                        {ORDER_STATUS[o.status].label}, {o.order_items.reduce((s, i) => s + i.quantity, 0)} u.
                      </p>
                    </div>
                    {due ? (
                      <span
                        className={clsx(
                          'flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
                          DUE_TONE_CLASS[due.tone],
                        )}
                      >
                        <CalendarClock className="size-3.5" />
                        {due.text}
                      </span>
                    ) : (
                      <span className="text-xs text-muted">Sin fecha</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <section aria-label={`Resumen de ${monthName}`} className="mt-6">
        <h2 className="mb-3 font-semibold first-letter:uppercase">{monthName}</h2>
        <Figures>
          <Figure
            label="Facturado"
            value={money(current?.revenue ?? 0)}
            hint={
              revenueDelta != null ? (
                <span className={clsx('inline-flex items-center gap-0.5 font-semibold', revenueDelta >= 0 ? 'text-success' : 'text-danger')}>
                  {revenueDelta >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                  {Math.abs(Math.round(revenueDelta * 100))}% contra el mes anterior
                </span>
              ) : previous ? (
                `Mes anterior: ${money(previous.revenue)}`
              ) : undefined
            }
          />
          <Figure label="Ganancia neta estimada" value={money(current?.net_profit ?? 0)} hint="Descontando costo y comisiones" />
          <Figure
            label="Ventas"
            value={formatNumber(current?.operations ?? 0)}
            hint={current && current.operations > 0 ? `Ticket promedio ${money(current.revenue / current.operations)}` : 'Todavía no hay ventas este mes'}
          />
          <Figure label="Valor del stock" value={money(stockValue)} hint="A precio de lista" />
        </Figures>
      </section>

      <Card className="mt-6 overflow-hidden">
        <CardHeader
          title="Alertas de stock"
          hint={work.stockAlerts.length ? 'Variantes bajas, agotadas o para revisar' : undefined}
          action={
            <Link to="/stock" className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
              Ver stock
            </Link>
          }
        />
        {work.stockAlerts.length === 0 ? (
          <EmptyState title="Todo en orden">Ninguna variante está baja o sin stock.</EmptyState>
        ) : (
          <ul className="-mb-px grid md:grid-cols-2 md:[&>li:nth-child(odd)]:border-r [&>li]:border-b [&>li]:border-line">
            {work.stockAlerts.slice(0, 10).map((v) => (
              <li key={v.variant_id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{v.product_name}</p>
                  <p className="truncate text-xs text-muted">{v.colors ?? v.sku}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-sm text-muted tabular-nums">{v.on_hand} u.</span>
                  <StockBadge status={v.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {creatingProduct && (
        <ProductForm product={null} onClose={() => setCreatingProduct(false)} onCreated={(id) => navigate(`/catalogo/${id}`)} />
      )}
    </>
  );
}

