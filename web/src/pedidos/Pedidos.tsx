// Pedidos (administrador): todos los pedidos de los vendedores, en qué estado está cada uno y qué salió.
// Filtra por estado, vendedor, fechas y cliente o número. Puede cancelar los que todavía no se facturaron.
import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { datos, type EstadoPedido, type PedidoAdm, type PedidoAdmVer } from '../datos';
import { mensaje } from '../errores';
import { Modal } from '../marco/Modal';
import { Badge } from '../marco/Badge';
import { VistaImpresion } from '../marco/Imprimir';
import { useAncho } from '../marco/usos';
import { gs, norm } from '../caja/util';
import { atras, Eti, Fila, HOY, Nada, Tabla, fcor, may, type Tono } from '../gestion/comun';

const ETI: Record<EstadoPedido, Tono> = {
  enviado: ['Sin empezar', 0], preparando: ['Preparando', 1], preparado: ['Para facturar', 3],
  facturado: ['Facturado', 2], no_cumplido: ['No salió', 4], cancelado: ['Cancelado', 0],
};
type Filtro = '' | 'curso' | 'facturar' | 'facturado' | 'incompleto' | 'cancelado';
const FILTROS: [Filtro, string, (p: PedidoAdm) => boolean][] = [
  ['', 'Todos', () => true],
  ['curso', 'En depósito', p => p.estado === 'enviado' || p.estado === 'preparando'],
  ['facturar', 'Para facturar', p => p.estado === 'preparado'],
  ['facturado', 'Facturados', p => p.estado === 'facturado'],
  ['incompleto', 'Incompletos', p => p.incompletas > 0 || p.estado === 'no_cumplido'],
  ['cancelado', 'Cancelados', p => p.estado === 'cancelado'],
];
const FALTA: Record<string, string> = { no_hay: 'No hay', no_llego: 'No llegó', danado: 'Está dañado', otro: 'Otro motivo' };
const cancelable = (e: EstadoPedido) => e === 'enviado' || e === 'preparando' || e === 'preparado';
const cuanto = (p: PedidoAdm) => p.preparado ?? p.total;
const diaL = (d: string) => may(fcor(d));

