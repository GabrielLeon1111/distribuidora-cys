# Web de CyS (cajero, preparador y administrador)

```
npm install
npm run dev
```

Por ahora usa datos de prueba (`src/datos/prueba.ts`). Para pasar a Supabase hay que escribir otra capa que cumpla `src/datos/tipos.ts`, sin tocar las pantallas.

Cuentas de prueba (contraseña `prueba`):

| Usuario | Rol |
|---|---|
| admin | Administrador |
| ana | Cajero |
| luis | Preparador |
| marcos | Vendedor (ve el aviso de usar la app) |
| pedro | Cuenta bloqueada |

- Tema: `src/tema.css` es el único archivo de tema. Copia el CSS del prototipo tal cual.
- Capturas del módulo 1: `capturas/modulo1/`. Los archivos `comparar-*.png` ponen el prototipo a la izquierda y la web a la derecha.
- Módulo 2, caja (`src/caja/`): entrar con `ana`. Capturas en `capturas/modulo2/`, con el comprobante de retiro impreso en `comprobante-retiro.pdf`.
  Lo agregado al prototipo, con el visto bueno del cliente: en el retiro se escribe quién se lleva el dinero y se imprime un comprobante con las dos firmas.
  Se quitó el usuario de ejemplo de la ventana "Caja en pausa" y el texto "Prototipo con artículos..." de la apertura.
- Módulo 3, preparar pedidos (`src/preparar/`): entrar con `luis`. Capturas en `capturas/modulo3/`.
  Igual al prototipo. Cada marca se ve enseguida y se guarda sola (`empezar_pedido` la primera vez, después `preparar_linea`); si el servidor la rechaza, avisa y vuelve a cargar.
  No deja preparar más de lo libre ("No alcanza el stock", "Falta stock de algunos"). Las líneas vienen ordenadas por nombre, como las devuelve `ver_pedido`.
  "Volver a preparar" lo puede usar el preparador gracias a `db/07_volver_a_preparar.sql` (antes solo el cajero), también con pedidos no cumplidos.
- Ventas y ganancias (`src/informes/`), en el Resumen del administrador: entrar con `admin`. Capturas en `capturas/informe/`.
  Pedido por el cliente, agregado al prototipo: además de Hoy, Ayer, Este mes y Mes pasado, se puede elegir un mes o un rango de fechas, ver por día o por mes, y descargar en Excel o PDF.
  El Excel lo arma `xlsx.ts` sin librerías (tres hojas: ventas y ganancias, por vendedor, productos). El PDF usa jsPDF, que se carga solo al descargar.
  Con Supabase, `informe()` llama a `informe_ventas` e `informe_gastos` (db/06), `ventas_por_vendedor` y `productos_mas_vendidos` (db/04). Los datos de prueba inventan dos años de ventas.
  Muestra ganancia bruta (vendido − costo) y neta (bruta − IVA − comisión − gastos). Las comisiones pagadas figuran en gastos pero no se restan otra vez.
- Comisiones y pagos (`src/pagos/`), en Gestión: entrar con `admin`. Capturas en `capturas/comisiones/`.
  Pedido por el cliente. Pagar comisión (hasta lo que se le debe), Adelantar (puede quedar en contra), sueldo, adelanto de sueldo y otro pago (con detalle).
  Sale de una caja abierta (baja su efectivo) o por fuera. Antes de pagar pregunta "¿Seguro que le pagás a …?" y se confirma con Sí o Enter. Sin comprobante impreso, a pedido del cliente.
  Con Supabase: `comisiones_empleados`, `pagos_de_empleado`, `cajas_abiertas` y `pagar_empleado` (db/06). El servidor valida todo otra vez.
- Inventario (`src/inventario/`), en el menú del administrador: entrar con `admin`. Capturas en `capturas/inventario/`.
  Igual al prototipo: productos con stock, aviso, costos, comisión (se cambia en la tabla; Enter pasa al siguiente) y ganancia real; movimientos; por reponer;
  ficha con acciones; nuevo y editar producto con foto; nueva compra por unidad, docena o caja; ajuste, averiados y devolución al proveedor; comisión a varios.
  Agregado a pedido del cliente: forma "media docena" (6). El precio de cada forma se propone solo (precio de la unidad × lo que trae) y se puede cambiar.
  Ningún precio puede quedar debajo del costo: la pantalla muestra lo que costó cada forma y no deja guardar; el servidor lo valida otra vez (`PRECIO_MENOR_AL_COSTO`).
  Comprar primero, precio después: un producto puede crearse sin precio (también desde «Nueva compra» → «Producto nuevo»). Queda
  inactivo y no se vende hasta que se le pone precio; al ponérselo se activa solo. Filtro «Sin precio» y fecha de la última compra (db/09).
  Con Supabase: `inventario`, `guardar_producto`, `activar_producto` y `comision_a_varios` (db/08); `registrar_compra` y `mover_stock` (db/03); `lista_movimientos` (db/04).
  La foto hoy se guarda como texto (JPEG de 800 px); más adelante conviene pasarla a Supabase Storage.

