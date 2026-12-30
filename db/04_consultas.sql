-- =====================================================================
-- Distribuidora CyS · 04 · Consultas y paginación
-- Todas corren con los permisos de quien pregunta (security invoker):
-- las reglas de acceso de 02 deciden qué filas ve cada rol.
-- Se pagina por posición, no por número de página: la app devuelve "siguiente"
-- tal como vino y no se repiten ni se saltean filas aunque entren nuevas.
-- =====================================================================
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create or replace function app.sin_tildes(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(lower(t), 'áéíóúüàèìòùâêîôûãõñç', 'aeiouuaeiouaeiouaonc')
$$;
-- Texto a buscar, con los comodines tratados como letras comunes. Vacío = sin filtro
create or replace function app.patron(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select '%' || regexp_replace(app.sin_tildes(nullif(trim(t), '')), '([\\%_])', '\\\1', 'g') || '%'
$$;
create or replace function app.tope(n int) returns int
language sql immutable parallel safe set search_path = '' as $$ select least(greatest(coalesce(n, 30), 1), 100) $$;
create or replace function app.dia(d date) returns timestamptz
language sql stable parallel safe set search_path = '' as $$ select d::timestamp at time zone 'America/Asuncion' $$;
revoke execute on function app.sin_tildes(text), app.patron(text), app.tope(int), app.dia(date) from public, anon;
grant execute on function app.sin_tildes(text), app.patron(text), app.tope(int), app.dia(date) to authenticated, service_role;

create index productos_buscar_ix on public.productos using gin (app.sin_tildes(nombre || ' ' || codigo || ' ' || coalesce(marca, '') || ' ' || coalesce(codigo_barras, '')) extensions.gin_trgm_ops);
create index clientes_buscar_ix  on public.clientes  using gin (app.sin_tildes(nombre || ' ' || coalesce(razon_social, '') || ' ' || coalesce(ruc, '')) extensions.gin_trgm_ops);
create index productos_nombre_ix on public.productos (nombre, id);
create index clientes_nombre_ix  on public.clientes (nombre, id);
create index pedidos_fecha_ix    on public.pedidos (recibido_en desc, id desc);
drop index public.facturas_fecha_ix;
create index facturas_fecha_ix   on public.facturas (emitida_en desc, id desc);

-- ---------- Listas paginadas: devuelven {filas, siguiente} ----------
create or replace function public.lista_productos(p_texto text default null, p_categoria bigint default null, p_aviso text default null,
                                                  p_despues jsonb default null, p_limite int default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare n int := app.tope(p_limite); pat text := app.patron(p_texto); r jsonb;
begin
  if p_aviso is not null and p_aviso not in ('por_agotarse', 'agotado', 'inactivo') then raise exception 'FILTRO_NO_VALIDO'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.nombre, t.id), '[]') into r from (
    select p.id, p.codigo, p.codigo_barras, p.nombre, p.marca, p.categoria_id, c.nombre categoria, p.unidad, p.iva_pct, p.precio_venta, p.stock, p.reservado,
           p.stock - p.reservado libre, p.stock_minimo, p.foto, p.activo,
           (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'unidades', f.unidades, 'precio', f.precio) order by f.unidades), '[]')
            from public.producto_formas f where f.producto_id = p.id and f.activo) formas
    from public.productos p left join public.categorias c on c.id = p.categoria_id
    where p.activo = (p_aviso is distinct from 'inactivo')
      and (pat is null or app.sin_tildes(p.nombre || ' ' || p.codigo || ' ' || coalesce(p.marca, '') || ' ' || coalesce(p.codigo_barras, '')) like pat)
      and (p_categoria is null or p.categoria_id = p_categoria)
      and (p_aviso is distinct from 'agotado' or p.stock = 0)
      and (p_aviso is distinct from 'por_agotarse' or (p.stock > 0 and p.stock <= p.stock_minimo))
      and (p_despues is null or (p.nombre, p.id) > (p_despues ->> 'nombre', (p_despues ->> 'id')::bigint))
    order by p.nombre, p.id limit n + 1) t;
  return jsonb_build_object('filas', case when jsonb_array_length(r) > n then r - n else r end,
    'siguiente', case when jsonb_array_length(r) > n then jsonb_build_object('nombre', r -> (n - 1) -> 'nombre', 'id', r -> (n - 1) -> 'id') end);
end $$;

