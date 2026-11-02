// Lee la planilla "Inventario Stock" (hojas PRODUCTOS, STOCK, VENTAS, PRODUCCION, PEDIDOS,
// COSTOS, Materia prima, LISTAS, RESUMEN) y la convierte en el JSON que espera la función
// import_workbook de la base. Las columnas se buscan por el texto del encabezado, así que
// funciona aunque se hayan agregado o movido columnas.

import { normalizeCode, suggestColorCode } from '../sku';
import type { Cell, SheetMatrix, WorkbookData } from './workbook';

export interface ImportPayload {
  lists: { payment_methods: string[]; channels: string[]; locations: string[]; categories: string[]; age_tags: string[] };
  colors: { name: string; code: string }[];
  printer: { name: string; hourly_cost: number } | null;
  supplies: { name: string; unit_cost: number; notes: string | null }[];
  material_lots: {
    material: string;
    purchased_on: string | null;
    brand: string | null;
    color_name: string | null;
    price: number;
    in_stock: boolean;
    notes: string | null;
  }[];
  products: { code: string; name: string; category: string | null; age_tag: string | null; list_price: number | null; notes: string | null }[];
  recipes: {
    product_code: string;
    name: string;
    units_per_plate: number;
    plate_minutes: number;
    material: string;
    grams: number;
    waste_grams: number;
    supplies: { name: string; quantity: number }[];
    extra_cost: number;
    notes: string | null;
    is_default: boolean;
  }[];
  variants: {
    sku: string;
    product_code: string;
    colors: string[];
    location: string | null;
    initial_stock: number;
    initial_date: string | null;
    low_stock_threshold: number;
    notes: string | null;
  }[];
  production: { produced_on: string; notes: string | null; items: { sku: string; quantity: number }[] }[];
  sales: {
    number: number;
    sold_on: string;
    payment_method: string | null;
    channel: string | null;
    customer: string | null;
    discount_amount: number;
    notes: string | null;
    items: { sku: string; quantity: number; unit_price?: number }[];
  }[];
  orders: {
    number: number;
    ordered_on: string | null;
    customer: string | null;
    status: 'pending' | 'in_production' | 'ready' | 'delivered' | 'cancelled';
    discount_amount: number;
    notes: string | null;
    items: { sku: string | null; description: string | null; quantity: number; unit_price: number | null }[];
  }[];
  legacy: { label: string; units: number; revenue: number; notes: string | null }[];
}

export interface ImportIssue {
  sheet: string;
  row?: number;
  message: string;
}

export interface ParsedWorkbook {
  payload: ImportPayload;
  warnings: ImportIssue[];
}

export class WorkbookFormatError extends Error {}

// Utilidades de lectura -----------------------------------------------------------------

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function text(cell: Cell | undefined): string | null {
  if (cell == null) return null;
  if (cell instanceof Date) return toIsoDate(cell);
  const s = String(cell).trim();
  return s === '' ? null : s;
}

