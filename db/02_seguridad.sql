-- =====================================================================
-- Distribuidora CyS · 02 · Seguridad y roles
-- Regla general: todo cerrado; se abre solo lo que cada rol necesita.
-- El rol se lee de la tabla en cada consulta: bloquear a alguien es inmediato.
-- =====================================================================

-- ---------- Quién soy ----------
create or replace function app.mi_id() returns bigint
language sql stable security definer set search_path = '' as $$
  select e.id from public.empleados e
  where e.usuario_id = (select auth.uid()) and e.estado = 'activo'
$$;

create or replace function app.mi_rol() returns public.rol_empleado
language sql stable security definer set search_path = '' as $$
  select e.rol from public.empleados e
  where e.usuario_id = (select auth.uid()) and e.estado = 'activo'
    and (e.rol <> 'administrador'
         or not (select n.codigo_para_admin from public.negocio n)
         or coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2')
$$;

create or replace function app.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.mi_rol() = 'administrador', false)
$$;

-- El permiso es de su rol y no se lo quitaron
create or replace function app.puede(p_permiso text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.es_admin() or exists (
    select 1 from public.permisos p
    where p.codigo = p_permiso and p.rol = app.mi_rol()
      and not exists (select 1 from public.permisos_quitados q
                      where q.empleado_id = app.mi_id() and q.permiso = p.codigo))
$$;

-- Tope del historial para todos menos el administrador
create or replace function app.desde_cuando() returns timestamptz
language sql stable set search_path = '' as $$
  select (date_trunc('day', now() at time zone 'America/Asuncion') - interval '3 months') at time zone 'America/Asuncion'
$$;

-- ---------- Reglas automáticas ----------
create or replace function app.poner_fecha() returns trigger
language plpgsql set search_path = '' as $$
begin new.actualizado_en := now(); return new; end $$;
create trigger productos_fecha before update on public.productos for each row execute function app.poner_fecha();
create trigger clientes_fecha  before update on public.clientes  for each row execute function app.poner_fecha();
create trigger pedidos_fecha   before update on public.pedidos   for each row execute function app.poner_fecha();

-- Cada producto nace con su fila de costos
create or replace function app.crear_costos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin insert into public.producto_costos (producto_id) values (new.id); return null; end $$;
create trigger productos_costos after insert on public.productos for each row execute function app.crear_costos();

-- El movimiento cambia el stock y, si es compra, el costo promedio ponderado
create or replace function app.aplicar_movimiento() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_antes integer;
begin
  select p.stock into strict v_antes from public.productos p where p.id = new.producto_id for update;
  new.stock_despues := v_antes + new.cantidad;
  if new.stock_despues < 0 then
    raise exception 'STOCK_INSUFICIENTE' using errcode = 'P0001', detail = format('Hay %s', v_antes);
  end if;
  if new.tipo in ('compra','inicial') then
    update public.producto_costos c set
      costo_promedio = round((v_antes * c.costo_promedio + new.cantidad * new.costo_unitario) / new.stock_despues, 2),
      ultimo_costo   = new.costo_unitario
    where c.producto_id = new.producto_id;
  end if;
  perform set_config('app.movimiento', 'si', true);
  update public.productos p set stock = new.stock_despues where p.id = new.producto_id;
  perform set_config('app.movimiento', '', true);
  return new;
end $$;
create trigger movimientos_aplicar before insert on public.movimientos_stock for each row execute function app.aplicar_movimiento();

-- Nadie toca el stock a mano, ni siquiera con la clave del servidor
create or replace function app.cuidar_stock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.stock <> 0 or new.reservado <> 0 then raise exception 'EL_STOCK_SE_CARGA_CON_UN_MOVIMIENTO'; end if;
  elsif new.stock is distinct from old.stock and coalesce(current_setting('app.movimiento', true), '') <> 'si' then
    raise exception 'EL_STOCK_SOLO_CAMBIA_CON_UN_MOVIMIENTO';
  end if;
  return new;
end $$;
create trigger productos_cuidar_stock before insert or update on public.productos for each row execute function app.cuidar_stock();

-- Lo que ya pasó no se borra ni se reescribe
create or replace function app.no_se_puede() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'NO_SE_PUEDE_%', case tg_op when 'DELETE' then 'BORRAR' else 'CAMBIAR' end; end $$;
do $$ declare t text; begin
  foreach t in array array['empleados','clientes','productos','pedidos','facturas','factura_items','factura_item_costos','pagos','cajas',
    'caja_resultados','caja_retiros','devoluciones','devolucion_items','creditos_cliente','movimientos_stock','compras','compra_items','actividad'] loop
    execute format('create trigger %I before delete on public.%I for each row execute function app.no_se_puede()', t||'_no_borrar', t);
  end loop;
  foreach t in array array['movimientos_stock','actividad','factura_item_costos','devoluciones','devolucion_items','creditos_cliente','compras','compra_items'] loop
    execute format('create trigger %I before update on public.%I for each row execute function app.no_se_puede()', t||'_no_cambiar', t);
  end loop;
end $$;

-- De una factura emitida solo cambia si se cobró, se devolvió o se anuló
create or replace function app.cuidar_factura() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - array['estado','pagada_en','anulada_en','anulada_por','anulada_motivo'])
     is distinct from (to_jsonb(old) - array['estado','pagada_en','anulada_en','anulada_por','anulada_motivo']) then
    raise exception 'LA_FACTURA_EMITIDA_NO_SE_CAMBIA';
  end if;
  if old.estado = 'anulada' then raise exception 'LA_FACTURA_YA_ESTA_ANULADA'; end if;
  return new;
