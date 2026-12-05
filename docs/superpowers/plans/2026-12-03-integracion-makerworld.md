# Integración con MakerWorld Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear un producto con su receta desde un link de MakerWorld en "Nuevo producto" (web).

**Architecture:** La lógica pura vive en `packages/core`. Una Supabase Edge Function pide el JSON a MakerWorld y devuelve una versión reducida. El formulario precarga los datos y guarda todo con una función RPC, en una sola transacción.

**Tech Stack:** TypeScript, Supabase (Postgres, Edge Functions/Deno), React 19, TanStack Query, Vitest, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-03-integracion-makerworld-design.md`

## Global Constraints

- Rama `feature/integracion-mw`. No commitear `apps/mobile/app.json` ni `inventory-3d - App apk link.txt`.
- Sin dependencias npm nuevas. App móvil sin cambios.
- Textos de interfaz y errores en español rioplatense, como el resto de la app.
- El link es opcional: sin importación, "Nuevo producto" guarda exactamente como hoy.
- Endpoint: `https://makerworld.com/api/v1/design-service/design/{designId}`, armado solo con el ID numérico.
- `#profileId-N` es `instances[].id`, no `instances[].profileId`.
- La ruta del JSON se escribe `extention` (sic).
- `db push` y `functions deploy` tocan el proyecto real: pedir permiso antes (Task 5).
- **Cambio respecto del spec:** en vez de "si falla la receta se borra el producto", se guarda con una RPC atómica. Borrar requiere owner/admin por RLS, así que un miembro común no podría deshacer.

## Review Focus

1. Dos tipos de filamento asignados al mismo material: se suman (`unique (recipe_id, material_id)`). Task 1.
2. Código sugerido que ya existe: mensaje "Ya existe un registro…" y no se crea nada. Task 3.
3. Usuario miembro (no owner/admin) o material de otro negocio: el miembro puede crear; el material ajeno hace fallar todo sin dejar producto. Task 3.
4. Links con otro idioma, sin `#profileId`, con query, o de dominios parecidos (`makerworld.com.evil.com`). Task 1.
5. Perfil sin laminar (0 minutos o 0 g) o JSON con forma inesperada: error claro, nunca una receta en cero. Task 1.

---

### Task 1: Lógica pura en core

**Files:**
- Create: `packages/core/src/makerworld.ts` (parseo y normalización; **sin ningún import**, porque la usa Deno)
- Create: `packages/core/src/makerworld-recipe.ts` (armado de la receta; puede importar `./sku`)
- Modify: `packages/core/src/index.ts` (exportar ambos)
- Test: `packages/core/src/makerworld.test.ts`

**Interfaces (Produces):**

```ts
// makerworld.ts
export interface MakerWorldRef { designId: number; instanceId: number | null }
export interface MakerWorldFilament { type: string; color: string; grams: number }
export interface MakerWorldPlate { minutes: number; grams: number; filaments: MakerWorldFilament[] }
export interface MakerWorldVariant { printer: string; plates: MakerWorldPlate[] }
export interface MakerWorldProfile { id: number; title: string; printer: string; plates: MakerWorldPlate[]; variants: MakerWorldVariant[] }
export interface MakerWorldDesign {
  designId: number; title: string; creator: string; license: string; coverUrl: string;
  selectedProfileId: number; profiles: MakerWorldProfile[];
}
export type MakerWorldErrorCode = 'invalid_url' | 'unauthorized' | 'not_found' | 'unavailable' | 'bad_format';
export class MakerWorldFormatError extends Error {}
export function parseMakerWorldUrl(url: string): MakerWorldRef | null;
export function normalizeDesign(raw: unknown, ref: MakerWorldRef): MakerWorldDesign; // lanza MakerWorldFormatError
export function makerWorldUrl(designId: number, profileId: number): string; // https://makerworld.com/en/models/{designId}#profileId-{profileId}

// makerworld-recipe.ts
export interface FilamentTotal { type: string; grams: number }
export function selectPlates(profile: MakerWorldProfile, printerModel: string | null): { plates: MakerWorldPlate[]; printer: string; matchesPrinter: boolean };
export function sumPlates(plates: MakerWorldPlate[]): { minutes: number; grams: number; byType: FilamentTotal[]; filamentCount: number };
export function matchMaterial(type: string, materials: { id: string; name: string }[]): string; // '' si no hay
export function suggestProductCode(title: string): string;
export function importedRecipe(
  totals: { minutes: number; byType: FilamentTotal[] }, units: number, materialByType: Record<string, string>,
): { units_per_plate: number; plate_minutes: number; materials: { material_id: string; grams: number; waste_grams: number }[] }; // lanza Error en español
```

