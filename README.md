# Capas 3D

Gestión de stock, producción, ventas, pedidos y costos para emprendimientos de impresión 3D.
Nace de la planilla `3D - Inventario Stock .xlsx`; el diseño completo está en [docs/PROPUESTA.md](docs/PROPUESTA.md).

## Estructura

```
apps/web      → panel web (React + Vite + Tailwind)
apps/mobile   → app móvil (Expo SDK 58 + Expo Router)
packages/core → tipos, validaciones, cálculo de stock y costos, consultas compartidas
supabase/     → migraciones SQL, funciones de negocio, políticas por negocio y tests
docs/         → propuesta y decisiones de diseño
```

## Reglas de diseño

- **El stock es un libro de movimientos** (`stock_movements`): producción, ventas, ajustes, mermas,
  devoluciones y transferencias. No se edita ni se borra; se corrige con un movimiento nuevo.
- **Las reglas de negocio viven en Postgres.** Ventas, producción, ajustes y entregas de pedidos se hacen
  con funciones RPC (`register_sale`, `register_production`, `adjust_stock`, `transfer_stock`,
  `void_sale`, `deliver_order`). Las tablas de documentos son de sólo lectura para los clientes, así el
  panel y la app móvil se comportan igual.
- **Cada venta congela** precio de lista, precio cobrado, costo y comisiones del momento.
- **Multi-negocio** con Row Level Security: cada fila tiene `business_id` y las FK compuestas impiden
  apuntar a datos de otro negocio.
- **Valores de referencia**: el catálogo de modelos de impresora (precio local en USD, consumo, vida útil,
  mantenimiento) y el kWh por moneda viven en `printer_models` y `cost_references`; se actualizan con una
  migración y no cambian las impresoras ya cargadas.
- **Costos configurables**: impresoras (con plantilla de modelos y valores editables), materiales por lote,
  insumos y parámetros del negocio (kWh, mano de obra, margen objetivo).

## Primeros pasos

Requisitos: Node 20 o superior.

```bash
npm install
```

Tests de la base (corren en PGlite, un Postgres embebido; no hace falta Docker):

```bash
npm test
```

### Conectar el panel a Supabase

1. Crear un proyecto en [supabase.com](https://supabase.com).
2. Aplicar las migraciones de `supabase/migrations` en orden: con la CLI (`npx supabase link` y
   `npx supabase db push`) o pegándolas en el SQL Editor.
3. Copiar `apps/web/.env.example` como `apps/web/.env.local` y completar URL y anon key.
4. Levantar el panel:

```bash
npm run dev
```

Para probar todo junto (panel web + app móvil con Expo) en Windows, desde la raíz:

```bash
.\dev.cmd
```

El panel web se abre en otra ventana (http://localhost:5173) y Expo queda en esta con el QR para
Expo Go. Al cortar Expo con Ctrl+C se cierra también el panel. Opciones: `-Web` o `-Mobile` para
levantar uno solo, y `-Tunnel` si el celular no está en la misma red Wi-Fi. También se puede abrir
`dev.cmd` con doble clic. Antes hay que tener `apps/web/.env.local` y `apps/mobile/.env.local`.

Cuando cambie el esquema: `npm run db:push` aplica las migraciones nuevas y `npm run db:types`
regenera los tipos de `packages/core/src/database.types.ts`.

### Importar la planilla

1. En Google Sheets: Archivo → Descargar → Microsoft Excel (.xlsx).
2. En el panel, crear el negocio y entrar a **Configuración → Importar desde la planilla**.
3. Elegir el archivo, revisar el resumen y los avisos, e importar.

La importación corre en una sola transacción (`import_workbook`) y sólo se permite en un negocio sin
productos ni ventas. Qué se importa de cada hoja:

| Hoja | Se convierte en |
|---|---|
| PRODUCTOS | Productos, categoría, etiqueta de edad, precio |
| COSTOS | Recetas (la vinculada en PRODUCTOS queda por defecto); packaging fórmula → insumos, número fijo → costo extra |
| Materia prima | Insumos, rollos de filamento, impresora con su costo/hora |
| STOCK | Variantes con colores, ubicación, umbral de aviso y stock inicial |
| PRODUCCION | Tandas de producción (una por día) |
| VENTAS | Ventas con su número original; las filas `DESC` pasan a descuento |
| PEDIDOS | Pedidos; líneas sin SKU quedan como líneas libres; el estado es el más atrasado de sus líneas |
| LISTAS / RESUMEN | Medios de pago, canales, ubicaciones, categorías, edades; histórico del sistema anterior |

El test `supabase/tests/real-workbook.test.ts` importa la planilla real (si está en la raíz o en
`INV3D_WORKBOOK`) y comprueba que facturado, unidades, descuentos, ganancia, estados de stock y el costo de
cada producto coincidan con lo que calculaba la planilla.

## Importar desde MakerWorld

En "Nuevo producto" (web) se puede pegar el link de un diseño de makerworld.com para precargar el
producto y su receta. Los datos llegan por la Edge Function `makerworld-import`, que usa una API
**no documentada** de MakerWorld: puede cambiar o bloquearse sin aviso. La carga manual no depende de ella.

Para desplegarla (necesita la migración aplicada con `npm run db:push`):

```bash
npm run functions:deploy
```

## Estado

Etapa 0 (base) terminada:

- [x] Esquema de base, vistas de cálculo, funciones de negocio y políticas RLS
- [x] Tests de la base: costos iguales a la planilla, aislamiento entre negocios, ventas, anulación,
      pedidos, transferencias, historial de precios
- [x] `packages/core`: cálculo de costos y stock, SKU, validaciones, formato, consultas
- [x] Panel web: login, alta de negocio, layout, Inicio y Stock
- [x] Etapa 1: importador de la planilla (Configuración)
- [x] Etapa 1: Vender (con historial y anulación), Producción (con sugerencias de reimpresión), Pedidos
      (tablero por estado, entrega → venta), Catálogo (productos, variantes por color, historial de precios),
      ajustes y transferencias de stock, Costos (recetas con cálculo en vivo), Materiales (rollos, insumos,
      impresoras con plantilla de modelos) y Configuración (negocio, parámetros, listas, colores, etiquetas, equipo)
- [ ] Invitar usuarios al equipo por email
- [x] Etapa 2: Clientes (resumen e historial), Reportes (por producto, variante, categoría, color, canal,
      medio de pago, cliente y mes; stock valorizado y sin movimiento; exportación CSV) y app móvil
      (inicio, vender, producción, stock, pedidos) — ver [apps/mobile/README.md](apps/mobile/README.md)
- [ ] Etapa 3: invitaciones, uso sin conexión, publicación en tiendas, alta de negocios con plantillas
