-- 10 · Gráficos del Resumen (pedido del cliente): plata por cobrar mes a mes.
-- Ventas y ganancia por mes ya salen de informe_ventas(…, 'mes') (db/06).
-- Por cobrar al cierre de cada mes = facturas emitidas hasta ese día que todavía no estaban
-- pagadas ni anuladas. Las devueltas sin pagar no cuentan (no se debe plata). El mes actual, hasta ahora.
-- Solo el administrador; a otro rol le vuelve vacío.
create or replace function public.por_cobrar_por_mes(p_meses int default 12)
returns table (mes date, monto bigint, facturas bigint)
language sql stable security invoker set search_path = '' as $$
  with m as (
    select (date_trunc('month', now() at time zone 'America/Asuncion') - make_interval(months => k))::date mes, k
    from generate_series(0, least(greatest(coalesce(p_meses, 12), 1), 36) - 1) k),
  c as (
    select m.mes, case when m.k = 0 then now() else app.dia((m.mes + interval '1 month')::date) end corte from m)
  select c.mes, coalesce(sum(f.total), 0)::bigint, count(f.id)
  from c
  left join public.facturas f
    on f.emitida_en < c.corte
   and (f.pagada_en is null or f.pagada_en >= c.corte)
   and (f.anulada_en is null or f.anulada_en >= c.corte)
   and not (f.estado = 'devuelta' and f.pagada_en is null)
  where (select app.es_admin())
  group by c.mes order by c.mes
$$;

revoke execute on function public.por_cobrar_por_mes(int) from public, anon;
grant execute on function public.por_cobrar_por_mes(int) to authenticated;
