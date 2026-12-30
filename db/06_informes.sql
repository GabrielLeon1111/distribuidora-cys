-- =====================================================================
-- Distribuidora CyS · 06 · Informe de ventas y ganancias (administrador)
-- Una fila por día o por mes entre dos fechas, para ver en pantalla y
-- descargar en Excel o PDF. Corre con los permisos de quien pregunta:
-- a otro rol le vuelve vacío, igual que los informes de 04.
-- La ganancia se calcula igual que en ventas_por_vendedor (costo, IVA y
-- comisión de ese momento); los gastos se restan por su fecha.
-- =====================================================================

create or replace function public.informe_ventas(p_desde date, p_hasta date, p_por text default 'dia')
returns table (periodo date, facturas bigint, vendido bigint, costo bigint, iva bigint, comision bigint, ganancia bigint, gastos bigint, limpia bigint)
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  if p_desde is null or p_hasta is null or p_hasta < p_desde or coalesce(p_por, '') not in ('dia', 'mes') then
    raise exception 'FECHAS_MAL';
  end if;
  if (p_por = 'dia' and p_hasta - p_desde > 366) or p_hasta - p_desde > 3660 then
    raise exception 'RANGO_MUY_LARGO';
  end if;
  if not (select app.es_admin()) then return; end if;

  return query
  with per as (
    select s::date p
    from generate_series(case when p_por = 'mes' then date_trunc('month', p_desde) else p_desde end::timestamp,
                         p_hasta::timestamp, case when p_por = 'mes' then interval '1 month' else interval '1 day' end) s),
  l as (
    select date_trunc(case when p_por = 'mes' then 'month' else 'day' end, f.emitida_en at time zone 'America/Asuncion')::date p,
           f.id, (i.cantidad - i.devuelto) q, i.precio, c.costo * i.unidades co, c.comision::numeric / i.cantidad com,
           case i.iva_pct when 10 then 11 when 5 then 21 end divisor
    from public.facturas f
    join public.factura_items i on i.factura_id = f.id
    join public.factura_item_costos c on c.factura_item_id = i.id
    where f.estado <> 'anulada' and f.emitida_en >= app.dia(p_desde) and f.emitida_en < app.dia(p_hasta + 1)),
  v as (
    select l.p, count(distinct l.id) n, sum(l.q * l.precio) v, round(sum(l.q * l.co)) co,
           round(sum(l.q * coalesce((l.precio - l.co) / l.divisor, 0))) iva, round(sum(l.q * l.com)) com
    from l group by l.p),
  g as (
    select date_trunc(case when p_por = 'mes' then 'month' else 'day' end, x.fecha)::date p, sum(x.monto) m
    from public.gastos x where x.fecha between p_desde and p_hasta group by 1)
  select per.p, coalesce(v.n, 0)::bigint, coalesce(v.v, 0)::bigint, coalesce(v.co, 0)::bigint, coalesce(v.iva, 0)::bigint,
         coalesce(v.com, 0)::bigint,
         coalesce(v.v - v.co - v.iva - v.com, 0)::bigint,
         coalesce(g.m, 0)::bigint,
         (coalesce(v.v - v.co - v.iva - v.com, 0) - coalesce(g.m, 0))::bigint
  from per left join v on v.p = per.p left join g on g.p = per.p
  order by per.p;
end $$;

revoke execute on function public.informe_ventas(date, date, text) from public, anon;
grant execute on function public.informe_ventas(date, date, text) to authenticated;
