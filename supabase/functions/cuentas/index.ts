// Edge Function "cuentas": lo que la web y la app no pueden hacer con su clave pública.
// Sin sesión:
//   entrar     usuario (o correo) y contraseña → tokens de la sesión. Cinco mal seguidas: espera 15 minutos (db/12).
//   recuperar  manda al correo de la cuenta el código de 6 números de Supabase. Siempre responde igual.
//   verificar  revisa el código (vence a los 5 minutos; al quinto mal se anula) y devuelve un permiso corto
//              para poner la contraseña nueva. El código se gasta acá.
//   nueva      con ese permiso, pone la contraseña nueva y cierra todas las sesiones de la cuenta.
// Con sesión de cualquier empleado activo:
//   miClave    cambia su propia contraseña: pide la actual.
// Solo un administrador activo:
//   crear, clave, restaurar, usuario, correo, eliminar.
// La clave de servicio la pone Supabase en el entorno: no está en el código.
// Se entra con el usuario. Por dentro, el correo de la cuenta es el que cargó el administrador o,
// si no tiene, usuario@cys.invalid (a esa dirección no se manda nada).
// Se publica sin verificar el JWT (entrar y recuperar se usan antes de tener sesión); lo demás lo revisa acá.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Desde dónde se puede llamar (separados por coma). Secreto ORIGENES en Supabase.
const ORIGENES = (Deno.env.get('ORIGENES') ?? 'http://localhost:5173,http://localhost:4317')
  .split(',').map(s => s.trim()).filter(Boolean);
const ROLES = ['administrador', 'cajero', 'preparador', 'vendedor'];
const CLAVE_MIN = 8, CLAVE_MAX = 72;

const interno = (usuario: string) => `${usuario}@cys.invalid`;
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const USUARIO = /^[a-z0-9._-]{3,20}$/;
/** Usuario o correo tal como lo escribió, limpio. Lo raro no se busca. */
const leerDato = (v: unknown) => {
  const d = String(v ?? '').trim().toLowerCase();
  return d.length <= 120 && (USUARIO.test(d) || CORREO.test(d)) ? d : '';
};
/** Correo limpio, o null si viene vacío. Mal escrito: falla. */
const leerCorreo = (v: unknown) => {
  const c = String(v ?? '').trim().toLowerCase();
  if (!c) return null;
  if (c.length > 120 || !CORREO.test(c) || c.endsWith('.invalid')) falla('CORREO_NO_VALIDO');
  return c;
};
const leerClave = (v: unknown) => {
  const c = String(v ?? '');
  if (c.length < CLAVE_MIN) falla('CLAVE_CORTA');
  if (c.length > CLAVE_MAX) falla('CLAVE_LARGA');
  return c;
};
const provisoria = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
class Falla extends Error {}
const falla = (codigo: string): never => { throw new Falla(codigo); };
const solo = (cli: SupabaseClient) => cli.auth.signOut({ scope: 'local' }).catch(() => {});

