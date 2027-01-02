// Arma el <DE> de una factura o nota de crédito de CyS según DE_v150.xsd, el Manual v150 y las Notas Técnicas.
// El orden de las etiquetas es el del XSD. Sale en forma canónica, listo para firmar (ver firma.ts).
import { armarCdc, dvMod11 } from './cdc.ts';
import { ivaItem, totales, type Tasa } from './montos.ts';
import { g, v } from './xml.ts';
import type { Ambiente } from './qr.ts';

export const NS_SIFEN = 'http://ekuatia.set.gov.py/sifen/xsd';

/** Texto obligatorio en el ambiente de pruebas (Guía de Pruebas): va como nombre del emisor y en el primer ítem. */
export const TEXTO_PRUEBA = 'DOCUMENTO ELECTRÓNICO SIN VALOR COMERCIAL NI FISCAL - GENERADO EN AMBIENTE DE PRUEBA';

export interface Lugar { codigo: number; descripcion: string }
export interface Emisor {
  ruc: string;                       // sin DV, sin ceros a la izquierda
  dv: number;
  tipoContribuyente: 1 | 2;          // 1 persona física, 2 persona jurídica
  tipoRegimen?: number | null;       // Tabla 1 (opcional)
  razonSocial: string;
  nombreFantasia?: string | null;
  direccion: string;
  numeroCasa: string;                // '0' si no tiene
  departamento: Lugar;
  distrito?: Lugar | null;
  ciudad: Lugar;
  telefono: string;
  correo: string;
  actividades: { codigo: string; descripcion: string }[];
}
export interface Timbrado { numero: string; establecimiento: string; punto: string; inicio: string; serie?: string | null }

/** Receptor, según lo que CyS guardó en la factura. */
export type Receptor =
  | { tipo: 'ruc'; ruc: string; dv: number; tipoContribuyente: 1 | 2; nombre: string; correo?: string | null }
  | { tipo: 'cedula'; numero: string; nombre: string; correo?: string | null }
  | { tipo: 'innominado' };

export interface Item {
  codigo: string;
  descripcion: string;
  detalle?: string | null;           // va en dInfItem
  unidad: number;                    // código de Unidades_Medida (77 unidad, 113 docena, 131 caja…)
  cantidad: number;
  precio: number;                    // precio de la unidad vendida, IVA incluido, guaraníes
  iva: Tasa;
}

export type MetodoPago = 'efectivo' | 'transferencia' | 'tarjeta_debito' | 'tarjeta_credito' | 'credito_a_favor';
export type Condicion =
  | { tipo: 'contado'; pagos: { metodo: MetodoPago; monto: number }[] }
  | { tipo: 'credito'; plazo: string };                 // p. ej. '30 días'

interface Comun {
  ambiente: Ambiente;
  emisor: Emisor;
  timbrado: Timbrado;
  numero: number;                    // correlativo, 1 a 9999999
  fechaEmision: string;              // AAAA-MM-DDThh:mm:ss, hora de Asunción
  fechaFirma: string;                // AAAA-MM-DDThh:mm:ss, hora de Asunción, antes del envío
  codigoSeguridad: string;           // 9 dígitos
  receptor: Receptor;
  items: Item[];
}
export type Documento =
  | (Comun & { tipo: 'factura'; condicion: Condicion })
  | (Comun & { tipo: 'notaCredito'; cdcFactura: string });

const UNIDADES: Record<number, string> = {
  77: 'UNI', 113: 'DOC', 121: 'PAR', 131: 'BX', 133: 'PK', 134: 'BG', 135: 'DPC', 137: 'BL', 83: 'kg', 89: 'LT', 86: 'g', 88: 'ML', 87: 'm', 127: 'RO',
};
const PAGO: Record<MetodoPago, [number, string]> = {
  efectivo: [1, 'Efectivo'],
  tarjeta_credito: [3, 'Tarjeta de crédito'],
  tarjeta_debito: [4, 'Tarjeta de débito'],
  transferencia: [5, 'Transferencia'],
  credito_a_favor: [14, 'Compensación'],   // saldo a favor de una nota de crédito aplicado a la deuda
};
const DOC_RECEPTOR: Record<number, string> = { 1: 'Cédula paraguaya', 5: 'Innominado' };

