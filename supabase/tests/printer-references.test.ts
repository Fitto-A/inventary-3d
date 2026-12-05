import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { applyMigration, asUser, createDb, createUser, one } from './helpers/db';

const MIGRATION = '20261203000100_printer_references.sql';

const createBusiness = (db: PGlite, userId: string, name: string, currency = 'ARS') =>
  asUser(db, userId, async (tx) => (await one<{ id: string }>(tx, 'select create_business($1, $2) as id', [name, currency])).id);

type CostRow = {
  hourly_cost: string;
  amortization_per_hour: string;
  purchase_price_local: string;
  failure_per_hour: string;
  missing_usd_rate: boolean;
};
const costOf = (db: PGlite, userId: string, businessId: string, name: string) =>
  asUser(db, userId, (tx) =>
    one<CostRow>(tx, 'select * from printer_hourly_costs where business_id = $1 and name = $2', [businessId, name]),
  );

const settingsOf = (db: PGlite, userId: string, businessId: string) =>
  asUser(db, userId, (tx) =>
    one<{ kwh_price: string; usd_rate: string; usd_rate_updated_at: Date | null }>(
      tx,
      'select kwh_price, usd_rate, usd_rate_updated_at from business_settings where business_id = $1',
      [businessId],
    ),
  );

describe('migración sobre datos existentes', () => {
  let db: PGlite;
  let user: string;
  let ars: string;
  let zero: string;
  let usd: string;

  beforeAll(async () => {
    db = await createDb({ until: '20261203' });
    user = await createUser(db, 'viejo@test.com');
    ars = await createBusiness(db, user, 'Con datos');
    zero = await createBusiness(db, user, 'Sin kWh');
    usd = await createBusiness(db, user, 'En dólares', 'USD');
    await asUser(db, user, async (tx) => {
      await tx.query('update business_settings set kwh_price = 100 where business_id = $1', [ars]);
      await tx.query(
        `insert into printers (business_id, name, purchase_price, lifetime_hours, power_watts, maintenance_per_hour)
         values ($1, 'Calculada', 1000000, 5000, 110, 10)`,
        [ars],
      );
      await tx.query(`insert into printers (business_id, name, hourly_cost_override) values ($1, 'Fija', 162.03)`, [ars]);
    });
    await applyMigration(db, MIGRATION);
  });

  it('no altera el costo de impresoras existentes', async () => {
    expect(Number((await costOf(db, user, ars, 'Calculada')).hourly_cost)).toBeCloseTo(221, 4);
    expect(Number((await costOf(db, user, ars, 'Fija')).hourly_cost)).toBeCloseTo(162.03, 4);
    const row = await asUser(db, user, (tx) =>
      one<{ failure_pct: string; purchase_price_usd: string | null; hours_per_day: string }>(
        tx,
        `select failure_pct, purchase_price_usd, hours_per_day from printers where business_id = $1 and name = 'Calculada'`,
        [ars],
      ),
    );
    expect(Number(row.failure_pct)).toBe(0);
    expect(Number(row.hours_per_day)).toBe(6);
    expect(row.purchase_price_usd).toBeNull();
    expect(Number((await settingsOf(db, user, ars)).kwh_price)).toBe(100);
  });

  it('no toca el kWh de un negocio existente en 0', async () => {
    expect(Number((await settingsOf(db, user, zero)).kwh_price)).toBe(0);
  });

  it('un negocio existente en USD queda con dólar 1', async () => {
    expect(Number((await settingsOf(db, user, usd)).usd_rate)).toBe(1);
  });
});

