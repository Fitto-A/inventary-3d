import { describe, expect, it } from 'vitest';
import { parseInventoryWorkbook, WorkbookFormatError } from './inventory-sheet';
import { cellValue, type WorkbookData } from './workbook';

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** Duración como la guarda Google Sheets: hora del día sobre el 30/12/1899. */
const time = (minutes: number) => new Date(Date.UTC(1899, 11, 30) + minutes * 60_000);

function workbook(): WorkbookData {
  return {
    LISTAS: [
      ['SKU para ventas', null, 'Medios de pago', 'Canales', 'Ubicaciones', 'Categorías', 'Edades', 'Estados de pedido'],
      ['DESC', null, 'Efectivo', 'Local', 'Local', 'Articulado', 'Edad + 1', 'Pendiente'],
      [null, null, 'Transferencia', 'Encargo', 'Depósito', 'Sensorial', 'Edad + 5', 'Impreso'],
    ],
    'Materia prima': [
      ['ID', 'Nombre', 'Costo', 'Fecha', 'Observaciones'],
      [1, 'Filamento PROMEDIO x 1kg', 21588.89, null, 'Automático'],
      [2, 'Bolsa', 30, d('2026-04-14'), null],
      [3, 'Tarjeta 14x7', 140, d('2026-04-14'), null],
      [4, 'Costo total de la impresora', 162.03, d('2026-04-14'), null],
      [],
      ['FILAMENTOS - una fila por rollo comprado'],
      ['Fecha compra', 'Marca', 'Color', 'Material', 'Precio x 1kg', 'En stock (S/N)', 'Notas'],
      [d('2026-04-14'), 'Bambu Lab', 'Rojo', 'PLA', 25500, 'S', 'ML'],
      [d('2026-04-14'), 'Bambu Lab', 'Azul', 'PLA', 25500, 'N', null],
    ],
    PRODUCTOS: [
      ['Código', 'Producto', 'Categoría', 'Edad', 'Precio de lista', 'ID perfil en COSTOS', 'Costo unitario', 'Margen', 'Notas'],
      ['TIB', 'Tiburón articulado', 'Articulado', 'Edad + 5', 6000, 2, 877.17, 0.85, null],
      ['MTIB', 'Mini tiburón articulado', 'Articulado', 'Edad + 1', 3000, 5, null, null, 'Pack de 2'],
      ['PANAL', 'Panal de purga', 'Sensorial', null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null],
    ],
    COSTOS: [
      ['ID', 'Nombre', 'Detalle', 'Unidades por placa', 'Tiempo de placa', 'Material usado en G.', 'Merma en G.', 'Tiempo de impresión pieza', 'Costo material', 'Costo máquina *', 'Costo Packaging', 'Costo total'],
      [1, 'Tiburón articulado', 'Simple', 1, time(70), 20.47, 3.53, null, null, null, 170, null],
      [2, 'Tiburón articulado', 'Lámina completa', 3, time(190), 20.42, 2.91, null, null, null, 170, null],
      [5, 'Mini tiburón articulado', 'Bicolor', 4, time(110), 21.65, 0.26, null, null, null, 85, null],
      [99, 'Producto que no existe', 'x', 1, time(10), 1, 0, null, null, null, 0, null],
    ],
    STOCK: [
      ['SKU', 'Código producto', 'Producto', 'Colores', 'Ubicación', 'Stock inicial', 'Producido', 'Vendido', 'Stock actual', 'Avisar con', 'Estado', 'Precio de lista', 'Impresión inicial'],
      ['TIB-AZU', 'TIB', 'Tiburón articulado', 'Azul', 'Local', 1, 0, 1, 0, 1, 'SIN STOCK', 6000, d('2026-05-25')],
      ['LIZ-NEG-NAF', 'TIB', null, 'Negro, Nafta Super', 'Depósito', 3, 0, 0, 3, 1, 'OK', 6000, null],
      ['MTIB-AZU-BLA', 'MTIB', null, 'Azul, Blaco', 'Local', 2, 0, 0, 2, 0, 'OK', 3000, null],
      ['XX-ROJ', 'XX', null, 'Rojo', 'Local', 1, 0, 0, 1, 1, 'OK', null, null],
    ],
    PRODUCCION: [
      ['Fecha', 'SKU', 'Producto', 'Colores', 'Cantidad', 'Notas', 'Aviso'],
      [d('2026-10-07'), 'TIB-AZU', null, null, 2, null, null],
      [d('2026-10-07'), 'LIZ-NEG-NAF', null, null, 1, 'placa doble', null],
      [d('2026-10-08'), 'NOEXISTE', null, null, 1, null, null],
    ],
    VENTAS: [
      ['Próximo N° de venta:', 'Próximo N° de venta:', 3],
      ['N° venta', 'Fecha', 'SKU', 'Producto', 'Colores', 'Cant.', 'Precio de lista', 'Importe distinto (opcional)', 'Importe', 'Medio de pago', 'Canal', 'Cliente', 'Notas'],
      [1, d('2026-10-15'), 'TIB-AZU', null, null, 2, 6000, null, 12000, 'Transferencia', 'Local', 'Andrea', null],
      [1, d('2026-10-15'), 'MTIB-AZU-BLA', null, null, 1, 3000, 4500, 4500, null, null, null, 'precio especial'],
      [1, d('2026-10-15'), 'DESC', null, null, 1, 0, -2000, -2000, null, null, null, null],
      [2, d('2026-10-20'), 'LIZ-NEG-NAF', null, null, 1, 6000, null, 6000, 'Efectivo', 'Feria', null, null],
      [null, null, null, null, null, null, null, null, null, null, null, null, null],
    ],
    PEDIDOS: [
      ['Próximo N° de pedido:'],
      ['N° pedido', 'Fecha', 'Cliente', 'SKU', 'Producto', 'Colores', 'Cant.', 'Precio de lista', 'Importe distinto (opcional)', 'Importe', 'Total del pedido', 'Estado', 'Stock actual', 'Falta imprimir', 'Notas'],
      [1, d('2026-10-13'), 'Andre', 'TIB-AZU', null, null, 1, 6000, null, 6000, null, 'Impreso', null, null, 'el azul'],
      [1, d('2026-10-13'), 'Andre', null, null, null, 1, null, 5000, 5000, null, 'Pendiente', null, null, 'Tabla silábica'],
      [1, d('2026-10-13'), 'Andre', 'DESC', null, null, 1, 0, -500, -500, null, 'Impreso', null, null, null],
    ],
    RESUMEN: [
      ['RESUMEN'],
      ['Unidades vendidas (sistema viejo)', 18],
      ['Ingresos (sistema viejo)', 113500],
    ],
  };
}

