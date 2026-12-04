# Valores de referencia para el costo por hora de impresora — Diseño (etapa 1)

Fecha: 2026-12-03 · Estado: pendiente de aprobación

## Intención

Hoy una impresora puede quedar con precio, consumo y kWh en 0, y su costo por hora da $0. Queremos
que la web proponga valores de referencia razonables, que el usuario pueda cambiarlos libremente y
que siempre pueda volver a ellos. Primer caso: Mar del Plata, Argentina.

## Objetivos

- Elegir un modelo carga todos los valores de costo, incluido el precio de compra.
- Botón para restaurar los valores de referencia, en la impresora y en el precio del kWh.
- Precio de compra en USD, convertido con un "dólar de costeo" que solo cambia cuando el usuario quiere.
- Dos atributos nuevos: fallas de impresión (%) y horas de uso por día.

## No es objetivo

- Compras y stock de insumos de mantenimiento (etapa 2, ver al final).
- Editar el catálogo desde la pantalla.
- Cambios de interfaz en la app móvil (toma los costos de las vistas).
- Valor de reventa de la impresora.

## Anti-objetivos

- Que un costo cambie sin que el usuario haya hecho nada: ni por el catálogo ni por la cotización.
- Modificar impresoras existentes al instalar el cambio.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Catálogo común, se copia a la impresora (elegido)** | Simple, usa `printer_models`, sin cambios sorpresa | El catálogo se actualiza con una migración |
| B. Catálogo propio por negocio | Referencias por zona | Pantalla de administración, "valor por defecto" ambiguo |
| C. La impresora hereda del modelo | Se actualiza sola | Los costos cambian solos, cálculo más complejo |

El usuario eligió A.

## Decisiones acordadas

- El mantenimiento estimado por hora forma parte del costo. Las compras reales irán a reportes.
- Los modelos con y sin AMS son entradas separadas del catálogo.
- Dólar de costeo guardado por negocio; la app muestra la cotización oficial y avisa si difiere más de 5 %.
- Si la referencia del catálogo difiere del valor de la impresora, se muestra junto al campo.
- Cambiar el catálogo no toca impresoras ya cargadas.

## Cálculo

```
precio_local = purchase_price_usd × dólar de costeo   (si la impresora está en USD)
             = purchase_price                          (si está en moneda local)
base         = precio_local / vida_útil + W / 1000 × kWh + mantenimiento
costo_hora   = base × (1 + fallas / 100)
```

El costo fijo cargado a mano (`hourly_cost_override`) sigue reemplazando todo el cálculo.
Las horas por día no entran en el costo: solo muestran horas por mes (× 30), años de vida útil,
costo de máquina por mes y kWh por mes.

## Datos

- `printers`: agrega `purchase_price_usd` (nulo = precio en moneda local), `failure_pct` y
  `hours_per_day`. Las existentes quedan con USD nulo, fallas 0 y 6 h. Las nuevas arrancan con 5 % y 6 h.
- `business_settings`: agrega `usd_rate` y `usd_rate_updated_at`. Si la moneda del negocio es USD, vale 1.
- `printer_models`: `reference_price_usd` pasa a significar precio de referencia en Argentina
  expresado en USD; agrega `maintenance_per_hour_usd`.
- Nueva tabla global de solo lectura con referencias por moneda: kWh de ARS = 320, con su fecha y nota.
- Vista `printer_hourly_costs` y `printerHourlyCost` en `packages/core`: misma fórmula, y la vista
  expone además el recargo por fallas.

## Catálogo inicial

| Modelo | USD | W | Vida (h) |
|---|---|---|---|
| Genérica FDM | 575 | 95 | 5000 |
| Bambu Lab A1 mini | 340 | 80 | 5000 |
| Bambu Lab A1 mini Combo | 610 | 80 | 5000 |
| Bambu Lab A1 | 575 | 95 | 5000 |
| Bambu Lab A1 Combo | 840 | 95 | 5000 |
| Bambu Lab P1S | 960 | 110 | 6000 |
| Bambu Lab P1S Combo | 1155 | 110 | 6000 |

