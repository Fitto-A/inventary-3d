import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Calculator } from 'lucide-react';
import { formatMoney, formatPercent, normalizeText } from '@inv3d/core';
import { TableShell, Td, Th } from '../../components/forms';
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

export function CostsPage() {
  const business = useBusiness();
  const navigate = useNavigate();
  const products = useTable('products');
  const productCosts = useView('product_costs');
  const recipeCosts = useView('recipe_costs');
  const settings = useSettings();
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState<Quick>('all');
  const money = (v: number | null | undefined) => formatMoney(v, business);

  const recipeById = useMemo(() => new Map((recipeCosts.data ?? []).map((r) => [r.recipe_id, r])), [recipeCosts.data]);
  const costByProduct = useMemo(() => new Map((productCosts.data ?? []).map((c) => [c.product_id, c])), [productCosts.data]);
  const target = settings.data?.target_margin ?? 0.5;

  const base = (products.data ?? []).filter((p) => p.active && (!search || normalizeText(`${p.name} ${p.code}`).includes(normalizeText(search))));
  const matches: Record<Quick, (id: string) => boolean> = {
    all: () => true,
    below: (id) => {
      const m = costByProduct.get(id)?.margin;
      return m != null && m < target;
    },
    no_recipe: (id) => !costByProduct.get(id)?.recipe_id,
  };
  const count = (q: Quick) => base.filter((p) => matches[q](p.id)).length;
  const rows = base.filter((p) => matches[quick](p.id));

  return (
    <>
      <PageHeader
        title="Costos"
        description={`Cuánto cuesta hacer cada producto según su receta y cuánto te queda. Margen objetivo: ${formatPercent(target)} (se cambia en Configuración).`}
      />
      <div className="mb-3">
        <SearchInput placeholder="Buscar producto" value={search} onChange={setSearch} />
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
            Probá con otra búsqueda o sacá el filtro.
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