Reglas:
- `parseMakerWorldUrl`: protocolo http/https, host `makerworld.com` o `www.makerworld.com`, ruta `/models/{id}` o `/{idioma}/models/{id}`, con slug opcional `-…`.
- `normalizeDesign`: perfil = `instances[]`; placas en `extention.modelInfo.plates[]` (`minutes = prediction / 60` sin redondear, `grams = weight`, `filaments[].usedG` → número); impresora en `extention.modelInfo.compatibility.devProductName`; variantes en `extention.otherCompatibilityModelInfo[]` (`devProductName`, `modelInfo.plates`). Se descartan perfiles y variantes sin placas; si no queda ningún perfil, lanza. `selectedProfileId` = el del link, si no `defaultInstanceId`, si no el primero.
- `selectPlates`: compara modelos sin distinguir mayúsculas. Modelo igual al del perfil o a una variante → esas placas, `matchesPrinter: true`. Si no (o `null`) → las del perfil, `false`.
- `filamentCount`: combinaciones distintas de tipo + color, tope 8.
- `matchMaterial`: compara nombre y tipo recortados y sin distinguir mayúsculas.
- `suggestProductCode`: `normalizeCode(title).slice(0, 12)`.
- `importedRecipe`: `plate_minutes` y `grams` (total ÷ unidades) redondeados a 2 decimales; materiales repetidos se suman. Errores: `units <= 0`, tiempo 0, sin gramos, o tipo sin material asignado.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
import { describe, expect, it } from 'vitest';
import { MakerWorldFormatError, makerWorldUrl, normalizeDesign, parseMakerWorldUrl } from './makerworld';
import { importedRecipe, matchMaterial, selectPlates, suggestProductCode, sumPlates } from './makerworld-recipe';

const plate = (prediction: number, weight: number) => ({
  prediction, weight, filaments: [{ id: '1', type: 'PLA', color: '#000000', usedG: String(weight) }],
});
const raw = {
  id: 3500759, title: 'Christmas Scalloped Tray - Decorative Platter', license: 'Standard Digital File License',
  coverUrl: 'https://makerworld.bblmw.com/cover.jfif', designCreator: { name: 'Prin3DLab' }, defaultInstanceId: 3999139,
  instances: [
    { id: 3999139, profileId: 1097455908, title: '0.2mm layer', extention: { modelInfo: { compatibility: { devProductName: 'X2D' }, plates: [plate(6485, 42)] } } },
    { id: 4064581, profileId: 1121880032, title: 'A1 Mini PLA', extention: {
      modelInfo: { compatibility: { devProductName: 'A1 mini' }, plates: [plate(5235, 42)] },
      otherCompatibilityModelInfo: [{ devProductName: 'A2L', modelInfo: { plates: [plate(5378, 42)] } }],
    } },
  ],
};
const link = 'https://makerworld.com/es/models/3500759-christmas-scalloped-tray-decorative-platter#profileId-4064581';
const design = () => normalizeDesign(raw, parseMakerWorldUrl(link)!);
const profile = () => design().profiles.find((p) => p.id === 4064581)!;

describe('parseMakerWorldUrl', () => {
  it('lee diseño y perfil', () => expect(parseMakerWorldUrl(link)).toEqual({ designId: 3500759, instanceId: 4064581 }));
  it.each([
    'https://makerworld.com/models/3500759',
    '  https://www.makerworld.com/en/models/3500759-x?from=search ',
    'https://makerworld.com/pt-BR/models/3500759',
  ])('acepta %s', (u) => expect(parseMakerWorldUrl(u)).toEqual({ designId: 3500759, instanceId: null }));
  it.each([
    '', 'hola', 'https://makerworld.com.evil.com/models/1', 'https://evil.com/makerworld.com/models/1',
    'https://makerworld.com/es/@usuario', 'ftp://makerworld.com/models/1',
  ])('rechaza %s', (u) => expect(parseMakerWorldUrl(u)).toBeNull());
});

