// CDC: el código de 44 dígitos que identifica cada documento electrónico (Manual Técnico v150, §10.1 a §10.3).
// Sin dependencias: corre igual en Deno (Edge Functions) y en Node 24.

/** Dígito verificador módulo 11 de la SET (RUC y CDC). Una letra cuenta como su código ASCII (Manual, campo A002). */
export function dvMod11(numero: string, baseMax = 11): number {
  const digitos = [...numero.toUpperCase()].map(c => (c >= '0' && c <= '9' ? c : String(c.charCodeAt(0)))).join('');
  let k = 2, total = 0;
  for (let i = digitos.length - 1; i >= 0; i--) {
    total += Number(digitos[i]) * k;
    k = k >= baseMax ? 2 : k + 1;
  }
  const resto = total % 11;
  return resto > 1 ? 11 - resto : 0;
}

/** Tipos de documento electrónico (campo C002). CyS usa 1 (factura) y 5 (nota de crédito). */
export const TIPO_DE = { factura: 1, autofactura: 4, notaCredito: 5, notaDebito: 6, notaRemision: 7 } as const;

export interface DatosCdc {
  tipo: number;               // C002
  ruc: string;                // RUC del emisor sin DV, hasta 8 caracteres
  dvRuc: number;              // D102
  establecimiento: string;    // C005, 3 dígitos
  punto: string;              // C006, 3 dígitos
  numero: number;             // C007, 1 a 9999999
  tipoContribuyente: 1 | 2;   // D103: 1 persona física, 2 persona jurídica
  fechaEmision: string;       // D002, AAAA-MM-DD... (se toman los primeros 10)
  tipoEmision: 1 | 2;         // B002: 1 normal, 2 contingencia
  codigoSeguridad: string;    // B004, 9 dígitos
}

const ceros = (v: string | number, n: number) => String(v).padStart(n, '0');

/** Arma el CDC (44 caracteres) con su dígito verificador al final. */
export function armarCdc(d: DatosCdc): string {
  const partes: [string, number][] = [
    [ceros(d.tipo, 2), 2], [ceros(d.ruc, 8), 8], [String(d.dvRuc), 1], [d.establecimiento, 3], [d.punto, 3],
    [ceros(d.numero, 7), 7], [String(d.tipoContribuyente), 1], [d.fechaEmision.slice(0, 10).replaceAll('-', ''), 8],
    [String(d.tipoEmision), 1], [d.codigoSeguridad, 9],
  ];
  for (const [v, n] of partes) if (v.length !== n) throw new Error('CDC_DATO_INVALIDO');
  const base = partes.map(p => p[0]).join('');
  if (!/^\d{43}$/.test(base)) throw new Error('CDC_DATO_INVALIDO');
  return base + dvMod11(base);
}

/** true si los 44 caracteres tienen el dígito verificador correcto. */
export const cdcValido = (cdc: string) => /^\d{44}$/.test(cdc) && dvMod11(cdc.slice(0, 43)) === Number(cdc[43]);

/** Como se muestra en el KuDE: grupos de 4. */
export const cdcLegible = (cdc: string) => cdc.replace(/(.{4})(?=.)/g, '$1 ');

/**
 * Código de seguridad (B004, §10.3): 9 dígitos al azar, distinto para cada documento,
 * nunca 000000000 ni igual al número del documento.
 */
export function codigoSeguridad(numeroDocumento?: number): string {
  const u = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(u);
    const n = u[0] % 1_000_000_000;   // el sesgo del módulo es despreciable para este uso
    if (n === 0 || n === numeroDocumento) continue;
    return ceros(n, 9);
  }
}
