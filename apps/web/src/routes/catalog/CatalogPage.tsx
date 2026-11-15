import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Package, Plus } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatPercent, normalizeText } from '@inv3d/core';
import { Checkbox, Select, TableShell, Td, Th } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, Card, EmptyState, ErrorMessage, FilterChip, LOW_MARGIN, MarginPill, PageHeader, SearchInput } from '../../components/ui';
import { ALERT_STATUSES, useTable, useVariantStock, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { ProductForm } from './ProductForm';

type Quick = 'all' | 'alerts' | 'no_price' | 'low_margin';

export function CatalogPage() {
  const business = useBusiness();
  const navigate = useNavigate();
  const products = useTable('products', 'name');
  const categories = useTable('categories');
  const costs = useView('product_costs');
  const stock = useVariantStock();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [quick, setQuick] = useState<Quick>('all');
  const [showInactive, setShowInactive] = useState(false);
  const [creating, setCreating] = useState(false);

  const costOf = useMemo(() => new Map((costs.data ?? []).map((c) => [c.product_id, c])), [costs.data]);
  const variantsOf = useMemo(() => {
    const m = new Map<string, { count: number; units: number; alerts: number }>();
    for (const v of stock.data ?? []) {
      const e = m.get(v.product_id) ?? { count: 0, units: 0, alerts: 0 };
      e.count++;
      e.units += Math.max(v.on_hand, 0);
      if (v.active && ALERT_STATUSES.includes(v.status)) e.alerts++;
      m.set(v.product_id, e);
    }
    return m;
  }, [stock.data]);
  const categoryName = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data]);

  const base = (products.data ?? []).filter(
    (p) =>
      (showInactive || p.active) &&
      (!categoryId || p.category_id === categoryId) &&
      (!search || normalizeText(`${p.name} ${p.code}`).includes(normalizeText(search))),
  );
  const matches: Record<Quick, (p: (typeof base)[number]) => boolean> = {
    all: () => true,
    alerts: (p) => (variantsOf.get(p.id)?.alerts ?? 0) > 0,
    no_price: (p) => p.list_price == null,
    low_margin: (p) => {
      const m = costOf.get(p.id)?.margin;
      return m != null && m < LOW_MARGIN;
    },
  };
  const count = (q: Quick) => base.filter(matches[q]).length;
  const rows = base.filter(matches[quick]);

  return (
    <>
      <PageHeader
        title="Catálogo"
        description="Productos, variantes por color y precios. Tocá un producto para ver sus variantes y su stock."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Nuevo producto
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Buscar por nombre o código" value={search} onChange={setSearch} />
        <Select aria-label="Categoría" className="w-auto! py-2.5" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <Options items={categories.data} empty="Todas las categorías" />
        </Select>
        <Checkbox label={<span className="text-muted">Mostrar inactivos</span>} checked={showInactive} onChange={setShowInactive} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip active={quick === 'all'} onClick={() => setQuick('all')} count={base.length}>
          Todos
        </FilterChip>
        <FilterChip active={quick === 'alerts'} onClick={() => setQuick('alerts')} count={count('alerts')} tone="warning">
          Con stock en alerta
        </FilterChip>
        <FilterChip active={quick === 'no_price'} onClick={() => setQuick('no_price')} count={count('no_price')} tone="danger">
          Sin precio
        </FilterChip>
        <FilterChip active={quick === 'low_margin'} onClick={() => setQuick('low_margin')} count={count('low_margin')} tone="danger">
          Margen bajo
        </FilterChip>
      </div>

      <ErrorMessage error={products.error} />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Package className="size-6" />} title={products.data?.length ? 'Ningún producto coincide' : 'Todavía no hay productos'}>
            {products.data?.length ? 'Probá con otra búsqueda o sacá los filtros.' : 'Creá el primero con “Nuevo producto”.'}
          </EmptyState>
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
                <tr key={p.id} className={clsx('cursor-pointer hover:bg-raised', !p.active && 'opacity-60')} onClick={() => navigate(`/catalogo/${p.id}`)}>
                  <Td>
                    <Link to={`/catalogo/${p.id}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                      {p.name}
                    </Link>
                    <p className="text-xs tracking-wide text-muted">
                      {p.code}
                      {!p.active && ' · inactivo'}
                    </p>
                  </Td>
                  <Td className="text-muted">{(p.category_id && categoryName.get(p.category_id)) || '—'}</Td>
                  <Td align="right">
                    <span className="inline-flex items-center justify-end gap-2">
                      {v && v.alerts > 0 && (
                        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-warning">{v.alerts} en alerta</span>
                      )}
                      {v?.count ?? 0}
                    </span>
                  </Td>
                  <Td align="right" className="font-semibold">
                    {v?.units ?? 0}
                  </Td>
                  <Td align="right">
                    {p.list_price != null ? (
                      formatMoney(p.list_price, business)
                    ) : (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-danger">Sin precio</span>
                    )}
                  </Td>
                  <Td align="right" className="text-muted">
                    {cost?.unit_cost != null ? formatMoney(cost.unit_cost, business) : '—'}
                  </Td>
                  <Td align="right">
                    <MarginPill margin={cost?.margin} format={formatPercent} />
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
