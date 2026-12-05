import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calculator, ExternalLink, Pencil, Plus } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatPercent, type Tables } from '@inv3d/core';
import { TableShell, Td, Th, useConfirm } from '../../components/forms';
import { Button, DeleteButton, EditButton, Card, CardHeader, CostBreakdown, EmptyState, ErrorMessage, Figure, Figures, PageHeader, StockBadge, costSplit, marginTone } from '../../components/ui';
import { friendlyError, useSaveMutation, useSettings, useTable, useVariantStock, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';
import { StockAdjustModal } from '../StockAdjustModal';
import { ProductForm } from './ProductForm';
import { ColorSwatch, VariantForm } from './VariantForm';

export function ProductPage() {
  const { productId } = useParams();
  const business = useBusiness();
  const products = useTable('products');
  const variants = useTable('variants', 'sku');
  const variantColors = useTable('variant_colors', 'position');
  const colors = useTable('colors');
  const locations = useTable('locations');
  const costs = useView('product_costs');
  const recipeCosts = useView('recipe_costs');
  const settings = useSettings();
  const stock = useVariantStock();
  const history = useQuery({
    queryKey: ['price_history', productId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_history')
        .select('*')
        .eq('product_id', productId!)
        .is('variant_id', null)
        .order('valid_from', { ascending: false })
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const [editing, setEditing] = useState(false);
  const [variantForm, setVariantForm] = useState<Tables<'variants'> | 'new' | null>(null);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  const canDelete = business.role === 'owner' || business.role === 'admin';

  const removeVariant = useSaveMutation(async (variant: Tables<'variants'>) => {
    const { error, count } = await supabase.from('variants').delete({ count: 'exact' }).eq('id', variant.id);
    // La base no deja borrar una variante con historial: movimientos, producción, ventas o pedidos.
    if (error?.message.includes('violates foreign key')) {
      throw new Error(`No se puede borrar ${variant.sku}: ya tiene movimientos, ventas o pedidos. Podés desactivarla desde Editar.`);
    }
    if (error) throw new Error(friendlyError(error.message));
    if (count === 0) throw new Error('Sólo el dueño o un administrador pueden borrar variantes.');
  });

  const product = products.data?.find((p) => p.id === productId);
  if (!product) {
    return products.isPending ? null : (
      <Card>
        <EmptyState title="Producto no encontrado">
          <Link to="/catalogo" className="text-brand-600 hover:underline">
            Volver al catálogo
          </Link>
        </EmptyState>
      </Card>
    );
  }

  const cost = costs.data?.find((c) => c.product_id === product.id);
  const own = (variants.data ?? []).filter((v) => v.product_id === product.id);
  const stockOf = new Map((stock.data ?? []).map((s) => [s.variant_id, s]));
  const colorById = new Map((colors.data ?? []).map((c) => [c.id, c]));
  const locationName = new Map((locations.data ?? []).map((l) => [l.id, l.name]));
  const adjustRow = adjusting ? stockOf.get(adjusting) : undefined;
  const recipe = cost?.recipe_id ? recipeCosts.data?.find((r) => r.recipe_id === cost.recipe_id) : undefined;
  const money = (v: number | null | undefined) => formatMoney(v, business);
  const units = own.reduce((s, v) => s + Math.max(stockOf.get(v.id)?.on_hand ?? 0, 0), 0);
  const gap = product.list_price != null && cost?.suggested_price != null ? cost.suggested_price - product.list_price : null;

  return (
    <>
      <Link to="/catalogo" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" />
        Catálogo
      </Link>
      <PageHeader
        title={product.name}
        description={`${product.code}${product.active ? '' : ' · inactivo'}${product.description ? ` · ${product.description}` : ''}`}
        actions={
          <>
            {product.source_url && (
              <a href={product.source_url} target="_blank" rel="noreferrer">
                <Button variant="secondary">
                  <ExternalLink className="size-4" />
                  Ver en MakerWorld
                </Button>
              </a>
            )}
            <Link to={`/costos/${product.id}`}>
              <Button variant="secondary">
                <Calculator className="size-4" />
                Costos
              </Button>
            </Link>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4 text-accent-text" />
              Editar
            </Button>
          </>
        }
      />

      <Figures className="mb-4">
        <Figure label="Precio de lista" value={product.list_price != null ? money(product.list_price) : 'Sin precio'} valueClassName={product.list_price == null ? 'text-danger' : undefined} />
        <Figure label="Costo por unidad" value={money(cost?.unit_cost)} hint={recipe ? `Receta: ${recipe.name}` : 'Sin receta: cargala en Costos'} />
        <Figure label="Margen" value={formatPercent(cost?.margin)} valueClassName={marginTone(cost?.margin)} />
        <Figure
          label="Precio sugerido"
          value={money(cost?.suggested_price)}
          hint={
            gap != null && gap > 0 ? (
              <span className="font-semibold text-warning">Estás {money(gap)} por debajo</span>
            ) : (
              `Para un margen de ${formatPercent(settings.data?.target_margin ?? 0.5)}`
            )
          }
        />
      </Figures>

      {recipe && (
        <Card className="mb-6 px-5 py-4">
          <h2 className="mb-3 font-semibold">En qué se va el precio</h2>
          <CostBreakdown split={costSplit(recipe)} price={product.list_price} format={money} />
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader
          title="Variantes"
          hint={own.length ? `${own.length} ${own.length === 1 ? 'variante' : 'variantes'} · ${units} u. en stock` : undefined}
          action={
            <Button variant="outline" className="shrink-0" onClick={() => setVariantForm('new')}>
              <Plus className="size-4" />
              Nueva variante
            </Button>
          }
        />
        {removeVariant.error && (
          <div className="px-5 py-3">
            <ErrorMessage error={removeVariant.error} />
          </div>
        )}
        {own.length === 0 ? (
          <EmptyState title="Sin variantes">
            {product.color_slots > 0
              ? 'Cada combinación de colores se crea sola la primera vez que la producís o la encargás. También podés cargarla acá.'
              : 'Agregá una variante para poder llevar su stock.'}
          </EmptyState>
        ) : (
          <TableShell
            head={
              <>
                <Th>SKU</Th>
                <Th>Colores</Th>
                <Th>Ubicación</Th>
                <Th align="right">Precio</Th>
                <Th align="right">Stock</Th>
                <Th>Estado</Th>
                <Th>Últ. venta</Th>
                <Th />
              </>
            }
          >
            {own.map((v) => {
              const s = stockOf.get(v.id);
              const vColors = (variantColors.data ?? []).filter((vc) => vc.variant_id === v.id).sort((a, b) => a.position - b.position);
              return (
                <tr key={v.id} className={clsx(!v.active && 'opacity-60')}>
                  <Td className="text-xs tracking-wide">{v.sku}</Td>
                  <Td>
                    <span className="flex flex-wrap items-center gap-2">
                      {vColors.length === 0 && <span className="text-muted">—</span>}
                      {vColors.map((vc) => {
                        const c = colorById.get(vc.color_id);
                        return (
                          <span key={vc.position} className="inline-flex items-center gap-1">
                            <ColorSwatch hex={c?.hex ?? null} className="size-3.5" />
                            {c?.name}
                          </span>
                        );
                      })}
                    </span>
                  </Td>
                  <Td className="text-muted">{(v.default_location_id && locationName.get(v.default_location_id)) || 'Principal'}</Td>
                  <Td align="right">{money(v.list_price ?? product.list_price)}</Td>
                  <Td align="right" className="font-display text-base font-bold">
                    {s?.on_hand ?? 0}
                  </Td>
                  <Td>{s && <StockBadge status={s.status} />}</Td>
                  <Td className="text-muted">{formatDay(s?.last_sale_on ?? null, business.locale)}</Td>
                  <Td align="right">
                    <span className="flex justify-end gap-1">
                      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setAdjusting(v.id)}>
                        Ajustar stock
                      </Button>
                      <EditButton label={`Editar variante ${v.sku}`} onClick={() => setVariantForm(v)} />
                      {canDelete && (
                        <DeleteButton
                          label={`Borrar variante ${v.sku}`}
                          onClick={() =>
                            confirm({
                              title: `¿Borrar la variante ${v.sku}?`,
                              message: 'No se puede deshacer.',
                              onConfirm: () => removeVariant.mutate(v),
                            })
                          }
                        />
                      )}
                    </span>
                  </Td>
                </tr>
              );
            })}
          </TableShell>
        )}
      </Card>

      {(history.data?.length ?? 0) > 1 && (
        <Card className="mt-6 max-w-xl overflow-hidden">
          <CardHeader title="Historial de precios" hint="Precio de lista del producto en cada cambio" />
          <ul className="divide-y divide-line">
            {history.data!.map((h, i) => (
              <li key={h.id} className="flex justify-between px-5 py-2.5 text-sm">
                <span className="text-muted">
                  {new Date(h.valid_from).toLocaleDateString(business.locale)}
                  {i === 0 && <span className="ml-2 rounded-full bg-raised px-2 py-0.5 text-xs font-semibold text-ink">Actual</span>}
                </span>
                <span className={i === 0 ? "font-semibold tabular-nums" : "text-muted tabular-nums"}>{money(h.price)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {editing && <ProductForm product={product} onClose={() => setEditing(false)} />}
      {variantForm && <VariantForm product={product} variant={variantForm === 'new' ? null : variantForm} onClose={() => setVariantForm(null)} />}
      {adjustRow && <StockAdjustModal variant={adjustRow} onClose={() => setAdjusting(null)} />}
      {dialog}
    </>
  );
}
