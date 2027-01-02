// Mensajes a los servicios web de SIFEN (Manual v150 §9): SOAP 1.2 sobre TLS 1.2 con certificado de cliente.
// Cada función arma el cuerpo, lo manda por un Transporte y lee la respuesta. El transporte se inyecta
// para poder probar sin red; el real (transporteDeno) usa el certificado del emisor.
import { NS_SIFEN } from './de.ts';
import { bloques, g, leer, v } from './xml.ts';
import type { Ambiente } from './qr.ts';

const BASE: Record<Ambiente, string> = { prueba: 'https://sifen-test.set.gov.py', produccion: 'https://sifen.set.gov.py' };
export const SERVICIO = {
  recibe: '/de/ws/sync/recibe.wsdl',
  lote: '/de/ws/async/recibe-lote.wsdl',
  consultaLote: '/de/ws/consultas/consulta-lote.wsdl',
  consulta: '/de/ws/consultas/consulta.wsdl',
  evento: '/de/ws/eventos/evento.wsdl',
} as const;
export const url = (a: Ambiente, s: keyof typeof SERVICIO) => BASE[a] + SERVICIO[s];

/** Manda un sobre SOAP y devuelve el texto de la respuesta. */
export type Transporte = (url: string, sobre: string) => Promise<string>;

export const sobre = (cuerpo: string) =>
  '<?xml version="1.0" encoding="UTF-8"?>' +
  `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Header/><soap:Body>${cuerpo}</soap:Body></soap:Envelope>`;

/**
 * Transporte real para Deno (Edge Functions): TLS mutuo con el certificado y la clave en PEM.
 * Si la plataforma no deja usar certificado de cliente, falla con SIFEN_SIN_TLS_MUTUO.
 */
export function transporteDeno(certPem: string, clavePem: string, esperaMs = 60_000): Transporte {
  // deno-lint-ignore no-explicit-any
  const D = (globalThis as any).Deno;
  if (!D?.createHttpClient) throw new Error('SIFEN_SIN_TLS_MUTUO');
  const client = D.createHttpClient({ cert: certPem, key: clavePem });
  return async (u, s) => {
    const r = await fetch(u, {
      method: 'POST', body: s, signal: AbortSignal.timeout(esperaMs),
      headers: { 'content-type': 'application/soap+xml; charset=utf-8' },
      // deno-lint-ignore no-explicit-any
      client,
    } as any);
    const texto = await r.text();
    if (!r.ok && !/Envelope/.test(texto)) throw new Error('SIFEN_NO_RESPONDE_' + r.status);
    return texto;
  };
}

/** Si la respuesta es un error SOAP, lo convierte en excepción con el motivo. */
function revisar(resp: string): string {
  if (/<(?:[\w-]+:)?Fault[\s>]/.test(resp)) throw new Error('SIFEN_FALLO: ' + (leer(resp, 'Text') ?? leer(resp, 'faultstring') ?? 'sin detalle'));
  return resp;
}

export interface Mensaje { codigo: string; mensaje: string }
export interface Resultado {
  cdc: string;
  estado: 'Aprobado' | 'Aprobado con observación' | 'Rechazado' | string;
  protocolo: string | null;           // dProtAut, número de transacción
  mensajes: Mensaje[];
}
const mensajes = (x: string): Mensaje[] =>
  bloques(x, 'gResProc').map(b => ({ codigo: leer(b, 'dCodRes') ?? '', mensaje: leer(b, 'dMsgRes') ?? '' }));
const resultado = (x: string): Resultado => ({
  cdc: leer(x, 'id') ?? '', estado: leer(x, 'dEstRes') ?? '', protocolo: leer(x, 'dProtAut'), mensajes: mensajes(x),
});
export const aprobado = (r: Resultado) => r.estado.startsWith('Aprobado');

/** Quita la declaración XML: dentro del sobre o del lote no puede ir. */
const sinDeclaracion = (x: string) => x.replace(/^\s*<\?xml[^>]*\?>\s*/, '');

const dId = (id: number) => {
  if (!Number.isInteger(id) || id < 1 || id > 999999999999999) throw new Error('ID_DE_ENVIO_NO_VALIDO');
  return v('dId', id);
};

// ---------- siRecepDE: un documento, respuesta en el momento ----------
export async function enviarUno(t: Transporte, a: Ambiente, id: number, rDE: string): Promise<Resultado> {
  const r = revisar(await t(url(a, 'recibe'), sobre(`<rEnviDe xmlns="${NS_SIFEN}">${dId(id)}<xDE>${sinDeclaracion(rDE)}</xDE></rEnviDe>`)));
  return resultado(bloques(r, 'rProtDe')[0] ?? r);
}

// ---------- siRecepLoteDE: hasta 50 documentos del mismo tipo, en zip ----------
export const MAX_LOTE = 50;
export const MAX_BYTES_LOTE = 1000 * 1024;

export interface RespuestaLote { codigo: string; mensaje: string; lote: string | null; tiempo: number | null }