create or replace function public.lista_clientes(p_texto text default null, p_vendedor bigint default null, p_despues jsonb default null, p_limite int default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare n int := app.tope(p_limite); pat text := app.patron(p_texto); r jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(t) order by t.nombre, t.id), '[]') into r from (
    select c.id, c.nombre, c.razon_social, c.ruc, c.direccion, c.telefono, c.como_llegar, c.vendedor_id, e.nombre vendedor, c.activo,
           (select coalesce(sum(k.monto), 0) from public.creditos_cliente k where k.cliente_id = c.id) credito_a_favor,
           (select count(*) from public.facturas f where f.cliente_id = c.id and f.estado = 'por_cobrar') facturas_por_cobrar
    from public.clientes c left join public.empleados e on e.id = c.vendedor_id
    where c.activo and (p_vendedor is null or c.vendedor_id = p_vendedor)
      and (pat is null or app.sin_tildes(c.nombre || ' ' || coalesce(c.razon_social, '') || ' ' || coalesce(c.ruc, '')) like pat)
      and (p_despues is null or (c.nombre, c.id) > (p_despues ->> 'nombre', (p_despues ->> 'id')::uuid))
    order by c.nombre, c.id limit n + 1) t;
  return jsonb_build_object('filas', case when jsonb_array_length(r) > n then r - n else r end,
    'siguiente', case when jsonb_array_length(r) > n then jsonb_build_object('nombre', r -> (n - 1) -> 'nombre', 'id', r -> (n - 1) -> 'id') end);
end $$;

create or replace function public.lista_pedidos(p_estados public.estado_pedido[] default null, p_vendedor bigint default null, p_cliente uuid default null,
                                                p_desde date default null, p_hasta date default null, p_despues jsonb default null, p_limite int default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare n int := app.tope(p_limite); r jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(t) order by t.recibido_en desc, t.id desc), '[]') into r from (
    select p.id, p.numero, p.estado, p.recibido_en, p.levantado_en, p.confirmado_en, p.nota, p.cliente_id, c.nombre cliente, p.vendedor_id, v.nombre vendedor, a.nombre preparador,
           d.lineas, d.total, d.total_preparado, d.incompletas
    from public.pedidos p
    left join public.clientes c on c.id = p.cliente_id left join public.empleados v on v.id = p.vendedor_id left join public.empleados a on a.id = p.preparador_id
    cross join lateral (select count(*) lineas, sum(i.cantidad * i.precio) total, sum(i.cantidad_preparada * i.precio) total_preparado,
                               count(*) filter (where i.cantidad_preparada < i.cantidad) incompletas from public.pedido_items i where i.pedido_id = p.id) d
    where (p_estados is null or p.estado = any (p_estados)) and (p_vendedor is null or p.vendedor_id = p_vendedor) and (p_cliente is null or p.cliente_id = p_cliente)
      and (p_desde is null or p.recibido_en >= app.dia(p_desde)) and (p_hasta is null or p.recibido_en < app.dia(p_hasta + 1))
      and (p_despues is null or (p.recibido_en, p.id) < ((p_despues ->> 'fecha')::timestamptz, (p_despues ->> 'id')::uuid))
    order by p.recibido_en desc, p.id desc limit n + 1) t;
  return jsonb_build_object('filas', case when jsonb_array_length(r) > n then r - n else r end,
    'siguiente', case when jsonb_array_length(r) > n then jsonb_build_object('fecha', r -> (n - 1) -> 'recibido_en', 'id', r -> (n - 1) -> 'id') end);
end $$;

create or replace function public.lista_facturas(p_texto text default null, p_estado public.estado_factura default null, p_vendedor bigint default null, p_cliente uuid default null,
                                                 p_desde date default null, p_hasta date default null, p_despues jsonb default null, p_limite int default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare n int := app.tope(p_limite); pat text := app.patron(p_texto); r jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(t) order by t.emitida_en desc, t.id desc), '[]') into r from (
    select f.id, f.numero, f.estado, f.emitida_en, f.pagada_en, f.total, f.iva_5, f.iva_10, f.cliente_id, f.cliente_nombre, f.cliente_ruc, f.vendedor_id, v.nombre vendedor, f.pedido_id, f.caja_id,
           (select coalesce(sum(i.devuelto * i.precio), 0) from public.factura_items i where i.factura_id = f.id) devuelto
    from public.facturas f left join public.empleados v on v.id = f.vendedor_id
    where (pat is null or app.sin_tildes(f.numero || ' ' || f.cliente_nombre || ' ' || f.cliente_ruc) like pat)
      and (p_estado is null or f.estado = p_estado) and (p_vendedor is null or f.vendedor_id = p_vendedor) and (p_cliente is null or f.cliente_id = p_cliente)
      and (p_desde is null or f.emitida_en >= app.dia(p_desde)) and (p_hasta is null or f.emitida_en < app.dia(p_hasta + 1))
      and (p_despues is null or (f.emitida_en, f.id) < ((p_despues ->> 'fecha')::timestamptz, (p_despues ->> 'id')::uuid))
    order by f.emitida_en desc, f.id desc limit n + 1) t;
  return jsonb_build_object('filas', case when jsonb_array_length(r) > n then r - n else r end,
    'siguiente', case when jsonb_array_length(r) > n then jsonb_build_object('fecha', r -> (n - 1) -> 'emitida_en', 'id', r -> (n - 1) -> 'id') end);
