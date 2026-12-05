import { describe, expect, it } from 'vitest';
import { MakerWorldFormatError, MakerWorldNotSlicedError, makerWorldUrl, normalizeDesign, parseMakerWorldUrl } from './makerworld';
import { importedRecipe, importedUnitCost, matchMaterial, profileTotals, selectPlates, suggestProductCode, sumPlates } from './makerworld-recipe';
import { followWaste } from './costs';

const plate = (prediction: number, weight: number) => ({
  prediction, weight, filaments: [{ id: '1', type: 'PLA', color: '#000000', usedG: String(weight) }],
});
const raw = {
  id: 3500759, title: 'Christmas Scalloped Tray - Decorative Platter', license: 'Standard Digital File License',
  coverUrl: 'https://makerworld.bblmw.com/cover.jfif', designCreator: { name: 'Prin3DLab' }, defaultInstanceId: 3999139,
  instances: [
    { id: 3999139, profileId: 1097455908, title: '0.2mm layer', extention: { modelInfo: { compatibility: { devProductName: 'X2D' }, plates: [plate(6485, 42)] } } },
    { id: 4064581, profileId: 1121880032, title: 'A1 Mini PLA', extention: {
      modelInfo: { compatibility: { devProductName: 'A1 mini' }, plates: [plate(5235, 42)] },
      otherCompatibilityModelInfo: [{ devProductName: 'A2L', modelInfo: { plates: [plate(5378, 42)] } }],
    } },
  ],
};
const link = 'https://makerworld.com/es/models/3500759-christmas-scalloped-tray-decorative-platter#profileId-4064581';
const design = () => normalizeDesign(raw, parseMakerWorldUrl(link)!);
const profile = () => design().profiles.find((p) => p.id === 4064581)!;

describe('parseMakerWorldUrl', () => {
  it('lee diseño y perfil', () => expect(parseMakerWorldUrl(link)).toEqual({ designId: 3500759, instanceId: 4064581 }));
  it.each([
    'https://makerworld.com/models/3500759',
    '  https://www.makerworld.com/en/models/3500759-x?from=search ',
    'https://makerworld.com/pt-BR/models/3500759',
  ])('acepta %s', (u) => expect(parseMakerWorldUrl(u)).toEqual({ designId: 3500759, instanceId: null }));
  it.each([
    '', 'hola', 'https://makerworld.com.evil.com/models/1', 'https://evil.com/makerworld.com/models/1',
    'https://makerworld.com/es/@usuario', 'ftp://makerworld.com/models/1',
  ])('rechaza %s', (u) => expect(parseMakerWorldUrl(u)).toBeNull());
});

describe('normalizeDesign', () => {
  it('reduce el ejemplo', () => {
    expect(design()).toMatchObject({ designId: 3500759, creator: 'Prin3DLab', selectedProfileId: 4064581 });
    expect(profile().plates).toEqual([{ minutes: 87.25, grams: 42, filaments: [{ type: 'PLA', color: '#000000', grams: 42 }] }]);
    expect(profile().variants.map((v) => v.printer)).toEqual(['A2L']);
  });
  it('sin perfil en el link usa el predeterminado', () =>
    expect(normalizeDesign(raw, { designId: 3500759, instanceId: null }).selectedProfileId).toBe(3999139));
  it.each([null, {}, { title: 'x', instances: [] }, '<html>'])('rechaza %j', (bad) =>
    expect(() => normalizeDesign(bad, { designId: 1, instanceId: null })).toThrow(MakerWorldFormatError));
  const unsliced = { id: 1, title: 'Sin laminar', extention: { modelInfo: { plates: [{ prediction: 0, weight: 0, filaments: [] }] } } };
  it('descarta perfiles y variantes sin laminar', () => {
    const [first, second] = raw.instances;
    const withEmptyVariant = { ...second!, extention: { ...second!.extention, otherCompatibilityModelInfo: [{ devProductName: 'P1S', modelInfo: unsliced.extention.modelInfo }] } };
    const result = normalizeDesign({ ...raw, instances: [unsliced, first, withEmptyVariant] }, { designId: 1, instanceId: 1 });
    expect(result.profiles.map((p) => p.id)).toEqual([3999139, 4064581]);
    expect(result.profiles[1]!.variants).toEqual([]);
  });
  it('avisa cuando ningún perfil está laminado', () =>
    expect(() => normalizeDesign({ ...raw, instances: [unsliced] }, { designId: 1, instanceId: null })).toThrow(MakerWorldNotSlicedError));
  it('arma la url canónica', () =>
    expect(makerWorldUrl(3500759, 4064581)).toBe('https://makerworld.com/en/models/3500759#profileId-4064581'));
});