/** 0300 = recibido (consultar después de 10 min). Cualquier otro código: el lote no se procesa. */
export async function enviarLote(t: Transporte, a: Ambiente, id: number, rDEs: string[]): Promise<RespuestaLote> {
  if (!rDEs.length || rDEs.length > MAX_LOTE) throw new Error('EL_LOTE_DEBE_TENER_DE_1_A_50_DOCUMENTOS');
  const zip = await comprimir('lote.xml', new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?><rLoteDE>${rDEs.map(sinDeclaracion).join('')}</rLoteDE>`));
  if (zip.length > MAX_BYTES_LOTE) throw new Error('EL_LOTE_PASA_DE_1000_KB');
  const r = revisar(await t(url(a, 'lote'), sobre(`<rEnvioLote xmlns="${NS_SIFEN}">${dId(id)}<xDE>${base64(zip)}</xDE></rEnvioLote>`)));
  const tp = leer(r, 'dTpoProces');
  return { codigo: leer(r, 'dCodRes') ?? '', mensaje: leer(r, 'dMsgRes') ?? '', lote: leer(r, 'dProtConsLote'), tiempo: tp ? Number(tp) : null };
}

// ---------- siResultLoteDE ----------
export interface ResultadoLote { codigo: string; mensaje: string; resultados: Resultado[] }
/** 0360 lote inexistente, 0361 en proceso (volver a consultar), 0362 concluido, 0364 fuera de plazo (consultar por CDC). */
export async function consultarLote(t: Transporte, a: Ambiente, id: number, lote: string): Promise<ResultadoLote> {
  const r = revisar(await t(url(a, 'consultaLote'), sobre(`<rEnviConsLoteDe xmlns="${NS_SIFEN}">${dId(id)}${v('dProtConsLote', lote)}</rEnviConsLoteDe>`)));
  return { codigo: leer(r, 'dCodResLot') ?? '', mensaje: leer(r, 'dMsgResLot') ?? '', resultados: bloques(r, 'gResProcLote').map(resultado) };
}

// ---------- siConsDE: por CDC ----------
export interface ConsultaDE { codigo: string; mensaje: string; encontrado: boolean; contenido: string | null }
/** 0422 = encontrado (contenido trae el DE y su protocolo), 0420 = no existe. */
export async function consultarDE(t: Transporte, a: Ambiente, id: number, cdc: string): Promise<ConsultaDE> {
  const r = revisar(await t(url(a, 'consulta'), sobre(`<rEnviConsDeRequest xmlns="${NS_SIFEN}">${dId(id)}${v('dCDC', cdc)}</rEnviConsDeRequest>`)));
  const codigo = leer(r, 'dCodRes') ?? '';
  return { codigo, mensaje: leer(r, 'dMsgRes') ?? '', encontrado: codigo === '0422', contenido: leer(r, 'xContenDE') };
}

// ---------- siRecepEvento ----------
/** `eventos` son <rGesEve> ya firmados (eventos.ts), hasta 15. */
export async function enviarEventos(t: Transporte, a: Ambiente, id: number, eventos: string[]): Promise<Resultado[]> {
  if (!eventos.length || eventos.length > 15) throw new Error('DE_1_A_15_EVENTOS');
  const cuerpo = g('rEnviEventoDe', [dId(id), g('dEvReg', [g('gGroupGesEve', eventos)])], [['xmlns', NS_SIFEN]]);
  const r = revisar(await t(url(a, 'evento'), sobre(cuerpo)));
  return bloques(r, 'gResProcEVe').map(resultado);
}

// ---------- zip de un solo archivo (deflate) ----------
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = TABLA_CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function deflate(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const s = new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function comprimir(nombre: string, datos: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const n = new TextEncoder().encode(nombre);
  const comp = await deflate(datos);
  const crc = crc32(datos);
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true); // UTF-8
  local.setUint16(8, 8, true); local.setUint16(10, 0, true); local.setUint16(12, 0x21, true);        // deflate, 1980-01-01
  local.setUint32(14, crc, true); local.setUint32(18, comp.length, true); local.setUint32(22, datos.length, true);
  local.setUint16(26, n.length, true); local.setUint16(28, 0, true);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); central.setUint16(6, 20, true);
  central.setUint16(8, 0x0800, true); central.setUint16(10, 8, true); central.setUint16(12, 0, true); central.setUint16(14, 0x21, true);
  central.setUint32(16, crc, true); central.setUint32(20, comp.length, true); central.setUint32(24, datos.length, true);
  central.setUint16(28, n.length, true); // extra, comentario, disco, atributos y offset quedan en 0
  const inicioCentral = 30 + n.length + comp.length;
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, 1, true); fin.setUint16(10, 1, true);
  fin.setUint32(12, 46 + n.length, true); fin.setUint32(16, inicioCentral, true);
  const partes = [new Uint8Array(local.buffer), n, comp, new Uint8Array(central.buffer), n, new Uint8Array(fin.buffer)];
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let o = 0; for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}
export function base64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Fecha y hora de Asunción en el formato de SIFEN (AAAA-MM-DDThh:mm:ss). */
export function horaAsuncion(d = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Asuncion', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
