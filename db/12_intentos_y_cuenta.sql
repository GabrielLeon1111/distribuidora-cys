-- =====================================================================
-- Distribuidora CyS · 12 · Intentos para entrar, código para recuperar y "mi cuenta"
--  · Cinco contraseñas mal seguidas para un mismo usuario: se espera 15 minutos
--    (cuenta también para usuarios que no existen: no se puede averiguar cuáles hay).
--  · Recuperar la contraseña con el código de 6 números que manda Supabase:
--    vence a los 5 minutos y al quinto código mal se anula (hay que pedir otro).
--  · mi_cuenta(): quién soy, mi rol y mis permisos, para armar el menú.
--    Las pantallas solo esconden; el servidor es el que no deja (db/02 y db/03).
-- Las tablas son privadas (schema app): solo la Edge Function "cuentas"
-- las usa, por las funciones de abajo, con la clave de servicio.
-- =====================================================================

create table app.intentos (
  clave      text primary key check (length(clave) <= 200),   -- 'entrar:usuario' o 'codigo:correo'
  fallos     int not null default 0,
  desde      timestamptz not null default now(),   -- primer fallo de la racha, o cuando se mandó el código
  hasta      timestamptz                            -- bloqueado hasta (entrar) o anulado (codigo: -infinity)
);
alter table app.intentos enable row level security;   -- sin políticas: nadie de afuera la lee
revoke all on app.intentos from public, anon, authenticated;
grant select, insert, update, delete on app.intentos to service_role;