function num(cell: Cell | undefined): number | null {
  if (cell == null || cell === '') return null;
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null;
  if (typeof cell === 'string') {
    const cleaned = cell.replace(/[$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    const n = Number(cleaned);
    return cleaned !== '' && Number.isFinite(n) ? n : null;
  }
  return null;
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function date(cell: Cell | undefined): string | null {
  if (cell == null) return null;
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? null : toIsoDate(cell);
  if (typeof cell === 'number' && cell > 1) return toIsoDate(new Date(EXCEL_EPOCH + cell * 86_400_000));
  if (typeof cell === 'string') {
    const m = cell.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(cell.trim())) return cell.trim().slice(0, 10);
  }
  return null;
}

/** Duración guardada como hora del día (fracción de día) → minutos. */
function minutes(cell: Cell | undefined): number | null {
  if (cell == null) return null;
  if (cell instanceof Date) return Math.round(((cell.getTime() - EXCEL_EPOCH) / 60_000) * 100) / 100;
  if (typeof cell === 'number') return Math.round(cell * 1440 * 100) / 100;
  if (typeof cell === 'string') {
    const m = cell.trim().match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
    if (m) return Number(m[1]) * 60 + Number(m[2]) + Number(m[3] ?? 0) / 60;
  }
  return null;
}

function findSheet(wb: WorkbookData, ...names: string[]): SheetMatrix | null {
  const wanted = names.map(normalizeText);
  const key = Object.keys(wb).find((k) => wanted.includes(normalizeText(k)));
  return key ? wb[key]! : null;
}

interface Table {
  /** Índice (0) de la fila de encabezados. */
  headerRow: number;
  rows: { index: number; get: (header: string) => Cell | undefined }[];
}

/**
 * Busca la fila de encabezados que contiene todas las columnas `required` y devuelve las filas
 * de datos debajo. `get('fecha')` busca la columna cuyo encabezado empieza con ese texto.
 */
function readTable(matrix: SheetMatrix, required: string[], opts: { from?: number; until?: (row: Cell[]) => boolean } = {}): Table | null {
  const req = required.map(normalizeText);
  for (let r = opts.from ?? 0; r < Math.min(matrix.length, (opts.from ?? 0) + 30); r++) {
    const headers = (matrix[r] ?? []).map((c) => (typeof c === 'string' ? normalizeText(c) : ''));
    if (!req.every((h) => headers.some((x) => x.startsWith(h)))) continue;

    const colOf = new Map<string, number>();
    const col = (header: string) => {
      const key = normalizeText(header);
      if (!colOf.has(key)) colOf.set(key, headers.findIndex((x) => x.startsWith(key)));
      return colOf.get(key)!;
    };
    const rows: Table['rows'] = [];
    for (let i = r + 1; i < matrix.length; i++) {
      const row = matrix[i] ?? [];
      if (opts.until?.(row)) break;
      rows.push({
        index: i,
        get: (header) => {
          const c = col(header);
          return c >= 0 ? row[c] : undefined;
        },
      });
    }
    return { headerRow: r, rows };
  }
  return null;
}

function unique(values: (string | null)[]): string[] {
  const seen = new Map<string, string>();
  for (const v of values) if (v && !seen.has(normalizeText(v))) seen.set(normalizeText(v), v);
  return [...seen.values()];
}

/** "Edad + 5" → "+5". */
function ageTag(value: string | null): string | null {
  if (!value) return null;
  const m = value.match(/\+\s*(\d+)/);
  return m ? `+${m[1]}` : value;
}

const ORDER_STATUS: Record<string, ImportPayload['orders'][number]['status']> = {
  pendiente: 'pending',
  'en impresion': 'in_production',
  impreso: 'ready',
  listo: 'ready',
  entregado: 'delivered',
  cancelado: 'cancelled',
};

const DISCOUNT_SKU = 'DESC';

// Parser -----------------------------------------------------------------------------------

export function parseInventoryWorkbook(wb: WorkbookData): ParsedWorkbook {
  const warnings: ImportIssue[] = [];
  const warn = (sheet: string, message: string, row?: number) =>
    warnings.push({ sheet, message, ...(row !== undefined ? { row: row + 1 } : {}) });

  const payload: ImportPayload = {
    lists: { payment_methods: [], channels: [], locations: [], categories: [], age_tags: [] },
    colors: [],
    printer: null,
    supplies: [],
    material_lots: [],
    products: [],
    recipes: [],
    variants: [],
    production: [],
    sales: [],
    orders: [],
    legacy: [],
  };

  // LISTAS ----------------------------------------------------------------------------------
  const listas = findSheet(wb, 'LISTAS');
  if (listas) {
    const t = readTable(listas, ['medios de pago']);
    const column = (h: string) => unique((t?.rows ?? []).map((r) => text(r.get(h))));
    payload.lists.payment_methods = column('medios de pago');
    payload.lists.channels = column('canales');
    payload.lists.locations = column('ubicaciones');
    payload.lists.categories = column('categorias');
    payload.lists.age_tags = unique(column('edades').map(ageTag));
  } else {
    warn('LISTAS', 'No se encontró la hoja; se usan las listas por defecto.');
  }

  // Materia prima: insumos, impresora y rollos --------------------------------------------
  const supplyById = new Map<number, string>();
  const mp = findSheet(wb, 'Materia prima');
  if (mp) {
    const top = readTable(mp, ['id', 'nombre', 'costo'], { until: (row) => row.every((c) => c == null) });
    for (const r of top?.rows ?? []) {
      const id = num(r.get('id'));
      const name = text(r.get('nombre'));
      const cost = num(r.get('costo'));
      if (id == null || !name) continue;
      const n = normalizeText(name);
      if (n.includes('promedio')) continue; // calculado: promedio de los rollos
      if (n.includes('impresora')) {
        if (cost != null) payload.printer = { name: 'Impresora principal', hourly_cost: cost };
        continue;
      }
      if (cost == null) {
        warn('Materia prima', `"${name}" no tiene costo; no se importa.`, r.index);
        continue;
      }
      supplyById.set(id, name);
      payload.supplies.push({ name, unit_cost: cost, notes: text(r.get('observaciones')) });
    }

    const lots = readTable(mp, ['fecha compra', 'precio'], { until: (row) => row.every((c) => c == null) });
    for (const r of lots?.rows ?? []) {
      const price = num(r.get('precio'));
      if (price == null) continue;
      const stock = normalizeText(text(r.get('en stock')) ?? 's');
      payload.material_lots.push({
        material: text(r.get('material')) ?? 'PLA',
        purchased_on: date(r.get('fecha compra')),
        brand: text(r.get('marca')),
        color_name: text(r.get('color')),
        price,
        in_stock: stock.startsWith('s'),
        notes: text(r.get('notas')),
      });
    }
  } else {
    warn('Materia prima', 'No se encontró la hoja; los costos de material quedan en 0.');
  }

  // PRODUCTOS --------------------------------------------------------------------------------
  const productosSheet = findSheet(wb, 'PRODUCTOS');
  if (!productosSheet) throw new WorkbookFormatError('Falta la hoja PRODUCTOS.');
  const productos = readTable(productosSheet, ['codigo', 'producto']);
  if (!productos) throw new WorkbookFormatError('No se encontraron los encabezados de PRODUCTOS (Código, Producto).');

  const productCodes = new Set<string>();
  const productByProfile = new Map<number, string>();
  const productByName = new Map<string, string>();
  for (const r of productos.rows) {
    const raw = text(r.get('codigo'));
    const name = text(r.get('producto'));
    if (!raw || !name) continue;
    const code = normalizeCode(raw);
    if (!code || code.length > 12) {
      warn('PRODUCTOS', `Código inválido "${raw}".`, r.index);
      continue;
    }
    if (productCodes.has(code)) {
      warn('PRODUCTOS', `Código repetido ${code}; se usa la primera fila.`, r.index);
      continue;
    }
    productCodes.add(code);
    const price = num(r.get('precio'));
    if (price == null) warn('PRODUCTOS', `${name} no tiene precio de lista.`, r.index);
    payload.products.push({
      code,
      name,
      category: text(r.get('categoria')),
      age_tag: ageTag(text(r.get('edad'))),
      list_price: price,
      notes: text(r.get('notas')),
    });
    const profile = num(r.get('id perfil'));
    if (profile != null) productByProfile.set(profile, code);
    productByName.set(normalizeText(name), code);
  }

  // COSTOS → recetas -------------------------------------------------------------------------
  const costos = findSheet(wb, 'COSTOS');
  const costTable = costos ? readTable(costos, ['id', 'nombre', 'unidades por placa']) : null;
  if (!costTable) {
    warn('COSTOS', 'No se encontró la hoja o sus encabezados; los productos quedan sin receta de costo.');
  } else {
    // En la planilla, el packaging es la fórmula "insumo ID 2 + insumo ID 3" (bolsa + tarjeta).
    const defaultSupplies = [...supplyById.entries()]
      .filter(([id]) => id === 2 || id === 3)
      .map(([, name]) => ({ name, quantity: 1 }));
    // Primero las filas vinculadas desde PRODUCTOS, así las demás del mismo nombre se asocian.
    const profiles = costTable.rows
      .map((r) => ({ r, id: num(r.get('id')), name: text(r.get('nombre')) }))
      .filter((p): p is { r: Table['rows'][number]; id: number; name: string } => p.id != null && p.name != null);
    for (const { name, id } of profiles) {
      const code = productByProfile.get(id);
      if (code) productByName.set(normalizeText(name), code);
    }

    for (const { r, id, name } of profiles) {
      const code = productByProfile.get(id) ?? productByName.get(normalizeText(name));
      if (!code) {
        warn('COSTOS', `El perfil ${id} "${name}" no corresponde a ningún producto; no se importa.`, r.index);
        continue;
      }
      // Packaging: si es la fórmula bolsa + tarjeta se importan esos insumos; si es un
      // número cargado a mano se respeta como costo extra.
      const packaging = r.get('costo packaging');
      const packagingValue = num(packaging);
      const isDefaultPackaging = packagingValue != null && Math.abs(packagingValue - defaultSupplies.reduce((s, x) => s + (payload.supplies.find((p) => p.name === x.name)?.unit_cost ?? 0), 0)) < 0.01;
      const detail = text(r.get('detalle'));
      payload.recipes.push({
        product_code: code,
        name: detail && normalizeText(detail) !== normalizeText(name) ? detail : `Perfil ${id}`,
        units_per_plate: num(r.get('unidades por placa')) ?? 1,
        plate_minutes: minutes(r.get('tiempo de placa')) ?? 0,
        material: 'PLA',
        grams: num(r.get('material usado')) ?? 0,
        waste_grams: num(r.get('merma')) ?? 0,
        supplies: isDefaultPackaging ? defaultSupplies : [],
        extra_cost: !isDefaultPackaging && packagingValue ? packagingValue : 0,
        notes: [text(r.get('ovservaciones')) ?? text(r.get('observaciones')), `ID ${id} en la planilla`].filter(Boolean).join(' · '),
        is_default: productByProfile.get(id) === code,
      });
    }
  }

  // STOCK → variantes -------------------------------------------------------------------------
  const stockSheet = findSheet(wb, 'STOCK');
  if (!stockSheet) throw new WorkbookFormatError('Falta la hoja STOCK.');
  const stock = readTable(stockSheet, ['sku', 'codigo producto']);
  if (!stock) throw new WorkbookFormatError('No se encontraron los encabezados de STOCK (SKU, Código producto).');

  const skus = new Set<string>();
  const productOfSku = new Map<string, string>();
  const colorCodes = new Map<string, string>();
  for (const r of stock.rows) {
    const rawSku = text(r.get('sku'));
    if (!rawSku) continue;
    const sku = rawSku.toUpperCase().replace(/\s+/g, '');
    const code = normalizeCode(text(r.get('codigo producto')) ?? '');
    if (!productCodes.has(code)) {
      warn('STOCK', `${sku}: el código de producto "${code}" no está en PRODUCTOS; no se importa.`, r.index);
      continue;
    }
    if (!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(sku) || sku === DISCOUNT_SKU) {
      warn('STOCK', `SKU inválido "${rawSku}"; no se importa.`, r.index);
      continue;
    }
    if (skus.has(sku)) {
      warn('STOCK', `SKU repetido ${sku}; se usa la primera fila.`, r.index);
      continue;
    }
    skus.add(sku);
    productOfSku.set(sku, code);

    const colors = (text(r.get('colores')) ?? '')
      .split(/[,/]/)
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => (normalizeText(c) === 'blaco' ? 'Blanco' : c));
    // El código de cada color sale del SKU cuando la cantidad coincide (LIZ-NEG-NAF).
    const parts = sku.split('-').slice(1);
    colors.forEach((c, i) => {
      const key = normalizeText(c);
      if (!colorCodes.has(key)) colorCodes.set(key, parts.length === colors.length ? parts[i]! : suggestColorCode(c));
    });

    const initial = num(r.get('stock inicial')) ?? 0;
    if (!Number.isInteger(initial)) warn('STOCK', `${sku}: stock inicial ${initial} no es entero; se redondea.`, r.index);
    payload.variants.push({
      sku,
      product_code: code,
      colors,
      location: text(r.get('ubicacion')),
      initial_stock: Math.round(initial),
      initial_date: date(r.get('impresion inicial')),
      low_stock_threshold: Math.max(0, Math.round(num(r.get('avisar con')) ?? 1)),
      notes: text(r.get('notas')),
    });
  }
  const colorNames = unique(payload.variants.flatMap((v) => v.colors));
  payload.colors = colorNames.map((name) => ({ name, code: colorCodes.get(normalizeText(name)) ?? suggestColorCode(name) }));

  const priceOfSku = (sku: string) => payload.products.find((p) => p.code === productOfSku.get(sku))?.list_price ?? 0;

  // PRODUCCION ------------------------------------------------------------------------------------
  const prodSheet = findSheet(wb, 'PRODUCCION', 'PRODUCCIÓN');
  const prod = prodSheet ? readTable(prodSheet, ['fecha', 'sku', 'cantidad']) : null;
  if (!prod) warn('PRODUCCION', 'No se encontró la hoja o sus encabezados.');
  const runs = new Map<string, ImportPayload['production'][number]>();
  for (const r of prod?.rows ?? []) {
    const sku = text(r.get('sku'))?.toUpperCase();
    const qty = num(r.get('cantidad'));
    const day = date(r.get('fecha'));
    if (!sku && qty == null) continue;
    if (!sku || !skus.has(sku)) {
      warn('PRODUCCION', `SKU desconocido "${sku ?? ''}"; no se importa la fila.`, r.index);
      continue;
    }
    if (!day || qty == null || qty <= 0) {
      warn('PRODUCCION', `${sku}: falta la fecha o la cantidad; no se importa la fila.`, r.index);
      continue;
    }
    // Una tanda de producción por día.
    const run = runs.get(day) ?? { produced_on: day, notes: null, items: [] };
    run.items.push({ sku, quantity: Math.round(qty) });
    const note = text(r.get('notas'));
    if (note) run.notes = run.notes ? `${run.notes} · ${note}` : note;
    runs.set(day, run);
  }
  payload.production = [...runs.values()].sort((a, b) => a.produced_on.localeCompare(b.produced_on));

  // VENTAS -------------------------------------------------------------------------------------------
  const ventasSheet = findSheet(wb, 'VENTAS');
  const ventas = ventasSheet ? readTable(ventasSheet, ['n° venta', 'fecha', 'sku']) : null;
  if (!ventas) warn('VENTAS', 'No se encontró la hoja o sus encabezados.');
  const sales = new Map<number, ImportPayload['sales'][number] & { subtotal: number }>();
  for (const r of ventas?.rows ?? []) {
    const number = num(r.get('n° venta'));
    const sku = text(r.get('sku'))?.toUpperCase() ?? null;
    if (number == null && !sku) continue;
    if (number == null || !Number.isInteger(number) || number <= 0) {
      warn('VENTAS', 'Fila sin N° de venta; no se importa.', r.index);
      continue;
    }
    const day = date(r.get('fecha'));
    let sale = sales.get(number);
    if (!sale) {
      if (!day) {
        warn('VENTAS', `Venta ${number} sin fecha; no se importa la fila.`, r.index);
        continue;
      }
      sale = { number, sold_on: day, payment_method: null, channel: null, customer: null, discount_amount: 0, notes: null, items: [], subtotal: 0 };
      sales.set(number, sale);
    }
    sale.payment_method ??= text(r.get('medio de pago'));
    sale.channel ??= text(r.get('canal'));
    sale.customer ??= text(r.get('cliente'));
    const note = text(r.get('notas'));
    if (note) sale.notes = sale.notes ? `${sale.notes} · ${note}` : note;

    const qty = num(r.get('cant')) ?? 0;
    const amount = num(r.get('importe distinto'));
    if (sku === DISCOUNT_SKU) {
      sale.discount_amount += Math.abs(amount ?? 0);
      continue;
    }
    if (!sku || !skus.has(sku)) {
      warn('VENTAS', `Venta ${number}: SKU desconocido "${sku ?? ''}"; no se importa la línea.`, r.index);
      continue;
    }
    if (qty <= 0) {
      warn('VENTAS', `Venta ${number}: ${sku} sin cantidad; no se importa la línea.`, r.index);
      continue;
    }
    const item: ImportPayload['sales'][number]['items'][number] = { sku, quantity: Math.round(qty) };
    if (amount != null) item.unit_price = Math.round((amount / qty) * 100) / 100;
    sale.items.push(item);
    sale.subtotal += item.quantity * (item.unit_price ?? priceOfSku(sku));
  }
  for (const { subtotal, ...sale } of [...sales.values()].sort((a, b) => a.number - b.number)) {
    if (sale.items.length === 0) {
      warn('VENTAS', `Venta ${sale.number} no tiene productos válidos; no se importa.`);
      continue;
    }
    if (sale.discount_amount > subtotal) {
      warn('VENTAS', `Venta ${sale.number}: el descuento supera el subtotal; se limita a ${subtotal}.`);
      sale.discount_amount = subtotal;
    }
    payload.sales.push(sale);
  }

  // PEDIDOS ------------------------------------------------------------------------------------------
  const pedidosSheet = findSheet(wb, 'PEDIDOS');
  const pedidos = pedidosSheet ? readTable(pedidosSheet, ['n° pedido', 'fecha', 'sku']) : null;
  const orders = new Map<number, ImportPayload['orders'][number] & { statuses: string[] }>();
  for (const r of pedidos?.rows ?? []) {
    const number = num(r.get('n° pedido'));
    const sku = text(r.get('sku'))?.toUpperCase() ?? null;
    const qty = num(r.get('cant'));
    if (number == null && !sku && qty == null) continue;
    if (number == null || !Number.isInteger(number) || number <= 0) {
      warn('PEDIDOS', 'Fila sin N° de pedido; no se importa.', r.index);
      continue;
    }
    let order = orders.get(number);
    if (!order) {
      order = { number, ordered_on: date(r.get('fecha')), customer: text(r.get('cliente')), status: 'pending', discount_amount: 0, notes: null, items: [], statuses: [] };
      orders.set(number, order);
    }
    const status = normalizeText(text(r.get('estado')) ?? '');
    if (status) order.statuses.push(status);
    const amount = num(r.get('importe distinto'));
    const note = text(r.get('notas'));
    if (sku === DISCOUNT_SKU) {
      order.discount_amount += Math.abs(amount ?? 0);
      continue;
    }
    const quantity = Math.round(qty ?? 0);
    if (quantity <= 0) {
      warn('PEDIDOS', `Pedido ${number}: línea sin cantidad; no se importa.`, r.index);
      continue;
    }
    if (sku && skus.has(sku)) {
      order.items.push({ sku, description: null, quantity, unit_price: amount != null ? Math.round((amount / quantity) * 100) / 100 : null });
      if (note) order.notes = order.notes ? `${order.notes} · ${sku}: ${note}` : `${sku}: ${note}`;
    } else {
      // Sin SKU (o desconocido): línea libre con la nota como descripción.
      const description = [sku, note].filter(Boolean).join(' — ') || 'Producto sin SKU';
      if (sku) warn('PEDIDOS', `Pedido ${number}: SKU desconocido "${sku}"; queda como línea libre.`, r.index);
      order.items.push({ sku: null, description, quantity, unit_price: amount != null ? Math.round((amount / quantity) * 100) / 100 : 0 });
    }
  }
  for (const { statuses, ...order } of [...orders.values()].sort((a, b) => a.number - b.number)) {
    if (order.items.length === 0) continue;
    // El estado era por línea; el pedido toma el más atrasado.
    const mapped = statuses.map((s) => ORDER_STATUS[s] ?? 'pending');
    const rank = ['pending', 'in_production', 'ready', 'delivered', 'cancelled'] as const;
    order.status = mapped.length ? rank.find((s) => mapped.includes(s)) ?? 'pending' : 'pending';
    if (new Set(mapped).size > 1) {
      warn('PEDIDOS', `Pedido ${order.number} tenía líneas con estados distintos; queda como "${order.status}". Revisalo en el panel.`);
    }
    payload.orders.push(order);
  }

  // RESUMEN: histórico previo -----------------------------------------------------------------------
  const resumen = findSheet(wb, 'RESUMEN');
  if (resumen) {
    const valueOf = (label: string) => {
      const row = resumen.find((r) => typeof r[0] === 'string' && normalizeText(r[0]).startsWith(normalizeText(label)));
      return row ? num(row[1]) : null;
    };
    const units = valueOf('unidades vendidas (sistema viejo');
    const revenue = valueOf('ingresos (sistema viejo');
    if (units != null || revenue != null) {
      payload.legacy.push({
        label: 'Sistema anterior (antes de la planilla)',
        units: units ?? 0,
        revenue: revenue ?? 0,
        notes: 'Importado de RESUMEN',
      });
    }
  }

  return { payload, warnings };
}

export function summarizeImport(payload: ImportPayload) {
  return {
    products: payload.products.length,
    variants: payload.variants.length,
    initialStock: payload.variants.reduce((s, v) => s + Math.max(0, v.initial_stock), 0),
    recipes: payload.recipes.length,
    supplies: payload.supplies.length,
    materialLots: payload.material_lots.length,
    productionUnits: payload.production.reduce((s, r) => s + r.items.reduce((a, i) => a + i.quantity, 0), 0),
    sales: payload.sales.length,
    orders: payload.orders.length,
  };
}
