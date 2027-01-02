// El trabajo con SIFEN: firmar lo pendiente, mandarlo por lote, consultar resultados y mandar eventos.
// Todo pasa por las funciones de db/13 (clave de servicio). La base y la conexión con la DNIT se reciben
// de afuera, así se prueba sin red (ver trabajo.test.ts).
import { firmarDE, type Certificado } from '../_sifen/firma.ts';
import { firmarEvento, type Evento } from '../_sifen/eventos.ts';
import { aprobado, consultarDE, consultarLote, enviarEventos, enviarLote, horaAsuncion, type Transporte } from '../_sifen/soap.ts';
import { documentoDeCyS, emisorDeCyS, type DocumentoCyS, type EmisorCyS } from '../_sifen/desde_cys.ts';
import { bloques, leer } from '../_sifen/xml.ts';
import type { Ambiente } from '../_sifen/qr.ts';

export interface Db { rpc<T = unknown>(funcion: string, args?: Record<string, unknown>): Promise<T> }
export interface Config {
  cert: Certificado;
  csc: { id: string; valor: string };
  transporte: Transporte;
  ahora?: () => Date;
}
export interface Resumen { firmados: number; lotes: number; consultados: number; resultados: number; eventos: number; errores: string[] }

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 400);
let ultimoId = 0;
/** dId de cada envío: 15 dígitos como máximo, siempre creciente. */
const nuevoId = () => (ultimoId = Math.max(ultimoId + 1, Date.now() * 10 + Math.floor(Math.random() * 10)));

async function emisor(db: Db) {
  const e = await db.rpc<EmisorCyS>('sifen_emisor');
  return e.ambiente === 'apagado' ? null : emisorDeCyS(e);
}

export async function firmarPendientes(db: Db, cfg: Config, r: Resumen, limite = 50) {
  const em = await emisor(db);
  if (!em) return;
  const docs = await db.rpc<DocumentoCyS[]>('sifen_por_firmar', { p_limite: limite });
  for (const d of docs) {
    try {
      const doc = documentoDeCyS(em.ambiente, em.emisor, d, horaAsuncion(cfg.ahora?.()));
      const f = await firmarDE(doc, cfg.cert, cfg.csc);
      await db.rpc('sifen_firmado', { p_id: d.id, p_cdc: f.cdc, p_xml: f.xml, p_qr: f.qr });
      r.firmados++;
    } catch (e) {
      const m = mensaje(e);
      if (m.includes('NO_SE_PUEDE_GUARDAR_LA_FIRMA')) continue;   // lo firmó otro al mismo tiempo, o se anuló
      r.errores.push(`documento ${d.id}: ${m}`);
      await db.rpc('sifen_error', { p_id: d.id, p_error: m });
    }
  }
}

export async function enviarLotes(db: Db, cfg: Config, amb: Ambiente, r: Resumen, maxLotes = 4) {
  for (const tipo of [1, 5]) {
    for (let n = 0; n < maxLotes; n++) {
      const docs = await db.rpc<{ id: number; cdc: string; xml: string }[]>('sifen_para_enviar', { p_tipo: tipo });
      if (!docs.length) break;
      const ids = docs.map(d => d.id);
      const devolver = async (m: string) => {
        r.errores.push(`lote de ${ids.length}: ${m}`);
        for (const id of ids) { await db.rpc('sifen_no_llego', { p_id: id }); await db.rpc('sifen_error', { p_id: id, p_error: m }); }
      };
      try {
        const resp = await enviarLote(cfg.transporte, amb, nuevoId(), docs.map(d => d.xml));
        if (resp.codigo === '0300' && resp.lote) {
          await db.rpc('sifen_lote_enviado', { p_ids: ids, p_tipo: tipo, p_numero: resp.lote });
          r.lotes++;
        } else { await devolver(`${resp.codigo} ${resp.mensaje}`); break; }
      } catch (e) { await devolver(mensaje(e)); return; }   // sin conexión: se prueba en la próxima vuelta
    }
  }
}

export async function consultarLotes(db: Db, cfg: Config, amb: Ambiente, r: Resumen) {
  const lotes = await db.rpc<{ id: number; numero: string }[]>('sifen_lotes_a_consultar');
  for (const l of lotes) {
    try {
      const c = await consultarLote(cfg.transporte, amb, nuevoId(), l.numero);
      await db.rpc('sifen_lote_consultado', { p_lote: l.id, p_codigo: c.codigo, p_mensaje: c.mensaje });
      r.consultados++;
      if (c.codigo !== '0362') continue;
      for (const x of c.resultados) {
        await db.rpc('sifen_resultado', { p_cdc: x.cdc, p_estado: x.estado, p_protocolo: x.protocolo, p_mensajes: x.mensajes });
        r.resultados++;
      }
    } catch (e) { r.errores.push(`lote ${l.numero}: ${mensaje(e)}`); return; }
  }
}

