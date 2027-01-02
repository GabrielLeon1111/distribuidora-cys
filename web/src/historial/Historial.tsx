// Historial de facturas (administrador y cajero), igual al prototipo: buscar por cliente o número, desde y hasta,
// meses y días. En pantalla grande: a la izquierda los meses y días, a la derecha las facturas del día elegido.
// El cajero no ve totales y ve tres meses para atrás (y lo que falta cobrar).
import { Fragment, useEffect, useState } from 'react';
import { datos, type Cuenta, type FacturaHis, type FacturaVer, type Negocio } from '../datos';
import { mensaje } from '../errores';
import { Modal } from '../marco/Modal';
import { useAncho } from '../marco/usos';
import { gs } from '../caja/util';
import { useElectronica, VistaKude } from '../marco/Kude';
import { atras, Eti, Fila, HOY, may, Tabla, type Tono } from '../gestion/comun';

const fdia = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
const hDia = (f: string) => f === HOY() ? 'Hoy' : f === atras(1) ? 'Ayer'
  : may(fdia(f).toLocaleDateString('es-PY', { weekday: innerWidth < 560 ? 'short' : 'long', day: 'numeric' }));
const fl = (f: string) => hDia(f) + (f < atras(1) ? ' de ' + fdia(f).toLocaleDateString('es-PY', { month: 'long' }) : '');
const hG = <T extends { dia: string },>(L: T[], k: number) => {
  const M = new Map<string, T[]>();
  L.forEach(x => { const g = x.dia.slice(0, k); const l = M.get(g); if (l) l.push(x); else M.set(g, [x]); });
  return [...M];
};
const ETI: Record<FacturaHis['estado'], Tono> = { pagada: ['Pagada', 2], por_cobrar: ['Sin pagar', 3], devuelta: ['Devuelto', 4], anulada: ['Anulada', 4] };
const hN = (l: unknown[]) => l.length + (l.length === 1 ? ' factura' : ' facturas');
const mesesAtras = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() - n); return d; };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function Historial({ cuenta }: { cuenta: Cuenta }) {
  const adm = cuenta.rol === 'administrador';
  const DES = adm ? iso(mesesAtras(24)) : iso(mesesAtras(3));
  const [q, setQ] = useState('');
  const [a, setA] = useState(DES);
  const [b, setB] = useState(HOY());
  const [m, setM] = useState('');
  const [d, setD] = useState('');
  const [n, setN] = useState(30);
  const [mm, setMm] = useState(4);
  const [L, setL] = useState<FacturaHis[] | null>(null);
  const [error, setError] = useState('');
  const [ver, setVer] = useState<FacturaVer | null>(null);
  const [neg, setNeg] = useState<Negocio | null>(null);
  const dos = useAncho(1080);

  useEffect(() => { datos.negocio().then(setNeg, () => undefined); }, []);
  useEffect(() => {
    let vale = true;
    const t = setTimeout(() => {
      datos.historial(a <= b ? a : b, b, q).then(l => { if (vale) { setL(l); setError(''); } }, e => { if (vale) setError(mensaje(e)); });
    }, q ? 250 : 0);
    return () => { vale = false; clearTimeout(t); };
  }, [a, b, q]);

  const abrir = (id: string) => datos.verFactura(id).then(setVer, e => setError(mensaje(e)));
  const hTot = (l: FacturaHis[]) => adm ? <b>{gs(l.reduce((t, x) => t + x.total, 0))}</b> : null;
  const hF = (l: FacturaHis[]) => l.map(x => (
    <Fila key={x.id} al={() => void abrir(x.id)} t={x.cliente} m={`${x.numero} · ${x.vendedor}`} tg={x.estado === 'pagada' ? null : ETI[x.estado]} v={gs(x.total)} />
  ));
  const masBtn = (al: () => void, t = 'Ver más') => <button className="lk3" style={{ display: 'block', margin: '4px auto', minHeight: 44 }} onClick={al}>{t}</button>;
  const cambia = (f: () => void) => { f(); setN(30); };

  function lista() {
    if (!L) return null;
    if (!L.length) return <p className="mut" style={{ padding: '16px 12px' }}>No hay nada con ese dato en estas fechas.</p>;
    if (!dos && (q.trim() || (fdia(b).getTime() - fdia(a).getTime()) / 864e5 < 8)) return <>
      {hG(L.slice(0, n), 10).map(([dia, l]) => <Fragment key={dia}><div className="hs">{fl(dia)}</div>{hF(l)}</Fragment>)}
      {L.length > n && masBtn(() => setN(n + 30))}
    </>;
    const G = hG(L, 7);
    return <>
      {G.slice(0, mm).map(([mes, l]) => {
        const o = m === mes;
        return <Fragment key={mes}>
          <button className="hm" aria-expanded={o} onClick={() => { setM(o ? '' : mes); setD(''); }}>
            <span>{may(fdia(mes + '-01').toLocaleDateString('es-PY', { month: 'long' }))}{mes.slice(0, 4) === HOY().slice(0, 4) ? '' : ' ' + mes.slice(0, 4)}<small>{hN(l)}</small></span>{hTot(l)}
          </button>
          {o && hG(l, 10).map(([dia, l2]) => {
            const od = d === dia;
            return <Fragment key={dia}>
              <button className="hm hd" aria-expanded={od} onClick={() => setD(od ? '' : dia)}><span>{hDia(dia)}<small>{hN(l2)}</small></span>{hTot(l2)}</button>
              {od && !dos && hF(l2)}
            </Fragment>;
          })}
        </Fragment>;
      })}
      {G.length > mm && masBtn(() => setMm(mm + 6), 'Ver meses anteriores')}
    </>;
  }

  function derecha() {
    if (!L) return null;
    if (!L.length) return <div className="vac" style={{ border: 0 }}><b>No hay facturas en estas fechas</b></div>;
    const bus = q.trim(), dia = d || L.find(x => !m || x.dia.startsWith(m))?.dia || L[0].dia;
    const l = bus ? L.slice(0, n) : L.filter(x => x.dia === dia);
    return <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <h2 className="ta" style={{ margin: 0 }}>{bus ? `${L.length} resultado${L.length === 1 ? '' : 's'}` : fl(dia)}</h2>
        <span>{bus ? null : <><small>{hN(l)}</small> {hTot(l)}</>}</span>
      </div>
      <Tabla cols={['Cliente', ...(bus ? ['Día'] : []), 'Factura', 'Vendió', 'Pago', 'Estado', '>Total']}
        filas={l.map(x => ({ k: x.id, al: () => void abrir(x.id), c: [x.cliente, ...(bus ? [fl(x.dia)] : []), x.numero, x.vendedor, x.pago ?? '—', <Eti t={ETI[x.estado]} />, <b>{gs(x.total)}</b>] }))} />
      {bus && L.length > n && masBtn(() => setN(n + 30))}
    </>;
  }

  const F = (id: string, t: string, v: string, set: (v: string) => void) => (
    <label htmlFor={id}>{t}<input type="date" id={id} value={v} min={DES} max={HOY()} onChange={e => cambia(() => set(e.target.value || (id === 'ha' ? DES : HOY())))} /></label>
  );
  const izq = <>
    <input id="hq" placeholder="Cliente o número" aria-label="Buscar en el historial" autoComplete="off" value={q} onChange={e => cambia(() => setQ(e.target.value))} />
    <div className="hr">{F('ha', 'Desde', a, setA)}{F('hb', 'Hasta', b, setB)}</div>
    <div id="hl" className="hl">{lista()}</div>
    {error && <div className="err" role="alert">{error}</div>}
  </>;

  return <>
    {dos ? <div className="hp"><div className="card">{izq}</div><div className="card" id="hd">{derecha()}</div></div>
      : <div className="card" style={{ maxWidth: 720, width: '100%', margin: '0 auto' }}>{izq}</div>}
    <Modal abierto={!!ver} alCerrar={() => setVer(null)} clave={ver?.id}>
      {ver && <Hoja f={ver} neg={neg} cerrar={() => setVer(null)} />}
    </Modal>
  </>;
}

