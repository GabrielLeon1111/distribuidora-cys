// Edge Function "sifen": firma y manda a la DNIT las facturas y notas de crédito electrónicas (db/13, docs/SIFEN.md).
//   firmar    la web la llama apenas emite (cajero o administrador): firma lo pendiente para imprimir el KuDE con su QR.
//   trabajar  el cron cada 5 minutos (encabezado x-cron) o el administrador: firma, manda lotes, consulta y manda eventos.
// Secretos (Supabase → Edge Functions → Secrets). Nada de esto va en el código, la base, la web ni la app:
//   SIFEN_CERT_PEM, SIFEN_CLAVE_PEM   certificado del emisor y su clave (PKCS#8), en PEM
//   SIFEN_ID_CSC, SIFEN_CSC           código de seguridad del contribuyente (Marangatu)
//   SIFEN_CRON                        clave que manda el cron (la misma que el secreto sifen_cron de Vault)
//   ORIGENES                          desde dónde la puede llamar la web
// Se publica sin verificar el JWT (el cron no tiene sesión); acá se revisa la sesión o la clave del cron.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { transporteDeno } from '../_sifen/soap.ts';
import { firmarPendientes, trabajar, type Config, type Db, type Resumen } from './trabajo.ts';

const URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ORIGENES = (Deno.env.get('ORIGENES') ?? 'http://localhost:5173,http://localhost:4317').split(',').map(s => s.trim()).filter(Boolean);
const CRON = Deno.env.get('SIFEN_CRON') ?? '';

class Falla extends Error {}
const falla = (codigo: string): never => { throw new Falla(codigo); };

/** Compara sin filtrar cuánto coincide por el tiempo que tarda. */
function igual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

function config(): Config {
  const cert = Deno.env.get('SIFEN_CERT_PEM'), clave = Deno.env.get('SIFEN_CLAVE_PEM');
  const id = Deno.env.get('SIFEN_ID_CSC'), valor = Deno.env.get('SIFEN_CSC');
  if (!cert || !clave || !id || !valor) falla('SIFEN_SIN_CERTIFICADO');
  return { cert: { certPem: cert!, clavePem: clave! }, csc: { id: id!, valor: valor! }, transporte: transporteDeno(cert!, clave!) };
}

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
  if (origen && !ORIGENES.includes(origen)) return responder({ error: 'NO_AUTORIZADO' }, 403);
  if (req.method !== 'POST') return responder({ error: 'NO_AUTORIZADO' }, 405);
  if (Number(req.headers.get('Content-Length') ?? 0) > 10_000) return responder({ error: 'DATOS_NO_VALIDOS' }, 413);

  const sv = createClient(URL, SERVICIO, { auth: { persistSession: false, autoRefreshToken: false } });
  const db: Db = {
    async rpc<T>(f: string, a?: Record<string, unknown>) {
      const { data, error } = await sv.rpc(f, a ?? {});
      if (error) throw new Error(error.message);   // los mensajes de db/13 son códigos
      return data as T;
    },
  };

  try {
    const b = await req.json().catch(() => ({}));
    const accion = String(b?.accion ?? '');
    const delCron = CRON.length >= 32 && igual(req.headers.get('x-cron') ?? '', CRON);

    // Sin cron: la sesión de un cajero o administrador activo (con el código, si el administrador lo usa)
    let rol: string | null = null;
    if (!delCron) {
      const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      if (!jwt) falla('NO_AUTORIZADO');
      const comoYo = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${jwt}` } } });
      const { data, error } = await comoYo.rpc('mi_cuenta');
      rol = error ? null : (data as { rol?: string } | null)?.rol ?? null;
      if (rol !== 'administrador' && rol !== 'cajero') falla('NO_AUTORIZADO');
    }

    if (accion === 'firmar') {
      const r: Resumen = { firmados: 0, lotes: 0, consultados: 0, resultados: 0, eventos: 0, errores: [] };
      await firmarPendientes(db, config(), r, 20);
      return responder({ ok: true, firmados: r.firmados, errores: r.errores.length });
    }
    if (accion === 'trabajar') {
      if (!delCron && rol !== 'administrador') falla('NO_AUTORIZADO');
      const r = await trabajar(db, config());
      if (r.errores.length) console.error('sifen', r.errores.join(' | '));
      return responder({ ok: true, ...r, errores: r.errores.length });
    }
    falla('DATOS_NO_VALIDOS');
  } catch (e) {
    if (e instanceof Falla) return responder({ error: e.message }, e.message === 'NO_AUTORIZADO' ? 403 : 400);
    console.error('sifen', e instanceof Error ? e.message : e);
    return responder({ error: 'NO_SE_PUDO' }, 500);
  }
  return responder({ error: 'NO_SE_PUDO' }, 500);
});
