-- =====================================================================
-- Distribuidora CyS · 13 · Factura electrónica (SIFEN)
-- Plan y reglas: docs/SIFEN.md. Resumen:
--  · Con un timbrado electrónico, cada factura y cada devolución (nota de crédito)
--    queda anotada en sifen_documentos. La Edge Function "sifen" la firma, la manda
--    por lote, consulta el resultado y guarda lo que contestó la DNIT.
--  · Sin nombre (44444401-7) no se factura desde 7.000.000 Gs (Nota Técnica 024).
--  · Anular: solo dentro de las 48 h de aprobada (se manda la cancelación).
--    Si todavía no se mandó o fue rechazada, el número se inutiliza.
--    Pasadas las 48 h, se hace una devolución: sale una nota de crédito.
--  · La nota de crédito necesita un cliente con RUC o cédula.
--  · El certificado y el CSC no se guardan acá: están en los secretos de la Edge Function.
-- Las funciones de trabajo solo las usa la Edge Function, con la clave de servicio.
-- =====================================================================

create type public.estado_sifen as enum (
  'por_firmar',      -- esperando la firma
  'firmado',         -- listo para mandar (hay 72 h desde la firma)
  'enviado',         -- en un lote, esperando la respuesta
  'aprobado',        -- aprobado (o aprobado con observación)
  'rechazado',       -- se corrige y se vuelve a mandar, o se anula en CyS (y se inutiliza)
  'por_cancelar',    -- anulado en CyS dentro de las 48 h: falta que la DNIT registre la cancelación
  'cancelado',
  'por_inutilizar',  -- anulado en CyS sin haber sido aprobado: falta inutilizar el número
  'inutilizado');

-- ---------- Datos del emisor ----------
alter table public.negocio
  add column sifen_ambiente      text not null default 'apagado' check (sifen_ambiente in ('apagado','prueba','produccion')),
  add column razon_social        text,
  add column nombre_fantasia     text,
  add column tipo_contribuyente  smallint check (tipo_contribuyente in (1,2)),   -- 1 persona física, 2 persona jurídica
  add column tipo_regimen        smallint check (tipo_regimen between 1 and 99),
  add column numero_casa         text not null default '0',
  add column departamento_codigo smallint,
  add column departamento        text,
  add column distrito_codigo     smallint,
  add column distrito            text,
  add column ciudad_codigo       integer,
  add column ciudad              text,
  add column correo              text,
  add column actividades         jsonb not null default '[]' check (jsonb_typeof(actividades) = 'array'),   -- [{codigo, descripcion}]
  add column plazo_credito       text not null default '30 días' check (length(trim(plazo_credito)) between 1 and 15);
grant update (sifen_ambiente, razon_social, nombre_fantasia, tipo_contribuyente, tipo_regimen, numero_casa, departamento_codigo, departamento,
              distrito_codigo, distrito, ciudad_codigo, ciudad, correo, actividades, plazo_credito) on public.negocio to authenticated;

-- Timbrado electrónico: no vence (se carga vence_el 9999-12-31 y hasta 9999999), tiene fecha de inicio
-- y numeración propia para las notas de crédito.
alter table public.timbrados
  add column electronico   boolean not null default false,
  add column inicio        date,
  add column serie         text check (serie ~ '^[A-Z]{2}$'),
  add column nc_siguiente  integer not null default 1 check (nc_siguiente between 1 and 10000000),
  add constraint timbrados_electronico_ck check (not electronico or inicio is not null);

