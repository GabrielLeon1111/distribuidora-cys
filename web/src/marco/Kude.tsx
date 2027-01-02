// KuDE: la factura (o nota de crédito) electrónica impresa, según el Manual Técnico v150 §13.
// Se dibuja con el XML firmado: el Manual no deja poner en el KuDE nada que no esté en el documento electrónico.
// Vista previa, imprimir y PDF. El QR mide 30 mm (el mínimo es 25 mm).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { datos, type DocSifen } from '../datos';
import { mensaje } from '../errores';
import { gs } from '../caja/util';
import { CAMION_PROP, CAMION_SVG, camionPng } from './camion';

const LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CAMION_SVG);

interface ItemK { codigo: string; descripcion: string; unidad: string; cantidad: string; precio: number; descuento: number; tasa: number; total: number }
export interface Kude {
  tipo: 1 | 5; titulo: string; doc: string; numero: string; cdc: string; qr: string; prueba: boolean;
  emisor: { nombre: string; fantasia: string; ruc: string; actividades: string[]; direccion: string; ciudad: string; telefono: string; correo: string };
  timbrado: string; inicio: string; fecha: string; condicion: string; plazo: string; moneda: string; transaccion: string;
  receptor: { doc: string; nombre: string; direccion: string; telefono: string; correo: string };
  items: ItemK[]; exe: number; s5: number; s10: number; total: number; iva5: number; iva10: number; iva: number;
  motivo: string; asociado: string;
}

const num = (x: string | null | undefined) => Number(x ?? 0) || 0;
const fecha = (x: string) => x ? `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)}${x.length > 10 ? ' ' + x.slice(11, 19) : ''}` : '';
export const cdcLegible = (c: string) => c.replace(/(.{4})(?=.)/g, '$1 ');

/** Lee el rDE firmado. Los nombres de las etiquetas son los del Manual (D105, C004, E602…). */
export function leerKude(xml: string): Kude {
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  const uno = (t: string, en: Element | Document = d) => en.getElementsByTagNameNS('*', t)[0]?.textContent?.trim() ?? '';
  const de = d.getElementsByTagNameNS('*', 'DE')[0];
  if (!de) throw new Error('XML_NO_VALIDO');
  const tipo = num(uno('iTiDE')) === 5 ? 5 : 1;
  const rec = d.getElementsByTagNameNS('*', 'gDatRec')[0] ?? d;
  const ruc = uno('dRucRec', rec);
  const items = [...d.getElementsByTagNameNS('*', 'gCamItem')].map((i): ItemK => ({
    codigo: uno('dCodInt', i), descripcion: uno('dDesProSer', i), unidad: uno('dDesUniMed', i), cantidad: uno('dCantProSer', i),
    precio: num(uno('dPUniProSer', i)), descuento: num(uno('dDescItem', i)), tasa: num(uno('dTasaIVA', i)), total: num(uno('dTotOpeItem', i)),
  }));
  const est = uno('dEst'), pun = uno('dPunExp'), nro = uno('dNumDoc');
  const qr = uno('dCarQR');
  return {
    tipo, titulo: tipo === 5 ? 'KuDE de Nota de Crédito Electrónica' : 'KuDE de Factura Electrónica',
    doc: tipo === 5 ? 'Nota de Crédito Electrónica' : 'Factura Electrónica', numero: `${est}-${pun}-${nro}`,
    cdc: de.getAttribute('Id') ?? '', qr, prueba: qr.includes('consultas-test'),
    emisor: {
      nombre: uno('dNomEmi'), fantasia: uno('dNomFanEmi'), ruc: `${uno('dRucEm')}-${uno('dDVEmi')}`, actividades: [...d.getElementsByTagNameNS('*', 'dDesActEco')].map(x => x.textContent?.trim() ?? '').filter(Boolean),
      direccion: [uno('dDirEmi'), uno('dNumCas') !== '0' ? uno('dNumCas') : ''].filter(Boolean).join(' '), ciudad: uno('dDesCiuEmi'),
      telefono: uno('dTelEmi'), correo: uno('dEmailE'),
    },
    timbrado: uno('dNumTim'), inicio: fecha(uno('dFeIniT')), fecha: fecha(uno('dFeEmiDE')),
    condicion: uno('dDCondOpe'), plazo: uno('dPlazoCre'), moneda: uno('cMoneOpe') || 'PYG', transaccion: uno('dDesTipTra'),
    receptor: {
      doc: ruc ? `${ruc}-${uno('dDVRec', rec)}` : uno('dNumIDRec', rec) === '0' ? '' : uno('dNumIDRec', rec),
      nombre: uno('dNomRec', rec), direccion: uno('dDirRec', rec), telefono: uno('dTelRec', rec), correo: uno('dEmailRec', rec),
    },
    items, exe: num(uno('dSubExe')), s5: num(uno('dSub5')), s10: num(uno('dSub10')), total: num(uno('dTotGralOpe')),
    iva5: Math.round(num(uno('dIVA5'))), iva10: Math.round(num(uno('dIVA10'))), iva: Math.round(num(uno('dTotIVA'))),
    motivo: uno('dDesMotEmi'), asociado: uno('dCdCDERef'),
  };
}

