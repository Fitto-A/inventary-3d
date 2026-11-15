// Variantes elegidas en pantalla. Una variante es producto + colores en orden: si la
// combinación ya existe se usa esa; si no, se manda el producto con sus colores y la base
// crea la variante al guardar (ver ensure_variant).

import { buildSku } from './sku';
import type { VariantStockRow } from './types';

export interface ColorOption {
  id: string;
  name: string;
  code: string;
  hex: string | null;
  active: boolean;
}

export interface ProductOption {
  id: string;
  code: string;
  name: string;
  list_price: number | null;
  color_slots: number;
  color_slot_labels: string[];
  active: boolean;
}

export interface VariantChoice {
  /** Identifica la línea: el id de la variante o, si es nueva, producto + colores. */
  key: string;
  /** null = combinación nueva; se crea al guardar. */
  variant_id: string | null;
  product_id: string;
  color_ids: string[];
  product_name: string;
  sku: string;
  colors: string | null;
  on_hand: number;
  list_price: number | null;
}

/** Lo que esperan register_production y saveOrder para identificar la variante. */
export type VariantRef = { variant_id: string } | { product_id: string; color_ids: string[] };

export function slotLabel(product: Pick<ProductOption, 'color_slot_labels'>, index: number): string {
  return product.color_slot_labels[index]?.trim() || `Color ${index + 1}`;
}

export function choiceFromVariant(v: VariantStockRow): VariantChoice {
  return {
    key: v.variant_id,
    variant_id: v.variant_id,
    product_id: v.product_id,
    color_ids: v.color_ids ?? [],
    product_name: v.product_name,
    sku: v.sku,
    colors: v.colors,
    on_hand: v.on_hand,
    list_price: v.list_price,
  };
}

function sameColors(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * Si todas las partes tienen el mismo color, ese color solo: un Dino de 2 colores impreso
 * entero en naranja es "de un solo color" (SKU DINO-NAR). Igual que private.uniform_colors.
 */
export function uniformColors(colorIds: string[]): string[] {
  const [first] = colorIds;
  return first !== undefined && colorIds.length > 1 && colorIds.every((id) => id === first) ? [first] : colorIds;
}

/**
 * Resuelve producto + colores: la variante existente con esos colores (prefiere la
 * combinación exacta y una activa) o una combinación nueva con el SKU que le va a poner la base.
 */
export function resolveCombination(
  stock: VariantStockRow[],
  product: ProductOption,
  colorIds: string[],
  colors: ColorOption[],
): VariantChoice {
  const key = uniformColors(colorIds);
  const existing = stock
    .filter((v) => v.product_id === product.id && sameColors(uniformColors(v.color_ids ?? []), key))
    .sort(
      (a, b) =>
        Number(sameColors(b.color_ids ?? [], colorIds)) - Number(sameColors(a.color_ids ?? [], colorIds)) ||
        Number(b.active) - Number(a.active),
    )[0];
  if (existing) return choiceFromVariant(existing);

  const picked = key.map((id) => colors.find((c) => c.id === id));
  return {
    key: `new:${product.id}:${colorIds.join(',')}`,
    variant_id: null,
    product_id: product.id,
    color_ids: colorIds,
    product_name: product.name,
    sku: buildSku(product.code, picked.map((c) => c?.code ?? '')),
    colors: picked.map((c) => c?.name ?? '?').join(', ') || null,
    on_hand: 0,
    list_price: product.list_price,
  };
}

export function variantRef(choice: VariantChoice): VariantRef {
  return choice.variant_id ? { variant_id: choice.variant_id } : { product_id: choice.product_id, color_ids: choice.color_ids };
}