end $$;

create or replace function public.lista_movimientos(p_producto bigint default null, p_tipo public.tipo_movimiento default null, p_despues bigint default null, p_limite int default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare n int := app.tope(p_limite); r jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') into r from (
    select m.id, m.creado_en, m.tipo, m.cantidad, m.stock_despues, m.costo_unitario, m.motivo, m.producto_id, p.nombre producto, e.nombre empleado,
           coalesce(f.numero, c.factura) comprobante
    from public.movimientos_stock m join public.productos p on p.id = m.producto_id join public.empleados e on e.id = m.empleado_id
    left join public.devoluciones d on d.id = m.devolucion_id left join public.facturas f on f.id = coalesce(m.factura_id, d.factura_id) left join public.compras c on c.id = m.compra_id
    where (p_producto is null or m.producto_id = p_producto) and (p_tipo is null or m.tipo = p_tipo) and (p_despues is null or m.id < p_despues)
    order by m.id desc limit n + 1) t;
  return jsonb_build_object('filas', case when jsonb_array_length(r) > n then r - n else r end, 'siguiente', case when jsonb_array_length(r) > n then r -> (n - 1) -> 'id' end);
end $$;

create or replace function public.lista_actividad(p_empleado bigint default null, p_tabla text default null, p_despues bigint default null, p_limite int default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare n int := app.tope(p_limite); r jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') into r from (
    select a.id, a.creado_en, a.empleado_id, e.nombre empleado, a.accion, a.tabla, a.registro, a.monto, a.datos
    from public.actividad a left join public.empleados e on e.id = a.empleado_id
    where (p_empleado is null or a.empleado_id = p_empleado) and (p_tabla is null or a.tabla = p_tabla) and (p_despues is null or a.id < p_despues)
    order by a.id desc limit n + 1) t;
  return jsonb_build_object('filas', case when jsonb_array_length(r) > n then r - n else r end, 'siguiente', case when jsonb_array_length(r) > n then r -> (n - 1) -> 'id' end);
end $$;

-- ---------- Maestro con su detalle ----------
create or replace function public.ver_pedido(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object('cliente', (select to_jsonb(c) from public.clientes c where c.id = p.cliente_id),
    'vendedor', (select e.nombre from public.empleados e where e.id = p.vendedor_id), 'preparador', (select e.nombre from public.empleados e where e.id = p.preparador_id),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('producto', x.nombre, 'codigo', x.codigo, 'foto', x.foto, 'libre', x.stock - x.reservado) order by x.nombre, i.unidades), '[]')
              from public.pedido_items i join public.productos x on x.id = i.producto_id where i.pedido_id = p.id),
    'factura', (select jsonb_build_object('id', f.id, 'numero', f.numero, 'estado', f.estado) from public.facturas f where f.pedido_id = p.id and f.estado <> 'anulada'))
  from public.pedidos p where p.id = p_id
$$;

create or replace function public.ver_factura(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(f) || jsonb_build_object('vendedor', (select e.nombre from public.empleados e where e.id = f.vendedor_id), 'emitida_por_nombre', (select e.nombre from public.empleados e where e.id = f.emitida_por),
    'timbrado', (select to_jsonb(t) from public.timbrados t where t.id = f.timbrado_id),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]') from public.factura_items i where i.factura_id = f.id),
    'devoluciones', (select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('items', (select jsonb_agg(to_jsonb(k)) from public.devolucion_items k where k.devolucion_id = d.id)) order by d.id), '[]') from public.devoluciones d where d.factura_id = f.id),
    'pagos', (select coalesce(jsonb_agg(to_jsonb(g) order by g.id), '[]') from public.pagos g where g.factura_id = f.id))
  from public.facturas f where f.id = p_id