const consulta = (k: Kude) => `https://ekuatia.set.gov.py/${k.prueba ? 'consultas-test' : 'consultas'}/`;
const avisos = (k: Kude) => [
  `Consulte la validez de esta ${k.doc} con el número de CDC impreso abajo en: ${consulta(k)}`,
  'ESTE DOCUMENTO ES UNA REPRESENTACIÓN GRÁFICA DE UN DOCUMENTO ELECTRÓNICO (XML)',
  ...(k.tipo === 1 ? ['Si su documento electrónico presenta algún error, podrá solicitar la modificación dentro de las 72 horas siguientes de la emisión de este comprobante.'] : []),
];
const valor = (i: ItemK, t: number) => (i.tasa === t ? gs(i.total) : '0');

/** El papel, igual en pantalla y al imprimir. */
export function PapelKude({ k, qr }: { k: Kude; qr: string }) {
  const e = k.emisor, r = k.receptor;
  return <div className="kude">
    <div className="kd-t">{k.titulo}</div>
    <div className="kd-c">
      <div className="kd-em"><img className="kd-logo" src={LOGO} alt="" />
        <div><b>{e.nombre}</b>{e.fantasia && <span>{e.fantasia}</span>}{e.actividades.map(a => <span key={a}>{a}</span>)}
          {e.direccion && <span>{e.direccion}</span>}{e.ciudad && <span>Ciudad: {e.ciudad}</span>}
          {e.telefono && <span>Teléfono: {e.telefono}</span>}{e.correo && <span>{e.correo}</span>}</div></div>
      <div className="kd-tim"><span>RUC: <b>{e.ruc}</b></span><span>Timbrado N° <b>{k.timbrado}</b></span>
        <span>Fecha de inicio de vigencia: {k.inicio}</span><b className="kd-n">{k.doc} N° {k.numero}</b></div>
    </div>
    <div className="kd-g">
      <span>Fecha y hora de emisión: <b>{k.fecha}</b></span>
      {k.tipo === 1 && <span>Condición de venta: <b>{k.condicion}{k.plazo ? ` (${k.plazo})` : ''}</b></span>}
      <span>Moneda: <b>{k.moneda}</b></span>
      <span>RUC / Documento de identidad N°: <b>{r.doc || '—'}</b></span>
      <span>Nombre o razón social: <b>{r.nombre}</b></span>
      {r.direccion && <span>Dirección: {r.direccion}</span>}{r.telefono && <span>Teléfono: {r.telefono}</span>}{r.correo && <span>Correo electrónico: {r.correo}</span>}
      {k.transaccion && <span>Tipo de operación: {k.transaccion}</span>}
      {k.tipo === 5 && <span>Motivo: <b>{k.motivo}</b></span>}
      {k.asociado && <span>Documento asociado (CDC): <b>{cdcLegible(k.asociado)}</b></span>}
    </div>
    <table>
      <thead><tr><th>Cód.</th><th>Descripción</th><th>Unidad</th><th className="n">Cant.</th><th className="n">Precio unitario</th><th className="n">Descuento</th>
        <th className="n">Exentas</th><th className="n">5%</th><th className="n">10%</th></tr></thead>
      <tbody>{k.items.map((i, x) => <tr key={x}><td>{i.codigo}</td><td>{i.descripcion}</td><td>{i.unidad}</td><td className="n">{i.cantidad}</td>
        <td className="n">{gs(i.precio)}</td><td className="n">{gs(i.descuento)}</td><td className="n">{valor(i, 0)}</td><td className="n">{valor(i, 5)}</td><td className="n">{valor(i, 10)}</td></tr>)}</tbody>
      <tfoot>
        <tr><td colSpan={6}>Subtotal</td><td className="n">{gs(k.exe)}</td><td className="n">{gs(k.s5)}</td><td className="n">{gs(k.s10)}</td></tr>
        <tr><td colSpan={8}><b>Total de la operación</b></td><td className="n"><b>{gs(k.total)}</b></td></tr>
        <tr><td colSpan={8}>Total en guaraníes</td><td className="n">{gs(k.total)}</td></tr>
        <tr><td colSpan={9}>Liquidación IVA: (5%) {gs(k.iva5)} · (10%) {gs(k.iva10)} · Total IVA: <b>{gs(k.iva)}</b></td></tr>
      </tfoot>
    </table>
    <div className="kd-q">
      {qr && <img src={qr} alt="Código QR para consultar en SIFEN" />}
      <div>{avisos(k).slice(0, 1).map(t => <p key={t}>{t}</p>)}<p className="kd-cdc">CDC: {cdcLegible(k.cdc)}</p>
        {avisos(k).slice(1).map(t => <p key={t}><b>{t}</b></p>)}</div>
    </div>
  </div>;
}