end $$;
create trigger facturas_cuidar before update on public.facturas for each row execute function app.cuidar_factura();

create or replace function app.cuidar_factura_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'devuelto') is distinct from (to_jsonb(old) - 'devuelto') then raise exception 'LA_FACTURA_EMITIDA_NO_SE_CAMBIA'; end if;
  return new;
end $$;
create trigger factura_items_cuidar before update on public.factura_items for each row execute function app.cuidar_factura_item();

-- El sistema nunca queda sin administrador, y no se elimina a quien tiene cosas pendientes
create or replace function app.cuidar_empleado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.rol = 'administrador' and old.estado = 'activo' and (new.rol <> 'administrador' or new.estado <> 'activo') then
    perform pg_advisory_xact_lock(hashtext('cys_administradores'));
    if not exists (select 1 from public.empleados e where e.id <> old.id and e.rol = 'administrador' and e.estado = 'activo') then
      raise exception 'TIENE_QUE_QUEDAR_UN_ADMINISTRADOR';
    end if;
  end if;
  if (new.estado = 'eliminado' and old.estado <> 'eliminado') or new.rol <> old.rol then
    if exists (select 1 from public.cajas c where c.cajero_id = old.id and c.cerrada_en is null) then raise exception 'TIENE_LA_CAJA_ABIERTA'; end if;
    if exists (select 1 from public.facturas f where f.vendedor_id = old.id and f.estado = 'por_cobrar') then raise exception 'TIENE_FACTURAS_POR_COBRAR'; end if;
    if exists (select 1 from public.pedidos p where p.vendedor_id = old.id and p.estado in ('enviado','preparando','preparado')) then raise exception 'TIENE_PEDIDOS_SIN_FACTURAR'; end if;
    if exists (select 1 from public.clientes c where c.vendedor_id = old.id and c.activo) then raise exception 'TIENE_CLIENTES_A_SU_NOMBRE'; end if;
  end if;
  return new;
end $$;
create trigger empleados_cuidar before update on public.empleados for each row execute function app.cuidar_empleado();

-- Para exigir el código, el administrador ya tiene que haber entrado con uno (si no, queda afuera)
create or replace function app.cuidar_negocio() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.codigo_para_admin and not old.codigo_para_admin
     and coalesce((select auth.jwt()) ->> 'aal', 'aal1') <> 'aal2' then raise exception 'PRIMERO_ENTRA_CON_EL_CODIGO'; end if;
  return new;
end $$;
create trigger negocio_cuidar before update on public.negocio for each row execute function app.cuidar_negocio();