/** Lo enviado que quedó sin respuesta: se pregunta por CDC. */
export async function consultarSueltos(db: Db, cfg: Config, amb: Ambiente, r: Resumen) {
  const docs = await db.rpc<{ id: number; cdc: string }[]>('sifen_sin_respuesta');
  for (const d of docs) {
    try {
      const c = await consultarDE(cfg.transporte, amb, nuevoId(), d.cdc);
      const estado = c.contenido ? leer(c.contenido, 'dEstRes') : null;
      if (c.encontrado && estado) {
        const mensajes = bloques(c.contenido!, 'gResProc').map(b => ({ codigo: leer(b, 'dCodRes') ?? '', mensaje: leer(b, 'dMsgRes') ?? '' }));
        await db.rpc('sifen_resultado', { p_cdc: d.cdc, p_estado: estado, p_protocolo: leer(c.contenido!, 'dProtAut'), p_mensajes: mensajes });
        r.resultados++;
      } else if (c.codigo === '0420') {
        await db.rpc('sifen_no_llego', { p_id: d.id });   // la DNIT no lo tiene: vuelve a salir en un lote
      }
    } catch (e) { r.errores.push(`consulta ${d.cdc}: ${mensaje(e)}`); return; }
  }
}

interface EventoCyS {
  id: number; tipo: 'cancelacion' | 'inutilizacion'; cdc: string | null; motivo: string; timbrado: string; establecimiento: string;
  punto: string; serie: string | null; desde: number; hasta: number; tipoDE: 1 | 5;
}

export async function mandarEventos(db: Db, cfg: Config, amb: Ambiente, r: Resumen) {
  const evs = await db.rpc<EventoCyS[]>('sifen_eventos_pendientes');
  if (!evs.length) return;
  const firmados: { id: number; xml: string }[] = [];
  for (const e of evs) {
    const ev: Evento = e.tipo === 'cancelacion'
      ? { tipo: 'cancelacion', cdc: e.cdc ?? '', motivo: e.motivo }
      : { tipo: 'inutilizacion', timbrado: e.timbrado, establecimiento: e.establecimiento, punto: e.punto, desde: e.desde, hasta: e.hasta, tipoDE: e.tipoDE, motivo: e.motivo, serie: e.serie };
    try { firmados.push({ id: e.id, xml: await firmarEvento(ev, e.id, horaAsuncion(cfg.ahora?.()), cfg.cert) }); }
    catch (x) { r.errores.push(`evento ${e.id}: ${mensaje(x)}`); await db.rpc('sifen_evento_error', { p_id: e.id, p_error: mensaje(x) }); }
  }
  if (!firmados.length) return;
  try {
    const res = await enviarEventos(cfg.transporte, amb, nuevoId(), firmados.map(f => f.xml));
    for (const f of firmados) {
      const x = res.find(y => y.cdc === String(f.id));
      if (x) { await db.rpc('sifen_evento_resultado', { p_id: f.id, p_aprobado: aprobado(x), p_respuesta: { estado: x.estado, protocolo: x.protocolo, mensajes: x.mensajes } }); r.eventos++; }
      else await db.rpc('sifen_evento_error', { p_id: f.id, p_error: 'SIN_RESPUESTA' });
    }
  } catch (e) {
    r.errores.push(`eventos: ${mensaje(e)}`);
    for (const f of firmados) await db.rpc('sifen_evento_error', { p_id: f.id, p_error: mensaje(e) });
  }
}

/** Una vuelta completa (la llama el cron cada 5 minutos). */
export async function trabajar(db: Db, cfg: Config): Promise<Resumen> {
  const r: Resumen = { firmados: 0, lotes: 0, consultados: 0, resultados: 0, eventos: 0, errores: [] };
  const em = await emisor(db);
  if (!em) return r;
  await firmarPendientes(db, cfg, r);
  await consultarLotes(db, cfg, em.ambiente, r);      // primero lo viejo: así las notas de crédito encuentran su factura aprobada
  await consultarSueltos(db, cfg, em.ambiente, r);
  await enviarLotes(db, cfg, em.ambiente, r);
  await mandarEventos(db, cfg, em.ambiente, r);
  return r;
}
