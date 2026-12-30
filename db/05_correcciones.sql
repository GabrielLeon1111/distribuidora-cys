-- =====================================================================
-- Distribuidora CyS · 05 · Correcciones acordadas con el cliente
-- Se carga después de 01-04. No edita los anteriores: los reemplaza o los suma.
--  1. El cajero ve los cobros de las facturas que puede ver.
--  2. El vendedor edita los datos de sus clientes.
--  3. Un pedido devuelto a preparación queda libre para cualquier preparador.
--  4. Gastos: solo el administrador, a su nombre, y el mes que pasó queda cerrado.
--  5. Retiros: quién se lleva la plata, y el comprobante para imprimir y firmar.
--  6. El cajero cancela pedidos con motivo; lo apartado vuelve al stock libre.
--  7. Clientes: quién lo creó lo pone el servidor; mismo nombre sin RUC pide dirección.
-- =====================================================================

-- ---------- 1. El cajero ve los cobros ----------
-- Hereda lo que el cajero ve de la factura: tres meses y lo impago siempre
create policy leer_cajero on public.pagos for select to authenticated using (
  (select app.mi_rol()) = 'cajero' and exists (select 1 from public.facturas f where f.id = factura_id));

-- ---------- 2. El vendedor edita sus clientes ----------
-- Solo los que están a su nombre; no los pasa a otro ni los da de baja
create policy vendedor_cambiar on public.clientes for update to authenticated
  using ((select app.mi_rol()) = 'vendedor' and vendedor_id = (select app.mi_id()) and activo)
  with check ((select app.mi_rol()) = 'vendedor' and vendedor_id = (select app.mi_id()) and activo);

