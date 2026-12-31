// Ventas y ganancias del administrador: por día, por mes o entre dos fechas,
// para ver en pantalla y descargar en Excel o PDF.
import { useEffect, useState } from 'react';
import { datos, type Agrupar, type Informe as InformeT } from '../datos';
import { mensaje } from '../errores';
import { gs } from '../caja/util';
import { COLS, COLUMNAS, FORMULA, descargarExcel, descargarPdf, nombreMes, periodo, rango, totales } from './exportar';

type Modo = 'hoy' | 'ayer' | 'semana' | 'mes' | 'mesp' | 'anio' | 'unmes' | 'fechas';
const MODOS: [Modo, string][] = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['mesp', 'Mes pasado'], ['anio', 'Este año'], ['unmes', 'Elegir mes'], ['fechas', 'Elegir fechas']];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoy = () => iso(new Date());
const atras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const finDeMes = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0); return iso(d); };
const otroMes = (m: string, k: number) => iso(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1)).slice(0, 7);
const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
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

export function Informe() {
  const [modo, setModo] = useState<Modo>('mes');
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [desde, setDesde] = useState(hoy().slice(0, 8) + '01');
  const [hasta, setHasta] = useState(hoy());
  const [por, setPor] = useState<Agrupar>('dia');
  const [inf, setInf] = useState<InformeT | null>(null);
  const [cargando, setCargando] = useState(false);
  const [bajando, setBajando] = useState<'' | 'xlsx' | 'pdf'>('');
  const [error, setError] = useState('');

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
              <dl className="rcu">
                <dt>Facturas</dt><dd>{gs(t.facturas)}</dd>
                <dt>Promedio por factura</dt><dd>{gs(t.facturas ? Math.round(t.vendido / t.facturas) : 0)}</dd>
                <dt>Promedio por día</dt><dd>{gs(Math.round(t.vendido / dias(inf.desde, inf.hasta)))}</dd>
              </dl>
            </div>
            <div className="card">
              <h2 className="ta">Ganancia real</h2>
              <b className={`rgr ${t.neta < 0 ? 'neg' : 'pos2'}`}>{sg(t.neta)}</b>
              <p className="mut rsub">Lo que queda de verdad, después de gastos</p>
              <dl className="rcu">
                <dt>Se vendió</dt><dd>{gs(t.vendido)}</dd>
                <dt>− Costo de la mercadería</dt><dd>{gs(t.costo)}</dd>
                <dt>− IVA a pagar</dt><dd>{gs(t.iva)}</dd>
                <dt>− Comisión de vendedores</dt><dd>{gs(t.comision)}</dd>
                <dt>− Gastos</dt><dd>{gs(t.gastos)}</dd>
                <dt className="rtot">Ganancia real</dt><dd className="rtot">{sg(t.neta)}</dd>
              </dl>
              {t.comisionesPagadas > 0 && <p className="mut rsub" style={{ margin: '8px 0 0' }}>Las comisiones pagadas ({gs(t.comisionesPagadas)}) no se restan otra vez: ya salieron de cada venta.</p>}
            </div>
          </div>

          <div className="card" style={{ opacity: cargando ? 0.5 : 1 }}>
            <table className="inv tl">
              <thead><tr><th>{inf.por === 'mes' ? 'Mes' : 'Día'}</th>{COLUMNAS.map(c => <th key={c} className="n">{c}</th>)}</tr></thead>
              <tbody>
                {[...inf.filas.map(f => ({ ...f, total: false })), { ...t, periodo: '', total: true }].map(f => (
                  <tr key={f.total ? 'total' : f.periodo} className={f.total ? 'inf-t' : ''}>
                    <td className="nm">{f.total ? <b>Total</b> : periodo(f, inf.por)}</td>
                    {COLS.map(([k, n]) => {
                      const v = f[k], dinero = k !== 'facturas', ganancia = k === 'bruta' || k === 'neta';
                      const txt = !dinero ? String(v) : ganancia ? sg(v) : gs(v);
                      return <td key={k} data-l={n} className={`n ${ganancia && v < 0 ? 'neg' : k === 'neta' ? 'pos2' : ''}`}>{f.total ? <b>{txt}</b> : txt}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mut" style={{ margin: '10px 0 0', fontSize: 13 }}>{FORMULA}</p>
          </div>

          <div className="g3" style={{ opacity: cargando ? 0.5 : 1 }}>
            <div className="card">
              <h2 className="ta">Por vendedor</h2>
              {inf.vendedores.length ? (
                <table>
                  <thead><tr><th>Vendedor</th><th className="n">Vendió</th><th className="n">Ganancia</th><th className="n">Parte</th></tr></thead>
                  <tbody>{inf.vendedores.map(v => (
                    <tr key={v.vendedor}><td>{v.vendedor}<small className="mut" style={{ display: 'block' }}>{v.facturas} factura{v.facturas === 1 ? '' : 's'}</small></td>
                      <td className="n">{gs(v.vendido)}</td><td className="n">{sg(v.ganancia)}</td><td className="n">{String(v.parte).replace('.', ',')} %</td></tr>
                  ))}</tbody>
                </table>
              ) : <p className="mut">No hay ventas en estas fechas.</p>}
            </div>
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
    </>
  );
}
