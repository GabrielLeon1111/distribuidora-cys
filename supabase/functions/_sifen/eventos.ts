// Eventos del emisor: cancelación e inutilización (Manual v150 §11, Evento_v150.xsd).
// Cada evento es un <rGesEve> con <rEve Id="n"> firmado; se mandan en <rEnviEventoDe> (ver soap.ts).
import { NS_SIFEN } from './de.ts';
import { firmar, sinXmlns, type Certificado } from './firma.ts';
import { g, v } from './xml.ts';

export type Evento =
  /** Cancelar una factura aprobada: hasta 48 h después de la aprobación (otros documentos, 168 h). */
  | { tipo: 'cancelacion'; cdc: string; motivo: string }
  /** Inutilizar números que no se usaron o cuyo documento fue rechazado: hasta el día 15 del mes siguiente. */
  | {
    tipo: 'inutilizacion'; timbrado: string; establecimiento: string; punto: string;
    desde: number; hasta: number; tipoDE: 1 | 5; motivo: string; serie?: string | null;
  };

const num7 = (n: number) => String(n).padStart(7, '0');

function validar(e: Evento) {
  const m = e.motivo.trim().length;
  if (m < 5 || m > 500) throw new Error('EL_MOTIVO_DEBE_TENER_ENTRE_5_Y_500_LETRAS');
  if (e.tipo === 'cancelacion') {
    if (!/^\d{44}$/.test(e.cdc)) throw new Error('CDC_NO_VALIDO');
  } else {
    if (!/^\d{8}$/.test(e.timbrado) || !/^\d{3}$/.test(e.establecimiento) || !/^\d{3}$/.test(e.punto)) throw new Error('TIMBRADO_NO_VALIDO');
    if (!(e.desde >= 1 && e.hasta >= e.desde && e.hasta <= 9999999)) throw new Error('RANGO_NO_VALIDO');
  }
}

/**
 * Arma y firma un evento. `id` es el número del evento (1 a 9999999999, único por emisor: se toma de la base).
 * `fechaFirma` en hora de Asunción: AAAA-MM-DDThh:mm:ss.
 */
export async function firmarEvento(e: Evento, id: number, fechaFirma: string, cert: Certificado): Promise<string> {
  validar(e);
  if (!Number.isInteger(id) || id < 1 || id > 9999999999) throw new Error('ID_DE_EVENTO_NO_VALIDO');
  const cuerpo = e.tipo === 'cancelacion'
    ? g('rGeVeCan', [v('Id', e.cdc), v('mOtEve', e.motivo)])
    : g('rGeVeInu', [
      v('dNumTim', e.timbrado), v('dEst', e.establecimiento), v('dPunExp', e.punto),
      v('dNumIn', num7(e.desde)), v('dNumFin', num7(e.hasta)), v('iTiDE', e.tipoDE),
      v('mOtEve', e.motivo), v('dSerieNum', e.serie),
    ]);
  const rEve = g('rEve', [v('dFecFirma', fechaFirma), v('dVerFor', 150), g('gGroupTiEvt', [cuerpo])],
    [['xmlns', NS_SIFEN], ['Id', String(id)]]);
  const { signature } = await firmar(rEve, String(id), cert);
  return g('rGesEve', [sinXmlns(rEve, NS_SIFEN), signature]);
}

/** Resultado de un evento en la respuesta (gResProcEVe). */
export interface ResultadoEvento { id: string; estado: string; codigo: string; mensaje: string }
