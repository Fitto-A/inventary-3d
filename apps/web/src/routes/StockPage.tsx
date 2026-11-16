import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Boxes, Search } from 'lucide-react';
import clsx from 'clsx';
import { STOCK_STATUS_LABELS, formatMoney, listVariantStock, type StockStatus, type VariantStockRow } from '@inv3d/core';
import { Checkbox, Select } from '../components/forms';
import { Options } from '../components/pickers';
import { Button, Card, EmptyState, ErrorMessage, Input, PageHeader, StockBadge } from '../components/ui';
import { ColorList, useVariantColors } from '../components/VariantColors';
import { StockAdjustModal } from './StockAdjustModal';
import { useTable } from '../lib/data';
import { useBusiness } from '../lib/session';
import { supabase } from '../lib/supabase';

const FILTERS: (StockStatus | 'all')[] = ['all', 'low', 'out_of_stock', 'made_to_order', 'review', 'ok'];

type SortKey = 'last_sale' | 'last_production' | 'price' | 'stock';
type Sort = 'default' | `${SortKey}_${'asc' | 'desc'}`;

const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: 'default', label: 'Orden por defecto' },
  { value: 'last_sale_desc', label: 'Última venta: más reciente' },
  { value: 'last_sale_asc', label: 'Última venta: más antigua' },
  { value: 'last_production_desc', label: 'Última impresión: más reciente' },
  { value: 'last_production_asc', label: 'Última impresión: más antigua' },
  { value: 'price_asc', label: 'Precio: de menor a mayor' },
  { value: 'price_desc', label: 'Precio: de mayor a menor' },
  { value: 'stock_asc', label: 'Stock: de menor a mayor' },
  { value: 'stock_desc', label: 'Stock: de mayor a menor' },
];

function formatDate(value: string | null, locale: string) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' }) : '—';
}

export function StockPage() {
  const business = useBusiness();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockStatus | 'all'>('all');
  const [adjusting, setAdjusting] = useState<VariantStockRow | null>(null);
  const colorsOf = useVariantColors();
  const categories = useTable('categories');
  const products = useTable('products');
  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<Sort>('default');
  const [showColors, setShowColors] = useState(true);
  const categoryOfProduct = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p.category_id])), [products.data]);

  const stock = useQuery({
    queryKey: ['variant_stock', business.id],
    queryFn: () => listVariantStock(supabase, business.id),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (stock.data ?? []).filter(
      (v) =>
        (filter === 'all' || v.status === filter) &&
        (!categoryId || categoryOfProduct.get(v.product_id) === categoryId) &&
        (!q || [v.sku, v.product_name, v.colors ?? ''].some((s) => s.toLowerCase().includes(q))),
    );
    if (sort === 'default') return filtered;
    const key = sort.slice(0, sort.lastIndexOf('_')) as SortKey;
    const dir = sort.endsWith('_asc') ? 1 : -1;
    const value = (v: VariantStockRow): number | string | null =>
      key === 'last_sale' ? v.last_sale_on : key === 'last_production' ? v.last_production_on : key === 'price' ? v.list_price : v.on_hand;
    // Sin dato (nunca vendida, sin precio…) va siempre al final.
    return [...filtered].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  }, [stock.data, search, filter, categoryId, categoryOfProduct, sort]);

  const counts = useMemo(() => {
    const c: Partial<Record<StockStatus, number>> = {};
    for (const v of stock.data ?? []) c[v.status] = (c[v.status] ?? 0) + 1;
    return c;
  }, [stock.data]);

  return (
    <>
      <PageHeader title="Stock" description="Existencias por variante. El stock se calcula con la producción, las ventas y los ajustes." />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={clsx(
                'rounded-full px-3 py-1 text-sm font-medium transition-colors',
                filter === f ? 'bg-ink text-surface' : 'bg-surface text-muted ring-1 ring-line hover:text-ink',
              )}
            >
              {f === 'all' ? 'Todos' : STOCK_STATUS_LABELS[f]}
              {f !== 'all' && counts[f] ? <span className="ml-1.5 opacity-70">{counts[f]}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input placeholder="Buscar por producto, SKU o color" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select aria-label="Categoría" className="w-auto! py-2.5" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <Options items={categories.data} empty="Todas las categorías" />
        </Select>
        <Select aria-label="Ordenar por" className="w-auto! py-2.5" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Checkbox label={<span className="text-muted">Mostrar colores</span>} checked={showColors} onChange={setShowColors} />
      </div>

      <ErrorMessage error={stock.error} />

      <Card className="overflow-hidden">
        {stock.isPending ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Cargando…</p>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Boxes className="size-6" />} title={stock.data?.length ? 'Sin resultados' : 'Todavía no hay variantes'}>
            {stock.data?.length ? 'Probá con otra búsqueda, categoría o filtro.' : 'Cargá productos en el Catálogo para empezar.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-raised text-left text-xs text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Producto</th>
                  <th className="px-3 py-3 font-medium">SKU</th>
                  <th className="px-3 py-3 text-right font-medium">Stock</th>
                  <th className="px-3 py-3 text-right font-medium">Reservado</th>
                  <th className="px-3 py-3 text-right font-medium">Avisar con</th>
                  <th className="px-3 py-3 font-medium">Estado</th>
                  <th className="px-3 py-3 text-right font-medium">Precio</th>
                  <th className="px-3 py-3 font-medium">Últ. impresión</th>
                  <th className="px-3 py-3 font-medium">Últ. venta</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((v) => (
                  <tr key={v.variant_id} className="hover:bg-raised">
                    <td className="px-5 py-3">
                      <p className="font-medium">{v.product_name}</p>
                      <p className="text-xs text-muted">{v.colors ?? 'Sin color'}</p>
                    </td>
                    <td className="px-3 py-3 text-xs tracking-wide">
                      <span className="inline-flex items-center gap-2">
                        {showColors && <ColorList colors={colorsOf(v.variant_id)} compact />}
                        {v.sku}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{v.on_hand}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">{v.reserved || '—'}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">{v.low_stock_threshold || 'A pedido'}</td>
                    <td className="px-3 py-3">
                      <StockBadge status={v.status} />
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatMoney(v.list_price, business)}</td>
                    <td className="px-3 py-3 text-muted">{formatDate(v.last_production_on, business.locale)}</td>
                    <td className="px-3 py-3 text-muted">{formatDate(v.last_sale_on, business.locale)}</td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setAdjusting(v)}>
                        Ajustar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {adjusting && <StockAdjustModal variant={adjusting} onClose={() => setAdjusting(null)} />}
    </>
  );
}
