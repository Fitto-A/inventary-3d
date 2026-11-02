# Propuesta: de la planilla "3D - Inventario Stock" a una aplicación

> Documento de diseño inicial · 27/10/2026
> Base: análisis de `3D - Inventario Stock .xlsx` (11 hojas, ~2.900 fórmulas).

---

## 1. Qué hace hoy la planilla

| Hoja | Rol | Lógica clave |
|---|---|---|
| **PRODUCTOS** | Catálogo (26 productos) | Código corto, nombre, categoría, edad, precio de lista, vínculo a un perfil de COSTOS → costo unitario y margen. |
| **STOCK** | Variantes / SKU (39) | SKU = `CÓDIGO-COL1-COL2`. Stock = inicial + producido − vendido. Estado: `OK`, `BAJO`, `SIN STOCK`, `A pedido` (umbral 0), `REVISAR` (negativo). Última impresión y última venta. Ubicación (Local / Depósito). |
| **VENTAS** | Registro de ventas | N° de venta agrupa varias filas. Precio de lista automático, "importe distinto" opcional. Las promos se cargan con una fila SKU `DESC` en negativo. Calcula costo y ganancia estimada por línea, total de la venta y avisos de validación. |
| **PRODUCCION** | Registro de impresiones | Fecha, SKU, cantidad → suma al stock. |
| **PEDIDOS** | Encargos | Estado (Pendiente / Impreso / Entregado / Cancelado). "Falta imprimir" = pedidos pendientes acumulados − stock actual. **No** toca el stock; al entregar se carga a mano en VENTAS. |
| **COSTOS** | Perfiles de costo (28) | Por producto y modalidad (simple, lámina completa…): unidades por placa, tiempo de placa, gramos + merma. Costo = material (precio prom. filamento/kg × g) + máquina ($/h × horas) + packaging (bolsa + tarjeta). |
| **Materia prima** | Insumos y filamento | Insumos con costo (bolsa, tarjeta, costo/hora de impresora). Tabla de rollos comprados; el costo de material usa el **promedio** de los rollos en stock. |
| **LISTAS** | Valores configurables | Medios de pago, canales, ubicaciones, categorías, edades, estados de pedido. |
| **RESUMEN** | Tablero | Facturado del mes y total, operaciones, unidades, ticket promedio, descuentos, ganancia estimada, valor del stock, alertas, ventas por mes, ranking por producto. |
| INICIO / ARCHIVO | Instructivo e histórico | Datos del sistema anterior (18 u., $113.500) como dato fijo. |

No se ven Apps Scripts en el `.xlsx` exportado (Google no los incluye). Si la planilla original tiene scripts o el Formulario de ventas hace algo más que cargar filas, hay que revisarlos aparte.

---

## 2. Limitaciones de la planilla que la app debería resolver

1. **Costos no congelados.** La ganancia de una venta vieja se recalcula con el precio de filamento de hoy. → La app guarda el costo y el precio *al momento* de cada venta.
2. **El descuento es un SKU falso (`DESC`).** → Descuento como campo de la venta (monto o %), y promociones/combos como entidad propia.
3. **El stock no tiene ajustes.** No hay forma de registrar roturas, regalos, impresiones fallidas, devoluciones ni pasar de Depósito a Local. → Un **libro de movimientos de stock** (cada entrada/salida es un registro con tipo y motivo).
4. **Pedidos y ventas están desconectados.** → Un pedido se convierte en venta con un clic y puede **reservar** stock.
5. **Colores codificados dentro del SKU.** → Los colores son datos (tabla de colores); el SKU se genera solo.
6. **Costo de máquina como número mágico** ($162/h). → Perfil de impresora: precio, vida útil, consumo eléctrico, precio del kWh, mantenimiento → costo/hora calculado.
7. **Filamento sin consumo real.** Se sabe qué rollos hay, pero no cuánto queda. → Cada producción descuenta gramos del material (opcional al principio).
8. **Faltan comisiones.** Mercado Pago, tarjetas o marketplaces cobran un %; la ganancia "estimada" hoy es bruta. → Comisión configurable por medio de pago y por canal.
9. **Clientes como texto libre** ("Andre", "Andrea"). → Entidad Cliente con contacto e historial.
10. **Escala**: rangos fijos (hasta fila 997, 200 SKU, 100 productos), fórmulas de columna completa que se vuelven lentas.

