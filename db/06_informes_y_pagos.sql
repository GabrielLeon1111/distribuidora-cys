-- =====================================================================
-- Distribuidora CyS · 06 · Pagos a empleados e informe de ventas y ganancias
-- Pedido por el cliente:
--  · Comisiones de los vendedores: lo ganado, lo pagado y el saldo. Se paga,
--    se adelanta (puede quedar en contra y se descuenta de lo próximo) y se
--    pagan sueldos u otros pagos a cualquier empleado.
--  · Cada pago aparece en Gastos en el momento en que se paga. Sale de una
--    caja abierta (baja su efectivo) o por fuera de la caja.
--  · La comisión se descuenta una sola vez: ya sale de la ganancia en cada
--    venta, así que su pago figura en Gastos pero no se vuelve a restar.
--  · El informe muestra ganancia bruta (vendido − costo) y neta
--    (bruta − IVA a pagar − comisión − gastos).
-- Solo el administrador. Nada de esto se borra ni se cambia después.
-- =====================================================================

-- ---------- Pagos a empleados ----------
create type public.tipo_pago_empleado as enum ('comision', 'adelanto_comision', 'sueldo', 'adelanto_sueldo', 'otro');

create table public.pagos_empleados (
  id           bigint generated always as identity primary key,
  empleado_id  bigint not null references public.empleados(id),
  tipo         public.tipo_pago_empleado not null,
  monto        bigint not null check (monto > 0 and monto <= 1000000000),
  detalle      text check (detalle is null or length(detalle) between 1 and 120),
  caja_id      bigint references public.cajas(id),            -- vacío: se pagó por fuera de la caja
  retiro_id    bigint unique references public.caja_retiros(id),
  pagado_por   bigint not null references public.empleados(id),
  creado_en    timestamptz not null default now(),
  check ((caja_id is null) = (retiro_id is null))
);
create index pagos_empleados_empleado_ix on public.pagos_empleados (empleado_id, creado_en desc);
create index pagos_empleados_pagado_por_ix on public.pagos_empleados (pagado_por);
create index pagos_empleados_caja_ix on public.pagos_empleados (caja_id);
comment on table public.pagos_empleados is 'Comisiones, adelantos, sueldos y otros pagos. Solo se cargan con pagar_empleado.';

alter table public.pagos_empleados enable row level security;
create policy leer_admin on public.pagos_empleados for select to authenticated using ((select app.es_admin()));
revoke all on public.pagos_empleados from public, anon, authenticated;
grant select on public.pagos_empleados to authenticated;
create trigger pagos_empleados_no_borrar before delete on public.pagos_empleados for each row execute function app.no_se_puede();
create trigger pagos_empleados_no_cambiar before update on public.pagos_empleados for each row execute function app.no_se_puede();
create trigger pagos_empleados_registrar after insert on public.pagos_empleados for each row execute function app.registrar();

-- El gasto de cada pago: lo pone pagar_empleado y nadie lo toca después
alter table public.gastos add column pago_id bigint unique references public.pagos_empleados(id);
alter table public.gastos add column ya_descontado boolean not null default false;
comment on column public.gastos.ya_descontado is 'Pago de comisión: ya salió de la ganancia en cada venta y no se vuelve a restar.';

create or replace function app.cuidar_gasto_de_pago() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.pagando', true), '') = 'si' then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    if new.pago_id is not null or new.ya_descontado then raise exception 'NO_AUTORIZADO'; end if;
    return new;
  end if;
  if old.pago_id is not null then raise exception 'ES_UN_PAGO_A_EMPLEADO'; end if;
  if tg_op = 'UPDATE' and (new.pago_id is not null or new.ya_descontado) then raise exception 'NO_AUTORIZADO'; end if;
  return coalesce(new, old);
end $$;
create trigger gastos_pagos_cuidar before insert or update or delete on public.gastos for each row execute function app.cuidar_gasto_de_pago();

-- Comisión ganada desde siempre: al cobrar (lo cobrado) o al facturar, según negocio.comision_se_gana
create or replace function app.comision_ganada(p_vendedor bigint, p_desde timestamptz default null) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(c.comision::numeric / i.cantidad * (i.cantidad - i.devuelto)), 0)
  from public.facturas f
  join public.factura_items i on i.factura_id = f.id
  join public.factura_item_costos c on c.factura_item_id = i.id
  cross join public.negocio n
  where f.vendedor_id = p_vendedor
    and case n.comision_se_gana
          when 'al_cobrar' then f.estado in ('pagada', 'devuelta') and f.pagada_en >= coalesce(p_desde, '-infinity')
          else f.estado <> 'anulada' and f.emitida_en >= coalesce(p_desde, '-infinity') end
$$;

create or replace function app.comision_pagada(p_vendedor bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(p.monto), 0)::bigint from public.pagos_empleados p
  where p.empleado_id = p_vendedor and p.tipo in ('comision', 'adelanto_comision')