$$;

create or replace function public.ver_compra(p_id bigint) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object('proveedor', (select v.nombre from public.proveedores v where v.id = c.proveedor_id),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('producto', p.nombre, 'codigo', p.codigo) order by i.id), '[]') from public.compra_items i join public.productos p on p.id = i.producto_id where i.compra_id = c.id))
  from public.compras c where c.id = p_id
$$;

-- ---------- Informes del administrador (a otro rol le vuelven vacíos) ----------
create or replace function public.ventas_por_vendedor(p_desde date, p_hasta date)
returns table (vendedor_id bigint, vendedor text, facturas bigint, vendido bigint, ganancia bigint, comision bigint, parte numeric)
language sql stable security invoker set search_path = '' as $$
  with l as (
    select f.id, f.vendedor_id, (i.cantidad - i.devuelto) q, i.precio, c.costo * i.unidades costo, c.comision::numeric / i.cantidad com,
           case i.iva_pct when 10 then 11 when 5 then 21 end divisor
    from public.facturas f join public.factura_items i on i.factura_id = f.id join public.factura_item_costos c on c.factura_item_id = i.id
    where (select app.es_admin()) and f.estado <> 'anulada' and f.emitida_en >= app.dia(p_desde) and f.emitida_en < app.dia(p_hasta + 1)),
  s as (select l.vendedor_id, count(distinct l.id) n, sum(l.q * l.precio) v, sum(l.q * (l.precio - l.costo - coalesce((l.precio - l.costo) / l.divisor, 0) - l.com)) g, sum(l.q * l.com) c from l group by 1)
  select s.vendedor_id, coalesce(e.nombre, 'Venta en caja'), s.n, s.v::bigint, round(s.g)::bigint, round(s.c)::bigint, round(100 * s.v / nullif(sum(s.v) over (), 0), 1)
  from s left join public.empleados e on e.id = s.vendedor_id order by s.v desc
$$;

create or replace function public.productos_mas_vendidos(p_desde date, p_hasta date, p_limite int default 10)
returns table (puesto bigint, producto_id bigint, producto text, unidades bigint, vendido bigint, ganancia bigint)
language sql stable security invoker set search_path = '' as $$
  with s as (
    select i.producto_id, sum((i.cantidad - i.devuelto) * i.unidades) u, sum((i.cantidad - i.devuelto) * i.precio) v,
           sum((i.cantidad - i.devuelto) * (i.precio - c.costo * i.unidades - coalesce((i.precio - c.costo * i.unidades) / case i.iva_pct when 10 then 11 when 5 then 21 end, 0) - c.comision::numeric / i.cantidad)) g
    from public.facturas f join public.factura_items i on i.factura_id = f.id join public.factura_item_costos c on c.factura_item_id = i.id
    where (select app.es_admin()) and f.estado <> 'anulada' and f.emitida_en >= app.dia(p_desde) and f.emitida_en < app.dia(p_hasta + 1) group by 1)
  select rank() over (order by s.v desc), s.producto_id, p.nombre, s.u::bigint, s.v::bigint, round(s.g)::bigint
  from s join public.productos p on p.id = s.producto_id where s.u > 0 order by s.v desc, s.producto_id limit app.tope(p_limite)
$$;

create or replace function public.ventas_por_dia(p_desde date, p_hasta date) returns table (dia date, facturas bigint, vendido bigint, acumulado bigint)
language sql stable security invoker set search_path = '' as $$
  select d::date, count(distinct f.id), coalesce(sum((i.cantidad - i.devuelto) * i.precio), 0)::bigint, (sum(coalesce(sum((i.cantidad - i.devuelto) * i.precio), 0)) over (order by d))::bigint
  from generate_series(p_desde::timestamp, least(p_hasta, p_desde + 366)::timestamp, interval '1 day') d
  left join public.facturas f on f.emitida_en >= app.dia(d::date) and f.emitida_en < app.dia(d::date + 1) and f.estado <> 'anulada'
  left join public.factura_items i on i.factura_id = f.id
  where (select app.es_admin()) group by d order by d
$$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('lista_productos','lista_clientes','lista_pedidos','lista_facturas','lista_movimientos','lista_actividad','ver_pedido','ver_factura','ver_compra','ventas_por_vendedor','productos_mas_vendidos','ventas_por_dia') loop
    execute format('revoke execute on function %s from public, anon', f.s); execute format('grant execute on function %s to authenticated', f.s);
  end loop;
end $$;
