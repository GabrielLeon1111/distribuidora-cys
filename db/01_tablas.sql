-- =====================================================================
-- Distribuidora CyS · 01 · Tablas y relaciones
-- Montos en guaraníes enteros (bigint). Cantidades en unidades enteras.
-- "public" guarda los datos. "app" guarda funciones internas: no se expone.
-- =====================================================================
create schema if not exists app;

create type public.rol_empleado     as enum ('administrador','cajero','preparador','vendedor');
create type public.estado_empleado  as enum ('activo','bloqueado','eliminado');
create type public.estado_pedido    as enum ('enviado','preparando','preparado','facturado','no_cumplido','cancelado');
create type public.motivo_faltante  as enum ('no_hay','no_llego','danado','otro');
create type public.estado_factura   as enum ('por_cobrar','pagada','devuelta','anulada');
create type public.metodo_pago      as enum ('efectivo','transferencia','tarjeta_debito','tarjeta_credito','credito_a_favor');
create type public.tipo_movimiento  as enum ('inicial','compra','venta','anulacion','devolucion','ajuste','averiado','devolucion_proveedor');
create type public.destino_devolucion as enum ('descuento_deuda','credito_a_favor','efectivo');
create type public.momento_comision as enum ('al_cobrar','al_facturar');

-- ---------- Empleados y permisos ----------
create table public.empleados (
  id          bigint generated always as identity primary key,
  usuario_id  uuid unique references auth.users(id) on delete set null,
  nombre      text not null check (length(trim(nombre)) between 2 and 60),
  rol         public.rol_empleado not null,
  estado      public.estado_empleado not null default 'activo',
  creado_en   timestamptz not null default now()
);
create unique index empleados_nombre_uq on public.empleados (lower(nombre)) where estado <> 'eliminado';
comment on table public.empleados is 'Quién trabaja. Nunca se borra: al eliminar la cuenta queda el nombre en sus ventas.';

-- Aparte, para que los compañeros no vean estos datos
create table public.empleado_datos (
  empleado_id         bigint primary key references public.empleados(id),
  usuario             text not null check (usuario ~ '^[a-z0-9._-]{3,20}$'),
  telefono            text,
  debe_cambiar_clave  boolean not null default true
);
create unique index empleado_datos_usuario_uq on public.empleado_datos (usuario);

create table public.permisos (
  codigo  text primary key,
  rol     public.rol_empleado not null,
  nombre  text not null
);
insert into public.permisos values
  ('anular_factura','cajero','Anular facturas'),
  ('retirar_dinero','cajero','Retirar dinero de la caja'),
  ('registrar_devolucion','cajero','Registrar devoluciones'),
  ('crear_cliente','vendedor','Cargar clientes nuevos'),
  ('ver_comision','vendedor','Ver su comisión');

-- Todos tienen los permisos de su rol, salvo los que se quitan acá
create table public.permisos_quitados (
  empleado_id  bigint not null references public.empleados(id),
  permiso      text   not null references public.permisos(codigo),
  primary key (empleado_id, permiso)
);
create index permisos_quitados_permiso_ix on public.permisos_quitados (permiso);

-- ---------- Datos y reglas del negocio (una sola fila) ----------
create table public.negocio (
  id                    smallint primary key default 1 check (id = 1),
  nombre                text not null,
  ruc                   text,
  direccion             text,
  telefono              text,
  comision_se_gana      public.momento_comision not null default 'al_cobrar',
  caja_pausa_minutos    smallint not null default 15 check (caja_pausa_minutos between 0 and 240),
  retiro_maximo         bigint check (retiro_maximo > 0),
  codigo_para_admin     boolean not null default false
);
insert into public.negocio (nombre) values ('Distribuidora CyS');

-- Numeración de facturas
create table public.timbrados (
  id               bigint generated always as identity primary key,
  numero           text not null check (numero ~ '^\d{8}$'),
  establecimiento  text not null check (establecimiento ~ '^\d{3}$'),
  punto            text not null check (punto ~ '^\d{3}$'),
  desde            integer not null check (desde > 0),
  hasta            integer not null,
  siguiente        integer not null,
  vence_el         date not null,
  activo           boolean not null default true,
  check (hasta >= desde and siguiente between desde and hasta + 1),
  unique (numero, establecimiento, punto)
);