- Mantenimiento: US$ 0,036/h (unos $60 a $1.645), estimación propia.
- Fallas 5 % y 6 h por día son iguales para todos los modelos.
- Los demás modelos conservan consumo y vida útil, y quedan **sin precio de referencia** hasta
  relevar precios locales (los actuales son de EE. UU.).
- kWh $320: EDEA, cuadro de septiembre 2026, tramo residencial 200–400 kWh ($226,995 sin impuestos)
  más un 40 % estimado de impuestos.
- Precios tomados de publicaciones de tiendas argentinas consultadas el 2026-12-03; son orientativos.

## Pantallas

**Impresora (crear / editar)**

```
Modelo              [Bambu Lab A1 Combo ▾]
Precio de compra    (• USD  ○ $)  [ 900 ]   referencia: 840 ↺
                    = $ 1.480.500 con dólar de costeo $ 1.645
Vida útil (h)       [ 5000 ]        Consumo (W)   [ 95 ]
Mantenimiento/h     [ 60 ]          Fallas (%)    [ 5 ]
Horas de uso/día    [ 6 ]   → 180 h/mes · 2,3 años · $ …/mes · 17 kWh/mes
[Restaurar valores de referencia]          Costo por hora: $ …
```

- Restaurar repone precio (en USD), vida útil, consumo, mantenimiento (convertido a moneda local),
  fallas y horas, y desactiva el costo fijo. No toca nombre, notas, "por defecto" ni "activa".
  Se aplica al formulario y se confirma con Guardar.
- "Sin plantilla" restaura desde la Genérica de su tecnología.
- Un dato sin referencia no se modifica. Sin dólar de costeo, tampoco el mantenimiento.
- Cambiar entre USD y $ convierte el valor cargado con el dólar de costeo.
- Con 0 horas por día no se muestran años de vida útil.
- En negocios cuya moneda es USD no aparece el selector USD / $.
- Elegir un modelo hace lo mismo que restaurar, y además propone el nombre si está vacío.
- Sin dólar de costeo cargado no se puede guardar un precio en USD; el formulario lo pide.
- La tarjeta de la impresora suma "Fallas" al desglose.

**Configuración → Parámetros**

```
Precio del kWh    [ 320 ]   referencia: 320 (EDEA, sep 2026, estimado) ↺
Dólar de costeo   [ 1645 ]  actualizado 03/12
                  Oficial hoy: $ …   ▲ x %   [Usar este valor]
```

- Cotización: `https://dolarapi.com/v1/dolares/oficial`, campo `venta`, consultada desde el navegador,
  solo para negocios en ARS. Si falla, no se muestra y queda el valor guardado.
- La pestaña Impresoras muestra un aviso con enlace a Parámetros si la diferencia supera 5 %.
- Se guarda con el botón de Parámetros. Mismos permisos que hoy (dueño o administrador).
- Negocios nuevos en ARS arrancan con kWh 320; los existentes no cambian.
- Otras monedas: dólar de costeo manual y sin referencia de kWh.

## Restricciones

- Cambios de base por migraciones nuevas en `supabase/migrations`; regenerar tipos.
- La importación desde planilla sigue usando el costo fijo.

## Pruebas

- Fórmula (core y vista): precio en USD, precio local, fallas, costo fijo.
- Cambiar el catálogo no cambia el costo de una impresora existente.
- La migración no altera el costo de impresoras existentes.
- Alta de negocio en ARS y en otra moneda.

## A criterio de quien implemente

Nombres de la tabla de referencias y componentes, textos de ayuda y redondeos.

## Etapa 2 (diseño aparte)

Artículos de mantenimiento (boquillas, placas, grasas) con compras y stock propios, fuera del costo
del producto, y un reporte que compare el gasto real por hora contra la estimación.
