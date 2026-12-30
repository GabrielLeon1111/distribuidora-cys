// Descarga del informe de ventas y ganancias en Excel y en PDF.
// Las dos salidas usan las mismas columnas que la pantalla.
import type { FilaInforme, Informe } from '../datos';
import { hacerXlsx, type Fila } from './xlsx';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export const fechaCorta = (t: string) => `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}`;
export const nombreMes = (t: string) => `${MESES[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;
export const periodo = (f: FilaInforme, por: Informe['por']) => {
  if (por === 'mes') return nombreMes(f.periodo);
  const [y, m, d] = f.periodo.split('-').map(Number);
  return `${DIAS[new Date(y, m - 1, d).getDay()]} ${fechaCorta(f.periodo)}`;
};
export const rango = (i: Informe) => (i.desde === i.hasta ? fechaCorta(i.desde) : `Del ${fechaCorta(i.desde)} al ${fechaCorta(i.hasta)}`)
  + (i.por === 'mes' ? ' · por mes' : ' · por día');

type Montos = Omit<FilaInforme, 'periodo'>;
/** Columnas del informe, en el orden de la pantalla, el Excel y el PDF. */
export const COLS: [Exclude<keyof Montos, 'comisionesPagadas'>, string][] = [
  ['facturas', 'Facturas'], ['vendido', 'Se vendió'], ['costo', 'Costo'], ['bruta', 'Ganancia bruta'],
  ['iva', 'IVA a pagar'], ['comision', 'Comisión'], ['gastos', 'Gastos'], ['neta', 'Ganancia neta'],
];
export const COLUMNAS = COLS.map(c => c[1]);
const valores = (f: Montos) => COLS.map(([k]) => f[k]);
export const FORMULA = 'Ganancia bruta = se vendió − costo. Ganancia neta = bruta − IVA a pagar − comisión − gastos. '
  + 'Las comisiones pagadas figuran en gastos pero no se restan de nuevo: ya salieron de la ganancia en cada venta.';

export const totales = (i: Informe): Montos => i.filas.reduce((t, f) => ({
  facturas: t.facturas + f.facturas, vendido: t.vendido + f.vendido, costo: t.costo + f.costo, bruta: t.bruta + f.bruta,
  iva: t.iva + f.iva, comision: t.comision + f.comision, gastos: t.gastos + f.gastos, neta: t.neta + f.neta,
  comisionesPagadas: t.comisionesPagadas + f.comisionesPagadas,
}), { facturas: 0, vendido: 0, costo: 0, bruta: 0, iva: 0, comision: 0, gastos: 0, neta: 0, comisionesPagadas: 0 });
const gastosFilas = (i: Informe) => [
  ...i.gastos.filter(g => !g.yaDescontado).map(g => [g.tipo, g.cantidad, g.monto, 'Sí']),
  ...i.gastos.filter(g => g.yaDescontado).map(g => [g.tipo, g.cantidad, g.monto, 'No: ya salió de cada venta']),
] as [string, number, number, string][];

const archivo = (i: Informe, ext: string) => `ventas-y-ganancias_${i.desde}_${i.hasta}.${ext}`;
const ahora = () => new Date().toLocaleString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const gsPdf = (n: number) => (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function bajar(b: Blob, nombre: string) {
  const u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

export function descargarExcel(i: Informe) {
  const cab = (t: string, sub: string, cols: string[]): Fila[] => [
    { celdas: [i.negocio], estilo: 'titulo' }, { celdas: [t], estilo: 'cabeza' },
    { celdas: [rango(i)], estilo: 'sub' }, { celdas: [`Descargado el ${ahora()}`], estilo: 'sub' }, { celdas: [sub], estilo: 'sub' },
    { celdas: [] }, { celdas: cols, estilo: 'cabeza' },
  ];
  const t = totales(i);
  bajar(hacerXlsx([
    {
      nombre: 'Ventas y ganancias', anchos: [20, 10, 15, 15, 16, 13, 13, 14, 16],
      filas: [
        ...cab('Ventas y ganancias', FORMULA,
          [i.por === 'mes' ? 'Mes' : 'Día', ...COLUMNAS]),
        ...i.filas.map(f => ({ celdas: [periodo(f, i.por), ...valores(f)] })),
        { celdas: ['Total', ...valores(t)], estilo: 'total' },
      ],
    },
    {
      nombre: 'Por vendedor', anchos: [22, 10, 15, 15, 13, 14],
      filas: [
        ...cab('Ventas por vendedor', '', ['Vendedor', 'Facturas', 'Vendió', 'Ganancia', 'Comisión', '% de lo vendido']),
        ...i.vendedores.map(v => ({ celdas: [v.vendedor, v.facturas, v.vendido, v.ganancia, v.comision, v.parte] })),
      ],
    },
    {
      nombre: 'Productos', anchos: [8, 34, 11, 15, 15],
      filas: [
        ...cab('Productos más vendidos', '', ['Puesto', 'Producto', 'Unidades', 'Vendido', 'Ganancia']),
        ...i.productos.map(p => ({ celdas: [p.puesto, p.producto, p.unidades, p.vendido, p.ganancia] })),
      ],
    },
    {
      nombre: 'Gastos', anchos: [26, 10, 15, 28],
      filas: [
        ...cab('Gastos', 'Los pagos a empleados aparecen acá en el momento en que se pagan.', ['Tipo', 'Cantidad', 'Monto', '¿Se resta de la ganancia?']),
        ...gastosFilas(i).map(g => ({ celdas: g })),
        { celdas: ['Total que se resta', null, t.gastos], estilo: 'total' },
      ],
    },
  ]), archivo(i, 'xlsx'));
}

export async function descargarPdf(i: Informe) {
  // Se carga recién al descargar, así no pesa en la caja.
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const t = totales(i), ancho = doc.internal.pageSize.getWidth();
  const tinta: [number, number, number] = [31, 35, 41], gris: [number, number, number] = [95, 99, 104];

  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...tinta).text(i.negocio, 14, 16);
  doc.setFontSize(12).text('Ventas y ganancias', 14, 23);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...gris).text(rango(i), 14, 29);
  doc.text(`Descargado el ${ahora()}`, ancho - 14, 16, { align: 'right' });

  // Cuadros de arriba, como en la pantalla
  const cuadros: [string, number][] = [['Se vendió', t.vendido], ['Ganancia bruta', t.bruta], ['Gastos', t.gastos], ['Ganancia neta', t.neta]];
  const w = (ancho - 28 - 3 * 4) / 4;
  cuadros.forEach(([n, v], k) => {
    const x = 14 + k * (w + 4), oscuro = k === 3;
    doc.setDrawColor(...tinta).setFillColor(...(oscuro ? tinta : [255, 255, 255] as [number, number, number]));
    doc.roundedRect(x, 34, w, 18, 2, 2, oscuro ? 'FD' : 'S');
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...(oscuro ? [255, 255, 255] as [number, number, number] : gris)).text(n, x + 4, 40);
    doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(...(oscuro ? (v < 0 ? [255, 138, 128] : [255, 255, 255]) as [number, number, number] : tinta))
      .text(`Gs. ${gsPdf(v)}`, x + 4, 48);
  });

  const estilo = {
    theme: 'grid' as const, margin: { left: 14, right: 14 },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, textColor: tinta, lineColor: [220, 223, 228] as [number, number, number], lineWidth: 0.1 },
    headStyles: { fillColor: [237, 239, 242] as [number, number, number], textColor: tinta, fontStyle: 'bold' as const },
    footStyles: { fillColor: [255, 255, 255] as [number, number, number], textColor: tinta, fontStyle: 'bold' as const },
  };
  // Columnas de números a la derecha (también el título y el total); lo negativo en rojo
  const derecha = (cols: number[]) => ({
    didParseCell: (d: { column: { index: number }; section: string; cell: { raw: unknown; styles: { halign: string; textColor: unknown } } }) => {
      if (cols.includes(d.column.index)) d.cell.styles.halign = 'right';
      if (d.section !== 'head' && typeof d.cell.raw === 'string' && /^-\d/.test(d.cell.raw)) d.cell.styles.textColor = [192, 38, 38];
    },
  });
  const desde = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => a + k);

  autoTable(doc, {
    ...estilo, startY: 58,
    head: [[i.por === 'mes' ? 'Mes' : 'Día', ...COLUMNAS]],
    body: i.filas.map(f => [periodo(f, i.por), ...valores(f).map(gsPdf)]),
    foot: [['Total', ...valores(t).map(gsPdf)]],
    ...derecha(desde(1, 8)), showFoot: 'lastPage',
  });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...gris)
    .text(doc.splitTextToSize(FORMULA.replace(/−/g, '-'), ancho - 28), 14, y + 5);
  y += 6;

  const titulo = (s: string) => {
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
    if (y > doc.internal.pageSize.getHeight() - 55) { doc.addPage(); y = 18; }
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...tinta).text(s, 14, y);
    return y + 3;
  };
  if (i.vendedores.length) autoTable(doc, {
    ...estilo, startY: titulo('Ventas por vendedor'),
    head: [['Vendedor', 'Facturas', 'Vendió', 'Ganancia', 'Comisión', '% de lo vendido']],
    body: i.vendedores.map(v => [v.vendedor, gsPdf(v.facturas), gsPdf(v.vendido), gsPdf(v.ganancia), gsPdf(v.comision), `${String(v.parte).replace('.', ',')} %`]),
    ...derecha(desde(1, 5)),
  });
  if (i.productos.length) autoTable(doc, {
    ...estilo, startY: titulo('Productos más vendidos'),
    head: [['Puesto', 'Producto', 'Unidades', 'Vendido', 'Ganancia']],
    body: i.productos.map(p => [String(p.puesto), p.producto, gsPdf(p.unidades), gsPdf(p.vendido), gsPdf(p.ganancia)]),
    ...derecha([0, 2, 3, 4]),
  });
  if (i.gastos.length) autoTable(doc, {
    ...estilo, startY: titulo('Gastos'),
    head: [['Tipo', 'Cantidad', 'Monto', '¿Se resta de la ganancia?']],
    body: gastosFilas(i).map(g => [g[0], gsPdf(g[1]), gsPdf(g[2]), g[3]]),
    foot: [['Total que se resta', '', gsPdf(t.gastos), '']],
    ...derecha([1, 2]),
  });

  const n = doc.getNumberOfPages();
  for (let k = 1; k <= n; k++) {
    doc.setPage(k);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...gris)
      .text(`${i.negocio} · Ventas y ganancias · página ${k} de ${n}`, ancho / 2, doc.internal.pageSize.getHeight() - 8, { align: 'center' });
  }
  doc.setProperties({ title: `Ventas y ganancias ${rango(i)}`, creator: i.negocio });
  bajar(doc.output('blob'), archivo(i, 'pdf'));
}
