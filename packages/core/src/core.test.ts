import { describe, expect, it } from 'vitest';
import { materialUnitCost, printerHourlyCost, recipeCost, suggestedPrice } from './costs';
import { formatMinutes } from './format';
import { saleSchema } from './schemas';
import { buildSku, suggestColorCode } from './sku';
import { stockStatus, toPrint } from './stock';
import type { VariantStockRow } from './types';
import { resolveCombination, slotLabel, variantRef, type ColorOption, type ProductOption } from './variants';

describe('costos (mismos valores que la planilla)', () => {
  const plaPerGram =
    materialUnitCost(
      [25500, 19150, 19150, 27000, 27000, 27000, 16500, 16500, 16500]
        .map((price) => ({ price, quantity: 1000, inStock: true }))
        .concat({ price: 99999, quantity: 1000, inStock: false }),
    ) ?? 0;

  it('promedia sólo los rollos en stock', () => {
    expect(plaPerGram * 1000).toBeCloseTo(21588.89, 2);
  });

  it('Tiburón articulado: $877,17', () => {
    const cost = recipeCost({
      unitsPerPlate: 1,
      plateMinutes: 70,
      materials: [{ grams: 20.47, wasteGrams: 3.53, unitCost: plaPerGram }],
      supplies: [
        { quantity: 1, unitCost: 30 },
        { quantity: 1, unitCost: 140 },
      ],
      printerHourlyCost: 162.03,
      laborMinutes: 0,
      laborHourCost: 0,
      extraCost: 0,
    });
    expect(cost.materialCost).toBeCloseTo(518.13, 2);
    expect(cost.machineCost).toBeCloseTo(189.04, 2);
    expect(cost.totalCost).toBeCloseTo(877.17, 2);
  });

  it('la placa se reparte entre las unidades', () => {
    const cost = recipeCost({
      unitsPerPlate: 3,
      plateMinutes: 190,
      materials: [],
      supplies: [],
      printerHourlyCost: 162.03,
      laborMinutes: 0,
      laborHourCost: 0,
      extraCost: 0,
    });
    expect(cost.minutesPerUnit).toBeCloseTo(63.33, 2);
    expect(cost.machineCost).toBeCloseTo(171.03, 2);
  });

  it('impresora: amortización + energía + mantenimiento, o valor fijo', () => {
    const base = { purchasePrice: 1_000_000, lifetimeHours: 5000, powerWatts: 110, maintenancePerHour: 10 };
    expect(printerHourlyCost(base, 100).hourlyCost).toBeCloseTo(221, 6);
    expect(printerHourlyCost({ ...base, hourlyCostOverride: 162.03 }, 100)).toMatchObject({
      hourlyCost: 162.03,
      isOverridden: true,
    });
  });

  it('precio sugerido para un margen objetivo', () => {
    expect(suggestedPrice(1000, 0.5)).toBe(2000);
  });
});

describe('stock', () => {
  it.each([
    [-1, 1, 'review'],
    [0, 0, 'made_to_order'],
    [2, 0, 'ok'],
    [0, 1, 'out_of_stock'],
    [1, 1, 'low'],
    [3, 1, 'ok'],
  ] as const)('stock %i con aviso en %i → %s', (onHand, threshold, expected) => {
    expect(stockStatus(onHand, threshold)).toBe(expected);
  });

  it('a imprimir = reservado menos lo que hay', () => {
    expect(toPrint(1, 3)).toBe(2);
    expect(toPrint(-2, 3)).toBe(3);
    expect(toPrint(5, 3)).toBe(0);
  });
});

describe('SKU', () => {
  it('arma el SKU con código y colores', () => {
    expect(buildSku('liz', ['NEG', 'roj'])).toBe('LIZ-NEG-ROJ');
    expect(buildSku('MOLDESM')).toBe('MOLDESM');
  });

  it('sugiere códigos de color sin acentos', () => {
    expect(suggestColorCode('Nafta Super')).toBe('NAF');
    expect(suggestColorCode('Marrón')).toBe('MAR');
  });
});

describe('validaciones', () => {
  it('rechaza un descuento mayor al subtotal', () => {
    const result = saleSchema.safeParse({
      discount_amount: 5000,
      items: [{ description: 'Llavero', quantity: 1, unit_price: 3000 }],
    });
    expect(result.success).toBe(false);
  });

  it('rechaza una venta vacía', () => {
    expect(saleSchema.safeParse({ items: [] }).success).toBe(false);
  });
});

describe('formato', () => {
  it('minutos legibles', () => {
    expect(formatMinutes(70)).toBe('1 h 10 min');
    expect(formatMinutes(119.6)).toBe('2 h');
    expect(formatMinutes(45)).toBe('45 min');
  });
});

describe('variantes por combinación de colores', () => {
  const colors: ColorOption[] = [
    { id: 'c-bla', name: 'Blanco', code: 'BLA', hex: null, active: true },
    { id: 'c-ama', name: 'Amarillo', code: 'AMA', hex: null, active: true },
  ];
  const fidget: ProductOption = {
    id: 'p-fidg', code: 'FIDG', name: 'Fidget con rueda', list_price: 3000,
    color_slots: 2, color_slot_labels: ['Cuerpo', ''], active: true,
  };
  const existing = {
    variant_id: 'v-1', product_id: 'p-fidg', sku: 'FIDG-BLA-AMA', product_name: 'Fidget con rueda',
    colors: 'Blanco, Amarillo', color_ids: ['c-bla', 'c-ama'], on_hand: 4, list_price: 3500, active: true,
  } as VariantStockRow;

  it('usa la variante existente si la combinación ya está', () => {
    const choice = resolveCombination([existing], fidget, ['c-bla', 'c-ama'], colors);
    expect(choice).toMatchObject({ variant_id: 'v-1', on_hand: 4 });
    expect(variantRef(choice)).toEqual({ variant_id: 'v-1' });
  });

  it('una combinación nueva lleva el SKU que va a crear la base', () => {
    const choice = resolveCombination([existing], fidget, ['c-ama', 'c-bla'], colors);
    expect(choice).toMatchObject({ variant_id: null, sku: 'FIDG-AMA-BLA', colors: 'Amarillo, Blanco', on_hand: 0, list_price: 3000 });
    expect(variantRef(choice)).toEqual({ product_id: 'p-fidg', color_ids: ['c-ama', 'c-bla'] });
  });

  it('el mismo color en todas las partes es una variante de un solo color', () => {
    const choice = resolveCombination([existing], fidget, ['c-ama', 'c-ama'], colors);
    expect(choice).toMatchObject({ variant_id: null, sku: 'FIDG-AMA', colors: 'Amarillo' });
    // A la base se le mandan todas las partes, como lleva el producto.
    expect(variantRef(choice)).toEqual({ product_id: 'p-fidg', color_ids: ['c-ama', 'c-ama'] });
  });

  it('reusa una variante de un solo color cargada antes a mano', () => {
    const single = { ...existing, variant_id: 'v-2', sku: 'FIDG-AMA', colors: 'Amarillo', color_ids: ['c-ama'], on_hand: 2 };
    const choice = resolveCombination([existing, single], fidget, ['c-ama', 'c-ama'], colors);
    expect(choice).toMatchObject({ variant_id: 'v-2', on_hand: 2 });
  });

  it('nombra cada color por su parte o por su número', () => {
    expect(slotLabel(fidget, 0)).toBe('Cuerpo');
    expect(slotLabel(fidget, 1)).toBe('Color 2');
  });
});
