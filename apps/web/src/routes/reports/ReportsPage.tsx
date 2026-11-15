import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { formatMoney, formatNumber, formatPercent, type Database } from '@inv3d/core';
import { Segmented, Select, TableShell, Td, Th } from '../../components/forms';
import { Button, Card, CardHeader, EmptyState, ErrorMessage, Figure, Figures, Input, MarginPill, PageHeader } from '../../components/ui';
import { downloadCsv } from '../../lib/csv';
import { useTable, useVariantStock, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { MonthlyBars } from './MonthlyBars';

type SaleLine = Database['public']['Views']['sale_lines']['Row'];
type Dimension = 'product' | 'variant' | 'category' | 'color' | 'channel' | 'payment' | 'customer' | 'month';

const DIMENSIONS: { value: Dimension; label: string }[] = [
  { value: 'product', label: 'Producto' },
  { value: 'variant', label: 'Variante (SKU)' },
  { value: 'category', label: 'Categoría' },
  { value: 'color', label: 'Color principal' },
  { value: 'channel', label: 'Canal' },
  { value: 'payment', label: 'Medio de pago' },
  { value: 'customer', label: 'Cliente' },
  { value: 'month', label: 'Mes' },
];

const iso = (d: Date) => d.toLocaleDateString('sv-SE');

function presetRange(preset: string): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case 'last_month':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'last_3':
      return { from: iso(new Date(y, m - 2, 1)), to: iso(now) };
    case 'last_12':
      return { from: iso(new Date(y, m - 11, 1)), to: iso(now) };
    case 'year':
      return { from: `${y}-01-01`, to: iso(now) };
    case 'all':
      return { from: '2000-01-01', to: iso(now) };
    default:
      return { from: iso(new Date(y, m, 1)), to: iso(now) };
  }
}

interface Group {
  key: string;
  name: string;
  units: number;
  revenue: number;
  cost: number;
  fees: number;
  sales: Set<string>;
}

