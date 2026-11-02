import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Package, Plus, Search } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatPercent, normalizeText } from '@inv3d/core';
import { Select, TableShell, Td, Th } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, Card, EmptyState, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { useTable, useVariantStock, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { ProductForm } from './ProductForm';

export function marginTone(margin: number | null | undefined) {
  if (margin == null) return 'text-muted';
  if (margin < 0.3) return 'text-red-600';
  if (margin < 0.5) return 'text-amber-600';
  return 'text-emerald-700';
}

export function CatalogPage() {
  const business = useBusiness();
  const navigate = useNavigate();
  const products = useTable('products', 'name');
  const categories = useTable('categories');
  const costs = useView('product_costs');
  const stock = useVariantStock();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [creating, setCreating] = useState(false);

  const costOf = useMemo(() => new Map((costs.data ?? []).map((c) => [c.product_id, c])), [costs.data]);
  const variantsOf = useMemo(() => {
    const m = new Map<string, { count: number; units: number; alerts: number }>();
    for (const v of stock.data ?? []) {
      const e = m.get(v.product_id) ?? { count: 0, units: 0, alerts: 0 };
      e.count++;
      e.units += Math.max(v.on_hand, 0);
      if (v.active && ['low', 'out_of_stock', 'review'].includes(v.status)) e.alerts++;
      m.set(v.product_id, e);
    }
    return m;
  }, [stock.data]);
  const categoryName = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data]);

  const rows = (products.data ?? []).filter(
    (p) =>
      (showInactive || p.active) &&
      (!categoryId || p.category_id === categoryId) &&
      (!search || normalizeText(`${p.name} ${p.code}`).includes(normalizeText(search))),
  );

  return (
    <>
      <PageHeader
        title="Catálogo"
        description="Productos, variantes por color y precios."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Nuevo producto
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input placeholder="Buscar por nombre o código" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-auto" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <Options items={categories.data} empty="Todas las categorías" />
        </Select>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" className="accent-brand-500" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Mostrar inactivos
        </label>
      </div>

      <ErrorMessage error={products.error} />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Package className="size-6" />} title={products.data?.length ? 'Sin resultados' : 'Todavía no hay productos'} />
        ) : (
          <TableShell
            head={
              <>
                <Th>Producto</Th>
                <Th>Categoría</Th>
                <Th align="right">Variantes</Th>
                <Th align="right">Stock</Th>
                <Th align="right">Precio</Th>
                <Th align="right">Costo</Th>
                <Th align="right">Margen</Th>
              </>
            }
          >
            {rows.map((p) => {
              const cost = costOf.get(p.id);
              const v = variantsOf.get(p.id);
              return (
                <tr key={p.id} className={clsx('cursor-pointer hover:bg-canvas/60', !p.active && 'opacity-60')} onClick={() => navigate(`/catalogo/${p.id}`)}>
                  <Td>
                    <Link to={`/catalogo/${p.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                      {p.name}
                    </Link>
                    <p className="font-mono text-xs text-muted">{p.code}</p>
                  </Td>
                  <Td className="text-muted">{(p.category_id && categoryName.get(p.category_id)) || '—'}</Td>
                  <Td align="right">
                    {v?.count ?? 0}
                    {v && v.alerts > 0 && <span className="ml-1 text-xs text-amber-600">({v.alerts} en alerta)</span>}
                  </Td>
                  <Td align="right">{v?.units ?? 0}</Td>
                  <Td align="right">{p.list_price != null ? formatMoney(p.list_price, business) : <span className="text-red-600">Sin precio</span>}</Td>
                  <Td align="right" className="text-muted">
                    {cost?.unit_cost != null ? formatMoney(cost.unit_cost, business) : '—'}
                  </Td>
                  <Td align="right" className={clsx('font-medium', marginTone(cost?.margin))}>
                    {formatPercent(cost?.margin)}
                  </Td>
                </tr>
              );
            })}
          </TableShell>
        )}
      </Card>

      {creating && <ProductForm product={null} onClose={() => setCreating(false)} onCreated={(id) => navigate(`/catalogo/${id}`)} />}
    </>
  );
}
