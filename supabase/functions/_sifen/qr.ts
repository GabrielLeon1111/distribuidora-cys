// Contenido del QR del KuDE (Manual Técnico v150, §13.8, con el cambio de dirección de la Nota Técnica 010).
// El CSC es secreto: solo entra al hash, nunca a la dirección ni a la base de datos.

export type Ambiente = 'prueba' | 'produccion';

export const URL_QR: Record<Ambiente, string> = {
  prueba: 'https://ekuatia.set.gov.py/consultas-test/qr?',
  produccion: 'https://ekuatia.set.gov.py/consultas/qr?',
};

export interface DatosQr {
  ambiente: Ambiente;
  cdc: string;                 // A002
  fechaEmision: string;        // D002, tal cual va en el XML: AAAA-MM-DDThh:mm:ss
  /** Receptor con RUC (D206) o con documento de identidad (D210). */
  receptor: { ruc: string } | { documento: string };
  total: number | string;      // F014 dTotGralOpe (0 si no hay)
  iva: number | string;        // F017 dTotIVA (0 si no hay IVA, Nota Técnica 010)
  items: number;               // cantidad de ítems (E701)
  digestValue: string;         // XS17, en base64 como sale de la firma
  idCsc: string;               // 4 dígitos, p. ej. 0001
  csc: string;                 // 32 caracteres, lo entrega la DNIT
}

const hex = (s: string) => [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join('');

async function sha256Hex(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Dirección completa del QR (con &, sin escapar: al ponerla en el XML, dCarQR, se escribe &amp;). */
export async function urlQr(d: DatosQr): Promise<string> {
  if (!/^\d{4}$/.test(d.idCsc) || d.csc.length !== 32) throw new Error('CSC_INVALIDO');
  const rec = 'ruc' in d.receptor ? `dRucRec=${d.receptor.ruc}` : `dNumIDRec=${d.receptor.documento}`;
  const datos = `nVersion=150&Id=${d.cdc}&dFeEmiDE=${hex(d.fechaEmision)}&${rec}`
    + `&dTotGralOpe=${d.total || 0}&dTotIVA=${d.iva || 0}&cItems=${d.items}`
    + `&DigestValue=${hex(d.digestValue)}&IdCSC=${d.idCsc}`;
  return `${URL_QR[d.ambiente]}${datos}&cHashQR=${await sha256Hex(datos + d.csc)}`;
}
