// Módulos 4 y 5 · Facturar pedidos, Recibir cobros y Devoluciones (cajero).
// Copia fact(), cob(), dev() y sus ventanas del prototipo (diseno/index.html).
// Todo lo hace el servidor: facturar_pedido, recibir_cobros, deshacer_cobro, anular_factura y registrar_devolucion (db/03).
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { datos, ErrorCys, type CobroHecho, type DevolucionHecha, type DocDevolucion, type DocDevolucionVer, type FacturaCobro,
  type FacturaVer, type LineaFactura, type Negocio, type PedidoFact } from '../datos';
import { mensaje } from '../errores';
import { Modal } from '../marco/Modal';
import type { Vista } from '../marco/menu';
import { foto } from './fotos';
import { gs, norm } from './util';
import { HOY, Pie } from '../gestion/comun';
import { Hoja } from '../historial/Historial';
import { AvisoFEp, avisoAnular, avisoDevolver, useEstadoFE } from '../marco/avisoFE';

const Vacio = ({ t }: { t: string }) => <div className="vac" style={{ border: 0 }}><b>{t}</b></div>;
const Par = ({ t, v, grande }: { t: ReactNode; v: ReactNode; grande?: boolean }) =>
  <div className="par" style={grande ? { fontSize: 20, fontWeight: 700 } : undefined}><span>{t}</span><b>{v}</b></div>;
const Mini = ({ l }: { l: LineaFactura }) =>
  <span className="mini" dangerouslySetInnerHTML={{ __html: foto({ c: l.codigo, n: l.producto, foto: l.foto }) }} />;
const Sub = ({ l }: { l: LineaFactura }) => (l.forma ? <small style={{ display: 'block' }}>{l.forma} de {l.unidades}</small> : null);
const dias = (f: string) => Math.round((new Date(HOY() + 'T12:00').getTime() - new Date(f + 'T12:00').getTime()) / 864e5);
const Atr = ({ dia }: { dia: string }) => (dias(dia) > 6 ? <><br /><span className="neg">Hace {dias(dia)} días</span></> : null);

