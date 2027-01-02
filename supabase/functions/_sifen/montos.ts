// IVA por ítem y totales de la factura (grupos E8.2 y F), con las fórmulas de la Nota Técnica 013.
// CyS vende en guaraníes, precios con IVA incluido, sin descuentos ni anticipos, tasa 0, 5 o 10.
// Los montos con decimales van con hasta 8 (formato 1-15p(0-8)); se devuelven como texto para el XML.

export type Tasa = 0 | 5 | 10;
export interface ItemMonto { cantidad: number; precio: number; iva: Tasa }

export interface IvaItem {
  total: number;        // EA008 dTotOpeItem = E727 dTotBruOpeItem (sin descuentos)
  iAfecIVA: 1 | 3;      // 1 gravado, 3 exento
  dPropIVA: number;     // 100 gravado, 0 exento
  dTasaIVA: Tasa;
  dBasGravIVA: string;  // E735
  dLiqIVAItem: string;  // E736
  dBasExe: string;      // E737 (NT 013): 0 salvo gravado parcial, que CyS no usa
}

const ESCALA = 100_000_000n; // 8 decimales

/** a * b / c con 8 decimales, redondeo al más cercano (la DNIT acepta ±0,50 en los cálculos con decimales). */
function dividir(a: bigint, c: bigint): bigint {
  const n = a * ESCALA;
  return (n + c / 2n) / c;
}
/** Texto con punto decimal y sin ceros de más: 1000000, 90909.09090909 */
export function texto(v: bigint): string {
  const s = v < 0n ? '-' : '', a = v < 0n ? -v : v;
  const ent = a / ESCALA, dec = (a % ESCALA).toString().padStart(8, '0').replace(/0+$/, '');
  return s + ent.toString() + (dec ? '.' + dec : '');
}

function enEscala(i: ItemMonto) {
  if (!Number.isSafeInteger(i.cantidad) || !Number.isSafeInteger(i.precio) || i.cantidad <= 0 || i.precio <= 0) throw new Error('MONTO_INVALIDO');
  const total = BigInt(i.cantidad) * BigInt(i.precio);
  if (i.iva === 0) return { total, base: 0n, liq: 0n };
  const t = BigInt(i.iva);
  // E735 = [100 · EA008 · E733] / [10000 + (E734 · E733)], con E733 = 100  →  EA008 · 100 / (100 + tasa)
  // E736 = E735 · tasa / 100  →  EA008 · tasa / (100 + tasa)
  return { total, base: dividir(total * 100n, 100n + t), liq: dividir(total * t, 100n + t) };
}

export function ivaItem(i: ItemMonto): IvaItem {
  const e = enEscala(i);
  return {
    total: Number(e.total), iAfecIVA: i.iva === 0 ? 3 : 1, dPropIVA: i.iva === 0 ? 0 : 100, dTasaIVA: i.iva,
    dBasGravIVA: texto(e.base), dLiqIVAItem: texto(e.liq), dBasExe: '0',
  };
}

/** Grupo F (gTotSub) para una factura sin descuentos, anticipos ni redondeo. */
export function totales(items: ItemMonto[]) {
  let exe = 0n, s5 = 0n, s10 = 0n, i5 = 0n, i10 = 0n, b5 = 0n, b10 = 0n;
  for (const it of items) {
    const e = enEscala(it);
    if (it.iva === 0) exe += e.total;
    else if (it.iva === 5) { s5 += e.total; i5 += e.liq; b5 += e.base; }
    else { s10 += e.total; i10 += e.liq; b10 += e.base; }
  }
  const tot = exe + s5 + s10;
  return {
    dSubExe: String(exe), dSubExo: '0', dSub5: String(s5), dSub10: String(s10),
    dTotOpe: String(tot), dTotDesc: '0', dTotDescGlotem: '0', dTotAntItem: '0', dTotAnt: '0',
    dPorcDescTotal: '0', dDescTotal: '0', dAnticipo: '0', dRedon: '0', dTotGralOpe: String(tot),
    dIVA5: texto(i5), dIVA10: texto(i10), dTotIVA: texto(i5 + i10),
    dBaseGrav5: texto(b5), dBaseGrav10: texto(b10), dTBasGraIVA: texto(b5 + b10),
  };
}
