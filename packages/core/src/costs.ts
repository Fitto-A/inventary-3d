// Cálculo de costos para mostrar en vivo mientras se edita una receta o una impresora.
// La fuente de verdad son las vistas recipe_costs y printer_hourly_costs de la base;
// estas funciones replican la misma fórmula (ver supabase/migrations/*_views.sql).

export interface PrinterCostInput {
  purchasePrice: number;
  lifetimeHours: number;
  powerWatts: number;
  maintenancePerHour: number;
  hourlyCostOverride?: number | null;
  /** Precio de compra en USD; si está, reemplaza a purchasePrice. */
  purchasePriceUsd?: number | null;
  failurePct?: number;
}

export interface PrinterCostBreakdown {
  amortizationPerHour: number;
  energyPerHour: number;
  maintenancePerHour: number;
  hourlyCost: number;
  isOverridden: boolean;
  purchasePriceLocal: number;
  failurePerHour: number;
  missingUsdRate: boolean;
}

export function printerHourlyCost(printer: PrinterCostInput, kwhPrice: number, usdRate = 0): PrinterCostBreakdown {
  const inUsd = printer.purchasePriceUsd != null;
  const purchasePriceLocal = inUsd ? printer.purchasePriceUsd! * usdRate : printer.purchasePrice;
  const amortizationPerHour = printer.lifetimeHours > 0 ? purchasePriceLocal / printer.lifetimeHours : 0;
  const energyPerHour = (printer.powerWatts / 1000) * kwhPrice;
  const base = amortizationPerHour + energyPerHour + printer.maintenancePerHour;
  const failurePerHour = (base * (printer.failurePct ?? 0)) / 100;
  const isOverridden = printer.hourlyCostOverride != null;
  return {
    amortizationPerHour,
    energyPerHour,
    maintenancePerHour: printer.maintenancePerHour,
    hourlyCost: isOverridden ? printer.hourlyCostOverride! : base + failurePerHour,
    isOverridden,
    purchasePriceLocal,
    failurePerHour,
    missingUsdRate: inUsd && usdRate <= 0,
  };
}

export interface RecipeCostInput {
  unitsPerPlate: number;
  plateMinutes: number;
  /** Gramos (o ml) por unidad, con el costo por gramo de cada material. */
  materials: { grams: number; wasteGrams: number; unitCost: number }[];
  supplies: { quantity: number; unitCost: number }[];
  printerHourlyCost: number;
  laborMinutes: number;
  laborHourCost: number;
  extraCost: number;
}

export interface RecipeCostBreakdown {
  minutesPerUnit: number;
  grams: number;
  materialCost: number;
  machineCost: number;
  suppliesCost: number;
  laborCost: number;
  extraCost: number;
  totalCost: number;
}

export function recipeCost(r: RecipeCostInput): RecipeCostBreakdown {
  const minutesPerUnit = r.unitsPerPlate > 0 ? r.plateMinutes / r.unitsPerPlate : 0;
  const grams = r.materials.reduce((sum, m) => sum + m.grams + m.wasteGrams, 0);
  const materialCost = r.materials.reduce((sum, m) => sum + (m.grams + m.wasteGrams) * m.unitCost, 0);
  const machineCost = (minutesPerUnit / 60) * r.printerHourlyCost;
  const suppliesCost = r.supplies.reduce((sum, s) => sum + s.quantity * s.unitCost, 0);
  const laborCost = (r.laborMinutes / 60) * r.laborHourCost;
  return {
    minutesPerUnit,
    grams,
    materialCost,
    machineCost,
    suppliesCost,
    laborCost,
    extraCost: r.extraCost,
    totalCost: materialCost + machineCost + suppliesCost + laborCost + r.extraCost,
  };
}

/** Valores con los que arranca una receta nueva (Configuración → Parámetros). */
export interface RecipeDefaults {
  wastePct: number;
  laborMinutes: number;
}

export const NO_RECIPE_DEFAULTS: RecipeDefaults = { wastePct: 0, laborMinutes: 0 };

export function defaultWasteGrams(grams: number, wastePct: number): number {
  return Math.round(grams * wastePct) / 100;
}

/** Merma al cambiar los gramos: sigue al porcentaje mientras no se la haya cambiado a mano. */
export function followWaste(line: { grams: number; waste_grams: number }, grams: number, wastePct: number): number {
  return line.waste_grams === defaultWasteGrams(line.grams, wastePct) ? defaultWasteGrams(grams, wastePct) : line.waste_grams;
}

export function materialUnitCost(lots: { price: number; quantity: number; inStock: boolean }[]): number | null {
  const pool = lots.some((l) => l.inStock) ? lots.filter((l) => l.inStock) : lots;
  if (pool.length === 0) return null;
  return pool.reduce((sum, l) => sum + l.price / l.quantity, 0) / pool.length;
}

/** Margen sobre el precio de venta (0,25 = 25%). */
export function margin(price: number, cost: number): number | null {
  return price > 0 ? (price - cost) / price : null;
}

export function suggestedPrice(cost: number, targetMargin: number): number | null {
  return targetMargin < 1 ? cost / (1 - targetMargin) : null;
}
