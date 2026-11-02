# App móvil (Expo)

App para el día a día desde el celular, con la misma cuenta y los mismos datos que el panel web.
Usa `@inv3d/core` para tipos, validaciones y operaciones, así que aplica las mismas reglas.

| Pestaña | Qué hace |
|---|---|
| Inicio | Facturado y ganancia del mes, qué imprimir para pedidos, alertas de stock |
| Vender | Buscar productos, carrito, medio de pago, cliente y descuento |
| Producción | Cargar lo impreso (buenas y fallidas) y sumar lo que falta para pedidos |
| Stock | Buscar y filtrar por estado |
| Pedidos | Pedidos abiertos: cambiar estado y entregar (crea la venta) |

Las cuentas, los negocios, el catálogo y la configuración se manejan desde el panel web.

## Correr en el celular

1. Copiá `.env.example` como `.env.local` con la misma URL y anon key del panel.
2. Desde la raíz del repo:

   ```bash
   npm run mobile
   ```

3. Escaneá el QR con **Expo Go** (Android) o la cámara (iOS). El celular tiene que estar en la misma red.

También se puede ver en el navegador con `npm run web -w @inv3d/mobile`.

## Publicar

Las apps instalables se generan con EAS Build (`npx eas-cli@latest build`), sin necesidad de Android
Studio ni Xcode. Pendiente: íconos y nombre definitivos, y cuenta de Expo.

## Pendiente

- Uso sin conexión (ferias): evaluar PowerSync sobre Supabase.
- Escanear un QR en la etiqueta del producto para buscarlo.
- Guardar la sesión cifrada (expo-secure-store) en lugar de AsyncStorage.
