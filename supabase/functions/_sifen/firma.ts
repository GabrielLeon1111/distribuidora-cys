// Firma XML-DSig enveloped, RSA-SHA256, C14N exclusiva (Manual v150 §7.6 y Nota Técnica 016).
// Solo Web Crypto: corre en Deno (Edge Functions) y en Node. El certificado llega en PEM desde los secretos:
//   openssl pkcs12 -in certificado.p12 -nocerts -nodes | openssl pkey -out clave.pem      (PKCS#8)
//   openssl pkcs12 -in certificado.p12 -clcerts -nokeys | openssl x509 -out certificado.pem
import { armarDE, NS_SIFEN, type Documento } from './de.ts';
import { urlQr } from './qr.ts';
import { g, v, vacio } from './xml.ts';

export const NS_FIRMA = 'http://www.w3.org/2000/09/xmldsig#';
const C14N = 'http://www.w3.org/2001/10/xml-exc-c14n#';

export interface Certificado { clavePem: string; certPem: string }

const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
function pemABytes(pem: string, tipo: string): Uint8Array<ArrayBuffer> {
  const m = pem.match(new RegExp(`-----BEGIN ${tipo}-----([\\s\\S]+?)-----END ${tipo}-----`));
  if (!m) throw new Error(tipo === 'PRIVATE KEY' && /BEGIN RSA PRIVATE KEY/.test(pem) ? 'CLAVE_EN_FORMATO_PKCS1_CONVERTIR_CON_OPENSSL_PKEY' : 'CERTIFICADO_NO_VALIDO');
  return Uint8Array.from(atob(m[1].replace(/\s+/g, '')), c => c.charCodeAt(0));
}

const claves = new Map<string, Promise<CryptoKey>>();
function clave(pem: string) {
  let k = claves.get(pem);
  if (!k) {
    k = crypto.subtle.importKey('pkcs8', pemABytes(pem, 'PRIVATE KEY'), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    claves.set(pem, k);
  }
  return k;
}

/**
 * Firma un elemento ya canónico (con su xmlns escrito) cuyo atributo Id es `id`.
 * Devuelve el <Signature> para ponerlo como hermano del elemento, y el DigestValue (va en el QR).
 */
export async function firmar(canonico: string, id: string, cert: Certificado): Promise<{ signature: string; digest: string }> {
  const digest = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonico)));
  const dentro = [
    vacio('CanonicalizationMethod', [['Algorithm', C14N]]),
    vacio('SignatureMethod', [['Algorithm', 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256']]),
    g('Reference', [
      g('Transforms', [
        vacio('Transform', [['Algorithm', 'http://www.w3.org/2000/09/xmldsig#enveloped-signature']]),
        vacio('Transform', [['Algorithm', C14N]]),
      ]),
      vacio('DigestMethod', [['Algorithm', 'http://www.w3.org/2001/04/xmlenc#sha256']]),
      v('DigestValue', digest),
    ], [['URI', '#' + id]]),
  ];
  // SignedInfo canónico: en C14N exclusiva lleva el xmlns de la firma, que usa.
  const signedInfo = g('SignedInfo', dentro, [['xmlns', NS_FIRMA]]);
  const firma = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await clave(cert.clavePem), new TextEncoder().encode(signedInfo)));
  const certB64 = b64(pemABytes(cert.certPem, 'CERTIFICATE'));
  const signature = g('Signature', [
    g('SignedInfo', dentro), v('SignatureValue', firma),
    g('KeyInfo', [g('X509Data', [v('X509Certificate', certB64)])]),
  ], [['xmlns', NS_FIRMA]]);
  return { signature, digest };
}

/** Quita el xmlns del elemento raíz canónico: en el documento lo hereda del padre, y su forma canónica no cambia. */
export const sinXmlns = (canonico: string, ns: string) => canonico.replace(` xmlns="${ns}"`, '');

export interface DEFirmado { cdc: string; xml: string; qr: string; digest: string; total: number; iva: string; items: number }

/**
 * Arma, firma y agrega el QR. xml es el <rDE> completo (sin declaración XML), tal como se guarda y se manda.
 */
export async function firmarDE(d: Documento, cert: Certificado, csc: { id: string; valor: string }): Promise<DEFirmado> {
  const de = armarDE(d);
  const { signature, digest } = await firmar(de.canonico, de.cdc, cert);
  const receptor = d.receptor.tipo === 'ruc' ? { ruc: d.receptor.ruc } : { documento: d.receptor.tipo === 'cedula' ? d.receptor.numero : '0' };
  const qr = await urlQr({
    ambiente: d.ambiente, cdc: de.cdc, fechaEmision: d.fechaEmision, receptor, total: de.total, iva: de.iva,
    items: de.items, digestValue: digest, idCsc: csc.id, csc: csc.valor,
  });
  const xml = g('rDE', [
    v('dVerFor', 150), sinXmlns(de.canonico, NS_SIFEN), signature, g('gCamFuFD', [v('dCarQR', qr)]),
  ], [['xmlns', NS_SIFEN], ['xmlns:xsi', 'http://www.w3.org/2001/XMLSchema-instance'], ['xsi:schemaLocation', `${NS_SIFEN} siRecepDE_v150.xsd`]]);
  return { cdc: de.cdc, xml, qr, digest, total: de.total, iva: de.iva, items: de.items };
}