---

## 3. Conceptos generalizados (para que sirva a otros emprendimientos 3D)

| Concepto en la planilla | Concepto general en la app |
|---|---|
| Un único negocio | **Negocio** (multi-empresa), con usuarios y roles (dueño, operador). Moneda, idioma y zona horaria configurables. |
| Producto + SKU por color | **Producto** → **Variantes** definidas por atributos (color 1, color 2, tamaño, material…). Productos sin variantes también. |
| Categoría, Edad | Categorías + **etiquetas** libres (edad, temática, colección). |
| Unidades por venta (paquete de 2) | **Unidad de venta** vs. unidad impresa (packs y kits armados con varias piezas). |
| Perfil de COSTOS | **Receta de producción**: piezas por placa, tiempo, material(es) y gramos, merma, impresora, insumos (packaging), mano de obra (post-procesado), costos extra (diseño/licencia amortizada). Varias recetas por producto, una por defecto. |
| Filamento PLA | **Materiales** de cualquier tipo: PLA, PETG, TPU, resina (unidad g o ml). Compras por rollo/botella con precio y cantidad restante. |
| Impresora única | **Impresoras** con costo/hora calculado. |
| Local / Depósito | **Ubicaciones** de stock (local, depósito, feria, consignación en otro comercio). |
| Canal, medio de pago | Igual, pero con **comisión %** y costo fijo opcional. |
| Estados de pedido | Flujo fijo con nombres editables: Pendiente → En impresión → Listo → Entregado / Cancelado, con seña y fecha de entrega. |

---

## 4. Modelo de datos (PostgreSQL)

Todas las tablas llevan `business_id` (aislamiento por negocio) y `created_at / updated_at / created_by`.

```mermaid
erDiagram
  BUSINESS ||--o{ MEMBERSHIP : tiene
  BUSINESS ||--o{ PRODUCT : vende
  PRODUCT ||--o{ VARIANT : "se ofrece en"
  VARIANT }o--o{ COLOR : usa
  PRODUCT ||--o{ RECIPE : "se fabrica con"
  RECIPE }o--|| PRINTER : en
  RECIPE ||--o{ RECIPE_MATERIAL : consume
  RECIPE ||--o{ RECIPE_SUPPLY : usa
  RECIPE_MATERIAL }o--|| MATERIAL : de
  MATERIAL ||--o{ MATERIAL_LOT : "compras (rollos)"
  VARIANT ||--o{ STOCK_MOVEMENT : registra
  LOCATION ||--o{ STOCK_MOVEMENT : en
  PRODUCTION_RUN ||--o{ PRODUCTION_ITEM : incluye
  SALE ||--o{ SALE_ITEM : incluye
  ORDER ||--o{ ORDER_ITEM : incluye
  ORDER |o--o| SALE : "se convierte en"
  CUSTOMER ||--o{ SALE : compra
  CUSTOMER ||--o{ ORDER : encarga
```

**Catálogo**
- `products` — código, nombre, descripción, categoría, etiquetas, foto, unidad de venta, receta por defecto, activo.
- `variants` — SKU (autogenerado y editable), producto, atributos/colores, umbral de alerta, `a_pedido`, precio propio opcional, activo.
- `colors` — nombre, código de 3 letras, color hex (para mostrar muestras).
- `price_history` — precio de lista por producto/variante con fecha de vigencia (clave con inflación).

**Costos y materiales**
- `materials` — tipo (PLA, PETG, resina…), unidad (g/ml), color opcional.
- `material_lots` — compra de rollo/botella: fecha, marca, proveedor, cantidad, precio, cantidad restante, activo.
- `supplies` — insumos (bolsa, tarjeta, imanes, tornillos) con costo unitario e historial.
- `printers` — modelo, precio de compra, vida útil (h), consumo (W), mantenimiento/h → `costo_hora`. Se precarga desde `printer_models` (plantilla global con valores por defecto de modelos comunes: Bambu Lab A1/P1S/X1C, Creality, Prusa…) y cada negocio puede editar todos los valores.
- `business_settings` — parámetros generales editables con valor por defecto: precio del kWh, costo de mano de obra/h, margen objetivo, % de merma por defecto.
- `recipes` (+ `recipe_materials`, `recipe_supplies`) — lo que hoy es una fila de COSTOS.
- Vista `recipe_costs` — costo calculado al día (material + máquina + insumos + mano de obra + extras).

