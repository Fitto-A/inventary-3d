// Tipos de las vistas y tablas que consumen las apps.
// Cuando haya un proyecto de Supabase vinculado, se reemplazan por los tipos generados
// (`npm run db:types`) y estas interfaces pasan a derivarse de ellos.

import type { StockStatus } from './stock';

export type MemberRole = 'owner' | 'admin' | 'operator';
export type OrderStatus = 'pending' | 'in_production' | 'ready' | 'delivered' | 'cancelled';
export type StockMovementKind =
  | 'initial'
  | 'production'
  | 'sale'
  | 'sale_void'
  | 'return'
  | 'adjustment'
  | 'waste'
  | 'transfer';

export interface Business {
  id: string;
  name: string;
  currency: string;
  locale: string;
  timezone: string;
}

export interface Membership {
  business_id: string;
  user_id: string;
  role: MemberRole;
  businesses: Business;
}

export interface VariantStockRow {
  variant_id: string;
  business_id: string;
  product_id: string;
  sku: string;
  product_code: string;
  product_name: string;
  category_id: string | null;
  category_name: string | null;
  colors: string | null;
  /** Ids de los colores en orden (posición 1, 2…). */
  color_ids: string[];
  list_price: number | null;
  low_stock_threshold: number;
  active: boolean;
  on_hand: number;
  produced: number;
  sold: number;
  reserved: number;
  available: number;
  to_print: number;
  last_production_on: string | null;
  last_sale_on: string | null;
  status: StockStatus;
}

export interface SalesMonthlyRow {
  business_id: string;
  month: string;
  operations: number;
  units: number;
  subtotal: number;
  discounts: number;
  revenue: number;
  fees: number;
  cost: number;
  gross_profit: number;
  net_profit: number;
}

export interface ProductCostRow {
  product_id: string;
  business_id: string;
  code: string;
  name: string;
  list_price: number | null;
  recipe_id: string | null;
  unit_cost: number | null;
  margin: number | null;
  suggested_price: number | null;
}

export interface OrderStatusInfo {
  label: string;
  open: boolean;
}

export const ORDER_STATUS: Record<OrderStatus, OrderStatusInfo> = {
  pending: { label: 'Pendiente', open: true },
  in_production: { label: 'En impresión', open: true },
  ready: { label: 'Listo', open: true },
  delivered: { label: 'Entregado', open: false },
  cancelled: { label: 'Cancelado', open: false },
};