/** RUC del receptor guardado por CyS ('1234567-8'). Sin guion es cédula; el genérico 44444401-7 es "sin nombre". */
export function receptorDeCyS(ruc: string, nombre: string, tipoContribuyente?: 1 | 2 | null, correo?: string | null): Receptor {
  const r = ruc.trim();
  if (r === '' || /^44444401(-7)?$/.test(r)) return { tipo: 'innominado' };
  const m = r.match(/^(\d{1,8})-(\d)$/);
  if (m) {
    const base = String(Number(m[1]));
    if (dvMod11(base) !== Number(m[2])) throw new Error('RUC_DEL_CLIENTE_NO_VALIDO');
    // El tipo lo fija el cliente; si falta, los RUC de empresas empiezan en 80.000.000
    return { tipo: 'ruc', ruc: base, dv: Number(m[2]), tipoContribuyente: tipoContribuyente ?? (Number(base) >= 80_000_000 ? 2 : 1), nombre, correo };
  }
  if (/^\d{1,20}$/.test(r)) return { tipo: 'cedula', numero: String(Number(r)), nombre, correo };
  throw new Error('RUC_DEL_CLIENTE_NO_VALIDO');
}

function gDatRec(r: Receptor): string {
  const pais = [v('cPaisRec', 'PRY'), v('dDesPaisRe', 'Paraguay')];
  if (r.tipo === 'ruc') return g('gDatRec', [
    v('iNatRec', 1), v('iTiOpe', 1), ...pais, v('iTiContRec', r.tipoContribuyente), v('dRucRec', r.ruc), v('dDVRec', r.dv),
    v('dNomRec', r.nombre), v('dEmailRec', r.correo),
  ]);
  if (r.tipo === 'cedula') return g('gDatRec', [
    v('iNatRec', 2), v('iTiOpe', 2), ...pais, v('iTipIDRec', 1), v('dDTipIDRec', DOC_RECEPTOR[1]), v('dNumIDRec', r.numero),
    v('dNomRec', r.nombre), v('dEmailRec', r.correo),
  ]);
  return g('gDatRec', [
    v('iNatRec', 2), v('iTiOpe', 2), ...pais, v('iTipIDRec', 5), v('dDTipIDRec', DOC_RECEPTOR[5]), v('dNumIDRec', '0'), v('dNomRec', 'Sin Nombre'),
  ]);
}

function gEmis(e: Emisor, ambiente: Ambiente): string {
  if (!e.actividades.length) throw new Error('FALTA_LA_ACTIVIDAD_DEL_EMISOR');
  return g('gEmis', [
    v('dRucEm', e.ruc), v('dDVEmi', e.dv), v('iTipCont', e.tipoContribuyente), v('cTipReg', e.tipoRegimen ?? null),
    v('dNomEmi', ambiente === 'prueba' ? TEXTO_PRUEBA : e.razonSocial), v('dNomFanEmi', e.nombreFantasia ?? null),
    v('dDirEmi', e.direccion), v('dNumCas', e.numeroCasa || '0'),
    v('cDepEmi', e.departamento.codigo), v('dDesDepEmi', e.departamento.descripcion),
    v('cDisEmi', e.distrito?.codigo ?? null), v('dDesDisEmi', e.distrito?.descripcion ?? null),
    v('cCiuEmi', e.ciudad.codigo), v('dDesCiuEmi', e.ciudad.descripcion),
    v('dTelEmi', e.telefono), v('dEmailE', e.correo),
    ...e.actividades.map(a => g('gActEco', [v('cActEco', a.codigo), v('dDesActEco', a.descripcion)])),
  ]);
}

