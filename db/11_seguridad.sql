-- =====================================================================
-- Distribuidora CyS · 11 · Seguridad: equipos conectados y recuperar la contraseña
-- Pedido por el cliente:
--  · "Equipos conectados": dónde está abierta cada cuenta, y cerrar una
--    sesión desde la computadora del administrador (si se pierde un celular).
--  · Al bloquear o eliminar una cuenta se cierran sus sesiones.
--  · "¿Olvidaste tu contraseña?": quien tiene un correo cargado recibe un
--    enlace para crear una nueva. Se sigue entrando con el usuario.
-- El correo de cada cuenta lo escribe solo la Edge Function "cuentas",
-- porque tiene que quedar igual en auth.users. Nadie lo cambia desde la app.
-- Solo el administrador ve y cierra sesiones.
-- =====================================================================

-- ---------- Correo para recuperar la contraseña ----------
alter table public.empleado_datos add column correo text
  check (correo is null or (length(correo) <= 120 and correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
create unique index empleado_datos_correo_uq on public.empleado_datos (lower(correo));
comment on column public.empleado_datos.correo is 'Para recuperar la contraseña. Lo pone la Edge Function cuentas (igual que en auth.users).';
-- (los permisos de columna de db/02 no incluyen correo: authenticated no lo escribe)

-- ---------- Sesiones abiertas ----------
create or replace function app.sesiones() returns table (id uuid, empleado_id bigint, nombre text, rol public.rol_empleado, equipo text, ultima timestamptz, es_esta boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.entrar('administrador');
  return query
  select s.id, e.id, e.nombre, e.rol, coalesce(nullif(s.user_agent, ''), 'Equipo sin nombre'),
         coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at),
         s.id::text = coalesce((select auth.jwt()) ->> 'session_id', '')
  from auth.sessions s join public.empleados e on e.usuario_id = s.user_id
  where e.estado <> 'eliminado' and (s.not_after is null or s.not_after > now())
  order by 6 desc nulls last;
end $$;

-- Cierra una sesión: el celular perdido ya no puede renovar su entrada.
-- (lo que ya tenía abierto deja de servir cuando vence su acceso, en menos de una hora,
--  y de inmediato si además se bloquea la cuenta: el servidor revisa el estado en cada consulta)
create or replace function app.cerrar_sesion(p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); v_quien bigint;
begin
  select e.id into v_quien from auth.sessions s join public.empleados e on e.usuario_id = s.user_id where s.id = p_id;
  if v_quien is null then raise exception 'SESION_NO_ENCONTRADA'; end if;
  delete from auth.sessions s where s.id = p_id;
  insert into public.actividad (empleado_id, accion, tabla, registro, datos)
  values (v_yo, 'sesion_cerrada', 'empleados', v_quien::text, jsonb_build_object('sesion', p_id));
end $$;

-- Todas las sesiones de un empleado (al bloquear, eliminar o darle contraseña nueva)
create or replace function app.cerrar_sesiones_de(p_empleado bigint) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v int;
begin
  delete from auth.sessions s using public.empleados e where e.id = p_empleado and s.user_id = e.usuario_id;
  get diagnostics v = row_count; return v;
end $$;

create or replace function app.cerrar_al_bloquear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estado <> 'activo' and old.estado = 'activo' then perform app.cerrar_sesiones_de(new.id); end if;
  return null;
end $$;
create trigger empleados_cerrar_sesiones after update of estado on public.empleados for each row execute function app.cerrar_al_bloquear();

-- ---------- Puertas para la aplicación ----------
create or replace function public.sesiones() returns table (id uuid, empleado_id bigint, nombre text, rol public.rol_empleado, equipo text, ultima timestamptz, es_esta boolean)
language sql stable security invoker set search_path = '' as $f$ select * from app.sesiones() $f$;
create or replace function public.cerrar_sesion(p_id uuid) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.cerrar_sesion(p_id) $f$;
-- Solo para la Edge Function (clave de servicio): app no está expuesto
create or replace function public.cerrar_sesiones_de(p_empleado bigint) returns int
language sql volatile security invoker set search_path = '' as $f$ select app.cerrar_sesiones_de(p_empleado) $f$;

-- ---------- Permisos ----------
revoke execute on function app.sesiones(), app.cerrar_sesion(uuid), app.cerrar_sesiones_de(bigint), app.cerrar_al_bloquear(),
  public.sesiones(), public.cerrar_sesion(uuid), public.cerrar_sesiones_de(bigint) from public, anon, authenticated;
grant execute on function app.sesiones(), app.cerrar_sesion(uuid), public.sesiones(), public.cerrar_sesion(uuid) to authenticated;
grant execute on function app.cerrar_sesiones_de(bigint), public.cerrar_sesiones_de(bigint) to service_role;   -- Edge Function, al dar contraseña nueva
