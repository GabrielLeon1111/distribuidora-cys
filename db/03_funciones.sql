-- =====================================================================
-- Distribuidora CyS · 03 · Funciones del servidor
-- La lógica vive en "app" (privado). Al final se crea en "public" una puerta
-- por función, que es lo que llama la aplicación.
-- El servidor pone precios, totales, números y quién lo hizo: la app no los manda.
-- =====================================================================

-- ---------- Ayudas internas ----------
create or replace function app.entrar(variadic p_roles public.rol_empleado[]) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare v_rol public.rol_empleado := app.mi_rol();
begin
  if v_rol is null or not (v_rol = any (p_roles)) then raise exception 'NO_AUTORIZADO'; end if;
  return app.mi_id();
end $$;

create or replace function app.mi_caja() returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select c.id into v from public.cajas c where c.cajero_id = app.mi_id() and c.cerrada_en is null for update;
  if v is null then raise exception 'PRIMERO_ABRI_LA_CAJA'; end if;
  return v;
end $$;

create or replace function app.efectivo_en(p_caja bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select c.monto_inicial
    + coalesce((select sum(p.monto) from public.pagos p where p.caja_id = c.id and p.metodo = 'efectivo' and p.deshecho_en is null), 0)
    - coalesce((select sum(r.monto) from public.caja_retiros r where r.caja_id = c.id), 0)
    - coalesce((select sum(d.monto) from public.devoluciones d where d.caja_id = c.id), 0)
  from public.cajas c where c.id = p_caja
$$;

create or replace function app.credito_usado(p_factura uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(-sum(c.monto), 0)::bigint from public.creditos_cliente c where c.factura_id = p_factura
$$;

create or replace function app.pendiente(p_factura uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select case when f.estado <> 'por_cobrar' then 0 else f.total
    - app.credito_usado(f.id)
    - coalesce((select sum(d.monto) from public.devoluciones d where d.factura_id = f.id and d.destino = 'descuento_deuda'), 0)
    - coalesce((select sum(p.monto) from public.pagos p where p.factura_id = f.id and p.deshecho_en is null), 0) end::bigint
  from public.facturas f where f.id = p_factura
$$;

-- Usa el crédito a favor del cliente, hasta el tope pedido
create or replace function app.usar_credito(p_cliente uuid, p_factura uuid, p_tope bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  perform 1 from public.clientes c where c.id = p_cliente for update;
  select least(coalesce(sum(c.monto), 0), p_tope) into v from public.creditos_cliente c where c.cliente_id = p_cliente;
  if v <= 0 then return 0; end if;
  insert into public.creditos_cliente (cliente_id, monto, factura_id) values (p_cliente, -v, p_factura);
  return v;
end $$;

-- Emite la factura: número, IVA, costo, comisión y salida de stock
-- p_lineas: [{producto_id, forma_nombre, unidades, cantidad, precio, detalle}]
create or replace function app.emitir(p_id uuid, p_pedido uuid, p_caja bigint, p_cliente uuid, p_nombre text, p_ruc text,
                                      p_vendedor bigint, p_quien bigint, p_lineas jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_tim public.timbrados; v_total bigint; v_5 bigint; v_10 bigint; v_falta text; l record; v_item bigint;
begin
  perform 1 from public.productos p
    where p.id in (select (x ->> 'producto_id')::bigint from jsonb_array_elements(p_lineas) x) order by p.id for update;
  select string_agg(p.nombre, ', ') into v_falta
  from (select (x ->> 'producto_id')::bigint pid, sum((x ->> 'cantidad')::bigint * (x ->> 'unidades')::bigint) u
        from jsonb_array_elements(p_lineas) x group by 1) n
  join public.productos p on p.id = n.pid where n.u > p.stock - p.reservado;
  if v_falta is not null then raise exception 'STOCK_INSUFICIENTE' using detail = v_falta; end if;

  select sum(s), coalesce(round(sum(s) filter (where p.iva_pct = 5) / 21.0), 0), coalesce(round(sum(s) filter (where p.iva_pct = 10) / 11.0), 0)
    into v_total, v_5, v_10
  from (select (x ->> 'producto_id')::bigint pid, (x ->> 'cantidad')::bigint * (x ->> 'precio')::bigint s from jsonb_array_elements(p_lineas) x) t
  join public.productos p on p.id = t.pid;

  select * into v_tim from public.timbrados t
  where t.activo and t.siguiente <= t.hasta and t.vence_el >= (now() at time zone 'America/Asuncion')::date
  order by t.id limit 1 for update;
  if v_tim.id is null then raise exception 'NO_HAY_TIMBRADO_VIGENTE'; end if;
  update public.timbrados t set siguiente = t.siguiente + 1 where t.id = v_tim.id;

  insert into public.facturas (id, timbrado_id, correlativo, numero, pedido_id, caja_id, cliente_id, cliente_nombre, cliente_ruc,
                               vendedor_id, emitida_por, estado, total, iva_5, iva_10, pagada_en)
  values (p_id, v_tim.id, v_tim.siguiente, v_tim.establecimiento || '-' || v_tim.punto || '-' || lpad(v_tim.siguiente::text, 7, '0'),
          p_pedido, p_caja, p_cliente, p_nombre, p_ruc, p_vendedor, p_quien,
          case when p_caja is null then 'por_cobrar' else 'pagada' end::public.estado_factura, v_total, v_5, v_10,
          case when p_caja is not null then now() end);

  for l in select p.id pid, p.nombre, p.iva_pct, x ->> 'forma_nombre' forma, (x ->> 'unidades')::int un, (x ->> 'cantidad')::int cant,
                  (x ->> 'precio')::bigint precio, x ->> 'detalle' detalle, c.costo_promedio, c.comision_pct
           from jsonb_array_elements(p_lineas) with ordinality j(x, n)
           join public.productos p on p.id = (x ->> 'producto_id')::bigint
           join public.producto_costos c on c.producto_id = p.id order by j.n
  loop
    insert into public.factura_items (factura_id, producto_id, descripcion, forma_nombre, unidades, cantidad, precio, iva_pct, detalle)
    values (p_id, l.pid, l.nombre, l.forma, l.un, l.cant, l.precio, l.iva_pct, l.detalle) returning id into v_item;
    -- costo: por unidad suelta. comisión: de toda la línea (la venta en caja no paga comisión)
    insert into public.factura_item_costos (factura_item_id, costo, comision)
    values (v_item, l.costo_promedio, case when p_vendedor is null then 0 else l.cant * round(l.precio * l.comision_pct / 100) end);
    insert into public.movimientos_stock (producto_id, tipo, cantidad, costo_unitario, factura_id, empleado_id)
    values (l.pid, 'venta', -l.cant * l.un, l.costo_promedio, p_id, p_quien);
  end loop;
  return v_total;
end $$;

-- El subtotal lo calcula la base y todavía está vacío en este punto: no se compara
create or replace function app.cuidar_factura_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - array['devuelto','subtotal']) is distinct from (to_jsonb(old) - array['devuelto','subtotal']) or new.devuelto < old.devuelto then
    raise exception 'LA_FACTURA_EMITIDA_NO_SE_CAMBIA';
  end if;
  return new;
end $$;

-- ---------- Vendedor ----------
-- El id lo pone el teléfono: si se manda dos veces, no se duplica
create or replace function app.guardar_pedido(p_id uuid, p_cliente uuid, p_levantado timestamptz, p_items jsonb, p_nota text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('vendedor'); v public.pedidos; v_lineas jsonb; v_malas int; v_cant int;
begin
  if p_id is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 300 then
    raise exception 'EL_PEDIDO_ESTA_VACIO';
  end if;
  if not exists (select 1 from public.clientes c where c.id = p_cliente and c.activo and (c.vendedor_id = v_yo or c.vendedor_id is null)) then
    raise exception 'CLIENTE_NO_DISPONIBLE';
  end if;
  insert into public.pedidos (id, cliente_id, vendedor_id, nota, levantado_en)
  values (p_id, p_cliente, v_yo, nullif(trim(p_nota), ''), least(coalesce(p_levantado, now()), now())) on conflict (id) do nothing;
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.vendedor_id <> v_yo then raise exception 'NO_AUTORIZADO'; end if;
  -- ya lo tomó el preparador: no se cambia y se avisa
  if v.estado <> 'enviado' then return jsonb_build_object('guardado', false, 'numero', v.numero, 'estado', v.estado); end if;

  if exists (select 1 from jsonb_to_recordset(p_items) x(producto_id bigint, forma_id bigint) group by x.producto_id, x.forma_id having count(*) > 1) then
    raise exception 'PRODUCTO_REPETIDO';
  end if;
  -- el precio lo pone el servidor; lo que ya estaba en el pedido conserva el suyo
  select jsonb_agg(jsonb_build_object('producto_id', x.producto_id, 'forma_id', x.forma_id, 'cantidad', x.cantidad, 'detalle', nullif(trim(x.detalle), ''),
           'forma_nombre', case when a.id is not null then a.forma_nombre else f.nombre end,
           'unidades', case when a.id is not null then a.unidades when x.forma_id is null then 1 else f.unidades end,
           'precio', case when a.id is not null then a.precio when x.forma_id is null then p.precio_venta else f.precio end)),
         count(*) filter (where a.id is null and (p.id is null or not p.activo or (x.forma_id is not null and f.id is null))),
         count(*) filter (where x.cantidad is null or x.cantidad not between 1 and 100000)
    into v_lineas, v_malas, v_cant
  from jsonb_to_recordset(p_items) x(producto_id bigint, forma_id bigint, cantidad int, detalle text)
  left join public.productos p on p.id = x.producto_id
  left join public.producto_formas f on f.id = x.forma_id and f.producto_id = x.producto_id and f.activo
  left join public.pedido_items a on a.pedido_id = p_id and a.producto_id = x.producto_id and a.forma_id is not distinct from x.forma_id;
  if v_malas > 0 then raise exception 'PRODUCTO_NO_DISPONIBLE'; end if;
  if v_cant > 0 then raise exception 'CANTIDAD_NO_VALIDA'; end if;

  delete from public.pedido_items i where i.pedido_id = p_id;
  insert into public.pedido_items (pedido_id, producto_id, forma_id, forma_nombre, unidades, cantidad, precio, detalle)
  select p_id, x.producto_id, x.forma_id, x.forma_nombre, x.unidades, x.cantidad, x.precio, x.detalle
  from jsonb_to_recordset(v_lineas) x(producto_id bigint, forma_id bigint, forma_nombre text, unidades int, cantidad int, precio bigint, detalle text);
  update public.pedidos p set cliente_id = p_cliente, nota = nullif(trim(p_nota), '') where p.id = p_id;
  return jsonb_build_object('guardado', true, 'numero', v.numero, 'estado', v.estado,
    'total', (select sum(i.cantidad * i.precio) from public.pedido_items i where i.pedido_id = p_id));
end $$;

-- Aparta (1) o suelta (-1) lo preparado de un pedido
create or replace function app.apartar(p_pedido uuid, p_signo int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.productos p where p.id in (select i.producto_id from public.pedido_items i where i.pedido_id = p_pedido) order by p.id for update;
  update public.productos p set reservado = p.reservado + p_signo * n.u
  from (select i.producto_id, sum(i.cantidad_preparada * i.unidades)::int u from public.pedido_items i
        where i.pedido_id = p_pedido and i.cantidad_preparada > 0 group by 1) n where p.id = n.producto_id;
end $$;

create or replace function app.cancelar_pedido(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('vendedor', 'administrador'); v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.id is null or (not app.es_admin() and v.vendedor_id <> v_yo) then raise exception 'PEDIDO_NO_ENCONTRADO'; end if;
  if v.estado = 'cancelado' then return; end if;
  if v.estado in ('facturado', 'no_cumplido') or (v.estado <> 'enviado' and not app.es_admin()) then raise exception 'EL_PEDIDO_YA_SE_ESTA_PREPARANDO'; end if;
  perform app.apartar(p_id, -1);
  update public.pedido_items i set cantidad_preparada = null, motivo = null where i.pedido_id = p_id;
  update public.pedidos p set estado = 'cancelado', confirmado_en = null where p.id = p_id;
end $$;

-- Lo que ganó y lo que va a ganar. El vendedor ve hasta tres meses atrás
create or replace function app.mi_comision(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('vendedor'); v_modo public.momento_comision; v_d timestamptz; v_h timestamptz;
begin
  if not app.puede('ver_comision') then raise exception 'NO_AUTORIZADO'; end if;
  select n.comision_se_gana into v_modo from public.negocio n;
  v_d := greatest(p_desde::timestamp at time zone 'America/Asuncion', app.desde_cuando());
  v_h := (p_hasta + 1)::timestamp at time zone 'America/Asuncion';
  return jsonb_build_object(
    'ganada', coalesce((select sum(c.comision / i.cantidad * (i.cantidad - i.devuelto)) from public.facturas f
       join public.factura_items i on i.factura_id = f.id join public.factura_item_costos c on c.factura_item_id = i.id
       where f.vendedor_id = v_yo and case v_modo when 'al_cobrar' then f.estado in ('pagada','devuelta') and f.pagada_en >= v_d and f.pagada_en < v_h
                                                  else f.estado <> 'anulada' and f.emitida_en >= v_d and f.emitida_en < v_h end), 0),
    'por_cobrar', case when v_modo = 'al_cobrar' then coalesce((select sum(c.comision / i.cantidad * (i.cantidad - i.devuelto)) from public.facturas f
       join public.factura_items i on i.factura_id = f.id join public.factura_item_costos c on c.factura_item_id = i.id
       where f.vendedor_id = v_yo and f.estado = 'por_cobrar'), 0) else 0 end,
    'en_pedidos', coalesce((select sum(coalesce(i.cantidad_preparada, i.cantidad) * round(i.precio * c.comision_pct / 100)) from public.pedidos p
       join public.pedido_items i on i.pedido_id = p.id join public.producto_costos c on c.producto_id = i.producto_id
       where p.vendedor_id = v_yo and p.estado in ('enviado','preparando','preparado')), 0));
end $$;

-- ---------- Preparador ----------
create or replace function app.empezar_pedido(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('preparador', 'administrador'); v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.id is null then raise exception 'PEDIDO_NO_ENCONTRADO'; end if;
  if v.estado = 'preparando' then
    if v.preparador_id = v_yo then return; end if;
    -- solo se toma el de otro si es el administrador o si esa persona ya no trabaja
    if not app.es_admin() and exists (select 1 from public.empleados e where e.id = v.preparador_id and e.estado = 'activo') then
      raise exception 'LO_PREPARA_OTRO';
    end if;
  elsif v.estado <> 'enviado' then raise exception 'EL_PEDIDO_YA_NO_SE_PREPARA';
  end if;
  update public.pedidos p set estado = 'preparando', preparador_id = v_yo where p.id = p_id;
end $$;

create or replace function app.pedido_en_preparacion(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.id is null then raise exception 'PEDIDO_NO_ENCONTRADO'; end if;
  if v.estado <> 'preparando' then raise exception 'EL_PEDIDO_NO_SE_ESTA_PREPARANDO'; end if;
  if v.preparador_id <> app.mi_id() then raise exception 'LO_PREPARA_OTRO'; end if;
end $$;

-- p_cantidad: lo que se juntó. Vacío = todavía sin marcar
create or replace function app.preparar_linea(p_item uuid, p_cantidad int, p_motivo public.motivo_faltante default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('preparador', 'administrador'); v public.pedido_items; v_mas int; v_libre int;
begin
  select * into v from public.pedido_items i where i.id = p_item;
  if v.id is null then raise exception 'PEDIDO_NO_ENCONTRADO'; end if;
  perform app.pedido_en_preparacion(v.pedido_id);
  select * into v from public.pedido_items i where i.id = p_item;
  if p_cantidad not between 0 and v.cantidad then raise exception 'CANTIDAD_NO_VALIDA'; end if;
  v_mas := (coalesce(p_cantidad, 0) - coalesce(v.cantidad_preparada, 0)) * v.unidades;
  select p.stock - p.reservado into v_libre from public.productos p where p.id = v.producto_id for update;
  if v_mas > v_libre then
    raise exception 'STOCK_INSUFICIENTE' using detail = (v_libre / v.unidades + coalesce(v.cantidad_preparada, 0))::text;
  end if;
  update public.productos p set reservado = p.reservado + v_mas where p.id = v.producto_id and v_mas <> 0;
  update public.pedido_items i set cantidad_preparada = p_cantidad, motivo = case when p_cantidad < v.cantidad then p_motivo end where i.id = p_item;
end $$;

create or replace function app.confirmar_pedido(p_id uuid) returns public.estado_pedido
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('preparador', 'administrador'); v_estado public.estado_pedido;
begin
  perform app.pedido_en_preparacion(p_id);
  if exists (select 1 from public.pedido_items i where i.pedido_id = p_id and i.cantidad_preparada is null) then raise exception 'FALTAN_PRODUCTOS_POR_MARCAR'; end if;
  if exists (select 1 from public.pedido_items i where i.pedido_id = p_id and i.cantidad_preparada < i.cantidad and i.motivo is null) then raise exception 'FALTA_EL_MOTIVO'; end if;
  v_estado := case when exists (select 1 from public.pedido_items i where i.pedido_id = p_id and i.cantidad_preparada > 0) then 'preparado' else 'no_cumplido' end;
  update public.pedidos p set estado = v_estado, confirmado_en = now() where p.id = p_id;
  return v_estado;
end $$;

-- ---------- Facturación de pedidos ----------
create or replace function app.devolver_a_preparacion(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.estado is distinct from 'preparado' then raise exception 'EL_PEDIDO_NO_ESTA_PARA_FACTURAR'; end if;
  update public.pedidos p set estado = 'preparando', confirmado_en = null where p.id = p_id;
end $$;

create or replace function app.facturar_pedido(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v public.pedidos; c public.clientes; v_f uuid := gen_random_uuid(); v_total bigint; v_usado bigint; v_lineas jsonb;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.estado is distinct from 'preparado' then raise exception 'EL_PEDIDO_NO_ESTA_PARA_FACTURAR'; end if;
  select * into c from public.clientes x where x.id = v.cliente_id;
  select jsonb_agg(jsonb_build_object('producto_id', i.producto_id, 'forma_nombre', i.forma_nombre, 'unidades', i.unidades,
           'cantidad', i.cantidad_preparada, 'precio', i.precio, 'detalle', i.detalle) order by p.nombre)
    into v_lineas from public.pedido_items i join public.productos p on p.id = i.producto_id where i.pedido_id = p_id and i.cantidad_preparada > 0;
  perform app.apartar(p_id, -1);
  v_total := app.emitir(v_f, p_id, null, c.id, coalesce(c.razon_social, c.nombre), coalesce(c.ruc, '44444401-7'), v.vendedor_id, v_yo, v_lineas);
  v_usado := app.usar_credito(c.id, v_f, v_total);
  if v_usado = v_total then update public.facturas f set estado = 'pagada', pagada_en = now() where f.id = v_f; end if;
  update public.pedidos p set estado = 'facturado' where p.id = p_id;
  return (select jsonb_build_object('factura_id', f.id, 'numero', f.numero, 'total', f.total, 'credito_usado', v_usado, 'pendiente', f.total - v_usado) from public.facturas f where f.id = v_f);
end $$;

-- ---------- Caja ----------
create or replace function app.abrir_caja(p_monto bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v bigint;
begin
  if p_monto is null or p_monto <= 0 then raise exception 'ESCRIBI_EL_MONTO_INICIAL'; end if;
  insert into public.cajas (cajero_id, monto_inicial) values (v_yo, p_monto) on conflict (cajero_id) where cerrada_en is null do nothing returning id into v;
  if v is null then raise exception 'YA_TENES_UNA_CAJA_ABIERTA'; end if;
  return v;
end $$;

-- Cierre ciego: al cajero no se le devuelve lo esperado ni la diferencia
create or replace function app.cerrar_caja(p_contado bigint, p_caja bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v public.cajas; v_esp bigint;
begin
  if p_contado is null or p_contado < 0 then raise exception 'CONTA_EL_EFECTIVO'; end if;
  if p_caja is not null and not app.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_caja is null then p_caja := app.mi_caja(); end if;
  select * into v from public.cajas c where c.id = p_caja and c.cerrada_en is null for update;
  if v.id is null then raise exception 'PRIMERO_ABRI_LA_CAJA'; end if;
  v_esp := app.efectivo_en(v.id);
  update public.cajas c set cerrada_en = now(), efectivo_contado = p_contado where c.id = v.id;
  insert into public.caja_resultados (caja_id, efectivo_esperado, diferencia, transferencias, tarjetas)
  select v.id, v_esp, p_contado - v_esp, coalesce(sum(p.monto) filter (where p.metodo = 'transferencia'), 0),
         coalesce(sum(p.monto) filter (where p.metodo in ('tarjeta_debito', 'tarjeta_credito')), 0)
  from public.pagos p where p.caja_id = v.id and p.deshecho_en is null;
end $$;

create or replace function app.retirar_dinero(p_monto bigint, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v_caja bigint; v_max bigint;
begin
  if not app.puede('retirar_dinero') then raise exception 'NO_AUTORIZADO'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'ESCRIBI_EL_MONTO'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_EL_MOTIVO'; end if;
  select n.retiro_maximo into v_max from public.negocio n;
  if p_monto > v_max and not app.es_admin() then raise exception 'RETIRO_MUY_GRANDE' using detail = v_max::text; end if;
  v_caja := app.mi_caja();
  if p_monto > app.efectivo_en(v_caja) then raise exception 'NO_HAY_SUFICIENTE_EFECTIVO'; end if;
  insert into public.caja_retiros (caja_id, monto, motivo, empleado_id) values (v_caja, p_monto, trim(p_motivo), v_yo);
end $$;

-- p_items: [{producto_id, forma_id, cantidad}]   p_pagos: [{metodo, monto}] sin vuelto, suma exacta
-- p_total: lo que se vio en pantalla; si un precio cambió recién, se avisa y no se cobra
create or replace function app.vender_en_caja(p_id uuid, p_items jsonb, p_pagos jsonb, p_total bigint, p_cliente uuid default null,
                                              p_nombre text default null, p_ruc text default null, p_usar_credito boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v_caja bigint; c public.clientes; v_lineas jsonb; v_malas int; v_total bigint; v_usado bigint := 0; v_pag bigint;
begin
  v_caja := app.mi_caja();
  if p_id is null then raise exception 'FALTA_EL_ID'; end if;
  if exists (select 1 from public.facturas f where f.id = p_id) then   -- el mismo cobro enviado dos veces
    return (select jsonb_build_object('factura_id', f.id, 'numero', f.numero, 'total', f.total, 'repetida', true) from public.facturas f where f.id = p_id and f.emitida_por = v_yo);
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 300 then raise exception 'NO_HAY_PRODUCTOS'; end if;
  if p_cliente is not null then
    select * into c from public.clientes x where x.id = p_cliente and x.activo;
    if c.id is null then raise exception 'CLIENTE_NO_DISPONIBLE'; end if;
  end if;
  select jsonb_agg(jsonb_build_object('producto_id', x.producto_id, 'forma_nombre', f.nombre, 'unidades', coalesce(f.unidades, 1), 'cantidad', x.cantidad,
                                      'precio', coalesce(f.precio, p.precio_venta)) order by x.n),
         count(*) filter (where p.id is null or not p.activo or (x.forma_id is not null and f.id is null) or x.cantidad is null or x.cantidad not between 1 and 100000)
    into v_lineas, v_malas
  from (select (j ->> 'producto_id')::bigint producto_id, (j ->> 'forma_id')::bigint forma_id, (j ->> 'cantidad')::int cantidad, n
        from jsonb_array_elements(p_items) with ordinality e(j, n)) x
  left join public.productos p on p.id = x.producto_id
  left join public.producto_formas f on f.id = x.forma_id and f.producto_id = x.producto_id and f.activo;
  if v_malas > 0 then raise exception 'PRODUCTO_NO_DISPONIBLE'; end if;

  v_total := app.emitir(p_id, null, v_caja, c.id, coalesce(c.razon_social, c.nombre, nullif(trim(p_nombre), ''), 'Consumidor final'),
                        coalesce(c.ruc, nullif(trim(p_ruc), ''), '44444401-7'), null, v_yo, v_lineas);
  if v_total is distinct from p_total then raise exception 'CAMBIO_UN_PRECIO' using detail = v_total::text; end if;
  if p_usar_credito and c.id is not null then v_usado := app.usar_credito(c.id, p_id, v_total); end if;
  if exists (select 1 from jsonb_to_recordset(coalesce(p_pagos, '[]')) x(metodo public.metodo_pago, monto bigint)
             where x.metodo is null or x.metodo = 'credito_a_favor' or x.monto is null or x.monto <= 0) then raise exception 'PAGO_NO_VALIDO'; end if;
  insert into public.pagos (factura_id, caja_id, metodo, monto, recibido_por)
  select p_id, v_caja, x.metodo, x.monto, v_yo from jsonb_to_recordset(coalesce(p_pagos, '[]')) x(metodo public.metodo_pago, monto bigint);
  select coalesce(sum(p.monto), 0) into v_pag from public.pagos p where p.factura_id = p_id;
  if v_pag <> v_total - v_usado then raise exception 'EL_PAGO_NO_COINCIDE' using detail = (v_total - v_usado)::text; end if;
  return (select jsonb_build_object('factura_id', f.id, 'numero', f.numero, 'total', f.total, 'credito_usado', v_usado) from public.facturas f where f.id = p_id);
end $$;

-- ---------- Cobros de lo entregado ----------
create or replace function app.por_cobrar() returns table (factura_id uuid, numero text, pedido_id uuid, cliente text, vendedor_id bigint, emitida_en timestamptz, total bigint, pendiente bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador', 'vendedor'); v_rol public.rol_empleado := app.mi_rol();
begin
  return query select f.id, f.numero, f.pedido_id, f.cliente_nombre, f.vendedor_id, f.emitida_en, f.total, app.pendiente(f.id)
  from public.facturas f where f.estado = 'por_cobrar' and (v_rol <> 'vendedor' or f.vendedor_id = v_yo) order by f.emitida_en;
end $$;

-- p_cobros: [{factura_id, metodo}]. Siempre se cobra todo lo pendiente
create or replace function app.recibir_cobros(p_cobros jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v_caja bigint; x record; v_estado public.estado_factura; v_m bigint; v_t bigint := 0; v_n int := 0; v_ef bigint := 0;
begin
  v_caja := app.mi_caja();
  for x in select * from jsonb_to_recordset(p_cobros) j(factura_id uuid, metodo public.metodo_pago) order by j.factura_id loop
    if x.metodo is null or x.metodo not in ('efectivo', 'transferencia') then raise exception 'PAGO_NO_VALIDO'; end if;
    select f.estado into v_estado from public.facturas f where f.id = x.factura_id for update;
    if v_estado is distinct from 'por_cobrar' then raise exception 'ESA_FACTURA_YA_NO_SE_COBRA'; end if;
    v_m := app.pendiente(x.factura_id);
    insert into public.pagos (factura_id, caja_id, metodo, monto, recibido_por) values (x.factura_id, v_caja, x.metodo, v_m, v_yo);
    update public.facturas f set estado = 'pagada', pagada_en = now() where f.id = x.factura_id;
    v_n := v_n + 1; v_t := v_t + v_m; if x.metodo = 'efectivo' then v_ef := v_ef + v_m; end if;
  end loop;
  if v_n = 0 then raise exception 'ELEGI_UNA_FACTURA'; end if;
  return jsonb_build_object('facturas', v_n, 'total', v_t, 'efectivo', v_ef);
end $$;

create or replace function app.deshacer_cobro(p_factura uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v_caja bigint; f public.facturas; p public.pagos;
begin
  v_caja := app.mi_caja();
  select * into f from public.facturas x where x.id = p_factura for update;
  if f.pedido_id is null or f.estado <> 'pagada' then raise exception 'ESE_COBRO_NO_SE_PUEDE_DESHACER'; end if;
  select * into p from public.pagos x where x.factura_id = p_factura and x.deshecho_en is null;
  if p.id is null or p.caja_id <> v_caja then raise exception 'SOLO_SE_DESHACE_CON_LA_MISMA_CAJA_ABIERTA'; end if;
  if exists (select 1 from public.devoluciones d where d.factura_id = p_factura and d.destino <> 'descuento_deuda') then raise exception 'YA_TIENE_UNA_DEVOLUCION'; end if;
  if p.metodo = 'efectivo' and p.monto > app.efectivo_en(v_caja) then raise exception 'NO_HAY_SUFICIENTE_EFECTIVO'; end if;
  update public.pagos x set deshecho_en = now(), deshecho_por = v_yo where x.id = p.id;
  update public.facturas x set estado = 'por_cobrar', pagada_en = null where x.id = p_factura;
end $$;

-- ---------- Anular y devolver ----------
create or replace function app.anular_factura(p_factura uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); f public.facturas; v_caja bigint; v_us bigint; v_ef bigint;
begin
  if not app.puede('anular_factura') then raise exception 'NO_AUTORIZADO'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_EL_MOTIVO'; end if;
  -- siempre se bloquea en el mismo orden: caja o pedido, y después la factura
  if exists (select 1 from public.facturas x where x.id = p_factura and x.caja_id is not null) then v_caja := app.mi_caja();
  else perform 1 from public.pedidos p where p.id = (select x.pedido_id from public.facturas x where x.id = p_factura) for update; end if;
  select * into f from public.facturas x where x.id = p_factura for update;
  if f.id is null or f.estado not in ('por_cobrar', 'pagada') then raise exception 'ESA_FACTURA_NO_SE_PUEDE_ANULAR'; end if;
  if exists (select 1 from public.devoluciones d where d.factura_id = f.id) then raise exception 'YA_TIENE_UNA_DEVOLUCION'; end if;
  if f.caja_id is not null then
    if f.caja_id <> v_caja then raise exception 'SOLO_SE_ANULA_CON_LA_MISMA_CAJA_ABIERTA'; end if;
    select coalesce(sum(p.monto), 0) into v_ef from public.pagos p where p.factura_id = f.id and p.metodo = 'efectivo';
    if v_ef > app.efectivo_en(v_caja) then raise exception 'NO_HAY_SUFICIENTE_EFECTIVO'; end if;
    update public.pagos p set deshecho_en = now(), deshecho_por = v_yo where p.factura_id = f.id and p.deshecho_en is null;
  elsif exists (select 1 from public.pagos p where p.factura_id = f.id and p.deshecho_en is null) then raise exception 'PRIMERO_DESHACE_EL_COBRO';
  end if;
  v_us := app.credito_usado(f.id);
  if v_us > 0 then insert into public.creditos_cliente (cliente_id, monto, factura_id) values (f.cliente_id, v_us, f.id); end if;
  insert into public.movimientos_stock (producto_id, tipo, cantidad, motivo, factura_id, empleado_id)
  select i.producto_id, 'anulacion', i.cantidad * i.unidades, trim(p_motivo), f.id, v_yo from public.factura_items i where i.factura_id = f.id order by i.producto_id;
  update public.facturas x set estado = 'anulada', anulada_en = now(), anulada_por = v_yo, anulada_motivo = trim(p_motivo) where x.id = f.id;
  if f.pedido_id is not null then   -- el pedido vuelve a la lista por facturar, con lo suyo apartado
    perform app.apartar(f.pedido_id, 1);
    update public.pedidos p set estado = 'preparado' where p.id = f.pedido_id;
  end if;
end $$;

-- p_items: [{factura_item_id, cantidad}]. Lo impago siempre se descuenta de la deuda
create or replace function app.registrar_devolucion(p_factura uuid, p_items jsonb, p_motivo text, p_destino public.destino_devolucion default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); f public.facturas; v_caja bigint; v_monto bigint; v_n int; v_ok int; v_dest public.destino_devolucion := p_destino; v_id bigint; v_neto bigint; v_us bigint; v_todo boolean;
begin
  if not app.puede('registrar_devolucion') then raise exception 'NO_AUTORIZADO'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_EL_MOTIVO'; end if;
  if p_destino = 'efectivo' then v_caja := app.mi_caja(); end if;
  select * into f from public.facturas x where x.id = p_factura for update;
  if f.id is null or f.estado not in ('por_cobrar', 'pagada')
     or (f.estado = 'pagada' and f.emitida_en < app.desde_cuando() and not app.es_admin()) then raise exception 'ESA_FACTURA_NO_TIENE_NADA_PARA_DEVOLVER'; end if;
  if f.estado = 'por_cobrar' then v_dest := 'descuento_deuda'; v_caja := null;
  elsif v_dest is null or v_dest = 'descuento_deuda' then raise exception 'ELEGI_CREDITO_O_DINERO';
  elsif v_dest = 'credito_a_favor' and f.cliente_id is null then raise exception 'SIN_CLIENTE_SOLO_SE_DEVUELVE_DINERO';
  end if;
  select count(*), count(i.id), sum(x.cantidad * i.precio), count(distinct x.factura_item_id) = count(*) into v_n, v_ok, v_monto, v_todo
  from jsonb_to_recordset(p_items) x(factura_item_id bigint, cantidad int)
  left join public.factura_items i on i.id = x.factura_item_id and i.factura_id = f.id and x.cantidad between 1 and i.cantidad - i.devuelto;
  if v_n = 0 or v_ok <> v_n or not v_todo then raise exception 'CANTIDAD_NO_VALIDA'; end if;
  if v_dest = 'efectivo' and v_monto > app.efectivo_en(v_caja) then raise exception 'NO_HAY_SUFICIENTE_EFECTIVO'; end if;

  insert into public.devoluciones (factura_id, motivo, destino, monto, caja_id, empleado_id)
  values (f.id, trim(p_motivo), v_dest, v_monto, v_caja, v_yo) returning id into v_id;
  insert into public.devolucion_items (devolucion_id, factura_item_id, cantidad)
  select v_id, x.factura_item_id, x.cantidad from jsonb_to_recordset(p_items) x(factura_item_id bigint, cantidad int);
  update public.factura_items i set devuelto = i.devuelto + d.cantidad from public.devolucion_items d where d.devolucion_id = v_id and i.id = d.factura_item_id;
  insert into public.movimientos_stock (producto_id, tipo, cantidad, motivo, devolucion_id, empleado_id)
  select i.producto_id, 'devolucion', d.cantidad * i.unidades, trim(p_motivo), v_id, v_yo
  from public.devolucion_items d join public.factura_items i on i.id = d.factura_item_id where d.devolucion_id = v_id order by i.producto_id;

  select bool_and(i.devuelto = i.cantidad), sum((i.cantidad - i.devuelto) * i.precio) into v_todo, v_neto from public.factura_items i where i.factura_id = f.id;
  if v_dest = 'credito_a_favor' then
    insert into public.creditos_cliente (cliente_id, monto, devolucion_id) values (f.cliente_id, v_monto, v_id);
  elsif v_dest = 'descuento_deuda' then   -- si había usado más crédito de lo que ahora debe, se le repone
    v_us := app.credito_usado(f.id) - v_neto;
    if v_us > 0 then insert into public.creditos_cliente (cliente_id, monto, factura_id) values (f.cliente_id, v_us, f.id); end if;
  end if;
  if v_todo then update public.facturas x set estado = 'devuelta' where x.id = f.id;
  elsif f.estado = 'por_cobrar' and app.pendiente(f.id) = 0 then update public.facturas x set estado = 'pagada', pagada_en = now() where x.id = f.id;
  end if;
  return jsonb_build_object('devolucion_id', v_id, 'monto', v_monto, 'destino', v_dest, 'pendiente', app.pendiente(f.id));
end $$;

-- ---------- Administrador ----------
-- p_items: [{producto_id, forma_id, cantidad, costo}]: el costo es de la forma elegida (unidad, docena, caja)
create or replace function app.registrar_compra(p_proveedor bigint, p_factura text, p_fecha date, p_items jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); v_id bigint; v_n int; v_ok int; v_total bigint;
begin
  if coalesce(trim(p_factura), '') = '' then raise exception 'FALTA_EL_NUMERO_DE_FACTURA'; end if;
  if p_fecha is null or p_fecha > (now() at time zone 'America/Asuncion')::date then raise exception 'FECHA_NO_VALIDA'; end if;
  select count(*), count(p.id) filter (where x.cantidad between 1 and 1000000 and x.costo > 0 and (x.forma_id is null or f.id is not null)), sum(x.cantidad * x.costo)
    into v_n, v_ok, v_total
  from jsonb_to_recordset(p_items) x(producto_id bigint, forma_id bigint, cantidad int, costo bigint)
  left join public.productos p on p.id = x.producto_id left join public.producto_formas f on f.id = x.forma_id and f.producto_id = p.id;
  if v_n = 0 or v_ok <> v_n then raise exception 'REVISA_LOS_PRODUCTOS'; end if;
  insert into public.compras (proveedor_id, factura, fecha, total, cargada_por) values (p_proveedor, trim(p_factura), p_fecha, v_total, v_yo)
  on conflict (proveedor_id, factura) do nothing returning id into v_id;
  if v_id is null then raise exception 'ESA_FACTURA_YA_ESTA_CARGADA'; end if;
  insert into public.compra_items (compra_id, producto_id, cantidad, costo_unitario)
  select v_id, x.producto_id, x.cantidad * coalesce(f.unidades, 1), round(x.costo::numeric / coalesce(f.unidades, 1), 2)
  from jsonb_to_recordset(p_items) x(producto_id bigint, forma_id bigint, cantidad int, costo bigint) left join public.producto_formas f on f.id = x.forma_id;
  insert into public.movimientos_stock (producto_id, tipo, cantidad, costo_unitario, compra_id, empleado_id)
  select i.producto_id, 'compra', i.cantidad, i.costo_unitario, v_id, v_yo from public.compra_items i where i.compra_id = v_id order by i.producto_id;
  return v_id;
end $$;

-- ajuste: p_cantidad es lo contado. averiado / devolucion_proveedor: lo que sale. inicial: lo que entra, con su costo
create or replace function app.mover_stock(p_producto bigint, p_tipo public.tipo_movimiento, p_cantidad int, p_motivo text default null, p_costo numeric default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); p public.productos; v int;
begin
  select * into p from public.productos x where x.id = p_producto for update;
  if p.id is null then raise exception 'PRODUCTO_NO_DISPONIBLE'; end if;
  if p_tipo is null or p_tipo not in ('ajuste', 'averiado', 'devolucion_proveedor', 'inicial') or p_cantidad is null or p_cantidad < 0 or (p_cantidad = 0 and p_tipo <> 'ajuste') then raise exception 'CANTIDAD_NO_VALIDA'; end if;
  if p_tipo <> 'inicial' and coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_EL_MOTIVO'; end if;
  if p_tipo = 'inicial' and coalesce(p_costo, 0) <= 0 then raise exception 'FALTA_EL_COSTO'; end if;
  v := case p_tipo when 'ajuste' then p_cantidad - p.stock when 'inicial' then p_cantidad else -p_cantidad end;
  if v = 0 then return p.stock; end if;
  if p.stock + v < p.reservado then raise exception 'HAY_PRODUCTOS_APARTADOS_PARA_PEDIDOS' using detail = p.reservado::text; end if;
  insert into public.movimientos_stock (producto_id, tipo, cantidad, costo_unitario, motivo, empleado_id)
  values (p.id, p_tipo, v, case when p_tipo = 'inicial' then p_costo end, nullif(trim(p_motivo), ''), v_yo);
  return p.stock + v;
end $$;

create or replace function app.revisar_caja(p_caja bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador');
begin update public.caja_resultados r set revisado_por = v_yo, revisado_en = now() where r.caja_id = p_caja and r.revisado_en is null; end $$;

-- Un retiro de caja puede ser gasto (se descuenta de la ganancia) o no
create or replace function app.clasificar_retiro(p_retiro bigint, p_es_gasto boolean, p_tipo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); r public.caja_retiros;
begin
  update public.caja_retiros x set es_gasto = p_es_gasto where x.id = p_retiro returning * into r;
  if r.id is null or p_es_gasto is null then raise exception 'RETIRO_NO_ENCONTRADO'; end if;
  delete from public.gastos g where g.retiro_id = p_retiro;
  if p_es_gasto then
    if coalesce(trim(p_tipo), '') = '' then raise exception 'EN_QUE_SE_GASTO'; end if;
    insert into public.gastos (tipo, detalle, monto, fecha, retiro_id, cargado_por)
    values (trim(p_tipo), r.motivo, r.monto, (r.creado_en at time zone 'America/Asuncion')::date, r.id, v_yo);
  end if;
end $$;

create or replace function app.pasar_clientes(p_de bigint, p_a bigint default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); v int;
begin
  if p_a is not null and not exists (select 1 from public.empleados e where e.id = p_a and e.id <> p_de and e.rol = 'vendedor' and e.estado = 'activo') then raise exception 'ELEGI_UN_VENDEDOR'; end if;
  update public.clientes c set vendedor_id = p_a where c.vendedor_id = p_de; get diagnostics v = row_count; return v;
end $$;

create or replace function app.ganancias(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); v jsonb; v_g bigint;
begin
  select coalesce(sum(g.monto), 0) into v_g from public.gastos g where g.fecha between p_desde and p_hasta;
  -- ganancia real de cada producto: venta - costo - IVA sobre esa diferencia - comisión
  select jsonb_build_object('facturas', count(distinct t.id), 'vendido', coalesce(sum(t.q * t.precio), 0)::bigint, 'costo', coalesce(round(sum(t.q * t.costo)), 0)::bigint,
    'iva', coalesce(round(sum(t.q * t.iva)), 0)::bigint, 'comision', coalesce(round(sum(t.q * t.com)), 0)::bigint,
    'ganancia_ventas', coalesce(round(sum(t.q * (t.precio - t.costo - t.iva - t.com))), 0)::bigint, 'gastos', v_g,
    'ganancia_limpia', coalesce(round(sum(t.q * (t.precio - t.costo - t.iva - t.com))), 0)::bigint - v_g) into v
  from (select f.id, i.cantidad - i.devuelto q, i.precio, c.costo * i.unidades costo, c.comision::numeric / i.cantidad com,
               case i.iva_pct when 10 then (i.precio - c.costo * i.unidades) / 11 when 5 then (i.precio - c.costo * i.unidades) / 21 else 0 end iva
        from public.facturas f join public.factura_items i on i.factura_id = f.id join public.factura_item_costos c on c.factura_item_id = i.id
        where f.estado <> 'anulada' and f.emitida_en >= p_desde::timestamp at time zone 'America/Asuncion'
          and f.emitida_en < (p_hasta + 1)::timestamp at time zone 'America/Asuncion') t;
  return v;
end $$;

-- Nadie se bloquea, elimina ni cambia de rol a sí mismo
create or replace function app.cuidar_mi_cuenta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id = app.mi_id() and (new.rol <> old.rol or new.estado <> old.estado) then raise exception 'NO_PODES_CAMBIAR_TU_PROPIA_CUENTA'; end if;
  return new;
end $$;
drop trigger if exists empleados_a_mi_cuenta on public.empleados;
create trigger empleados_a_mi_cuenta before update on public.empleados for each row execute function app.cuidar_mi_cuenta();

-- ---------- Puertas para la aplicación ----------
revoke execute on all functions in schema app from public, anon;
do $$
declare f record; v_nom text;
begin
  for f in select p.oid, p.proname, pg_get_function_arguments(p.oid) args, pg_get_function_result(p.oid) res, p.proretset, p.provolatile,
                  (select string_agg(quote_ident(n), ', ' order by o) from unnest(p.proargnames) with ordinality u(n, o) where o <= p.pronargs) nombres
           from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in
             ('guardar_pedido','cancelar_pedido','mi_comision','empezar_pedido','preparar_linea','confirmar_pedido','devolver_a_preparacion','facturar_pedido',
              'abrir_caja','cerrar_caja','retirar_dinero','vender_en_caja','por_cobrar','recibir_cobros','deshacer_cobro','anular_factura','registrar_devolucion',
              'registrar_compra','mover_stock','revisar_caja','clasificar_retiro','pasar_clientes','ganancias')
  loop
    execute format('create or replace function public.%I(%s) returns %s language sql %s security invoker set search_path = '''' as $f$ select %s app.%I(%s) $f$',
      f.proname, f.args, f.res, case f.provolatile when 's' then 'stable' else 'volatile' end, case when f.proretset then '* from' else '' end, f.proname, coalesce(f.nombres, ''));
    execute format('grant execute on function %s to authenticated', f.oid::regprocedure);
    select p.oid::regprocedure::text into v_nom from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f.proname;
    execute format('revoke execute on function %s from public, anon', v_nom);
    execute format('grant execute on function %s to authenticated', v_nom);
  end loop;
end $$;
