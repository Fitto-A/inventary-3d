import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FileSpreadsheet, Printer, ShoppingCart, TriangleAlert } from 'lucide-react';
import { formatMoney, formatNumber, listSalesMonthly, listVariantStock } from '@inv3d/core';
import { Button, Card, EmptyState, PageHeader, Stat, StockBadge } from '../components/ui';
import { useBusiness } from '../lib/session';
import { supabase } from '../lib/supabase';

function monthStart(offset = 0): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).toISOString().slice(0, 10);
}

export function DashboardPage() {
  const business = useBusiness();
  const money = (v: number | null | undefined) => formatMoney(v, business);

  const sales = useQuery({
    queryKey: ['sales_monthly', business.id],
    queryFn: () => listSalesMonthly(supabase, business.id, monthStart(-11)),
  });
  const stock = useQuery({
    queryKey: ['variant_stock', business.id],
    queryFn: () => listVariantStock(supabase, business.id),
  });

  const current = sales.data?.find((m) => m.month === monthStart());
  const previous = sales.data?.find((m) => m.month === monthStart(-1));
  const variants = stock.data ?? [];
  const alerts = variants.filter((v) => v.active && ['low', 'out_of_stock', 'review'].includes(v.status));
  const toPrint = variants.filter((v) => v.to_print > 0);
  const stockValue = variants.reduce((sum, v) => sum + Math.max(v.on_hand, 0) * (v.list_price ?? 0), 0);

  const monthName = new Date().toLocaleDateString(business.locale, { month: 'long' });

  return (
    <>
      <PageHeader
        title="Inicio"
        description={`Cómo viene ${monthName} en ${business.name}`}
        actions={
          <>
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
          </>
        }
      />

      {stock.data?.length === 0 && (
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Facturado este mes"
          value={money(current?.revenue ?? 0)}
          hint={previous ? `Mes anterior: ${money(previous.revenue)}` : undefined}
        />
        <Stat label="Ganancia neta estimada" value={money(current?.net_profit ?? 0)} hint="Descuenta costo y comisiones" />
        <Stat
          label="Ventas"
          value={formatNumber(current?.operations ?? 0)}
          hint={current && current.operations > 0 ? `Ticket promedio ${money(current.revenue / current.operations)}` : undefined}
        />
        <Stat label="Valor del stock" value={money(stockValue)} hint="A precio de lista" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-semibold">Alertas de stock</h2>
            <Link to="/stock" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
              Ver stock <ArrowRight className="size-4" />
            </Link>
          </div>
          {alerts.length === 0 ? (
            <EmptyState title="Todo en orden">Ninguna variante está baja o sin stock.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {alerts.slice(0, 8).map((v) => (
                <li key={v.variant_id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{v.product_name}</p>
                    <p className="truncate text-xs text-muted">
                      {v.sku}
                      {v.colors && ` · ${v.colors}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm tabular-nums text-muted">{v.on_hand} u.</span>
                    <StockBadge status={v.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-semibold">Qué imprimir para los pedidos</h2>
            <Link to="/pedidos" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
              Ver pedidos <ArrowRight className="size-4" />
            </Link>
          </div>
          {toPrint.length === 0 ? (
            <EmptyState title="Nada pendiente">El stock alcanza para los pedidos abiertos.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {toPrint.map((v) => (
                <li key={v.variant_id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{v.product_name}</p>
                    <p className="truncate text-xs text-muted">{v.sku}</p>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                    <TriangleAlert className="size-4" />
                    {v.to_print} u.
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
