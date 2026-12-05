import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asUser, createDb, createUser, one } from './helpers/db';

// Datos tomados de la planilla original para comprobar que los cálculos coinciden.
async function seedCatalog(db: PGlite, userId: string, businessId: string) {
  return asUser(db, userId, async (tx) => {
    const id = async (sql: string, params: unknown[]) => (await one<{ id: string }>(tx, sql, params)).id;

    const pla = await id(`select id from materials where business_id = $1 and name = 'PLA'`, [businessId]);
    // Rollos en stock de "Materia prima": promedio 21.588,89 por kg.
    for (const price of [25500, 19150, 19150, 27000, 27000, 27000, 16500, 16500, 16500]) {
      await tx.query(`insert into material_lots (business_id, material_id, price) values ($1, $2, $3)`, [businessId, pla, price]);
    }
    // Un rollo terminado no cuenta para el promedio.
    await tx.query(`insert into material_lots (business_id, material_id, price, in_stock) values ($1, $2, 99999, false)`, [businessId, pla]);

    const bag = await id(`insert into supplies (business_id, name, unit_cost) values ($1, 'Bolsa', 30) returning id`, [businessId]);
    const card = await id(`insert into supplies (business_id, name, unit_cost) values ($1, 'Tarjeta 14x7', 140) returning id`, [businessId]);
    await tx.query(
      `insert into printers (business_id, name, hourly_cost_override, is_default) values ($1, 'Impresora', 162.03, true)`,
      [businessId],
    );

    const product = await id(
      `insert into products (business_id, code, name, list_price) values ($1, 'TIB', 'Tiburón articulado', 6000) returning id`,
      [businessId],
    );
    const recipe = await id(
      `insert into recipes (business_id, product_id, name, units_per_plate, plate_minutes)
       values ($1, $2, 'Simple', 1, 70) returning id`,
      [businessId, product],
    );
    await tx.query(
      `insert into recipe_materials (business_id, recipe_id, material_id, grams, waste_grams) values ($1, $2, $3, 20.47, 3.53)`,
      [businessId, recipe, pla],
    );
    await tx.query(
      `insert into recipe_supplies (business_id, recipe_id, supply_id) values ($1, $2, $3), ($1, $2, $4)`,
      [businessId, recipe, bag, card],
    );
    await tx.query(`update products set default_recipe_id = $1 where id = $2`, [recipe, product]);

    const blue = await id(`select id from colors where business_id = $1 and code = 'AZU'`, [businessId]);
    const variant = await id(
      `insert into variants (business_id, product_id, sku, low_stock_threshold) values ($1, $2, 'TIB-AZU', 1) returning id`,
      [businessId, product],
    );
    await tx.query(`insert into variant_colors (business_id, variant_id, position, color_id) values ($1, $2, 1, $3)`, [
      businessId,
      variant,
      blue,
    ]);

    const mp = await id(`update payment_methods set fee_pct = 6 where business_id = $1 and name = 'Mercado Pago' returning id`, [
      businessId,
    ]);
    const locations = await tx.query<{ id: string; name: string }>(`select id, name from locations where business_id = $1`, [
      businessId,
    ]);
    const location = (name: string) => locations.rows.find((l) => l.name === name)!.id;

    return { pla, product, recipe, variant, mp, local: location('Local'), deposito: location('Depósito') };
  });
}

