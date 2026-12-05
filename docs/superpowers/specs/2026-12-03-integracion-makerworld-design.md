# Integración con MakerWorld: alta de producto y receta desde un link

Estado: pendiente de aprobación.

## Intención

Los productos suelen salir de makerworld.com. Al crear uno, pegar el link del diseño y que se
completen tiempo de impresión, placas y gramos, en vez de cargarlos a mano.

## Alcance

**Objetivos**
- En "Nuevo producto" (web): pegar un link, revisar lo importado y crear producto y receta juntos.

**Fuera de alcance**
- App móvil.
- Importar sobre productos o recetas que ya existen.
- Guardar la imagen de portada.
- Sincronizar cambios posteriores del diseño.
- Subir archivos `.3mf`.

**Sería un fracaso si** la carga manual dejara de funcionar cuando MakerWorld falle, o si se
guardaran datos importados sin que el usuario pueda revisarlos y corregirlos.

## Enfoques

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Supabase Edge Function (elegido)** | Usa la sesión actual; sirve para web y móvil | Primer deploy de funciones del proyecto |
| B. Función en Vercel | Se despliega con la web | Validar sesión a mano; móvil y local más incómodos |
| C. Subir el `.3mf` | No depende de una API no oficial | Más pasos por producto |

## Lo comprobado

- `GET https://makerworld.com/api/v1/design-service/design/{designId}` responde JSON sin login.
- No habilita CORS, así que el navegador no puede llamarlo directo. La página HTML da 403.
- Una función de prueba desplegada en el proyecto (regiones `sa-east-1` y `us-west-2`) recibió 200.
  La función ya fue borrada.
- En la URL `…/models/3500759-…#profileId-4064581`, `3500759` es `designId` y `4064581` es
  `instances[].id` (**no** el campo `instances[].profileId`).
- Por perfil: `instances[].extention.modelInfo` (escrito así) trae `compatibility.devProductName` y
  `plates[]` con `prediction` (segundos), `weight` (g) y `filaments[]` (`type`, `color`, `usedG` como texto).
- `instances[].extention.modelInfo.otherCompatibility` lista otras impresoras compatibles;
  `otherCompatibilityModelInfo` trae tiempos y gramos relaminados para algunas.
- El diseño trae `title`, `coverUrl`, `license`, `designCreator.name` y `defaultInstanceId`.

Es una API no documentada: puede cambiar o bloquearse sin aviso.

## Diseño

### Función `makerworld-import`

- Recibe `{ url }`. Acepta solo links de `makerworld.com` con `/models/{id}`, con cualquier idioma.
- Arma ella misma la URL de destino a partir del ID numérico; nunca pide una URL recibida.
- Exige un usuario logueado (verifica el usuario, no alcanza con la clave anónima).
- Devuelve una respuesta reducida: título, autor, licencia, portada, perfil pedido y la lista de
  perfiles, cada uno con impresora, placas (minutos, gramos, filamentos) y las variantes por impresora.
- Errores distinguibles: link inválido, diseño inexistente, MakerWorld no responde o bloquea,
  formato inesperado. Con límite de tiempo en el pedido.

### Formulario "Nuevo producto"

```
┌ Nuevo producto ─────────────────────────────┐
│ Link de MakerWorld [______________] [Traer] │
│ ┌ portada  Christmas Scalloped Tray       │ │
│ │          Prin3DLab · licencia · ver ↗   │ │
│ Perfil   [A1 Mini PLA · 1 h 27 · 42 g  ▾]   │
│ Código [____]  Nombre [__________________]  │
│ …campos actuales…                           │
│ Receta                                      │
│  Placas 1 · 1 h 27 min                      │
│  Unidades que rinden estas placas [1]       │
│  PLA 42 g  → material [PLA ▾]               │
└─────────────────────────────────────────────┘
```

- El link es opcional. Sin link, el formulario funciona como hoy.
- Se precargan el nombre (título) y el código (sugerido del título, ≤12). No se pisa lo ya escrito.
- Perfil: el del link; si no trae, `defaultInstanceId`. Se puede cambiar.
- Impresora: si el modelo de la impresora por defecto coincide con una variante del perfil, se usan
  los tiempos y gramos de esa variante. Si no, los del perfil, con un aviso de que son de otra impresora.
- Tiempo de la receta: suma de las placas. Gramos por unidad: total de las placas ÷ unidades.
- Unidades: MakerWorld no lo informa. Arranca en 1 y el usuario lo corrige.
- Materiales: cada tipo de filamento se asigna al material con el mismo nombre; si no hay, el
  usuario elige. Filamentos del mismo tipo se suman. No se crean materiales solos.
- Colores: "Colores por unidad" se sugiere con la cantidad de filamentos solo si son más de uno.
- Merma: la calculada hoy por defecto en el alta de receta (0); no se inventa.
- La licencia se muestra para que el usuario revise si permite vender. La app no la interpreta.

### Guardado

- Se crea el producto como hoy y, si hubo importación, una receta "Estándar" con sus materiales,
  marcada como predeterminada.
- Si falla la receta, se borra el producto recién creado y se muestra el error, para no dejarlo a medias.
- Migración: `products.source_url text` (nullable), con el link usado. La página del producto lo
  muestra como "Ver en MakerWorld".

## Queda a criterio de quien implemente

- Ubicación de la lógica pura (parseo del link, normalización del JSON, armado de la receta) y cómo
  la comparte la función; tiene que tener tests con el JSON de ejemplo recortado.
- Detalle visual del bloque de importación.

## Verificación

- Tests de la lógica pura y de la migración.
- Con el link de ejemplo: 1 placa, 87 min, 42 g de PLA.
- Link inválido y MakerWorld caído: mensaje claro y carga manual disponible.