describe('valores de referencia', () => {
  let db: PGlite;
  let user: string;
  let businessId: string;

  beforeAll(async () => {
    db = await createDb();
    user = await createUser(db, 'nuevo@test.com');
    businessId = await createBusiness(db, user, 'Nuevo');
  });

  it('un negocio nuevo en ARS arranca con kWh 320 y dólar 0', async () => {
    const s = await settingsOf(db, user, businessId);
    expect(Number(s.kwh_price)).toBe(320);
    expect(Number(s.usd_rate)).toBe(0);
    expect(s.usd_rate_updated_at).toBeNull();
  });

  it('un negocio nuevo en USD arranca con dólar 1 y sin kWh', async () => {
    const s = await settingsOf(db, user, await createBusiness(db, user, 'Nuevo USD', 'USD'));
    expect(Number(s.usd_rate)).toBe(1);
    expect(Number(s.kwh_price)).toBe(0);
  });

  it('un precio en USD sin dólar de costeo queda marcado', async () => {
    await asUser(db, user, (tx) =>
      tx.query(
        `insert into printers (business_id, name, purchase_price_usd, lifetime_hours, power_watts, maintenance_per_hour)
         values ($1, 'A1', 575, 5000, 95, 60)`,
        [businessId],
      ),
    );
    const row = await costOf(db, user, businessId, 'A1');
    expect(row.missing_usd_rate).toBe(true);
    expect(Number(row.amortization_per_hour)).toBe(0);
  });

  it('el precio en USD y las fallas entran en el costo', async () => {
    await asUser(db, user, (tx) => tx.query('update business_settings set usd_rate = 1645 where business_id = $1', [businessId]));
    const row = await costOf(db, user, businessId, 'A1');
    expect(row.missing_usd_rate).toBe(false);
    expect(Number(row.purchase_price_local)).toBeCloseTo(945875, 2);
    expect(Number(row.amortization_per_hour)).toBeCloseTo(189.175, 3);
    expect(Number(row.failure_per_hour)).toBeCloseTo(13.97875, 3);
    expect(Number(row.hourly_cost)).toBeCloseTo(293.55375, 3);
  });

  it('la fecha del dólar cambia sólo si cambia el dólar', async () => {
    await db.query(`update business_settings set usd_rate_updated_at = '2026-01-01' where business_id = $1`, [businessId]);
    const before = (await settingsOf(db, user, businessId)).usd_rate_updated_at!;
    await asUser(db, user, (tx) =>
      tx.query('update business_settings set kwh_price = 330, usd_rate = 1645 where business_id = $1', [businessId]),
    );
    expect((await settingsOf(db, user, businessId)).usd_rate_updated_at).toEqual(before);
    await asUser(db, user, (tx) => tx.query('update business_settings set usd_rate = 1700 where business_id = $1', [businessId]));
    expect((await settingsOf(db, user, businessId)).usd_rate_updated_at!.getTime()).toBeGreaterThan(before.getTime());
  });

  it('en un negocio que pasa a USD el precio en USD no se multiplica por el dólar guardado', async () => {
    const id = await createBusiness(db, user, 'Cambia de moneda');
    await asUser(db, user, async (tx) => {
      await tx.query('update business_settings set usd_rate = 1645 where business_id = $1', [id]);
      await tx.query(`insert into printers (business_id, name, purchase_price_usd, lifetime_hours) values ($1, 'A1', 575, 5000)`, [id]);
      await tx.query(`update businesses set currency = 'USD' where id = $1`, [id]);
    });
    const row = await costOf(db, user, id, 'A1');
    expect(Number(row.purchase_price_local)).toBeCloseTo(575, 4);
    expect(row.missing_usd_rate).toBe(false);
  });

  it('no deja borrar el dólar de costeo si hay impresoras con precio en USD', async () => {
    const id = await createBusiness(db, user, 'Borra el dólar');
    const setRate = (rate: number) =>
      asUser(db, user, (tx) => tx.query('update business_settings set usd_rate = $2 where business_id = $1', [id, rate]));
    await setRate(1645);
    await setRate(0);
    await setRate(1645);
    await asUser(db, user, (tx) => tx.query(`insert into printers (business_id, name, purchase_price_usd) values ($1, 'A1', 575)`, [id]));
    await expect(setRate(0)).rejects.toThrow(/precio en USD/);
    expect(Number((await settingsOf(db, user, id)).usd_rate)).toBe(1645);
  });

  it('cambiar el catálogo no cambia el costo de una impresora', async () => {
    await asUser(db, user, (tx) =>
      tx.query(
        `update printers set model_id = (select id from printer_models where model = 'A1') where business_id = $1 and name = 'A1'`,
        [businessId],
      ),
    );
    const before = (await costOf(db, user, businessId, 'A1')).hourly_cost;
    await db.query(`update printer_models set reference_price_usd = 1, power_watts = 1 where model = 'A1'`);
    expect((await costOf(db, user, businessId, 'A1')).hourly_cost).toBe(before);
  });

  it('el catálogo y las referencias son de sólo lectura', async () => {
    const counts = await asUser(db, user, async (tx) => ({
      models: (await tx.query('update printer_models set power_watts = 0')).affectedRows,
      refs: (await tx.query('update cost_references set kwh_price = 0')).affectedRows,
      kwh: (await one<{ kwh_price: string }>(tx, `select kwh_price from cost_references where currency = 'ARS'`)).kwh_price,
    }));
    expect(counts.models).toBe(0);
    expect(counts.refs).toBe(0);
    expect(Number(counts.kwh)).toBe(320);
  });

  it('el catálogo trae las variantes Combo con precio y deja sin precio las no relevadas', async () => {
    const { rows } = await db.query<{ model: string; reference_price_usd: string | null }>(
      `select model, reference_price_usd from printer_models where model in ('A1 Combo', 'X1 Carbon', 'P1S Combo') order by model`,
    );
    expect(rows.map((r) => [r.model, r.reference_price_usd == null ? null : Number(r.reference_price_usd)])).toEqual([
      ['A1 Combo', 840],
      ['P1S Combo', 1155],
      ['X1 Carbon', null],
    ]);
  });
});

describe('valores iniciales de las cuentas nuevas', () => {
  type Defaults = { target_margin: string; default_waste_pct: string; default_labor_minutes: string; labor_hour_cost: string };
  const defaultsOf = (db: PGlite, businessId: string) =>
    one<Defaults>(
      db,
      'select target_margin, default_waste_pct, default_labor_minutes, labor_hour_cost from business_settings where business_id = $1',
      [businessId],
    );
  const numbers = (d: Defaults) => [d.target_margin, d.default_waste_pct, d.default_labor_minutes, d.labor_hour_cost].map(Number);

  it('no cambia los negocios existentes y aplica los nuevos valores a los que se crean después', async () => {
    const db = await createDb({ until: '20261205' });
    const user = await createUser(db, 'defaults@test.com');
    const old = await createBusiness(db, user, 'Anterior');
    await applyMigration(db, '20261205000100_new_account_defaults.sql');

    expect(numbers(await defaultsOf(db, old))).toEqual([0.5, 0, 0, 0]);
    expect(numbers(await defaultsOf(db, await createBusiness(db, user, 'Nueva')))).toEqual([0.55, 5, 5, 5000]);
    expect(numbers(await defaultsOf(db, await createBusiness(db, user, 'Nueva USD', 'USD')))).toEqual([0.55, 5, 5, 0]);
    const model = await one<{ reference_price_usd: string }>(db, "select reference_price_usd from printer_models where model = 'A1 mini Combo'");
    expect(Number(model.reference_price_usd)).toBe(730);
  });
});
