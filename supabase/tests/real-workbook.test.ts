// Importa la planilla real y compara con los totales que calculaba la hoja RESUMEN.
// La planilla no se versiona: el test se saltea si no está. Para usar otro archivo:
//   INV3D_WORKBOOK=/ruta/a/planilla.xlsx npm test

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type { PGlite } from '@electric-sql/pglite';
import { parseInventoryWorkbook, workbookToData, type ParsedWorkbook, type WorkbookData } from '@inv3d/core';
import { asUser, createDb, createUser, one } from './helpers/db';

const workbookPath = process.env.INV3D_WORKBOOK ?? join(import.meta.dirname, '..', '..', '3D - Inventario Stock .xlsx');

describe.skipIf(!existsSync(workbookPath))('importación de la planilla real', () => {
  let db: PGlite;
  let owner: string;
  let businessId: string;
  let parsed: ParsedWorkbook;
  let data: WorkbookData;
  let counts: Record<string, number>;

  const q = <T>(sql: string) => asUser(db, owner, (tx) => one<T>(tx, sql, [businessId]));

  beforeAll(async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(workbookPath);
    data = workbookToData(wb);
    parsed = parseInventoryWorkbook(data);

    db = await createDb();
    owner = await createUser(db, 'owner@test.com');
    businessId = await asUser(db, owner, async (tx) => (await one<{ id: string }>(tx, `select create_business('Figuras 3D') as id`)).id);
    counts = await asUser(db, owner, async (tx) =>
      (await one<{ r: Record<string, number> }>(tx, 'select import_workbook($1, $2) as r', [businessId, parsed.payload])).r,
    );
    console.log('Importado:', counts);
    console.log('Avisos:\n' + parsed.warnings.map((w) => `  ${w.sheet}${w.row ? ` fila ${w.row}` : ''}: ${w.message}`).join('\n'));
  });

  it('importa catálogo y documentos', () => {
    expect(counts.products).toBe(25);
    expect(counts.sales).toBe(5);
    expect(counts.orders).toBe(2);
    expect(counts.variants).toBeGreaterThanOrEqual(39);
  });

  it('las marcas de los rollos pasan a la lista de marcas, sin repetirse', async () => {
    const row = await q<{ lots_linked: number; brands: number; distinct_names: number }>(
      `select count(*) filter (where l.brand_id is not null)::int as lots_linked,
              (select count(*)::int from filament_brands b where b.business_id = $1) as brands,
              (select count(distinct lower(name))::int from filament_brands b where b.business_id = $1) as distinct_names
         from material_lots l where l.business_id = $1`,
    );
    const expected = new Set(parsed.payload.material_lots.map((l) => l.brand?.trim().toLowerCase()).filter(Boolean));
    expect(row.brands).toBe(expected.size);
    expect(row.distinct_names).toBe(row.brands);
    expect(row.lots_linked).toBe(parsed.payload.material_lots.filter((l) => l.brand?.trim()).length);
  });

  it('ventas: facturado, operaciones, unidades y descuentos iguales a RESUMEN', async () => {
    const row = await q<{ revenue: string; operations: number; units: number; discounts: string; gross_profit: string }>(
      'select sum(revenue) as revenue, sum(operations)::int as operations, sum(units)::int as units, sum(discounts) as discounts, sum(gross_profit) as gross_profit from sales_monthly where business_id = $1',
    );
    expect(Number(row.revenue)).toBe(76500);
    expect(row.operations).toBe(5);
    expect(row.units).toBe(19);
    expect(Number(row.discounts)).toBe(8000);
    // "Ganancia estimada total" de RESUMEN: 56.810,21
    expect(Number(row.gross_profit)).toBeCloseTo(56810.21, 0);
  });

  it('stock: unidades, sin stock y bajo iguales a RESUMEN', async () => {
    const row = await q<{ units: number; out: number; low: number; review: number; produced: number }>(
      `select sum(greatest(on_hand, 0))::int as units,
              count(*) filter (where status = 'out_of_stock')::int as out,
              count(*) filter (where status = 'low')::int as low,
              count(*) filter (where status = 'review')::int as review,
              sum(produced)::int as produced
         from variant_stock where business_id = $1`,
    );
    expect(row).toEqual({ units: 45, out: 8, low: 6, review: 0, produced: 27 });
  });

  it('costos: margen del Tiburón igual a PRODUCTOS', async () => {
    const row = await q<{ unit_cost: string; margin: string }>(
      `select unit_cost, margin from product_costs where business_id = $1 and code = 'TIB'`,
    );
    expect(Number(row.unit_cost)).toBeCloseTo(844.7, 1);
    expect(Number(row.margin)).toBeCloseTo(0.8592, 4);
  });

  it('costos: todos los productos coinciden con "Costo unitario" de PRODUCTOS', async () => {
    const productos = data['PRODUCTOS']!;
    const header = productos[0]!.map((c) => String(c ?? ''));
    const codeCol = header.indexOf('Código');
    const costCol = header.indexOf('Costo unitario');
    const expected = productos
      .slice(1)
      .filter((r) => typeof r[codeCol] === 'string' && typeof r[costCol] === 'number')
      .map((r) => ({ code: r[codeCol] as string, cost: r[costCol] as number }));
    expect(expected.length).toBeGreaterThan(20);

    const actual = await asUser(db, owner, (tx) =>
      tx.query<{ code: string; unit_cost: string }>('select code, unit_cost from product_costs where business_id = $1', [businessId]),
    );
    const costOf = new Map(actual.rows.map((r) => [r.code, Number(r.unit_cost)]));
    for (const { code, cost } of expected) {
      expect(costOf.get(code), code).toBeCloseTo(cost, 2);
    }
  });

  it('reportes: las líneas de venta suman lo facturado y los clientes su total', async () => {
    const lines = await q<{ net: string; gross: string; cost: string }>(
      'select sum(net_amount) as net, sum(gross_amount) as gross, sum(cost) as cost from sale_lines where business_id = $1',
    );
    expect(Number(lines.net)).toBeCloseTo(76500, 6);
    expect(Number(lines.gross)).toBeCloseTo(84500, 6); // facturado + 8.000 de descuentos
    expect(76500 - Number(lines.cost)).toBeCloseTo(56810.21, 0);

    const byColor = await q<{ n: number }>(
      'select count(distinct main_color_id)::int as n from sale_lines where business_id = $1 and main_color_id is not null',
    );
    expect(byColor.n).toBeGreaterThan(3);

    const customers = await q<{ total: string; purchases: number }>(
      'select sum(total_spent) as total, sum(purchases)::int as purchases from customer_summary where business_id = $1',
    );
    // Las ventas 3 y 4 no tienen cliente.
    expect(customers.purchases).toBe(3);
    expect(Number(customers.total)).toBeLessThan(76500);
  });

  it('el próximo número de venta sigue al último importado', async () => {
    const sale = await asUser(db, owner, async (tx) =>
      (
        await one<{ r: { number: number } }>(tx, 'select register_sale($1, $2) as r', [
          businessId,
          { items: [{ description: 'Prueba', quantity: 1, unit_price: 1 }] },
        ])
      ).r,
    );
    expect(sale.number).toBe(6);
  });

  it('no deja importar dos veces', async () => {
    await expect(
      asUser(db, owner, (tx) => tx.query('select import_workbook($1, $2)', [businessId, parsed.payload])),
    ).rejects.toThrow(/ya tiene productos/);
  });
});
