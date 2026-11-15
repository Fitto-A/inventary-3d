// Validaciones de los formularios. Coinciden con las que hace la base en las funciones RPC,
// así el usuario ve el error antes de enviar.

import { z } from 'zod';

const uuid = z.uuid();
const isoDate = z.iso.date();
const money = z.number().nonnegative();

export const saleItemSchema = z
  .object({
    variant_id: uuid.optional(),
    description: z.string().trim().optional(),
    quantity: z.number().int().positive('La cantidad tiene que ser mayor a 0'),
    unit_price: money.optional(),
  })
  .refine((i) => i.variant_id || (i.description && i.unit_price !== undefined), {
    message: 'Una línea libre necesita descripción y precio',
  });

export const saleSchema = z
  .object({
    sold_on: isoDate.optional(),
    customer_id: uuid.optional(),
    channel_id: uuid.optional(),
    payment_method_id: uuid.optional(),
    location_id: uuid.optional(),
    discount_amount: money.default(0),
    notes: z.string().trim().optional(),
    order_id: uuid.optional(),
    items: z.array(saleItemSchema).min(1, 'Agregá al menos un producto'),
  })
  .superRefine((sale, ctx) => {
    const subtotal = sale.items.reduce((sum, i) => sum + i.quantity * (i.unit_price ?? 0), 0);
    // Sólo se puede validar si todas las líneas traen precio; si no, lo valida la base.
    if (sale.items.every((i) => i.unit_price !== undefined) && sale.discount_amount > subtotal) {
      ctx.addIssue({ code: 'custom', path: ['discount_amount'], message: 'El descuento supera el subtotal' });
    }
  });
export type SaleInput = z.input<typeof saleSchema>;

// Cada ítem es una variante existente o un producto con sus colores (la base crea la
// variante si esa combinación todavía no existe).
export const productionItemSchema = z
  .object({
    variant_id: uuid.optional(),
    product_id: uuid.optional(),
    color_ids: z.array(uuid).max(8).optional(),
    quantity: z.number().int().nonnegative(),
    failed_quantity: z.number().int().nonnegative().default(0),
    recipe_id: uuid.optional(),
    location_id: uuid.optional(),
  })
  .refine((i) => i.quantity + i.failed_quantity > 0, { message: 'Cargá al menos una unidad' })
  .refine((i) => i.variant_id || i.product_id, { message: 'Falta elegir qué se imprimió' });

export const productionSchema = z.object({
  produced_on: isoDate.optional(),
  printer_id: uuid.optional(),
  location_id: uuid.optional(),
  notes: z.string().trim().optional(),
  items: z.array(productionItemSchema).min(1, 'Agregá al menos una variante'),
});
export type ProductionInput = z.input<typeof productionSchema>;

export const productSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,12}$/, 'Código de hasta 12 letras o números, sin espacios'),
  name: z.string().trim().min(1, 'Poné un nombre'),
  description: z.string().trim().optional(),
  category_id: uuid.nullable().optional(),
  list_price: money.nullable().optional(),
  notes: z.string().trim().optional(),
  color_slots: z.number().int().min(0, 'Entre 0 y 8 colores').max(8, 'Entre 0 y 8 colores').default(0),
  color_slot_labels: z.array(z.string().trim()).max(8).default([]),
});
export type ProductInput = z.input<typeof productSchema>;

export const printerSchema = z.object({
  name: z.string().trim().min(1, 'Poné un nombre'),
  model_id: uuid.nullable().optional(),
  technology: z.enum(['fdm', 'resin']).default('fdm'),
  purchase_price: money.default(0),
  lifetime_hours: z.number().positive('La vida útil tiene que ser mayor a 0').default(5000),
  power_watts: money.default(0),
  maintenance_per_hour: money.default(0),
  hourly_cost_override: money.nullable().optional(),
  is_default: z.boolean().default(false),
});
export type PrinterInput = z.input<typeof printerSchema>;