-- Registro automático de cambios sensibles
create or replace function app.registrar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
        d jsonb; r jsonb := coalesce(n, a);
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k.key, jsonb_build_object('antes', a -> k.key, 'despues', k.value)) into d
    from jsonb_each(n) k
    where k.value is distinct from a -> k.key and k.key not in ('stock','reservado','actualizado_en','costo_promedio','ultimo_costo');
    if d is null then return null; end if;
  else d := r; end if;
  insert into public.actividad (empleado_id, accion, tabla, registro, monto, datos)
  values (app.mi_id(), case tg_op when 'INSERT' then 'alta' when 'UPDATE' then 'cambio' else 'baja' end, tg_table_name,
          coalesce(r ->> 'id', r ->> 'producto_id', r ->> 'empleado_id'), (r ->> 'monto')::bigint, d);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['productos','producto_costos','producto_formas','empleados','empleado_datos','permisos_quitados','negocio','clientes','gastos','timbrados','caja_retiros','devoluciones'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app.registrar()', t||'_registrar', t);
  end loop;
  -- de cajas y facturas interesa lo que cambia: cierre, cobro, anulación
  execute 'create trigger cajas_registrar after insert or update on public.cajas for each row execute function app.registrar()';
  execute 'create trigger facturas_registrar after update on public.facturas for each row execute function app.registrar()';
end $$;

-- ---------- Cerrar todo ----------
revoke all on schema app from public, anon;
grant usage on schema app to authenticated;
revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.mi_id(), app.mi_rol(), app.es_admin(), app.puede(text), app.desde_cuando() to authenticated;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema app revoke execute on functions from public;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- La clave del servidor (para crear y eliminar cuentas) nunca va en la app
grant usage on schema app to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

-- ---------- Leer: qué filas ve cada rol ----------
grant select on all tables in schema public to authenticated;

-- Todo el personal activo
create policy leer on public.negocio         for select to authenticated using ((select app.mi_rol()) is not null);
create policy leer on public.empleados       for select to authenticated using ((select app.mi_rol()) is not null);
create policy leer on public.permisos        for select to authenticated using ((select app.mi_rol()) is not null);
create policy leer on public.categorias      for select to authenticated using ((select app.mi_rol()) is not null);
create policy leer on public.productos       for select to authenticated using ((select app.mi_rol()) is not null);
create policy leer on public.producto_formas for select to authenticated using ((select app.mi_rol()) is not null);

-- Lo propio, o todo si es administrador
create policy leer on public.empleado_datos    for select to authenticated using (empleado_id = (select app.mi_id()) or (select app.es_admin()));
create policy leer on public.permisos_quitados for select to authenticated using (empleado_id = (select app.mi_id()) or (select app.es_admin()));

-- Solo administrador: costos, comisiones, ganancias, diferencias de caja, gastos y actividad
do $$ declare t text; begin
  foreach t in array array['producto_costos','factura_item_costos','caja_resultados','pagos','proveedores','compras','compra_items',
                           'movimientos_stock','gastos','actividad','timbrados'] loop
    execute format('create policy leer on public.%I for select to authenticated using ((select app.es_admin()))', t);
  end loop;
end $$;

create policy leer on public.clientes for select to authenticated using (
  (select app.es_admin())
  or (activo and (select app.mi_rol()) in ('cajero','preparador'))
  or (activo and (select app.mi_rol()) = 'vendedor' and (vendedor_id = (select app.mi_id()) or vendedor_id is null)));

create policy leer on public.pedidos for select to authenticated using (
  (select app.es_admin())
  or ((select app.mi_rol()) = 'vendedor' and vendedor_id = (select app.mi_id())
      and (recibido_en >= (select app.desde_cuando()) or estado in ('enviado','preparando','preparado')))
  or ((select app.mi_rol()) = 'preparador' and estado in ('enviado','preparando','preparado'))
  or ((select app.mi_rol()) = 'cajero' and (estado = 'preparado' or (estado = 'facturado' and recibido_en >= (select app.desde_cuando())))));
create policy leer on public.pedido_items for select to authenticated using (
  exists (select 1 from public.pedidos p where p.id = pedido_id));            -- hereda lo que se ve del pedido

create policy leer on public.facturas for select to authenticated using (
  (select app.es_admin())
  or ((emitida_en >= (select app.desde_cuando()) or estado = 'por_cobrar')     -- lo que falta cobrar se ve siempre
      and ((select app.mi_rol()) = 'cajero'
           or ((select app.mi_rol()) = 'vendedor' and vendedor_id = (select app.mi_id())))));
create policy leer on public.factura_items for select to authenticated using (
  exists (select 1 from public.facturas f where f.id = factura_id));

create policy leer on public.cajas for select to authenticated using (
  (select app.es_admin()) or ((select app.mi_rol()) = 'cajero' and cajero_id = (select app.mi_id())));
create policy leer on public.caja_retiros for select to authenticated using (
  exists (select 1 from public.cajas c where c.id = caja_id));
create policy leer on public.devoluciones for select to authenticated using (
  (select app.es_admin()) or ((select app.mi_rol()) = 'cajero' and creada_en >= (select app.desde_cuando())));
create policy leer on public.devolucion_items for select to authenticated using (
  exists (select 1 from public.devoluciones d where d.id = devolucion_id));
create policy leer on public.creditos_cliente for select to authenticated using (
  (select app.mi_rol()) in ('administrador','cajero'));

-- ---------- Escribir: solo los datos simples ----------
-- Pedidos, facturas, pagos, caja, compras y stock NO se escriben directo:
-- van por funciones del servidor (archivo 03), que calculan precios y totales.
do $$ declare t text; begin
  foreach t in array array['categorias','proveedores','producto_formas','gastos','timbrados','empleado_datos','empleados','productos','clientes'] loop
    execute format('create policy admin_crear on public.%I for insert to authenticated with check ((select app.es_admin()))', t);
    execute format('create policy admin_cambiar on public.%I for update to authenticated using ((select app.es_admin())) with check ((select app.es_admin()))', t);
  end loop;
end $$;
create policy admin_cambiar on public.negocio         for update to authenticated using ((select app.es_admin())) with check ((select app.es_admin()));
create policy admin_cambiar on public.producto_costos for update to authenticated using ((select app.es_admin())) with check ((select app.es_admin()));
create policy admin_crear   on public.permisos_quitados for insert to authenticated with check ((select app.es_admin()));
create policy admin_borrar  on public.permisos_quitados for delete to authenticated using ((select app.es_admin()));
create policy admin_borrar  on public.gastos            for delete to authenticated using ((select app.es_admin()));

-- Cliente nuevo: el vendedor, a su nombre y si tiene permiso; el cajero, sin vendedor
create policy personal_crear on public.clientes for insert to authenticated with check (
  activo and creado_por = (select app.mi_id())
  and (((select app.mi_rol()) = 'vendedor' and vendedor_id = (select app.mi_id()) and (select app.puede('crear_cliente')))
       or ((select app.mi_rol()) = 'cajero' and vendedor_id is null)));

-- Columnas: ni el administrador puede escribir stock, reservado ni costo a mano
grant insert (nombre), update (nombre) on public.categorias to authenticated;
grant insert (nombre, ruc, telefono), update (nombre, ruc, telefono, activo) on public.proveedores to authenticated;
grant insert (producto_id, nombre, unidades, precio), update (nombre, unidades, precio, activo) on public.producto_formas to authenticated;
grant insert (tipo, detalle, monto, fecha, todos_los_meses, cargado_por), update (tipo, detalle, monto, fecha, todos_los_meses), delete on public.gastos to authenticated;
grant insert, update (vence_el, hasta, activo) on public.timbrados to authenticated;
grant insert (empleado_id, usuario, telefono), update (usuario, telefono) on public.empleado_datos to authenticated;
grant insert (nombre, rol), update (nombre, rol, estado) on public.empleados to authenticated;
grant insert (codigo, codigo_barras, nombre, marca, categoria_id, unidad, iva_pct, precio_venta, stock_minimo, foto),
      update (codigo, codigo_barras, nombre, marca, categoria_id, unidad, iva_pct, precio_venta, stock_minimo, foto, activo) on public.productos to authenticated;
grant insert (id, nombre, razon_social, ruc, direccion, telefono, como_llegar, vendedor_id, creado_por),
      update (nombre, razon_social, ruc, direccion, telefono, como_llegar, vendedor_id, activo) on public.clientes to authenticated;
grant update (nombre, ruc, direccion, telefono, comision_se_gana, caja_pausa_minutos, retiro_maximo, codigo_para_admin) on public.negocio to authenticated;
grant update (comision_pct) on public.producto_costos to authenticated;
grant insert, delete on public.permisos_quitados to authenticated;

-- ---------- Fotos de productos ----------
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('productos','productos', true, 2097152, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
    execute $p$create policy cys_fotos_leer on storage.objects for select to authenticated using (bucket_id = 'productos' and (select app.es_admin()))$p$;
    execute $p$create policy cys_fotos_subir on storage.objects for insert to authenticated with check (bucket_id = 'productos' and (select app.es_admin()))$p$;
    execute $p$create policy cys_fotos_cambiar on storage.objects for update to authenticated using (bucket_id = 'productos' and (select app.es_admin())) with check (bucket_id = 'productos' and (select app.es_admin()))$p$;
    execute $p$create policy cys_fotos_borrar on storage.objects for delete to authenticated using (bucket_id = 'productos' and (select app.es_admin()))$p$;
  end if;
end $$;
