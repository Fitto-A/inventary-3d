# Valores de referencia del costo por hora — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la web proponga valores de referencia para el costo por hora de cada impresora y el kWh, editables y siempre restaurables, con precio en USD y dólar de costeo.

**Architecture:** Una migración amplía `printers`, `business_settings` y el catálogo `printer_models`, y actualiza la vista `printer_hourly_costs`. La lógica (fórmula, referencias, cotización) vive en `packages/core` con pruebas; la web solo la presenta.

**Tech Stack:** Postgres (Supabase), pruebas con PGlite y Vitest, React + TypeScript, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-12-03-costo-hora-impresora-design.md`

## Global Constraints

- Costo por hora = (precio local / vida útil + W/1000 × kWh + mantenimiento) × (1 + fallas/100); `hourly_cost_override` reemplaza todo.
- Precio local = `purchase_price_usd × usd_rate` si `purchase_price_usd` no es nulo; si no, `purchase_price`.
- Impresoras nuevas: fallas 5 %, 6 h/día. Existentes: fallas 0, 6 h, USD nulo. Su costo no cambia.
- kWh de referencia ARS: 320. Aviso de cotización si la diferencia es mayor a 5 %.
- Cotización: `https://dolarapi.com/v1/dolares/oficial`, campo `venta`, solo negocios en ARS, desde el navegador.
- Meses de 30 días; años de vida útil = vida útil / (h por día × 365).
- Solo migraciones nuevas; no editar las existentes. Textos en español rioplatense.
- Trabajar en la rama `feat/costo-hora-referencia`. Los commits requieren el OK del usuario. No incluir `apps/mobile/app.json` ni `inventory-3d - App apk link.txt`.
- `db:push` y el deploy afectan la base y la web reales: pedir confirmación antes. La migración va antes que la web.

## Review Focus

- Impresora en USD con dólar de costeo en 0: la tarjeta avisa que falta el dólar (no muestra un costo bajo en silencio).
- Cotización caída o con respuesta inválida: no se muestra y se conserva el valor guardado.
- Guardar Parámetros sin tocar el dólar: no cambia su fecha de actualización.
- Impresora con costo fijo (la importada): restaurar desactiva el fijo; sin restaurar, no cambia.
- Usuario operador: ve el dólar y el kWh, sin "Usar este valor" ni restaurar en Parámetros.

---

### Task 1: Base de datos

**Files:**
- Create: `supabase/migrations/20261203000100_printer_references.sql`
- Create: `supabase/tests/printer-references.test.ts`
- Modify: `supabase/tests/helpers/db.ts` (permitir aplicar migraciones hasta un archivo)
- Modify: `packages/core/src/database.types.ts` (a mano, columnas y tabla nuevas)

**Interfaces:**
- Produces:
  - `printers.purchase_price_usd numeric(14,2) null (>= 0)`, `failure_pct numeric(5,2) not null default 5 (0..100)`, `hours_per_day numeric(4,2) not null default 6 (0..24)`. Agregar `failure_pct` con default 0 y recién después cambiar el default a 5.
  - `business_settings.usd_rate numeric(14,4) not null default 0 (>= 0)`, `usd_rate_updated_at timestamptz null`.
  - `printer_models.maintenance_per_hour_usd numeric(10,4) null`.
  - `cost_references(currency char(3) primary key, kwh_price numeric(14,4) not null, kwh_note text not null, updated_on date not null)`; RLS: solo `select` para `authenticated`. Fila: `('ARS', 320, 'EDEA, sep 2026, estimado con impuestos', '2026-12-03')`.
  - Vista `printer_hourly_costs`: columnas actuales en el mismo orden y, al final, `purchase_price_local`, `failure_per_hour`, `missing_usd_rate boolean` (USD no nulo y `usd_rate = 0`). `amortization_per_hour` usa el precio local.
  - Trigger `before insert` en `business_settings`: si la moneda del negocio tiene fila en `cost_references` y `kwh_price = 0`, copia el kWh; si la moneda es `USD`, `usd_rate = 1`.
  - Trigger `before insert or update`: fija `usd_rate_updated_at = now()` solo cuando `usd_rate` cambia (y es > 0).
  - Negocios existentes en USD: `usd_rate = 1`. Los demás parámetros existentes no se tocan.

**Catálogo (en la misma migración):** poner `reference_price_usd = null` en todos los modelos y luego cargar/insertar:

| brand, model | USD | W | vida |
|---|---|---|---|
| Genérica, FDM | 575 | 95 | 5000 |
| Bambu Lab, A1 mini | 340 | 80 | 5000 |
| Bambu Lab, A1 mini Combo | 610 | 80 | 5000 |
| Bambu Lab, A1 | 575 | 95 | 5000 |
| Bambu Lab, A1 Combo | 840 | 95 | 5000 |
| Bambu Lab, P1S | 960 | 110 | 6000 |
| Bambu Lab, P1S Combo | 1155 | 110 | 6000 |

`maintenance_per_hour_usd = 0.036` en todos los FDM; nulo en resina.

- [ ] **Step 1: Crear la rama** `git switch -c feat/costo-hora-referencia`

- [ ] **Step 2: Escribir las pruebas que fallan** en `printer-references.test.ts`. En el helper, `createDb(options?: { until?: string })` aplica solo archivos `< until`; exportar `applyMigration(db, file)`.

```ts
it('la migración no altera el costo de impresoras existentes', ...)
// createDb({ until: '20261203' }); negocio ARS con kwh 100; impresora 1000000/5000h/110W/mant 10 y otra con override 162.03
// applyMigration → hourly_cost 221 y 162.03; failure_pct 0; purchase_price_usd null; kwh_price sigue 100
it('un negocio existente con kWh en 0 sigue en 0', ...)
it('negocio nuevo en ARS arranca con kWh 320 y dólar 0', ...)
it('negocio nuevo en USD arranca con dólar 1 y sin kWh', ...)   // usd_rate 1, kwh_price 0
it('precio en USD y fallas entran en el costo', ...)
// kwh 320, usd_rate 1645; insert purchase_price_usd 575, 5000h, 95W, mant 60 (failure_pct por defecto 5)
// purchase_price_local 945875; failure_per_hour 13.97875; hourly_cost 293.55375
it('USD sin dólar de costeo se marca', ...)   // missing_usd_rate true, amortization 0
it('la fecha del dólar cambia solo si cambia el dólar', ...)
it('cambiar el catálogo no cambia el costo de una impresora', ...)  // update printer_models como superusuario (db.query); hourly_cost igual
it('el catálogo y las referencias son de solo lectura', ...)  // update como usuario: 0 filas afectadas
it('el catálogo trae las variantes Combo con precio', ...)  // A1 Combo 840, X1 Carbon null
```

Valores exactos de la prueba de USD: amortización 189.175, energía 30.4, mantenimiento 60, base 279.575, `failure_per_hour` 13.97875, `hourly_cost` 293.55375 (`toBeCloseTo(…, 3)`).

- [ ] **Step 3:** Run: `npm test -w @inv3d/db` → Expected: FAIL en las pruebas nuevas.
- [ ] **Step 4:** Escribir la migración según Interfaces y actualizar `database.types.ts`.
- [ ] **Step 5:** Run: `npm test -w @inv3d/db; npm run typecheck` → Expected: todo PASS.
- [ ] **Step 6: Commit** `feat: base para valores de referencia del costo por hora`

---

### Task 2: Lógica en core

**Files:**
- Modify: `packages/core/src/costs.ts`, `packages/core/src/index.ts`
- Create: `packages/core/src/printer-reference.ts`, `packages/core/src/exchange.ts`, `packages/core/src/printer-reference.test.ts`

**Interfaces:**
- `PrinterCostInput` suma `purchasePriceUsd?: number | null; failurePct?: number`.
- `printerHourlyCost(printer, kwhPrice: number, usdRate = 0)`; el resultado suma `purchasePriceLocal`, `failurePerHour`, `missingUsdRate`.
- `printer-reference.ts`:
  - `DEFAULT_FAILURE_PCT = 5`, `DEFAULT_HOURS_PER_DAY = 6`
  - `findReferenceModel(models: Tables<'printer_models'>[], modelId: string | null, technology: 'fdm' | 'resin')`: por id; si no hay, el de marca `Genérica` de esa tecnología; si no, `undefined`.
  - `interface PrinterDraft { priceMode: 'usd' | 'local'; price: number; lifetimeHours: number; powerWatts: number; maintenancePerHour: number; failurePct: number; hoursPerDay: number; hourlyCostOverride: number | null }`
  - `applyReference<T extends PrinterDraft>(draft: T, model: Tables<'printer_models'>, currency: string, usdRate: number): T`: con precio de referencia, moneda USD → `priceMode 'local'`, otra → `'usd'`; sin precio no toca precio ni modo. Mantenimiento = `usd × usdRate` a 2 decimales (USD: rate 1); sin dato o rate 0 no se toca. Fallas y horas por defecto; override `null`.
  - `convertPrice(price: number, to: 'usd' | 'local', usdRate: number): number` (2 decimales; rate 0 devuelve el mismo valor).
  - `usageStats(hoursPerDay, lifetimeHours, hourlyCost, powerWatts): { hoursPerMonth: number; lifetimeYears: number | null; monthlyCost: number; monthlyKwh: number }`