-- ---------- 3. Pedido devuelto a preparación: lo toma cualquiera ----------
create or replace function app.devolver_a_preparacion(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.estado is distinct from 'preparado' then raise exception 'EL_PEDIDO_NO_ESTA_PARA_FACTURAR'; end if;
  -- lo ya marcado queda apartado; el próximo que lo empiece sigue desde ahí
  update public.pedidos p set estado = 'preparando', confirmado_en = null, preparador_id = null where p.id = p_id;
end $$;

-- Sin dueño hay que empezarlo primero (así queda a nombre de quien lo termina)
create or replace function app.pedido_en_preparacion(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.id is null then raise exception 'PEDIDO_NO_ENCONTRADO'; end if;
  if v.estado <> 'preparando' then raise exception 'EL_PEDIDO_NO_SE_ESTA_PREPARANDO'; end if;
  if v.preparador_id is null then raise exception 'PRIMERO_EMPEZA_EL_PEDIDO'; end if;
  if v.preparador_id <> app.mi_id() then raise exception 'LO_PREPARA_OTRO'; end if;
end $$;

-- ---------- 4. Gastos ----------
-- La app ya no manda quién lo cargó
revoke insert on public.gastos from authenticated;
grant insert (tipo, detalle, monto, fecha, todos_los_meses) on public.gastos to authenticated;

create or replace function app.mes_actual() returns date
language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'America/Asuncion')::date
$$;

-- Lo del mes que ya pasó no se carga, no se cambia ni se borra.
-- Excepción: clasificar por primera vez un retiro de caja (lo controla clasificar_retiro).
create or replace function app.cuidar_gasto() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_mes date := app.mes_actual(); v_func boolean := coalesce(current_setting('app.clasificando', true), '') = 'si';
begin
  if tg_op = 'INSERT' then
    new.cargado_por := coalesce(app.mi_id(), new.cargado_por);
    if new.fecha < v_mes and not v_func then raise exception 'ESE_MES_YA_ESTA_CERRADO'; end if;
    return new;
  end if;
  if old.fecha < v_mes and not v_func then raise exception 'ESE_MES_YA_ESTA_CERRADO'; end if;
  if tg_op = 'UPDATE' then
    if new.fecha < v_mes then raise exception 'ESE_MES_YA_ESTA_CERRADO'; end if;
    new.cargado_por := old.cargado_por;
    return new;
  end if;
  return old;
end $$;
create trigger gastos_cuidar before insert or update or delete on public.gastos for each row execute function app.cuidar_gasto();

create or replace function app.clasificar_retiro(p_retiro bigint, p_es_gasto boolean, p_tipo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); r public.caja_retiros;
begin
  select * into r from public.caja_retiros x where x.id = p_retiro for update;
  if r.id is null or p_es_gasto is null then raise exception 'RETIRO_NO_ENCONTRADO'; end if;
  -- ya clasificado y de un mes cerrado: no se reclasifica
  if r.es_gasto is not null and (r.creado_en at time zone 'America/Asuncion')::date < app.mes_actual() then
    raise exception 'ESE_MES_YA_ESTA_CERRADO';
  end if;
  if p_es_gasto and coalesce(trim(p_tipo), '') = '' then raise exception 'EN_QUE_SE_GASTO'; end if;
  perform set_config('app.clasificando', 'si', true);
  update public.caja_retiros x set es_gasto = p_es_gasto where x.id = p_retiro;
  delete from public.gastos g where g.retiro_id = p_retiro;
  if p_es_gasto then
    insert into public.gastos (tipo, detalle, monto, fecha, retiro_id, cargado_por)
    values (trim(p_tipo), r.motivo, r.monto, (r.creado_en at time zone 'America/Asuncion')::date, r.id, v_yo);
  end if;
  perform set_config('app.clasificando', '', true);
end $$;

-- ---------- 5. Retiros con comprobante ----------
alter table public.caja_retiros add column entregado_a text
  check (entregado_a is null or length(trim(entregado_a)) between 2 and 60);
comment on column public.caja_retiros.entregado_a is 'Quién se lleva la plata (puede no ser empleado). empleado_id es el cajero que la entrega.';

drop function public.retirar_dinero(bigint, text);
drop function app.retirar_dinero(bigint, text);
create function app.retirar_dinero(p_monto bigint, p_motivo text, p_entregado_a text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'administrador'); v_caja bigint; v_max bigint; v_id bigint;
begin
  if not app.puede('retirar_dinero') then raise exception 'NO_AUTORIZADO'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'ESCRIBI_EL_MONTO'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_EL_MOTIVO'; end if;
  if length(trim(coalesce(p_entregado_a, ''))) < 2 then raise exception 'FALTA_QUIEN_LO_LLEVA'; end if;
  select n.retiro_maximo into v_max from public.negocio n;
  if p_monto > v_max and not app.es_admin() then raise exception 'RETIRO_MUY_GRANDE' using detail = v_max::text; end if;
  v_caja := app.mi_caja();
  if p_monto > app.efectivo_en(v_caja) then raise exception 'NO_HAY_SUFICIENTE_EFECTIVO'; end if;
  insert into public.caja_retiros (caja_id, monto, motivo, empleado_id, entregado_a)
  values (v_caja, p_monto, trim(p_motivo), v_yo, trim(p_entregado_a)) returning id into v_id;
  return v_id;
end $$;

-- Datos del comprobante (se puede volver a imprimir). Ve el cajero de esa caja y el administrador
create or replace function public.ver_retiro(p_id bigint) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare r jsonb;
begin
  select jsonb_build_object('id', x.id, 'caja_id', x.caja_id, 'monto', x.monto, 'fecha', x.creado_en, 'motivo', x.motivo,
           'cajero', e.nombre, 'entregado_a', x.entregado_a, 'negocio', n.nombre, 'ruc', n.ruc)
    into r
  from public.caja_retiros x join public.cajas c on c.id = x.caja_id
  join public.empleados e on e.id = x.empleado_id cross join public.negocio n
  where x.id = p_id;
  if r is null then raise exception 'RETIRO_NO_ENCONTRADO'; end if;
  return r;
end $$;

-- ---------- 6. Cancelar pedido con motivo ----------
alter table public.pedidos
  add column cancelado_motivo text check (length(cancelado_motivo) <= 200),
  add column cancelado_por bigint references public.empleados(id),
  add column cancelado_en timestamptz;
create index pedidos_cancelado_por_ix on public.pedidos (cancelado_por);

-- Vendedor: el suyo, mientras nadie lo empezó. Cajero y administrador: cualquiera sin facturar, con motivo
drop function public.cancelar_pedido(uuid);
drop function app.cancelar_pedido(uuid);
create function app.cancelar_pedido(p_id uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('vendedor', 'cajero', 'administrador'); v_rol public.rol_empleado := app.mi_rol(); v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.id is null or (v_rol = 'vendedor' and v.vendedor_id <> v_yo) then raise exception 'PEDIDO_NO_ENCONTRADO'; end if;
  if v.estado = 'cancelado' then return; end if;
  if v.estado in ('facturado', 'no_cumplido') then raise exception 'EL_PEDIDO_YA_NO_SE_CANCELA'; end if;
  if v_rol = 'vendedor' and v.estado <> 'enviado' then raise exception 'EL_PEDIDO_YA_SE_ESTA_PREPARANDO'; end if;
  if v_rol <> 'vendedor' and coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_EL_MOTIVO'; end if;
  perform app.apartar(p_id, -1);    -- lo apartado vuelve a estar libre
  update public.pedido_items i set cantidad_preparada = null, motivo = null where i.pedido_id = p_id;
  update public.pedidos p set estado = 'cancelado', confirmado_en = null,
         cancelado_motivo = nullif(trim(p_motivo), ''), cancelado_por = v_yo, cancelado_en = now() where p.id = p_id;
end $$;

-- ---------- 7. Clientes ----------
revoke insert on public.clientes from authenticated;
grant insert (id, nombre, razon_social, ruc, direccion, telefono, como_llegar, vendedor_id) on public.clientes to authenticated;
create index clientes_nombre_sin_ruc_ix on public.clientes (lower(trim(nombre))) where ruc is null and activo;

-- El RUC ya no se repite (clientes_ruc_uq). Dos con el mismo nombre y sin RUC se distinguen por la dirección
create or replace function app.cuidar_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.creado_por := coalesce(app.mi_id(), new.creado_por);
  else new.creado_por := old.creado_por; end if;
  if new.activo and new.ruc is null and (tg_op = 'INSERT' or new.nombre is distinct from old.nombre or old.ruc is not null
       or new.direccion is distinct from old.direccion or not old.activo) then
    perform pg_advisory_xact_lock(hashtext('cys_cliente_' || lower(trim(new.nombre))));
    if exists (select 1 from public.clientes c where c.id <> new.id and c.activo and c.ruc is null
               and lower(trim(c.nombre)) = lower(trim(new.nombre))) then
      if coalesce(trim(new.direccion), '') = '' then raise exception 'NOMBRE_REPETIDO_FALTA_LA_DIRECCION'; end if;
      if exists (select 1 from public.clientes c where c.id <> new.id and c.activo and c.ruc is null
                 and lower(trim(c.nombre)) = lower(trim(new.nombre)) and lower(trim(coalesce(c.direccion, ''))) = lower(trim(new.direccion))) then
        raise exception 'YA_HAY_UN_CLIENTE_IGUAL';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger clientes_cuidar before insert or update on public.clientes for each row execute function app.cuidar_cliente();

-- ---------- Puertas para la aplicación ----------
create function public.retirar_dinero(p_monto bigint, p_motivo text, p_entregado_a text) returns bigint
language sql volatile security invoker set search_path = '' as $f$ select app.retirar_dinero(p_monto, p_motivo, p_entregado_a) $f$;
create function public.cancelar_pedido(p_id uuid, p_motivo text default null) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.cancelar_pedido(p_id, p_motivo) $f$;

revoke execute on function app.retirar_dinero(bigint, text, text), app.cancelar_pedido(uuid, text), app.mes_actual(),
  public.retirar_dinero(bigint, text, text), public.cancelar_pedido(uuid, text), public.ver_retiro(bigint) from public, anon;
grant execute on function app.retirar_dinero(bigint, text, text), app.cancelar_pedido(uuid, text),
  public.retirar_dinero(bigint, text, text), public.cancelar_pedido(uuid, text), public.ver_retiro(bigint) to authenticated;