describe('normalizeDesign', () => {
  it('reduce el ejemplo', () => {
    expect(design()).toMatchObject({ designId: 3500759, creator: 'Prin3DLab', selectedProfileId: 4064581 });
    expect(profile().plates).toEqual([{ minutes: 87.25, grams: 42, filaments: [{ type: 'PLA', color: '#000000', grams: 42 }] }]);
    expect(profile().variants.map((v) => v.printer)).toEqual(['A2L']);
  });
  it('sin perfil en el link usa el predeterminado', () =>
    expect(normalizeDesign(raw, { designId: 3500759, instanceId: null }).selectedProfileId).toBe(3999139));
  it.each([null, {}, { title: 'x', instances: [] }, '<html>'])('rechaza %j', (bad) =>
    expect(() => normalizeDesign(bad, { designId: 1, instanceId: null })).toThrow(MakerWorldFormatError));
  it('arma la url canónica', () =>
    expect(makerWorldUrl(3500759, 4064581)).toBe('https://makerworld.com/en/models/3500759#profileId-4064581'));
});

describe('receta importada', () => {
  it('elige las placas según la impresora', () => {
    expect(selectPlates(profile(), 'a1 mini')).toMatchObject({ printer: 'A1 mini', matchesPrinter: true });
    expect(sumPlates(selectPlates(profile(), 'A2L').plates).minutes).toBeCloseTo(5378 / 60);
    expect(selectPlates(profile(), 'MK4S')).toMatchObject({ printer: 'A1 mini', matchesPrinter: false });
    expect(selectPlates(profile(), null).matchesPrinter).toBe(false);
  });
  it('suma placas y divide por unidades', () => {
    const totals = sumPlates([...profile().plates, ...profile().plates]);
    expect(totals).toMatchObject({ grams: 84, filamentCount: 1, byType: [{ type: 'PLA', grams: 84 }] });
    expect(importedRecipe(totals, 4, { PLA: 'm1' })).toEqual({
      units_per_plate: 4, plate_minutes: 174.5, materials: [{ material_id: 'm1', grams: 21, waste_grams: 0 }],
    });
  });
  it('junta tipos asignados al mismo material', () => {
    const r = importedRecipe({ minutes: 10, byType: [{ type: 'PLA', grams: 10 }, { type: 'PLA-CF', grams: 5 }] }, 1, { PLA: 'm1', 'PLA-CF': 'm1' });
    expect(r.materials).toEqual([{ material_id: 'm1', grams: 15, waste_grams: 0 }]);
  });
  it('no arma recetas incompletas', () => {
    const ok = { minutes: 10, byType: [{ type: 'PLA', grams: 10 }] };
    expect(() => importedRecipe(ok, 0, { PLA: 'm1' })).toThrow(/unidades/i);
    expect(() => importedRecipe({ ...ok, minutes: 0 }, 1, { PLA: 'm1' })).toThrow(/tiempo/i);
    expect(() => importedRecipe({ minutes: 10, byType: [] }, 1, {})).toThrow(/gramos/i);
    expect(() => importedRecipe(ok, 1, {})).toThrow(/material/i);
  });
  it('sugiere material y código', () => {
    expect(matchMaterial('PLA', [{ id: 'm1', name: ' pla ' }])).toBe('m1');
    expect(matchMaterial('PETG', [{ id: 'm1', name: 'PLA' }])).toBe('');
    expect(suggestProductCode('Christmas Scalloped Tray')).toBe('CHRISTMASSCA');
  });
});
```

- [ ] **Step 2:** `npm test -w @inv3d/core` → FALLA (módulos inexistentes).
- [ ] **Step 3:** Implementar los dos módulos según Interfaces y Reglas; exportarlos desde `index.ts`.
- [ ] **Step 4:** `npm test -w @inv3d/core` y `npm run typecheck -w @inv3d/core` → PASA.
- [ ] **Step 5:** Commit, incluyendo spec y plan: `feat: lectura de diseños de MakerWorld`.

### Task 2: Edge Function `makerworld-import`

**Files:**
- Create: `supabase/functions/makerworld-import/handler.ts` (sin APIs de Deno, testeable)
- Create: `supabase/functions/makerworld-import/index.ts` (`Deno.serve`, auth real)
- Modify: `supabase/config.toml` (`[functions.makerworld-import]` con `verify_jwt = true`)
- Modify: `supabase/tsconfig.json` (`allowImportingTsExtensions: true`; `include` suma `functions/**/handler.ts`)
- Test: `supabase/tests/makerworld-import.test.ts`

**Interfaces:**
- Consumes: Task 1, importado como `../../../packages/core/src/makerworld.ts`.
- Produces: `handleImport(req: Request, deps: { isUser(token: string): Promise<boolean>; fetch: typeof fetch }): Promise<Response>`.
  Éxito: 200 con `MakerWorldDesign`. Error: `{ error: MakerWorldErrorCode, message: string }`.

| Caso | Status | `error` | `message` |
|---|---|---|---|
| sin token o token que no es de un usuario | 401 | `unauthorized` | Iniciá sesión de nuevo. |
| cuerpo o link inválido | 400 | `invalid_url` | Pegá un link de un diseño de makerworld.com. |
| MakerWorld responde 404 | 404 | `not_found` | No encontramos ese diseño en MakerWorld. |
| otro status, error de red o más de 10 s | 502 | `unavailable` | MakerWorld no respondió. Podés cargar los datos a mano. |
| respuesta no JSON o con otra forma | 502 | `bad_format` | MakerWorld cambió el formato de los datos. Cargalos a mano. |

`OPTIONS` responde 204. Todas las respuestas llevan CORS (`access-control-allow-origin: *`, headers `authorization, apikey, content-type, x-client-info`, métodos `POST, OPTIONS`). `index.ts` implementa `isUser` con `auth.getUser(token)` de `npm:@supabase/supabase-js@2` y `SUPABASE_URL` / `SUPABASE_ANON_KEY`: la clave anónima sola no alcanza.

- [ ] **Step 1:** Escribir tests con `deps` falsos: `rechaza sin usuario` (401, `fetch` no llamado), `rechaza link ajeno` (400, `fetch` no llamado), `pide solo la url armada` (link del ejemplo → `fetch` recibe exactamente `https://makerworld.com/api/v1/design-service/design/3500759`; 200 y `selectedProfileId === 4064581`), `404 → not_found`, `403, 500 y excepción → unavailable`, `HTML → bad_format`, `OPTIONS → 204 con CORS`.
- [ ] **Step 2:** `npm test -w @inv3d/db` → FALLA.
- [ ] **Step 3:** Implementar `handler.ts` (timeout con `AbortSignal.timeout(10_000)`) e `index.ts`.
- [ ] **Step 4:** `npm test -w @inv3d/db` y `npm run typecheck` → PASA.
- [ ] **Step 5:** Pedir con `curl` un ID inexistente (`.../design/999999999999`) y confirmar qué devuelve MakerWorld; si no es 404, mapear esa respuesta a `not_found` con su test.
- [ ] **Step 6:** Commit: `feat: función makerworld-import`.

