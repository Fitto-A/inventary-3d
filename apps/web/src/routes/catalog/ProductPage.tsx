import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calculator, Pencil, Plus } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatPercent, type Tables } from '@inv3d/core';
import { TableShell, Td, Th } from '../../components/forms';
import { Button, Card, EmptyState, PageHeader, StockBadge } from '../../components/ui';
import { useTable, useVariantStock, useView } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { formatDay } from '../sell/SalesHistory';
import { StockAdjustModal } from '../StockAdjustModal';
import { marginTone } from './CatalogPage';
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
            <Link to={`/costos/${product.id}`}>
              <Button variant="secondary">
                <Calculator className="size-4" />
                Costos
              </Button>
            </Link>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              Editar
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted">Precio de lista</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(product.list_price, business)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Costo unitario</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(cost?.unit_cost, business)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Margen</p>
          <p className={clsx('mt-1 text-xl font-semibold', marginTone(cost?.margin))}>{formatPercent(cost?.margin)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Precio sugerido</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(cost?.suggested_price, business)}</p>
        </Card>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Variantes</h2>
        <Button variant="secondary" onClick={() => setVariantForm('new')}>
          <Plus className="size-4" />
          Nueva variante
        </Button>
      </div>
      <Card className="overflow-hidden">
        {own.length === 0 ? (
          <EmptyState title="Sin variantes">Agregá una variante por cada combinación de colores que vendés.</EmptyState>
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
                  <Td className="font-mono text-xs">{v.sku}</Td>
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
                  <Td align="right">{formatMoney(v.list_price ?? product.list_price, business)}</Td>
                  <Td align="right" className="font-semibold">
                    {s?.on_hand ?? 0}
                  </Td>
                  <Td>{s && <StockBadge status={s.status} />}</Td>
                  <Td className="text-muted">{formatDay(s?.last_sale_on ?? null, business.locale)}</Td>
                  <Td align="right">
                    <span className="flex justify-end gap-1">
                      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setAdjusting(v.id)}>
                        Ajustar stock
                      </Button>
                      <Button variant="ghost" className="px-2 py-1" aria-label="Editar variante" onClick={() => setVariantForm(v)}>
                        <Pencil className="size-4" />
                      </Button>
                    </span>
                  </Td>
                </tr>
              );
            })}
          </TableShell>
        )}
      </Card>

      {(history.data?.length ?? 0) > 1 && (
        <>
          <h2 className="mb-3 mt-8 font-semibold">Historial de precios</h2>
          <Card className="divide-y divide-line">
            {history.data!.map((h) => (
              <div key={h.id} className="flex justify-between px-5 py-2.5 text-sm">
                <span className="text-muted">{new Date(h.valid_from).toLocaleDateString(business.locale)}</span>
                <span className="font-medium tabular-nums">{formatMoney(h.price, business)}</span>
              </div>
            ))}
          </Card>
        </>
      )}

      {editing && <ProductForm product={product} onClose={() => setEditing(false)} />}
      {variantForm && <VariantForm product={product} variant={variantForm === 'new' ? null : variantForm} onClose={() => setVariantForm(null)} />}
      {adjustRow && <StockAdjustModal variant={adjustRow} onClose={() => setAdjusting(null)} />}
    </>
  );
}
