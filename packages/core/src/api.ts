// Consultas y operaciones compartidas por el panel web y la app móvil.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json, Tables } from './database.types';
import type { ImportPayload } from './import/inventory-sheet';
import { productionSchema, saleSchema, type ProductionInput, type SaleInput } from './schemas';
import type { Membership, OrderStatus, SalesMonthlyRow, StockMovementKind, VariantStockRow } from './types';

export type Client = SupabaseClient<Database>;

// Las vistas se tipan como nullable; algunas columnas numeric pueden llegar como string.
function toNumbers<T>(rows: object[], keys: (keyof T)[]): T[] {
  return rows.map((row) => {
    const copy: Record<string, unknown> = { ...row };
    for (const key of keys) {
      const value = copy[key as string];
      if (typeof value === 'string') copy[key as string] = Number(value);
    }
    return copy as T;
  });
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

// Negocio ------------------------------------------------------------------------------

export async function listMemberships(sb: Client): Promise<Membership[]> {
  return unwrap(
    await sb.from('memberships').select('business_id, user_id, role, businesses (id, name, currency, locale, timezone)'),
  ) as unknown as Membership[];
}

export async function createBusiness(sb: Client, name: string, currency = 'ARS'): Promise<string> {
  return unwrap(await sb.rpc('create_business', { p_name: name, p_currency: currency }));
}

// Stock -----------------------------------------------------------------------------------

export async function listVariantStock(sb: Client, businessId: string): Promise<VariantStockRow[]> {
  const rows = unwrap(
    await sb.from('variant_stock').select('*').eq('business_id', businessId).order('product_name').order('sku'),
  );
  return toNumbers<VariantStockRow>(rows ?? [], ['list_price']).map((r) => ({ ...r, color_ids: r.color_ids ?? [] }));
}

/** Devuelve la variante del producto con esos colores (en orden); si no existe, la crea. */
export async function ensureVariant(sb: Client, businessId: string, productId: string, colorIds: string[]): Promise<string> {
  return unwrap(await sb.rpc('ensure_variant', { p_business_id: businessId, p_product_id: productId, p_color_ids: colorIds }));
}

export async function adjustStock(
  sb: Client,
  businessId: string,
  input: { variantId: string; quantity: number; kind: Extract<StockMovementKind, 'adjustment' | 'waste' | 'return'>; locationId?: string; note?: string },
): Promise<void> {
  unwrap(
    await sb.rpc('adjust_stock', {
      p_business_id: businessId,
      p_variant_id: input.variantId,
      p_quantity: input.quantity,
      p_kind: input.kind,
      p_location_id: input.locationId,
      p_note: input.note,
    }),
  );
}

export async function transferStock(
  sb: Client,
  businessId: string,
  input: { variantId: string; fromLocationId: string; toLocationId: string; quantity: number; note?: string },
): Promise<void> {
  unwrap(
    await sb.rpc('transfer_stock', {
      p_business_id: businessId,
      p_variant_id: input.variantId,
      p_from_location_id: input.fromLocationId,
      p_to_location_id: input.toLocationId,
      p_quantity: input.quantity,
      p_note: input.note,
    }),
  );
}

// Ventas ------------------------------------------------------------------------------------

export async function listSalesMonthly(sb: Client, businessId: string, since: string): Promise<SalesMonthlyRow[]> {
  const rows = unwrap(
    await sb.from('sales_monthly').select('*').eq('business_id', businessId).gte('month', since).order('month'),
  );
  return toNumbers<SalesMonthlyRow>(rows ?? [], ['subtotal', 'discounts', 'revenue', 'fees', 'cost', 'gross_profit', 'net_profit']);
}

export type SaleWithDetails = Tables<'sales'> & {
  customers: { name: string } | null;
  payment_methods: { name: string } | null;
  sales_channels: { name: string } | null;
  sale_items: Tables<'sale_items'>[];
};

export async function listSales(sb: Client, businessId: string, limit = 50): Promise<SaleWithDetails[]> {
  return unwrap(
    await sb
      .from('sales')
      .select('*, customers (name), payment_methods (name), sales_channels (name), sale_items (*)')
      .eq('business_id', businessId)
      .order('number', { ascending: false })
      .limit(limit),
  ) as unknown as SaleWithDetails[];
}

export async function registerSale(sb: Client, businessId: string, sale: SaleInput): Promise<{ id: string; number: number }> {
  const payload = saleSchema.parse(sale);
  return unwrap(await sb.rpc('register_sale', { p_business_id: businessId, p_sale: payload as Json })) as {
    id: string;
    number: number;
  };
}

export async function voidSale(sb: Client, saleId: string, reason?: string): Promise<void> {
  unwrap(await sb.rpc('void_sale', { p_sale_id: saleId, p_reason: reason }));
}

// Producción ----------------------------------------------------------------------------------

export async function registerProduction(sb: Client, businessId: string, input: ProductionInput): Promise<string> {
  const { items, produced_on, printer_id, location_id, notes } = productionSchema.parse(input);
  return unwrap(
    await sb.rpc('register_production', {
      p_business_id: businessId,
      p_items: items as Json,
      p_produced_on: produced_on,
      p_printer_id: printer_id,
      p_location_id: location_id,
      p_notes: notes,
    }),
  );
}

export type ProductionRunWithItems = Tables<'production_runs'> & {
  printers: { name: string } | null;
  production_items: (Tables<'production_items'> & { variants: { sku: string } | null })[];
};

export async function listProductionRuns(sb: Client, businessId: string, limit = 30): Promise<ProductionRunWithItems[]> {
  return unwrap(
    await sb
      .from('production_runs')
      .select('*, printers (name), production_items (*, variants (sku))')
      .eq('business_id', businessId)
      .order('produced_on', { ascending: false })
      .order('number', { ascending: false })
      .limit(limit),
  ) as unknown as ProductionRunWithItems[];
}

// Pedidos --------------------------------------------------------------------------------------

export type OrderWithItems = Tables<'orders'> & {
  customers: { name: string } | null;
  order_items: Tables<'order_items'>[];
};

export async function listOrders(sb: Client, businessId: string): Promise<OrderWithItems[]> {
  return unwrap(
    await sb
      .from('orders')
      .select('*, customers (name), order_items (*)')
      .eq('business_id', businessId)
      .order('number', { ascending: false }),
  ) as unknown as OrderWithItems[];
}

export interface OrderInput {
  customer_id: string | null;
  ordered_on: string;
  due_on: string | null;
  deposit_amount: number;
  discount_amount: number;
  notes: string | null;
  /**
   * variant_id de una variante existente; o product_id + color_ids para una combinación que
   * puede no existir todavía; o ninguno (línea libre con descripción).
   */
  items: {
    variant_id: string | null;
    product_id?: string;
    color_ids?: string[];
    description: string | null;
    quantity: number;
    unit_price: number | null;
  }[];
}

/** Crea o actualiza un pedido con sus ítems (los ítems se reemplazan). */
export async function saveOrder(sb: Client, businessId: string, input: OrderInput, orderId?: string): Promise<string> {
  if (input.items.length === 0) throw new Error('Agregá al menos un producto al pedido');
  const { items: rawItems, ...fields } = input;
  // Las combinaciones nuevas se crean antes de tocar el pedido.
  const items = [];
  for (const { product_id, color_ids, ...item } of rawItems) {
    const variant_id = item.variant_id ?? (product_id ? await ensureVariant(sb, businessId, product_id, color_ids ?? []) : null);
    items.push({ ...item, variant_id });
  }
  let id: string;
  if (orderId) {
    id = orderId;
    unwrap(await sb.from('orders').update(fields).eq('id', id));
    unwrap(await sb.from('order_items').delete().eq('order_id', id));
  } else {
    // El número lo asigna la base.
    const created = unwrap(
      await sb.from('orders').insert({ ...fields, business_id: businessId, number: 0 }).select('id').single(),
    ) as { id: string };
    id = created.id;
  }
  unwrap(await sb.from('order_items').insert(items.map((i) => ({ ...i, business_id: businessId, order_id: id }))));
  return id;
}

export async function setOrderStatus(sb: Client, orderId: string, status: Exclude<OrderStatus, 'delivered'>): Promise<void> {
  unwrap(await sb.from('orders').update({ status }).eq('id', orderId));
}

export async function deliverOrder(
  sb: Client,
  orderId: string,
  opts: { paymentMethodId?: string; channelId?: string; locationId?: string } = {},
): Promise<{ id: string; number: number }> {
  return unwrap(
    await sb.rpc('deliver_order', {
      p_order_id: orderId,
      p_payment_method_id: opts.paymentMethodId,
      p_channel_id: opts.channelId,
      p_location_id: opts.locationId,
    }),
  ) as { id: string; number: number };
}

// Clientes ---------------------------------------------------------------------------------------

export async function createCustomer(sb: Client, businessId: string, name: string): Promise<string> {
  const created = unwrap(
    await sb.from('customers').insert({ business_id: businessId, name: name.trim() }).select('id').single(),
  ) as { id: string };
  return created.id;
}

// Importación ------------------------------------------------------------------------------------

/** Carga una planilla ya convertida con parseInventoryWorkbook. Sólo para un negocio sin datos. */
export async function importWorkbook(sb: Client, businessId: string, payload: ImportPayload): Promise<Record<string, number>> {
  return unwrap(
    await sb.rpc('import_workbook', { p_business_id: businessId, p_data: payload as unknown as Json }),
  ) as Record<string, number>;
}
