// Hoja de pedido para tener en mano: vista previa, imprimir, PDF e imagen (PNG).
// La vista previa y la impresión usan el mismo componente; el PDF y la imagen se dibujan aparte con los mismos datos.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { datos } from '../datos';
import { gs, plu } from '../caja/util';

export interface LineaHoja { cantidad: number; forma: string | null; unidades: number; producto: string; codigo?: string; detalle: string | null; precio?: number }
export interface Hoja { numero: number; cliente: string; vendedor: string; cuando: string; nota: string | null; lineas: LineaHoja[] }

const cuanto = (l: LineaHoja) => l.forma ? `${l.cantidad} ${plu(l.forma, l.cantidad)}` : String(l.cantidad);
const deQue = (l: LineaHoja) => [l.forma ? `${l.forma} de ${l.unidades}` : '', l.detalle ? 'Detalle: ' + l.detalle : ''].filter(Boolean).join(' · ');
const conPrecio = (h: Hoja) => h.lineas.some(l => l.precio !== undefined);
const total = (h: Hoja) => h.lineas.reduce((t, l) => t + (l.precio ?? 0) * l.cantidad, 0);
const ahora = () => new Date().toLocaleString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const archivo = (hs: Hoja[], ext: string) => (hs.length === 1 ? `pedido-${hs[0].numero}` : `pedidos-${hs.map(h => h.numero).join('-')}`).slice(0, 80) + '.' + ext;

function bajar(b: Blob, nombre: string) {
  const u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

function Papel({ h, negocio, hecho }: { h: Hoja; negocio: string; hecho: string }) {
  const P = conPrecio(h);
  return <div className="hped">
    <div className="hp-c"><div><b>{negocio}</b><small>Impreso el {hecho}</small></div><div className="hp-n">Pedido N° {h.numero}</div></div>
    <div className="hp-d"><span>Cliente<b>{h.cliente}</b></span><span>Vendedor<b>{h.vendedor}</b></span><span>Levantado<b>{h.cuando}</b></span></div>
    {h.nota && <p className="hp-nota">Nota: {h.nota}</p>}
    <table><thead><tr><th className="hp-ok">✓</th><th className="n">Cant.</th><th>Producto</th>{P && <th className="n">Precio</th>}{P && <th className="n">Subtotal</th>}</tr></thead>
      <tbody>{h.lineas.map((l, i) => <tr key={i}>
        <td className="hp-ok"><i /></td><td className="n"><b>{cuanto(l)}</b></td>
        <td>{l.producto}{l.codigo && <small> · {l.codigo}</small>}{deQue(l) && <small className="hp-s">{deQue(l)}</small>}</td>
        {P && <td className="n">{gs(l.precio ?? 0)}</td>}{P && <td className="n">{gs((l.precio ?? 0) * l.cantidad)}</td>}
      </tr>)}</tbody>
      {P && <tfoot><tr><td colSpan={4}><b>Total</b></td><td className="n"><b>{gs(total(h))}</b></td></tr></tfoot>}
    </table>
    <div className="hp-f"><span>Preparó</span><span>Controló</span></div>
  </div>;
}

async function pdf(hs: Hoja[], negocio: string, hecho: string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), gris: [number, number, number] = [91, 95, 104];
  hs.forEach((h, k) => {
    if (k) doc.addPage();
    const P = conPrecio(h);
    doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(16, 17, 20).text(negocio, 14, 16);
    doc.text(`Pedido N° ${h.numero}`, W - 14, 16, { align: 'right' });
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...gris).text(`Impreso el ${hecho}`, 14, 21);
    doc.setFontSize(10).setTextColor(16, 17, 20);
    doc.text(`Cliente: ${h.cliente}`, 14, 30); doc.text(`Vendedor: ${h.vendedor}`, 14, 36); doc.text(`Levantado: ${h.cuando}`, W / 2, 36);
    let y = 40;
    if (h.nota) { const t = doc.splitTextToSize('Nota: ' + h.nota, W - 28); doc.text(t, 14, 42); y = 42 + t.length * 4.5; }
    autoTable(doc, {
      startY: y + 2, margin: { left: 14, right: 14 }, theme: 'grid',
      styles: { font: 'helvetica', fontSize: 10, cellPadding: 2.4, textColor: [16, 17, 20], lineColor: [180, 182, 188], lineWidth: .2 },
      headStyles: { fillColor: [240, 241, 243], textColor: [16, 17, 20], fontStyle: 'bold' },
      head: [['', 'Cant.', 'Producto', ...(P ? ['Precio', 'Subtotal'] : [])]],
      body: h.lineas.map(l => ['', cuanto(l), l.producto + (l.codigo ? ` · ${l.codigo}` : '') + (deQue(l) ? '\n' + deQue(l) : ''),
        ...(P ? [gs(l.precio ?? 0), gs((l.precio ?? 0) * l.cantidad)] : [])]),
      foot: P ? [['', '', 'Total', '', gs(total(h))]] : undefined,
      footStyles: { fillColor: [255, 255, 255], textColor: [16, 17, 20], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 9 }, 1: { cellWidth: 26, halign: 'right', fontStyle: 'bold' }, 3: { halign: 'right', cellWidth: 26 }, 4: { halign: 'right', cellWidth: 28 } },
      didDrawCell: c => { if (c.section === 'body' && c.column.index === 0) doc.setDrawColor(16, 17, 20).rect(c.cell.x + 2.2, c.cell.y + 2.2, 4.2, 4.2); },
    });
    const fy = Math.min((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 28, doc.internal.pageSize.getHeight() - 16);
    doc.setDrawColor(16, 17, 20).line(14, fy, 84, fy).line(W - 84, fy, W - 14, fy);
    doc.setFontSize(9).setTextColor(...gris).text('Preparó', 49, fy + 5, { align: 'center' }).text('Controló', W - 49, fy + 5, { align: 'center' });
  });
  bajar(doc.output('blob'), archivo(hs, 'pdf'));
}