describe('base de datos', () => {
  let db: PGlite;
  let owner: string;
  let stranger: string;
  let businessId: string;
  let c: Awaited<ReturnType<typeof seedCatalog>>;

  const stockOf = (variantId: string) =>
    asUser(db, owner, (tx) =>
      one<{ on_hand: number; reserved: number; available: number; to_print: number; status: string }>(
        tx,
        'select on_hand, reserved, available, to_print, status from variant_stock where variant_id = $1',
        [variantId],
      ),
    );

  beforeAll(async () => {
    db = await createDb();
    owner = await createUser(db, 'owner@test.com');
    stranger = await createUser(db, 'otro@test.com');
    businessId = await asUser(db, owner, async (tx) =>
      (await one<{ id: string }>(tx, `select create_business('Figuras 3D') as id`)).id,
    );
    c = await seedCatalog(db, owner, businessId);
  });

  it('crear un negocio deja al usuario como dueño y carga valores por defecto', async () => {
    const row = await asUser(db, owner, (tx) =>
      one<{ role: string; locations: number; colors: number; settings: number }>(
        tx,
        `select (select role from memberships where business_id = $1) as role,
                (select count(*)::int from locations where business_id = $1) as locations,
                (select count(*)::int from colors where business_id = $1) as colors,
                (select count(*)::int from business_settings where business_id = $1) as settings`,
        [businessId],
      ),
    );
    expect(row).toEqual({ role: 'owner', locations: 2, colors: 12, settings: 1 });
  });

  it('otro usuario no ve ni puede escribir datos del negocio', async () => {
    const seen = await asUser(db, stranger, (tx) =>
      one<{ n: number }>(tx, 'select count(*)::int as n from products where business_id = $1', [businessId]),
    );
    expect(seen.n).toBe(0);

    await expect(
      asUser(db, stranger, (tx) =>
        tx.query(`insert into products (business_id, code, name) values ($1, 'X', 'Intruso')`, [businessId]),
      ),
    ).rejects.toThrow(/row-level security/);

    await expect(
      asUser(db, stranger, (tx) =>
        tx.query(`select register_sale($1, $2)`, [businessId, { items: [{ variant_id: c.variant, quantity: 1 }] }]),
      ),
    ).rejects.toThrow(/No tenés acceso/);
  });

  it('el costo de la receta coincide con la planilla (Tiburón: $877,17)', async () => {
    const cost = await asUser(db, owner, (tx) =>
      one<{ material_cost: string; machine_cost: string; supplies_cost: string; total_cost: string }>(
        tx,
        'select material_cost, machine_cost, supplies_cost, total_cost from recipe_costs where recipe_id = $1',
        [c.recipe],
      ),
    );
    expect(Number(cost.material_cost)).toBeCloseTo(518.13, 2);
    expect(Number(cost.machine_cost)).toBeCloseTo(189.04, 2);
    expect(Number(cost.supplies_cost)).toBe(170);
    expect(Number(cost.total_cost)).toBeCloseTo(877.17, 2);

    const product = await asUser(db, owner, (tx) =>
      one<{ margin: string }>(tx, 'select margin from product_costs where product_id = $1', [c.product]),
    );
    expect(Number(product.margin)).toBeCloseTo(0.8538, 4);
  });

  it('el costo por hora de la impresora se calcula si no tiene valor fijo', async () => {
    const row = await asUser(db, owner, async (tx) => {
      await tx.query('update business_settings set kwh_price = 100 where business_id = $1', [businessId]);
      await tx.query(
        `insert into printers (business_id, name, purchase_price, lifetime_hours, power_watts, maintenance_per_hour)
         values ($1, 'P1S', 1000000, 5000, 110, 10)`,
        [businessId],
      );
      return one<{ hourly_cost: string }>(
        tx,
        `select hourly_cost from printer_hourly_costs where business_id = $1 and name = 'P1S'`,
        [businessId],
      );
    });
    // (1.000.000 / 5000 h + 0,11 kW × $100 + $10) × 1,05 de fallas (valor de una impresora nueva)
    expect(Number(row.hourly_cost)).toBeCloseTo((200 + 11 + 10) * 1.05, 4);
  });

  it('producción suma stock y la venta lo descuenta, con costo y comisión congelados', async () => {
    await asUser(db, owner, (tx) =>
      tx.query('select register_production($1, $2)', [businessId, JSON.stringify([{ variant_id: c.variant, quantity: 3, failed_quantity: 1 }])]),
    );
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 3, status: 'ok' });

    const sale = await asUser(db, owner, async (tx) =>
      (
        await one<{ r: { id: string; number: number } }>(tx, 'select register_sale($1, $2) as r', [
          businessId,
          {
            payment_method_id: c.mp,
            discount_amount: 1000,
            items: [{ variant_id: c.variant, quantity: 2 }],
          },
        ])
      ).r,
    );
    expect(sale.number).toBe(1);

    const row = await asUser(db, owner, (tx) =>
      one<{ subtotal: string; total: string; fee_amount: string; unit_cost: string; description: string }>(
        tx,
        `select s.subtotal, s.total, s.fee_amount, i.unit_cost, i.description
           from sales s join sale_items i on i.sale_id = s.id where s.id = $1`,
        [sale.id],
      ),
    );
    expect(Number(row.subtotal)).toBe(12000);
    expect(Number(row.total)).toBe(11000);
    expect(Number(row.fee_amount)).toBe(660); // 6% de Mercado Pago sobre 11.000
    expect(Number(row.unit_cost)).toBeCloseTo(877.17, 2);
    expect(row.description).toBe('Tiburón articulado — Azul');
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 1, status: 'low' });

    // Si sube el filamento, la venta vieja conserva su costo.
    await asUser(db, owner, (tx) => tx.query('update material_lots set price = price * 2 where material_id = $1', [c.pla]));
    const after = await asUser(db, owner, (tx) =>
      one<{ unit_cost: string }>(tx, 'select unit_cost from sale_items where sale_id = $1', [sale.id]),
    );
    expect(Number(after.unit_cost)).toBeCloseTo(877.17, 2);

    const month = await asUser(db, owner, (tx) =>
      one<{ operations: number; units: number; revenue: string; net_profit: string }>(
        tx,
        'select operations, units, revenue, net_profit from sales_monthly where business_id = $1',
        [businessId],
      ),
    );
    expect(month.operations).toBe(1);
    expect(month.units).toBe(2);
    expect(Number(month.revenue)).toBe(11000);
    expect(Number(month.net_profit)).toBeCloseTo(11000 - 2 * 877.168 - 660, 1);
  });

  it('las ventas y movimientos no se pueden escribir directo desde la app', async () => {
    await expect(
      asUser(db, owner, (tx) =>
        tx.query(
          `insert into stock_movements (business_id, variant_id, location_id, quantity, kind) values ($1, $2, $3, 100, 'adjustment')`,
          [businessId, c.variant, c.local],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('anular una venta devuelve el stock', async () => {
    const sale = await asUser(db, owner, async (tx) =>
      (await one<{ r: { id: string } }>(tx, 'select register_sale($1, $2) as r', [businessId, { items: [{ variant_id: c.variant, quantity: 1 }] }])).r,
    );
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 0, status: 'out_of_stock' });

    await asUser(db, owner, (tx) => tx.query('select void_sale($1, $2)', [sale.id, 'Error de carga']));
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 1 });
    await expect(asUser(db, owner, (tx) => tx.query('select void_sale($1)', [sale.id]))).rejects.toThrow(/ya estaba anulada/);
  });

  it('no deja vender ni dar de baja más de lo que hay', async () => {
    const salesBefore = await one<{ n: number }>(db, 'select count(*)::int as n from sales where business_id = $1', [businessId]);

    // Queda 1 en stock: vender 2 se frena, y también 1 + 1 en dos líneas de la misma venta.
    for (const items of [
      [{ variant_id: c.variant, quantity: 2 }],
      [
        { variant_id: c.variant, quantity: 1 },
        { variant_id: c.variant, quantity: 1 },
      ],
    ]) {
      await expect(asUser(db, owner, (tx) => tx.query('select register_sale($1, $2)', [businessId, { items }]))).rejects.toThrow(
        /No hay stock suficiente de Tiburón articulado — Azul/,
      );
    }
    await expect(
      asUser(db, owner, (tx) => tx.query(`select adjust_stock($1, $2, -5, 'waste')`, [businessId, c.variant])),
    ).rejects.toThrow(/No hay stock suficiente/);

    // La venta frenada no deja nada a medias.
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 1 });
    const salesAfter = await one<{ n: number }>(db, 'select count(*)::int as n from sales where business_id = $1', [businessId]);
    expect(salesAfter.n).toBe(salesBefore.n);
  });

  it('transferir entre ubicaciones no cambia el total', async () => {
    await asUser(db, owner, (tx) => tx.query('select transfer_stock($1, $2, $3, $4, 1)', [businessId, c.variant, c.local, c.deposito]));
    const byLocation = await asUser(db, owner, (tx) =>
      tx.query<{ location_id: string; on_hand: number }>('select location_id, on_hand from stock_by_location where variant_id = $1', [
        c.variant,
      ]),
    );
    expect(byLocation.rows.find((r) => r.location_id === c.deposito)?.on_hand).toBe(1);
    expect(byLocation.rows.find((r) => r.location_id === c.local)?.on_hand).toBe(0);
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 1 });
  });

  it('un pedido reserva stock, calcula qué imprimir y al entregarse se convierte en venta', async () => {
    const order = await asUser(db, owner, async (tx) => {
      const o = await one<{ id: string; number: number }>(
        tx,
        `insert into orders (business_id, discount_amount) values ($1, 500) returning id, number`,
        [businessId],
      );
      await tx.query(`insert into order_items (business_id, order_id, variant_id, quantity) values ($1, $2, $3, 3)`, [
        businessId,
        o.id,
        c.variant,
      ]);
      await tx.query(`insert into order_items (business_id, order_id, description, quantity, unit_price) values ($1, $2, 'Tabla silábica', 1, 5000)`, [
        businessId,
        o.id,
      ]);
      return o;
    });
    expect(order.number).toBe(1);
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 1, reserved: 3, available: -2, to_print: 2 });

    await expect(
      asUser(db, owner, (tx) => tx.query(`update orders set status = 'delivered' where id = $1`, [order.id])),
    ).rejects.toThrow(/deliver_order/);

    await asUser(db, owner, (tx) =>
      tx.query('select register_production($1, $2)', [businessId, JSON.stringify([{ variant_id: c.variant, quantity: 2 }])]),
    );
    const sale = await asUser(db, owner, async (tx) =>
      (await one<{ r: { id: string } }>(tx, 'select deliver_order($1) as r', [order.id])).r,
    );

    const result = await asUser(db, owner, (tx) =>
      one<{ status: string; sale_id: string; total: string; lines: number }>(
        tx,
        `select o.status, o.sale_id, s.total, (select count(*)::int from sale_items where sale_id = s.id) as lines
           from orders o join sales s on s.id = o.sale_id where o.id = $1`,
        [order.id],
      ),
    );
    expect(result).toMatchObject({ status: 'delivered', sale_id: sale.id, lines: 2 });
    expect(Number(result.total)).toBe(3 * 6000 + 5000 - 500);
    expect(await stockOf(c.variant)).toMatchObject({ on_hand: 0, reserved: 0, to_print: 0 });
  });

  it('un operador edita ítems de pedidos pero no borra productos', async () => {
    const operator = await createUser(db, 'operador@test.com');
    await asUser(db, owner, (tx) =>
      tx.query(`insert into memberships (business_id, user_id, role) values ($1, $2, 'operator')`, [businessId, operator]),
    );
    const deleted = await asUser(db, operator, async (tx) => {
      const o = await one<{ id: string }>(tx, `insert into orders (business_id) values ($1) returning id`, [businessId]);
      await tx.query(`insert into order_items (business_id, order_id, variant_id, quantity) values ($1, $2, $3, 1)`, [businessId, o.id, c.variant]);
      return (await tx.query('delete from order_items where order_id = $1', [o.id])).affectedRows;
    });
    expect(deleted).toBe(1);

    const productsDeleted = await asUser(db, operator, async (tx) =>
      (await tx.query('delete from products where id = $1', [c.product])).affectedRows,
    );
    expect(productsDeleted).toBe(0);
  });

  it('cada cambio de precio queda en el historial', async () => {
    const rows = await asUser(db, owner, async (tx) => {
      await tx.query('update products set list_price = 6500 where id = $1', [c.product]);
      return tx.query<{ price: string }>('select price from price_history where product_id = $1 order by id', [c.product]);
    });
    expect(rows.rows.map((r) => Number(r.price))).toEqual([6000, 6500]);
  });

  it('solo se borran variantes sin historial, y solo dueño o admin', async () => {
    const staff = await createUser(db, 'operador2@test.com');
    const { unused, used } = await asUser(db, owner, async (tx) => {
      await tx.query(`insert into memberships (business_id, user_id, role) values ($1, $2, 'operator')`, [businessId, staff]);
      const id = async (sql: string, params: unknown[]) => (await one<{ id: string }>(tx, sql, params)).id;
      const product = await id(`insert into products (business_id, code, name) values ($1, 'BORR', 'Para borrar') returning id`, [businessId]);
      const variant = (sku: string) =>
        id(`insert into variants (business_id, product_id, sku, list_price) values ($1, $2, $3, 100) returning id`, [businessId, product, sku]);
      const unused = await variant('BORR-A');
      const used = await variant('BORR-B');
      const color = await id(`select id from colors where business_id = $1 and code = 'AZU'`, [businessId]);
      await tx.query(`insert into variant_colors (business_id, variant_id, position, color_id) values ($1, $2, 1, $3)`, [businessId, unused, color]);
      await tx.query('select register_production($1, $2)', [businessId, JSON.stringify([{ variant_id: used, quantity: 1 }])]);
      return { unused, used };
    });
    const remove = (user: string, variantId: string) =>
      asUser(db, user, async (tx) => (await tx.query('delete from variants where id = $1', [variantId])).affectedRows);

    expect(await remove(staff, unused)).toBe(0);
    await expect(remove(owner, used)).rejects.toThrow(/violates foreign key/);
    expect(await remove(owner, unused)).toBe(1);
  });

  describe('variantes bajo demanda', () => {
    let fidget: string;
    const color = (code: string) =>
      asUser(db, owner, async (tx) => (await one<{ id: string }>(tx, 'select id from colors where business_id = $1 and code = $2', [businessId, code])).id);
    const produce = (items: object[]) =>
      asUser(db, owner, (tx) => tx.query('select register_production($1, $2)', [businessId, JSON.stringify(items)]));
    const variantsOf = (productId: string) =>
      asUser(db, owner, async (tx) =>
        (
          await tx.query<{ id: string; sku: string; low_stock_threshold: number; active: boolean }>(
            'select id, sku, low_stock_threshold, active from variants where product_id = $1 order by created_at, sku',
            [productId],
          )
        ).rows,
      );

    beforeAll(async () => {
      fidget = await asUser(db, owner, async (tx) =>
        (
          await one<{ id: string }>(
            tx,
            `insert into products (business_id, code, name, color_slots, color_slot_labels)
             values ($1, 'FIDG', 'Fidget con rueda', 2, '{Cuerpo,Rueda}') returning id`,
            [businessId],
          )
        ).id,
      );
    });

    it('una variante cargada a mano ajusta la cantidad de colores del producto', async () => {
      const row = await asUser(db, owner, (tx) => one<{ color_slots: number }>(tx, 'select color_slots from products where id = $1', [c.product]));
      expect(row.color_slots).toBe(1);
    });

    it('producir una combinación nueva crea la variante con su SKU, sin aviso de stock', async () => {
      const [bla, ama] = await Promise.all([color('BLA'), color('AMA')]);
      await produce([{ product_id: fidget, color_ids: [bla, ama], quantity: 2 }]);

      const variants = await variantsOf(fidget);
      expect(variants).toMatchObject([{ sku: 'FIDG-BLA-AMA', low_stock_threshold: 0, active: true }]);
      const stock = await asUser(db, owner, (tx) =>
        one<{ on_hand: number; colors: string; color_ids: string[]; status: string }>(
          tx,
          'select on_hand, colors, color_ids, status from variant_stock where variant_id = $1',
          [variants[0]!.id],
        ),
      );
      expect(stock).toEqual({ on_hand: 2, colors: 'Blanco, Amarillo', color_ids: [bla, ama], status: 'ok' });

      // La misma combinación otra vez suma a la misma variante; con los colores invertidos es otra.
      await produce([
        { product_id: fidget, color_ids: [bla, ama], quantity: 3 },
        { product_id: fidget, color_ids: [ama, bla], quantity: 1 },
      ]);
      expect((await variantsOf(fidget)).map((v) => v.sku)).toEqual(['FIDG-BLA-AMA', 'FIDG-AMA-BLA']);
      expect(await stockOf(variants[0]!.id)).toMatchObject({ on_hand: 5 });
    });

    it('ensure_variant reactiva una variante desactivada y evita SKU repetidos', async () => {
      const [bla, ama, neg, roj] = await Promise.all([color('BLA'), color('AMA'), color('NEG'), color('ROJ')]);
      const existing = (await variantsOf(fidget))[0]!;
      await asUser(db, owner, (tx) => tx.query('update variants set active = false where id = $1', [existing.id]));
      const again = await asUser(db, owner, async (tx) =>
        (await one<{ id: string }>(tx, 'select ensure_variant($1, $2, $3) as id', [businessId, fidget, [bla, ama]])).id,
      );
      expect(again).toBe(existing.id);
      expect((await variantsOf(fidget))[0]).toMatchObject({ active: true });

      // Un SKU ya usado por otra variante (cargada a mano sin colores) no se pisa.
      await asUser(db, owner, (tx) =>
        tx.query(`insert into variants (business_id, product_id, sku) values ($1, $2, 'FIDG-NEG-ROJ')`, [businessId, fidget]),
      );
      await produce([{ product_id: fidget, color_ids: [neg, roj], quantity: 1 }]);
      expect((await variantsOf(fidget)).map((v) => v.sku)).toContain('FIDG-NEG-ROJ-2');
    });

    it('rechaza combinaciones incompletas y negocios ajenos', async () => {
      const bla = await color('BLA');
      await expect(produce([{ product_id: fidget, color_ids: [bla], quantity: 1 }])).rejects.toThrow(/lleva 2 color/);
      await expect(produce([{ quantity: 1 }])).rejects.toThrow(/variante o un producto/);
      await expect(
        asUser(db, stranger, (tx) => tx.query('select ensure_variant($1, $2, $3)', [businessId, fidget, [bla, bla]])),
      ).rejects.toThrow(/No tenés acceso/);
    });
  });
});
