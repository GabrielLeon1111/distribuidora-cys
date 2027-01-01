# App del vendedor (Flutter, Android)

Levanta pedidos y carga clientes, **con o sin señal**. Lo que se hace sin señal queda en el
teléfono y se envía solo cuando vuelve (o con el botón amarillo *Sincronizar*).

| | |
|---|---|
| <img src="capturas/01_ingreso.png" width="220"> | <img src="capturas/09_clave_nueva.png" width="220"> |
| <img src="capturas/02_inicio_sin_senal.png" width="220"> | <img src="capturas/03_productos_y_formas.png" width="220"> |
| <img src="capturas/05_guardado_sin_senal.png" width="220"> | <img src="capturas/06_enviado_al_volver.png" width="220"> |

## Reglas que cumple

- No manda precios, totales, números ni quién lo hizo: manda cliente, productos (con su forma),
  cantidades, detalle y nota. El servidor pone número y precio (`app.guardar_pedido`).
- Cada pedido lleva un id hecho en el teléfono (uuid), así reenviarlo no lo duplica.
- Solo se edita o cancela lo que el depósito no tocó. Si el depósito lo tomó mientras el cambio
  esperaba señal, avisa *No se guardaron los cambios* y queda lo del servidor.
- Lo que el servidor rechaza (por ejemplo, un producto que ya no se vende o un RUC repetido) queda
  marcado *No se envió* hasta corregirlo; un pedido de un cliente con error espera a ese cliente.
- Ve sus clientes y los que no tienen vendedor. Sin el permiso *cargar clientes nuevos* no puede
  darlos de alta; sin *ver su comisión* no ve el recuadro de comisión.
- ¿Olvidaste tu contraseña?: llega al correo un código de 6 letras y números que vence en 5 minutos.
  Primero se verifica el código y recién entonces pide la contraseña nueva. Sirve una sola vez,
  al quinto intento mal se anula y pedir otro anula el anterior.
- La sesión se guarda en el almacén seguro del teléfono; lo demás, en el teléfono, y se borra al salir.

## Estructura

```
lib/
  config/tema.dart           el único tema (colores del prototipo)
  models/modelos.dart        cuenta, producto, cliente, pedido, borrador, comisión
  repositories/servidor.dart lo que se le pide al servidor (se cambia por Supabase)
  repositories/servidor_prueba.dart  servidor de prueba en el teléfono
  services/                  almacén local y señal (connectivity_plus)
  providers/vendedor.dart    estado, cola sin señal y sincronización
  screens/                   ingreso, inicio, pedidos, historial, clientes, productos, revisar, detalle
  widgets/comunes.dart       cabecera, tarjetas, etiquetas, botón de sincronizar, avisos
test/vendedor_test.dart      sin señal, orden de envío, choque con el depósito, cancelar, permisos
```

## Usar

```powershell
flutter pub get
flutter analyze      # 0 avisos
flutter test         # 11 pruebas
flutter build apk --release
```

Cuentas de prueba: `marcos` / `prueba` y `sofia` / `prueba` (a Sofía le quitaron *ver su comisión*).

## Falta

- `ServidorSupabase`: el mismo `Servidor` con `supabase_flutter` y la clave pública, llamando a
  `guardar_pedido`, `cancelar_pedido`, `mi_comision`, `lista_productos`, `lista_clientes` y
  `lista_pedidos`; el alta de clientes va directo a la tabla (RLS con el permiso `crear_cliente`).
- En el servidor, el código para la contraseña nueva: una tabla con el código cifrado, su vencimiento
  y los intentos, y la Edge Function `cuentas` que lo manda por correo, lo verifica y cambia la
  contraseña (`recuperarClave`, `verificarCodigo`, `cambiarClaveConCodigo`). La web usa lo mismo.
- Sin señal el pedido no tiene número hasta enviarse: la app muestra *Sin enviar* en su lugar.