async function imagen(hs: Hoja[], negocio: string, hecho: string) {
  const E = 2, A = 820, M = 36, F = "'IBM Plex Sans', system-ui, sans-serif";
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  const cortar = (t: string, ancho: number) => {
    const r: string[] = []; let l = '';
    for (const p of t.split(' ')) { const n = l ? l + ' ' + p : p; if (x.measureText(n).width > ancho && l) { r.push(l); l = p; } else l = n; }
    return [...r, l];
  };
  // se dibuja dos veces: la primera solo mide el alto
  const dibujar = (pintar: boolean) => {
    let y = 0;
    const txt = (t: string, px: number, yy: number, f: string, col = '#101114', al: CanvasTextAlign = 'left') => {
      if (!pintar) return; x.font = f; x.fillStyle = col; x.textAlign = al; x.fillText(t, px, yy);
    };
    hs.forEach((h, k) => {
      const P = conPrecio(h);
      if (k) { y += 24; if (pintar) { x.strokeStyle = '#9a9ea7'; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(M, y); x.lineTo(A - M, y); x.stroke(); x.setLineDash([]); } y += 12; }
      y += M;
      txt(negocio, M, y + 18, `700 22px ${F}`); txt(`Pedido N° ${h.numero}`, A - M, y + 18, `700 22px ${F}`, '#101114', 'right');
      txt(`Impreso el ${hecho}`, M, y + 40, `400 13px ${F}`, '#5b5f68'); y += 64;
      txt('Cliente', M, y, `400 12px ${F}`, '#5b5f68'); txt('Vendedor', M + 330, y, `400 12px ${F}`, '#5b5f68'); txt('Levantado', M + 560, y, `400 12px ${F}`, '#5b5f68');
      txt(h.cliente, M, y + 20, `600 15px ${F}`); txt(h.vendedor, M + 330, y + 20, `600 15px ${F}`); txt(h.cuando, M + 560, y + 20, `600 15px ${F}`); y += 36;
      if (h.nota) { x.font = `400 14px ${F}`; for (const l of cortar('Nota: ' + h.nota, A - 2 * M)) { y += 20; txt(l, M, y, `400 14px ${F}`); } y += 8; }
      const cx = [M, M + 34, M + 150, A - M - 230, A - M - 110], pa = (P ? cx[3] - 12 : A - M) - cx[2];
      y += 10;
      if (pintar) { x.fillStyle = '#f0f1f3'; x.fillRect(M, y, A - 2 * M, 30); }
      txt('Cant.', cx[2] - 12, y + 20, `700 13px ${F}`, '#101114', 'right'); txt('Producto', cx[2], y + 20, `700 13px ${F}`);
      if (P) { txt('Precio', cx[4] - 12, y + 20, `700 13px ${F}`, '#101114', 'right'); txt('Subtotal', A - M - 8, y + 20, `700 13px ${F}`, '#101114', 'right'); }
      y += 30;
      for (const l of h.lineas) {
        x.font = `400 15px ${F}`; const nom = cortar(l.producto + (l.codigo ? ` · ${l.codigo}` : ''), pa);
        x.font = `400 12px ${F}`; const sub = deQue(l) ? cortar(deQue(l), pa) : [];
        const alto = 14 + nom.length * 20 + sub.length * 16;
        if (pintar) { x.strokeStyle = '#101114'; x.lineWidth = 1.5; x.strokeRect(M + 8, y + 12, 16, 16); x.lineWidth = 1; }
        txt(cuanto(l), cx[2] - 12, y + 26, `700 15px ${F}`, '#101114', 'right');
        nom.forEach((t, i) => txt(t, cx[2], y + 26 + i * 20, `400 15px ${F}`));
        sub.forEach((t, i) => txt(t, cx[2], y + 24 + nom.length * 20 + i * 16, `400 12px ${F}`, '#5b5f68'));
        if (P) { txt(gs(l.precio ?? 0), cx[4] - 12, y + 26, `400 15px ${F}`, '#101114', 'right'); txt(gs((l.precio ?? 0) * l.cantidad), A - M - 8, y + 26, `400 15px ${F}`, '#101114', 'right'); }
        y += alto;
        if (pintar) { x.fillStyle = '#dcdee3'; x.fillRect(M, y, A - 2 * M, 1); }
      }
      if (P) { y += 30; txt('Total', cx[2], y, `700 16px ${F}`); txt(gs(total(h)), A - M - 8, y, `700 16px ${F}`, '#101114', 'right'); }
      y += 70;
      if (pintar) { x.fillStyle = '#101114'; x.fillRect(M, y, 250, 1); x.fillRect(A - M - 250, y, 250, 1); }
      txt('Preparó', M + 125, y + 20, `400 13px ${F}`, '#5b5f68', 'center'); txt('Controló', A - M - 125, y + 20, `400 13px ${F}`, '#5b5f68', 'center');
      y += 20 + M;
    });
    return y;
  };
  await document.fonts?.ready;
  const alto = dibujar(false);
  c.width = A * E; c.height = Math.ceil(alto * E);
  x.scale(E, E); x.fillStyle = '#fff'; x.fillRect(0, 0, A, alto); x.textBaseline = 'alphabetic';
  dibujar(true);
  const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'));
  if (b) bajar(b, archivo(hs, 'png'));
}

