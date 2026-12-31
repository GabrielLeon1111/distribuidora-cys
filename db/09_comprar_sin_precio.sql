-- 09 · Comprar primero y poner el precio de venta después (pedido del cliente).
-- Un producto puede existir sin precio de venta. Mientras no tenga precio no se vende:
-- queda inactivo (la base lo exige), así la caja, el vendedor y los pedidos no lo ven.
-- Al ponerle precio por primera vez se activa solo. El precio no se puede quitar después.
-- inventario() suma la fecha de la última compra de cada producto.

alter table public.productos alter column precio_venta drop not null;
alter table public.productos add constraint productos_sin_precio_ck check (precio_venta is not null or not activo);

-- ---------- Lista completa con costos y última compra (solo administrador) ----------
create or replace function public.inventario() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'codigo', p.codigo, 'codigo_barras', p.codigo_barras, 'nombre', p.nombre, 'marca', p.marca, 'categoria', c.nombre,
      'unidad', p.unidad, 'iva_pct', p.iva_pct, 'precio_venta', p.precio_venta, 'stock', p.stock, 'reservado', p.reservado,
      'stock_minimo', p.stock_minimo, 'foto', p.foto, 'activo', p.activo,
      'costo_promedio', k.costo_promedio,
      'ultima_compra', (select max(m.creado_en) from public.movimientos_stock m where m.producto_id = p.id and m.tipo = 'compra'), 'ultimo_costo', k.ultimo_costo, 'comision_pct', k.comision_pct,
      'formas', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'unidades', f.unidades, 'precio', f.precio) order by f.unidades), '[]')
                 from public.producto_formas f where f.producto_id = p.id and f.activo)
    ) order by p.codigo), '[]')
  from public.productos p
  join public.producto_costos k on k.producto_id = p.id
  left join public.categorias c on c.id = p.categoria_id
  where (select app.es_admin())
$$;