export function Pedidos() {
  const [a, setA] = useState(atras(6));
  const [b, setB] = useState(HOY());
  const [L, setL] = useState<PedidoAdm[] | null>(null);
  const [f, setF] = useState<Filtro>('');
  const [vend, setVend] = useState('');
  const [q, setQ] = useState('');
  const [n, setN] = useState(40);
  const [error, setError] = useState('');
  const [ver, setVer] = useState<PedidoAdmVer | null>(null);
  const ancho = useAncho(820);

  const cargar = () => datos.pedidosAdm(a <= b ? a : b, b).then(l => { setL(l); setError(''); }, e => setError(mensaje(e)));
  useEffect(() => { let vale = true; datos.pedidosAdm(a <= b ? a : b, b).then(l => { if (vale) { setL(l); setError(''); } }, e => { if (vale) setError(mensaje(e)); }); return () => { vale = false; }; }, [a, b]);
  const abrir = (id: string) => datos.verPedidoAdm(id).then(setVer, e => setError(mensaje(e)));

  const vendedores = [...new Set((L ?? []).map(p => p.vendedor))].sort();
  const base = (L ?? []).filter(p => (!vend || p.vendedor === vend) && (!q.trim() || norm(`${p.cliente} ${p.numero}`).includes(norm(q.trim()))));
  const nuevos = base.filter(p => p.estado === 'enviado').length;   // levantados y nadie los empezó
  const cuenta = (k: Filtro) => base.filter(FILTROS.find(x => x[0] === k)![2]).length;
  const V = base.filter(FILTROS.find(x => x[0] === f)![2]);
  const vivos = V.filter(p => p.estado !== 'cancelado'), suma = vivos.reduce((t, p) => t + cuanto(p), 0);
  const dias = [...new Set(V.slice(0, n).map(p => p.dia))];
  const cambia = (x: () => void) => { x(); setN(40); };
  const fecha = (id: string, t: string, v: string, set: (v: string) => void, def: string) => (
    <label htmlFor={id}>{t}<input type="date" id={id} value={v} max={HOY()} onChange={e => cambia(() => set(e.target.value || def))} /></label>
  );

  return (
    <>
      <div className="card">
        <div className="fil fcl ped-b">
          <input placeholder="Cliente o número" aria-label="Buscar pedido" autoComplete="off" value={q} onChange={e => cambia(() => setQ(e.target.value))} />
          <select aria-label="Vendedor" value={vend} onChange={e => cambia(() => setVend(e.target.value))}>
            <option value="">Todos los vendedores</option>
            {vendedores.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="hr ped-f">{fecha('pa', 'Desde', a, setA, atras(6))}{fecha('pb', 'Hasta', b, setB, HOY())}</div>
        <div className="fil" style={{ marginTop: 12 }}>
          {FILTROS.map(([k, t]) => { const c = cuenta(k); return (
            <button key={k} className={`b ${f === k ? 'on' : ''}`} onClick={() => cambia(() => setF(k))}>{t}{L && <span className="ped-n">{c}</span>}{k === 'curso' && <Badge n={nuevos} titulo={`${nuevos} pedidos nuevos sin revisar`} />}</button>
          ); })}
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {L && <p className="mut" style={{ margin: '0 0 4px' }}>{V.length} pedido{V.length === 1 ? '' : 's'}{vivos.length ? <> · <b style={{ color: 'var(--ink)' }}>{gs(suma)} Gs.</b></> : null}</p>}
      </div>

      {L && <div className="card" style={{ marginTop: 14 }}>
        {!V.length ? <Nada>No hay pedidos con esos datos en estas fechas.</Nada>
          : ancho ? <Tabla cols={['N°', 'Cliente', 'Vendedor', 'Día', 'Estado', '>Total']}
              filas={dias.flatMap(d => [{ k: 'd' + d, dd: <b>{diaL(d)}</b> }, ...V.slice(0, n).filter(p => p.dia === d).map(p => ({
                k: p.id, al: () => void abrir(p.id), c: [
                  String(p.numero), <>{p.cliente}{p.incompletas > 0 && p.estado !== 'no_cumplido' && <small className="mut" style={{ display: 'block' }}>Salió incompleto</small>}</>,
                  p.vendedor, p.hora, <Eti t={ETI[p.estado]} />, p.estado === 'cancelado' || p.estado === 'no_cumplido' ? <s className="mut">{gs(p.total)}</s> : <b>{gs(cuanto(p))}</b>] }))])} />
          : <div className="hl" style={{ marginTop: 0 }}>{dias.map(d => <Fragment key={d}>
              <div className="hs">{diaL(d)}</div>
              {V.slice(0, n).filter(p => p.dia === d).map(p => <Fila key={p.id} al={() => void abrir(p.id)} t={p.cliente}
                m={`N° ${p.numero} · ${p.vendedor} · ${p.hora}${p.incompletas > 0 && p.estado !== 'no_cumplido' ? ' · incompleto' : ''}`} tg={ETI[p.estado]} v={p.estado === 'cancelado' || p.estado === 'no_cumplido' ? '' : gs(cuanto(p))} />)}
            </Fragment>)}</div>}
        {V.length > n && <button className="lk3" style={{ display: 'block', margin: '4px auto', minHeight: 44 }} onClick={() => setN(n + 40)}>Ver más</button>}
      </div>}

      <Modal abierto={!!ver} alCerrar={() => setVer(null)} clave={ver?.id}>
        {ver && <Detalle p={ver} cerrar={() => setVer(null)} listo={() => { setVer(null); void cargar(); }} />}
      </Modal>
    </>
  );
}

function Detalle({ p, cerrar, listo }: { p: PedidoAdmVer; cerrar: () => void; listo: () => void }) {
  const [cancelando, setCancelando] = useState(false);
  const [imprimir, setImprimir] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const conf = p.preparado !== null;

  async function cancelar(e: FormEvent) {
    e.preventDefault();
    if (!motivo.trim()) return setEr('Escribí el motivo.');
    setEnviando(true); setEr('');
    try { await datos.cancelarPedidoAdm(p.id, motivo); listo(); } catch (x) { setEr(mensaje(x)); setEnviando(false); }
  }

  if (imprimir) {
    // con precios; si ya se confirmó y salió algo, lo que salió
    const salio = conf && p.items.some(l => (l.preparada ?? 0) > 0);
    const lineas = p.items.filter(l => !salio || (l.preparada ?? 0) > 0)
      .map(l => ({ cantidad: salio ? l.preparada ?? 0 : l.cantidad, forma: l.forma, unidades: l.unidades, producto: l.producto, detalle: l.detalle, precio: l.precio }));
    return <VistaImpresion titulo={`Pedido N° ${p.numero}`} cerrar={() => setImprimir(false)}
      hojas={[{ numero: p.numero, cliente: p.cliente, vendedor: p.vendedor, cuando: `${diaL(p.dia)}, ${p.hora}`, nota: p.nota, lineas }]} />;
  }

  if (cancelando) return (
    <form onSubmit={cancelar} onInput={() => setEr('')} noValidate>
      <h2>¿Cancelar el pedido N° {p.numero}?</h2>
      <p>{p.cliente} · {p.vendedor}. {p.estado === 'enviado' ? 'Todavía no se empezó a preparar.' : 'Lo que ya se apartó vuelve a estar libre para vender.'}</p>
      <label htmlFor="pm">Motivo</label>
      <input id="pm" maxLength={120} autoComplete="off" data-af value={motivo} onChange={e => setMotivo(e.target.value)} />
      <div className="err" role="alert">{er}</div>
      <div className="pie">
        <button type="button" className="b" onClick={() => { setCancelando(false); setEr(''); }}>Volver</button>
        <button className="b r" disabled={enviando}>Cancelar pedido</button>
      </div>
    </form>
  );

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Pedido N° {p.numero}</h2><Eti t={ETI[p.estado]} />
      </div>
      <p className="mut" style={{ marginTop: 6 }}>
        {p.cliente} · {p.vendedor} · {diaL(p.dia)}, {p.hora}
        {p.preparador ? ` · Preparó ${p.preparador}` : ''}{p.factura ? ` · Factura ${p.factura}` : ''}
      </p>
      {p.motivo && <p className="ped-aviso">Cancelado: {p.motivo}</p>}
      {p.nota && <p className="ped-aviso nota">Nota del vendedor: {p.nota}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="ped-t">
          <thead><tr><th>Producto</th><th className="n">Pidió</th>{conf && <th className="n">Salió</th>}<th className="n">Subtotal</th></tr></thead>
          <tbody>{p.items.map((l, i) => {
            const falta = conf && (l.preparada ?? 0) < l.cantidad;
            return (
              <tr key={i} className={falta ? 'falta' : undefined}>
                <td>{l.producto}{l.forma && <small> · {l.forma} de {l.unidades}</small>}
                  {l.detalle && <small className="mut" style={{ display: 'block' }}>{l.detalle}</small>}
                  {falta && <small className="neg" style={{ display: 'block' }}>{l.falta ? FALTA[l.falta] : 'No salió completo'}</small>}</td>
                <td className="n">{l.cantidad}</td>
                {conf && <td className="n">{l.preparada ?? 0}</td>}
                <td className="n">{gs((conf ? l.preparada ?? 0 : l.cantidad) * l.precio)}</td>
              </tr>
            );
          })}</tbody>
          <tfoot>
            {conf && p.preparado !== p.total && <tr><td colSpan={3}>Pidió</td><td className="n mut">{gs(p.total)}</td></tr>}
            <tr><td colSpan={conf ? 3 : 2}><b>{conf ? 'Salió' : 'Total'}</b></td><td className="n"><b>{gs(cuanto(p))}</b></td></tr>
          </tfoot>
        </table>
      </div>
      <div className="pie">
        {cancelable(p.estado) && <button type="button" className="lk3 ro" style={{ marginRight: 'auto' }} onClick={() => setCancelando(true)}>Cancelar pedido</button>}
        {p.estado !== 'cancelado' && <button type="button" className="b" onClick={() => setImprimir(true)}>Imprimir</button>}
        <button className="b p" data-af onClick={cerrar}>Listo</button>
      </div>
    </>
  );
}