- Resumen del administrador: dos números grandes (total vendido y ganancia real) para Hoy, Ayer, Esta semana, Este mes, Mes pasado, Este año o fechas elegidas.
  Gráficos de los últimos 12 meses: ventas (barras), ganancia real (área) y plata por cobrar (línea, `por_cobrar_por_mes` de db/10), con cartel al pasar el mouse
  o con las flechas, y tabla de los 12 meses. Lo vendido por vendedor en barras horizontales. Modo oscuro con interruptor.
  La tabla por día (costo, IVA, comisión) sale solo en el Excel y el PDF.

- Datos del negocio (administrador): nombre, RUC, dirección y teléfono, con la hoja impresa de ejemplo al lado.
  Con Supabase se guarda con un `update` a la tabla `negocio` (db/02 ya deja cambiar esas columnas solo al administrador).

- Gastos (administrador): el mes con lo ganado en ventas, los gastos y la ganancia limpia; "Falta cargar" (los que se pagan
  todos los meses), retiros de caja para decir si fueron gasto y "En qué se fue". Los meses pasados se ven pero no se cambian
  y los pagos a empleados no se tocan (db/05 y db/06). Con Supabase: insert, update y delete en `gastos`, y `clasificar_retiro`.

- Empleados (administrador): cuenta nueva con su rol y contraseña provisoria (se muestra una sola vez), editar, permisos,
  contraseña nueva, bloquear, eliminar (pasando sus clientes a otro vendedor) y restaurar. Al entrar con la provisoria se
  pide crear la propia. Con Supabase: la cuenta la crea la Edge Function `cuentas`; lo demás, update en `empleados`,
  `empleado_datos` y `permisos_quitados` (db/02 ya cuida que quede un administrador y que no se elimine a quien tiene pendientes).

- Clientes (administrador): buscar, filtrar por vendedor, cargar, editar, eliminar (si no debe ni tiene pedidos ni crédito)
  y restaurar. Con Supabase: insert y update en `clientes` (RUC único, db/05).

- Facturar pedidos (cajero): por facturar, facturados por cobrar, cobrados y devueltos hoy. Facturar usa el crédito a favor del
  cliente y muestra la hoja impresa; también devolver a preparación y anular la factura (el pedido vuelve a la lista).
  Con Supabase: `facturar_pedido`, `devolver_a_preparacion`, `anular_factura` (db/03 y db/07).

- Recibir cobros (cajero, con la caja abierta): quién entrega, cómo pagó cada cliente (efectivo o transferencia) y deshacer
  un cobro de la misma caja. Con Supabase: `por_cobrar`, `recibir_cobros` y `deshacer_cobro` (db/03).

- Devoluciones (cajero): buscar la factura, cuánto devuelve de cada producto, el motivo y, si ya pagó, crédito a favor o
  dinero (sale de la caja). Lo que no pagó se descuenta de la deuda. Con Supabase: `registrar_devolucion` (db/03).

- Cierres de caja (administrador): todos o con diferencia, la caja abierta ahora, el detalle de cada una y "Ya lo revisé".
  Con Supabase: `cajas`, `caja_resultados` y `revisar_caja` (db/03).

- Historial (administrador y cajero): buscar por cliente, número o RUC, desde y hasta, meses y días; en pantalla grande las
  facturas del día a la derecha. El cajero no ve totales y ve tres meses. Con Supabase: `lista_facturas` y `ver_factura` (db/04).
  Para contar por mes sin traer todas las facturas va a hacer falta una consulta de resumen en el servidor (no está).

- Seguridad (administrador): Permisos (tilde por empleado), Equipos conectados (`sesiones` y `cerrar_sesion`, db/11),
  Reglas (update en `negocio`; el código al celular todavía no está y db/02 lo rechaza si no se entró con código) y
  Actividad (`lista_actividad`, db/04). Los datos de prueba anotan en la actividad lo que se hace en la web.

- ¿Olvidaste tu contraseña?: usuario o correo; con Supabase la Edge Function `cuentas` (acción `recuperar`) manda el enlace
  con el correo de Supabase y al abrirlo se crea la contraseña nueva. Con datos de prueba no se manda nada: se muestra el
  enlace en pantalla. El correo de cada empleado se carga en Empleados (opcional).

- Ingreso: a la izquierda un dibujo propio en SVG (camión de reparto, cajas e íconos de colores que flotan; en el celular va arriba), a la derecha el formulario con mostrar contraseña y aviso de mayúsculas.
