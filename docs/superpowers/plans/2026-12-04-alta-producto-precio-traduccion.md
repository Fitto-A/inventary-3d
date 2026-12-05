# Alta de producto: precio y traducción — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En "Nuevo producto" (web): avisar precio sin cargar, ofrecer precio sugerido, y traducir al español el nombre importado (y de ahí el código).

**Architecture:** Traducción, código y costo importado son funciones puras en `packages/core`. MyMemory se llama desde el navegador; sin cambios de base de datos ni de Edge Functions.

**Tech Stack:** TypeScript, React 19, TanStack Query, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-alta-producto-precio-traduccion-design.md`

## Global Constraints

- Rama `dev`. No commitear `apps/mobile/app.json` ni `inventory-3d - App apk link.txt`.
- Sin dependencias npm nuevas. App móvil, base y Edge Functions sin cambios.
- Textos en español rioplatense.
- A MyMemory va solo el título público; nunca correo ni datos del negocio (sin parámetro `de`).
- La importación nunca falla por la traducción: ante cualquier problema queda el título original.
- Guardar sin precio sigue permitido.

## Review Focus

1. Cupo agotado: MyMemory puede devolver el aviso como si fuera la traducción → queda el original. Task 1.
2. Título ya en español (respuesta 403 "two distinct languages") → queda el original. Task 1.
3. Red caída, respuesta no JSON o demorada, título de más de 500 bytes → queda el original. Task 1.
4. Nombre hecho solo de palabras de relleno → el código no queda vacío. Task 1.
5. Material elegido sin costo cargado → no se sugiere un precio incompleto; se dice qué falta. Task 1.

---

### Task 1: Lógica pura en core

**Files:**
- Create: `packages/core/src/translate.ts`
- Modify: `packages/core/src/makerworld-recipe.ts`, `packages/core/src/index.ts`
- Test: `packages/core/src/translate.test.ts` (nuevo), `packages/core/src/makerworld.test.ts`

**Interfaces (Produces):**
- `translateToSpanish(text: string, fetcher?: typeof fetch): Promise<string>`
- `suggestProductCode(title: string): string` (misma firma)
- `importedUnitCost(totals: { minutes: number; byType: FilamentTotal[] }, units: number, materialByType: Record<string, string>, materialCost: Map<string, number>, printerHourlyCost: number): number | null`

- [ ] **Step 1: Tests que fallan**
  - `translate.test.ts`, con un `fetcher` falso:
    - respuesta `{responseStatus: 200, responseData: {translatedText: 'Reno de punto - Navidad'}}` → `'Reno de punto - Navidad'`; la URL pedida contiene `langpair=Autodetect%7Ces` y no contiene `de=`.
    - `translatedText: 'Drag&#243;n &quot;flexi&quot; &#39;x&#39; &amp; m&#225;s'` → `'Dragón "flexi" \'x\' & más'`.
    - devuelven el original: `responseStatus: '403'`; `quotaFinished: true`; `translatedText` que empieza con `MYMEMORY WARNING`; `translatedText: ''`; HTTP 500; cuerpo no JSON; `fetcher` que rechaza.
    - texto de 501 bytes o vacío → original, sin llamar al `fetcher`.
  - `makerworld.test.ts`:
    - `suggestProductCode('Reno de punto - Navidad') === 'RENOPUNTONAV'`
    - `suggestProductCode('De la A') === 'DELAA'`
    - `suggestProductCode('Christmas Scalloped Tray') === 'CHRISTMASSCA'` (ya existe)
    - `importedUnitCost({minutes: 120, byType: [{type: 'PLA', grams: 100}]}, 2, {PLA: 'm1'}, new Map([['m1', 20]]), 600) === 1600`
    - `null` si: el material no está elegido; su costo es 0 o no está en el mapa; `units` es 0; `minutes` es 0.
- [ ] **Step 2:** `npm run test -w @inv3d/core` → fallan los nuevos.
- [ ] **Step 3: Implementar**
  - `translate.ts`: GET `https://api.mymemory.translated.net/get?q=…&langpair=Autodetect|es` con `AbortSignal.timeout(6000)`; decodificar entidades numéricas y `&quot; &amp; &lt; &gt; &apos;`.
  - `suggestProductCode`: separar por no alfanuméricos (tras quitar acentos), descartar `de del con para y e la el los las un una en sin por a`; si no queda nada, usar el título entero; `normalizeCode(...).slice(0, 12)`.
  - `importedUnitCost`: usar `importedRecipe` (si lanza → `null`) y `recipeCost` de `./costs` con insumos, mano de obra, extra y desperdicio en 0; devolver `totalCost`.
  - Exportar `./translate` en `index.ts`.
