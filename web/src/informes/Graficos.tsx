// Gráficos del Resumen: los últimos 12 meses (ventas, ganancia real y plata por cobrar)
// y lo vendido por cada vendedor en las fechas elegidas.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { datos, type CobrarMes, type FilaInforme, type VentaVendedor } from '../datos';
import { gs } from '../caja/util';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sg = (n: number) => (n < 0 ? '−' : '') + gs(Math.abs(n));
const nombreMes = (m: string) => `${MESES_L[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;

/** 1.359.321.700 → "1,4 mil M"; 109.723.800 → "110 M"; 450.000 → "450 mil". Para ejes y etiquetas cortas. */
function corto(n: number): string {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  const f = (x: number, u: string) => s + (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toString().replace('.', ',') + u;
  if (a >= 1e9) return f(a / 1e9, ' mil M');
  if (a >= 1e6) return f(a / 1e6, ' M');
  if (a >= 1e3) return f(a / 1e3, ' mil');
  return s + String(Math.round(a));
}

/** Pasos redondos para el eje: 0, 50 M, 100 M... */
function escala(min: number, max: number) {
  const bajo = Math.min(0, min), alto = Math.max(max, 1), r = (alto - bajo) / 4;
  const p = 10 ** Math.floor(Math.log10(r)), paso = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= r) ?? 10 * p;
  const ini = Math.floor(bajo / paso) * paso, fin = Math.ceil(alto / paso) * paso;
  const marcas: number[] = [];
  for (let v = ini; v <= fin + paso / 2; v += paso) marcas.push(v);
  return { ini, fin, marcas };
}

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

interface Punto { mes: string; v: number }

type Forma = 'linea' | 'area' | 'barras';

/** Un valor por mes como línea, área o barras verticales, con cartel al pasar el mouse (o con las flechas del teclado). */
function Grafico({ titulo, sub, puntos, signo, forma, color }: { titulo: string; sub: string; puntos: Punto[]; signo?: boolean; forma: Forma; color: 1 | 2 | 3 }) {
  const [caja, w] = useAncho<HTMLDivElement>();
  const [i, setI] = useState<number | null>(null);
  const H = 210, iz = 58, de = 16, ar = 14, ab = 28;
  const n = puntos.length, ancho = Math.max(w - iz - de, 10), alto = H - ar - ab;
  const { ini, fin, marcas } = escala(Math.min(...puntos.map(p => p.v)), Math.max(...puntos.map(p => p.v)));
  const bar = forma === 'barras', banda = ancho / Math.max(n, 1);
  const x = (k: number) => bar ? iz + banda * (k + 0.5) : iz + (n < 2 ? ancho / 2 : (k * ancho) / (n - 1));
  const y = (v: number) => ar + alto - ((v - ini) / (fin - ini || 1)) * alto;
  const ult = puntos[n - 1], sel = i === null ? null : puntos[i];
  const cada = (bar ? banda : ancho / Math.max(n - 1, 1)) < 34 ? 2 : 1; // en el celular, un mes sí y otro no
  const fmt = signo ? sg : gs;

  const mover = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left;
    const k = bar ? Math.floor((px - iz) / banda) : Math.round(((px - iz) / ancho) * (n - 1));
    setI(Math.max(0, Math.min(n - 1, k)));
  };
  const tecla = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setI(k => Math.max(0, Math.min(n - 1, (k ?? n - 1) + (e.key === 'ArrowRight' ? 1 : -1))));
    } else if (e.key === 'Escape') setI(null);
  };

  return (
    <div className={`card graf c${color}`}>
      <h2 className="ta">{titulo}</h2>
      <p className="mut rsub">{sub}</p>
      <div className="gl" ref={caja}>
        {w > 0 && n > 0 && (
          <svg width={w} height={H} role="img" tabIndex={0}
            aria-label={`${titulo}: ${puntos.map(p => `${nombreMes(p.mes)} ${fmt(p.v)}`).join('; ')}`}
            onPointerMove={mover} onPointerLeave={() => setI(null)} onKeyDown={tecla} onBlur={() => setI(null)}>
            {marcas.map(m => (
              <g key={m}>
                <line x1={iz} x2={w - de} y1={y(m)} y2={y(m)} className={m === 0 ? 'g0' : 'gg'} />
                <text x={iz - 8} y={y(m)} dy="0.32em" textAnchor="end" className="gt">{corto(m)}</text>
              </g>
            ))}
            {puntos.map((p, k) => (k % cada === (n - 1) % cada) && (
              <text key={p.mes} x={x(k)} y={H - 8} textAnchor="middle" className="gt">
                {MESES[+p.mes.slice(5, 7) - 1]}{p.mes.slice(5, 7) === '01' ? ` ${p.mes.slice(2, 4)}` : ''}
              </text>
            ))}
            {bar ? puntos.map((p, k) => {
              // barra con la punta redondeada (4 px) y la base pegada al cero
              const bw = Math.min(banda * 0.62, 44), x0 = x(k) - bw / 2, y0 = y(0), y1 = y(p.v), arriba = y1 < y0;
              const rr = Math.min(4, Math.abs(y0 - y1), bw / 2), d = arriba
                ? `M${x0},${y0}V${y1 + rr}Q${x0},${y1} ${x0 + rr},${y1}H${x0 + bw - rr}Q${x0 + bw},${y1} ${x0 + bw},${y1 + rr}V${y0}Z`
                : `M${x0},${y0}V${y1 - rr}Q${x0},${y1} ${x0 + rr},${y1}H${x0 + bw - rr}Q${x0 + bw},${y1} ${x0 + bw},${y1 - rr}V${y0}Z`;
              return <path key={p.mes} d={d} className={`gr ${i !== null && i !== k ? 'apag' : ''}`} />;
            }) : (
              <>
                {sel && <line x1={x(i!)} x2={x(i!)} y1={ar} y2={ar + alto} className="gc" />}
                {forma === 'area' && <path className="ga" d={`M${x(0)},${y(0)}` + puntos.map((p, k) => `L${x(k).toFixed(1)},${y(p.v).toFixed(1)}`).join('') + `L${x(n - 1)},${y(0)}Z`} />}
                <path className="gp" d={puntos.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.v).toFixed(1)}`).join('')} />
                {puntos.map((p, k) => <circle key={p.mes} cx={x(k)} cy={y(p.v)} r={k === i ? 5 : 3.5} className="gd" />)}
              </>
            )}
            {sel === null && ult && (
              <text x={bar ? x(n - 1) + Math.min(banda * 0.31, 22) : x(n - 1)} y={y(Math.max(ult.v, 0)) - (bar ? 8 : 12)} textAnchor="end" className="gv">{corto(ult.v)}</text>
            )}
          </svg>
        )}
        {sel && (
          <div className="gtt" style={{ left: Math.min(Math.max(x(i!), 70), w - 70), top: Math.max(y(sel.v) - 62, 0) }}>
            <span>{nombreMes(sel.mes)}{i === n - 1 ? ' (hasta hoy)' : ''}</span><b>{fmt(sel.v)}</b>
          </div>
        )}
      </div>
    </div>
  );
}

