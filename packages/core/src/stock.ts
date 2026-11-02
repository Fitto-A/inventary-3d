// Estado de stock de una variante. Replica la columna `status` de la vista variant_stock.

export const STOCK_STATUSES = ['ok', 'low', 'out_of_stock', 'made_to_order', 'review'] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  ok: 'OK',
  low: 'Bajo',
  out_of_stock: 'Sin stock',
  made_to_order: 'A pedido',
  review: 'Revisar',
};

export function stockStatus(onHand: number, lowStockThreshold: number): StockStatus {
  if (onHand < 0) return 'review';
  if (lowStockThreshold === 0) return onHand === 0 ? 'made_to_order' : 'ok';
  if (onHand === 0) return 'out_of_stock';
  if (onHand <= lowStockThreshold) return 'low';
  return 'ok';
}

/** Unidades a imprimir para cubrir los pedidos abiertos. */
export function toPrint(onHand: number, reserved: number): number {
  return Math.max(0, reserved - Math.max(onHand, 0));
}