/** Aviso de un error del servidor, con el título del prototipo. */
const titulo = (e: unknown) => (e instanceof ErrorCys && e.codigo === 'NO_AUTORIZADO' ? 'No tenés permiso' : 'No se pudo');
type Aviso = { k: 'aviso'; t: string; x: string };
const VentanaAviso = ({ d, cerrar }: { d: Aviso; cerrar: () => void }) =>
  <><h2>{d.t}</h2><p>{d.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>;

// ======================= Facturar pedidos =======================
const totP = (p: PedidoFact) => p.items.reduce((t, l) => t + (l.cantidad - l.devuelto) * l.precio, 0);
type DlgF = Aviso | { k: 'hoja'; f: FacturaVer; ok: boolean } | { k: 'anular' };

export function Facturar({ alCambiar }: { alCambiar: () => void }) {
  const [L, setL] = useState<PedidoFact[] | null>(null);
  const [pid, setPid] = useState<string | null>(null);
  const [dlg, setDlg] = useState<DlgF | null>(null);
  const [neg, setNeg] = useState<Negocio | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = () => datos.pedidosParaFacturar().then(l => { setL(l); alCambiar(); }, e => setDlg({ k: 'aviso', t: titulo(e), x: mensaje(e) }));
  useEffect(() => { void cargar(); datos.negocio().then(setNeg, () => undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!L) return null;

  const falla = (e: unknown) => setDlg({ k: 'aviso', t: titulo(e), x: mensaje(e) });
  const p = L.find(x => x.id === pid);
  const porF = L.filter(x => !x.factura), porC = L.filter(x => x.factura?.estado === 'por_cobrar');
  const cobHoy = L.filter(x => x.factura?.cobro?.dia === HOY()), devHoy = L.filter(x => x.factura?.dia === HOY() && x.factura.estado === 'devuelta');

  const item = (x: PedidoFact) => (
    <button key={x.id} className={`pd ${x.id === pid ? 'on' : ''}`} onClick={() => setPid(x.id)}>
      <b>{x.cliente}</b><small style={{ display: 'block', color: 'var(--ink)' }}>Vendedor: <b>{x.vendedor}</b></small>
      <span><small>Pedido N° {x.numero}{x.factura?.estado === 'por_cobrar' && <Atr dia={x.factura.dia} />}</small>
        <b>{gs(x.factura?.estado === 'por_cobrar' ? x.factura.pendiente : totP(x))}</b></span>
    </button>
  );
  const grupo = (t: string, l: PedidoFact[]) => (l.length ? <><h3>{t} ({l.length})</h3>{l.map(item)}</> : null);

  async function facturar() {
    if (!p || enviando) return;
    setEnviando(true);
    try {
      const r = await datos.facturarPedido(p.id);
      void datos.sifenFirmar();   // factura electrónica: que quede firmada para imprimirla con su QR
      await cargar();
      setDlg({ k: 'hoja', f: await datos.verFactura(r.facturaId), ok: true });
    } catch (e) { falla(e); await cargar(); }
    setEnviando(false);
  }
  async function reabrir() {
    if (!p) return;
    try { await datos.devolverAPreparacion(p.id); setPid(null); } catch (e) { falla(e); }
    await cargar();
  }
  const hoja = (id: string) => datos.verFactura(id).then(f => setDlg({ k: 'hoja', f, ok: false }), falla);

  let det: ReactNode = <Vacio t="Elegí un pedido para facturar" />;
  if (p) {
    const f = p.factura, T = totP(p), dev = f?.devuelto ?? 0;
    det = <>
      <button className="b vol" style={{ marginBottom: 12 }} onClick={() => setPid(null)}>Volver a la lista</button>
      <div className="row cab"><div><h2>{p.cliente}</h2><p style={{ margin: '2px 0' }}>Vendedor: <b>{p.vendedor}</b></p>
        <small>Pedido N° {p.numero} · {p.hora}</small>{p.nota && <p style={{ marginTop: 4 }}>Nota: {p.nota}</p>}</div></div>
      <table><thead><tr><th>Artículo</th><th className="n">Cant.</th><th className="n">Precio</th><th className="n">Subtotal</th></tr></thead>
        <tbody>{p.items.filter(l => l.cantidad).map(l => <tr key={l.id}><td>{l.producto}<Sub l={l} /></td><td className="n">{l.cantidad}</td>
          <td className="n">{gs(l.precio)}</td><td className="n">{gs(l.precio * l.cantidad)}</td></tr>)}</tbody></table>
      <div className="rz">
        {dev > 0 && <Par t="Devuelto" v={'−' + gs(dev)} />}
        {(f?.usado ?? 0) > 0 && <Par t="Crédito a favor usado" v={'−' + gs(f!.usado)} />}
        {!f && p.creditoCliente > 0 && <Par t="Crédito a favor del cliente" v={'−' + gs(Math.min(p.creditoCliente, T))} />}
        <Par grande t={!T ? 'Devuelto por completo' : f?.cobro ? 'Cobrado' : 'A cobrar al entregar'}
          v={gs(f?.cobro ? f.cobro.monto : f ? f.pendiente : Math.max(0, T - p.creditoCliente)) + ' Gs.'} />
      </div>
      {f ? <>
        <p style={{ marginTop: 12 }}>Factura N° <b>{f.numero}</b></p>
        <div className="pie">
          {(f.cobro && f.cobro.monto) || dev ? null : <button className="b" onClick={() => setDlg({ k: 'anular' })}>Anular factura</button>}
          <button className="b p" onClick={() => void hoja(f.id)}>Ver hoja impresa</button>
        </div>
      </> : <div className="pie">
        <button className="b" onClick={() => void reabrir()}>Devolver a preparación</button>
        <button className="b g" style={{ minHeight: 52, fontSize: 17 }} disabled={enviando} onClick={() => void facturar()}>Facturar {gs(T)}</button>
      </div>}
    </>;
  }

  const lista = [grupo('Por facturar', porF), grupo('Facturados, por cobrar', porC), grupo('Cobrados hoy', cobHoy), grupo('Devueltos hoy', devHoy)];
  return <>
    <div className={`ped ${p ? 'con' : ''}`}>
      <div className="card lst">{porF.length + porC.length + cobHoy.length + devHoy.length ? lista : <Vacio t="No hay pedidos" />}</div>
      <div className="card det">{det}</div>
    </div>
    <Modal abierto={!!dlg} alCerrar={() => setDlg(null)} clave={dlg?.k}>
      {dlg?.k === 'aviso' && <VentanaAviso d={dlg} cerrar={() => setDlg(null)} />}
      {dlg?.k === 'hoja' && <Hoja f={dlg.f} neg={neg} ok={dlg.ok} cerrar={() => setDlg(null)} />}
      {dlg?.k === 'anular' && p?.factura && <Anular id={p.factura.id} numero={p.factura.numero} cerrar={() => setDlg(null)}
        anular={async m => { await datos.anularFactura(p.factura!.id, m); setDlg(null); await cargar(); }} />}
    </Modal>
  </>;
}

function Anular({ id, numero, cerrar, anular }: { id: string; numero: string; cerrar: () => void; anular: (motivo: string) => Promise<void> }) {
  const a = avisoAnular(useEstadoFE(id));
  const [m, setM] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!m.trim()) return setEr('Escribí el motivo.');
    setEnviando(true);
    try { await anular(m.trim()); } catch (y) { setEr(mensaje(y)); setEnviando(false); }
  }
  return (
    <form onSubmit={enviar} onInput={() => setEr('')} noValidate>
      <h2>Anular factura {numero}</h2>
      <label htmlFor="qm">Motivo</label>
      <input id="qm" maxLength={80} autoComplete="off" data-af="" value={m} onChange={e => setM(e.target.value)} />
      <p className="mut" style={{ marginTop: 8 }}>El pedido vuelve a la lista por facturar. El número no se usa de nuevo.</p>
      <AvisoFEp a={a} />
      <Pie er={er} texto="Anular factura" clase="r" cancelar={cerrar} enviando={enviando || !!a?.no} />
    </form>
  );
}

// ======================= Recibir cobros =======================
type MetodoCobro = 'efectivo' | 'transferencia';
type DlgC = Aviso | { k: 'recibir' } | { k: 'deshacer'; c: CobroHecho };

export function Cobros({ irA, alCambiar }: { irA: (v: Vista) => void; alCambiar: () => void }) {
  const [abierta, setAbierta] = useState<boolean | null>(null);
  const [debe, setDebe] = useState<FacturaCobro[]>([]);
  const [hoy, setHoy] = useState<CobroHecho[]>([]);
  const [quien, setQuien] = useState('');
  const [mar, setMar] = useState<Record<string, MetodoCobro>>({});
  const [dlg, setDlg] = useState<DlgC | null>(null);
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cargar = async () => {
    const c = await datos.miCaja();
    setAbierta(!!c);
    if (!c) return;
    const [d, h] = await Promise.all([datos.porCobrar(), datos.cobrosDeMiCaja()]);
    setDebe(d); setHoy(h); alCambiar();
  };
  useEffect(() => { void cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (abierta === null) return null;
  if (!abierta) return (
    <div className="card apert" style={{ textAlign: 'center' }}>
      <h2>La caja está cerrada</h2>
      <p className="mut">Para recibir cobros primero hay que abrirla, porque el dinero entra ahí.</p>
      <button className="b g" style={{ width: '100%', marginTop: 16 }} onClick={() => irA('caja')}>Ir a abrir caja</button>
    </div>
  );

  const sum = (l: FacturaCobro[]) => l.reduce((t, f) => t + f.pendiente, 0);
  const vs = [...new Set(debe.map(f => f.vendedor))];
  const q = vs.includes(quien) ? quien : '';
  const l = debe.filter(f => f.vendedor === q), M = l.filter(f => mar[f.id]);
  const de = (m: MetodoCobro) => sum(M.filter(f => mar[f.id] === m));
  const elegir = (v: string) => { setQuien(v); setMar({}); };
  const marca = (id: string, m: MetodoCobro) => setMar(x => { const y = { ...x }; if (y[id] === m) delete y[id]; else y[id] = m; return y; });

  async function recibir() {
    setEnviando(true); setEr('');
    try {
      await datos.recibirCobros(M.map(f => ({ facturaId: f.id, metodo: mar[f.id] })));
      setMar({}); setDlg(null); await cargar();
    } catch (e) { setEr(mensaje(e)); }
    setEnviando(false);
  }
  async function deshacer(c: CobroHecho) {
    setEnviando(true); setEr('');
    try { await datos.deshacerCobro(c.id); setDlg(null); await cargar(); }
    catch (e) {
      if (e instanceof ErrorCys && e.codigo === 'YA_TIENE_UNA_DEVOLUCION') setDlg({ k: 'aviso', t: 'No se puede deshacer', x: 'Esta factura ya tiene una devolución posterior al cobro.' });
      else setEr(mensaje(e));
    }
    setEnviando(false);
  }

  const izq = <>
    {vs.length ? <><h3>¿Quién entrega?</h3>{vs.map(v => { const x = debe.filter(f => f.vendedor === v); return (
      <button key={v} className={`pd ${v === q ? 'on' : ''}`} onClick={() => elegir(v)}><b>{v}</b><span><small>{x.length} factura(s)</small><b>{gs(sum(x))}</b></span></button>
    ); })}</> : <Vacio t="No hay facturas por cobrar" />}
    {hoy.length > 0 && <><h3>Recibidos en esta caja</h3>{hoy.map(c => (
      <div key={c.id} className="pd"><b>{c.cliente}</b><span><small>{c.metodo} · {c.vendedor}</small><b>{gs(c.monto)}</b></span>
        <button className="b" style={{ marginTop: 8, width: '100%' }} onClick={() => { setEr(''); setDlg({ k: 'deshacer', c }); }}>Deshacer</button></div>
    ))}</>}
  </>;

  const det = !q ? <Vacio t="Elegí quién entrega el dinero" /> : <>
    <button className="b vol" style={{ marginBottom: 12 }} onClick={() => elegir('')}>Volver a la lista</button>
    <div className="row cab"><div><h2>Cobros de {q}</h2><small>Marcá cómo pagó cada cliente. Las que no marques siguen por cobrar.</small></div></div>
    {l.map(f => (
      <div key={f.id} className="fc">
        <div><b>{f.cliente}</b><small>{f.numero} · Pedido {f.pedido}<Atr dia={f.dia} /></small></div>
        <b className="num">{gs(f.pendiente)}</b>
        <div className="row">{(['efectivo', 'transferencia'] as const).map(m => (
          <button key={m} className={`b ${mar[f.id] === m ? 'g' : ''}`} aria-pressed={mar[f.id] === m} onClick={() => marca(f.id, m)}>{m === 'efectivo' ? 'Efectivo' : 'Transferencia'}</button>
        ))}</div>
      </div>
    ))}
    <div className="rz"><div className="par">Transferencias <b>{gs(de('transferencia'))}</b></div>
      <div className="par" style={{ fontSize: 20, fontWeight: 700 }}>Efectivo a recibir <b>{gs(de('efectivo'))} Gs.</b></div></div>
    <div className="pie"><button className="b g" style={{ minHeight: 52, fontSize: 17 }} disabled={!M.length} onClick={() => { setEr(''); setDlg({ k: 'recibir' }); }}>
      Recibir {M.length || ''} cobro{M.length === 1 ? '' : 's'}</button></div>
  </>;

  const t = de('efectivo');
  return <>
    <div className={`ped ${q ? 'con' : ''}`}>
      <div className="card lst">{izq}</div>
      <div className="card det">{det}</div>
    </div>
    <Modal abierto={!!dlg} alCerrar={() => setDlg(null)} clave={dlg?.k}>
      {dlg?.k === 'aviso' && <VentanaAviso d={dlg} cerrar={() => setDlg(null)} />}
      {dlg?.k === 'recibir' && <>
        <h2>¿Recibir los cobros de {q}?</h2>
        {t > 0 && <div className="vto">Contá el efectivo que te entrega<b>{gs(t)} Gs.</b></div>}
        <p style={{ marginTop: 12 }}>{M.length} factura(s) quedan como cobradas.{t < sum(M) ? ' Confirmá en el banco que las transferencias llegaron.' : ''}</p>
        <div className="err" role="alert">{er}</div>
        <div className="pie"><button className="b" onClick={() => setDlg(null)}>Cancelar</button>
          <button className="b g" data-af="" disabled={enviando} onClick={() => void recibir()}>Recibir</button></div>
      </>}
      {dlg?.k === 'deshacer' && <>
        <h2>¿Deshacer este cobro?</h2>
        <p>La factura de {dlg.c.cliente} vuelve a quedar por cobrar y se descuentan {gs(dlg.c.monto)} Gs. de la caja.</p>
        <div className="err" role="alert">{er}</div>
        <div className="pie"><button className="b" onClick={() => setDlg(null)}>Cancelar</button>
          <button className="b r" data-af="" disabled={enviando} onClick={() => void deshacer(dlg.c)}>Deshacer</button></div>
      </>}
    </Modal>
  </>;
}

// ======================= Devoluciones =======================
const MOT = ['Rechazó al recibir', 'Producto equivocado', 'Vino en mal estado', 'Pidió de más', 'Otro'];
type Forma = '' | 'fav' | 'plata';

export function Devoluciones() {
  const [q, setQ] = useState('');
  const [docs, setDocs] = useState<DocDevolucion[] | null>(null);
  const [d, setD] = useState<DocDevolucionVer | null>(null);
  const [it, setIt] = useState<Record<string, number>>({});
  const [mot, setMot] = useState('');
  const [fo, setFo] = useState<Forma>('');
  const [er, setEr] = useState('');
  const [conf, setConf] = useState(false);
  const [erD, setErD] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [devs, setDevs] = useState<DevolucionHecha[]>([]);

  useEffect(() => {
    let vale = true;
    const t = setTimeout(() => datos.facturasParaDevolver(q).then(l => { if (vale) setDocs(l); }, e => setEr(mensaje(e))), q ? 250 : 0);
    return () => { vale = false; clearTimeout(t); };
  }, [q]);
  useEffect(() => { datos.ultimasDevoluciones().then(setDevs, () => undefined); }, []);

  const abrir = (id: string) => {
    setIt({}); setMot(''); setFo(''); setEr('');
    if (!id) return setD(null);
    datos.verParaDevolver(id).then(setD, e => setEr(mensaje(e)));
  };
  const forma: Forma = d && !d.conCliente && d.pagada ? 'plata' : fo;
  const avD = avisoDevolver(useEstadoFE(d?.id));   // reglas de la DNIT si es factura electrónica
  const T = d ? d.items.reduce((t, l) => t + l.precio * (it[l.id] || 0), 0) : 0;
  const pon = (l: LineaFactura, v: number) => { setEr(''); setIt(x => ({ ...x, [l.id]: Math.max(0, Math.min(v, l.cantidad - l.devuelto)) })); };

  async function registrar() {
    if (!mot) return setEr('Elegí el motivo.');
    if (d!.pagada && !forma) return setEr('Elegí si le queda crédito a favor o si le devolvés el dinero.');
    if (forma === 'plata' && d!.pagada && !(await datos.miCaja())) return setEr('Para devolver dinero, primero abrí la caja.');
    setErD(''); setConf(true);
  }
  async function registrarSi() {
    setEnviando(true);
    try {
      await datos.registrarDevolucion(d!.id, Object.entries(it).filter(x => x[1] > 0).map(([itemId, cantidad]) => ({ itemId, cantidad })), mot,
        d!.pagada ? (forma === 'plata' ? 'efectivo' : 'credito_a_favor') : null);
      void datos.sifenFirmar();   // la devolución sale como nota de crédito electrónica
      setConf(false); abrir('');
      const [l, u] = await Promise.all([datos.facturasParaDevolver(q), datos.ultimasDevoluciones()]);
      setDocs(l); setDevs(u);
    } catch (e) {
      setErD(e instanceof ErrorCys && e.codigo === 'NO_HAY_SUFICIENTE_EFECTIVO' ? 'No hay suficiente efectivo en la caja. Podés dejarle crédito a favor.' : mensaje(e));
    }
    setEnviando(false);
  }

  const f = norm(q);
  const lista = (docs ?? []).slice(0, f ? 30 : 8);
  const tag = (pagada: boolean) => <i className={`tg ${pagada ? 't2' : 't3'}`} style={{ fontStyle: 'normal' }}>{pagada ? 'Pagada' : 'Sin pagar'}</i>;

  let det: ReactNode = <Vacio t="Elegí la factura que trae el cliente" />;
  if (d) det = <>
    <button className="b vol" style={{ marginBottom: 12 }} onClick={() => abrir('')}>Volver a la lista</button>
    <div className="row cab"><div><h2>{d.cliente}</h2><small>Factura {d.numero} · {d.detalle}</small></div>
      <span className={`tg ${d.pagada ? 't2' : 't3'}`}>{d.pagada ? 'Pagada' : 'Sin pagar'}</span></div>
    {d.items.filter(l => l.cantidad).map(l => {
      const m = l.cantidad - l.devuelto, v = it[l.id] || 0;
      return <div key={l.id} className="li">
        <div className="pf"><Mini l={l} /><div><b>{l.producto}</b><Sub l={l} /><small>{gs(l.precio)} {l.forma ? 'la ' + l.forma : 'c/u'}</small></div></div>
        <div className="pi"><small>{l.devuelto ? 'Le quedan' : 'Llevó'}</small><b>{m}</b></div>
        {m ? <div className="stp">
          <button className="b" aria-label="Restar uno" onClick={() => pon(l, v - 1)}>−</button>
          <input inputMode="numeric" autoComplete="off" placeholder="0" aria-label={`Devuelve de ${l.producto}`} value={v || ''}
            onChange={e => pon(l, +e.target.value.replace(/\D/g, '').slice(0, 5) || 0)} />
          <button className="b" aria-label="Sumar uno" onClick={() => pon(l, v + 1)}>+</button>
          <button className="b" onClick={() => pon(l, m)}>Todo</button>
        </div> : <small>Ya devolvió todo</small>}
        <b className="num">{v ? gs(v * l.precio) : ''}</b>
      </div>;
    })}
    <div style={{ borderTop: '1px solid var(--lin2)', paddingTop: 4 }}>
      <label htmlFor="dm">Motivo</label>
      <select id="dm" value={mot} onChange={e => { setMot(e.target.value); setEr(''); }}>
        <option value="">Elegí el motivo</option>{MOT.map(m => <option key={m}>{m}</option>)}
      </select>
    </div>
    {d.pagada ? <>
      <label>¿Qué prefiere el cliente?</label>
      <div className="met">{([['fav', 'Crédito a favor para otra compra'], ['plata', 'Devolverle el dinero']] as const).map(([k, t]) => (
        <button key={k} className={`b ${forma === k ? 'g' : ''}`} aria-pressed={forma === k} disabled={k === 'fav' && !d.conCliente} onClick={() => { setFo(k); setEr(''); }}>{t}</button>
      ))}</div>
      {!d.conCliente && !avD && <p className="mut" style={{ marginTop: 6 }}>Sin nombre en la factura, solo se le puede devolver el dinero.</p>}
    </> : <p className="mut" style={{ marginTop: 12 }}>Todavía no la pagó: se descuenta de lo que tiene que pagar.</p>}
    <div className="rz"><Par grande t="Total devuelto" v={gs(T) + ' Gs.'} /></div>
    <AvisoFEp a={avD} />
    <div className="err" id="er" role="alert">{er}</div>
    <div className="pie" style={{ marginTop: 4 }}><button className="b g" style={{ minHeight: 52, fontSize: 17 }} disabled={!T || !!avD?.no} onClick={() => void registrar()}>Registrar devolución</button></div>
  </>;

  return <>
    <div className={`ped ${d ? 'con' : ''}`}>
      <div className="card lst">
        <input id="dbus" placeholder="N° de factura o cliente" aria-label="Buscar factura" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 10 }} />
        <div id="dl">{lista.length ? lista.map(x => (
          <button key={x.id} className={`pd ${x.id === d?.id ? 'on' : ''}`} onClick={() => abrir(x.id)}>
            <b>{x.cliente}</b><span><small>{x.numero}<br />{x.detalle}</small>{tag(x.pagada)}</span>
          </button>
        )) : docs && <p className="mut" style={{ padding: '10px 4px' }}>No hay facturas con ese dato en los últimos 3 meses.</p>}</div>
        {devs.length > 0 && <><h3>Últimas devoluciones</h3>{devs.map((x, i) => (
          <div key={i} className="pd"><b>{x.cliente}</b><span><small>{x.hora}<br />{x.destino}</small><b>{gs(x.monto)}</b></span></div>
        ))}</>}
      </div>
      <div className="card det">{det}</div>
    </div>
    <Modal abierto={conf} alCerrar={() => setConf(false)}>
      {d && <>
        <h2>¿Registrar la devolución?</h2>
        {d.pagada && forma === 'plata' ? <div className="vto">Entregale al cliente<b>{gs(T)} Gs.</b></div>
          : <p style={{ marginTop: 8 }}>{d.pagada ? <>A {d.cliente} le quedan <b>{gs(T)} Gs.</b> a favor para otra compra.</> : <>Se descuentan <b>{gs(T)} Gs.</b> de lo que tiene que pagar.</>}</p>}
        <p className="mut" style={{ marginTop: 12 }}>Los productos vuelven a entrar al stock.</p>
        <div className="err" role="alert">{erD}</div>
        <div className="pie"><button className="b" onClick={() => setConf(false)}>Cancelar</button>
          <button className="b g" data-af="" disabled={enviando} onClick={() => void registrarSi()}>Registrar</button></div>
      </>}
    </Modal>
  </>;
}
