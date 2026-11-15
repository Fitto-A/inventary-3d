import { useMemo } from 'react';
import clsx from 'clsx';
import { uniformColors } from '@inv3d/core';
import { useTable, useVariantStock } from '../lib/data';
import { ColorSwatch } from './ui';

export interface ColorChip {
  id: string;
  name: string;
  hex: string | null;
}

/**
 * Colores de cada variante, en orden y con su muestra. Sale de datos que el panel ya tiene en
 * caché (variant_stock y colors), así que cualquier tabla puede mostrarlos sin otra consulta.
 * Una variante con el mismo color en todas las partes muestra ese color una sola vez.
 */
export function useVariantColors(): (variantId: string | null | undefined) => ColorChip[] {
  const stock = useVariantStock();
  const chipsOf = useColorChips();
  return useMemo(() => {
    const byVariant = new Map((stock.data ?? []).map((v) => [v.variant_id, chipsOf(v.color_ids ?? [])]));
    return (variantId) => (variantId ? (byVariant.get(variantId) ?? []) : []);
  }, [stock.data, chipsOf]);
}

/** Colores a partir de sus ids, para combinaciones que todavía no son una variante. */
export function useColorChips(): (colorIds: string[]) => ColorChip[] {
  const colors = useTable('colors');
  return useMemo(() => {
    const colorById = new Map((colors.data ?? []).map((c) => [c.id, c]));
    return (colorIds) =>
      uniformColors(colorIds).map((id) => {
        const c = colorById.get(id);
        return { id, name: c?.name ?? '?', hex: c?.hex ?? null };
      });
  }, [colors.data]);
}

/**
 * Muestras de color con su nombre: "● Nafta Super  ● Rojo". Con `compact`, solo los círculos
 * (para tablas con mucha información, donde el SKU ya trae la abreviatura): el nombre queda en
 * el tooltip y para lectores de pantalla.
 */
export function ColorList({ colors, compact, className }: { colors: ColorChip[]; compact?: boolean; className?: string }) {
  if (colors.length === 0) return null;
  if (compact) {
    const names = colors.map((c) => c.name).join(', ');
    return (
      <span className={clsx('inline-flex items-center gap-1', className)} title={names}>
        {colors.map((c, i) => (
          <ColorSwatch key={`${c.id}${i}`} hex={c.hex} className="size-3.5" />
        ))}
        <span className="sr-only">{names}</span>
      </span>
    );
  }
  return (
    <span className={clsx('inline-flex flex-wrap items-center gap-x-2.5 gap-y-1', className)}>
      {colors.map((c, i) => (
        <span key={`${c.id}${i}`} className="inline-flex items-center gap-1">
          <ColorSwatch hex={c.hex} className="size-3.5" />
          {c.name}
        </span>
      ))}
    </span>
  );
}