export function ReportsPage() {
  const business = useBusiness();
  const money = (v: number | null | undefined) => formatMoney(v, business);
  const [preset, setPreset] = useState('last_12');
  const [range, setRange] = useState(presetRange('last_12'));
  const [dimension, setDimension] = useState<Dimension>('product');
  const [staleDays, setStaleDays] = useState(60);

  const lines = useQuery({
    queryKey: ['sale_lines', business.id, range.from, range.to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sale_lines')
        .select('*')
        .eq('business_id', business.id)
        .gte('sold_on', range.from)
        .lte('sold_on', range.to);
      if (error) throw error;
      return data;
    },
  });

  const products = useTable('products');
  const categories = useTable('categories');
  const colors = useTable('colors');
  const channels = useTable('sales_channels', 'sort_order');
  const payments = useTable('payment_methods', 'sort_order');
  const customers = useTable('customers');
  const stock = useVariantStock();
  const productCosts = useView('product_costs');

  const names = useMemo(() => {
    const m = (rows: { id: string; name: string }[] | undefined) => new Map((rows ?? []).map((r) => [r.id, r.name]));
    return {
      product: m(products.data),
      category: m(categories.data),
      color: m(colors.data),
      channel: m(channels.data),
      payment: m(payments.data),
      customer: m(customers.data),
      variant: new Map((stock.data ?? []).map((v) => [v.variant_id, `${v.sku}${v.colors ? ` · ${v.colors}` : ''}`])),
    };
  }, [products.data, categories.data, colors.data, channels.data, payments.data, customers.data, stock.data]);

  const data = lines.data ?? [];
  const totals = useMemo(() => {
    const t = { revenue: 0, cost: 0, fees: 0, units: 0, gross: 0, sales: new Set<string>() };
    for (const l of data) {
      t.revenue += l.net_amount ?? 0;
      t.gross += l.gross_amount ?? 0;
      t.cost += l.cost ?? 0;
      t.fees += l.fee_amount ?? 0;
      t.units += l.quantity ?? 0;
      if (l.sale_id) t.sales.add(l.sale_id);
    }
    return t;
  }, [data]);

  const monthly = useMemo(() => {
    const byMonth = new Map<string, { value: number; sales: Set<string> }>();
    // Todos los meses del rango, aunque no tengan ventas.
    const start = new Date(`${data.reduce((min, l) => (l.month! < min ? l.month! : min), range.from).slice(0, 7)}-01T00:00:00`);
    const end = new Date(`${range.to.slice(0, 7)}-01T00:00:00`);
    for (let d = start; d <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) byMonth.set(iso(d), { value: 0, sales: new Set() });
    for (const l of data) {
      const e = byMonth.get(l.month!) ?? { value: 0, sales: new Set<string>() };
      e.value += l.net_amount ?? 0;
      e.sales.add(l.sale_id!);
      byMonth.set(l.month!, e);
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-24)
      .map(([month, e]) => ({ month, value: e.value, detail: `${e.sales.size} ${e.sales.size === 1 ? 'venta' : 'ventas'}` }));
  }, [data, range]);

  const groups = useMemo(() => {
    const keyOf = (l: SaleLine): [string, string] => {
      const none = (label: string) => ['', label] as [string, string];
      switch (dimension) {
        case 'product':
          return l.product_id ? [l.product_id, names.product.get(l.product_id) ?? '?'] : none('Líneas libres');
        case 'variant':
          return l.variant_id ? [l.variant_id, names.variant.get(l.variant_id) ?? '?'] : none('Líneas libres');
        case 'category':
          return l.category_id ? [l.category_id, names.category.get(l.category_id) ?? '?'] : none('Sin categoría');
        case 'color':
          return l.main_color_id ? [l.main_color_id, names.color.get(l.main_color_id) ?? '?'] : none('Sin color');
        case 'channel':
          return l.channel_id ? [l.channel_id, names.channel.get(l.channel_id) ?? '?'] : none('Sin canal');
        case 'payment':
          return l.payment_method_id ? [l.payment_method_id, names.payment.get(l.payment_method_id) ?? '?'] : none('Sin medio de pago');
        case 'customer':
          return l.customer_id ? [l.customer_id, names.customer.get(l.customer_id) ?? '?'] : none('Sin cliente');
        case 'month':
          return [l.month!, new Date(`${l.month}T00:00:00`).toLocaleDateString(business.locale, { month: 'long', year: 'numeric' })];
      }
    };
    const m = new Map<string, Group>();
    for (const l of data) {
      const [key, name] = keyOf(l);
      const g = m.get(key) ?? { key, name, units: 0, revenue: 0, cost: 0, fees: 0, sales: new Set<string>() };
      g.units += l.quantity ?? 0;
      g.revenue += l.net_amount ?? 0;
      g.cost += l.cost ?? 0;
      g.fees += l.fee_amount ?? 0;
      g.sales.add(l.sale_id!);
      m.set(key, g);
    }
    const list = [...m.values()];
    return dimension === 'month' ? list.sort((a, b) => b.key.localeCompare(a.key)) : list.sort((a, b) => b.revenue - a.revenue);
  }, [data, dimension, names, business.locale]);

  // Stock: valorización y productos sin movimiento.
  const unitCost = useMemo(() => new Map((productCosts.data ?? []).map((c) => [c.product_id, c.unit_cost ?? 0])), [productCosts.data]);
  const stockRows = (stock.data ?? []).filter((v) => v.on_hand > 0);
  const valueAtCost = stockRows.reduce((s, v) => s + v.on_hand * (unitCost.get(v.product_id) ?? 0), 0);
  const valueAtList = stockRows.reduce((s, v) => s + v.on_hand * (v.list_price ?? 0), 0);
  const cutoff = iso(new Date(Date.now() - staleDays * 86_400_000));
  const stale = stockRows
    .filter((v) => !v.last_sale_on || v.last_sale_on < cutoff)
    .sort((a, b) => (a.last_sale_on ?? '').localeCompare(b.last_sale_on ?? '') || b.on_hand - a.on_hand);

  const netProfit = totals.revenue - totals.cost - totals.fees;
  const dimensionLabel = DIMENSIONS.find((d) => d.value === dimension)!.label;

  const exportGroups = () =>
    downloadCsv(
      `ventas-por-${dimension}-${range.from}-a-${range.to}.csv`,
      [dimensionLabel, 'Ventas', 'Unidades', 'Facturado', 'Costo', 'Comisiones', 'Ganancia neta', 'Margen %'],
      groups.map((g) => {
        const profit = g.revenue - g.cost - g.fees;
        return [g.name, g.sales.size, g.units, g.revenue, g.cost, g.fees, profit, g.revenue ? (profit / g.revenue) * 100 : null];
      }),
      business.locale,
    );

  const exportLines = () =>
    downloadCsv(
      `ventas-detalle-${range.from}-a-${range.to}.csv`,
      ['Venta', 'Fecha', 'Cliente', 'Canal', 'Medio de pago', 'Producto', 'SKU / descripción', 'Cantidad', 'Bruto', 'Neto', 'Costo', 'Comisión'],
      [...data]
        .sort((a, b) => (a.sale_number ?? 0) - (b.sale_number ?? 0))
        .map((l) => [
          l.sale_number,
          l.sold_on,
          l.customer_id ? names.customer.get(l.customer_id) : '',
          l.channel_id ? names.channel.get(l.channel_id) : '',
          l.payment_method_id ? names.payment.get(l.payment_method_id) : '',
          l.product_id ? names.product.get(l.product_id) : '',
          l.variant_id ? names.variant.get(l.variant_id) : l.description,
          l.quantity,
          l.gross_amount,
          l.net_amount,
          l.cost,
          l.fee_amount,
        ]),
      business.locale,
    );

  return (
    <>
      <PageHeader
        title="Reportes"
        description="Ventas y rentabilidad del período, y estado del stock."
        actions={
          <Button variant="secondary" onClick={exportLines} disabled={data.length === 0}>
            <Download className="size-4" />
            Detalle CSV
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Segmented
          label="Período"
          value={preset}
          onChange={(p) => {
            setPreset(p);
            if (p !== 'custom') setRange(presetRange(p));
          }}
          options={[
            { value: 'month', label: 'Este mes' },
            { value: 'last_month', label: 'Mes anterior' },
            { value: 'last_3', label: '3 meses' },
            { value: 'last_12', label: '12 meses' },
            { value: 'year', label: 'Este año' },
            { value: 'all', label: 'Todo' },
            { value: 'custom', label: 'Elegir fechas' },
          ]}
        />
        {preset === 'custom' && (
          <>
            <Input type="date" aria-label="Desde" className="w-auto!" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <Input type="date" aria-label="Hasta" className="w-auto!" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </>
        )}
      </div>
      <ErrorMessage error={lines.error} />

      <Figures>
        <Figure label="Facturado" value={money(totals.revenue)} hint={totals.gross > totals.revenue ? `${money(totals.gross - totals.revenue)} en descuentos` : undefined} />
        <Figure
          label="Ganancia neta estimada"
          valueClassName={netProfit < 0 ? 'text-danger' : undefined}
          value={money(netProfit)}
          hint={totals.revenue ? `Margen ${formatPercent(netProfit / totals.revenue)} · comisiones ${money(totals.fees)}` : undefined}
        />
        <Figure label="Ventas" value={formatNumber(totals.sales.size)} hint={totals.sales.size ? `Ticket promedio ${money(totals.revenue / totals.sales.size)}` : undefined} />
        <Figure label="Unidades vendidas" value={formatNumber(totals.units)} />
      </Figures>

      <Card className="mt-6 overflow-hidden">
        <CardHeader title="Facturado por mes" hint="Pasá el mouse por una columna para ver el detalle" />
        <div className="p-5">
          {monthly.length > 0 ? <MonthlyBars data={monthly} locale={business.locale} format={(v) => money(v)} /> : <p className="text-sm text-muted">Sin ventas en el período.</p>}
        </div>
      </Card>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">Ventas por</h2>
            <Select aria-label="Agrupar por" className="w-auto! py-1.5" value={dimension} onChange={(e) => setDimension(e.target.value as Dimension)}>
              {DIMENSIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="ghost" onClick={exportGroups} disabled={groups.length === 0}>
            <Download className="size-4" />
            Exportar CSV
          </Button>
        </div>
        {groups.length === 0 ? (
          <EmptyState title="Sin ventas en el período">Elegí un período más largo arriba.</EmptyState>
        ) : (
          <TableShell
            head={
              <>
                <Th>{dimensionLabel}</Th>
                <Th align="right">Ventas</Th>
                <Th align="right">Unidades</Th>
                <Th align="right">Facturado</Th>
                <Th align="right">% del total</Th>
                <Th align="right">Costo</Th>
                <Th align="right">Comisiones</Th>
                <Th align="right">Ganancia neta</Th>
                <Th align="right">Margen</Th>
              </>
            }
          >
            {groups.map((g) => {
              const profit = g.revenue - g.cost - g.fees;
              const share = totals.revenue ? g.revenue / totals.revenue : 0;
              return (
                <tr key={g.key}>
                  <Td className="font-medium">{g.name}</Td>
                  <Td align="right">{g.sales.size}</Td>
                  <Td align="right">{g.units}</Td>
                  <Td align="right" className="font-semibold">
                    {money(g.revenue)}
                  </Td>
                  <Td align="right">
                    <span className="inline-flex items-center justify-end gap-2">
                      <span className="hidden h-2 w-20 overflow-hidden rounded-full bg-raised sm:inline-block">
                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${share * 100}%` }} />
                      </span>
                      {formatPercent(share)}
                    </span>
                  </Td>
                  <Td align="right" className="text-muted">
                    {money(g.cost)}
                  </Td>
                  <Td align="right" className="text-muted">
                    {g.fees ? money(g.fees) : '—'}
                  </Td>
                  <Td align="right">{money(profit)}</Td>
                  <Td align="right">
                    <MarginPill margin={g.revenue ? profit / g.revenue : null} format={formatPercent} />
                  </Td>
                </tr>
              );
            })}
          </TableShell>
        )}
      </Card>

      <h2 className="mt-10 mb-3 font-display text-2xl font-bold">Stock</h2>
      <Figures cols={3}>
        <Figure label="Unidades en stock" value={formatNumber(stockRows.reduce((s, v) => s + v.on_hand, 0))} hint={`${stockRows.length} variantes con stock`} />
        <Figure label="Valor a costo" value={money(valueAtCost)} hint="Lo invertido en lo que hay" />
        <Figure label="Valor a precio de lista" value={money(valueAtList)} hint="Si se vendiera todo" />
      </Figures>

      <Card className="mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">Con stock y sin ventas hace más de</h2>
            <Select aria-label="Días" className="w-auto! py-1.5" value={staleDays} onChange={(e) => setStaleDays(Number(e.target.value))}>
              {[30, 60, 90, 180].map((d) => (
                <option key={d} value={d}>
                  {d} días
                </option>
              ))}
            </Select>
          </div>
          <Button
            variant="ghost"
            disabled={stale.length === 0}
            onClick={() =>
              downloadCsv(
                `sin-movimiento-${staleDays}-dias.csv`,
                ['Producto', 'SKU', 'Colores', 'Stock', 'Última venta', 'Última impresión', 'Valor a costo'],
                stale.map((v) => [v.product_name, v.sku, v.colors, v.on_hand, v.last_sale_on, v.last_production_on, v.on_hand * (unitCost.get(v.product_id) ?? 0)]),
                business.locale,
              )
            }
          >
            <Download className="size-4" />
            Exportar CSV
          </Button>
        </div>
        {stale.length === 0 ? (
          <EmptyState title="Todo se está moviendo">Todo lo que tiene stock se vendió en ese período.</EmptyState>
        ) : (
          <TableShell
            head={
              <>
                <Th>Producto</Th>
                <Th>SKU</Th>
                <Th align="right">Stock</Th>
                <Th>Última venta</Th>
                <Th align="right">Valor a costo</Th>
              </>
            }
          >
            {stale.map((v) => (
              <tr key={v.variant_id}>
                <Td>
                  <p className="font-medium">{v.product_name}</p>
                  <p className="text-xs text-muted">{v.colors ?? 'Sin color'}</p>
                </Td>
                <Td className="text-xs tracking-wide">{v.sku}</Td>
                <Td align="right">{v.on_hand}</Td>
                <Td className="text-muted">{v.last_sale_on ? new Date(`${v.last_sale_on}T00:00:00`).toLocaleDateString(business.locale) : 'Nunca'}</Td>
                <Td align="right">{money(v.on_hand * (unitCost.get(v.product_id) ?? 0))}</Td>
              </tr>
            ))}
          </TableShell>
        )}
      </Card>
    </>
  );
}