describe('importación de la planilla', () => {
  const { payload, warnings } = parseInventoryWorkbook(workbook());
  const messages = warnings.map((w) => `${w.sheet}: ${w.message}`);

  it('lee las listas y convierte las edades en etiquetas', () => {
    expect(payload.lists.payment_methods).toEqual(['Efectivo', 'Transferencia']);
    expect(payload.lists.locations).toEqual(['Local', 'Depósito']);
    expect(payload.lists.age_tags).toEqual(['+1', '+5']);
  });

  it('separa insumos, impresora y rollos', () => {
    expect(payload.supplies.map((s) => s.name)).toEqual(['Bolsa', 'Tarjeta 14x7']);
    expect(payload.printer).toEqual({ name: 'Impresora principal', hourly_cost: 162.03 });
    expect(payload.material_lots).toHaveLength(2);
    expect(payload.material_lots[1]).toMatchObject({ price: 25500, in_stock: false, purchased_on: '2026-04-14' });
  });

  it('productos con etiqueta de edad y aviso si falta el precio', () => {
    expect(payload.products.map((p) => p.code)).toEqual(['TIB', 'MTIB', 'PANAL']);
    expect(payload.products[0]).toMatchObject({ category: 'Articulado', age_tag: '+5', list_price: 6000 });
    expect(messages).toContain('PRODUCTOS: Panal de purga no tiene precio de lista.');
  });

  it('recetas: vincula por ID y por nombre, convierte tiempos y respeta el packaging manual', () => {
    const tib = payload.recipes.filter((r) => r.product_code === 'TIB');
    expect(tib.map((r) => [r.name, r.is_default])).toEqual([
      ['Simple', false],
      ['Lámina completa', true],
    ]);
    expect(tib[1]).toMatchObject({ units_per_plate: 3, plate_minutes: 190, grams: 20.42, waste_grams: 2.91, extra_cost: 0 });
    expect(tib[1]!.supplies.map((s) => s.name)).toEqual(['Bolsa', 'Tarjeta 14x7']);

    const mini = payload.recipes.find((r) => r.product_code === 'MTIB')!;
    expect(mini).toMatchObject({ supplies: [], extra_cost: 85, is_default: true });
    expect(messages.some((m) => m.includes('perfil 99'))).toBe(true);
  });

  it('variantes: colores con código del SKU, "Blaco" corregido y SKU de producto inexistente descartado', () => {
    expect(payload.variants.map((v) => v.sku)).toEqual(['TIB-AZU', 'LIZ-NEG-NAF', 'MTIB-AZU-BLA']);
    expect(payload.variants[2]).toMatchObject({ colors: ['Azul', 'Blanco'], low_stock_threshold: 0, initial_stock: 2 });
    expect(payload.colors).toContainEqual({ name: 'Nafta Super', code: 'NAF' });
    expect(messages.some((m) => m.includes('XX-ROJ'))).toBe(true);
  });

  it('producción agrupada por día', () => {
    expect(payload.production).toEqual([
      { produced_on: '2026-10-07', notes: 'placa doble', items: [{ sku: 'TIB-AZU', quantity: 2 }, { sku: 'LIZ-NEG-NAF', quantity: 1 }] },
    ]);
    expect(messages.some((m) => m.includes('NOEXISTE'))).toBe(true);
  });

  it('ventas: agrupa por número, la fila DESC pasa a descuento y el importe distinto a precio unitario', () => {
    expect(payload.sales).toHaveLength(2);
    expect(payload.sales[0]).toEqual({
      number: 1,
      sold_on: '2026-10-15',
      payment_method: 'Transferencia',
      channel: 'Local',
      customer: 'Andrea',
      discount_amount: 2000,
      notes: 'precio especial',
      items: [
        { sku: 'TIB-AZU', quantity: 2 },
        { sku: 'MTIB-AZU-BLA', quantity: 1, unit_price: 4500 },
      ],
    });
  });

  it('pedidos: línea sin SKU como línea libre y estado más atrasado', () => {
    expect(payload.orders[0]).toMatchObject({
      number: 1,
      status: 'pending',
      discount_amount: 500,
      items: [
        { sku: 'TIB-AZU', quantity: 1, unit_price: null },
        { sku: null, description: 'Tabla silábica', quantity: 1, unit_price: 5000 },
      ],
    });
  });

  it('histórico del sistema anterior', () => {
    expect(payload.legacy).toEqual([{ label: 'Sistema anterior (antes de la planilla)', units: 18, revenue: 113500, notes: 'Importado de RESUMEN' }]);
  });

  it('falla con un mensaje claro si no es la planilla esperada', () => {
    expect(() => parseInventoryWorkbook({ Hoja1: [['a', 'b']] })).toThrow(WorkbookFormatError);
  });

  it('las celdas con fórmula usan el último resultado', () => {
    expect(cellValue({ formula: 'A1*2', result: 10 })).toBe(10);
    expect(cellValue({ sharedFormula: 'B2', result: 'OK' })).toBe('OK');
    expect(cellValue({ richText: [{ text: 'Hola ' }, { text: 'mundo' }] })).toBe('Hola mundo');
    expect(cellValue({ formula: 'X', result: { error: '#N/A' } })).toBeNull();
  });
});