/** Contenido del Modal: vista previa de las hojas y los botones para imprimir o descargar. */
export function VistaImpresion({ titulo, hojas, cerrar }: { titulo: string; hojas: Hoja[]; cerrar: () => void }) {
  const [negocio, setNegocio] = useState('');
  const [imprimiendo, setImprimiendo] = useState(false);
  const [haciendo, setHaciendo] = useState('');
  const [er, setEr] = useState('');
  const hecho = ahora();
  useEffect(() => { datos.negocio().then(n => setNegocio(n.nombre), () => setNegocio('')); }, []);
  useEffect(() => {
    if (!imprimiendo) return;
    window.print(); setImprimiendo(false);
  }, [imprimiendo]);
  async function bajarCon(k: string, f: typeof pdf) {
    setHaciendo(k); setEr('');
    try { await f(hojas, negocio, hecho); } catch { setEr('No se pudo preparar el archivo. Probá de nuevo.'); } finally { setHaciendo(''); }
  }
  const nada = !hojas.length;
  return <>
    <h2>{titulo}</h2><p className="mut">Vista previa de cómo sale impresa.</p>
    <div className="hp-vista">{nada ? <p className="mut">No hay pedidos para imprimir.</p> : hojas.map(h => <Papel key={h.numero} h={h} negocio={negocio} hecho={hecho} />)}</div>
    <div className="err" role="alert">{er}</div>
    <div className="pie hp-pie">
      <button className="b" onClick={cerrar}>Cerrar</button>
      <button className="b" disabled={nada || !!haciendo} onClick={() => void bajarCon('img', imagen)}>{haciendo === 'img' ? 'Preparando…' : 'Descargar imagen'}</button>
      <button className="b" disabled={nada || !!haciendo} onClick={() => void bajarCon('pdf', pdf)}>{haciendo === 'pdf' ? 'Preparando…' : 'Descargar PDF'}</button>
      <button className="b p" data-af="" disabled={nada} onClick={() => setImprimiendo(true)}>Imprimir</button>
    </div>
    {imprimiendo && createPortal(<div id="imprimir" className="hp-imp">{hojas.map(h => <Papel key={h.numero} h={h} negocio={negocio} hecho={hecho} />)}</div>, document.body)}
  </>;
}