function gCamItem(it: Item, primero: boolean, ambiente: Ambiente): string {
  const uni = UNIDADES[it.unidad];
  if (!uni) throw new Error('UNIDAD_DE_MEDIDA_NO_VALIDA');
  const iva = ivaItem({ cantidad: it.cantidad, precio: it.precio, iva: it.iva });
  const desc = primero && ambiente === 'prueba' ? TEXTO_PRUEBA : it.descripcion;
  return g('gCamItem', [
    v('dCodInt', it.codigo), v('dDesProSer', desc), v('cUniMed', it.unidad), v('dDesUniMed', uni), v('dCantProSer', it.cantidad),
    v('dInfItem', it.detalle ?? null),
    g('gValorItem', [
      v('dPUniProSer', it.precio), v('dTotBruOpeItem', iva.total),
      g('gValorRestaItem', [v('dTotOpeItem', iva.total)]),
    ]),
    g('gCamIVA', [
      v('iAfecIVA', iva.iAfecIVA), v('dDesAfecIVA', iva.iAfecIVA === 1 ? 'Gravado IVA' : 'Exento'), v('dPropIVA', iva.dPropIVA),
      v('dTasaIVA', iva.dTasaIVA), v('dBasGravIVA', iva.dBasGravIVA), v('dLiqIVAItem', iva.dLiqIVAItem), v('dBasExe', iva.dBasExe),
    ]),
  ]);
}

function gCamCond(c: Condicion, total: number): string {
  if (c.tipo === 'credito') return g('gCamCond', [
    v('iCondOpe', 2), v('dDCondOpe', 'Crédito'),
    g('gPagCred', [v('iCondCred', 1), v('dDCondCred', 'Plazo'), v('dPlazoCre', c.plazo)]),
  ]);
  const suma = c.pagos.reduce((t, p) => t + p.monto, 0);
  if (!c.pagos.length || suma !== total) throw new Error('LOS_PAGOS_NO_SUMAN_EL_TOTAL');
  return g('gCamCond', [
    v('iCondOpe', 1), v('dDCondOpe', 'Contado'),
    ...c.pagos.map(p => {
      const [cod, desc] = PAGO[p.metodo];
      return g('gPaConEIni', [
        v('iTiPago', cod), v('dDesTiPag', desc), v('dMonTiPag', p.monto), v('cMoneTiPag', 'PYG'), v('dDMoneTiPag', 'Guarani'),
        // Con tarjeta el grupo es obligatorio. CyS no guarda la marca: 99 "Otro", procesado por POS.
        cod === 3 || cod === 4 ? g('gPagTarCD', [v('iDenTarj', 99), v('dDesDenTarj', 'Otra tarjeta'), v('iForProPa', 1)]) : null,
      ]);
    }),
  ]);
}

function gTotSub(items: Item[]): string {
  const t = totales(items);
  const si = (nombre: keyof typeof t) => (t[nombre] === '0' ? null : v(nombre, t[nombre]));
  return g('gTotSub', [
    si('dSubExe'), si('dSub5'), si('dSub10'),
    v('dTotOpe', t.dTotOpe), v('dTotDesc', 0), v('dTotDescGlotem', 0), v('dTotAntItem', 0), v('dTotAnt', 0),
    v('dPorcDescTotal', 0), v('dDescTotal', 0), v('dAnticipo', 0), v('dRedon', 0), v('dTotGralOpe', t.dTotGralOpe),
    si('dIVA5'), si('dIVA10'), v('dTotIVA', t.dTotIVA), si('dBaseGrav5'), si('dBaseGrav10'), v('dTBasGraIVA', t.dTBasGraIVA),
  ]);
}

export interface DEArmado {
  cdc: string;
  /** <DE> en forma canónica con xmlns, el texto sobre el que se calcula la firma. */
  canonico: string;
  total: number;
  iva: string;
  items: number;
}

