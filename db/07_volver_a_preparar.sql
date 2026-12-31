-- 07 · "Volver a preparar" desde la pantalla del preparador (prototipo: pedido confirmado sin facturar).
-- Antes solo el cajero o el administrador lo devolvían, y solo si estaba preparado.
-- Ahora también el preparador, y también el no cumplido (por ejemplo, llegó la mercadería).
-- Sigue sin dueño: el próximo que marque algo lo empieza (db/05).
create or replace function app.devolver_a_preparacion(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('cajero', 'preparador', 'administrador'); v public.pedidos;
begin
  select * into v from public.pedidos p where p.id = p_id for update;
  if v.estado is null or v.estado not in ('preparado', 'no_cumplido') then raise exception 'EL_PEDIDO_NO_ESTA_PARA_FACTURAR'; end if;
  update public.pedidos p set estado = 'preparando', confirmado_en = null, preparador_id = null where p.id = p_id;
end $$;