/** Barras de lo vendido por cada vendedor, de mayor a menor. */
export function Vendedores({ lista }: { lista: VentaVendedor[] }) {
  const max = Math.max(...lista.map(v => v.vendido), 1);
  // el color sigue a la persona, no a su puesto: orden alfabético fijo, hasta 8 colores
  const orden = lista.map(v => v.vendedor).sort((a, b) => a.localeCompare(b, 'es'));
  const color = (n: string) => `var(--c${(orden.indexOf(n) % 8) + 1})`;
  return (
    <div className="card graf cv">
      <h2 className="ta">Por vendedor</h2>
      <p className="mut rsub">Lo que vendió cada uno en estas fechas</p>
      {lista.length ? (
        <div className="gbs">
          {lista.map(v => (
            <div key={v.vendedor} className="gb">
              <div className="gbn"><span><i className="gpt" style={{ background: color(v.vendedor) }} />{v.vendedor}</span><b>{gs(v.vendido)}</b></div>
              <div className="gbt" title={`${v.vendedor}: ${gs(v.vendido)} · ${v.facturas} facturas · ${String(v.parte).replace('.', ',')} %`}>
                <i style={{ width: `${Math.max((v.vendido / max) * 100, 1)}%`, background: color(v.vendedor) }} />
              </div>
              <small className="mut">{v.facturas} factura{v.facturas === 1 ? '' : 's'} · {String(v.parte).replace('.', ',')} % del total · ganancia {sg(v.ganancia)}</small>
            </div>
          ))}
        </div>
      ) : <p className="mut">No hay ventas en estas fechas.</p>}
    </div>
  );
}

/** Los tres gráficos de los últimos 12 meses (no dependen de las fechas elegidas). */
export function Meses() {
  const [filas, setFilas] = useState<FilaInforme[] | null>(null);
  const [cobrar, setCobrar] = useState<CobrarMes[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vale = true;
    const h = new Date(), desde = iso(new Date(h.getFullYear(), h.getMonth() - 11, 1));
    Promise.all([datos.informe(desde, iso(h), 'mes'), datos.porCobrarPorMes(12)]).then(
      ([inf, c]) => { if (vale) { setFilas(inf.filas); setCobrar(c); } },
      () => { if (vale) setError(true); });
    return () => { vale = false; };
  }, []);

  if (error) return <div className="card"><p className="err">No se pudieron cargar los gráficos. Probá de nuevo.</p></div>;
  if (!filas || !cobrar) return <div className="card"><p className="mut" style={{ margin: 0 }}>Cargando gráficos…</p></div>;
  const ventas = filas.map(f => ({ mes: f.periodo, v: f.vendido })), ganancia = filas.map(f => ({ mes: f.periodo, v: f.neta }));
  const deuda = cobrar.map(c => ({ mes: c.mes, v: c.monto }));
  return (
    <>
      <div className="res2">
        <Grafico titulo="Ventas por mes" sub="Últimos 12 meses" puntos={ventas} forma="barras" color={1} />
        <Grafico titulo="Ganancia real por mes" sub="Después de gastos" puntos={ganancia} signo forma="area" color={3} />
      </div>
      <Grafico forma="linea" color={2} titulo="Plata por cobrar" sub="Lo que te debían los clientes al cerrar cada mes (el último, hasta hoy)" puntos={deuda} />
      <details className="card gtab">
        <summary>Ver los 12 meses en tabla</summary>
        <table className="inv tl">
          <thead><tr><th>Mes</th><th className="n">Se vendió</th><th className="n">Ganancia real</th><th className="n">Por cobrar</th></tr></thead>
          <tbody>{filas.map(f => (
            <tr key={f.periodo}><td>{nombreMes(f.periodo)}</td><td className="n">{gs(f.vendido)}</td>
              <td className={`n ${f.neta < 0 ? 'neg' : ''}`}>{sg(f.neta)}</td><td className="n">{gs(cobrar.find(c => c.mes === f.periodo)?.monto ?? 0)}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </>
  );
}