- `exchange.ts`: `OFFICIAL_USD_URL`, `RATE_ALERT_THRESHOLD = 0.05`, `fetchOfficialUsdRate(fetchFn: typeof fetch = fetch): Promise<number>` (lanza si `!ok` o `venta` no es un número > 0), `rateDifference(saved: number, official: number): number | null` (`(official - saved) / saved`; `null` si `saved <= 0`), `needsRateAlert(saved, official): boolean` (valor absoluto > umbral).

- [ ] **Step 1: Pruebas que fallan**

```ts
const base = { purchasePrice: 0, purchasePriceUsd: 575, lifetimeHours: 5000, powerWatts: 95, maintenancePerHour: 60, failurePct: 5 };
expect(printerHourlyCost(base, 320, 1645).hourlyCost).toBeCloseTo(293.55375, 4);
expect(printerHourlyCost(base, 320, 0)).toMatchObject({ missingUsdRate: true, amortizationPerHour: 0 });
expect(printerHourlyCost({ ...base, hourlyCostOverride: 162.03 }, 320, 1645).hourlyCost).toBe(162.03);

// applyReference con A1 Combo (840, 95 W, 5000 h, 0.036) sobre un borrador con override 162.03
expect(applyReference(draft, combo, 'ARS', 1645)).toMatchObject({ priceMode: 'usd', price: 840, maintenancePerHour: 59.22, failurePct: 5, hoursPerDay: 6, hourlyCostOverride: null, name: draft.name });
expect(applyReference(draft, combo, 'USD', 1)).toMatchObject({ priceMode: 'local', price: 840, maintenancePerHour: 0.04 });
expect(applyReference(draft, sinPrecio, 'ARS', 1645)).toMatchObject({ priceMode: draft.priceMode, price: draft.price });
expect(applyReference(draft, combo, 'ARS', 0).maintenancePerHour).toBe(draft.maintenancePerHour);

expect(findReferenceModel(models, null, 'fdm')?.model).toBe('FDM');
expect(convertPrice(900, 'local', 1645)).toBe(1480500);
expect(convertPrice(1480500, 'usd', 1645)).toBe(900);
expect(usageStats(6, 5000, 300, 95)).toMatchObject({ hoursPerMonth: 180, monthlyCost: 54000 });
expect(usageStats(6, 5000, 300, 95).lifetimeYears).toBeCloseTo(2.28, 2);
expect(usageStats(6, 5000, 300, 95).monthlyKwh).toBeCloseTo(17.1, 4);
expect(usageStats(0, 5000, 300, 95).lifetimeYears).toBeNull();

await expect(fetchOfficialUsdRate(fake({ venta: 1645 }))).resolves.toBe(1645);
await expect(fetchOfficialUsdRate(fake({ venta: 'x' }))).rejects.toThrow();
await expect(fetchOfficialUsdRate(fake({ venta: 1645 }, 500))).rejects.toThrow();
expect(needsRateAlert(1645, 1730)).toBe(true);
expect(needsRateAlert(1645, 1700)).toBe(false);
expect(needsRateAlert(0, 1700)).toBe(false);
```

- [ ] **Step 2:** Run: `npm test -w @inv3d/core` → FAIL.
- [ ] **Step 3:** Implementar y exportar desde `index.ts`.
- [ ] **Step 4:** Run: `npm test -w @inv3d/core; npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat: fórmula con USD y fallas, referencias y cotización`

---

### Task 3: Configuración → Parámetros

**Files:**
- Create: `apps/web/src/lib/references.ts`, `apps/web/src/components/ReferenceHint.tsx`
- Modify: `apps/web/src/routes/settings/SettingsPage.tsx` (`ParametersForm`)