**Operación**
- `locations` — ubicaciones de stock.
- `stock_movements` — **fuente de verdad del stock**: variante, ubicación, cantidad (±), tipo (`inicial`, `produccion`, `venta`, `ajuste`, `merma`, `devolucion`, `transferencia`), referencia al documento, costo unitario, fecha.
- Vista `stock_levels` — stock por variante y ubicación, estado (OK/BAJO/SIN STOCK/A PEDIDO/REVISAR), reservado por pedidos, disponible.
- `production_runs` + `production_items` — fecha, impresora, receta, cantidades buenas y fallidas; genera movimientos y (opcional) consume material.
- `customers` — nombre, teléfono, Instagram, notas.
- `sales` + `sale_items` — número correlativo, fecha, cliente, canal, medio de pago, descuento, comisión, notas; líneas con **precio de lista, precio cobrado y costo congelados**.
- `orders` + `order_items` — número, cliente, estado, fecha comprometida, seña; reserva stock y se convierte en venta.
- `promotions` (fase 2) — combos y descuentos reutilizables.
- `legacy_totals` — histórico previo importado (lo de "ANTES DE ESTA PLANILLA").

---

## 5. Funcionalidades por pantalla

### Escritorio (completa)
1. **Inicio / Tablero** — KPIs del mes vs. mes anterior, ventas por mes (gráfico), top productos, alertas de stock, pedidos por entregar, "qué imprimir hoy".
2. **Vender** — carga rápida tipo punto de venta: buscar por nombre/SKU/color, carrito, precio editable, descuento, medio de pago, cliente. Avisos en vivo (sin stock, sin precio).
3. **Producción** — registrar lo impreso (también varias variantes de una misma placa), fallidas, impresora; lista sugerida de reimpresión.
4. **Pedidos** — tablero tipo kanban por estado, "falta imprimir", convertir en venta.
5. **Stock** — tabla con filtros (estado, ubicación, categoría), ajustes, transferencias, historial de movimientos por SKU.
6. **Catálogo** — productos con foto, generador de variantes por combinación de colores, precios e historial.
7. **Costos** — calculadora por receta con desglose visual (material / máquina / insumos / extras), margen, precio sugerido para un margen objetivo, alerta cuando el margen cae por inflación.
8. **Materiales e insumos** — rollos (con cuánto queda), insumos, impresoras.
9. **Clientes** — historial de compras y pedidos.
10. **Reportes** — ventas por período/canal/medio de pago/producto/color, rentabilidad real (con comisiones), rotación y productos sin movimiento, valorización del stock, consumo de material. Exportar a Excel/CSV/PDF.
11. **Configuración** — negocio, usuarios, listas, colores, ubicaciones, comisiones; **importar desde planilla**.

### Móvil (básica)
- Registrar venta rápida (reemplaza el Formulario de Google).
- Registrar producción.
- Consultar stock y precio (con búsqueda y, a futuro, escaneo de QR en la etiqueta).
- Ver pedidos y cambiar su estado.
- Resumen del mes.

---

## 6. Arquitectura recomendada

> **Decidido (27/10/2026):** las mejoras de la sección 2 y la generalización de la sección 3 quedan aprobadas. En escritorio se usa un **panel web** (sin app nativa por ahora; Tauri queda para una etapa posterior). Base: **PostgreSQL (Supabase)**. Interfaz: **React + TypeScript**. App móvil: **Expo (React Native)**, priorizando tiempo de desarrollo y código compartido (Flutter se descartó por duplicar la lógica en otro lenguaje). Estructura en monorepo: `apps/web`, `apps/mobile`, `packages/core`, `supabase/`. El diagrama de abajo es la versión original con Tauri.