-- ---------- Alta o cambio de un producto: el precio puede faltar ----------
create or replace function app.guardar_producto(p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador');
        v_id bigint := (p ->> 'id')::bigint;
        v_cod text := upper(trim(coalesce(p ->> 'codigo', '')));
        v_nom text := trim(coalesce(p ->> 'nombre', ''));
        v_bar text := nullif(trim(coalesce(p ->> 'codigo_barras', '')), '');
        v_mar text := nullif(trim(coalesce(p ->> 'marca', '')), '');
        v_catn text := trim(coalesce(p ->> 'categoria', ''));
        v_iva smallint := coalesce((p ->> 'iva_pct')::smallint, 10);
        v_pre bigint := (p ->> 'precio_venta')::bigint;
        v_min int := coalesce((p ->> 'stock_minimo')::int, 0);
        v_com numeric := coalesce((p ->> 'comision_pct')::numeric, 0);
        v_cat bigint; f record; v_n int; v_costo numeric; v_tope bigint; v_antes public.productos;
begin
  if v_id is null and v_cod = '' then raise exception 'FALTA_EL_CODIGO'; end if;
  if v_nom = '' then raise exception 'FALTA_EL_NOMBRE'; end if;
  if v_catn = '' then raise exception 'FALTA_LA_CATEGORIA'; end if;
  -- sin precio se puede (se compra primero y el precio se pone después); si viene, mayor a 0
  if v_pre is not null and v_pre <= 0 then raise exception 'FALTA_EL_PRECIO'; end if;
  if length(v_cod) > 12 or length(v_nom) > 60 or length(v_bar) > 20 or length(v_mar) > 30 or length(v_catn) > 30
     or v_pre > 10000000000 or v_min not between 0 and 1000000 or length(p ->> 'foto') > 1500000 then raise exception 'DATOS_DEL_PRODUCTO'; end if;
  if v_iva not in (0, 5, 10) then raise exception 'DATOS_DEL_PRODUCTO'; end if;
  if v_com < 0 or v_com > 100 then raise exception 'COMISION_NO_VALIDA'; end if;
  if v_bar is not null and exists (select 1 from public.productos x where x.codigo_barras = v_bar and x.id is distinct from v_id) then raise exception 'BARRAS_REPETIDO'; end if;
  -- formas: cada una trae 2 o más y tiene precio; sin repetir
  select count(*) into v_n from jsonb_to_recordset(coalesce(p -> 'formas', '[]')) x(nombre text);
  if exists (select 1 from jsonb_to_recordset(coalesce(p -> 'formas', '[]')) x(nombre text, unidades int, precio bigint)
             where coalesce(trim(x.nombre), '') = '' or length(x.nombre) > 20 or x.unidades is null or x.unidades < 2 or x.unidades > 100000
                or x.precio is null or x.precio <= 0 or x.precio > 10000000000) then raise exception 'FORMA_NO_VALIDA'; end if;
  if v_n <> (select count(distinct lower(trim(x.nombre))) from jsonb_to_recordset(coalesce(p -> 'formas', '[]')) x(nombre text)) then raise exception 'FORMA_REPETIDA'; end if;

  select c.id into v_cat from public.categorias c where lower(c.nombre) = lower(v_catn);
  if v_cat is null then insert into public.categorias (nombre) values (v_catn) returning id into v_cat; end if;

  if v_id is null then
    if exists (select 1 from public.productos x where x.codigo = v_cod) then raise exception 'CODIGO_REPETIDO'; end if;
    insert into public.productos (codigo, codigo_barras, nombre, marca, categoria_id, iva_pct, precio_venta, stock_minimo, foto, activo)
    values (v_cod, v_bar, v_nom, v_mar, v_cat, v_iva, v_pre, v_min, p ->> 'foto', v_pre is not null) returning id into v_id;
  else
    select * into v_antes from public.productos x where x.id = v_id for update;
    if v_antes.id is null then raise exception 'PRODUCTO_NO_DISPONIBLE'; end if;
    if v_antes.precio_venta is not null and v_pre is null then raise exception 'FALTA_EL_PRECIO'; end if;
    -- al ponerle precio por primera vez, ya se puede vender
    update public.productos x set activo = case when x.precio_venta is null and v_pre is not null then true else x.activo end, codigo_barras = v_bar, nombre = v_nom, marca = v_mar, categoria_id = v_cat, iva_pct = v_iva,
      precio_venta = v_pre, stock_minimo = v_min, foto = case when p ? 'foto' then p ->> 'foto' else x.foto end
    where x.id = v_id;
    if not found then raise exception 'PRODUCTO_NO_DISPONIBLE'; end if;
  end if;
  -- precios por debajo del costo promedio: no (detail = costo de esa forma)
  select k.costo_promedio into v_costo from public.producto_costos k where k.producto_id = v_id;
  if v_costo > 0 then
    if v_pre < ceil(v_costo) then raise exception 'PRECIO_MENOR_AL_COSTO' using detail = ceil(v_costo)::text; end if;
    select ceil(v_costo * x.unidades) into v_tope from jsonb_to_recordset(coalesce(p -> 'formas', '[]')) x(nombre text, unidades int, precio bigint)
      where x.precio < ceil(v_costo * x.unidades) limit 1;
    if found then raise exception 'PRECIO_MENOR_AL_COSTO' using detail = v_tope::text; end if;
  end if;
  update public.producto_costos k set comision_pct = round(v_com, 1) where k.producto_id = v_id and k.comision_pct is distinct from round(v_com, 1);

  -- las formas que ya no están se desactivan (las líneas viejas las siguen nombrando)
  update public.producto_formas x set activo = false
  where x.producto_id = v_id and x.activo
    and lower(x.nombre) not in (select lower(trim(y.nombre)) from jsonb_to_recordset(coalesce(p -> 'formas', '[]')) y(nombre text));
  for f in select lower(trim(x.nombre)) nombre, x.unidades, x.precio from jsonb_to_recordset(coalesce(p -> 'formas', '[]')) x(nombre text, unidades int, precio bigint) loop
    update public.producto_formas x set unidades = f.unidades, precio = f.precio
    where x.producto_id = v_id and x.activo and lower(x.nombre) = f.nombre and (x.unidades, x.precio) is distinct from (f.unidades, f.precio);
    if not exists (select 1 from public.producto_formas x where x.producto_id = v_id and x.activo and lower(x.nombre) = f.nombre) then
      insert into public.producto_formas (producto_id, nombre, unidades, precio) values (v_id, f.nombre, f.unidades, f.precio);
    end if;
  end loop;
  return v_id;
end $$;

-- ---------- Activar: solo con precio ----------
create or replace function app.activar_producto(p_id bigint, p_activo boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); v public.productos;
begin
  select * into v from public.productos x where x.id = p_id for update;
  if v.id is null or p_activo is null then raise exception 'PRODUCTO_NO_DISPONIBLE'; end if;
  if p_activo and v.precio_venta is null then raise exception 'FALTA_EL_PRECIO'; end if;
  if not p_activo and v.reservado > 0 then raise exception 'HAY_PRODUCTOS_APARTADOS_PARA_PEDIDOS' using detail = v.reservado::text; end if;
  update public.productos x set activo = p_activo where x.id = p_id and x.activo <> p_activo;
end $$;