### Task 3: Migración y alta atómica

**Files:**
- Create: `supabase/migrations/20261204000100_makerworld_import.sql`
- Modify: `packages/core/src/database.types.ts` (columna y función, a mano)
- Test: `supabase/tests/makerworld-product.test.ts` (estilo de `printer-references.test.ts`, helpers `createDb`, `asUser`, `one`)

**Interfaces (Produces):**
- `products.source_url text` nullable, `check (source_url is null or source_url like 'https://makerworld.com/%')`.
- `create_product_with_recipe(p_business_id uuid, p_product jsonb, p_recipe jsonb, p_tag_ids uuid[] default '{}', p_with_variant boolean default false) returns uuid`, `security invoker`, `set search_path = ''`, sin `execute` para `anon`.
  - `p_product`: `code, name, category_id, list_price, description, notes, color_slots, color_slot_labels, active, source_url`.
  - `p_recipe`: `units_per_plate, plate_minutes, materials: [{ material_id, grams, waste_grams }]`.
  - Inserta producto, etiquetas, variante (solo si `p_with_variant` y `color_slots = 0`; `sku = code`, `low_stock_threshold` desde `business_settings.default_low_stock`, o 1), receta `Estándar` con `printer_id` null y sus materiales; asigna `default_recipe_id`.
  - Sin materiales, o `plate_minutes <= 0`: `raise exception` en español.

