// Módulo 2 · Caja: apertura, cobro, retiro, anulación, pausa y cierre.
// Copia apertura(), pos(), pago() y sus ventanas del prototipo (diseno/index.html).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  datos, type CajaAbierta, type Cliente, type Cuenta, type FacturaDeCaja, type Forma, type Metodo,
  type Negocio, type Producto, type Retiro, type VentaHecha,
} from '../datos';
import { mensaje } from '../errores';
import { Modal } from '../marco/Modal';
import { useElectronica, VistaKude } from '../marco/Kude';
import { AvisoFEp, ConAvisoFE } from '../marco/avisoFE';
import { foto } from './fotos';
import { DEN, MET, METODO, SN, enGs, fino, gs, norm, nu, nuevoId, plu } from './util';

const largo = (n: number) => ({ '--n': gs(n).length } as CSSProperties);
const Foto = ({ p }: { p: Producto }) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: foto({ c: p.codigo, n: p.nombre, foto: p.foto }) }} />;
const Par = ({ t, v, c }: { t: ReactNode; v: ReactNode; c?: string }) =>
  <div className="par" style={c ? { fontWeight: 700, fontSize: 17 } : undefined}><span>{t}</span><b className={c || ''}>{v}</b></div>;

// ---------------------------------------------------------------------------
export function Caja({ cuenta, alCambiar }: { cuenta: Cuenta; alCambiar: (c: CajaAbierta | null) => void }) {
  const [caja, setCaja] = useState<CajaAbierta | null | undefined>(undefined);
  const [proxima, setProxima] = useState(0);
  const [negocio, setNegocio] = useState<Negocio | null>(null);
  const [aviso, setAviso] = useState<{ t: string; x: string } | null>(null);

  useEffect(() => {
    Promise.all([datos.miCaja(), datos.proximaCaja(), datos.negocio()]).then(([c, p, n]) => { setCaja(c); setProxima(p); setNegocio(n); });
  }, []);
  const pon = (c: CajaAbierta | null) => { setCaja(c); alCambiar(c); };

  if (caja === undefined || !negocio) return null;
  return <>
    {caja
      ? <Pos cuenta={cuenta} caja={caja} negocio={negocio} alCerrar={async contado => {
          const n = caja.numero; pon(null); setProxima(await datos.proximaCaja());
          setAviso({ t: `Caja N° ${n} cerrada`, x: `Contaste ${gs(contado)} Gs. en efectivo. Ya podés abrir una caja nueva.` });
        }} />
      : <Apertura numero={proxima} alAbrir={pon} />}
    <Modal abierto={!!aviso} alCerrar={() => setAviso(null)} clave={aviso?.t}>
      {aviso && <><h2>{aviso.t}</h2><p>{aviso.x}</p><div className="pie"><button className="b p" data-af="" onClick={() => setAviso(null)}>Entendido</button></div></>}
    </Modal>
  </>;
}

// ---------------------------------------------------------------------------
function Apertura({ numero, alAbrir }: { numero: number; alAbrir: (c: CajaAbierta) => void }) {
  const [monto, setMonto] = useState('');
  const [er, setEr] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (fino) ref.current?.focus(); }, []);
  const abrir = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!nu(monto)) return setEr('Escribí con cuánto dinero empezás.');
    try { alAbrir(await datos.abrirCaja(nu(monto))); } catch (e) { setEr(mensaje(e)); }
  };
  return (
    <form className="card apert" id="fa" onSubmit={abrir}>
      <h2>Abrir caja N° {numero}</h2><p className="mut">Contá el efectivo con el que empezás el turno.</p>
      <label htmlFor="mi">Monto inicial (Gs.)</label>
      <input id="mi" ref={ref} className="num gs" inputMode="numeric" autoComplete="off" placeholder="0" value={monto}
        onChange={e => { setMonto(enGs(e.target.value)); setEr(''); }} />
      <div className="q4">{[50000, 100000, 150000, 200000].map(x =>
        <button key={x} type="button" className="b" onClick={() => { setMonto(gs(x)); setEr(''); }}>{gs(x)}</button>)}</div>
      <div className="err" id="er">{er}</div>
      <button className="b g" style={{ width: '100%', minHeight: 54, fontSize: 17 }}>Abrir caja y empezar a vender</button>
    </form>
  );
}

// ---------------------------------------------------------------------------
interface Linea { pid: number; fid: number | null; q: number }
type Op = { p: Producto; f: Forma | null; u: number; precio: number; t: string };
type Dlg =
  | { k: 'lista' } | { k: 'ver'; pid: number } | { k: 'tope'; pid: number; fid: number | null; L: number; q: number }
  | { k: 'aviso'; t: string; x: string } | { k: 'buscar' } | { k: 'nuevo' } | { k: 'vaciar' }
  | { k: 'venta'; v: VentaHecha; met: string; recibido: number; efectivo: boolean }
  | { k: 'retiro' } | { k: 'retiroOk'; id: number; monto: number }
  | { k: 'anular'; l: FacturaDeCaja[] } | { k: 'pausa' } | { k: 'cierre' } | { k: 'kude'; facturaId: string };

const formas = (p: Producto): Op[] => [
  { p, f: null, u: 1, precio: p.precio, t: p.unidad || 'unidad' },
  ...p.formas.map(f => ({ p, f, u: f.unidades, precio: f.precio, t: `${f.nombre} de ${f.unidades}` })),
];

