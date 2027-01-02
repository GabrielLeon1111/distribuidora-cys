// Avisos cortos antes de anular o devolver una factura electrónica: qué se puede hacer y por qué (reglas de la DNIT).
import { useEffect, useState, type ReactNode } from 'react';
import { datos, type EstadoFE } from '../datos';

const H48 = 48 * 3600e3;
const dosCifras = (n: number) => String(n).padStart(2, '0');
const cuando = (ms: number) => { const d = new Date(ms); return `${dosCifras(d.getDate())}/${dosCifras(d.getMonth() + 1)} a las ${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`; };

/** Estado en la DNIT de la factura (null: timbrado de papel o todavía cargando). */
export function useEstadoFE(facturaId: string | null | undefined) {
  const [e, setE] = useState<EstadoFE | null>(null);
  useEffect(() => {
    let vale = true; setE(null);
    if (facturaId) datos.sifenDeFactura(facturaId).then(x => { if (vale) setE(x); }, () => undefined);
    return () => { vale = false; };
  }, [facturaId]);
  return e;
}

export interface AvisoFE { t: string; no: boolean }

export function avisoAnular(e: EstadoFE | null): AvisoFE | null {
  if (!e) return null;
  switch (e.estado) {
    case 'aprobado': {
      const hasta = Date.parse(e.aprobadoEn ?? '') + H48;
      if (!Number.isFinite(hasta)) return null;
      return Date.now() < hasta
        ? { t: `Se puede anular hasta el ${cuando(hasta)}. La DNIT solo deja anular en las 48 horas después de aprobarla; después se hace una devolución.`, no: false }
        : { t: 'Ya no se puede anular: pasaron más de 48 horas desde que la DNIT la aprobó. Hacé una devolución; sale una nota de crédito.', no: true };
    }
    case 'enviado': return { t: 'La DNIT todavía la está revisando. Esperá unos minutos para anularla.', no: true };
    case 'por_firmar': case 'firmado': return { t: 'Todavía no llegó a la DNIT. Al anularla, se le avisa que ese número no se usó.', no: false };
    case 'rechazado': return { t: 'La DNIT la rechazó. Al anularla, se le avisa que ese número no se usó.', no: false };
    default: return null;
  }
}

export function avisoDevolver(e: EstadoFE | null): AvisoFE | null {
  if (!e) return null;
  if (e.estado === 'enviado' || e.estado === 'por_firmar' || e.estado === 'firmado')
    return { t: 'La DNIT todavía no aprobó esta factura. Esperá unos minutos para hacer la devolución.', no: true };
  if (e.estado === 'rechazado')
    return { t: 'La DNIT rechazó esta factura. El administrador la tiene que corregir antes de hacer la devolución.', no: true };
  if (e.estado !== 'aprobado') return null;
  if (e.sinNombre) {
    const anulable = Date.now() < Date.parse(e.aprobadoEn ?? '') + H48;
    return { t: 'Es una venta sin nombre: la DNIT no acepta notas de crédito sin cliente, así que no se puede devolver.'
      + (anulable ? ' Como es de las últimas 48 horas, se puede anular.' : ''), no: true };
  }
  return { t: 'Con la devolución sale una nota de crédito electrónica con lo devuelto.', no: false };
}

export const AvisoFEp = ({ a }: { a: AvisoFE | null }) => a ? <p className={`avfe ${a.no ? 'no' : ''}`} role="status">{a.t}</p> : null;

/** Para usar el aviso donde no se puede llamar a un hook (dentro de un switch): children recibe el aviso. */
export function ConAvisoFE({ id, para, children }: { id: string | null | undefined; para: 'anular' | 'devolver'; children: (a: AvisoFE | null) => ReactNode }) {
  const e = useEstadoFE(id);
  return <>{children(para === 'anular' ? avisoAnular(e) : avisoDevolver(e))}</>;
}
