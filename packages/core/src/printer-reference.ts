// Valores de referencia de una impresora, tomados del catálogo de modelos.

import type { Tables } from './database.types';

export const DEFAULT_FAILURE_PCT = 5;
export const DEFAULT_HOURS_PER_DAY = 6;

type PrinterModel = Tables<'printer_models'>;

export interface PrinterDraft {
  priceMode: 'usd' | 'local';
  price: number;
  lifetimeHours: number;
  powerWatts: number;
  maintenancePerHour: number;
  failurePct: number;
  hoursPerDay: number;
  hourlyCostOverride: number | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** El modelo elegido o, sin plantilla, el genérico de la tecnología. */
export function findReferenceModel(models: PrinterModel[], modelId: string | null, technology: PrinterModel['technology']) {
  return models.find((m) => m.id === modelId) ?? models.find((m) => m.brand === 'Genérica' && m.technology === technology);
}

/** Copia las referencias del modelo al borrador. Un dato sin referencia no se modifica. */
export function applyReference<T extends PrinterDraft>(draft: T, model: PrinterModel, currency: string, usdRate: number): T {
  const rate = currency === 'USD' ? 1 : usdRate;
  const next: T = {
    ...draft,
    lifetimeHours: model.lifetime_hours,
    powerWatts: model.power_watts,
    failurePct: DEFAULT_FAILURE_PCT,
    hoursPerDay: DEFAULT_HOURS_PER_DAY,
    hourlyCostOverride: null,
  };
  if (model.reference_price_usd != null) {
    next.priceMode = currency === 'USD' ? 'local' : 'usd';
    next.price = model.reference_price_usd;
  }
  if (model.maintenance_per_hour_usd != null && rate > 0) next.maintenancePerHour = round2(model.maintenance_per_hour_usd * rate);
  return next;
}

/** Convierte un precio ya cargado al cambiar entre USD y moneda local. Sin cotización queda en 0: no se reetiqueta. */
export function convertPrice(price: number, to: 'usd' | 'local', usdRate: number): number {
  if (usdRate <= 0) return 0;
  return round2(to === 'local' ? price * usdRate : price / usdRate);
}

/** Cómo se edita el precio guardado de una impresora. En un negocio en USD siempre es moneda local. */
export function initialPrice(
  printer: Pick<Tables<'printers'>, 'purchase_price' | 'purchase_price_usd'> | null,
  currency: string,
): Pick<PrinterDraft, 'priceMode' | 'price'> {
  const usd = printer?.purchase_price_usd;
  if (usd != null) return { priceMode: currency === 'USD' ? 'local' : 'usd', price: usd };
  return { priceMode: 'local', price: printer?.purchase_price ?? 0 };
}

export function usageStats(hoursPerDay: number, lifetimeHours: number, hourlyCost: number, powerWatts: number) {
  const hoursPerMonth = hoursPerDay * 30;
  return {
    hoursPerMonth,
    lifetimeYears: hoursPerDay > 0 ? lifetimeHours / (hoursPerDay * 365) : null,
    monthlyCost: hoursPerMonth * hourlyCost,
    monthlyKwh: (hoursPerMonth * powerWatts) / 1000,
  };
}