-- ---------- Entrar ----------
-- ¿Puede probar? Devuelve null si sí, o hasta cuándo tiene que esperar.
create or replace function app.entrar_espera(p_usuario text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select i.hasta from app.intentos i where i.clave = 'entrar:' || lower(p_usuario) and i.hasta > now()
$$;

-- Anota cómo le fue. Bien: borra la racha. Mal: suma; al quinto en 15 minutos, espera 15 minutos.
create or replace function app.entrar_resultado(p_usuario text, p_bien boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare k text := 'entrar:' || lower(left(p_usuario, 120));
begin
  if p_bien then delete from app.intentos where clave = k; return; end if;
  insert into app.intentos as i (clave, fallos, desde) values (k, 1, now())
  on conflict (clave) do update set
    fallos = case when i.desde < now() - interval '15 minutes' or i.hasta <= now() then 1 else i.fallos + 1 end,
    desde  = case when i.desde < now() - interval '15 minutes' or i.hasta <= now() then now() else i.desde end,
    hasta  = case when i.desde >= now() - interval '15 minutes' and (i.hasta is null or i.hasta > now()) and i.fallos + 1 >= 5
                  then now() + interval '15 minutes' end;
end $$;

-- ---------- Código para recuperar ----------
-- Se pidió un código nuevo: la cuenta vuelve a cero y corren los 5 minutos.
create or replace function app.codigo_pedido(p_correo text) returns timestamptz
language plpgsql volatile security definer set search_path = '' as $$
declare k text := 'codigo:' || lower(left(p_correo, 120));
begin
  insert into app.intentos as i (clave, fallos, desde, hasta) values (k, 0, now(), null)
  on conflict (clave) do update set fallos = 0, desde = now(), hasta = null;
  return now() + interval '5 minutes';
end $$;

-- Antes de probar el código: CODIGO_VENCIDO, CODIGO_ANULADO o null (se puede probar).
create or replace function app.codigo_estado(p_correo text) returns text
language sql stable security definer set search_path = '' as $$
  select case when i.clave is null then 'CODIGO_VENCIDO'
              when i.hasta is not null then 'CODIGO_ANULADO'
              when i.desde < now() - interval '5 minutes' then 'CODIGO_VENCIDO' end
  from (select 1) x left join app.intentos i on i.clave = 'codigo:' || lower(p_correo)
$$;

-- Código mal: suma; al quinto queda anulado. Devuelve el código de error que corresponde.
create or replace function app.codigo_mal(p_correo text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  update app.intentos i set fallos = i.fallos + 1,
         hasta = case when i.fallos + 1 >= 5 then '-infinity'::timestamptz end
  where i.clave = 'codigo:' || lower(p_correo) returning i.fallos into n;
  return case when n >= 5 then 'CODIGO_ANULADO' else 'CODIGO_INCORRECTO' end;
end $$;

-- Código usado (contraseña cambiada): ya no sirve.
create or replace function app.codigo_usado(p_correo text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from app.intentos where clave = 'codigo:' || lower(p_correo)
$$;

-- Limpieza: lo viejo no sirve para nada
create or replace function app.intentos_limpiar() returns void
language sql volatile security definer set search_path = '' as $$
  delete from app.intentos where desde < now() - interval '1 day' and (hasta is null or hasta < now())
$$;

-- ---------- Mi cuenta ----------
create or replace function app.mi_cuenta() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'nombre', e.nombre, 'usuario', d.usuario, 'rol', e.rol,
           'debe_cambiar_clave', d.debe_cambiar_clave,
           'permisos', (select coalesce(jsonb_agg(p.codigo order by p.codigo), '[]') from public.permisos p
                        where p.rol = e.rol and not exists (select 1 from public.permisos_quitados q where q.empleado_id = e.id and q.permiso = p.codigo)))
  from public.empleados e join public.empleado_datos d on d.empleado_id = e.id
  where e.id = app.mi_id() and app.mi_rol() is not null
$$;

-- ---------- Puertas ----------
create or replace function public.mi_cuenta() returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.mi_cuenta() $f$;

-- Solo para la Edge Function (clave de servicio)
create or replace function public.entrar_espera(p_usuario text) returns timestamptz
language sql stable security invoker set search_path = '' as $f$ select app.entrar_espera(p_usuario) $f$;
create or replace function public.entrar_resultado(p_usuario text, p_bien boolean) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.entrar_resultado(p_usuario, p_bien) $f$;
create or replace function public.codigo_pedido(p_correo text) returns timestamptz
language sql volatile security invoker set search_path = '' as $f$ select app.codigo_pedido(p_correo) $f$;
create or replace function public.codigo_estado(p_correo text) returns text
language sql stable security invoker set search_path = '' as $f$ select app.codigo_estado(p_correo) $f$;
create or replace function public.codigo_mal(p_correo text) returns text
language sql volatile security invoker set search_path = '' as $f$ select app.codigo_mal(p_correo) $f$;
create or replace function public.codigo_usado(p_correo text) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.codigo_usado(p_correo) $f$;
create or replace function public.intentos_limpiar() returns void
language sql volatile security invoker set search_path = '' as $f$ select app.intentos_limpiar() $f$;

-- ---------- Permisos ----------
revoke execute on function
  app.entrar_espera(text), app.entrar_resultado(text, boolean), app.codigo_pedido(text), app.codigo_estado(text),
  app.codigo_mal(text), app.codigo_usado(text), app.intentos_limpiar(), app.mi_cuenta(),
  public.entrar_espera(text), public.entrar_resultado(text, boolean), public.codigo_pedido(text), public.codigo_estado(text),
  public.codigo_mal(text), public.codigo_usado(text), public.intentos_limpiar(), public.mi_cuenta()
from public, anon, authenticated;
grant execute on function app.mi_cuenta(), public.mi_cuenta() to authenticated;
grant execute on function
  app.entrar_espera(text), app.entrar_resultado(text, boolean), app.codigo_pedido(text), app.codigo_estado(text),
  app.codigo_mal(text), app.codigo_usado(text), app.intentos_limpiar(),
  public.entrar_espera(text), public.entrar_resultado(text, boolean), public.codigo_pedido(text), public.codigo_estado(text),
  public.codigo_mal(text), public.codigo_usado(text), public.intentos_limpiar()
to service_role;

-- La cuenta del administrador ya tiene correo en auth.users: que también quede acá (lo usa "entrar" y "recuperar")
update public.empleado_datos d set correo = lower(u.email)
from public.empleados e join auth.users u on u.id = e.usuario_id
where d.empleado_id = e.id and d.correo is null and u.email is not null and u.email not like '%.invalid';