$$;

create or replace function app.nombre_pago(t public.tipo_pago_empleado) returns text
language sql immutable set search_path = '' as $$
  select case t when 'comision' then 'Comisión' when 'adelanto_comision' then 'Adelanto de comisión'
                when 'sueldo' then 'Sueldo' when 'adelanto_sueldo' then 'Adelanto de sueldo' else 'Pago a empleado' end
$$;

create or replace function app.pagar_empleado(p_empleado bigint, p_tipo public.tipo_pago_empleado, p_monto bigint,
                                              p_caja bigint default null, p_detalle text default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); e public.empleados; v_det text := nullif(trim(coalesce(p_detalle, '')), '');
        v_saldo bigint; v_ret bigint; v_id bigint; v_nombre text;
begin
  if p_tipo is null then raise exception 'ELEGI_EL_TIPO_DE_PAGO'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'ESCRIBI_EL_MONTO'; end if;
  if p_monto > 1000000000 then raise exception 'MONTO_MUY_GRANDE'; end if;
  if length(v_det) > 120 then raise exception 'DETALLE_MUY_LARGO'; end if;
  if p_tipo = 'otro' and v_det is null then raise exception 'FALTA_EL_DETALLE'; end if;

  -- un pago por empleado a la vez: así el saldo no se paga dos veces
  select * into e from public.empleados x where x.id = p_empleado for update;
  if e.id is null or e.estado = 'eliminado' then raise exception 'EMPLEADO_NO_ENCONTRADO'; end if;
  if p_tipo in ('comision', 'adelanto_comision') and e.rol <> 'vendedor' then raise exception 'SOLO_LOS_VENDEDORES_TIENEN_COMISION'; end if;
  if p_tipo = 'comision' then
    v_saldo := floor(app.comision_ganada(e.id))::bigint - app.comision_pagada(e.id);
    if p_monto > v_saldo then raise exception 'MAS_DE_LO_QUE_SE_LE_DEBE' using detail = greatest(v_saldo, 0)::text; end if;
  end if;

  v_nombre := app.nombre_pago(p_tipo);
  if p_caja is not null then
    perform 1 from public.cajas c where c.id = p_caja and c.cerrada_en is null for update;
    if not found then raise exception 'ESA_CAJA_NO_ESTA_ABIERTA'; end if;
    if p_monto > app.efectivo_en(p_caja) then raise exception 'NO_HAY_SUFICIENTE_EFECTIVO'; end if;
    insert into public.caja_retiros (caja_id, monto, motivo, empleado_id, entregado_a, es_gasto)
    values (p_caja, p_monto, left(v_nombre || ' a ' || e.nombre, 80), v_yo, left(e.nombre, 60), true) returning id into v_ret;
  end if;

  insert into public.pagos_empleados (empleado_id, tipo, monto, detalle, caja_id, retiro_id, pagado_por)
  values (e.id, p_tipo, p_monto, v_det, p_caja, v_ret, v_yo) returning id into v_id;

  perform set_config('app.pagando', 'si', true);
  insert into public.gastos (tipo, detalle, monto, fecha, retiro_id, pago_id, ya_descontado, cargado_por)
  values (v_nombre, e.nombre || coalesce(' · ' || v_det, ''), p_monto, (now() at time zone 'America/Asuncion')::date,
          v_ret, v_id, p_tipo in ('comision', 'adelanto_comision'), v_yo);
  perform set_config('app.pagando', '', true);
  return v_id;
end $$;

-- ---------- Consultas del administrador (a otro rol le vuelven vacías) ----------
-- Cada empleado con su comisión: ganada, pagada y saldo (negativo = adelanto que queda en contra)
create or replace function public.comisiones_empleados()
returns table (empleado_id bigint, nombre text, rol public.rol_empleado, estado public.estado_empleado,
               ganada bigint, ganada_mes bigint, por_cobrar bigint, pagado bigint, saldo bigint, ultimo_pago timestamptz)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.nombre, e.rol, e.estado, g.t, g.m, coalesce(pc.v, 0)::bigint, app.comision_pagada(e.id),
         g.t - app.comision_pagada(e.id), (select max(p.creado_en) from public.pagos_empleados p where p.empleado_id = e.id)
  from public.empleados e
  cross join lateral (select floor(app.comision_ganada(e.id))::bigint t,
                             floor(app.comision_ganada(e.id, date_trunc('month', now() at time zone 'America/Asuncion') at time zone 'America/Asuncion'))::bigint m) g
  left join lateral (
    select sum(c.comision::numeric / i.cantidad * (i.cantidad - i.devuelto)) v
    from public.facturas f join public.factura_items i on i.factura_id = f.id
    join public.factura_item_costos c on c.factura_item_id = i.id
    where f.vendedor_id = e.id and f.estado = 'por_cobrar') pc on true
  where (select app.es_admin()) and e.estado <> 'eliminado'
  order by e.rol <> 'vendedor', e.nombre
