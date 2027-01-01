// Ventas y ganancias del administrador: por día, por mes o entre dos fechas,
// para ver en pantalla y descargar en Excel o PDF.
import { useEffect, useState } from 'react';
import { datos, type Agrupar, type Aviso, type Informe as InformeT } from '../datos';
import type { Vista } from '../marco/menu';
import { mensaje } from '../errores';
import { gs } from '../caja/util';
import { Meses, Vendedores } from './Graficos';
import { descargarExcel, descargarPdf, nombreMes, rango, totales } from './exportar';

type Modo = 'hoy' | 'ayer' | 'semana' | 'mes' | 'mesp' | 'anio' | 'unmes' | 'fechas';
const MODOS: [Modo, string][] = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['mesp', 'Mes pasado'], ['anio', 'Este año'], ['unmes', 'Elegir mes'], ['fechas', 'Elegir fechas']];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoy = () => iso(new Date());
const atras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const finDeMes = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0); return iso(d); };
const otroMes = (m: string, k: number) => iso(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1)).slice(0, 7);
const sg = (n: number) => (n < 0 ? '−' : '') + gs(Math.abs(n));

function fechas(modo: Modo, mes: string, desde: string, hasta: string): [string, string] {
  const h = hoy();
  switch (modo) {
    case 'hoy': return [h, h];
    case 'ayer': return [atras(1), atras(1)];
    case 'semana': return [atras((new Date().getDay() + 6) % 7), h]; // desde el lunes
    case 'anio': return [h.slice(0, 5) + '01-01', h];
    case 'mes': return [h.slice(0, 8) + '01', h];
    case 'mesp': { const m = otroMes(h.slice(0, 7), -1); return [m + '-01', finDeMes(m)]; }
    case 'unmes': { const f = finDeMes(mes); return [mes + '-01', f < h ? f : h]; }
    case 'fechas': return [desde, hasta];
  }
}