- [ ] **Step 4:** `npm run test -w @inv3d/core` → PASS. `npm run typecheck` → sin errores.
- [ ] **Step 5:** Commit `feat: traducción de títulos y costo de receta importada en core`.

### Task 2: Formulario de producto

**Files:**
- Create: `apps/web/src/routes/catalog/PriceField.tsx`
- Modify: `apps/web/src/routes/catalog/ProductForm.tsx`, `apps/web/src/routes/catalog/MakerWorldImport.tsx`

**Interfaces:**
- Consumes: Task 1; `useCostInputs()` de `../costs/RecipeForm`; `useView('product_costs')`.
- Produces:
  - `useMakerWorldImport(onFetched: (design: MakerWorldDesign, name: string, filamentCount: number) => void)`; el estado devuelto suma `translatedName: string | null` (null si no hay diseño o la traducción es igual al original) y `unitCost: number | null`.
  - `PriceField({ value, onChange, suggested, missing }: { value: number | null; onChange: (v: number | null) => void; suggested: number | null; missing: string })`

- [ ] **Step 1: Importador.** La mutación trae el diseño y luego traduce `design.title` (el botón sigue cargando hasta tener ambos). "Quitar importación": clases `font-medium text-accent-text hover:underline`. `unitCost` sale de `importedUnitCost` con `inputs.materialCost` e `inputs.printerHourly(null)`.
- [ ] **Step 2: `PriceField`.**
  - Vacío: input con `border-warning! bg-warning-soft!` y texto `text-warning` "El artículo quedará sin precio".
  - Con `suggested > 0`: "Sugerido: {formatMoney}" y botón "Usar" que carga el valor redondeado a 2 decimales.
  - Sin sugerido: texto `muted` con `missing`.
- [ ] **Step 3: `ProductForm`.**
  - Sugerido en alta: `suggestedPrice(importer.unitCost, settings.target_margin ?? 0.5)`. En edición: `suggested_price` de `product_costs` para el producto, solo si `total_cost > 0`.
  - `missing`: edición → "Sin sugerido: falta una receta con costo"; alta sin importación → "Sugerido: al importar o cargar una receta"; alta importada → "Sugerido: elegí materiales con costo".
  - Importar completa nombre = traducción y código = `suggestProductCode(nombre)`, sin pisar lo escrito a mano (regla actual con `filled`).
  - Con diseño importado, al cambiar el nombre (a mano o con el botón) el código lo sigue si está vacío o es el autogenerado; escrito a mano, no se toca.
  - Bajo el nombre, si hay `translatedName`: "Original: {title}" + botón "Usar original"; si el nombre es el original, "Usar traducción".
- [ ] **Step 4:** `npm run typecheck`, `npm run test`, `npm run build` → sin errores.
- [ ] **Step 5: Navegador** (`npm run dev` vía preview). Con el link del reno: nombre en español, código `RENO…`, precio vacío resaltado, sugerido al elegir material, "Quitar importación" en color accent; revisar tema claro y móvil. No guardar productos sin pedir permiso (es la base real). Si pide iniciar sesión, la inicia la persona usuaria.
- [ ] **Step 6:** Commit `feat: precio sin cargar, precio sugerido y nombre en español en el alta`.