$$;

create or replace function public.pagos_de_empleado(p_empleado bigint, p_limite int default 50)
returns table (id bigint, tipo public.tipo_pago_empleado, monto bigint, detalle text, caja_id bigint, pagado_por text, creado_en timestamptz)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.tipo, p.monto, p.detalle, p.caja_id, e.nombre, p.creado_en
  from public.pagos_empleados p join public.empleados e on e.id = p.pagado_por
  where (select app.es_admin()) and p.empleado_id = p_empleado
  order by p.creado_en desc, p.id desc limit app.tope(p_limite)
$$;

-- El efectivo de una caja solo lo ve el administrador (el cierre es ciego)
create or replace function app.cajas_abiertas()
returns table (caja_id bigint, cajero text, abierta_en timestamptz, efectivo bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, e.nombre, c.abierta_en, app.efectivo_en(c.id)
  from public.cajas c join public.empleados e on e.id = c.cajero_id
  where app.es_admin() and c.cerrada_en is null order by c.abierta_en
$$;
create or replace function public.cajas_abiertas()
returns table (caja_id bigint, cajero text, abierta_en timestamptz, efectivo bigint)
language sql stable security invoker set search_path = '' as $$ select * from app.cajas_abiertas() $$;

create function public.pagar_empleado(p_empleado bigint, p_tipo public.tipo_pago_empleado, p_monto bigint,
                                      p_caja bigint default null, p_detalle text default null) returns bigint
language sql volatile security invoker set search_path = '' as $f$ select app.pagar_empleado(p_empleado, p_tipo, p_monto, p_caja, p_detalle) $f$;

-- ---------- Informe de ventas y ganancias ----------
-- Una fila por día o por mes entre dos fechas. Los gastos se restan por su fecha;
-- los pagos de comisión se muestran aparte (comisiones_pagadas) y no se restan.
create or replace function public.informe_ventas(p_desde date, p_hasta date, p_por text default 'dia')
returns table (periodo date, facturas bigint, vendido bigint, costo bigint, bruta bigint, iva bigint, comision bigint,
               gastos bigint, neta bigint, comisiones_pagadas bigint)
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
    select date_trunc(case when p_por = 'mes' then 'month' else 'day' end, x.fecha)::date p,
           sum(x.monto) filter (where not x.ya_descontado) m, sum(x.monto) filter (where x.ya_descontado) cp
    from public.gastos x where x.fecha between p_desde and p_hasta group by 1)
  select per.p, coalesce(v.n, 0)::bigint, coalesce(v.v, 0)::bigint, coalesce(v.co, 0)::bigint,
         coalesce(v.v - v.co, 0)::bigint, coalesce(v.iva, 0)::bigint, coalesce(v.com, 0)::bigint,
         coalesce(g.m, 0)::bigint,
         (coalesce(v.v - v.co - v.iva - v.com, 0) - coalesce(g.m, 0))::bigint,
         coalesce(g.cp, 0)::bigint
  from per left join v on v.p = per.p left join g on g.p = per.p
  order by per.p;
end $$;

-- Gastos del período agrupados por tipo; ya_descontado = pago de comisión (no se resta)
create or replace function public.informe_gastos(p_desde date, p_hasta date)
returns table (tipo text, cantidad bigint, monto bigint, ya_descontado boolean)
language sql stable security invoker set search_path = '' as $$
  select g.tipo, count(*), sum(g.monto)::bigint, g.ya_descontado
  from public.gastos g
  where (select app.es_admin()) and g.fecha between p_desde and p_hasta
  group by g.tipo, g.ya_descontado order by g.ya_descontado, sum(g.monto) desc
$$;

-- ---------- Permisos ----------
revoke execute on function app.cuidar_gasto_de_pago(), app.comision_ganada(bigint, timestamptz), app.comision_pagada(bigint),
  app.nombre_pago(public.tipo_pago_empleado), app.pagar_empleado(bigint, public.tipo_pago_empleado, bigint, bigint, text),
  app.cajas_abiertas(), public.comisiones_empleados(), public.pagos_de_empleado(bigint, int), public.cajas_abiertas(),
  public.pagar_empleado(bigint, public.tipo_pago_empleado, bigint, bigint, text),
  public.informe_ventas(date, date, text), public.informe_gastos(date, date) from public, anon;
grant execute on function app.comision_ganada(bigint, timestamptz), app.comision_pagada(bigint), app.nombre_pago(public.tipo_pago_empleado), app.cajas_abiertas(),
  app.pagar_empleado(bigint, public.tipo_pago_empleado, bigint, bigint, text),
  public.comisiones_empleados(), public.pagos_de_empleado(bigint, int), public.cajas_abiertas(),
  public.pagar_empleado(bigint, public.tipo_pago_empleado, bigint, bigint, text),
  public.informe_ventas(date, date, text), public.informe_gastos(date, date) to authenticated;
