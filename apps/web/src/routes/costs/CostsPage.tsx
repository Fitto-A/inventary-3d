import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Calculator } from 'lucide-react';
import { formatMoney, formatPercent, normalizeText } from '@inv3d/core';
import { Select, TableShell, Td, Th } from '../../components/forms';
import { Options } from '../../components/pickers';
import {
  COST_PARTS,
  Card,
  CostSplitBar,
  EmptyState,
  ErrorMessage,
  FilterChip,
  LegendSwatch,
  MarginPill,
  PageHeader,
  SearchInput,
  costSplit,
} from '../../components/ui';
import { useSettings, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';

type Quick = 'all' | 'below' | 'no_recipe';
type SortKey = 'name' | 'margin' | 'price' | 'cost';
type Sort = `${SortKey}_${'asc' | 'desc'}`;

const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: 'name_asc', label: 'Nombre (A–Z)' },
  { value: 'margin_asc', label: 'Margen: de menor a mayor' },
  { value: 'margin_desc', label: 'Margen: de mayor a menor' },
  { value: 'price_asc', label: 'Precio: de menor a mayor' },
  { value: 'price_desc', label: 'Precio: de mayor a menor' },
  { value: 'cost_asc', label: 'Costo: de menor a mayor' },
  { value: 'cost_desc', label: 'Costo: de mayor a menor' },
];

export function CostsPage() {
  const business = useBusiness();
  const navigate = useNavigate();
  const products = useTable('products');
  const productCosts = useView('product_costs');
  const recipeCosts = useView('recipe_costs');
  const settings = useSettings();
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState<Quick>('all');
  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<Sort>('name_asc');
  const categories = useTable('categories');
  const money = (v: number | null | undefined) => formatMoney(v, business);

  const recipeById = useMemo(() => new Map((recipeCosts.data ?? []).map((r) => [r.recipe_id, r])), [recipeCosts.data]);
  const costByProduct = useMemo(() => new Map((productCosts.data ?? []).map((c) => [c.product_id, c])), [productCosts.data]);
  const target = settings.data?.target_margin ?? 0.5;

  const base = (products.data ?? []).filter((p) => p.active && (!categoryId || p.category_id === categoryId) && (!search || normalizeText(`${p.name} ${p.code}`).includes(normalizeText(search))));
  const matches: Record<Quick, (id: string) => boolean> = {
    all: () => true,
    below: (id) => {
      const m = costByProduct.get(id)?.margin;
      return m != null && m < target;
    },
    no_recipe: (id) => !costByProduct.get(id)?.recipe_id,
  };
  const count = (q: Quick) => base.filter((p) => matches[q](p.id)).length;
  const filtered = base.filter((p) => matches[quick](p.id));
  const rows = useMemo(() => {
    const [key, dir] = sort.split('_') as [SortKey, 'asc' | 'desc'];
    const value = (p: (typeof filtered)[number]): number | null => {
      if (key === 'price') return p.list_price ?? null;
      const c = costByProduct.get(p.id);
      return key === 'margin' ? (c?.margin ?? null) : (c?.unit_cost ?? null);
    };
    if (key === 'name') return filtered;
    // Los productos sin dato (sin receta o sin precio) van siempre al final, sea cual sea el orden.
    return [...filtered].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return dir === 'asc' ? x - y : y - x;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sort, costByProduct]);

  return (
    <>
      <PageHeader
        title="Costos"
        description={`Cuánto cuesta hacer cada producto según su receta y cuánto te queda. Margen objetivo: ${formatPercent(target)} (se cambia en Configuración).`}
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Buscar producto" value={search} onChange={setSearch} />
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
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip active={quick === 'all'} onClick={() => setQuick('all')} count={base.length}>
          Todos
        </FilterChip>
        <FilterChip active={quick === 'below'} onClick={() => setQuick('below')} count={count('below')} tone="warning">
          Debajo del objetivo
        </FilterChip>
        <FilterChip active={quick === 'no_recipe'} onClick={() => setQuick('no_recipe')} count={count('no_recipe')} tone="danger">
          Sin receta
        </FilterChip>
      </div>
      <ErrorMessage error={productCosts.error ?? recipeCosts.error} />
      <Card className="overflow-hidden">
        <p className="flex items-start gap-2 border-b border-line px-5 py-3 text-xs text-muted [&>span]:mt-0.5">
          <LegendSwatch className="bg-line" />
          La barra de cada producto es su precio: los colores son lo que se lleva cada parte del costo y lo gris es tu ganancia.
        </p>
        {rows.length === 0 ? (
          <EmptyState icon={<Calculator className="size-6" />} title="Ningún producto coincide">
            Probá con otra búsqueda, otra categoría o sacá el filtro.
          </EmptyState>
        ) : (
          <TableShell
            head={
              <>
                <Th>Producto</Th>
                {COST_PARTS.map((p) => (
                  <Th key={p.key} align="right">
                    <span className="inline-flex items-center gap-1.5">
                      <LegendSwatch className={p.className} />
                      {p.label}
                    </span>
                  </Th>
                ))}
                <Th align="right">Costo</Th>
                <Th align="right">Precio</Th>
                <Th align="right">Margen</Th>
                <Th align="right">Sugerido</Th>
              </>
            }
          >
            {rows.map((p) => {
              const c = costByProduct.get(p.id);
              const r = c?.recipe_id ? recipeById.get(c.recipe_id) : undefined;
              const split = r ? costSplit(r) : null;
              const below = c?.margin != null && c.margin < target;
              return (
                <tr key={p.id} className="cursor-pointer hover:bg-raised" onClick={() => navigate(`/costos/${p.id}`)}>
                  <Td className="min-w-52">
                    <p className="font-semibold">{p.name}</p>
                    {r ? (
                      <p className="text-xs text-muted">{r.name}</p>
                    ) : (
                      <p className="text-xs font-semibold text-danger">Sin receta: tocá para cargarla</p>
                    )}
                    {split && <CostSplitBar split={split} price={p.list_price} className="mt-2 max-w-56" />}
                  </Td>
                  {COST_PARTS.map((part) => (
                    <Td key={part.key} align="right" className="text-muted">
                      {split ? money(split[part.key]) : '—'}
                    </Td>
                  ))}
                  <Td align="right" className="font-semibold">
                    {money(c?.unit_cost)}
                  </Td>
                  <Td align="right">{money(p.list_price)}</Td>
                  <Td align="right">
                    <MarginPill margin={c?.margin} format={formatPercent} />
                  </Td>
                  <Td align="right">
                    {below ? (
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-brand-700">
                        Subir a {money(c?.suggested_price)}
                      </span>
                    ) : (
                      <span className="text-muted">{money(c?.suggested_price)}</span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </TableShell>
        )}
      </Card>
    </>
  );
}