/** Arma el <DE>. Valida las reglas de SIFEN que dependen de CyS antes de firmar. */
export function armarDE(d: Documento): DEArmado {
  if (!d.items.length || d.items.length > 999) throw new Error('CANTIDAD_DE_ITEMS_NO_VALIDA');
  if (!/^\d{8}$/.test(d.timbrado.numero) || !/^\d{3}$/.test(d.timbrado.establecimiento) || !/^\d{3}$/.test(d.timbrado.punto)) throw new Error('TIMBRADO_NO_VALIDO');
  if (d.numero < 1 || d.numero > 9_999_999) throw new Error('NUMERO_NO_VALIDO');
  const t = totales(d.items);
  const total = Number(t.dTotGralOpe);
  // NT 024: sin identificar solo por debajo de 7.000.000 Gs. NT 010: la nota de crédito nunca sin identificar.
  if (d.receptor.tipo === 'innominado' && total >= 7_000_000) throw new Error('FALTA_EL_CLIENTE_POR_EL_MONTO');
  if (d.receptor.tipo === 'innominado' && d.tipo === 'notaCredito') throw new Error('LA_NOTA_DE_CREDITO_NECESITA_CLIENTE');

  const tiDE = d.tipo === 'factura' ? 1 : 5;
  const cdc = armarCdc({
    tipo: tiDE, ruc: d.emisor.ruc, dvRuc: d.emisor.dv, establecimiento: d.timbrado.establecimiento, punto: d.timbrado.punto,
    numero: d.numero, tipoContribuyente: d.emisor.tipoContribuyente, fechaEmision: d.fechaEmision, tipoEmision: 1,
    codigoSeguridad: d.codigoSeguridad,
  });
  const dentro = [
    v('dDVId', cdc[43]), v('dFecFirma', d.fechaFirma), v('dSisFact', 1),
    g('gOpeDE', [v('iTipEmi', 1), v('dDesTipEmi', 'Normal'), v('dCodSeg', d.codigoSeguridad)]),
    g('gTimb', [
      v('iTiDE', tiDE), v('dDesTiDE', d.tipo === 'factura' ? 'Factura electrónica' : 'Nota de crédito electrónica'),
      v('dNumTim', d.timbrado.numero), v('dEst', d.timbrado.establecimiento), v('dPunExp', d.timbrado.punto),
      v('dNumDoc', String(d.numero).padStart(7, '0')), v('dSerieNum', d.timbrado.serie ?? null), v('dFeIniT', d.timbrado.inicio),
    ]),
    g('gDatGralOpe', [
      v('dFeEmiDE', d.fechaEmision),
      g('gOpeCom', [
        // iTipTra solo en factura y autofactura (NT 006)
        d.tipo === 'factura' ? v('iTipTra', 1) : null, d.tipo === 'factura' ? v('dDesTipTra', 'Venta de mercadería') : null,
        v('iTImp', 1), v('dDesTImp', 'IVA'), v('cMoneOpe', 'PYG'), v('dDesMoneOpe', 'Guarani'),
      ]),
      gEmis(d.emisor, d.ambiente),
      gDatRec(d.receptor),
    ]),
    g('gDtipDE', [
      d.tipo === 'factura' ? g('gCamFE', [v('iIndPres', 1), v('dDesIndPres', 'Operación presencial')]) : null,
      d.tipo === 'notaCredito' ? g('gCamNCDE', [v('iMotEmi', 2), v('dDesMotEmi', 'Devolución')]) : null,
      d.tipo === 'factura' ? gCamCond(d.condicion, total) : null,
      ...d.items.map((it, i) => gCamItem(it, i === 0, d.ambiente)),
    ]),
    gTotSub(d.items),
    d.tipo === 'notaCredito' ? g('gCamDEAsoc', [v('iTipDocAso', 1), v('dDesTipDocAso', 'Electrónico'), v('dCdCDERef', d.cdcFactura)]) : null,
  ];
  // En C14N exclusiva el namespace por defecto se escribe en <DE> porque lo usa; el atributo va después.
  return { cdc, canonico: g('DE', dentro, [['xmlns', NS_SIFEN], ['Id', cdc]]), total, iva: t.dTotIVA, items: d.items.length };
}