function Pos({ cuenta, caja, negocio, alCerrar }: { cuenta: Cuenta; caja: CajaAbierta; negocio: Negocio; alCerrar: (contado: number) => void }) {
  const [prods, setProds] = useState<Producto[]>([]);
  const [clis, setClis] = useState<Cliente[]>([]);
  const [cart, setCart] = useState<Linea[]>([]);
  const [sel, setSel] = useState(-1);
  const [cli, setCli] = useState<Cliente | null>(null);
  const [met, setMet] = useState<string>('Efectivo');
  const [rec, setRec] = useState(0);
  const [mix, setMix] = useState([0, 0, 0, 0]);
  const [usf, setUsf] = useState(false);
  const [bus, setBus] = useState('');
  const [can, setCan] = useState('1');
  const [hi, setHi] = useState(0);
  const [sugVer, setSugVer] = useState(true);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [comprobante, setComprobante] = useState<Retiro | null>(null);
  const idVenta = useRef(nuevoId());
  const busRef = useRef<HTMLInputElement>(null);

  const cargar = useCallback(() => Promise.all([datos.productos(), datos.clientes()]).then(([p, c]) => { setProds(p); setClis(c); }), []);
  useEffect(() => { cargar(); }, [cargar]);

  // ---- cuentas, como en el prototipo ----
  const prod = (pid: number) => prods.find(p => p.id === pid)!;
  const forma = (l: Linea) => (l.fid ? prod(l.pid)?.formas.find(f => f.id === l.fid) ?? null : null);
  const un = (l: Linea) => forma(l)?.unidades ?? 1;
  const pv = (l: Linea) => forma(l)?.precio ?? prod(l.pid).precio;
  const libre = (pid: number) => (prods.find(p => p.id === pid)?.libre ?? 0) - cart.reduce((t, l) => t + (l.pid === pid ? l.q * un(l) : 0), 0);
  const total = cart.reduce((t, l) => t + pv(l) * l.q, 0);
  const iva = (i: number) => Math.round(cart.reduce((t, l) => t + (prod(l.pid).iva === i ? pv(l) * l.q : 0), 0) / (i === 10 ? 11 : 21));
  const favC = cli?.credito ?? 0;
  const usado = usf ? Math.min(favC, total) : 0;
  const pagar = total - usado;
  const unidades = cart.reduce((a, l) => a + l.q * un(l), 0);

  // ---- búsqueda: primero el código exacto, después lo que empieza igual; lo agotado al final ----
  const parte = () => { const t = bus.trim(), m = t.match(/^(\d{1,4})\s*[*x]\s*(.*)/i); return m ? { q: +m[1], t: m[2] } : { q: nu(can) || 1, t }; };
  const busca = (t: string): Op[] => (norm(t).trim() ? buscaTodo(prods, t, libre) : []);
  const sugs = useMemo(() => busca(parte().t).slice(0, 6), [bus, can, prods, cart]); // eslint-disable-line react-hooks/exhaustive-deps
  const hiOk = Math.max(0, Math.min(hi, sugs.length - 1));

  const nombreDe = (pid: number, fid: number | null) => { const p = prod(pid), f = p.formas.find(x => x.id === fid); return p.nombre + (f ? ` por ${f.nombre}` : ''); };
  const poner = (pid: number, fid: number | null, q: number) => {
    if (q < 1) return;
    setHi(0);
    const p = prod(pid), u = p.formas.find(f => f.id === fid)?.unidades ?? 1, L = Math.floor(libre(pid) / u);
    if (q > L) {
      if (L < 1) return setDlg({ k: 'aviso', t: 'Sin stock para vender', x: `No hay stock libre de ${nombreDe(pid, fid)}.` });
      return setDlg({ k: 'tope', pid, fid, L, q });
    }
    let i = cart.findIndex(l => l.pid === pid && l.fid === fid);
    const n = [...cart];
    if (i < 0) i = n.push({ pid, fid, q: 0 }) - 1;
    n[i] = { ...n[i], q: n[i].q + q };
    setCart(n); setSel(i); setDlg(null); setBus(''); setCan('1');
  };
  const agregar = () => {
    const { q, t } = parte();
    if (!t) return busRef.current?.focus();
    const a = busca(t)[hiOk];
    if (a) poner(a.p.id, a.f?.id ?? null, q);
    else setDlg({ k: 'aviso', t: 'No se encontró el artículo', x: 'Revisá el código o buscalo en la lista.' });
  };
  const pone = (pid: number, fid: number | null) => poner(pid, fid, parte().q);
  const quitar = () => { if (!cart[sel]) return; const n = cart.filter((_, i) => i !== sel); setCart(n); setSel(n.length - 1); };
  const mas = () => { const l = cart[sel]; if (l) poner(l.pid, l.fid, 1); };
  const menos = () => { const l = cart[sel]; if (!l) return; if (l.q - 1 < 1) quitar(); else setCart(cart.map((x, i) => (i === sel ? { ...x, q: x.q - 1 } : x))); };
  const cantidad = (i: number, v: string) => {
    const l = cart[i], q = nu(v), m = l.q + Math.floor(libre(l.pid) / un(l));
    setSel(i);
    if (!q) { const n = cart.filter((_, j) => j !== i); setCart(n); setSel(n.length - 1); return; }
    setCart(cart.map((x, j) => (j === i ? { ...x, q: Math.min(q, m) } : x)));
    if (q > m) { const f = forma(l); setDlg({ k: 'aviso', t: 'No alcanza el stock', x: `Solo hay ${f ? `${m} ${plu(f.nombre, m)}` : m} de ${prod(l.pid).nombre}. Se dejó en ${m}.` }); }
  };
  const limpia = () => { setCart([]); setSel(-1); setCli(null); setMet('Efectivo'); setRec(0); setMix([0, 0, 0, 0]); setUsf(false); idVenta.current = nuevoId(); };

  // ---- pago(): vuelto y botón ----
  let ok = total > 0, dif = 0, tx = 'VUELTO';
  if (met === 'Efectivo') { dif = rec - pagar; tx = dif < 0 ? 'FALTA' : 'VUELTO'; ok = ok && dif >= 0; }
  else if (met === 'Pago mixto') { dif = mix.reduce((a, b) => a + b) - pagar; tx = dif < 0 ? 'FALTA' : dif > 0 ? 'SOBRA' : 'COMPLETO'; ok = ok && !dif && mix.filter(x => x).length > 1; }
  else tx = 'EXACTO';
  const mal = tx === 'FALTA' || tx === 'SOBRA';
  const textoCobrar = total ? (pagar ? 'COBRAR ' + gs(pagar) : 'Entregar sin cobrar') : 'COBRAR';

  const cobrar = async () => {
    if (!ok || enviando) return;
    const pagos: { metodo: Metodo; monto: number }[] = !pagar ? []
      : met === 'Pago mixto' ? mix.map((m, i) => ({ metodo: METODO[i], monto: m })).filter(p => p.monto)
      : [{ metodo: METODO[MET.indexOf(met as typeof MET[number])], monto: pagar }];
    setEnviando(true);
    try {
      const v = await datos.venderEnCaja({
        id: idVenta.current, total, clienteId: cli?.id ?? null, usarCredito: usf && usado > 0, pagos,
        items: cart.map(l => ({ productoId: l.pid, formaId: l.fid, cantidad: l.q })),
      });
      const efectivo = !!pagar && met === 'Efectivo';
      const recibido = efectivo ? rec : pagar;
      void datos.sifenFirmar();   // factura electrónica: que quede firmada para imprimirla con su QR
      setDlg({ k: 'venta', v, met: pagar ? met : 'Crédito a favor', recibido, efectivo });
      limpia(); cargar();
    } catch (e) {
      setDlg({ k: 'aviso', t: 'No se pudo cobrar', x: mensaje(e) });
      cargar();
    } finally { setEnviando(false); }
  };

  // ---- ventanas ----
  const retiro = () => setDlg({ k: 'retiro' });
  const anular = async () => {
    const l = await datos.facturasParaAnular();
    if (!l.length) return setDlg({ k: 'aviso', t: 'No hay facturas para anular', x: 'Solo se pueden anular las facturas emitidas en esta caja.' });
    setDlg({ k: 'anular', l });
  };
  const pausar = () => setDlg({ k: 'pausa' });
  const cerrar = () => cart.length
    ? setDlg({ k: 'aviso', t: 'Hay una venta sin cobrar', x: 'Cobrala o vaciala antes de cerrar la caja.' })
    : setDlg({ k: 'cierre' });
  const exactoF = () => { if (met === 'Efectivo') setRec(pagar); };

  // ---- teclado ----
  const recRef = useRef<HTMLInputElement>(null);
  const teclas = useRef<(ev: KeyboardEvent) => void>(() => {});
  teclas.current = ev => {
    const id = (ev.target as HTMLElement)?.id, val = (ev.target as HTMLInputElement)?.value;
    if (id === 'bus' && /^Arrow(Up|Down)$/.test(ev.key) && val) { ev.preventDefault(); const n = sugs.length; if (n) setHi((hiOk + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n); return; }
    if (id === 'bus' && ev.key === 'Escape') { setBus(''); return; }
    if (id === 'bus' && !val && /^[+-]$/.test(ev.key) && cart[sel]) { ev.preventDefault(); return ev.key === '+' ? mas() : menos(); }
    if (id === 'bus' && ev.key === 'Enter') { ev.preventDefault(); return agregar(); }
    if (id === 'can' && ev.key === 'Enter') return agregar();
    if (id === 'rec' && ev.key === 'Enter') { void cobrar(); return; }
    const k = (ev.ctrlKey ? 'C+' : '') + ev.key.toUpperCase();
    const H: Record<string, () => void> = {
      F2: () => setDlg({ k: 'lista' }), F3: () => setDlg({ k: 'buscar' }), F4: () => setDlg({ k: 'nuevo' }), F6: () => setCli(null),
      F8: exactoF, F9: () => recRef.current?.focus(), F11: () => { const m = [...MET, 'Pago mixto']; setMet(m[(m.indexOf(met) + 1) % 5]); },
      F12: () => void cobrar(), 'C+R': retiro, 'C+U': () => void anular(), 'C+P': pausar, 'C+F9': cerrar,
    };
    if (k === 'DELETE' && !dlg && !val) return quitar();
    if (!H[k]) return;
    ev.preventDefault();
    if (!dlg) H[k]();
  };
  useEffect(() => { const f = (ev: KeyboardEvent) => teclas.current(ev); document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, []);

  // ---- pausa por no usarla ----
  const uso = useRef(Date.now()), dlgRef = useRef(dlg);
  dlgRef.current = dlg;
  useEffect(() => {
    const marca = () => { uso.current = Date.now(); };
    for (const x of ['pointerdown', 'keydown']) addEventListener(x, marca, true);
    const t = setInterval(() => {
      if (negocio.pausaMinutos && !dlgRef.current && Date.now() - uso.current > negocio.pausaMinutos * 6e4) setDlg({ k: 'pausa' });
    }, 5000);
    return () => { clearInterval(t); for (const x of ['pointerdown', 'keydown']) removeEventListener(x, marca, true); };
  }, [negocio.pausaMinutos]);

  // después de cada cambio, el cursor vuelve a "Escaneá, código o nombre"
  useEffect(() => { if (fino && !dlg) busRef.current?.focus(); }, [cart, cli, met, usf, dlg]);
  // al imprimir el comprobante
  useEffect(() => { if (comprobante) { window.print(); setComprobante(null); } }, [comprobante]);

  const dispo = (pid: number, u = 1) => { const n = Math.floor(libre(pid) / u); return n > 0 ? <span className="dp">{n} disponible{n === 1 ? '' : 's'}</span> : <span className="dp dn">Sin stock</span>; };
  const Mini = ({ p }: { p: Producto }) => <button type="button" className="mini" aria-label={`Ver ${p.nombre} en grande`} onClick={() => setDlg({ k: 'ver', pid: p.id })}><Foto p={p} /></button>;
  const q = parte().q;

  return <>
    <div className="card row hk"><div><b>Caja N° {caja.numero} abierta</b><br /><small>desde {caja.desde}</small></div><span className="sp" />
      <button className="b" onClick={retiro}>Retiro de dinero <kbd>Ctrl+R</kbd></button>
      <button className="b" onClick={() => void anular()}>Anular factura <kbd>Ctrl+U</kbd></button>
      <button className="b" onClick={pausar}>Pausar caja</button>
      <button className="b k" onClick={cerrar}>Cerrar caja</button></div>
    <div className="pos"><div className="izq">
      <div className="card hk"><div className="row"><div><b style={{ fontSize: 16.5 }}>{cli ? cli.nombre : SN.nombre}</b><br /><small>RUC / CI: {cli ? cli.ruc : SN.ruc}</small></div>
        {favC ? <button className={`b sp ${usf ? 'g' : ''}`} aria-pressed={usf} onClick={() => setUsf(!usf)}>{usf ? 'Usando' : 'Usar'} crédito a favor: {gs(favC)}</button> : null}</div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="b" onClick={() => setDlg({ k: 'buscar' })}>Buscar <kbd>F3</kbd></button>
          <button className="b" onClick={() => setDlg({ k: 'nuevo' })}>Nuevo <kbd>F4</kbd></button>
          <button className="b" onClick={() => setCli(null)}>Sin nombre <kbd>F6</kbd></button></div></div>
      <div className="card hk"><div className="add" onFocus={() => setSugVer(true)}>
        <input id="bus" ref={busRef} autoComplete="off" placeholder="Escaneá, código o nombre" aria-label="Escaneá, código o nombre del artículo"
          value={bus} onChange={e => { setBus(e.target.value); setHi(0); setSugVer(true); }} />
        <input id="can" className="num" inputMode="numeric" value={can} aria-label="Cantidad" onChange={e => setCan(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        <button className="b p" onClick={agregar}>+ Agregar</button>
        <button className="b" onClick={() => setDlg({ k: 'lista' })}>Lista <kbd>F2</kbd></button>
        <div id="sug">{sugVer && parte().t ? <>
          {sugs.map((x, i) => <div key={x.p.id + '|' + (x.f?.id ?? '')} className={`itw ${i === hiOk ? 'hi' : ''} ${libre(x.p.id) < x.u ? 'ago' : ''}`}><Mini p={x.p} />
            <button tabIndex={-1} onClick={() => pone(x.p.id, x.f?.id ?? null)}><span className="sn">{x.p.nombre}<small>{x.f ? <b className="fo1">{x.t}</b> : x.p.codigo}</small></span>
              <b>{gs(x.precio)} Gs.{dispo(x.p.id, x.u)}</b></button></div>)}
          {sugs.length
            ? <p className="su">{q > 1 ? <>Se agregan <b>{q}</b>. </> : null}Enter agrega el marcado, ↑ ↓ para elegir otro</p>
            : <p className="su">No se encontró. Probá con otro nombre o código.</p>}
        </> : null}</div></div>
        {cart.length
          ? <div className="lin"><table><thead><tr><th className="cod">Código</th><th>Artículo</th><th className="n">Precio</th><th className="n">Cant.</th><th className="n cod">IVA</th><th className="n">Subtotal</th></tr></thead>
            <tbody>{cart.map((l, i) => { const a = prod(l.pid), f = forma(l); return (
              <tr key={l.pid + '|' + l.fid} className={i === sel ? 'sel' : ''} onClick={() => setSel(i)}>
                <td className="cod">{a.codigo}</td><td>{a.nombre}{f ? <small style={{ display: 'block' }}>{f.nombre} de {f.unidades}</small> : null}</td>
                <td className="n">{gs(pv(l))}</td>
                <td className="n"><Cant valor={l.q} nombre={a.nombre} alCambiar={v => cantidad(i, v)} /></td>
                <td className="n cod">{a.iva}%</td><td className="n">{gs(pv(l) * l.q)}</td></tr>); })}</tbody></table></div>
          : <div className="vac" style={{ margin: '12px 0' }}><b>Todavía no hay artículos</b><span className="mut">Escaneá o escribí el producto y presioná Enter.<br />Para llevar varios: 3*arroz</span></div>}
        <div className="row"><button className="b" aria-label="Restar uno" onClick={menos}>−</button><button className="b" aria-label="Sumar uno" onClick={mas}>+</button>
          <button className="b" onClick={quitar}>Quitar <kbd>Supr</kbd></button><small className="sp">{cart.length} línea(s)</small></div></div></div>
      <div className="der"><div className="tot">Total a cobrar (Gs.)<strong style={largo(pagar)}>{gs(pagar)}</strong>
        {usado ? <div>Crédito a favor usado <b>−{gs(usado)}</b></div> : null}
        <div>Artículos <b>{cart.length} ({unidades} u.)</b></div>
        <div>IVA incluido <span>5% <b>{gs(iva(5))}</b> · 10% <b>{gs(iva(10))}</b></span></div></div>
        <div className="card"><b>Método de pago</b><div className="met">{[...MET, 'Pago mixto'].map(m =>
          <button key={m} className={`b ${m === met ? 'g' : ''}`} aria-pressed={m === met} onClick={() => setMet(m)}>{m}</button>)}</div>
          {met === 'Efectivo' ? <>
            <label htmlFor="rec">Recibido del cliente</label>
            <input id="rec" ref={recRef} className="num gs" inputMode="numeric" autoComplete="off" value={rec ? gs(rec) : ''} onChange={e => setRec(nu(e.target.value))} />
            <div className="rap"><button className="b" onClick={exactoF}>Exacto</button>{[10, 20, 50, 100].map(x =>
              <button key={x} className="b" onClick={() => setRec(rec + x * 1000)}>+{x}mil</button>)}<button className="b" onClick={() => setRec(0)}>Borrar</button></div>
          </> : met === 'Pago mixto' ? <>
            <div className="mx">{MET.map((m, i) => [
              <label key={'l' + i} htmlFor={'m' + i}>{m}</label>,
              <input key={'i' + i} id={'m' + i} className="num gs" inputMode="numeric" autoComplete="off" value={mix[i] ? gs(mix[i]) : ''}
                onChange={e => setMix(mix.map((x, j) => (j === i ? nu(e.target.value) : x)))} />])}</div>
            <p className="mut" style={{ marginTop: 8 }}>La suma debe ser exacta. El pago mixto no da vuelto.</p>
          </> : <p className="mut" style={{ marginTop: 10 }}>Se cobra el monto exacto. Confirmá el pago antes de cobrar.</p>}
          <div id="res" className={mal ? 'fal' : total && dif > 0 ? 'vue' : 'ok'}><span>{tx}</span>
            <b style={largo(Math.abs(dif))}>{gs(Math.abs(!total && tx === 'VUELTO' ? 0 : dif))}</b></div></div>
        <div className="row" style={{ flexWrap: 'nowrap' }}><button className="b g" id="cob" disabled={!ok || enviando} onClick={() => void cobrar()}>{textoCobrar}</button>
          <button className="b" style={{ minHeight: 56 }} onClick={() => { if (cart.length) setDlg({ k: 'vaciar' }); }}>Vaciar</button></div></div></div>
    <div className="tec">{[['+ −', 'Cambiar cantidad'], ['F8', 'Exacto'], ['F9', 'Recibido'], ['F11', 'Cambiar método'], ['F12', 'Cobrar'], ['Ctrl+P', 'Pausar'], ['Ctrl+F9', 'Cerrar caja']]
      .map(([k, n]) => <span key={k}><kbd>{k}</kbd> {n}</span>)}</div>

    <Modal abierto={!!dlg} alCerrar={() => setDlg(null)} fijo={dlg?.k === 'pausa'} clase={dlg?.k === 'ver' ? 'ancho' : ''}
      clave={dlg ? dlg.k + ('pid' in dlg ? dlg.pid : '') + ('t' in dlg ? dlg.t : '') : ''}>
      {dlg && <Ventana key={dlg.k + ('pid' in dlg ? dlg.pid : '') + ('t' in dlg ? dlg.t : '')} dlg={dlg} cerrar={() => setDlg(null)} ir={setDlg} cuenta={cuenta} caja={caja} negocio={negocio}
        prods={prods} clis={clis} libre={libre} dispo={dispo} Mini={Mini} pone={pone}
        tope={() => { if (dlg.k === 'tope') { setDlg(null); poner(dlg.pid, dlg.fid, dlg.L); } }}
        vaciar={() => { setDlg(null); limpia(); }}
        elegir={c => { setCli(c); setUsf(false); setDlg(null); }}
        clienteNuevo={c => { setClis([...clis, c]); setCli(c); setUsf(false); setDlg(null); }}
        imprimir={async id => setComprobante(await datos.verRetiro(id))}
        alCerrar={alCerrar} anulada={() => cargar()} />}
    </Modal>
    {createPortal(<div id="imprimir">{comprobante && <Comprobante r={comprobante} />}</div>, document.body)}
  </>;
}

/** Cantidad de una línea: se aplica al salir del campo o con Enter (el "change" del prototipo). */
function Cant({ valor, nombre, alCambiar }: { valor: number; nombre: string; alCambiar: (v: string) => void }) {
  const [v, setV] = useState(String(valor));
  useEffect(() => setV(String(valor)), [valor]);
  return <input className="cq" inputMode="numeric" autoComplete="off" value={v} aria-label={`Cantidad de ${nombre}`}
    onClick={e => { e.stopPropagation(); e.currentTarget.select(); }}
    onChange={e => setV(e.target.value.replace(/\D/g, '').slice(0, 4))}
    onBlur={() => { if (v !== String(valor)) alCambiar(v); }}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

// ---------------------------------------------------------------------------
// Contenido de cada ventana
function Ventana(x: {
  dlg: Dlg; cerrar: () => void; ir: (d: Dlg) => void; cuenta: Cuenta; caja: CajaAbierta; negocio: Negocio;
  prods: Producto[]; clis: Cliente[]; libre: (pid: number) => number; dispo: (pid: number, u?: number) => ReactNode;
  Mini: (p: { p: Producto }) => ReactNode; pone: (pid: number, fid: number | null) => void; tope: () => void; vaciar: () => void;
  elegir: (c: Cliente) => void; clienteNuevo: (c: Cliente) => void; imprimir: (id: number) => void;
  alCerrar: (contado: number) => void; anulada: () => void;
}) {
  const { dlg, cerrar } = x;
  const [er, setEr] = useState('');
  const [f1, setF1] = useState('');
  const [f2, setF2] = useState('');
  const [f3, setF3] = useState('');
  const [cnt, setCnt] = useState<string[]>(DEN.map(() => ''));
  const [ocupado, setOcupado] = useState(false);
  const Pie = ({ tx, c, dis }: { tx: string; c: string; dis?: boolean }) =>
    <><div className="err" id="er">{er}</div><div className="pie"><button type="button" className="b" onClick={cerrar}>Cancelar</button>
      <button className={`b ${c}`} disabled={dis || ocupado}>{tx}</button></div></>;
  const enviar = (f: () => Promise<void>) => async (ev: FormEvent) => {
    ev.preventDefault(); setEr(''); setOcupado(true);
    try { await f(); } catch (e) { setEr(mensaje(e)); } finally { setOcupado(false); }
  };
  const cambia = (s: (v: string) => void) => (e: { target: { value: string } }) => { s(e.target.value); setEr(''); };

  switch (dlg.k) {
    case 'aviso':
      return <><h2>{dlg.t}</h2><p>{dlg.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>;

    case 'lista': {
      const f = f1;
      const l = (f.trim()
        ? buscaTodo(x.prods, f, x.libre)
        : x.prods.flatMap(formas)).slice(0, 60);
      return <><h2>Lista de artículos</h2>
        <input id="fl" placeholder="Buscar" aria-label="Buscar artículo" data-af="" value={f} onChange={e => setF1(e.target.value)} />
        <div id="ls" style={{ marginTop: 8 }}>{l.length ? l.map(o =>
          <div key={o.p.id + '|' + (o.f?.id ?? '')} className="itw"><x.Mini p={o.p} />
            <button type="button" className="it" onClick={() => x.pone(o.p.id, o.f?.id ?? null)}><span>{o.p.nombre}<small>{o.f ? <b className="fo1">{o.t}</b> : o.p.codigo}</small></span>
              <b>{gs(o.precio)} Gs.{x.dispo(o.p.id, o.u)}</b></button></div>)
          : <p className="mut">No hay artículos con ese nombre.</p>}</div>
        <div className="pie"><button className="b" onClick={cerrar}>Cerrar</button></div></>;
    }

    case 'ver': {
      const a = x.prods.find(p => p.id === dlg.pid)!, L = x.libre(a.id), may = (t: string) => t[0].toUpperCase() + t.slice(1);
      return <><div className="vg"><div className="fo"><Foto p={a} /></div><div><h2>{a.nombre}</h2>
        <p className="mut">{a.codigo} · {a.categoria}{a.marca ? ' · ' + a.marca : ''}</p>
        <div className="rz"><Par t={a.formas.length ? 'Precio por ' + (a.unidad || 'unidad') : 'Precio'} v={gs(a.precio) + ' Gs.'} c="pos2" />
          {a.formas.map(f => <Par key={f.id} t={`${may(f.nombre)} de ${f.unidades}`} v={gs(f.precio) + ' Gs.'} c="pos2" />)}
          <Par t="Disponible para vender" v={L} /><Par t="IVA" v={a.iva + '%'} /></div></div></div>
        <div className="pie"><button className="b" onClick={() => x.ir({ k: 'lista' })}>Ver la lista</button><button className="b" onClick={cerrar}>Cerrar</button>
          <button className="b g" disabled={L < 1} data-af="" onClick={() => x.pone(a.id, null)}>{a.formas.length ? 'Agregar ' + (a.unidad || 'unidad') : 'Agregar a la venta'}</button>
          {a.formas.map(f => <button key={f.id} className="b g" disabled={L < f.unidades} onClick={() => x.pone(a.id, f.id)}>Agregar {f.nombre}</button>)}</div></>;
    }

    case 'tope': {
      const p = x.prods.find(z => z.id === dlg.pid)!, fn = p.formas.find(f => f.id === dlg.fid)?.nombre, L = dlg.L;
      return <><h2>{L === 1 ? 'Solo queda' : 'Solo quedan'} {L} {fn ? plu(fn, L) : L === 1 ? 'libre' : 'libres'}</h2>
        <p>Pediste {dlg.q} de {p.nombre}{fn ? ` por ${fn}` : ''}.</p>
        <div className="pie"><button className="b" onClick={cerrar}>Cancelar</button><button className="b g" data-af="" onClick={x.tope}>Agregar {L}</button></div></>;
    }

    case 'vaciar':
      return <><h2>¿Vaciar esta venta?</h2><p>Se quitan todos los artículos cargados.</p>
        <div className="pie"><button className="b" onClick={cerrar}>Cancelar</button><button className="b r" data-af="" onClick={x.vaciar}>Vaciar</button></div></>;

    case 'buscar': {
      const l = x.clis.filter(c => (c.nombre + (c.ruc ?? '')).toLowerCase().includes(f1.toLowerCase()));
      return <><h2>Buscar cliente</h2>
        <input id="fc" placeholder="Nombre o RUC" aria-label="Buscar cliente" data-af="" value={f1} onChange={e => setF1(e.target.value)} />
        <div id="ls" style={{ marginTop: 8 }}>{l.length ? l.map(c =>
          <button key={c.id} type="button" className="it" onClick={() => x.elegir(c)}><span>{c.nombre}<small>{c.ruc}{c.credito ? ` · Crédito a favor: ${gs(c.credito)}` : ''}</small></span></button>)
          : <p className="mut">No está cargado. Usá Nuevo para agregarlo.</p>}</div>
        <div className="pie"><button className="b" onClick={cerrar}>Cerrar</button></div></>;
    }

    case 'nuevo':
      return <form id="fn" onSubmit={enviar(async () => {
        const n = f1.trim(), r = f2.trim();
        if (!n) return setEr('Falta el nombre.');
        if (!/^\d{5,8}(-\d)?$/.test(r)) return setEr('El RUC o CI debe ser como 4521367 o 4521367-0.');
        x.clienteNuevo(await datos.crearCliente(n, r));
      })}><h2>Nuevo cliente</h2>
        <label htmlFor="nn">Nombre o razón social</label><input id="nn" maxLength={60} autoComplete="off" data-af="" value={f1} onChange={cambia(setF1)} />
        <label htmlFor="nr">RUC o CI</label><input id="nr" maxLength={12} autoComplete="off" value={f2} onChange={cambia(setF2)} />
        <Pie tx="Guardar" c="p" /></form>;

    case 'venta': {
      const { v, met, recibido, efectivo } = dlg, t = v.total - v.creditoUsado;
      return <><h2 style={{ color: 'var(--pos)' }}>¡Venta registrada!</h2><p className="mut">Factura N° {v.numero}</p>
        <div style={{ marginTop: 12 }}><div className="par">Total <b>{gs(v.total)} Gs.</b></div>
          {v.creditoUsado ? <div className="par">Crédito a favor usado <b>−{gs(v.creditoUsado)} Gs.</b></div> : null}
          <div className="par">Pago <b>{met}</b></div>
          {efectivo ? <div className="par">Recibido <b>{gs(recibido)} Gs.</b></div> : null}</div>
        {efectivo ? <div className={`vto ${recibido > t ? 'vue' : ''}`}>{recibido > t ? 'Entregá de vuelto (Gs.)' : 'Sin vuelto'}<b style={largo(recibido - t)}>{gs(recibido - t)}</b></div> : null}
        <div className="pie"><ImprimirFactura id={v.facturaId} ir={x.ir} /><button className="b p" data-af="" onClick={cerrar}>Nueva venta <kbd>Enter</kbd></button></div></>;
    }

    case 'kude':
      return <VistaKude facturaId={dlg.facturaId} cerrar={cerrar} />;

    case 'retiro':
      return <form id="fr" onSubmit={enviar(async () => {
        const m = nu(f1), t = f2.trim(), quien = f3.trim();
        if (!m) return setEr('Escribí el monto.');
        if (!t) return setEr('Escribí el motivo.');
        if (quien.length < 2) return setEr('Escribí quién se lleva el dinero.');
        if (x.negocio.retiroMaximo && m > x.negocio.retiroMaximo) return setEr(`Retiros de más de ${gs(x.negocio.retiroMaximo)} los hace el administrador.`);
        const id = await datos.retirarDinero(m, t, quien);
        x.ir({ k: 'retiroOk', id, monto: m });
      })}><h2>Retiro de dinero</h2>
        <label htmlFor="rm">Monto (Gs.)</label><input id="rm" className="num gs" inputMode="numeric" autoComplete="off" data-af="" value={f1} onChange={e => { setF1(enGs(e.target.value)); setEr(''); }} />
        <label htmlFor="rt">Motivo</label><input id="rt" maxLength={80} autoComplete="off" value={f2} onChange={cambia(setF2)} />
        <label htmlFor="rq">¿Quién se lleva el dinero?</label><input id="rq" maxLength={60} autoComplete="off" value={f3} onChange={cambia(setF3)} />
        <Pie tx="Registrar retiro" c="p" /></form>;

    case 'retiroOk':
      return <><h2>Retiro registrado</h2><p>Se retiraron {gs(dlg.monto)} Gs.</p>
        <p className="mut">Imprimí el comprobante para que firmen quien entrega y quien se lleva el dinero.</p>
        <div className="pie"><button className="b" onClick={cerrar}>Entendido</button><button className="b p" data-af="" onClick={() => x.imprimir(dlg.id)}>Imprimir comprobante</button></div></>;

    case 'anular': {
      const sel = f1 || dlg.l[0].id, fac = dlg.l.find(v => v.id === sel)!;
      return <ConAvisoFE id={fac.id} para="anular">{a => <form id="fx" onSubmit={enviar(async () => {
        if (!f2.trim()) return setEr('Escribí el motivo.');
        await datos.anularFactura(fac.id, f2.trim());
        x.anulada();
        x.ir({ k: 'aviso', t: 'Factura anulada', x: fac.efectivo ? `Devolvé ${gs(fac.efectivo)} Gs. en efectivo al cliente.` : 'No hay efectivo para devolver.' });
      })}><h2>Anular factura</h2>
        <label htmlFor="xf">Factura</label><select id="xf" value={sel} onChange={e => setF1(e.target.value)}>{dlg.l.map(v => <option key={v.id} value={v.id}>{v.numero} · {gs(v.total)}</option>)}</select>
        <label htmlFor="xm">Motivo</label><input id="xm" maxLength={80} autoComplete="off" data-af="" value={f2} onChange={cambia(setF2)} />
        <p className="mut" style={{ marginTop: 8 }}>Los artículos vuelven al stock y el número no se usa de nuevo.</p>
        <AvisoFEp a={a} />
        <Pie tx="Anular factura" c="r" dis={!!a?.no} /></form>}</ConAvisoFE>;
    }

    case 'pausa':
      return <form id="fp" onSubmit={enviar(async () => { await datos.reanudar(f1, f2); cerrar(); })}>
        <h2>Caja en pausa</h2><p className="mut">Para continuar, ingresá otra vez tu usuario y contraseña.</p>
        <label htmlFor="us">Usuario</label><input id="us" autoComplete="off" autoCapitalize="none" data-af="" value={f1} onChange={cambia(setF1)} />
        <label htmlFor="co">Contraseña</label><input id="co" type="password" autoComplete="off" value={f2} onChange={cambia(setF2)} />
        <div className="err" id="er">{er}</div><button className="b g" style={{ width: '100%' }} disabled={ocupado}>Continuar</button></form>;

    case 'cierre': {
      const conteo = cnt.reduce((t, v, i) => t + nu(v) * DEN[i], 0);
      return <form id="fz" onSubmit={enviar(async () => { await datos.cerrarCaja(conteo); cerrar(); x.alCerrar(conteo); })}>
        <h2>Cerrar caja N° {x.caja.numero}</h2><p className="mut">Contá los billetes y monedas y escribí cuántos hay de cada uno.</p>
        <div className="cnt">{DEN.map((d, i) => [
          <label key={'l' + i} htmlFor={'c' + i} className="num" style={{ margin: 0 }}>{gs(d)}</label>,
          <input key={'i' + i} id={'c' + i} inputMode="numeric" autoComplete="off" placeholder="0" {...(i ? {} : { 'data-af': '' })} value={cnt[i]}
            onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 5); setCnt(cnt.map((x, j) => (j === i ? v : x))); setEr(''); }} />,
          <span key={'s' + i} className="num" id={'s' + i}>{cnt[i] ? gs(nu(cnt[i]) * d) : ''}</span>])}</div>
        <div className="rz"><div className="par" style={{ fontSize: 18, fontWeight: 700 }}>Efectivo contado <b id="ct">{gs(conteo)}</b></div></div>
        <Pie tx="Cerrar caja" c="r" dis={!cnt.some(v => v)} /></form>;
    }
  }
}

function buscaTodo(prods: Producto[], t: string, libre: (pid: number) => number): Op[] {
  const f = norm(t).trim(), w = f.split(/\s+/);
  const exacto = (p: Producto) => norm(p.codigo) === f || (!!p.barras && p.barras === f);
  const pt = (x: Op) => exacto(x.p) ? (x.f ? 0.5 : 0) : (libre(x.p.id) < x.u ? 10 : 0) + (norm(x.p.nombre).startsWith(f) || norm(x.p.codigo).startsWith(f) ? 1 : 2);
  return prods.flatMap(formas)
    .filter(x => { const T = norm(`${x.p.codigo} ${x.p.nombre} ${x.p.marca || ''} ${x.p.barras || ''} ${x.t}`); return w.every(y => T.includes(y)); })
    .sort((a, b) => pt(a) - pt(b));
}

// Hoja que se imprime para firmar el retiro
function Comprobante({ r }: { r: Retiro }) {
  const f = new Date(r.fecha).toLocaleString('es-PY', { timeZone: 'America/Asuncion', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return <div className="cpr">
    <h1>{r.negocio}</h1>{r.ruc ? <p>RUC {r.ruc}</p> : null}
    <h2>Comprobante de retiro de caja</h2>
    <table><tbody>
      <tr><th>Retiro N°</th><td>{r.id}</td></tr><tr><th>Caja N°</th><td>{r.cajaId}</td></tr>
      <tr><th>Fecha</th><td>{f}</td></tr><tr><th>Monto</th><td><b>{gs(r.monto)} Gs.</b></td></tr>
      <tr><th>Motivo</th><td>{r.motivo}</td></tr><tr><th>Entrega (cajero)</th><td>{r.cajero}</td></tr>
      <tr><th>Se lo lleva</th><td>{r.entregadoA}</td></tr></tbody></table>
    <div className="fir"><div><span />Firma de {r.cajero}<small>Entrega</small></div><div><span />Firma de {r.entregadoA}<small>Recibe</small></div></div>
  </div>;
}

/** Factura electrónica: el KuDE se imprime si el cliente lo pide (con timbrado de papel no aparece). */
function ImprimirFactura({ id, ir }: { id: string; ir: (d: Dlg) => void }) {
  return useElectronica(id) ? <button className="b" onClick={() => ir({ k: 'kude', facturaId: id })}>Imprimir factura</button> : null;
}
