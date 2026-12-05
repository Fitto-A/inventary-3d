import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asUser, createDb, createUser, one } from './helpers/db';

const URL = 'https://makerworld.com/en/models/3500759#profileId-4064581';

describe('create_product_with_recipe', () => {
  let db: PGlite;
  let owner: string;
  let member: string;
  let stranger: string;
  let businessId: string;
  let pla: string;
  let foreignPla: string;
  let tag: string;

  const newBusiness = (user: string, name: string) =>
    asUser(db, user, async (tx) => (await one<{ id: string }>(tx, 'select create_business($1) as id', [name])).id);
  const plaOf = async (business: string) =>
    (await one<{ id: string }>(db, `select id from materials where business_id = $1 and name = 'PLA'`, [business])).id;

  beforeAll(async () => {
    db = await createDb();
    owner = await createUser(db, 'owner@test.com');
    member = await createUser(db, 'member@test.com');
    stranger = await createUser(db, 'stranger@test.com');
    businessId = await newBusiness(owner, 'Taller');
    const other = await newBusiness(stranger, 'Ajeno');
    await db.query(`insert into memberships (business_id, user_id, role) values ($1, $2, 'operator')`, [businessId, member]);
    await db.query('update business_settings set default_low_stock = 3 where business_id = $1', [businessId]);
    pla = await plaOf(businessId);
    foreignPla = await plaOf(other);
    tag = (await one<{ id: string }>(db, `insert into tags (business_id, name) values ($1, 'Navidad') returning id`, [businessId])).id;
  });

  type Options = { product?: object; recipe?: object; tags?: string[]; variant?: boolean };
  const create = (user: string, code: string, { product, recipe, tags = [], variant = true }: Options = {}) =>
    asUser(db, user, async (tx) =>
      (
        await one<{ id: string }>(tx, 'select create_product_with_recipe($1, $2, $3, $4, $5) as id', [
          businessId,
          { code, name: `Producto ${code}`, color_slots: 0, color_slot_labels: [], source_url: URL, ...product },
          { units_per_plate: 1, plate_minutes: 87.25, materials: [{ material_id: pla, grams: 42, waste_grams: 0 }], ...recipe },
          tags,
          variant,
        ])
      ).id,
    );
  const countOf = async (code: string) =>
    Number((await one<{ n: string }>(db, 'select count(*) as n from products where business_id = $1 and code = $2', [businessId, code])).n);

  it('crea producto, variante, etiquetas, receta y materiales', async () => {
    const id = await create(owner, 'BANDEJA', { tags: [tag], product: { list_price: 1500, description: '  ' } });
    const row = await one<Record<string, string | null>>(
      db,
      `select p.source_url, p.description, p.list_price, p.active, r.name, r.plate_minutes, r.units_per_plate, r.printer_id,
              m.grams, m.material_id, v.sku, v.low_stock_threshold, t.tag_id
       from products p
       join recipes r on r.id = p.default_recipe_id
       join recipe_materials m on m.recipe_id = r.id
       join variants v on v.product_id = p.id
       join product_tags t on t.product_id = p.id
       where p.id = $1`,
      [id],
    );
    expect(row).toMatchObject({ source_url: URL, description: null, active: true, name: 'Estándar', printer_id: null, material_id: pla, sku: 'BANDEJA', low_stock_threshold: 3, tag_id: tag });
    expect([Number(row.list_price), Number(row.plate_minutes), Number(row.units_per_plate), Number(row.grams)]).toEqual([1500, 87.25, 1, 42]);
  });

  it.each([
    ['con colores', { product: { color_slots: 2, color_slot_labels: ['Base', 'Borde'] } }],
    ['sin pedir variante', { variant: false }],
  ] as [string, Options][])('%s no crea variante', async (name, options) => {
    const id = await create(owner, name === 'con colores' ? 'COLORES' : 'SINVAR', options);
    expect(Number((await one<{ n: string }>(db, 'select count(*) as n from variants where product_id = $1', [id])).n)).toBe(0);
  });

  it('un miembro común puede crear', async () => {
    await create(member, 'MIEMBRO');
    expect(await countOf('MIEMBRO')).toBe(1);
  });

  it('código repetido no crea nada', async () => {
    await create(owner, 'REPE');
    const recipes = () => one<{ n: string }>(db, 'select count(*) as n from recipes');
    const before = await recipes();
    await expect(create(owner, 'REPE')).rejects.toThrow(/duplicate key/);
    expect(await countOf('REPE')).toBe(1);
    expect(await recipes()).toEqual(before);
  });

  it.each([
    ['AJENO', () => ({ materials: [{ material_id: foreignPla, grams: 1, waste_grams: 0 }] }), /foreign key/],
    ['SINMAT', () => ({ materials: [] }), /material/i],
    ['SINTIEMPO', () => ({ plate_minutes: 0 }), /tiempo/i],
  ])('%s falla sin dejar producto', async (code, recipe, message) => {
    await expect(create(owner, code, { recipe: recipe() })).rejects.toThrow(message);
    expect(await countOf(code)).toBe(0);
  });

  it('un usuario ajeno al negocio no puede', async () => {
    await expect(create(stranger, 'INTRUSO')).rejects.toThrow(/row-level security/);
    expect(await countOf('INTRUSO')).toBe(0);
  });

  it('anon no puede ejecutarla', async () => {
    const row = await one<{ ok: boolean }>(
      db,
      `select has_function_privilege('anon', 'public.create_product_with_recipe(uuid, jsonb, jsonb, uuid[], boolean)', 'execute') as ok`,
    );
    expect(row.ok).toBe(false);
  });

  it('source_url que no es de makerworld falla', async () => {
    await expect(create(owner, 'MALURL', { product: { source_url: 'javascript:alert(1)' } })).rejects.toThrow(/check constraint/);
  });
});
