# Revisión de la base (db/01 a db/04)

Se revisó sin modificar `db/`. Para comprobar los hallazgos se cargaron `db/01` a `db/04` y `pruebas/semilla.sql` en un Postgres 17 en memoria (PGlite), porque en esta máquina no está el Postgres local del puerto 5544 que usa `recargar.sh`. Los casos marcados **(probado)** se reprodujeron ahí. Lo de dos personas a la vez se revisó leyendo el orden de los bloqueos: PGlite tiene una sola conexión y no permite probarlo.

## CRÍTICO

### 1. Una devolución en efectivo paga en dinero lo que se pagó con crédito a favor (probado)
`db/03_funciones.sql:471-475` (y la línea 488 para el crédito).
`registrar_devolucion` calcula el monto como `cantidad × precio` y, si el destino es `efectivo`, lo saca entero de la caja. No mira con qué se pagó la factura.

Cómo reproducirlo:
1. El cliente tiene 50.000 de crédito a favor.
2. Compra 38.500 en caja usando el crédito y no paga nada en efectivo.
3. Devuelve todo y elige "Devolverle el dinero".
4. La caja baja de 138.500 a 100.000. El cliente se lleva 38.500 en billetes y le quedan 11.500 de crédito.

El crédito, que es "para otra compra", termina convertido en efectivo, y sale dinero de la caja que nunca entró. Pasa lo mismo con una factura cobrada por transferencia o tarjeta: la devolución sale en efectivo de la caja.

Cómo arreglarlo, en `05_...sql`: en efectivo devolver como máximo la parte que se pagó en efectivo, en proporción a lo devuelto, y mandar el resto a crédito a favor. Otra opción es no permitir efectivo cuando `app.credito_usado(f.id) > 0`. Falta decidir con el cliente qué se hace con lo cobrado por transferencia o tarjeta.

## AVISO

### 2. El cajero no puede leer `pagos`
`db/02_seguridad.sql:225`. `pagos` solo lo lee el administrador. Pero el prototipo le muestra al cajero:
- "Recibidos en esta caja", con el botón Deshacer (`cobros-03-recibido.png`);
- la columna "Pago" en su historial (`historial-01-cajero.png`).

Hoy `ver_factura` le devuelve `pagos: []` al cajero, así que esas pantallas no se pueden hacer.

Cómo arreglarlo: agregar una política que deje al cajero leer los pagos de su propia caja, o devolver el método de pago desde una función del servidor.

### 3. El vendedor no puede editar clientes y no ve el crédito a favor (probado)
`db/02_seguridad.sql:280` y `:295`. El vendedor solo puede insertar clientes. La pantalla "Datos del cliente" de la app permite editarlos, pero el `update` no da error: devuelve 0 filas y no guarda nada.

Además, `lista_clientes` (`db/04_consultas.sql:65`) le devuelve `credito_a_favor = 0`, porque el vendedor no lee `creditos_cliente`. La app, en cambio, muestra el crédito.

Cómo arreglarlo: una función `editar_cliente` para los clientes del propio vendedor, y calcular el crédito dentro de una función del servidor.

### 4. Un pedido que el cajero devuelve a preparación solo lo puede tomar el mismo preparador
`db/03_funciones.sql:272` deja `preparador_id` igual.

Cómo reproducirlo:
1. Luis prepara el pedido y Ana lo devuelve a preparación.
2. Otro preparador activo intenta tomarlo y recibe `LO_PREPARA_OTRO` (`:223`, `:237`).
3. Solo el administrador puede destrabarlo.

Cómo arreglarlo: que `empezar_pedido` acepte un pedido devuelto, o que `devolver_a_preparacion` lo deje para cualquier preparador.

### 5. Buscar texto en facturas recorre toda la tabla
`db/04_consultas.sql:105`. `lista_facturas` filtra con `sin_tildes(numero || cliente_nombre || cliente_ruc) like ...` y no hay índice trigram para esa expresión. Con 200.000 facturas, buscar un cliente con pocas facturas recorre el índice por fecha casi entero hasta juntar 31 filas.

Cómo arreglarlo: crear un índice `gin (app.sin_tildes(numero || ' ' || cliente_nombre || ' ' || cliente_ruc) extensions.gin_trgm_ops)` sobre `facturas`, igual al que ya tienen productos y clientes.

