import { describe, expect, it } from 'vitest';
import { printerHourlyCost } from './costs';
import type { Tables } from './database.types';
import { fetchOfficialUsdRate, needsRateAlert, rateDifference } from './exchange';
import { applyReference, convertPrice, findReferenceModel, initialPrice, usageStats, type PrinterDraft } from './printer-reference';

const model = (over: Partial<Tables<'printer_models'>>): Tables<'printer_models'> => ({
  id: 'id',
  brand: 'Bambu Lab',
  model: 'A1 Combo',
  technology: 'fdm',
  power_watts: 95,
  lifetime_hours: 5000,
  reference_price_usd: 840,
  maintenance_per_hour_usd: 0.036,
  ...over,
});
const combo = model({ id: 'combo' });
const generic = model({ id: 'gen', brand: 'Genérica', model: 'FDM', reference_price_usd: 575 });
const resin = model({ id: 'res', brand: 'Genérica', model: 'Resina', technology: 'resin', reference_price_usd: null, maintenance_per_hour_usd: null });

const draft: PrinterDraft & { name: string } = {
  name: 'Mi impresora',
  priceMode: 'local',
  price: 123,
  lifetimeHours: 1,
  powerWatts: 1,
  maintenancePerHour: 7,
  failurePct: 0,
  hoursPerDay: 1,
  hourlyCostOverride: 162.03,
};

describe('costo por hora con USD y fallas', () => {
  const base = { purchasePrice: 0, purchasePriceUsd: 575, lifetimeHours: 5000, powerWatts: 95, maintenancePerHour: 60, failurePct: 5 };

  it('convierte el precio y suma las fallas', () => {
    const cost = printerHourlyCost(base, 320, 1645);
    expect(cost.purchasePriceLocal).toBeCloseTo(945875, 4);
    expect(cost.failurePerHour).toBeCloseTo(13.97875, 4);
    expect(cost.hourlyCost).toBeCloseTo(293.55375, 4);
    expect(cost.missingUsdRate).toBe(false);
  });

  it('marca que falta el dólar de costeo', () => {
    expect(printerHourlyCost(base, 320, 0)).toMatchObject({ missingUsdRate: true, amortizationPerHour: 0 });
  });

  it('el valor fijo reemplaza todo', () => {
    expect(printerHourlyCost({ ...base, hourlyCostOverride: 162.03 }, 320, 1645).hourlyCost).toBe(162.03);
  });
});

describe('valores de referencia', () => {
  it('aplica el modelo y desactiva el costo fijo sin tocar el nombre', () => {
    expect(applyReference(draft, combo, 'ARS', 1645)).toEqual({
      name: 'Mi impresora',
      priceMode: 'usd',
      price: 840,
      lifetimeHours: 5000,
      powerWatts: 95,
      maintenancePerHour: 59.22,
      failurePct: 5,
      hoursPerDay: 6,
      hourlyCostOverride: null,
    });
  });

  it('en un negocio en USD el precio queda en moneda local', () => {
    expect(applyReference(draft, combo, 'USD', 1)).toMatchObject({ priceMode: 'local', price: 840, maintenancePerHour: 0.04 });
  });

  it('un dato sin referencia no se modifica', () => {
    expect(applyReference(draft, resin, 'ARS', 1645)).toMatchObject({ priceMode: 'local', price: 123, maintenancePerHour: 7 });
  });

  it('sin dólar de costeo no toca el mantenimiento', () => {
    expect(applyReference(draft, combo, 'ARS', 0).maintenancePerHour).toBe(7);
  });

  it('sin plantilla usa la genérica de la tecnología', () => {
    const models = [combo, generic, resin];
    expect(findReferenceModel(models, 'combo', 'fdm')).toBe(combo);
    expect(findReferenceModel(models, null, 'fdm')).toBe(generic);
    expect(findReferenceModel(models, null, 'resin')).toBe(resin);
    expect(findReferenceModel([], null, 'fdm')).toBeUndefined();
  });

  it('convierte el precio entre USD y moneda local', () => {
    expect(convertPrice(900, 'local', 1645)).toBe(1480500);
    expect(convertPrice(1480500, 'usd', 1645)).toBe(900);
  });

  it('sin dólar de costeo no reetiqueta el número en la otra moneda', () => {
    expect(convertPrice(575, 'local', 0)).toBe(0);
    expect(convertPrice(945875, 'usd', 0)).toBe(0);
  });

  it('en un negocio en USD el precio guardado en USD se edita como moneda local', () => {
    const saved = { purchase_price: 0, purchase_price_usd: 575 };
    expect(initialPrice(saved, 'USD')).toEqual({ priceMode: 'local', price: 575 });
    expect(initialPrice(saved, 'ARS')).toEqual({ priceMode: 'usd', price: 575 });
    expect(initialPrice({ purchase_price: 900000, purchase_price_usd: null }, 'ARS')).toEqual({ priceMode: 'local', price: 900000 });
    expect(initialPrice(null, 'ARS')).toEqual({ priceMode: 'local', price: 0 });
  });

  it('resume el uso según las horas por día', () => {
    const stats = usageStats(6, 5000, 300, 95);
    expect(stats).toMatchObject({ hoursPerMonth: 180, monthlyCost: 54000 });
    expect(stats.lifetimeYears).toBeCloseTo(2.28, 2);
    expect(stats.monthlyKwh).toBeCloseTo(17.1, 4);
    expect(usageStats(0, 5000, 300, 95).lifetimeYears).toBeNull();
  });
});

describe('cotización', () => {
  const fake = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

  it('lee el valor de venta', async () => {
    await expect(fetchOfficialUsdRate(fake({ venta: 1645 }))).resolves.toBe(1645);
  });

  it('rechaza respuestas inválidas', async () => {
    await expect(fetchOfficialUsdRate(fake({ venta: 'x' }))).rejects.toThrow();
    await expect(fetchOfficialUsdRate(fake({ venta: 0 }))).rejects.toThrow();
    await expect(fetchOfficialUsdRate(fake({ venta: 1645 }, 500))).rejects.toThrow();
  });

  it('avisa sólo si la diferencia supera el 5 %', () => {
    expect(rateDifference(1600, 1700)).toBeCloseTo(0.0625, 6);
    expect(needsRateAlert(1645, 1730)).toBe(true);
    expect(needsRateAlert(1730, 1600)).toBe(true);
    expect(needsRateAlert(1645, 1700)).toBe(false);
    expect(needsRateAlert(0, 1700)).toBe(false);
  });
});