/** Para revisar: lo del prototipo (avis()). Arriba, un aviso chico que baja hasta la lista; abajo, la lista. */
const AREAS: Record<string, [string, string]> = {
  cajas: ['Caja', 'M3 7h18v12H3zM3 11h18M7 15h3'],
  his: ['Cobros', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
  activ: ['Actividad', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2'],
  inv: ['Inventario', 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'],
  gast: ['Gastos', 'M4 6h16v12H4zM12 9v6M9.5 12.5 12 15l2.5-2.5'],
  ped: ['Pedidos', 'M8 4h8v3H8zM6 5H5v16h14V5h-1M9 12h6M9 16h4'],
};
const area = (x: Aviso) => AREAS[x.ir ?? 'ped'];
const Icono = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const urgentes = (A: Aviso[]) => A.filter(x => x.grave).length;
const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

function AvisoArriba({ A }: { A: Aviso[] }) {
  if (!A.length) return null;
  const u = urgentes(A);
  const bajar = () => {
    const el = document.getElementById('para-revisar');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('rv-luz'); void el.offsetWidth; el.classList.add('rv-luz');
  };
  return (
    <button className={`rv-top ${u ? 'grave' : ''}`} onClick={bajar}>
      <i className="rv-pun" />
      <span><b>{plural(A.length, 'cosa para revisar', 'cosas para revisar')}</b>{u > 0 && <small>{plural(u, 'urgente', 'urgentes')}</small>}</span>
      <em>Ver</em>
    </button>
  );
}

function ParaRevisar({ A, irA }: { A: Aviso[]; irA: (v: Vista) => void }) {
  const u = urgentes(A), L = [...A].sort((x, y) => Number(y.grave) - Number(x.grave));
  return (
    <section className="card rvc" id="para-revisar">
      <div className="rv-cab">
        <h2 className="ta">Para revisar</h2>
        {A.length > 0 && <span className="rv-cuenta">{u > 0 && <i className="grave">{plural(u, 'urgente', 'urgentes')}</i>}<i>{plural(A.length, 'aviso', 'avisos')}</i></span>}
      </div>
      {A.length ? (
        <div className="rv-lista">
          {L.map((x, i) => {
            const [nom, d] = area(x);
            const dentro = <>
              <span className="rv-ic"><Icono d={d} /></span>
              <span className="rv-tx"><small>{nom}</small><b>{x.titulo}</b><span>{x.detalle}</span></span>
              {x.ir && <em>Ir</em>}
            </>;
            const c = `rv-it ${x.grave ? 'grave' : ''}`;
            return x.ir ? <button key={i} className={c} onClick={() => irA(x.ir!)}>{dentro}</button> : <div key={i} className={c}>{dentro}</div>;
          })}
        </div>
      ) : (
        <div className="rv-ok"><span className="rv-ic"><Icono d="M5 12.5l4.5 4.5L19 7.5" /></span><span><b>Todo en orden</b><small>No hay nada para revisar.</small></span></div>
      )}
    </section>
  );
}

export function Informe({ irA }: { irA: (v: Vista) => void }) {
  const [modo, setModo] = useState<Modo>('mes');
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [desde, setDesde] = useState(hoy().slice(0, 8) + '01');
  const [hasta, setHasta] = useState(hoy());
  const [por, setPor] = useState<Agrupar>('dia');
  const [inf, setInf] = useState<InformeT | null>(null);
  const [cargando, setCargando] = useState(false);
  const [bajando, setBajando] = useState<'' | 'xlsx' | 'pdf'>('');
  const [error, setError] = useState('');
  const [A, setA] = useState<Aviso[] | null>(null);
  useEffect(() => { let vale = true; datos.avisos().then(a => { if (vale) setA(a); }, () => { if (vale) setA([]); }); return () => { vale = false; }; }, []);

  const [a, b] = fechas(modo, mes, desde, hasta);
  useEffect(() => {
    if (!a || !b) return;
    let vale = true;
    setCargando(true); setError('');
    datos.informe(a, b, por).then(
      r => { if (vale) { setInf(r); setCargando(false); } },
      e => { if (vale) { setError(mensaje(e)); setInf(null); setCargando(false); } });
    return () => { vale = false; };
  }, [a, b, por]);

  const bajar = async (que: 'xlsx' | 'pdf') => {
    if (!inf) return;
    setBajando(que); setError('');
    try { if (que === 'xlsx') descargarExcel(inf); else await descargarPdf(inf); }
    catch { setError('No se pudo armar el archivo. Probá de nuevo.'); }
    finally { setBajando(''); }
  };

  const t = inf && totales(inf), mesHoy = hoy().slice(0, 7), listo = !!inf && !cargando;
  return (
    <>
      {A && <AvisoArriba A={A} />}
      <div className="card">
        <h2 className="ta">Ventas y ganancias</h2>
        <div className="fil">
          {MODOS.map(([k, n]) => <button key={k} className={`b ${modo === k ? 'on' : ''}`} onClick={() => { setModo(k); if (k === 'anio') setPor('mes'); }}>{n}</button>)}
        </div>
        {modo === 'unmes' && (
          <div className="fil">
            <button className="b" data-a="gmes" aria-label="Mes anterior" onClick={() => setMes(otroMes(mes, -1))}>‹</button>
            <b className="mn" style={{ alignSelf: 'center' }}>{nombreMes(mes + '-01')}</b>
            <button className="b" data-a="gmes" aria-label="Mes siguiente" disabled={mes >= mesHoy} onClick={() => setMes(otroMes(mes, 1))}>›</button>
          </div>
        )}
        {modo === 'fechas' && (
          <div className="fil inf-f">
            <label>Desde<input type="date" value={desde} max={hoy()} onChange={e => setDesde(e.target.value)} /></label>
            <label>Hasta<input type="date" value={hasta} max={hoy()} onChange={e => setHasta(e.target.value)} /></label>
          </div>
        )}
        <div className="fil inf-v" style={{ margin: 0, alignItems: "center" }}>
          <span className="mut">Ver</span>
          <button className={`b ${por === 'dia' ? 'on' : ''}`} onClick={() => setPor('dia')}>Por día</button>
          <button className={`b ${por === 'mes' ? 'on' : ''}`} onClick={() => setPor('mes')}>Por mes</button>
          <span className="dere" />
          <button className="b" disabled={!listo || !!bajando} onClick={() => bajar('xlsx')}>{bajando === 'xlsx' ? 'Preparando…' : 'Descargar Excel'}</button>
          <button className="b" disabled={!listo || !!bajando} onClick={() => bajar('pdf')}>{bajando === 'pdf' ? 'Preparando…' : 'Descargar PDF'}</button>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
      </div>

      {inf && t && (
        <>
          <div className="res2" style={{ opacity: cargando ? 0.5 : 1 }}>
            <div className="card">
              <h2 className="ta">Total vendido</h2>
              <b className="rgr">{gs(t.vendido)}</b>
              <p className="mut rsub">{rango(inf)}</p>
            </div>
            <div className="card">
              <h2 className="ta">Ganancia real</h2>
              <b className={`rgr ${t.neta < 0 ? 'neg' : 'pos2'}`}>{sg(t.neta)}</b>
              <p className="mut rsub">{t.vendido ? `${String(Math.round(t.neta / t.vendido * 1000) / 10).replace('.', ',')} % de lo vendido, después de gastos` : 'Después de gastos'}</p>
            </div>
          </div>

          <Meses />

          <div className="g3" style={{ opacity: cargando ? 0.5 : 1 }}>
            <Vendedores lista={inf.vendedores} />
            <div className="card">
              <h2 className="ta">Productos más vendidos</h2>
              {inf.productos.length ? (
                <table>
                  <thead><tr><th>Producto</th><th className="n">Unidades</th><th className="n">Vendido</th></tr></thead>
                  <tbody>{inf.productos.slice(0, 10).map(p => (
                    <tr key={p.puesto}><td>{p.puesto}. {p.producto}</td><td className="n">{gs(p.unidades)}</td><td className="n">{gs(p.vendido)}</td></tr>
                  ))}</tbody>
                </table>
              ) : <p className="mut">No hay ventas en estas fechas.</p>}
              {inf.productos.length > 10 && <p className="mut" style={{ marginBottom: 0 }}>El Excel y el PDF traen los {inf.productos.length}.</p>}
            </div>
            <div className="card">
              <h2 className="ta">Gastos</h2>
              {inf.gastos.length ? (
                <table>
                  <thead><tr><th>Tipo</th><th className="n">Monto</th></tr></thead>
                  <tbody>
                    {inf.gastos.filter(g => !g.yaDescontado).map(g => (
                      <tr key={g.tipo}><td>{g.tipo}{g.cantidad > 1 && <small className="mut" style={{ display: 'block' }}>{g.cantidad} pagos</small>}</td><td className="n">{gs(g.monto)}</td></tr>
                    ))}
                    <tr className="inf-t"><td><b>Se resta</b></td><td className="n"><b>{gs(t.gastos)}</b></td></tr>
                    {inf.gastos.filter(g => g.yaDescontado).map(g => (
                      <tr key={g.tipo + 'd'}><td>{g.tipo}<small className="mut" style={{ display: 'block' }}>No se resta: ya salió de cada venta</small></td><td className="n mut">{gs(g.monto)}</td></tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="mut">No hay gastos en estas fechas.</p>}
            </div>
          </div>
        </>
      )}
      {A && <ParaRevisar A={A} irA={irA} />}
    </>
  );
}