/** La factura: hojaV (venta en la caja) u hoja (pedido de un vendedor), como en el prototipo. */
export function Hoja({ f, neg, cerrar, ok }: { f: FacturaVer; neg: Negocio | null; cerrar: () => void; ok?: boolean }) {
  const [kude, setKude] = useState(false);
  const electronica = useElectronica(f.id);
  const suma = f.items.reduce((t, i) => t + i.total, 0);
  const filas = f.items.map((i, k) => <tr key={k}><td>{i.nombre}</td><td className="n">{i.cantidad}</td><td className="n">{gs(i.total)}</td></tr>);
  const pie = <div className="pie">{electronica && <button className="b" onClick={() => setKude(true)}>Factura electrónica</button>}<button className="b p" onClick={cerrar} data-af>Listo</button></div>;
  if (kude) return <VistaKude facturaId={f.id} volver={() => setKude(false)} cerrar={cerrar} />;
  if (f.pedido === null) return <>
    <h2>Factura {f.numero}</h2>
    <p className="mut">{f.cliente} · {f.pago ?? '—'}{f.estado === 'anulada' ? ' · Anulada: ' + (f.motivoAnulada ?? '') : ''}</p>
    <div className="hoja"><table><tbody>
      {filas}
      {f.credito > 0 && <tr><td>Crédito a favor</td><td /><td className="n">−{gs(f.credito)}</td></tr>}
      <tr><td><b>Total</b></td><td /><td className="n"><b>{gs(suma)}</b></td></tr>
    </tbody></table></div>
    {pie}
  </>;
  const cobrado = f.estado === 'pagada', debe = suma - f.devuelto - f.credito;
  return <>
    <h2>{ok ? 'Pedido facturado' : 'Hoja impresa'}</h2>
    <p className="mut">{cobrado ? 'Ya se cobró.' : 'Así sale impresa. Se cobra al entregar.'}</p>
    <div className="hoja">
      <b>{neg?.nombre}</b>{neg?.ruc ? <><br /><small>RUC {neg.ruc}</small></> : null}
      <div className="par">
        <span><b>{f.razonSocial || f.cliente}</b>{f.razonSocial && f.razonSocial !== f.cliente ? <><br />{f.cliente}</> : null}<br />RUC o CI {f.ruc ?? '—'}
          {f.direccion ? <><br />{f.direccion}</> : null}{f.telefono ? <><br />Tel. {f.telefono}</> : null}</span>
        <span style={{ textAlign: 'right' }}>Pedido N° {f.pedido}<br />{f.numero}</span>
      </div>
      <table style={{ marginTop: 10 }}><tbody>
        {filas}
        {([['Devuelto', f.devuelto], ['Crédito a favor', f.credito]] as [string, number][]).filter(x => x[1]).map(x => <tr key={x[0]}><td>{x[0]}</td><td /><td className="n">−{gs(x[1])}</td></tr>)}
        <tr><td><b>{cobrado ? 'Total' : 'Total a cobrar'}</b></td><td /><td className="n"><b>{gs(cobrado ? f.total : debe)}</b></td></tr>
      </tbody></table>
    </div>
    {pie}
  </>;
}
