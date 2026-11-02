import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatPercent, normalizeText } from '@inv3d/core';
import { TableShell, Td, Th } from '../../components/forms';
import { Card, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { useSettings, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { marginTone } from '../catalog/CatalogPage';

export function CostsPage() {
  const business = useBusiness();
  const navigate = useNavigate();
  const products = useTable('products');
  const productCosts = useView('product_costs');
  const recipeCosts = useView('recipe_costs');
  const settings = useSettings();
  const [search, setSearch] = useState('');
  const money = (v: number | null | undefined) => formatMoney(v, business);

  const recipeById = useMemo(() => new Map((recipeCosts.data ?? []).map((r) => [r.recipe_id, r])), [recipeCosts.data]);
  const costByProduct = useMemo(() => new Map((productCosts.data ?? []).map((c) => [c.product_id, c])), [productCosts.data]);

  const rows = (products.data ?? []).filter((p) => p.active && (!search || normalizeText(`${p.name} ${p.code}`).includes(normalizeText(search))));
  const target = settings.data?.target_margin ?? 0.5;

  return (
    <>
      <PageHeader
        title="Costos"
        description={`Costo por unidad de cada producto según su receta por defecto. Margen objetivo: ${formatPercent(target)} (se cambia en Configuración).`}
      />
      <div className="relative mb-4 w-full sm:w-72">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input placeholder="Buscar producto" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <ErrorMessage error={productCosts.error ?? recipeCosts.error} />
      <Card className="overflow-hidden">
        <TableShell
          head={
            <>
              <Th>Producto</Th>
              <Th align="right">Material</Th>
              <Th align="right">Máquina</Th>
              <Th align="right">Insumos</Th>
              <Th align="right">Otros</Th>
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
            const below = c?.margin != null && c.margin < target;
            return (
              <tr key={p.id} className="cursor-pointer hover:bg-canvas/60" onClick={() => navigate(`/costos/${p.id}`)}>
                <Td>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-xs text-muted">{r ? r.name : <span className="text-amber-600">Sin receta</span>}</p>
                </Td>
                <Td align="right" className="text-muted">{r ? money(r.material_cost) : '—'}</Td>
                <Td align="right" className="text-muted">{r ? money(r.machine_cost) : '—'}</Td>
                <Td align="right" className="text-muted">{r ? money(r.supplies_cost) : '—'}</Td>
                <Td align="right" className="text-muted">{r ? money((r.labor_cost ?? 0) + (r.extra_cost ?? 0)) : '—'}</Td>
                <Td align="right" className="font-semibold">{money(c?.unit_cost)}</Td>
                <Td align="right">{money(p.list_price)}</Td>
                <Td align="right" className={clsx('font-medium', marginTone(c?.margin))}>
                  {formatPercent(c?.margin)}
                </Td>
                <Td align="right" className={below ? 'font-medium text-brand-700' : 'text-muted'}>
                  {money(c?.suggested_price)}
                </Td>
              </tr>
            );
          })}
        </TableShell>
      </Card>
    </>
  );
}