Deno.serve(async req => {
  const origen = req.headers.get('Origin') ?? '';
  const cors: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
    ...(ORIGENES.includes(origen) ? { 'Access-Control-Allow-Origin': origen } : {}),
  };
  const responder = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
  if (req.method === 'OPTIONS') return new Response(null, { status: ORIGENES.includes(origen) ? 204 : 403, headers: cors });
  // Un navegador de otra página no entra (la app del celular no manda Origin)
  if (origen && !ORIGENES.includes(origen)) return responder({ error: 'NO_AUTORIZADO' }, 403);
  if (req.method !== 'POST') return responder({ error: 'NO_AUTORIZADO' }, 405);
  if (Number(req.headers.get('Content-Length') ?? 0) > 2_000_000) return responder({ error: 'DATOS_NO_VALIDOS' }, 413);

  const sv = createClient(URL, SERVICIO, { auth: { persistSession: false, autoRefreshToken: false } });
  const nuevo = () => createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const rpc = async <T>(f: string, a: Record<string, unknown>) => {
    const { data, error } = await sv.rpc(f, a);
    if (error) { console.error(f, error.code); falla('NO_SE_PUDO'); }
    return data as T;
  };
  /** Cuenta por usuario o correo (dos consultas: nada del texto entra en un filtro armado). */
  const cuenta = async (dato: string) => {
    if (!dato) return null;
    const campo = dato.includes('@') ? 'correo' : 'usuario';
    const { data } = await sv.from('empleado_datos').select('empleado_id, usuario, correo').eq(campo, dato).maybeSingle();
    if (!data) return null;
    const { data: e } = await sv.from('empleados').select('id, usuario_id, estado').eq('id', data.empleado_id).single();
    return e ? { ...data, ...e, email: data.correo ?? interno(data.usuario) } : null;
  };

  try {
    const b = await req.json().catch(() => ({}));
    const accion = String(b?.accion ?? '');

    // ---- sin sesión ----
    if (accion === 'entrar') {
      const dato = leerDato(b.usuario), clave = String(b.clave ?? '');
      if (!dato || !clave || clave.length > CLAVE_MAX) falla('USUARIO_O_CLAVE');
      if (await rpc<string | null>('entrar_espera', { p_usuario: dato })) falla('DEMASIADOS_INTENTOS');
      const c = await cuenta(dato);
      const cli = nuevo();
      const { data: s, error } = c ? await cli.auth.signInWithPassword({ email: c.email, password: clave }) : { data: null, error: true };
      if (error || !s?.session) {
        await rpc('entrar_resultado', { p_usuario: dato, p_bien: false });
        falla((error as { status?: number })?.status === 429 ? 'DEMASIADOS_INTENTOS' : 'USUARIO_O_CLAVE');
      }
      await rpc('entrar_resultado', { p_usuario: dato, p_bien: true });
      if (c!.estado !== 'activo') { await solo(cli); falla(c!.estado === 'bloqueado' ? 'CUENTA_BLOQUEADA' : 'USUARIO_O_CLAVE'); }
      return responder({ access_token: s!.session!.access_token, refresh_token: s!.session!.refresh_token });
    }

    if (accion === 'recuperar') {
      // Siempre la misma respuesta: así no se puede averiguar qué usuarios o correos existen.
      const c = await cuenta(leerDato(b.dato));
      let vence = new Date(Date.now() + 5 * 60_000).toISOString();
      if (c?.correo && c.estado === 'activo') {
        const { error } = await sv.auth.resetPasswordForEmail(c.correo);   // la plantilla lleva {{ .Token }}
        if (error) console.error('recuperar', error.status);
        else vence = new Date(await rpc<string>('codigo_pedido', { p_correo: c.correo })).toISOString();
      }
      await rpc('intentos_limpiar', {});
      return responder({ vence });
    }

    if (accion === 'verificar') {
      const c = await cuenta(leerDato(b.dato));
      const codigo = String(b.codigo ?? '').replace(/\D/g, '');
      if (!c?.correo || c.estado !== 'activo') falla('CODIGO_INCORRECTO');
      const estado = await rpc<string | null>('codigo_estado', { p_correo: c!.correo });
      if (estado) falla(estado);
      if (!/^\d{6,10}$/.test(codigo)) falla(await rpc<string>('codigo_mal', { p_correo: c!.correo }));
      const cli = nuevo();
      const { data: s, error } = await cli.auth.verifyOtp({ email: c!.correo!, token: codigo, type: 'recovery' });
      if (error || !s.session) falla(await rpc<string>('codigo_mal', { p_correo: c!.correo }));
      await rpc('codigo_usado', { p_correo: c!.correo });
      // El permiso es la sesión de recuperación: sirve solo para "nueva" y se cierra ahí mismo.
      return responder({ permiso: s!.session!.access_token });
    }

    if (accion === 'nueva') {
      const permiso = String(b.permiso ?? '');
      const clave = leerClave(b.clave);
      const { data: u } = await sv.auth.getUser(permiso);
      if (!u?.user) falla('CODIGO_VENCIDO');
      // Tiene que venir de un código de recuperación de hace menos de 10 minutos
      const [, carga] = permiso.split('.');
      const jwt = JSON.parse(atob(carga.replace(/-/g, '+').replace(/_/g, '/')));
      const reciente = (jwt.amr ?? []).some((m: { method: string; timestamp: number }) =>
        ['otp', 'recovery'].includes(m.method) && Date.now() / 1000 - m.timestamp < 600);
      if (!reciente) falla('CODIGO_VENCIDO');
      const { data: e } = await sv.from('empleados').select('id, estado').eq('usuario_id', u!.user!.id).maybeSingle();
      if (!e || e.estado !== 'activo') falla('CODIGO_VENCIDO');
      const { error } = await sv.auth.admin.updateUserById(u!.user!.id, { password: clave });
      if (error) falla(error.message?.toLowerCase().includes('weak') ? 'CLAVE_DEBIL' : 'NO_SE_PUDO');
      await sv.from('empleado_datos').update({ debe_cambiar_clave: false }).eq('empleado_id', e!.id);
      await rpc('cerrar_sesiones_de', { p_empleado: e!.id });
      return responder({ ok: true });
    }

    // ---- quién llama ----
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: u } = await sv.auth.getUser(jwt);
    if (!u?.user) falla('SESION_VENCIDA');
    const { data: yo } = await sv.from('empleados').select('id, rol, estado').eq('usuario_id', u!.user!.id).maybeSingle();
    if (!yo || yo.estado !== 'activo') falla('NO_AUTORIZADO');
    const { data: misDatos } = await sv.from('empleado_datos').select('usuario, correo').eq('empleado_id', yo!.id).single();

    // Para lo delicado se vuelve a pedir la contraseña (la sesión de prueba se cierra enseguida)
    const confirmar = async (clave: unknown) => {
      const prueba = nuevo();
      const { error } = await prueba.auth.signInWithPassword({ email: misDatos!.correo ?? interno(misDatos!.usuario), password: String(clave ?? '').slice(0, CLAVE_MAX) });
      if (error) falla('TU_CLAVE_NO_ES_ESA');
      await solo(prueba);
    };

    if (accion === 'miClave') {
      await confirmar(b.actual);
      const clave = leerClave(b.nueva);
      if (clave === String(b.actual)) falla('CLAVE_IGUAL');
      const { error } = await sv.auth.admin.updateUserById(u!.user!.id, { password: clave });
      if (error) falla(error.message?.toLowerCase().includes('weak') ? 'CLAVE_DEBIL' : 'NO_SE_PUDO');
      await sv.from('empleado_datos').update({ debe_cambiar_clave: false }).eq('empleado_id', yo!.id);
      return responder({ ok: true });
    }

    // ---- solo un administrador activo ----
    if (yo!.rol !== 'administrador') falla('NO_AUTORIZADO');
    // Lo que pasa por las reglas del servidor se hace con la sesión del administrador, no con la de servicio
    const comoYo = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const empleado = async (id: unknown) => {
      const n = Number(id);
      if (!Number.isSafeInteger(n) || n <= 0) falla('EMPLEADO_NO_ENCONTRADO');
      const { data: e } = await sv.from('empleados').select('id, usuario_id, estado, nombre, rol').eq('id', n).maybeSingle();
      if (!e) falla('EMPLEADO_NO_ENCONTRADO');
      return e!;
    };
    const nuevaClave = async (usuarioId: string) => {
      const clave = provisoria();
      const { error } = await sv.auth.admin.updateUserById(usuarioId, { password: clave });
      if (error) falla('NO_SE_PUDO');
      return clave;
    };

    if (accion === 'crear') {
      const nombre = String(b.nombre ?? '').trim().replace(/\s+/g, ' ');
      const usuario = String(b.usuario ?? '').trim().toLowerCase();
      const telefono = String(b.telefono ?? '').trim().slice(0, 20) || null;
      const rol = String(b.rol ?? '');
      const correo = leerCorreo(b.correo);
      if (nombre.length < 2 || nombre.length > 60) falla('FALTA_EL_NOMBRE');
      if (!USUARIO.test(usuario)) falla('USUARIO_NO_VALIDO');
      if (!ROLES.includes(rol)) falla('ELEGI_EL_ROL');
      const { data: hay } = await sv.from('empleado_datos').select('empleado_id').eq('usuario', usuario).maybeSingle();
      if (hay) falla('USUARIO_REPETIDO');
      if (correo) { const { data: otro } = await sv.from('empleado_datos').select('empleado_id').eq('correo', correo).maybeSingle(); if (otro) falla('CORREO_REPETIDO'); }
      const clave = provisoria();
      const { data: nu, error: e1 } = await sv.auth.admin.createUser({ email: correo ?? interno(usuario), password: clave, email_confirm: true });
      if (e1 || !nu.user) falla(e1?.message?.includes('already') ? (correo ? 'CORREO_REPETIDO' : 'USUARIO_REPETIDO') : 'NO_SE_PUDO');
      const { data: em, error: e2 } = await sv.from('empleados').insert({ nombre, rol, usuario_id: nu.user!.id }).select('id').single();
      const { error: e3 } = e2 ? { error: e2 } : await sv.from('empleado_datos').insert({ empleado_id: em!.id, usuario, telefono, correo });
      if (e2 || e3) {
        if (em) await sv.from('empleados').update({ estado: 'eliminado', usuario_id: null }).eq('id', em.id);
        await sv.auth.admin.deleteUser(nu.user!.id);
        falla((e2 ?? e3)!.code === '23505' ? 'NOMBRE_REPETIDO' : 'NO_SE_PUDO');
      }
      await sv.from('actividad').insert({ empleado_id: yo!.id, accion: 'empleado_creado', tabla: 'empleados', registro: String(em!.id), datos: { rol } });
      return responder({ id: em!.id, clave });
    }

    if (accion === 'clave') {          // contraseña provisoria nueva para otro empleado
      await confirmar(b.miClave);
      const e = await empleado(b.id);
      if (e.id === yo!.id) falla('NO_PODES_CAMBIAR_TU_PROPIA_CUENTA');
      if (e.estado === 'eliminado' || !e.usuario_id) falla('EMPLEADO_NO_ENCONTRADO');
      const clave = await nuevaClave(e.usuario_id!);
      await sv.from('empleado_datos').update({ debe_cambiar_clave: true }).eq('empleado_id', e.id);
      await rpc('cerrar_sesiones_de', { p_empleado: e.id });
      await sv.from('actividad').insert({ empleado_id: yo!.id, accion: 'clave_nueva', tabla: 'empleados', registro: String(e.id) });
      return responder({ clave });
    }

    if (accion === 'eliminar') {       // pasa sus clientes y la cuenta queda eliminada (se puede restaurar)
      await confirmar(b.miClave);
      const e = await empleado(b.id);
      if (e.id === yo!.id) falla('NO_PODES_CAMBIAR_TU_PROPIA_CUENTA');
      if (e.estado === 'eliminado') falla('EMPLEADO_NO_ENCONTRADO');
      if (e.rol === 'vendedor') {
        const a = b.pasarA == null ? null : Number(b.pasarA);
        const { error } = await comoYo.rpc('pasar_clientes', { p_de: e.id, p_a: a });
        if (error) falla(/^[A-Z_]+$/.test(error.message) ? error.message : 'NO_SE_PUDO');
      }
      const { error } = await comoYo.from('empleados').update({ estado: 'eliminado' }).eq('id', e.id);
      if (error) falla(/^[A-Z_]+$/.test(error.message) ? error.message : 'NO_SE_PUDO');
      return responder({ ok: true });
    }

    if (accion === 'restaurar') {
      const e = await empleado(b.id);
      if (e.estado !== 'eliminado' || !e.usuario_id) falla('EMPLEADO_NO_ENCONTRADO');
      const { error } = await sv.from('empleados').update({ estado: 'activo' }).eq('id', e.id);
      if (error) falla(error.code === '23505' ? 'NOMBRE_REPETIDO' : 'NO_SE_PUDO');
      const clave = await nuevaClave(e.usuario_id!);
      await sv.from('empleado_datos').update({ debe_cambiar_clave: true }).eq('empleado_id', e.id);
      await sv.from('permisos_quitados').delete().eq('empleado_id', e.id);
      await sv.from('actividad').insert({ empleado_id: yo!.id, accion: 'empleado_restaurado', tabla: 'empleados', registro: String(e.id) });
      return responder({ clave });
    }

    if (accion === 'usuario') {        // cambió el usuario para entrar: también el correo interno
      const e = await empleado(b.id);
      const usuario = String(b.usuario ?? '').trim().toLowerCase();
      if (!USUARIO.test(usuario)) falla('USUARIO_NO_VALIDO');
      const { data: hay } = await sv.from('empleado_datos').select('empleado_id').eq('usuario', usuario).neq('empleado_id', e.id).maybeSingle();
      if (hay) falla('USUARIO_REPETIDO');
      const { data: d } = await sv.from('empleado_datos').select('correo').eq('empleado_id', e.id).single();
      if (e.usuario_id && !d?.correo) {          // con correo propio, el correo de la cuenta no cambia
        const { error } = await sv.auth.admin.updateUserById(e.usuario_id, { email: interno(usuario), email_confirm: true });
        if (error) falla('NO_SE_PUDO');
      }
      const { error } = await sv.from('empleado_datos').update({ usuario }).eq('empleado_id', e.id);
      if (error) falla('NO_SE_PUDO');
      return responder({ ok: true });
    }

    if (accion === 'correo') {         // poner, cambiar o quitar el correo para recuperar la contraseña
      const e = await empleado(b.id);
      const correo = leerCorreo(b.correo);
      const { data: d } = await sv.from('empleado_datos').select('usuario').eq('empleado_id', e.id).single();
      if (correo) { const { data: otro } = await sv.from('empleado_datos').select('empleado_id').eq('correo', correo).neq('empleado_id', e.id).maybeSingle(); if (otro) falla('CORREO_REPETIDO'); }
      if (e.usuario_id) {
        const { error } = await sv.auth.admin.updateUserById(e.usuario_id, { email: correo ?? interno(d!.usuario), email_confirm: true });
        if (error) falla(error.message?.includes('already') ? 'CORREO_REPETIDO' : 'NO_SE_PUDO');
      }
      const { error } = await sv.from('empleado_datos').update({ correo }).eq('empleado_id', e.id);
      if (error) falla('NO_SE_PUDO');
      return responder({ ok: true });
    }

    return responder({ error: 'ACCION_DESCONOCIDA' }, 400);
  } catch (x) {
    if (x instanceof Falla) {
      const estado = x.message === 'SESION_VENCIDA' ? 401 : x.message === 'NO_AUTORIZADO' ? 403 : x.message === 'DEMASIADOS_INTENTOS' ? 429 : 400;
      return responder({ error: x.message }, estado);
    }
    console.error('cuentas', (x as Error)?.name);      // sin datos de la persona en el registro
    return responder({ error: 'NO_SE_PUDO' }, 500);
  }
});
