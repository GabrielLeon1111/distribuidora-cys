// Edge Function "cuentas": lo que la web no puede hacer con su clave pública.
// Crea la cuenta de un empleado, le da una contraseña provisoria nueva, lo restaura o le cambia el usuario.
// Solo la usa un administrador activo. La clave de servicio la pone Supabase en el entorno: no está en el código.
// El usuario se entra como "usuario"; por dentro el correo es usuario@cys.invalid (no se manda ningún correo).
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ROLES = ['administrador', 'cajero', 'preparador', 'vendedor'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const correo = (usuario: string) => `${usuario}@cys.invalid`;
const provisoria = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Falla extends Error {}
const falla = (codigo: string): never => { throw new Falla(codigo); };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder({ error: 'NO_AUTORIZADO' }, 405);
  const sv = createClient(URL, SERVICIO, { auth: { persistSession: false } });
  try {
    // ---- quién llama: tiene que ser un administrador activo ----
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: u } = await sv.auth.getUser(jwt);
    if (!u?.user) falla('NO_AUTORIZADO');
    const { data: yo } = await sv.from('empleados').select('id, rol, estado').eq('usuario_id', u!.user!.id).maybeSingle();
    if (!yo || yo.rol !== 'administrador' || yo.estado !== 'activo') falla('NO_AUTORIZADO');

    const b = await req.json().catch(() => ({}));
    const accion = String(b.accion ?? '');

    // Para lo delicado se vuelve a pedir la contraseña del administrador
    const confirmar = async () => {
      const { data: d } = await sv.from('empleado_datos').select('usuario').eq('empleado_id', yo!.id).single();
      const prueba = createClient(URL, ANON, { auth: { persistSession: false } });
      const { error } = await prueba.auth.signInWithPassword({ email: correo(d!.usuario), password: String(b.miClave ?? '') });
      if (error) falla('TU_CLAVE_NO_ES_ESA');
    };
    const empleado = async (id: unknown) => {
      const { data: e } = await sv.from('empleados').select('id, usuario_id, estado, nombre').eq('id', Number(id)).maybeSingle();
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
      if (nombre.length < 2 || nombre.length > 60) falla('FALTA_EL_NOMBRE');
      if (!/^[a-z0-9._-]{3,20}$/.test(usuario)) falla('USUARIO_NO_VALIDO');
      if (!ROLES.includes(rol)) falla('ELEGI_EL_ROL');
      const { data: hay } = await sv.from('empleado_datos').select('empleado_id').eq('usuario', usuario).maybeSingle();
      if (hay) falla('USUARIO_REPETIDO');
      const clave = provisoria();
      const { data: nu, error: e1 } = await sv.auth.admin.createUser({ email: correo(usuario), password: clave, email_confirm: true });
      if (e1 || !nu.user) falla(e1?.message?.includes('already') ? 'USUARIO_REPETIDO' : 'NO_SE_PUDO');
      const { data: em, error: e2 } = await sv.from('empleados').insert({ nombre, rol, usuario_id: nu.user!.id }).select('id').single();
      const { error: e3 } = e2 ? { error: e2 } : await sv.from('empleado_datos').insert({ empleado_id: em!.id, usuario, telefono });
      if (e2 || e3) {
        if (em) await sv.from('empleados').update({ estado: 'eliminado', usuario_id: null }).eq('id', em.id);
        await sv.auth.admin.deleteUser(nu.user!.id);
        falla((e2 ?? e3)!.code === '23505' ? 'NOMBRE_REPETIDO' : 'NO_SE_PUDO');
      }
      return responder({ id: em!.id, clave });
    }

    if (accion === 'clave') {          // contraseña provisoria nueva para otro empleado
      await confirmar();
      const e = await empleado(b.id);
      if (e.id === yo!.id) falla('NO_PODES_CAMBIAR_TU_PROPIA_CUENTA');
      if (e.estado === 'eliminado' || !e.usuario_id) falla('EMPLEADO_NO_ENCONTRADO');
      const clave = await nuevaClave(e.usuario_id!);
      await sv.from('empleado_datos').update({ debe_cambiar_clave: true }).eq('empleado_id', e.id);
      return responder({ clave });
    }

    if (accion === 'restaurar') {
      const e = await empleado(b.id);
      if (e.estado !== 'eliminado' || !e.usuario_id) falla('EMPLEADO_NO_ENCONTRADO');
      const { error } = await sv.from('empleados').update({ estado: 'activo' }).eq('id', e.id);
      if (error) falla(error.code === '23505' ? 'NOMBRE_REPETIDO' : 'NO_SE_PUDO');
      const clave = await nuevaClave(e.usuario_id!);
      await sv.from('empleado_datos').update({ debe_cambiar_clave: true }).eq('empleado_id', e.id);
      await sv.from('permisos_quitados').delete().eq('empleado_id', e.id);
      return responder({ clave });
    }

    if (accion === 'usuario') {        // cambió el usuario para entrar: también el correo interno
      const e = await empleado(b.id);
      const usuario = String(b.usuario ?? '').trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,20}$/.test(usuario)) falla('USUARIO_NO_VALIDO');
      const { data: hay } = await sv.from('empleado_datos').select('empleado_id').eq('usuario', usuario).neq('empleado_id', e.id).maybeSingle();
      if (hay) falla('USUARIO_REPETIDO');
      if (e.usuario_id) {
        const { error } = await sv.auth.admin.updateUserById(e.usuario_id, { email: correo(usuario), email_confirm: true });
        if (error) falla('NO_SE_PUDO');
      }
      const { error } = await sv.from('empleado_datos').update({ usuario }).eq('empleado_id', e.id);
      if (error) falla('NO_SE_PUDO');
      return responder({ ok: true });
    }

    return responder({ error: 'ACCION_DESCONOCIDA' }, 400);
  } catch (x) {
    if (x instanceof Falla) return responder({ error: x.message }, x.message === 'NO_AUTORIZADO' ? 403 : 400);
    console.error(x);
    return responder({ error: 'NO_SE_PUDO' }, 500);
  }
});