### 6. La app manda quién cargó un gasto o un cliente (probado)
`db/02_seguridad.sql:289` (`gastos.cargado_por`) y `:295` (`clientes.creado_por`). El administrador pudo cargar un gasto a nombre de Ana. Esto rompe la regla "la app no manda quién lo hizo".

Cómo arreglarlo: un trigger que ponga `app.mi_id()` y sacar esas columnas del `grant insert`.

### 7. Cobro en caja enviado dos veces al mismo tiempo
`db/03_funciones.sql:351`. Si llegan dos `vender_en_caja` con el mismo id a la vez:
- los dos pasan el `exists`;
- el segundo espera el bloqueo de los productos;
- después falla con `23505` en lugar de devolver `repetida`.

No se duplica nada, pero la app recibe un error que no es un código propio y no lo puede traducir.

Cómo arreglarlo: capturar `unique_violation` y devolver la factura existente.

## SUGERENCIA

### 8. Devolución de una factura impaga eligiendo efectivo (probado)
`db/03_funciones.sql:463`. Si se elige efectivo para una factura impaga, se pide la caja abierta antes de ver que la factura está impaga. Se corta con `PRIMERO_ABRI_LA_CAJA` aunque solo había que descontarlo de la deuda.

Cómo arreglarlo: llamar a `app.mi_caja()` después de decidir el destino.

### 9. `empleados` muestra a todos `usuario_id` y `estado` (probado)
`db/02_seguridad.sql:213`. La regla dice que los compañeros ven solo nombre y rol.

Cómo arreglarlo: grants por columna.

### 10. Un cobro ya hecho frena todo el lote
`db/03_funciones.sql:392`. En `recibir_cobros`, si una sola factura ya fue cobrada por otra caja, se cae el lote entero y no dice cuál fue.

Cómo arreglarlo: pasar el número de factura en `detail`.

### 11. El administrador no ve los clientes eliminados
`db/04_consultas.sql:68`. `lista_clientes` muestra solo los activos, y el administrador necesita el filtro "Eliminados" (`clientes-01.png`).

### 12. Índices para comisiones y movimientos
- `mi_comision` filtra por `pagada_en` (`db/03_funciones.sql:202`) y no hay índice.
- `lista_movimientos` filtrada por producto ordena por `id` (`db/01_tablas.sql:409` indexa por `creado_en`).

Cómo arreglarlo: índices `(vendedor_id, pagada_en)` y `(producto_id, id desc)`.

### 13. La semilla de pruebas choca con su propio timbrado (probado)
`pruebas/semilla.sql` deja el timbrado con `siguiente = 1`, pero inserta a mano las facturas 1 a 3. La primera venta de prueba falla con `facturas_timbrado_id_correlativo_key`.

Cómo arreglarlo: `siguiente = 4`.

## Lo que se revisó y está bien

- **Stock apartado.** Se aparta al preparar y se suelta al facturar, al cancelar o con "no cumplido". Al anular la factura se vuelve a apartar. `mover_stock` no deja bajar el stock por debajo de lo apartado.
- **Crédito a favor.** Se usa bloqueando al cliente, así que dos ventas a la vez no gastan dos veces el mismo saldo. Al anular se repone. Lo que sobra al devolver lo impago también se repone.
- **Efectivo de la caja.** No cuenta los pagos deshechos ni las anulaciones. Resta los retiros y las devoluciones en efectivo. El cierre es ciego: el cajero no puede leer `caja_resultados`.
- **Doble factura y doble cobro.** Los frenan el bloqueo de la fila del pedido o de la factura, más `facturas_pedido_uq`.
- **Bloqueos cruzados.** No se encontró ninguno. El orden es siempre el mismo: caja o pedido, después factura, después productos ordenados por id, después timbrado y por último cliente.
- **Paginación (probado).** No se repiten ni se saltean filas cuando hay empates:
  - 205 productos con el mismo nombre;
  - 95 pedidos con la misma hora.
  Solo se podría saltear una fila que se guarda después pero con una hora anterior (transacciones largas); en la práctica no pasa.
- **Costos.** Ningún rol que no sea administrador lee costos, ganancias ni comisiones ajenas, ni por las tablas ni por las consultas de `db/04`.

## Pendiente de decidir (no es un error)
`negocio.comision_se_gana` está en `al_cobrar`. AGENTS.md lo deja sin decidir con el cliente.

VERDICT: REVISE
