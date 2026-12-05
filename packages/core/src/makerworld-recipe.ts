// De un perfil de MakerWorld a los valores de una receta.

import { defaultWasteGrams, NO_RECIPE_DEFAULTS, recipeCost, type RecipeDefaults } from './costs';
import type { MakerWorldPlate, MakerWorldProfile } from './makerworld';
import { normalizeCode } from './sku';

export interface FilamentTotal {
  type: string;
  grams: number;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Placas relaminadas para la impresora del negocio, si el perfil las tiene. */
export function selectPlates(profile: MakerWorldProfile, printerModel: string | null) {
  if (printerModel) {
    // La versión Combo (con AMS) imprime igual que su modelo base, que es lo que lista MakerWorld.
    const model = printerModel.replace(/\s+combo\s*$/i, '');
    const match = [profile, ...profile.variants].find((v) => same(v.printer, model));
    if (match) return { plates: match.plates, printer: match.printer, matchesPrinter: true };
  }
  return { plates: profile.plates, printer: profile.printer, matchesPrinter: false };
}

export function sumPlates(plates: MakerWorldPlate[]) {
  const byType = new Map<string, number>();
  const filaments = new Set<string>();
  for (const plate of plates) {
    for (const f of plate.filaments) {
      byType.set(f.type, (byType.get(f.type) ?? 0) + f.grams);
      filaments.add(`${f.type}|${f.color}`);
    }
  }
  return {
    minutes: plates.reduce((s, p) => s + p.minutes, 0),
    grams: plates.reduce((s, p) => s + p.grams, 0),
    byType: [...byType].map(([type, grams]): FilamentTotal => ({ type, grams })),
    filamentCount: Math.min(filaments.size, 8),
  };
}

/** Tiempo y gramos de un perfil tal como se van a cargar en la receta de este negocio. */
export function profileTotals(profile: MakerWorldProfile, printerModel: string | null) {
  return sumPlates(selectPlates(profile, printerModel).plates);
}

export function matchMaterial(type: string, materials: { id: string; name: string }[]): string {
  return materials.find((m) => same(m.name, type))?.id ?? '';
}

// Palabras que no aportan a un código corto.
const FILLER = new Set(['de', 'del', 'con', 'para', 'y', 'e', 'la', 'el', 'los', 'las', 'un', 'una', 'en', 'sin', 'por', 'a']);

export function suggestProductCode(title: string): string {
  const words = title.normalize('NFD').replace(/\p{M}/gu, '').split(/[^A-Za-z0-9]+/);
  const useful = words.filter((w) => !FILLER.has(w.toLowerCase())).join('');
  return normalizeCode(useful || title).slice(0, 12);
}

export function importedRecipe(
  totals: { minutes: number; byType: FilamentTotal[] },
  units: number,
  materialByType: Record<string, string>,
  defaults: RecipeDefaults = NO_RECIPE_DEFAULTS,
) {
  if (!(units > 0)) throw new Error('Las unidades que rinden las placas tienen que ser mayores a 0.');
  if (!(totals.minutes > 0)) throw new Error('El tiempo de impresión tiene que ser mayor a 0.');
  const used = totals.byType.filter((f) => f.grams > 0);
  if (!used.length) throw new Error('Faltan los gramos de filamento.');
  const grams = new Map<string, number>();
  for (const f of used) {
    const materialId = materialByType[f.type];
    if (!materialId) throw new Error(`Elegí el material para ${f.type}.`);
    grams.set(materialId, (grams.get(materialId) ?? 0) + f.grams);
  }
  return {
    units_per_plate: units,
    plate_minutes: round2(totals.minutes),
    labor_minutes: defaults.laborMinutes,
    materials: [...grams].map(([material_id, total]) => {
      const perUnit = round2(total / units);
      return { material_id, grams: perUnit, waste_grams: defaultWasteGrams(perUnit, defaults.wastePct) };
    }),
  };
}

/** Costo por unidad de la receta que se va a importar, o null si falta algún dato para calcularlo. */
export function importedUnitCost(
  totals: { minutes: number; byType: FilamentTotal[] },
  units: number,
  materialByType: Record<string, string>,
  materialCost: Map<string, number>,
  printerHourlyCost: number,
  defaults: RecipeDefaults = NO_RECIPE_DEFAULTS,
  laborHourCost = 0,
): number | null {
  let recipe;
  try {
    recipe = importedRecipe(totals, units, materialByType, defaults);
  } catch {
    return null;
  }
  const materials = recipe.materials.map((m) => ({ grams: m.grams, wasteGrams: m.waste_grams, unitCost: materialCost.get(m.material_id) ?? 0 }));
  if (materials.some((m) => !(m.unitCost > 0))) return null;
  return recipeCost({
    unitsPerPlate: recipe.units_per_plate,
    plateMinutes: recipe.plate_minutes,
    materials,
    supplies: [],
    printerHourlyCost,
    laborMinutes: recipe.labor_minutes,
    laborHourCost,
    extraCost: 0,
  }).totalCost;
}