**Interfaces:**
- Consumes: Task 1 (tablas), Task 2 (`fetchOfficialUsdRate`, `needsRateAlert`, `rateDifference`).
- Produces:
  - `usePrinterModels()` (mover desde `MaterialsPage.tsx`), `useCostReference()` (fila de la moneda del negocio o `null`), `useOfficialUsdRate()` (habilitado solo si la moneda es `ARS`, `staleTime` 1 h, `retry: false`).
  - `<ReferenceHint label: string; onRestore?: () => void />`: texto "referencia actual: …" y botón ↺ con `aria-label` "Restaurar valor de referencia"; sin `onRestore` no hay botón.

- [ ] **Step 1:** Crear hooks y componente.
- [ ] **Step 2:** En `ParametersForm`: kWh con `ReferenceHint` (valor, nota) cuando hay referencia y difiere; campo "Dólar de costeo" (oculto si la moneda es USD) con "actualizado dd/mm"; si hay cotización, "Oficial hoy: $ …  ▲/▼ x %", resaltado cuando `needsRateAlert`, y botón "Usar este valor" que carga el campo. Se persiste con "Guardar parámetros" (`usd_rate` incluido). Restaurar y "Usar este valor" solo con `canEdit`.
- [ ] **Step 3:** Run: `npm run typecheck; npm run build` → sin errores.
- [ ] **Step 4: Commit** `feat: dólar de costeo y kWh de referencia en Parámetros`

---

### Task 4: Impresoras

**Files:**
- Create: `apps/web/src/routes/materials/PrintersTab.tsx`, `apps/web/src/routes/materials/PrinterForm.tsx`
- Modify: `apps/web/src/routes/materials/MaterialsPage.tsx` (quitar la sección Impresoras e importar `PrintersTab`), `README.md` (nota sobre actualizar el catálogo por migración)

**Interfaces:**
- Consumes: `applyReference`, `findReferenceModel`, `convertPrice`, `usageStats`, `printerHourlyCost` (Task 2); `usePrinterModels`, `useOfficialUsdRate`, `ReferenceHint` (Task 3).

- [ ] **Step 1:** Mover `PrintersTab` y `PrinterForm` a sus archivos sin cambiar comportamiento. Run: `npm run typecheck` → PASS.
- [ ] **Step 2: Formulario**, según la pantalla del diseño:
  - Estado basado en `PrinterDraft`; al guardar, modo `usd` → `purchase_price_usd = price`, `purchase_price = 0`; modo `local` → `purchase_price_usd = null`.
  - Selector USD / $ (oculto en negocios USD) que usa `convertPrice`; debajo, el equivalente local y el dólar usado.
  - Campos nuevos "Fallas (%)" y "Horas de uso por día", con la línea de `usageStats`.
  - Una impresora nueva abre con la Genérica FDM aplicada (cuando carga el catálogo, sin pisar lo ya escrito).
  - Elegir modelo y "Restaurar valores de referencia" usan `applyReference`; elegir además propone el nombre si está vacío y copia la tecnología.
  - `ReferenceHint` en precio, vida útil, consumo y mantenimiento cuando difieren de la referencia (precio comparado en USD o convertido según el modo). Su ↺ repone solo ese campo.
  - Validaciones: precio en USD sin dólar → "Cargá el dólar de costeo en Configuración → Parámetros." (con enlace); fallas 0–100; horas 0–24.
- [ ] **Step 3: Pestaña:** la tarjeta suma "Fallas" al desglose; con `missing_usd_rate` muestra "Falta el dólar de costeo" en lugar del importe; si `needsRateAlert`, aviso arriba con enlace a Parámetros.
- [ ] **Step 4:** Run: `npm test; npm run typecheck; npm run build` → PASS.
- [ ] **Step 5: Commit** `feat: valores de referencia en impresoras`
- [ ] **Step 6: Verificación en la app (pedir OK antes):** aplicar la migración (`npm run db:push`), regenerar tipos (`npm run db:types`; el diff contra los escritos a mano debe ser solo de formato u orden), levantar la web y comprobar: "Impresora principal" conserva su costo; elegir A1 Combo con dólar 1645 muestra precio 840 y "= $ 1.381.800"; restaurar tras editar vuelve a 840; en Parámetros se ve la cotización oficial.