describe('receta importada', () => {
  it('elige las placas según la impresora', () => {
    expect(selectPlates(profile(), 'a1 mini')).toMatchObject({ printer: 'A1 mini', matchesPrinter: true });
    expect(sumPlates(selectPlates(profile(), 'A2L').plates).minutes).toBeCloseTo(5378 / 60);
    expect(selectPlates(profile(), 'MK4S')).toMatchObject({ printer: 'A1 mini', matchesPrinter: false });
    expect(selectPlates(profile(), null).matchesPrinter).toBe(false);
  });
  it('una impresora Combo usa los datos de su modelo base', () => {
    expect(selectPlates(profile(), 'A1 mini Combo')).toMatchObject({ printer: 'A1 mini', matchesPrinter: true });
    expect(selectPlates(profile(), 'A2L combo')).toMatchObject({ printer: 'A2L', matchesPrinter: true });
  });
  it('resume cada perfil con los datos de la impresora del negocio', () => {
    expect(profileTotals(profile(), 'A2L').minutes).toBeCloseTo(5378 / 60);
    expect(profileTotals(profile(), 'MK4S')).toMatchObject({ minutes: 87.25, grams: 42 });
  });
  it('suma placas y divide por unidades', () => {
    const totals = sumPlates([...profile().plates, ...profile().plates]);
    expect(totals).toMatchObject({ grams: 84, filamentCount: 1, byType: [{ type: 'PLA', grams: 84 }] });
    expect(importedRecipe(totals, 4, { PLA: 'm1' })).toEqual({
      units_per_plate: 4, plate_minutes: 174.5, labor_minutes: 0, materials: [{ material_id: 'm1', grams: 21, waste_grams: 0 }],
    });
  });
  it('junta tipos asignados al mismo material', () => {
    const r = importedRecipe({ minutes: 10, byType: [{ type: 'PLA', grams: 10 }, { type: 'PLA-CF', grams: 5 }] }, 1, { PLA: 'm1', 'PLA-CF': 'm1' });
    expect(r.materials).toEqual([{ material_id: 'm1', grams: 15, waste_grams: 0 }]);
  });
  it('no arma recetas incompletas', () => {
    const ok = { minutes: 10, byType: [{ type: 'PLA', grams: 10 }] };
    expect(() => importedRecipe(ok, 0, { PLA: 'm1' })).toThrow(/unidades/i);
    expect(() => importedRecipe({ ...ok, minutes: 0 }, 1, { PLA: 'm1' })).toThrow(/tiempo/i);
    expect(() => importedRecipe({ minutes: 10, byType: [] }, 1, {})).toThrow(/gramos/i);
    expect(() => importedRecipe(ok, 1, {})).toThrow(/material/i);
  });
  it('sugiere material y código', () => {
    expect(matchMaterial('PLA', [{ id: 'm1', name: ' pla ' }])).toBe('m1');
    expect(matchMaterial('PETG', [{ id: 'm1', name: 'PLA' }])).toBe('');
    expect(suggestProductCode('Christmas Scalloped Tray')).toBe('CHRISTMASSCA');
  });
});

describe('código en español y costo de la receta importada', () => {
  const totals = { minutes: 120, byType: [{ type: 'PLA', grams: 100 }] };
  const costs = new Map([['m1', 20]]);

  it('el código saltea las palabras de relleno', () => {
    expect(suggestProductCode('Reno de punto - Navidad')).toBe('RENOPUNTONAV');
    expect(suggestProductCode('De la A')).toBe('DELAA');
    expect(suggestProductCode('Dragón articulado')).toBe('DRAGONARTICU');
  });

  it('calcula el costo por unidad', () => {
    expect(importedUnitCost(totals, 2, { PLA: 'm1' }, costs, 600)).toBe(1600);
  });

  it('no calcula un costo incompleto', () => {
    expect(importedUnitCost(totals, 2, { PLA: '' }, costs, 600)).toBeNull();
    expect(importedUnitCost(totals, 2, { PLA: 'm2' }, costs, 600)).toBeNull();
    expect(importedUnitCost(totals, 2, { PLA: 'm1' }, new Map([['m1', 0]]), 600)).toBeNull();
    expect(importedUnitCost(totals, 0, { PLA: 'm1' }, costs, 600)).toBeNull();
    expect(importedUnitCost({ ...totals, minutes: 0 }, 2, { PLA: 'm1' }, costs, 600)).toBeNull();
  });
});

describe('receta importada con valores por defecto', () => {
  const totals = { minutes: 60, byType: [{ type: 'PLA', grams: 40 }] };
  const defaults = { wastePct: 5, laborMinutes: 6 };

  it('suma merma y mano de obra', () => {
    expect(importedRecipe(totals, 1, { PLA: 'm1' }, defaults)).toMatchObject({ labor_minutes: 6, materials: [{ grams: 40, waste_grams: 2 }] });
    expect(importedUnitCost(totals, 1, { PLA: 'm1' }, new Map([['m1', 10]]), 600, defaults, 5000)).toBe(1520);
  });

  it('la merma sigue a los gramos hasta que se la cambia a mano', () => {
    expect(followWaste({ grams: 0, waste_grams: 0 }, 40, 5)).toBe(2);
    expect(followWaste({ grams: 40, waste_grams: 2 }, 50, 5)).toBe(2.5);
    expect(followWaste({ grams: 40, waste_grams: 7 }, 50, 5)).toBe(7);
    expect(followWaste({ grams: 40, waste_grams: 0 }, 50, 0)).toBe(0);
  });
});