-- ---------- Clientes ----------
create table public.clientes (
  id             uuid primary key default gen_random_uuid(),   -- lo puede crear el teléfono sin señal
  nombre         text not null check (length(trim(nombre)) > 0),
  razon_social   text,
  ruc            text check (ruc ~ '^\d{5,8}(-\d)?$'),
  ruc_base       text generated always as (split_part(ruc, '-', 1)) stored,
  direccion      text,
  telefono       text,
  como_llegar    text,
  vendedor_id    bigint references public.empleados(id),       -- vacío: lo ven todos los vendedores
  activo         boolean not null default true,
  creado_por     bigint references public.empleados(id),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index clientes_ruc_uq on public.clientes (ruc_base);
create index clientes_vendedor_ix on public.clientes (vendedor_id);
create index clientes_creado_por_ix on public.clientes (creado_por);
create index clientes_actualizado_ix on public.clientes (actualizado_en);

-- ---------- Productos ----------
create table public.categorias (
  id      bigint generated always as identity primary key,
  nombre  text not null
);
create unique index categorias_nombre_uq on public.categorias (lower(nombre));

create table public.productos (
  id              bigint generated always as identity primary key,
  codigo          text not null unique,
  codigo_barras   text unique,
  nombre          text not null check (length(trim(nombre)) > 0),
  marca           text,
  categoria_id    bigint references public.categorias(id),
  unidad          text not null default 'unidad',
  iva_pct         smallint not null default 10 check (iva_pct in (0,5,10)),
  precio_venta    bigint not null check (precio_venta > 0),
  stock           integer not null default 0 check (stock >= 0),          -- solo lo cambian los movimientos
  reservado       integer not null default 0 check (reservado >= 0),      -- separado para pedidos
  stock_minimo    integer not null default 0 check (stock_minimo >= 0),
  foto            text,
  activo          boolean not null default true,
  actualizado_en  timestamptz not null default now(),
  constraint productos_reserva_ck check (reservado <= stock)
);
create index productos_categoria_ix on public.productos (categoria_id);
create index productos_actualizado_ix on public.productos (actualizado_en);

-- Costo y comisión van aparte: solo los ve el administrador
create table public.producto_costos (
  producto_id     bigint primary key references public.productos(id),
  costo_promedio  numeric(14,2) not null default 0 check (costo_promedio >= 0),
  ultimo_costo    numeric(14,2) not null default 0 check (ultimo_costo >= 0),
  comision_pct    numeric(5,2)  not null default 0 check (comision_pct between 0 and 100)
);

-- Docena, paquete, caja...
create table public.producto_formas (
  id           bigint generated always as identity primary key,
  producto_id  bigint not null references public.productos(id),
  nombre       text not null check (length(trim(nombre)) > 0),
  unidades     integer not null check (unidades > 1),
  precio       bigint not null check (precio > 0),
  activo       boolean not null default true,
  unique (id, producto_id)
);
create unique index producto_formas_uq on public.producto_formas (producto_id, lower(nombre)) where activo;
create index producto_formas_producto_ix on public.producto_formas (producto_id);

-- ---------- Compras ----------
create table public.proveedores (
  id        bigint generated always as identity primary key,
  nombre    text not null,
  ruc       text unique,
  telefono  text,
  activo    boolean not null default true
);

create table public.compras (
  id            bigint generated always as identity primary key,
  proveedor_id  bigint not null references public.proveedores(id),
  factura       text not null,
  fecha         date not null,
  total         bigint not null check (total >= 0),
  cargada_por   bigint not null references public.empleados(id),
  creada_en     timestamptz not null default now(),
  unique (proveedor_id, factura)
);
create index compras_cargada_por_ix on public.compras (cargada_por);

create table public.compra_items (
  id              bigint generated always as identity primary key,
  compra_id       bigint not null references public.compras(id),
  producto_id     bigint not null references public.productos(id),
  cantidad        integer not null check (cantidad > 0),
  costo_unitario  numeric(14,2) not null check (costo_unitario > 0)
);
create index compra_items_compra_ix on public.compra_items (compra_id);
create index compra_items_producto_ix on public.compra_items (producto_id);

-- ---------- Pedidos ----------
create table public.pedidos (
  id              uuid primary key,            -- lo crea el teléfono: reenviar no duplica
  numero          bigint generated always as identity unique,
  cliente_id      uuid   not null references public.clientes(id),
  vendedor_id     bigint not null references public.empleados(id),
  estado          public.estado_pedido not null default 'enviado',
  nota            text check (length(nota) <= 200),
  levantado_en    timestamptz not null,        -- hora del teléfono
  recibido_en     timestamptz not null default now(),
  preparador_id   bigint references public.empleados(id),
  confirmado_en   timestamptz,
  actualizado_en  timestamptz not null default now(),
  constraint pedidos_confirmado_ck check (
    (estado in ('preparado','facturado','no_cumplido')) = (confirmado_en is not null)
    and (confirmado_en is null or preparador_id is not null))
);
create index pedidos_cliente_ix on public.pedidos (cliente_id);
create index pedidos_vendedor_ix on public.pedidos (vendedor_id, recibido_en desc);
create index pedidos_preparador_ix on public.pedidos (preparador_id);
create index pedidos_abiertos_ix on public.pedidos (estado, recibido_en) where estado in ('enviado','preparando','preparado');

create table public.pedido_items (
  id                  uuid primary key default gen_random_uuid(),
  pedido_id           uuid   not null references public.pedidos(id),
  producto_id         bigint not null references public.productos(id),
  forma_id            bigint,
  forma_nombre        text,
  unidades            integer not null default 1 check (unidades > 0),   -- cuántas trae la forma
  cantidad            integer not null check (cantidad > 0),
  precio              bigint  not null check (precio > 0),               -- congelado al pedir
  detalle             text check (length(detalle) <= 100),               -- talles, colores
  cantidad_preparada  integer check (cantidad_preparada between 0 and cantidad),
  motivo              public.motivo_faltante,
  unique nulls not distinct (pedido_id, producto_id, forma_id),
  foreign key (forma_id, producto_id) references public.producto_formas(id, producto_id),
  constraint pedido_items_forma_ck  check ((forma_id is null) = (forma_nombre is null) and (forma_id is not null or unidades = 1)),
  constraint pedido_items_motivo_ck check (motivo is null or cantidad_preparada < cantidad)
);
create index pedido_items_producto_ix on public.pedido_items (producto_id);
create index pedido_items_forma_ix on public.pedido_items (forma_id, producto_id);

-- ---------- Caja ----------
create table public.cajas (
  id                 bigint generated always as identity primary key,
  cajero_id          bigint not null references public.empleados(id),
  abierta_en         timestamptz not null default now(),
  monto_inicial      bigint not null check (monto_inicial > 0),
  cerrada_en         timestamptz,
  efectivo_contado   bigint check (efectivo_contado >= 0),
  constraint cajas_cierre_ck check ((cerrada_en is null) = (efectivo_contado is null))
);
create unique index cajas_una_abierta_uq on public.cajas (cajero_id) where cerrada_en is null;
create index cajas_cajero_ix on public.cajas (cajero_id, abierta_en desc);

-- Cierre ciego: lo esperado y la diferencia solo los ve el administrador
create table public.caja_resultados (
  caja_id           bigint primary key references public.cajas(id),
  efectivo_esperado bigint not null,
  diferencia        bigint not null,
  transferencias    bigint not null default 0,
  tarjetas          bigint not null default 0,
  revisado_por      bigint references public.empleados(id),
  revisado_en       timestamptz
);
create index caja_resultados_revisado_ix on public.caja_resultados (revisado_por);

create table public.caja_retiros (
  id           bigint generated always as identity primary key,
  caja_id      bigint not null references public.cajas(id),
  monto        bigint not null check (monto > 0),
  motivo       text   not null check (length(trim(motivo)) > 0),
  empleado_id  bigint not null references public.empleados(id),
  es_gasto     boolean,                       -- vacío: falta que el administrador lo revise
  creado_en    timestamptz not null default now()
);
create index caja_retiros_caja_ix on public.caja_retiros (caja_id);
create index caja_retiros_empleado_ix on public.caja_retiros (empleado_id);

-- ---------- Facturas ----------
create table public.facturas (
  id             uuid primary key default gen_random_uuid(),
  timbrado_id    bigint  not null references public.timbrados(id),
  correlativo    integer not null check (correlativo > 0),
  numero         text    not null,            -- 001-001-0001234
  pedido_id      uuid   references public.pedidos(id),     -- vacío: venta en caja
  caja_id        bigint references public.cajas(id),       -- vacío: factura de un pedido
  cliente_id     uuid   references public.clientes(id),    -- vacío: sin nombre
  cliente_nombre text not null,               -- copia: si el cliente cambia, la factura no
  cliente_ruc    text not null,
  vendedor_id    bigint references public.empleados(id),
  emitida_por    bigint not null references public.empleados(id),
  emitida_en     timestamptz not null default now(),
  estado         public.estado_factura not null,
  total          bigint not null check (total > 0),
  iva_5          bigint not null default 0 check (iva_5 >= 0),
  iva_10         bigint not null default 0 check (iva_10 >= 0),
  pagada_en      timestamptz,
  anulada_en     timestamptz,
  anulada_por    bigint references public.empleados(id),
  anulada_motivo text,
  unique (timbrado_id, correlativo),
  constraint facturas_origen_ck  check ((pedido_id is null) <> (caja_id is null)),
  constraint facturas_pedido_ck  check (pedido_id is null or (cliente_id is not null and vendedor_id is not null)),
  constraint facturas_pagada_ck  check (estado <> 'pagada' or pagada_en is not null),
  constraint facturas_anulada_ck check ((estado = 'anulada') = (anulada_en is not null and anulada_por is not null and length(trim(anulada_motivo)) > 0))
);
create unique index facturas_pedido_uq on public.facturas (pedido_id) where estado <> 'anulada';
create index facturas_pedido_ix on public.facturas (pedido_id);
create index facturas_caja_ix on public.facturas (caja_id);
create index facturas_cliente_ix on public.facturas (cliente_id, emitida_en desc);
create index facturas_vendedor_ix on public.facturas (vendedor_id, emitida_en desc);
create index facturas_emitida_por_ix on public.facturas (emitida_por);
create index facturas_anulada_por_ix on public.facturas (anulada_por);
create index facturas_fecha_ix on public.facturas (emitida_en desc);
create index facturas_por_cobrar_ix on public.facturas (vendedor_id, emitida_en) where estado = 'por_cobrar';

create table public.factura_items (
  id            bigint generated always as identity primary key,
  factura_id    uuid   not null references public.facturas(id),
  producto_id   bigint not null references public.productos(id),
  descripcion   text   not null,
  forma_nombre  text,
  unidades      integer not null default 1 check (unidades > 0),
  cantidad      integer not null check (cantidad > 0),
  precio        bigint  not null check (precio > 0),
  iva_pct       smallint not null check (iva_pct in (0,5,10)),
  detalle       text,
  devuelto      integer not null default 0 check (devuelto >= 0),
  subtotal      bigint generated always as (cantidad * precio) stored,
  constraint factura_items_devuelto_ck check (devuelto <= cantidad)
);
create index factura_items_factura_ix on public.factura_items (factura_id);
create index factura_items_producto_ix on public.factura_items (producto_id);

-- Costo y comisión del momento de la venta: así la ganancia vieja no cambia
create table public.factura_item_costos (
  factura_item_id  bigint primary key references public.factura_items(id),
  costo            numeric(14,2) not null check (costo >= 0),
  comision         bigint not null default 0 check (comision >= 0)
);

create table public.pagos (
  id            bigint generated always as identity primary key,
  factura_id    uuid   not null references public.facturas(id),
  caja_id       bigint not null references public.cajas(id),
  metodo        public.metodo_pago not null,
  monto         bigint not null check (monto > 0),
  recibido_por  bigint not null references public.empleados(id),
  creado_en     timestamptz not null default now(),
  deshecho_en   timestamptz,
  deshecho_por  bigint references public.empleados(id),
  check ((deshecho_en is null) = (deshecho_por is null))
);
create index pagos_factura_ix on public.pagos (factura_id);
create index pagos_caja_ix on public.pagos (caja_id);
create index pagos_recibido_por_ix on public.pagos (recibido_por);
create index pagos_deshecho_por_ix on public.pagos (deshecho_por);

-- ---------- Devoluciones ----------
create table public.devoluciones (
  id           bigint generated always as identity primary key,
  factura_id   uuid   not null references public.facturas(id),
  motivo       text   not null check (length(trim(motivo)) > 0),
  destino      public.destino_devolucion not null,
  monto        bigint not null check (monto > 0),
  caja_id      bigint references public.cajas(id),
  empleado_id  bigint not null references public.empleados(id),
  creada_en    timestamptz not null default now(),
  constraint devoluciones_caja_ck check ((destino = 'efectivo') = (caja_id is not null))
);
create index devoluciones_factura_ix on public.devoluciones (factura_id);
create index devoluciones_caja_ix on public.devoluciones (caja_id);
create index devoluciones_empleado_ix on public.devoluciones (empleado_id);

create table public.devolucion_items (
  devolucion_id    bigint not null references public.devoluciones(id),
  factura_item_id  bigint not null references public.factura_items(id),
  cantidad         integer not null check (cantidad > 0),
  primary key (devolucion_id, factura_item_id)
);
create index devolucion_items_item_ix on public.devolucion_items (factura_item_id);

-- El saldo a favor es la suma: positivo entra, negativo se usa
create table public.creditos_cliente (
  id             bigint generated always as identity primary key,
  cliente_id     uuid   not null references public.clientes(id),
  monto          bigint not null check (monto <> 0),
  devolucion_id  bigint references public.devoluciones(id),
  factura_id     uuid   references public.facturas(id),
  creado_en      timestamptz not null default now(),
  check (num_nonnulls(devolucion_id, factura_id) = 1)
);
create index creditos_cliente_ix on public.creditos_cliente (cliente_id);
create index creditos_devolucion_ix on public.creditos_cliente (devolucion_id);
create index creditos_factura_ix on public.creditos_cliente (factura_id);

-- ---------- Movimientos de stock (la única forma de cambiar el stock) ----------
create table public.movimientos_stock (
  id              bigint generated always as identity primary key,
  producto_id     bigint not null references public.productos(id),
  tipo            public.tipo_movimiento not null,
  cantidad        integer not null check (cantidad <> 0),    -- positivo entra, negativo sale
  stock_despues   integer not null,                          -- lo pone el sistema
  costo_unitario  numeric(14,2) check (costo_unitario >= 0),
  motivo          text,
  compra_id       bigint references public.compras(id),
  factura_id      uuid   references public.facturas(id),
  devolucion_id   bigint references public.devoluciones(id),
  empleado_id     bigint not null references public.empleados(id),
  creado_en       timestamptz not null default now(),
  constraint movimientos_origen_ck check (case tipo
    when 'compra'     then compra_id is not null and cantidad > 0 and costo_unitario > 0
    when 'venta'      then factura_id is not null and cantidad < 0
    when 'anulacion'  then factura_id is not null and cantidad > 0
    when 'devolucion' then devolucion_id is not null and cantidad > 0
    when 'inicial'    then cantidad > 0 and costo_unitario is not null
    when 'ajuste'     then length(trim(motivo)) > 0
    else cantidad < 0 and length(trim(motivo)) > 0 end)
);
create index movimientos_producto_ix on public.movimientos_stock (producto_id, creado_en desc);
create index movimientos_compra_ix on public.movimientos_stock (compra_id);
create index movimientos_factura_ix on public.movimientos_stock (factura_id);
create index movimientos_devolucion_ix on public.movimientos_stock (devolucion_id);
create index movimientos_empleado_ix on public.movimientos_stock (empleado_id);

-- ---------- Gastos ----------
create table public.gastos (
  id             bigint generated always as identity primary key,
  tipo           text not null check (length(trim(tipo)) > 0),   -- Luz, Sueldos, o lo que se escriba en "Otros"
  detalle        text,
  monto          bigint not null check (monto > 0),
  fecha          date not null,
  todos_los_meses boolean not null default false,
  retiro_id      bigint unique references public.caja_retiros(id),
  cargado_por    bigint not null references public.empleados(id),
  creado_en      timestamptz not null default now()
);
create index gastos_fecha_ix on public.gastos (fecha desc);
create index gastos_cargado_por_ix on public.gastos (cargado_por);

-- ---------- Actividad: quién hizo qué ----------
create table public.actividad (
  id           bigint generated always as identity primary key,
  creado_en    timestamptz not null default now(),
  empleado_id  bigint references public.empleados(id),
  accion       text not null,
  tabla        text,
  registro     text,
  monto        bigint,
  datos        jsonb
);
create index actividad_fecha_ix on public.actividad (creado_en desc);
create index actividad_empleado_ix on public.actividad (empleado_id, creado_en desc);
