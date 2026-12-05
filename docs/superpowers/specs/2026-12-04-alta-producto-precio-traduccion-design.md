# Alta de producto: precio sin cargar, precio sugerido y nombre en español

Diseño aprobado el 2026-12-04.

## Para qué

Al cargar un producto (sobre todo importado de MakerWorld) tiene que quedar claro si falta el precio,
cuánto conviene cobrar, y el nombre y el código tienen que salir en español.

## Objetivos

- Precio de lista vacío: input resaltado y aviso de que el artículo queda sin precio. Guardar sigue permitido.
- Precio sugerido (costo / (1 − margen objetivo)) junto al campo, con botón **Usar**.
  - Alta: solo si hay receta importada con todos los materiales elegidos y costo.
  - Edición: el de la vista `product_costs`.
  - Sin costo: texto que dice qué falta.
- "Quitar importación" con el color secundario de la paleta (`accent`).
- Título importado traducido al español, editable, con el original visible y la opción de usarlo.
- Código generado del nombre en español, sin palabras de relleno ("de", "con"…).
  Sigue al nombre mientras no se haya escrito a mano.

## No objetivos

- Traducir descripción, perfiles o productos ya cargados.
- Cambiar ventas o pedidos de artículos sin precio.
- App móvil.

## Enfoques

| Opción | A favor | En contra |
|---|---|---|
| **MyMemory (elegida)** | Gratis, sin clave, CORS abierto: se llama desde el navegador | Cupo diario por IP |
| DeepL Free | Mejor calidad esperable | Cuenta, clave y paso por el servidor |
| Traductor integrado de Chrome | Sin clave ni servicio externo propio | No está en todos los navegadores |

Se manda solo el título público del diseño; no se envía correo ni datos del negocio.

## Fallos

Si el título ya está en español, el servicio falla, tarda demasiado o se agota el cupo, queda el título original.
La importación nunca falla por la traducción.