-- Cliente: lo que pide SIFEN del receptor
alter table public.clientes
  add column tipo_contribuyente smallint check (tipo_contribuyente in (1,2)),
  add column correo text check (correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
grant insert (tipo_contribuyente, correo), update (tipo_contribuyente, correo) on public.clientes to authenticated;

-- Unidad de medida de SIFEN (tabla Unidades_Medida): 77 unidad, 113 docena, 121 par, 131 caja,
-- 133 paquete, 134 bolsa, 137 fardo, 83 kg, 89 litro...
alter table public.productos add column unidad_sifen smallint not null default 77
  check (unidad_sifen in (77,113,121,131,133,134,135,137,83,86,87,88,89,127));
alter table public.producto_formas add column unidad_sifen smallint
  check (unidad_sifen in (77,113,121,131,133,134,135,137,83,86,87,88,89,127));
grant insert (unidad_sifen), update (unidad_sifen) on public.productos to authenticated;
grant insert (unidad_sifen), update (unidad_sifen) on public.producto_formas to authenticated;

-- ---------- Tablas ----------
create table public.sifen_lotes (
  id            bigint generated always as identity primary key,
  numero        text not null unique,               -- dProtConsLote
  tipo_de       smallint not null check (tipo_de in (1,5)),
  enviado_en    timestamptz not null default now(),
  consultado_en timestamptz,
  estado        text not null default 'enviado' check (estado in ('enviado','concluido','sin_respuesta')),
  codigo        text,                               -- último dCodResLot
  mensaje       text
);

create table public.sifen_documentos (
  id               bigint generated always as identity primary key,
  tipo_de          smallint not null check (tipo_de in (1,5)),        -- 1 factura, 5 nota de crédito
  factura_id       uuid not null references public.facturas(id),
  devolucion_id    bigint unique references public.devoluciones(id),  -- solo la nota de crédito
  timbrado_id      bigint not null references public.timbrados(id),
  correlativo      integer not null check (correlativo between 1 and 9999999),
  numero           text not null,                                     -- 001-001-0000001
  codigo_seguridad text not null check (codigo_seguridad ~ '^\d{9}$'),
  emitido_en       timestamptz not null default now(),
  estado           public.estado_sifen not null default 'por_firmar',
  cdc              text unique check (cdc ~ '^\d{44}$'),
  firmado_en       timestamptz,
  xml              text,
  qr               text,
  lote_id          bigint references public.sifen_lotes(id),
  enviado_en       timestamptz,
  protocolo        text,                                              -- dProtAut
  mensajes         jsonb,                                             -- [{codigo, mensaje}] de la última respuesta
  aprobado_en      timestamptz,
  receptor_ruc     text check (receptor_ruc ~ '^\d{5,8}(-\d)?$'),     -- corrección del cliente después de un rechazo
  receptor_nombre  text,
  error            text,                                              -- último error antes de llegar a la DNIT
  intentos         smallint not null default 0,
  actualizado_en   timestamptz not null default now(),
  unique (timbrado_id, tipo_de, correlativo),
  constraint sifen_documentos_nc_ck check ((tipo_de = 5) = (devolucion_id is not null))
);
create unique index sifen_documentos_factura_uq on public.sifen_documentos (factura_id) where tipo_de = 1;
create index sifen_documentos_factura_ix on public.sifen_documentos (factura_id);
create index sifen_documentos_timbrado_ix on public.sifen_documentos (timbrado_id);
create index sifen_documentos_lote_ix on public.sifen_documentos (lote_id);
create index sifen_documentos_estado_ix on public.sifen_documentos (estado, emitido_en) where estado not in ('aprobado','cancelado','inutilizado');

create table public.sifen_eventos (
  id            bigint generated always as identity primary key,   -- es el Id del evento firmado
  tipo          text not null check (tipo in ('cancelacion','inutilizacion')),
  documento_id  bigint references public.sifen_documentos(id),     -- vacío: inutilización de números que no se usaron
  timbrado_id   bigint not null references public.timbrados(id),
  tipo_de       smallint not null check (tipo_de in (1,5)),
  desde         integer not null check (desde between 1 and 9999999),
  hasta         integer not null,
  motivo        text not null check (length(trim(motivo)) between 5 and 500),
  estado        text not null default 'pendiente' check (estado in ('pendiente','aprobado','rechazado')),
  respuesta     jsonb,
  intentos      smallint not null default 0,
  creado_por    bigint references public.empleados(id),
  creado_en     timestamptz not null default now(),
  resuelto_en   timestamptz,
  check (hasta >= desde),
  check (tipo = 'inutilizacion' or documento_id is not null)
);
create index sifen_eventos_documento_ix on public.sifen_eventos (documento_id);
create index sifen_eventos_timbrado_ix on public.sifen_eventos (timbrado_id);
create index sifen_eventos_creado_por_ix on public.sifen_eventos (creado_por);
create index sifen_eventos_pendiente_ix on public.sifen_eventos (creado_en) where estado = 'pendiente';

-- Nadie los borra. Leer: el administrador todo; el cajero, lo de las facturas que ve (para imprimir el KuDE).
do $$ declare t text; begin
  foreach t in array array['sifen_lotes','sifen_documentos','sifen_eventos'] loop
    execute format('create trigger %I before delete on public.%I for each row execute function app.no_se_puede()', t||'_no_borrar', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to service_role', t);
  end loop;
end $$;
create trigger sifen_documentos_fecha before update on public.sifen_documentos for each row execute function app.poner_fecha();
grant select on public.sifen_lotes, public.sifen_eventos to authenticated;
-- El XML firmado se lee para dibujar el KuDE (el Manual §13 no deja poner nada que no esté en él). No tiene nada reservado:
-- es lo mismo que el cliente puede bajar de la DNIT. Lo interno (lote, errores, intentos) no se lee.
grant select (id, tipo_de, factura_id, devolucion_id, timbrado_id, correlativo, numero, emitido_en, estado, cdc, xml, qr, mensajes, aprobado_en,
              receptor_ruc, receptor_nombre, actualizado_en) on public.sifen_documentos to authenticated;
create policy leer on public.sifen_lotes  for select to authenticated using ((select app.es_admin()));
create policy leer on public.sifen_eventos for select to authenticated using ((select app.es_admin()));
create policy leer on public.sifen_documentos for select to authenticated using (
  (select app.es_admin()) or exists (select 1 from public.facturas f where f.id = factura_id));

-- ---------- Ayudas ----------
create or replace function app.dv_mod11(p_numero text) returns int
language sql immutable strict set search_path = '' as $$
  select case when r > 1 then 11 - r else 0 end                                    -- solo números (así son los RUC de CyS)
  from (select sum(substr(p_numero, length(p_numero) - i + 1, 1)::int * (2 + (i - 1) % 10)) % 11 r   -- pesos 2..11 desde la derecha
        from generate_series(1, length(p_numero)) i) s
$$;

create or replace function app.sin_nombre(p_ruc text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(trim(p_ruc), '') in ('', '44444401-7', '44444401')
$$;

create or replace function app.codigo_seguridad() returns text
language sql volatile set search_path = '' as $$
  select lpad((1 + ('x' || substr(md5(gen_random_uuid()::text), 1, 12))::bit(48)::bigint % 999999999)::text, 9, '0')
$$;

create or replace function app.hora_py(t timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(t at time zone 'America/Asuncion', 'YYYY-MM-DD"T"HH24:MI:SS')
$$;

-- ---------- Reglas al facturar, anular y devolver ----------
create or replace function app.sifen_antes_de_facturar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_elec boolean; v_base text;
begin
  select t.electronico into v_elec from public.timbrados t where t.id = new.timbrado_id;
  if not v_elec then return new; end if;
  if app.sin_nombre(new.cliente_ruc) then
    if new.total >= 7000000 then raise exception 'FALTA_EL_CLIENTE_POR_EL_MONTO'; end if;
  elsif new.cliente_ruc like '%-%' then
    v_base := split_part(new.cliente_ruc, '-', 1);
    if app.dv_mod11(v_base) <> split_part(new.cliente_ruc, '-', 2)::int then raise exception 'RUC_DEL_CLIENTE_NO_VALIDO'; end if;
  end if;
  return new;
end $$;
create trigger facturas_sifen_antes before insert on public.facturas for each row execute function app.sifen_antes_de_facturar();

create or replace function app.sifen_al_facturar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sifen_documentos (tipo_de, factura_id, timbrado_id, correlativo, numero, codigo_seguridad, emitido_en)
  select 1, new.id, t.id, new.correlativo, new.numero, app.codigo_seguridad(), new.emitida_en
  from public.timbrados t where t.id = new.timbrado_id and t.electronico;
  return null;
end $$;
create trigger facturas_sifen after insert on public.facturas for each row execute function app.sifen_al_facturar();

create or replace function app.sifen_al_anular() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.sifen_documentos; v_motivo text := rpad(trim(new.anulada_motivo), 5, '.');
begin
  if new.estado <> 'anulada' or old.estado = 'anulada' then return new; end if;
  select * into d from public.sifen_documentos x where x.factura_id = new.id and x.tipo_de = 1 for update;
  if d.id is null then return new; end if;
  if d.estado = 'enviado' then raise exception 'ESPERA_LA_RESPUESTA_DE_SIFEN'; end if;
  if d.estado = 'aprobado' then
    if d.aprobado_en < now() - interval '48 hours' then raise exception 'PASO_EL_PLAZO_PARA_ANULAR'; end if;
    update public.sifen_documentos x set estado = 'por_cancelar' where x.id = d.id;
    insert into public.sifen_eventos (tipo, documento_id, timbrado_id, tipo_de, desde, hasta, motivo, creado_por)
    values ('cancelacion', d.id, d.timbrado_id, 1, d.correlativo, d.correlativo, left(v_motivo, 500), app.mi_id());
  elsif d.estado in ('por_firmar', 'firmado', 'rechazado') then   -- la DNIT no lo tiene: el número se inutiliza
    update public.sifen_documentos x set estado = 'por_inutilizar' where x.id = d.id;
    insert into public.sifen_eventos (tipo, documento_id, timbrado_id, tipo_de, desde, hasta, motivo, creado_por)
    values ('inutilizacion', d.id, d.timbrado_id, 1, d.correlativo, d.correlativo, left(v_motivo, 500), app.mi_id());
  end if;
  return new;
end $$;
create trigger facturas_sifen_anular before update of estado on public.facturas for each row execute function app.sifen_al_anular();

create or replace function app.sifen_antes_de_devolver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.sifen_documentos; f public.facturas;
begin
  select * into d from public.sifen_documentos x where x.factura_id = new.factura_id and x.tipo_de = 1;
  if d.id is null then return new; end if;
  select * into f from public.facturas x where x.id = new.factura_id;
  if app.sin_nombre(coalesce(d.receptor_ruc, f.cliente_ruc)) then raise exception 'LA_NOTA_DE_CREDITO_NECESITA_CLIENTE'; end if;
  if d.estado not in ('por_firmar', 'firmado', 'enviado', 'aprobado') then raise exception 'LA_FACTURA_NO_ESTA_APROBADA_EN_SIFEN'; end if;
  return new;
end $$;
create trigger devoluciones_sifen_antes before insert on public.devoluciones for each row execute function app.sifen_antes_de_devolver();

create or replace function app.sifen_al_devolver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.timbrados;
begin
  if not exists (select 1 from public.sifen_documentos x where x.factura_id = new.factura_id and x.tipo_de = 1) then return null; end if;
  select * into t from public.timbrados x
  where x.electronico and x.activo and x.vence_el >= (now() at time zone 'America/Asuncion')::date and x.nc_siguiente <= 9999999
  order by x.id limit 1 for update;
  if t.id is null then raise exception 'NO_HAY_TIMBRADO_VIGENTE'; end if;
  update public.timbrados x set nc_siguiente = x.nc_siguiente + 1 where x.id = t.id;
  insert into public.sifen_documentos (tipo_de, factura_id, devolucion_id, timbrado_id, correlativo, numero, codigo_seguridad, emitido_en)
  values (5, new.factura_id, new.id, t.id, t.nc_siguiente, t.establecimiento || '-' || t.punto || '-' || lpad(t.nc_siguiente::text, 7, '0'),
          app.codigo_seguridad(), new.creada_en);
  return null;
end $$;
create trigger devoluciones_sifen after insert on public.devoluciones for each row execute function app.sifen_al_devolver();

-- ---------- Lo que se firma ----------
create or replace function app.sifen_emisor() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ambiente', n.sifen_ambiente, 'ruc', split_part(n.ruc, '-', 1), 'dv', nullif(split_part(n.ruc, '-', 2), '')::int,
    'tipoContribuyente', n.tipo_contribuyente, 'tipoRegimen', n.tipo_regimen,
    'razonSocial', coalesce(n.razon_social, n.nombre), 'nombreFantasia', n.nombre_fantasia,
    'direccion', n.direccion, 'numeroCasa', n.numero_casa,
    'departamento', jsonb_build_object('codigo', n.departamento_codigo, 'descripcion', n.departamento),
    'distrito', case when n.distrito_codigo is not null then jsonb_build_object('codigo', n.distrito_codigo, 'descripcion', n.distrito) end,
    'ciudad', jsonb_build_object('codigo', n.ciudad_codigo, 'descripcion', n.ciudad),
    'telefono', n.telefono, 'correo', n.correo, 'actividades', n.actividades)
  from public.negocio n
$$;

-- El documento tal como lo arma la Edge Function (tipo Documento de _sifen/de.ts, sin emisor ni ambiente)
create or replace function app.sifen_documento(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.sifen_documentos; f public.facturas; t public.timbrados; c public.clientes; v_items jsonb; v_cond jsonb; v_usado bigint;
begin
  select * into d from public.sifen_documentos x where x.id = p_id;
  if d.id is null then raise exception 'DOCUMENTO_NO_EXISTE'; end if;
  select * into f from public.facturas x where x.id = d.factura_id;
  select * into t from public.timbrados x where x.id = d.timbrado_id;
  select * into c from public.clientes x where x.id = f.cliente_id;

  select jsonb_agg(jsonb_build_object(
           'codigo', p.codigo,
           'descripcion', i.descripcion || case when i.forma_nombre is not null then ' (' || i.forma_nombre || ' x' || i.unidades || ')' else '' end,
           'detalle', i.detalle,
           'unidad', case when i.forma_nombre is null then p.unidad_sifen
                          else coalesce((select pf.unidad_sifen from public.producto_formas pf
                                         where pf.producto_id = i.producto_id and lower(pf.nombre) = lower(i.forma_nombre) order by pf.activo desc, pf.id desc limit 1), 77) end,
           'cantidad', coalesce(di.cantidad, i.cantidad), 'precio', i.precio, 'iva', i.iva_pct) order by i.id)
    into v_items
  from public.factura_items i join public.productos p on p.id = i.producto_id
  left join public.devolucion_items di on di.factura_item_id = i.id and di.devolucion_id = d.devolucion_id
  where i.factura_id = f.id and (d.tipo_de = 1 or di.devolucion_id is not null);

  if d.tipo_de = 1 then
    -- saldo a favor usado al facturar (lo que se repuso después por una devolución no cuenta)
    select coalesce(-sum(x.monto), 0) into v_usado from public.creditos_cliente x where x.factura_id = f.id and x.monto < 0;
    if f.caja_id is not null or v_usado >= f.total then   -- en caja se paga todo en el momento
      select jsonb_build_object('tipo', 'contado', 'pagos', coalesce(jsonb_agg(jsonb_build_object('metodo', m, 'monto', s)), '[]'))
        into v_cond
      from (select p.metodo::text m, sum(p.monto) s from public.pagos p
            where p.factura_id = f.id and p.deshecho_en is null and p.creado_en <= f.emitida_en + interval '1 minute' group by 1
            union all select 'credito_a_favor', v_usado where v_usado > 0) x;
    else
      v_cond := jsonb_build_object('tipo', 'credito', 'plazo', (select n.plazo_credito from public.negocio n));
    end if;
  end if;

  return jsonb_build_object(
    'id', d.id, 'tipo', case d.tipo_de when 1 then 'factura' else 'notaCredito' end, 'numero', d.correlativo,
    'fechaEmision', app.hora_py(d.emitido_en), 'codigoSeguridad', d.codigo_seguridad,
    'timbrado', jsonb_build_object('numero', t.numero, 'establecimiento', t.establecimiento, 'punto', t.punto, 'inicio', t.inicio, 'serie', t.serie),
    'cliente', jsonb_build_object('ruc', coalesce(d.receptor_ruc, f.cliente_ruc), 'nombre', coalesce(d.receptor_nombre, f.cliente_nombre),
                                  'tipoContribuyente', c.tipo_contribuyente, 'correo', c.correo),
    'items', v_items, 'condicion', v_cond,
    'cdcFactura', case when d.tipo_de = 5 then (select x.cdc from public.sifen_documentos x where x.factura_id = f.id and x.tipo_de = 1) end);
end $$;

-- ---------- Trabajo de la Edge Function (clave de servicio) ----------
create or replace function app.sifen_por_firmar(p_limite int default 50) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.sifen_documento(x.id) order by x.id), '[]')
  from (select d.id from public.sifen_documentos d where d.estado = 'por_firmar' order by d.tipo_de, d.id limit least(greatest(p_limite, 1), 200)) x
$$;

create or replace function app.sifen_firmado(p_id bigint, p_cdc text, p_xml text, p_qr text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.sifen_documentos d set estado = 'firmado', cdc = p_cdc, xml = p_xml, qr = p_qr, firmado_en = now(), error = null
  where d.id = p_id and d.estado = 'por_firmar' and (d.cdc is null or d.cdc = p_cdc);   -- el CDC no cambia al volver a firmar
  if not found then raise exception 'NO_SE_PUEDE_GUARDAR_LA_FIRMA'; end if;
end $$;

create or replace function app.sifen_error(p_id bigint, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.sifen_documentos d set error = left(p_error, 500), intentos = least(d.intentos + 1, 1000) where d.id = p_id
$$;

-- Toma hasta 50 firmados de un tipo para un lote y los marca "enviado" antes de que salgan:
-- desde ahí no se anulan hasta que conteste la DNIT. La nota de crédito espera a que su factura esté aprobada.
-- Lo firmado hace más de 70 h se vuelve a firmar (la DNIT da 72 h desde la firma).
create or replace function app.sifen_para_enviar(p_tipo smallint) returns table (id bigint, cdc text, xml text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.sifen_documentos d set estado = 'por_firmar' where d.estado = 'firmado' and d.firmado_en < now() - interval '70 hours';
  return query
  update public.sifen_documentos d set estado = 'enviado', enviado_en = now(), lote_id = null, intentos = d.intentos + 1
  where d.id in (select x.id from public.sifen_documentos x
                 where x.estado = 'firmado' and x.tipo_de = p_tipo
                   and (x.tipo_de = 1 or exists (select 1 from public.sifen_documentos y where y.factura_id = x.factura_id and y.tipo_de = 1 and y.estado = 'aprobado'))
                 order by x.id limit 50 for update skip locked)
  returning d.id, d.cdc, d.xml;
end $$;

-- La DNIT recibió el lote (0300)
create or replace function app.sifen_lote_enviado(p_ids bigint[], p_tipo smallint, p_numero text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  insert into public.sifen_lotes (numero, tipo_de) values (p_numero, p_tipo) returning id into v;
  update public.sifen_documentos d set lote_id = v where d.id = any (p_ids) and d.estado = 'enviado' and d.lote_id is null;
  return v;
end $$;

create or replace function app.sifen_lotes_a_consultar() returns table (id bigint, numero text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.numero from public.sifen_lotes l
  where l.estado = 'enviado' and l.enviado_en < now() - interval '10 minutes'
    and (l.consultado_en is null or l.consultado_en < now() - interval '10 minutes')
  order by l.id limit 20
$$;

-- p_estado: 'Aprobado', 'Aprobado con observación' o 'Rechazado'. p_mensajes: [{codigo, mensaje}]
create or replace function app.sifen_resultado(p_cdc text, p_estado text, p_protocolo text, p_mensajes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.sifen_documentos d set
    estado = case when p_estado like 'Aprobado%' then 'aprobado' else 'rechazado' end::public.estado_sifen,
    aprobado_en = case when p_estado like 'Aprobado%' then now() end,
    protocolo = p_protocolo, mensajes = p_mensajes
  where d.cdc = p_cdc and d.estado = 'enviado';
end $$;

-- 0361: sigue en proceso. 0362: concluido. 0360 / 0364: se consulta cada documento por su CDC.
create or replace function app.sifen_lote_consultado(p_lote bigint, p_codigo text, p_mensaje text) returns void
language sql security definer set search_path = '' as $$
  update public.sifen_lotes l set consultado_en = now(), codigo = p_codigo, mensaje = left(p_mensaje, 300),
    estado = case p_codigo when '0362' then 'concluido' when '0361' then 'enviado' else 'sin_respuesta' end
  where l.id = p_lote
$$;

-- Documentos sin respuesta: se consultan por CDC. Si la DNIT no lo tiene (0420) o el lote no se aceptó, vuelve a "firmado".
create or replace function app.sifen_sin_respuesta() returns table (id bigint, cdc text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.cdc from public.sifen_documentos d left join public.sifen_lotes l on l.id = d.lote_id
  where d.estado = 'enviado'
    and ((d.lote_id is null and d.enviado_en < now() - interval '15 minutes')      -- se cortó antes de anotar el lote
         or l.estado = 'sin_respuesta' or (l.estado = 'concluido' and l.consultado_en < now() - interval '10 minutes'))
  order by d.id limit 50
$$;
create or replace function app.sifen_no_llego(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  update public.sifen_documentos d set estado = 'firmado', lote_id = null where d.id = p_id and d.estado = 'enviado'
$$;

create or replace function app.sifen_eventos_pendientes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'tipo', e.tipo, 'cdc', d.cdc, 'motivo', e.motivo, 'timbrado', t.numero,
           'establecimiento', t.establecimiento, 'punto', t.punto, 'serie', t.serie, 'desde', e.desde, 'hasta', e.hasta, 'tipoDE', e.tipo_de) order by e.id), '[]')
  from (select * from public.sifen_eventos x where x.estado = 'pendiente' and x.intentos < 20 order by x.id limit 15) e
  join public.timbrados t on t.id = e.timbrado_id left join public.sifen_documentos d on d.id = e.documento_id
$$;

create or replace function app.sifen_evento_resultado(p_id bigint, p_aprobado boolean, p_respuesta jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.sifen_eventos;
begin
  update public.sifen_eventos x set estado = case when p_aprobado then 'aprobado' else 'rechazado' end, respuesta = p_respuesta,
         resuelto_en = now(), intentos = x.intentos + 1
  where x.id = p_id and x.estado = 'pendiente' returning * into e;
  if e.id is null or not p_aprobado or e.documento_id is null then return; end if;
  update public.sifen_documentos d set estado = case e.tipo when 'cancelacion' then 'cancelado' else 'inutilizado' end::public.estado_sifen
  where d.id = e.documento_id;
end $$;

create or replace function app.sifen_evento_error(p_id bigint, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.sifen_eventos x set intentos = x.intentos + 1, respuesta = jsonb_build_object('error', left(p_error, 500)) where x.id = p_id and x.estado = 'pendiente'
$$;

-- ---------- Para el personal ----------
-- Lo que hace falta para imprimir el KuDE de una factura (o de sus notas de crédito)
create or replace function app.sifen_kude(p_factura uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tipo_de', d.tipo_de, 'devolucion_id', d.devolucion_id, 'numero', d.numero,
           'estado', d.estado, 'cdc', d.cdc, 'qr', d.qr, 'xml', d.xml, 'emitido_en', d.emitido_en, 'timbrado', t.numero, 'inicio', t.inicio,
           'ambiente', (select n.sifen_ambiente from public.negocio n),
           'receptor_ruc', d.receptor_ruc, 'receptor_nombre', d.receptor_nombre,
           'cdc_factura', (select x.cdc from public.sifen_documentos x where x.factura_id = d.factura_id and x.tipo_de = 1)) order by d.id), '[]')
  from public.sifen_documentos d join public.timbrados t on t.id = d.timbrado_id
  where d.factura_id = p_factura and app.mi_rol() in ('administrador', 'cajero', 'vendedor')
$$;

-- Administrador: los documentos que necesitan atención (o todos los de un estado)
create or replace function app.sifen_lista(p_estado public.estado_sifen default null, p_limite int default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador');
begin
  return (select coalesce(jsonb_agg(x order by x.emitido_en desc), '[]') from (
    select d.id, d.tipo_de, d.numero, d.estado, d.cdc, d.emitido_en, d.firmado_en, d.enviado_en, d.aprobado_en, d.mensajes, d.error, d.intentos,
           f.id factura_id, f.numero factura_numero, coalesce(d.receptor_nombre, f.cliente_nombre) cliente, coalesce(d.receptor_ruc, f.cliente_ruc) ruc,
           case when d.tipo_de = 1 then f.total else (select v.monto from public.devoluciones v where v.id = d.devolucion_id) end total,
           (select jsonb_agg(jsonb_build_object('id', e.id, 'tipo', e.tipo, 'estado', e.estado, 'respuesta', e.respuesta) order by e.id)
              from public.sifen_eventos e where e.documento_id = d.id) eventos
    from public.sifen_documentos d join public.facturas f on f.id = d.factura_id
    where (p_estado is null and (d.estado not in ('aprobado', 'cancelado', 'inutilizado') or d.emitido_en > now() - interval '3 days'))
       or d.estado = p_estado
    order by d.emitido_en desc limit least(greatest(p_limite, 1), 500)) x);
end $$;

create or replace function app.sifen_resumen() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when app.es_admin() then jsonb_build_object(
    'ambiente', (select n.sifen_ambiente from public.negocio n),
    'rechazados', (select count(*) from public.sifen_documentos d where d.estado = 'rechazado'),
    'atrasados', (select count(*) from public.sifen_documentos d where d.estado in ('por_firmar', 'firmado', 'enviado') and d.emitido_en < now() - interval '24 hours'),
    'pendientes', (select count(*) from public.sifen_documentos d where d.estado in ('por_firmar', 'firmado', 'enviado', 'por_cancelar', 'por_inutilizar')),
    'eventos_rechazados', (select count(*) from public.sifen_eventos e where e.estado = 'rechazado' and e.creado_en > now() - interval '30 days')) end
$$;

-- Rechazado por un dato del cliente: se corrige y se vuelve a mandar con el mismo CDC (Manual §6.5)
create or replace function app.sifen_corregir_cliente(p_id bigint, p_ruc text, p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador');
begin
  if coalesce(trim(p_nombre), '') = '' then raise exception 'FALTA_EL_NOMBRE'; end if;
  if p_ruc is null or p_ruc !~ '^\d{5,8}(-\d)?$' then raise exception 'RUC_DEL_CLIENTE_NO_VALIDO'; end if;
  if p_ruc like '%-%' and app.dv_mod11(split_part(p_ruc, '-', 1)) <> split_part(p_ruc, '-', 2)::int then raise exception 'RUC_DEL_CLIENTE_NO_VALIDO'; end if;
  update public.sifen_documentos d set receptor_ruc = p_ruc, receptor_nombre = trim(p_nombre), estado = 'por_firmar', intentos = 0, error = null
  where d.id = p_id and d.estado = 'rechazado';
  if not found then raise exception 'SOLO_SE_CORRIGE_LO_RECHAZADO'; end if;
end $$;

-- Rechazado por algo que ya se arregló (datos del negocio, del producto): se vuelve a firmar y mandar
create or replace function app.sifen_reintentar(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador');
begin
  update public.sifen_documentos d set estado = 'por_firmar', intentos = 0, error = null where d.id = p_id and d.estado in ('rechazado', 'firmado', 'por_firmar');
  if not found then raise exception 'ESE_DOCUMENTO_NO_SE_REINTENTA'; end if;
  update public.sifen_eventos e set estado = 'pendiente', intentos = 0 where e.documento_id = p_id and e.estado = 'rechazado';
end $$;

-- Evento rechazado (por ejemplo, la DNIT estaba caída): volver a mandarlo
create or replace function app.sifen_reintentar_evento(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador');
begin
  update public.sifen_eventos e set estado = 'pendiente', intentos = 0, resuelto_en = null where e.id = p_id and e.estado = 'rechazado';
  if not found then raise exception 'ESE_EVENTO_NO_SE_REINTENTA'; end if;
end $$;

-- Números que no se usaron (se saltearon o se perdieron): se inutilizan
create or replace function app.sifen_inutilizar(p_timbrado bigint, p_tipo_de smallint, p_desde int, p_hasta int, p_motivo text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_yo bigint := app.entrar('administrador'); t public.timbrados; v bigint;
begin
  if length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'EL_MOTIVO_DEBE_TENER_ENTRE_5_Y_500_LETRAS'; end if;
  select * into t from public.timbrados x where x.id = p_timbrado and x.electronico;
  if t.id is null or p_tipo_de not in (1, 5) or p_desde is null or p_hasta is null or p_desde < 1 or p_hasta < p_desde
     or p_hasta >= (case p_tipo_de when 1 then t.siguiente else t.nc_siguiente end) then raise exception 'RANGO_NO_VALIDO'; end if;
  if exists (select 1 from public.sifen_documentos d where d.timbrado_id = t.id and d.tipo_de = p_tipo_de and d.correlativo between p_desde and p_hasta
             and d.estado not in ('rechazado', 'por_inutilizar', 'inutilizado')) then raise exception 'HAY_NUMEROS_USADOS_EN_EL_RANGO'; end if;
  insert into public.sifen_eventos (tipo, timbrado_id, tipo_de, desde, hasta, motivo, creado_por)
  values ('inutilizacion', t.id, p_tipo_de, p_desde, p_hasta, left(trim(p_motivo), 500), v_yo) returning id into v;
  return v;
end $$;

-- ---------- Puertas ----------
create or replace function public.sifen_kude(p_factura uuid) returns jsonb
language sql stable security invoker set search_path = '' as $f$
  select app.sifen_kude(p_factura) where exists (select 1 from public.facturas f where f.id = p_factura)   -- solo si ve la factura
$f$;
create or replace function public.sifen_lista(p_estado public.estado_sifen default null, p_limite int default 100) returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.sifen_lista(p_estado, p_limite) $f$;
create or replace function public.sifen_resumen() returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.sifen_resumen() $f$;
create or replace function public.sifen_corregir_cliente(p_id bigint, p_ruc text, p_nombre text) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_corregir_cliente(p_id, p_ruc, p_nombre) $f$;
create or replace function public.sifen_reintentar(p_id bigint) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_reintentar(p_id) $f$;
create or replace function public.sifen_reintentar_evento(p_id bigint) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_reintentar_evento(p_id) $f$;
create or replace function public.sifen_inutilizar(p_timbrado bigint, p_tipo_de smallint, p_desde int, p_hasta int, p_motivo text) returns bigint
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_inutilizar(p_timbrado, p_tipo_de, p_desde, p_hasta, p_motivo) $f$;

-- Solo para la Edge Function (clave de servicio)
create or replace function public.sifen_emisor() returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.sifen_emisor() $f$;
create or replace function public.sifen_por_firmar(p_limite int default 50) returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.sifen_por_firmar(p_limite) $f$;
create or replace function public.sifen_documento(p_id bigint) returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.sifen_documento(p_id) $f$;
create or replace function public.sifen_firmado(p_id bigint, p_cdc text, p_xml text, p_qr text) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_firmado(p_id, p_cdc, p_xml, p_qr) $f$;
create or replace function public.sifen_error(p_id bigint, p_error text) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_error(p_id, p_error) $f$;
create or replace function public.sifen_para_enviar(p_tipo smallint) returns table (id bigint, cdc text, xml text)
language sql volatile security invoker set search_path = '' as $f$ select * from app.sifen_para_enviar(p_tipo) $f$;
create or replace function public.sifen_lote_enviado(p_ids bigint[], p_tipo smallint, p_numero text) returns bigint
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_lote_enviado(p_ids, p_tipo, p_numero) $f$;
create or replace function public.sifen_lotes_a_consultar() returns table (id bigint, numero text)
language sql stable security invoker set search_path = '' as $f$ select * from app.sifen_lotes_a_consultar() $f$;
create or replace function public.sifen_resultado(p_cdc text, p_estado text, p_protocolo text, p_mensajes jsonb) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_resultado(p_cdc, p_estado, p_protocolo, p_mensajes) $f$;
create or replace function public.sifen_lote_consultado(p_lote bigint, p_codigo text, p_mensaje text) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_lote_consultado(p_lote, p_codigo, p_mensaje) $f$;
create or replace function public.sifen_sin_respuesta() returns table (id bigint, cdc text)
language sql stable security invoker set search_path = '' as $f$ select * from app.sifen_sin_respuesta() $f$;
create or replace function public.sifen_no_llego(p_id bigint) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_no_llego(p_id) $f$;
create or replace function public.sifen_eventos_pendientes() returns jsonb
language sql stable security invoker set search_path = '' as $f$ select app.sifen_eventos_pendientes() $f$;
create or replace function public.sifen_evento_resultado(p_id bigint, p_aprobado boolean, p_respuesta jsonb) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_evento_resultado(p_id, p_aprobado, p_respuesta) $f$;
create or replace function public.sifen_evento_error(p_id bigint, p_error text) returns void
language sql volatile security invoker set search_path = '' as $f$ select app.sifen_evento_error(p_id, p_error) $f$;

-- ---------- Permisos ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p
           where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace)
             and (p.proname like 'sifen\_%' or p.proname in ('dv_mod11', 'sin_nombre', 'codigo_seguridad', 'hora_py')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('sifen_kude', 'sifen_lista', 'sifen_resumen', 'sifen_corregir_cliente', 'sifen_reintentar', 'sifen_reintentar_evento', 'sifen_inutilizar') then
      execute format('grant execute on function %s to authenticated', f.sig);
    elsif f.proname not like 'sifen\_antes%' and f.proname not like 'sifen\_al\_%' then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;
-- Las reglas de arriba corren dentro de las funciones de db/03 (como dueño): no necesitan permiso aparte.

-- ---------- Trabajo automático cada 5 minutos ----------
-- Necesita pg_cron y pg_net, y dos secretos en Vault (Dashboard → Project Settings → Vault):
--   sifen_url   = https://<proyecto>.supabase.co/functions/v1/sifen
--   sifen_cron  = la misma clave que el secreto SIFEN_CRON de la Edge Function
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('sifen', '*/5 * * * *', $c$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'sifen_url'),
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'sifen_cron')),
    body := '{"accion":"trabajar"}'::jsonb)
  where (select n.sifen_ambiente from public.negocio n) <> 'apagado'
$c$);
