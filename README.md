# Distribuidora CyS · Pedidos, caja, inventario y cobros

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-PL%2FpgSQL-4169E1?logo=postgresql&logoColor=white)
![Flutter](https://img.shields.io/badge/Flutter-app%20del%20vendedor-02569B?logo=flutter&logoColor=white)

Sistema para **Distribuidora CyS**, una distribuidora mayorista de Paraguay. Cubre el ciclo del
negocio: el vendedor levanta el **pedido** en la calle (incluso sin señal), el preparador lo
**junta en el depósito**, el cajero lo **factura** y **cobra** al entregar, y la **caja** vende
también en el mostrador. El administrador ve **ganancias, cierres de caja, inventario, gastos** y
quién hizo cada cosa.

Tiene tres partes:

| Parte | Quién la usa | Con qué | Estado |
|---|---|---|---|
| `db/` | Servidor de las dos apps | Supabase (PostgreSQL) | Hecho, con correcciones en `05` |
| `supabase/functions/` | Cuentas de empleados (lo que necesita la clave de servicio) | Edge Function (Deno) | Escrita, falta subirla |
| `web/` | Cajero, preparador y administrador | React + TypeScript + Vite | Módulos 1 a 7 hechos, con datos de prueba |
| `app/` | Vendedor, con uso sin señal | Flutter (Android) | Hecha, con datos de prueba (ver `app/LEEME.md`) |

## Capturas

<table>
  <tr>
    <td align="center"><img src="docs/capturas/01_ingreso.png" width="260" alt="Ingreso"><br><b>Ingreso</b><br>Usuario y contraseña</td>
    <td align="center"><img src="docs/capturas/02_apertura.png" width="260" alt="Apertura"><br><b>Apertura de caja</b><br>Monto inicial con atajos</td>
    <td align="center"><img src="docs/capturas/03_buscar_articulo.png" width="260" alt="Buscar artículo"><br><b>Buscar artículo</b><br>Código, nombre o lector, con stock libre</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/capturas/04_cobro_vuelto.png" width="260" alt="Cobro"><br><b>Cobro</b><br>Vuelto grande y visible</td>
    <td align="center"><img src="docs/capturas/05_venta_registrada.png" width="260" alt="Venta registrada"><br><b>Venta registrada</b><br>Enter empieza otra</td>
    <td align="center"><img src="docs/capturas/06_cierre_ciego.png" width="260" alt="Cierre"><br><b>Cierre ciego</b><br>El cajero cuenta billetes, no ve la diferencia</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/capturas/07_comprobante_retiro.png" width="260" alt="Comprobante de retiro"><br><b>Comprobante de retiro</b><br>Para firmar quien entrega y quien lleva</td>
    <td align="center"><img src="docs/capturas/08_menu_administrador.png" width="260" alt="Administrador"><br><b>Administrador</b><br>Menú con Gestión y Seguridad</td>
    <td align="center"><img src="docs/capturas/09_celular_caja.png" width="140" alt="Caja en celular"> <img src="docs/capturas/10_celular_administrador.png" width="140" alt="Administrador en celular"><br><b>En el celular</b><br>La misma web, adaptada</td>
  </tr>
</table>

> Las capturas usan **datos de ejemplo**, no datos de la empresa ni de sus clientes.
> Cada módulo tiene sus capturas en `web/capturas/moduloN/`; los `comparar-*.png` ponen el
> prototipo aprobado a la izquierda y la web a la derecha.

---

## Índice

1. [Qué hace](#qué-hace)
2. [Roles](#roles)
3. [Reglas del negocio](#reglas-del-negocio)
4. [Arquitectura y decisiones técnicas](#arquitectura-y-decisiones-técnicas)
5. [Estructura del proyecto](#estructura-del-proyecto)
6. [Puesta en marcha](#puesta-en-marcha)
7. [Base de datos (Supabase)](#base-de-datos-supabase)
8. [Pruebas](#pruebas)
9. [Seguridad y trazabilidad](#seguridad-y-trazabilidad)
10. [Avance por módulo](#avance-por-módulo)
11. [Pendiente](#pendiente)
12. [Autor](#autor)

---

## Qué hace

- **Caja:** apertura con monto inicial, venta por código, nombre o lector de barras, docenas,
  paquetes y cajas, efectivo con vuelto, transferencia, tarjeta y pago mixto, crédito a favor del
  cliente, retiros con comprobante firmado, anulación con motivo, pausa por inactividad y cierre
  ciego contando billetes. Todo con atajos de teclado (F2, F3, F4, F6, F8, F9, F11, F12, Ctrl+R,
  Ctrl+U, Ctrl+P, Ctrl+F9).
- **Preparar pedidos:** por cada producto, Todo, No hay o la cantidad juntada, con motivo si falta.
  Lo preparado queda apartado para que la caja no lo venda.
- **Facturar y cobrar:** se factura solo lo preparado; queda por cobrar y se cobra entero al
  entregar.
- **Devoluciones:** lo devuelto vuelve al stock; si la factura está paga, crédito a favor o dinero.
- **Administrador:** resumen con ganancia real (descuenta costo, IVA y comisión), cierres de caja
  con su diferencia, inventario con costo promedio ponderado, gastos por mes, empleados, clientes,
  permisos y registro de actividad.
- **Ventas y ganancias:** informe del administrador por día, por mes o entre dos fechas, con lo
  vendido, costo, ganancia bruta, IVA a pagar, comisión, gastos y ganancia neta, por vendedor, por
  producto y por tipo de gasto. Se descarga en Excel (con números que se pueden sumar) y en PDF.
- **Comisiones y pagos:** lo que ganó cada vendedor, lo pagado y el saldo. Pagar, adelantar (puede
  quedar en contra y se descuenta de lo próximo) y pagar sueldos u otros pagos a cualquier empleado,
  desde una caja abierta o por fuera. Cada pago aparece en Gastos al instante; la comisión se
  descuenta una sola vez.
- **App del vendedor:** pedidos sin señal que se envían solos al volver la conexión, su comisión
  y sus clientes.

## Roles

| Rol | Qué ve y qué hace |
|---|---|
| Administrador | Todo, sin límite de fecha. Costos, ganancias, diferencias de caja, gastos y actividad. |
| Cajero | Caja, facturar pedidos, recibir cobros, devoluciones e historial de tres meses. |
| Preparador | Pedidos para juntar, en computadora, tablet o celular. Nunca ve precios de costo. |
| Vendedor | Solo la app: sus pedidos, sus clientes y su comisión. |

Lo impago se ve siempre, aunque tenga más de tres meses.

## Reglas del negocio

- La app nunca manda precios, totales, números de factura ni quién hizo algo: los pone el servidor.
- El stock solo cambia con un movimiento (compra, venta, anulación, devolución, ajuste con motivo,
  averiado, devolución al proveedor). Facturas, pagos y movimientos no se borran.
- Un pedido se paga entero. No hay pagos parciales ni límite de crédito.
- El cierre de caja es ciego: el cajero cuenta y solo el administrador ve lo esperado y la diferencia.
- Retiro de caja: monto, motivo, quién se lleva el dinero y comprobante impreso con dos firmas.
- Cancelar un pedido (cajero o administrador) pide motivo; lo apartado vuelve a estar libre.
- Un pedido devuelto a preparación lo puede tomar cualquier preparador.
- Gastos: solo el administrador; se corrigen durante el mes y el mes que pasó queda cerrado.
- Clientes: el RUC no se repite; dos con el mismo nombre y sin RUC se distinguen por la dirección.
- Montos en guaraníes enteros. Fechas del negocio en America/Asuncion.

## Arquitectura y decisiones técnicas

- **La lógica vive en la base.** Cada operación (vender, facturar, cobrar, anular, devolver) es
  una función de PostgreSQL en el esquema privado `app`, que bloquea las filas en un orden fijo y
  hace todo o nada. En `public` hay una puerta por función, `security invoker`; `anon` no ejecuta
  ninguna.
- **Seguridad a nivel de fila (RLS)** en todas las tablas. El rol se lee de la tabla en cada
  consulta, así que bloquear a alguien es inmediato.
- **Costos aparte.** Costo y comisión de cada producto y de cada línea de factura están en tablas
  que solo lee el administrador; la ganancia vieja no cambia si cambia el costo.
- **Reenviar no duplica.** El pedido y la venta llevan un id creado en el equipo; mandarlos dos
  veces devuelve lo mismo.
- **Paginación por clave** (keyset) en todas las listas, sin saltos ni repetidos.
- **Web con una capa de datos cambiable.** Las pantallas solo conocen `web/src/datos/tipos.ts`.
  Hoy lo cumplen datos de prueba en memoria; después, una capa con supabase-js, sin tocar pantallas.
- **Un solo archivo de tema** (`web/src/tema.css`), copiado del prototipo aprobado. Modo oscuro de
  entrada y modo claro.

## Estructura del proyecto

```
db/
  01_tablas.sql          tablas y relaciones
  02_seguridad.sql       roles, RLS y reglas automáticas
  03_funciones.sql       operaciones del servidor
  04_consultas.sql       listas, detalle y paginación
  05_correcciones.sql    cambios acordados con el cliente (ver REVISION_BASE.md)
  06_informes_y_pagos.sql  pagos a empleados e informe de ventas y ganancias
  07_volver_a_preparar.sql el preparador devuelve a preparación un pedido confirmado
  08_inventario.sql        inventario con costos, alta y cambio de productos, comisión a varios
  09_comprar_sin_precio.sql productos comprados sin precio de venta (no se venden hasta tenerlo) y última compra
  10_graficos.sql          plata por cobrar mes a mes para los gráficos del Resumen
  11_seguridad.sql         correo para recuperar la contraseña y sesiones abiertas (ver y cerrar)
pruebas/                 recargar.sh, seg.py (accesos), flu.py (operaciones), pag.py (paginación)
diseno/                  prototipo aprobado (index.html), mapa de tablas y capturas
web/
  src/datos/             contrato (tipos.ts) y datos de prueba (prueba.ts)
  src/marco/             menú, título, ventanas y tema
  src/pantallas/         ingreso
  src/caja/              módulo 2: caja
  src/preparar/          módulo 3: preparar pedidos
  src/inventario/        inventario del administrador
  src/informes/          ventas y ganancias, con descarga en Excel y PDF
  src/pagos/             comisiones y pagos a empleados
  capturas/              capturas por módulo y comparaciones con el prototipo
app/                     app del vendedor (Flutter, Android): ver app/LEEME.md
docs/capturas/           capturas de este README
CyS_Guia_de_pantallas.pdf  qué construir, pantalla por pantalla
REVISION_BASE.md         revisión de la base con su veredicto
```

## Puesta en marcha

```bash
cd web
npm install
npm run dev
```

Cuentas de prueba (contraseña `prueba`): `admin`, `ana` (cajero), `luis` (preparador),
`marcos` (vendedor, ve el aviso de usar la app) y `pedro` (bloqueado).

Compilar: `npm run build` (revisa los tipos y genera `web/dist`).

## Base de datos (Supabase)

Los archivos de `db/` se cargan en orden (01 a 11). Del 01 al 09 ya están aplicados en el proyecto
de Supabase de CyS; el 10 y el 11 están probados en una base local y falta aplicarlos. Todo cambio
nuevo va en un archivo nuevo (`12_...sql`); los anteriores no se editan.

La web usa solo la clave pública (anon). La clave `service_role` nunca va en `web/` ni en `app/`.

## Pruebas

- `pruebas/recargar.sh` crea una base local y carga `db/` y la semilla; después `seg.py` (qué ve y
  qué puede hacer cada rol) y `flu.py` (operaciones de punta a punta). Volver a recargar antes de
  `pag.py`. Necesitan PostgreSQL local en el puerto 5544.
- La web se revisa con capturas en los mismos tamaños que el prototipo (computadora 1440×900 y
  celular 390×844) y se comparan lado a lado.

## Seguridad y trazabilidad

- Cada venta, cobro, devolución, retiro, anulación y movimiento de stock guarda quién y cuándo, y
  no se puede borrar.
- Los cambios de precios, costos, empleados, permisos, clientes y gastos quedan en `actividad`,
  con el antes y el después. La actividad no se puede borrar.
- Nadie se bloquea ni cambia de rol a sí mismo, y siempre queda al menos un administrador.
- Equipos conectados: el administrador ve dónde está abierta cada cuenta y cierra la sesión de un
  celular perdido. Bloquear o eliminar una cuenta, o darle una contraseña nueva, cierra sus sesiones.
- ¿Olvidaste tu contraseña?: si la cuenta tiene correo, llega un enlace para crear una nueva. La
  respuesta es la misma exista o no la cuenta, para no revelar qué usuarios hay.

## Avance por módulo

| N° | Módulo | Estado |
|---|---|---|
| 1 | Tema, menú e ingreso | Hecho |
| 2 | Caja | Hecho, esperando visto bueno |
| 3 | Preparar pedidos | Hecho, esperando visto bueno |
| 4 | Facturar pedidos y recibir cobros | Hecho |
| 5 | Devoluciones e historial del cajero | Hecho |
| 6 | Administrador: resumen, cajas, inventario, gastos | Hechos: resumen con gráficos, ventas y ganancias (Excel y PDF), comisiones y pagos, inventario, gastos y cierres de caja |
| 7 | Administrador: empleados, clientes, datos y seguridad | Hecho: empleados, clientes, datos del negocio y seguridad (permisos, equipos, reglas y actividad) |
| 8 | App del vendedor (Flutter) | Hecha: pedidos, clientes, historial y comisión; funciona sin señal y envía sola al volver |

## Pendiente

- Capa de Supabase para la web y para la app (hoy las dos usan datos de prueba). La Edge Function de cuentas (`supabase/functions/cuentas`: alta,
  ingreso por usuario o correo, recuperar contraseña, contraseña provisoria, restaurar) está escrita
  pero no subida, y db/10 y db/11 no están aplicados.
- Código al celular para el administrador (2FA), impresión de facturas, carga de datos reales y
  respaldos.
- Por decidir con el cliente: quién entrega y cobra, si la comisión se gana al cobrar o al
  facturar, y la factura electrónica (SIFEN).

## Autor

Desarrollado por **Gabriel León** ([@GabrielLeon1111](https://github.com/GabrielLeon1111)) para una
distribuidora real: relevamiento, diseño de la base, desarrollo y puesta en marcha.

## Licencia

El código se publica como **portafolio**: se puede ver y estudiar libremente. Para usarlo con fines
comerciales hay que pedir permiso al autor. © 2026 · Todos los derechos reservados.
