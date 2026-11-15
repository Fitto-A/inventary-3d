import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Plus, Star } from 'lucide-react';
import clsx from 'clsx';
import { formatMinutes, formatMoney, formatPercent, type Tables } from '@inv3d/core';
import { Button, DeleteButton, EditButton, Card, CostSplitBar, EmptyState, ErrorMessage, LegendSwatch, MarginPill, PageHeader, costSplit } from '../../components/ui';
import { useConfirm } from '../../components/forms';
import { friendlyError, useSaveMutation, useTable, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { RecipeForm } from './RecipeForm';

export function RecipesPage() {
  const { productId } = useParams();
  const business = useBusiness();
  const products = useTable('products');
  const recipes = useTable('recipes', 'created_at');
  const recipeCosts = useView('recipe_costs');
  const productCosts = useView('product_costs');
  const [editing, setEditing] = useState<Tables<'recipes'> | 'new' | null>(null);
  const { confirm, dialog } = useConfirm();
  const money = (v: number | null | undefined) => formatMoney(v, business);

  const product = products.data?.find((p) => p.id === productId);

  const makeDefault = useSaveMutation(async (recipeId: string | null) => {
    const { error } = await supabase.from('products').update({ default_recipe_id: recipeId }).eq('id', productId!);
    if (error) throw new Error(friendlyError(error.message));
  });
  const remove = useSaveMutation(async (recipe: Tables<'recipes'>) => {
    if (product?.default_recipe_id === recipe.id) {
      await supabase.from('products').update({ default_recipe_id: null }).eq('id', product.id);
    }
    const { error, count } = await supabase.from('recipes').delete({ count: 'exact' }).eq('id', recipe.id);
    if (error) throw new Error(friendlyError(error.message));
    if (count === 0) throw new Error('Sólo el dueño o un administrador pueden borrar recetas.');
  });

  if (!product) return products.isPending ? null : <EmptyState title="Producto no encontrado" />;

  const own = (recipes.data ?? []).filter((r) => r.product_id === product.id);
  const costOf = new Map((recipeCosts.data ?? []).map((c) => [c.recipe_id, c]));
  const current = productCosts.data?.find((c) => c.product_id === product.id);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link to="/costos" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" />
          Costos
        </Link>
        <Link to={`/catalogo/${product.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          Catálogo
          <ArrowRight className="size-4" />
        </Link>
      </div>
      <PageHeader
        title={product.name}
        description={`Precio ${money(product.list_price)} · costo ${money(current?.unit_cost)} · margen ${formatPercent(current?.margin)}`}
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nueva receta
          </Button>
        }
      />
      <ErrorMessage error={makeDefault.error ?? remove.error} />

      {own.length === 0 ? (
        <Card>
          <EmptyState title="Sin recetas">Cargá cómo se imprime (tiempo, gramos, insumos) para conocer el costo y el margen.</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {own.map((r) => {
            const c = costOf.get(r.id);
            const isDefault = product.default_recipe_id === r.id || (!product.default_recipe_id && current?.recipe_id === r.id);
            const margin = product.list_price && c?.total_cost != null ? (product.list_price - c.total_cost) / product.list_price : null;
            return (
              <Card key={r.id} className={clsx('p-5', isDefault && 'ring-2 ring-brand-500/40')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 font-semibold">
                      {r.name}
                      {isDefault && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">Por defecto</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {r.units_per_plate} por placa · {formatMinutes(r.plate_minutes)} la placa · {formatMinutes(c?.minutes_per_unit ?? 0)} por unidad
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {!isDefault && (
                      <Button variant="ghost" className="px-2 py-1" aria-label="Usar por defecto" title="Usar por defecto" onClick={() => makeDefault.mutate(r.id)}>
                        <Star className="size-4" />
                      </Button>
                    )}
                    <EditButton label={`Editar receta ${r.name}`} onClick={() => setEditing(r)} />
                    <DeleteButton
                      label={`Borrar receta ${r.name}`}
                      onClick={() =>
                        confirm({
                          title: `¿Borrar la receta "${r.name}"?`,
                          message: 'Se borra también su detalle de materiales e insumos. No se puede deshacer.',
                          onConfirm: () => remove.mutate(r),
                        })
                      }
                    />
                  </div>
                </div>
                {c && <CostSplitBar split={costSplit(c)} price={product.list_price} className="mt-4" />}
                <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
                  <dt className="flex items-center gap-2 text-muted"><LegendSwatch className="bg-series-1" />Material ({(c?.grams ?? 0).toFixed(1)} g)</dt>
                  <dd className="text-right tabular-nums">{money(c?.material_cost)}</dd>
                  <dt className="flex items-center gap-2 text-muted"><LegendSwatch className="bg-series-2" />Máquina</dt>
                  <dd className="text-right tabular-nums">{money(c?.machine_cost)}</dd>
                  <dt className="flex items-center gap-2 text-muted"><LegendSwatch className="bg-series-3" />Insumos</dt>
                  <dd className="text-right tabular-nums">{money(c?.supplies_cost)}</dd>
                  <dt className="flex items-center gap-2 text-muted"><LegendSwatch className="bg-series-4" />Mano de obra + extra</dt>
                  <dd className="text-right tabular-nums">{money((c?.labor_cost ?? 0) + (c?.extra_cost ?? 0))}</dd>
                  <dt className="border-t border-line pt-1 font-semibold">Total</dt>
                  <dd className="border-t border-line pt-1 text-right font-semibold tabular-nums">{money(c?.total_cost)}</dd>
                </dl>
                <p className="mt-3 flex items-center justify-between text-sm"><span className="text-muted">Margen con el precio actual</span><MarginPill margin={margin} format={formatPercent} /></p>
                {r.notes && <p className="mt-2 text-xs text-muted">{r.notes}</p>}
              </Card>
            );
          })}
        </div>
      )}

      {editing && <RecipeForm product={product} recipe={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {dialog}
    </>
  );
}