- [ ] **Step 1:** Tests: `crea producto, variante, receta y materiales` (87.25 min, 42 g; `default_recipe_id` = receta; `source_url` guardado), `un miembro común puede crear`, `código repetido no crea nada`, `material de otro negocio no deja producto`, `receta sin materiales o sin tiempo falla sin dejar producto`, `un usuario ajeno al negocio no puede`, `source_url que no es de makerworld falla`.
- [ ] **Step 2:** `npm test -w @inv3d/db` → FALLA.
- [ ] **Step 3:** Escribir la migración y actualizar los tipos.
- [ ] **Step 4:** `npm test` y `npm run typecheck` → PASA.
- [ ] **Step 5:** Commit: `feat: alta atómica de producto con receta importada`.

### Task 4: Formulario web

**Files:**
- Create: `apps/web/src/lib/makerworld.ts` (llamada a la función)
- Create: `apps/web/src/routes/catalog/MakerWorldImport.tsx` (campo de link, tarjeta, perfil, sección "Receta")
- Modify: `apps/web/src/routes/catalog/ProductForm.tsx`
- Modify: `apps/web/src/routes/catalog/ProductPage.tsx` (link "Ver en MakerWorld" si hay `source_url`)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `fetchMakerWorldDesign(url: string): Promise<MakerWorldDesign>` usando `supabase.functions.invoke('makerworld-import', { body: { url } })`; ante error lanza `Error` con el `message` del cuerpo (`FunctionsHttpError.context`), o el de `unavailable` si no hay cuerpo.

Comportamiento:
- Solo en alta (`product === null`). Botón **Traer**; Enter en el campo hace lo mismo.
- Tarjeta: portada, título, autor, licencia, link al diseño (`target="_blank" rel="noreferrer"`). Botón **Quitar importación**.
- Al traer: completa nombre y código solo si están vacíos; "Colores por unidad" solo si está en 0 y `filamentCount > 1`.
- Selector de perfil: `título · formatMinutes · g`.
- Modelo de impresora: `printers` con `is_default` → `model_id` → `printer_models.model`. Si `!matchesPrinter`: "Tiempos y gramos calculados para {printer}; revisalos para tu impresora."
- Sección Receta: cantidad de placas, tiempo total, "Unidades que rinden estas placas" (arranca en 1), y por tipo de filamento sus gramos y un `Select` de material precargado con `matchMaterial`. Cambiar de perfil conserva lo elegido a mano para los tipos que se repiten.
- El tiempo total (`DurationInput`) y los gramos de cada tipo (`NumberInput`) vienen precargados y se pueden corregir; se guardan esos valores. Cambiar de perfil los vuelve a precargar.
- Guardar con importación: validar con `productSchema` como hoy, armar la receta con `importedRecipe` y llamar a la RPC con `source_url = makerWorldUrl(designId, perfilElegido)`. Errores por `friendlyError`. Sin importación, el camino actual no cambia.

- [ ] **Step 1:** Implementar `lib/makerworld.ts`.
- [ ] **Step 2:** Implementar `MakerWorldImport.tsx` e integrarlo; el modal pasa a un tamaño mayor si hace falta (ver `Modal` en `components/forms`).
- [ ] **Step 3:** Agregar el link en `ProductPage.tsx`.
- [ ] **Step 4:** `npm run typecheck` y `npm run build` → sin errores.
- [ ] **Step 5:** Commit: `feat: importar desde MakerWorld en Nuevo producto`.

### Task 5: Deploy y verificación real

**Files:**
- Modify: `README.md` (sección corta: la integración usa una API no oficial; comando de deploy)
- Modify: `package.json` (script `"functions:deploy": "supabase functions deploy makerworld-import --use-api"`)

- [ ] **Step 1:** README y script. Commit: `docs: integración con MakerWorld`.
- [ ] **Step 2:** **Pedir permiso**, y recién entonces `npm run db:status`, `npm run db:push` (avisar si hay otras migraciones pendientes) y `npm run functions:deploy`. Si el deploy no resuelve el import hacia `packages/core`, frenar y avisar antes de duplicar código.
- [ ] **Step 3:** `curl` a la función solo con la clave anónima → 401 `unauthorized`.
- [ ] **Step 4:** Levantar el panel con `preview_start`; el usuario inicia sesión. Con el link del ejemplo: 1 placa, 1 h 27 min, 42 g de PLA; link inválido muestra el mensaje y permite cargar a mano. Guardar un producto de prueba solo con permiso del usuario.