```
┌──────────────────────── Un solo código en React + TypeScript ────────────────────────┐
│  Escritorio: Tauri 2 (Windows/Mac/Linux, ~10 MB)   │  Móvil: Capacitor (Android/iOS)  │
│                                                    │  o PWA instalable al principio    │
└──────────────────────────────────┬───────────────────────────────────────────────────┘
                                   │  HTTPS
                     ┌─────────────▼──────────────┐
                     │  Supabase                  │
                     │  · PostgreSQL + vistas     │
                     │  · Auth (usuarios/roles)   │
                     │  · Row Level Security      │  ← aislamiento por negocio
                     │  · Storage (fotos)         │
                     │  · Edge Functions (lógica) │
                     └────────────────────────────┘
```

| Capa | Elección | Por qué |
|---|---|---|
| Base de datos | PostgreSQL (Supabase) | Relacional, vistas y funciones para la lógica de stock/costos, ideal para reportes y análisis posterior. Multi-empresa con RLS. Plan gratuito para arrancar. |
| Interfaz | React + TypeScript + Vite, Tailwind + shadcn/ui, TanStack Query/Table, ECharts o Recharts | Moderna, rápida de construir, componentes accesibles y lindos. |
| Escritorio | Tauri 2 | Instalador liviano, nativo, mismo código web. |
| Móvil | Capacitor (o PWA primero) | Reutiliza el 90% del código con un diseño adaptado a pantallas chicas. |
| Calidad | Vitest + Playwright, migraciones SQL versionadas | Las reglas de stock y costo tienen que estar testeadas. |

**Alternativa** si no se quiere depender de internet ni de un servicio externo: app de escritorio 100% local (Tauri + SQLite). Más simple y sin costo de hosting, pero complica el móvil, el uso por varias personas y la idea de ofrecerlo a otros emprendimientos. Si el uso sin conexión (por ejemplo en ferias) es importante, se puede sumar más adelante una capa offline (PowerSync / ElectricSQL) sobre la opción recomendada.

---

## 7. Plan por etapas

| Etapa | Objetivo | Contenido |
|---|---|---|
| **0. Base** | Definir y diseñar | Decisiones de stack, esquema de base, prototipo visual de 3–4 pantallas clave. |
| **1. MVP escritorio** | Reemplazar la planilla en el día a día | Login y negocio · catálogo y variantes · stock por movimientos · ventas · producción · pedidos · costos y materiales · tablero · **importador de esta planilla**. |
| **2. Móvil + análisis** | Uso en la calle y mejores decisiones | App móvil básica · reportes y exportación · comisiones · clientes · historial de precios · alertas de margen. |
| **3. Producto** | Que sirva a otros emprendimientos | Alta de negocios con plantillas iniciales · roles · planes · modo offline · integraciones (Mercado Libre, Tienda Nube, importar tiempo/gramos desde el slicer: Bambu Studio / OrcaSlicer). |

---

## 8. Migración de la planilla actual

| Origen | Destino |
|---|---|
| PRODUCTOS | `products` (+ precio en `price_history`) |
| STOCK | `variants` + `colors` + movimiento `inicial` con el stock inicial |
| PRODUCCION | `production_runs/items` → movimientos `produccion` |
| VENTAS | `sales` / `sale_items`; las filas `DESC` pasan a descuento de la venta; costo congelado con el valor actual |
| PEDIDOS | `orders` / `order_items` (el ítem "Tabla silábica" sin SKU queda como línea libre) |
| COSTOS | `recipes` (+ material y packaging) |
| Materia prima | `material_lots`, `supplies`, `printers` |
| LISTAS | canales, medios de pago, ubicaciones, categorías, etiquetas |
| RESUMEN "sistema viejo" | `legacy_totals` |

Pendientes ya anotados en la planilla, para revisar al migrar: precios de Solid Slime, Mini tiburón y Panal de purga; fechas de impresión futuras; SKU `FIDG-MULTICOL` sin color definido; `FIDG-ROJ-BLA` y `FIDG-BLA-ROJ` parecen el mismo producto con los colores invertidos.