async function imagenQr(texto: string) {
  const { toDataURL } = await import('qrcode');
  return toDataURL(texto, { errorCorrectionLevel: 'M', margin: 2, width: 360 });
}

async function pdfKude(k: Kude, qr: string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), M = 12, e = k.emisor, r = k.receptor, gris: [number, number, number] = [70, 72, 78];
  doc.setFont('helvetica', 'bold').setFontSize(12).text(k.titulo.toUpperCase(), W / 2, 14, { align: 'center' });
  const LW = 40, LH = LW / CAMION_PROP, xe = M + LW + 5, ae = W / 2 + 8 - xe;   // logo a la izquierda, datos del emisor al lado
  let y = 22;
  doc.setFontSize(10).text(doc.splitTextToSize(e.nombre, ae), xe, y);
  y += 4.5 * doc.splitTextToSize(e.nombre, ae).length;
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...gris);
  for (const t of [e.fantasia, ...e.actividades, e.direccion, e.ciudad && 'Ciudad: ' + e.ciudad, e.telefono && 'Teléfono: ' + e.telefono, e.correo].filter(Boolean) as string[]) {
    const l = doc.splitTextToSize(t, ae); doc.text(l, xe, y); y += 3.8 * l.length;
  }
  // el logo, centrado a lo alto de los datos del emisor
  try { doc.addImage(await camionPng(480), 'PNG', M, Math.max(18, 18 + (y - 18 - LH) / 2), LW, LH, 'logo', 'FAST'); } catch { /* sin logo */ }
  y = Math.max(y, 18 + LH + 2);
  doc.setTextColor(16, 17, 20).setFontSize(9.5);
  let y2 = 22;
  for (const [t, b] of [[`RUC: ${e.ruc}`, true], [`Timbrado N° ${k.timbrado}`, true], [`Fecha de inicio de vigencia: ${k.inicio}`, false], [`${k.doc} N° ${k.numero}`, true]] as [string, boolean][]) {
    doc.setFont('helvetica', b ? 'bold' : 'normal').text(t, W - M, y2, { align: 'right' }); y2 += 5;
  }
  y = Math.max(y, y2) + 2;
  doc.setDrawColor(150).line(M, y, W - M, y); y += 5;
  doc.setFont('helvetica', 'normal').setFontSize(9);
  const gen = [
    `Fecha y hora de emisión: ${k.fecha}`, ...(k.tipo === 1 ? [`Condición de venta: ${k.condicion}${k.plazo ? ` (${k.plazo})` : ''}`] : []), `Moneda: ${k.moneda}`,
    `RUC / Documento de identidad N°: ${r.doc || '—'}`, `Nombre o razón social: ${r.nombre}`,
    ...(r.direccion ? [`Dirección: ${r.direccion}`] : []), ...(r.telefono ? [`Teléfono: ${r.telefono}`] : []), ...(r.correo ? [`Correo electrónico: ${r.correo}`] : []),
    ...(k.transaccion ? [`Tipo de operación: ${k.transaccion}`] : []), ...(k.tipo === 5 ? [`Motivo: ${k.motivo}`] : []),
    ...(k.asociado ? [`Documento asociado (CDC): ${cdcLegible(k.asociado)}`] : []),
  ];
  for (const t of gen) { const l = doc.splitTextToSize(t, W - 2 * M); doc.text(l, M, y); y += 4.4 * l.length; }
  autoTable(doc, {
    startY: y + 1, margin: { left: M, right: M }, theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.6, textColor: [16, 17, 20], lineColor: [170, 172, 178], lineWidth: .2 },
    headStyles: { fillColor: [236, 237, 240], textColor: [16, 17, 20], fontStyle: 'bold' },
    head: [['Cód.', 'Descripción', 'Unidad', 'Cant.', 'Precio unit.', 'Desc.', 'Exentas', '5%', '10%']],
    body: k.items.map(i => [i.codigo, i.descripcion, i.unidad, i.cantidad, gs(i.precio), gs(i.descuento), valor(i, 0), valor(i, 5), valor(i, 10)]),
    foot: [
      [{ content: 'Subtotal', colSpan: 6 }, gs(k.exe), gs(k.s5), gs(k.s10)],
      [{ content: 'Total de la operación', colSpan: 8 }, gs(k.total)],
      [{ content: 'Total en guaraníes', colSpan: 8 }, gs(k.total)],
      [{ content: `Liquidación IVA: (5%) ${gs(k.iva5)}   (10%) ${gs(k.iva10)}   Total IVA: ${gs(k.iva)}`, colSpan: 9 }],
    ],
    footStyles: { fillColor: [255, 255, 255], textColor: [16, 17, 20], fontStyle: 'bold' },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' } },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6;
  if (y > doc.internal.pageSize.getHeight() - 45) { doc.addPage(); y = 16; }
  if (qr) doc.addImage(qr, 'PNG', M, y, 30, 30, 'qr', 'FAST');
  const x = M + 34, ancho = W - M - x;
  let yt = y + 3;
  doc.setFont('helvetica', 'normal').setFontSize(8.5);
  const [primero, ...resto] = avisos(k);
  const l1 = doc.splitTextToSize(primero, ancho); doc.text(l1, x, yt); yt += 3.8 * l1.length + 1;
  doc.setFont('helvetica', 'bold').setFontSize(10).text(`CDC: ${cdcLegible(k.cdc)}`, x, yt); yt += 5;
  doc.setFontSize(8);
  for (const t of resto) { const l = doc.splitTextToSize(t, ancho); doc.text(l, x, yt); yt += 3.6 * l.length + 1; }
  const u = URL.createObjectURL(doc.output('blob')), a = document.createElement('a');
  a.href = u; a.download = `${k.tipo === 5 ? 'nota-de-credito' : 'factura'}-${k.numero}.pdf`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

/** ¿La factura tiene documento electrónico? (Con timbrado de papel, no: no se muestra nada de SIFEN.) */
export function useElectronica(facturaId: string | null) {
  const [si, setSi] = useState(false);
  useEffect(() => {
    let vale = true; setSi(false);
    if (facturaId) datos.sifenKude(facturaId).then(l => { if (vale) setSi(l.length > 0); }, () => undefined);
    return () => { vale = false; };
  }, [facturaId]);
  return si;
}

const NO_SE_ENTREGA = new Set(['rechazado', 'por_cancelar', 'cancelado', 'por_inutilizar', 'inutilizado']);
const AVISO: Record<string, string> = {
  rechazado: 'La DNIT rechazó este documento. El administrador lo revisa en «Factura electrónica»; mientras tanto no se entrega.',
  por_cancelar: 'Se anuló: la cancelación se está registrando en la DNIT.', cancelado: 'Este documento está cancelado.',
  por_inutilizar: 'Se anuló antes de ser aprobado: el número se está inutilizando.', inutilizado: 'Este número está inutilizado.',
};

/** Contenido del Modal: la factura electrónica de una factura (y sus notas de crédito), para ver, imprimir o bajar en PDF. */
export function VistaKude({ facturaId, volver, cerrar }: { facturaId: string; volver?: () => void; cerrar: () => void }) {
  const [docs, setDocs] = useState<DocSifen[] | null>(null);
  const [sel, setSel] = useState(0);
  const [qr, setQr] = useState('');
  const [er, setEr] = useState('');
  const [haciendo, setHaciendo] = useState(false);
  const [imprimiendo, setImprimiendo] = useState(false);

  async function cargar(firmar: boolean) {
    setEr('');
    try {
      let l = await datos.sifenKude(facturaId);
      if (firmar && l.some(d => !d.xml)) { await datos.sifenFirmar(); l = await datos.sifenKude(facturaId); }
      setDocs(l);
    } catch (x) { setEr(mensaje(x)); setDocs([]); }
  }
  useEffect(() => { void cargar(true); }, [facturaId]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = docs?.[Math.min(sel, (docs?.length ?? 1) - 1)];
  let k: Kude | null = null;
  try { k = d?.xml ? leerKude(d.xml) : null; } catch { k = null; }
  useEffect(() => {
    setQr('');
    if (k?.qr) imagenQr(k.qr).then(setQr, () => setQr(''));
  }, [k?.qr]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (imprimiendo) { window.print(); setImprimiendo(false); } }, [imprimiendo]);

  const entregable = !!k && !!d && !NO_SE_ENTREGA.has(d.estado);
  return <>
    <h2>{k?.doc ?? 'Factura electrónica'}</h2>
    {docs && docs.length > 1 && <div className="fil kd-sel">{docs.map((x, i) => <button key={x.id} className={`b ${i === sel ? 'p' : ''}`} onClick={() => setSel(i)}>
      {x.tipo === 5 ? 'Nota de crédito' : 'Factura'} {x.numero}</button>)}</div>}
    {!docs ? <p className="mut">Cargando…</p>
      : !d ? <p className="mut">Esta factura no es electrónica.</p>
      : !k ? <><p>Se está firmando. En unos segundos queda lista para imprimir.</p>
        <button className="b" onClick={() => void cargar(true)}>Probar de nuevo</button></>
      : <>
        {AVISO[d.estado] && <p className="err" role="status">{AVISO[d.estado]}</p>}
        {d.estado === 'enviado' || d.estado === 'firmado' ? <p className="mut">Firmada. La DNIT la está procesando; ya se puede entregar.</p> : null}
        <div className="hp-vista"><PapelKude k={k} qr={qr} /></div>
      </>}
    <div className="err" role="alert">{er}</div>
    <div className="pie hp-pie">
      {volver ? <button className="b" onClick={volver}>Volver</button> : <button className="b" onClick={cerrar}>Cerrar</button>}
      <button className="b" disabled={!entregable || haciendo} onClick={async () => {
        setHaciendo(true); setEr('');
        try { await pdfKude(k!, qr); } catch { setEr('No se pudo preparar el archivo. Probá de nuevo.'); } finally { setHaciendo(false); }
      }}>{haciendo ? 'Preparando…' : 'Descargar PDF'}</button>
      <button className="b p" data-af="" disabled={!entregable} onClick={() => setImprimiendo(true)}>Imprimir</button>
    </div>
    {imprimiendo && k && createPortal(<div id="imprimir" className="kd-imp"><PapelKude k={k} qr={qr} /></div>, document.body)}
  </>;
}
