// Módulo 6 · Inventario del administrador: productos, movimientos, por reponer, compras, ajustes y comisiones.
// Copia inv(), filas(), compraV(), prodV(), salV() y la ficha ver() del prototipo (diseno/index.html).
// Agregado a pedido del cliente: forma "media docena", el precio de cada forma se propone solo
// (precio de la unidad × lo que trae) y ningún precio puede quedar por debajo del costo.
// También: se compra primero y el precio se pone después (db/09). Sin precio no se vende; hay un filtro
// "Sin precio" y se ve la fecha de la última compra. En "Nueva compra" se puede crear el producto.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { datos, type Movimiento, type ProductoInv, type Proveedor, type TipoMovimiento } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { DIB, foto } from '../caja/fotos';
import { enGs, gs, norm, nu } from '../caja/util';

// ---- cuentas del prototipo ----
const pc = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const leePc = (t: string) => { const n = parseFloat(String(t).replace(',', '.')); return isNaN(n) ? 0 : Math.max(0, Math.min(100, Math.round(n * 10) / 10)); };
const soloPc = (t: string) => t.replace('.', ',').replace(/[^\d,]/g, '').slice(0, 5);
type Cuenta = { precio: number; costo: number; comision: number; iva: number };
const gan = (a: Cuenta) => a.precio - a.costo;
const comi = (a: Cuenta) => Math.round(a.precio * a.comision / 100);
const ivaP = (a: Cuenta) => a.iva ? Math.round(gan(a) / (a.iva === 5 ? 21 : 11)) : 0;
const neto = (a: Cuenta) => gan(a) - ivaP(a) - comi(a);
const pcos = (a: Cuenta, x: number) => x / a.costo * 100;
const conSigno = (n: number) => (n < 0 ? '−' : '') + gs(Math.abs(n));
const estI = (a: ProductoInv): [string, number] => a.precio === null ? ['Sin precio', 1] : !a.activo ? ['Inactivo', 0] : a.libre <= 0 ? ['Agotado', 4] : a.libre <= a.minimo ? ['Por agotarse', 3] : ['Disponible', 2];
type Fil = 'todos' | 'min' | 'ago' | 'sinp' | 'ina';
const FI: Record<Fil, (a: ProductoInv) => boolean> = {
  todos: a => a.activo || a.precio === null, min: a => a.activo && a.libre > 0 && a.libre <= a.minimo, ago: a => a.activo && a.libre <= 0,
  sinp: a => a.precio === null, ina: a => !a.activo && a.precio !== null,
};
const TIPO: Record<TipoMovimiento, string> = {
  inicial: 'Stock inicial', compra: 'Compra', venta: 'Venta', anulacion: 'Anulación', devolucion: 'Devolución',
  ajuste: 'Ajuste', averiado: 'Averiado', devolucion_proveedor: 'Devolución al proveedor',
};
const FORMAS = ['media docena', 'docena', 'paquete', 'caja', 'tira', 'fardo'];
const TRAE: Record<string, number> = { 'media docena': 6, docena: 12 };
const dia = (f: string | null) => f ? f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4) : '—';
const hora = (f: string) => { const [d, h] = f.split('T'); const [, m, dd] = d.split('-'); return `${dd}/${m}, ${h.slice(0, 5)}`; };
const formasDe = (a: ProductoInv) => [{ id: null as number | null, n: '', u: 1, p: a.precio ?? 0, t: a.unidad || 'unidad' },
  ...a.formas.map(f => ({ id: f.id as number | null, n: f.nombre, u: f.unidades, p: f.precio, t: `${f.nombre} de ${f.unidades}` }))];
const prom = (a: ProductoInv, q: number, u: number) => Math.round((a.stock * a.costo + q * u) / (a.stock + q));
const cuenta = (a: ProductoInv, extra?: Partial<Cuenta>): Cuenta => ({ precio: a.precio ?? 0, costo: a.costo, comision: a.comision, iva: a.iva, ...extra });

const Foto = ({ a, f }: { a: { codigo: string; nombre: string; foto: string | null }; f?: string | null }) =>
  <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: foto({ c: f === '' ? '' : a.codigo, n: a.nombre, foto: f === undefined ? a.foto : f }) }} />;
const Par = ({ t, v, c }: { t: ReactNode; v: ReactNode; c?: string }) =>
  <div className="par" style={c ? { fontWeight: 700, fontSize: 17 } : undefined}><span>{t}</span><b className={c || ''}>{v}</b></div>;
const Pie = ({ er, tx, c, cerrar }: { er: string; tx: string; c: string; cerrar: () => void }) => <>
  <div className="err" id="er" role="alert">{er}</div>
  <div className="pie"><button type="button" className="b" onClick={cerrar}>Cancelar</button><button className={`b ${c}`}>{tx}</button></div>
</>;

/** Achica la foto a 800 px y la deja en JPEG, como el prototipo. */
function leeFoto(f: File): Promise<string> {
  return new Promise((ok, mal) => {
    const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 800 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = im.width * k; c.height = im.height * k;
      const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = () => { URL.revokeObjectURL(u); mal(new Error('foto')); };
    im.src = u;
  });
}

type Dlg =
  | { k: 'ver'; id: number } | { k: 'prod'; id: number | null } | { k: 'compra'; id: number | null }
  | { k: 'sal'; id: number; t: 'ajuste' | 'averiado' | 'devolucion_proveedor' } | { k: 'comV' } | { k: 'aviso'; t: string; x: string };

export function Inventario() {
  const [arts, setArts] = useState<ProductoInv[] | null>(null);
  const [tab, setTab] = useState<'prod' | 'mov' | 'rep'>('prod');
  const [fil, setFil] = useState<Fil>('todos');
  const [cat, setCat] = useState('');
  const [bq, setBq] = useState('');
  const [movs, setMovs] = useState<{ filas: Movimiento[]; siguiente: number | null } | null>(null);
  const [dlg, setDlg] = useState<Dlg | null>(null);

  const cargar = async () => setArts(await datos.inventario());
  useEffect(() => { cargar(); }, []);
  useEffect(() => { if (tab === 'mov') datos.movimientos(null).then(setMovs); }, [tab, arts]);

  if (!arts) return null;
  const art = (id: number) => arts.find(a => a.id === id)!;
  const A = arts.filter(a => a.activo), comprables = arts.filter(FI.todos), n = (k: Fil) => arts.filter(FI[k]).length, rep = A.filter(a => a.libre <= a.minimo);
  const cats = [...new Set(arts.map(a => a.categoria))].sort();
  const filtr = arts.filter(a => FI[fil](a) && (!cat || a.categoria === cat) && norm(a.codigo + ' ' + a.nombre + ' ' + (a.marca || '')).includes(norm(bq)));
  const aviso = (t: string, x: string) => setDlg({ k: 'aviso', t, x });
  const cerrar = () => setDlg(null);
  const listo = async () => { setDlg(null); await cargar(); };
  const ponComision = async (a: ProductoInv, t: string) => {
    const v = leePc(t);
    if (v === a.comision) return;
    try { await datos.comisionAVarios([a.id], v); } catch (e) { aviso('No se guardó', mensaje(e)); }
    await cargar();
  };
  const Mini = ({ a }: { a: ProductoInv }) =>
    <button type="button" className="mini" aria-label={`Ver ${a.nombre} en grande`} onClick={() => setDlg({ k: 'ver', id: a.id })}><Foto a={a} /></button>;
  const T: [typeof tab, string][] = [['prod', 'Productos'], ['mov', 'Movimientos'], ['rep', `Por reponer (${rep.length})`]];

  let cuerpo: ReactNode;
  if (tab === 'prod') {
    cuerpo = <>
      <div className="fil">
        <input id="iq" placeholder="Buscar producto" aria-label="Buscar producto" autoComplete="off" value={bq} onChange={e => setBq(e.target.value)} />
        {([['todos', 'Todos'], ['min', `Por agotarse (${n('min')})`], ['ago', `Agotados (${n('ago')})`], ['sinp', `Sin precio (${n('sinp')})`], ['ina', `Inactivos (${n('ina')})`]] as [Fil, string][])
          .map(([k, t]) => <button key={k} className={`b ${fil === k ? 'on' : ''}`} onClick={() => setFil(k)}>{t}</button>)}
        <select id="ic" aria-label="Categoría" value={cat} onChange={e => setCat(e.target.value)}>
          <option value="">Categorías</option>{cats.map(c => <option key={c}>{c}</option>)}</select>
        <button className="b" onClick={() => filtr.length ? setDlg({ k: 'comV' }) : aviso('No hay productos', 'Cambiá el filtro para elegir a cuáles aplicar la comisión.')}>Comisión a varios</button>
      </div>
      <div style={{ overflowX: 'auto' }}><table className="inv">
        <thead><tr><th>Producto</th><th className="n">Stock</th><th>Aviso</th><th className="n">Precio compra</th><th className="n">Promedio</th><th className="n">Precio venta</th>
          <th className="n">Comisión</th><th className="n">Ganancia real</th><th className="n">% ganancia</th><th></th></tr></thead>
        <tbody id="tb">{filtr.length ? filtr.map(a => {
          const [t, c] = estI(a), re = a.reservado, z = neto(cuenta(a)), cl = `n gr ${z < 0 ? 'neg' : 'pos2'}`, hay = a.costo > 0 && a.precio !== null;
          return <tr key={a.id} className={a.activo ? '' : 'ina'}>
            <td><div className="pf"><Mini a={a} /><div><button className="nm" onClick={() => setDlg({ k: 'ver', id: a.id })}>{a.nombre}</button>
              <small>{a.codigo} · {a.categoria}{a.marca ? ' · ' + a.marca : ''}</small></div></div></td>
            <td className="n" data-l="Stock"><b>{a.stock}</b>{re > 0 && <small>{re} reservados</small>}</td>
            <td data-l="Aviso"><span className={`tg t${c}`}>{t}</span></td>
            <td className="n" data-l="Precio de compra">{a.ultimoCosto ? gs(a.ultimoCosto) : '—'}{a.ultimaCompra && <small>el {dia(a.ultimaCompra).slice(0, 5)}</small>}</td>
            <td className="n" data-l="Promedio">{a.costo ? gs(a.costo) : '—'}</td>
            <td className="n" data-l="Precio de venta">{a.precio === null ? '—' : gs(a.precio)}</td>
            <td className="n" data-l="Comisión"><span className="cmw"><input key={a.id + '|' + a.comision} className="cm" id={'cm-' + a.codigo} inputMode="decimal" autoComplete="off"
              defaultValue={pc(a.comision)} aria-label={`Comisión de ${a.nombre}`}
              onInput={e => { e.currentTarget.value = soloPc(e.currentTarget.value); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const l = [...document.querySelectorAll<HTMLInputElement>('.cm')]; (l[l.indexOf(e.currentTarget) + 1] || l[0]).focus(); } }}
              onFocus={e => e.currentTarget.select()}
              onBlur={e => ponComision(a, e.currentTarget.value)} />%</span><small>{a.precio === null ? '—' : gs(comi(cuenta(a))) + ' c/u'}</small></td>
            <td className={cl} data-l="Ganancia real">{hay ? conSigno(z) : '—'}</td>
            <td className={cl} data-l="% de ganancia">{hay ? pc(pcos(cuenta(a), z)) + '%' : '—'}</td>
            <td><button className="b" id={'ac-' + a.codigo} onClick={() => setDlg({ k: 'ver', id: a.id })}>Acciones</button></td>
          </tr>;
        }) : <tr><td colSpan={10} className="mut">No hay productos con ese filtro.</td></tr>}</tbody>
      </table></div></>;
  } else if (tab === 'mov') {
    cuerpo = !movs ? null : <>
      <table className="inv"><thead><tr><th>Producto</th><th>Fecha</th><th>Tipo</th><th className="n">Cantidad</th><th className="n">Costo</th><th className="n">Quedó</th><th>Detalle</th><th>Quién</th></tr></thead>
        <tbody>{movs.filas.map(m => <tr key={m.id}><td><b>{m.producto}</b></td><td data-l="Fecha">{hora(m.fecha)}</td><td data-l="Tipo">{TIPO[m.tipo]}</td>
          <td className={`n ${m.cantidad < 0 ? 'neg' : 'pos2'}`} data-l="Cantidad">{m.cantidad > 0 ? '+' : '−'}{Math.abs(m.cantidad)}</td>
          <td className="n" data-l="Costo">{gs(m.costo)}</td><td className="n" data-l="Quedó">{m.quedo}</td>
          <td data-l="Detalle">{m.detalle ?? ''}</td><td data-l="Quién">{m.quien}</td></tr>)}</tbody></table>
      {movs.siguiente !== null && <button className="b" style={{ margin: '12px auto 0', display: 'flex' }}
        onClick={async () => { const r = await datos.movimientos(movs.siguiente); setMovs({ filas: [...movs.filas, ...r.filas], siguiente: r.siguiente }); }}>Ver más</button>}
    </>;
  } else {
    cuerpo = rep.length ? <table className="inv"><thead><tr><th>Producto</th><th className="n">Libre</th><th className="n">Mínimo</th><th className="n">Conviene comprar</th><th className="n">Costo aproximado</th><th></th></tr></thead>
      <tbody>{rep.map(a => { const q = Math.max(1, a.minimo * 2 - a.libre); return <tr key={a.id}>
        <td><b>{a.nombre}</b><small>{a.codigo}</small></td><td className="n" data-l="Libre">{a.libre}</td><td className="n" data-l="Mínimo">{a.minimo}</td>
        <td className="n" data-l="Conviene comprar"><b>{q}</b></td><td className="n" data-l="Costo aproximado">{gs(q * (a.ultimoCosto || a.costo))}</td>
        <td><button className="b" onClick={() => setDlg({ k: 'compra', id: a.id })}>Cargar compra</button></td></tr>; })}</tbody></table>
      : <div className="vac" style={{ border: 0 }}><b>No hay nada para reponer</b></div>;
  }

  return <>
    <div className="kp"><span>Stock valorizado</span><b>{gs(comprables.reduce((t, a) => t + a.stock * a.costo, 0))} Gs.</b></div>
    <div className="card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="tabs" style={{ flex: '1 1 300px' }}>{T.map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        <button className="b" onClick={() => setDlg({ k: 'prod', id: null })}>Nuevo producto</button>
        <button className="b p" onClick={() => setDlg({ k: 'compra', id: null })}>Nueva compra</button>
      </div>
      {cuerpo}
    </div>
    <Dialogo abierto={!!dlg} alCerrar={cerrar} clase={dlg && ['ver', 'compra'].includes(dlg.k) ? 'ancho' : ''}
      clave={dlg ? dlg.k + ('id' in dlg ? dlg.id : '') + ('t' in dlg ? dlg.t : '') : ''}>
      {dlg?.k === 'aviso' && <><h2>{dlg.t}</h2><p>{dlg.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>}
      {dlg?.k === 'ver' && <Ficha a={art(dlg.id)} ir={setDlg} cerrar={cerrar} aviso={aviso} listo={listo} />}
      {dlg?.k === 'prod' && <ProdForm a={dlg.id === null ? null : art(dlg.id)} cats={cats} arts={arts} cerrar={cerrar} listo={listo} />}
      {dlg?.k === 'compra' && <Compra arts={comprables} cats={cats} id={dlg.id} cerrar={cerrar} listo={listo} recargar={cargar} />}
      {dlg?.k === 'sal' && <Salida a={art(dlg.id)} t={dlg.t} cerrar={cerrar} listo={listo} />}
      {dlg?.k === 'comV' && <ComisionVarios l={filtr} cat={cat} cerrar={cerrar} listo={listo} />}
    </Dialogo>
  </>;
}

// ---------------------------------------------------------------------------
function Ficha({ a, ir, cerrar, aviso, listo }: {
  a: ProductoInv; ir: (d: Dlg) => void; cerrar: () => void; aviso: (t: string, x: string) => void; listo: () => void;
}) {
  const [t, c] = estI(a), re = a.reservado, k = cuenta(a), z = neto(k);
  const may = (t: string) => t[0].toUpperCase() + t.slice(1);
  const act = async () => {
    if (a.precio === null) return aviso('Primero ponele precio', 'Un producto sin precio no se vende. Tocá «Editar producto» y escribí el precio de venta.');
    if (a.activo && re) return aviso('No se puede desactivar', 'Hay unidades preparadas para pedidos.');
    try { await datos.activarProducto(a.id, !a.activo); listo(); } catch (e) { aviso('No se pudo', mensaje(e)); }
  };
  return <>
    <div className="vg">
      <div><div className="fo"><Foto a={a} /></div>
        {!a.foto && DIB[a.codigo] && <p className="mut" style={{ marginTop: 6, textAlign: 'center' }}>Dibujo de ejemplo</p>}
        <button className="b" style={{ width: '100%', marginTop: 8 }} onClick={() => ir({ k: 'prod', id: a.id })}>{a.foto ? 'Cambiar foto' : 'Cargar foto'}</button></div>
      <div>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2>{a.nombre}</h2><span className={`tg t${c}`}>{t}</span></div>
        <p className="mut">{a.codigo} · {a.categoria}{a.marca ? ' · ' + a.marca : ''} · IVA {a.iva}%</p>
        <div className="rz"><Par t="Stock" v={a.stock} />{re > 0 && <><Par t="Reservado para pedidos" v={re} /><Par t="Libre" v={a.libre} /></>}
          <Par t="Avisar cuando queden" v={a.minimo} /><Par t="Stock valorizado" v={gs(a.stock * a.costo)} /></div>
        <div className="rz"><Par t="Precio de compra" v={a.ultimoCosto ? gs(a.ultimoCosto) : '—'} /><Par t="Última compra" v={dia(a.ultimaCompra)} />
          <Par t="Promedio" v={a.costo ? gs(a.costo) : '—'} />
          <Par t="Precio de venta" v={a.precio === null ? 'Sin precio' : gs(a.precio)} c={a.precio === null ? 'neg' : undefined} />
          <Par t={`Comisión (${pc(a.comision)}%)`} v={a.precio === null ? '—' : gs(comi(k))} />
          <Par t="IVA a pagar" v={a.costo && a.precio !== null ? gs(ivaP(k)) : '—'} />
          <Par t="Ganancia real" v={a.costo && a.precio !== null ? `${conSigno(z)} (${pc(pcos(k, z))}%)` : '—'} c={z < 0 ? 'neg' : 'pos2'} /></div>
        {a.formas.length > 0 && <div className="rz">{a.formas.map(f => {
          const g = neto(cuenta(a, { precio: f.precio, costo: a.costo * f.unidades }));
          return <Par key={f.id} t={`${may(f.nombre)} de ${f.unidades}: ${gs(f.precio)}`} v={a.costo ? `ganás ${conSigno(g)} (${pc(g / (a.costo * f.unidades) * 100)}%)` : '—'} c={g < 0 ? 'neg' : 'pos2'} />;
        })}</div>}
      </div>
    </div>
    <div className="row" style={{ marginTop: 16 }}>
      <button className="b" onClick={() => ir({ k: 'compra', id: a.id })}>Cargar compra</button>
      <button className="b" onClick={() => ir({ k: 'prod', id: a.id })}>Editar producto</button>
      <button className="b" onClick={() => ir({ k: 'sal', id: a.id, t: 'ajuste' })}>Ajustar stock</button>
      <button className="b" onClick={() => ir({ k: 'sal', id: a.id, t: 'averiado' })}>Averiados</button>
      <button className="b" onClick={() => ir({ k: 'sal', id: a.id, t: 'devolucion_proveedor' })}>Devolver al proveedor</button>
      <button className="b" onClick={act}>{a.activo ? 'Desactivar' : 'Activar'}</button>
      <button className="b p sp" data-af="" onClick={cerrar}>Cerrar</button>
    </div>
  </>;
}

// ---------------------------------------------------------------------------
type Frm = { n: string; u: string; p: string; auto: boolean };
function ProdForm({ a, cats, arts, cerrar, listo }: { a: ProductoInv | null; cats: string[]; arts: ProductoInv[]; cerrar: () => void; listo: () => void }) {
  const [v, setV] = useState({
    c: a?.codigo ?? '', n: a?.nombre ?? '', b: a?.barras ?? '', cat: a?.categoria ?? 'Almacén', m: a?.marca ?? '', i: String(a?.iva ?? 10),
    p: a?.precio ? gs(a.precio) : '', x: pc(a?.comision ?? 0), s: a?.minimo ? gs(a.minimo) : '',
  });
  const [frm, setFrm] = useState<Frm[]>((a?.formas ?? []).map(f => ({ n: f.nombre, u: String(f.unidades), p: gs(f.precio), auto: false })));
  const [fot, setFot] = useState<string | null | undefined>(undefined);
  const [er, setEr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const pon = (k: keyof typeof v, x: string) => { setV(o => ({ ...o, [k]: x })); setEr(''); };
  const precio = nu(v.p), costo = a?.costo ?? 0;
  // el precio de la forma se propone solo (precio de la unidad × lo que trae) hasta que lo cambien a mano
  const auto = (f: Frm, pu = precio): Frm => f.auto ? { ...f, p: nu(f.u) && pu ? gs(nu(f.u) * pu) : '' } : f;
  const ponPrecio = (x: string) => { const t = enGs(x); pon('p', t); setFrm(l => l.map(f => auto(f, nu(t)))); };
  const ponFrm = (i: number, c: Partial<Frm>) => { setFrm(l => l.map((f, j) => j === i ? auto({ ...f, ...c }) : f)); setEr(''); };
  const fr1 = () => {
    const l = ['docena', 'media docena', 'caja', 'paquete'].find(n => !frm.some(f => f.n === n)) || 'fardo';
    setFrm(x => [...x, auto({ n: l, u: TRAE[l] ? String(TRAE[l]) : '', p: '', auto: true })]);
    setTimeout(() => document.getElementById('fu' + frm.length)?.focus());
  };
  const x = { precio, comision: leePc(v.x), iva: +v.i, costo };
  const verFoto = fot === undefined ? undefined : fot === null ? '' : fot;

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    const c = v.c.trim().toUpperCase(), n = v.n.trim(), cat = v.cat.trim(), bar = v.b.trim();
    if (!c) return setEr('Falta el código.');
    if (!a && arts.some(y => y.codigo === c)) return setEr('Ya hay un producto con ese código.');
    if (!n) return setEr('Falta el nombre.');
    if (!cat) return setEr('Falta la categoría.');
    if (!precio && a && a.precio !== null) return setEr('Falta el precio de venta.');
    if (bar && arts.some(y => y.barras === bar && y.codigo !== c)) return setEr('Ese código de barras ya es de otro producto.');
    if (frm.some(f => nu(f.u) < 2 || !nu(f.p))) return setEr('En cada forma de venta, poné cuántos trae y el precio.');
    if (new Set(frm.map(f => f.n)).size < frm.length) return setEr('Hay una forma de venta repetida.');
    if (costo > 0 && precio < Math.ceil(costo)) return setEr(`El precio de venta es menos de lo que costó (${gs(Math.ceil(costo))} Gs.). Así perdés plata.`);
    const baja = frm.find(f => nu(f.p) < Math.ceil(costo * nu(f.u)));
    if (costo > 0 && baja) return setEr(`La ${baja.n} de ${nu(baja.u)} costó ${gs(Math.ceil(costo * nu(baja.u)))} Gs. El precio no puede ser menos.`);
    try {
      await datos.guardarProducto({
        id: a?.id ?? null, codigo: c, nombre: n, barras: bar || null, marca: v.m.trim() || null, categoria: cat, iva: +v.i as 5 | 10,
        precio: precio || null, comision: leePc(v.x), minimo: nu(v.s), ...(fot !== undefined ? { foto: fot } : {}),
        formas: frm.map(f => ({ nombre: f.n, unidades: nu(f.u), precio: nu(f.p) })),
      });
      listo();
    } catch (e) { setEr(mensaje(e)); }
  };

  return <form id="fg" onSubmit={guardar} noValidate>
    <h2>{a ? 'Editar producto' : 'Nuevo producto'}</h2>
    <div className="edf"><div className="fo" id="gfo"><Foto a={{ codigo: a?.codigo ?? '', nombre: a?.nombre ?? '', foto: a?.foto ?? null }} f={verFoto} /></div>
      <div><label htmlFor="gf" style={{ marginTop: 0 }}>Foto del producto</label>
        <input id="gf" ref={file} type="file" accept="image/*" style={{ padding: 8, height: 'auto' }}
          onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { setFot(await leeFoto(f)); } catch { setEr('No se pudo leer esa imagen. Probá con JPG o PNG.'); } }} />
        <button type="button" className="b" style={{ marginTop: 8 }} onClick={() => { setFot(null); if (file.current) file.current.value = ''; }}>Quitar foto</button></div></div>
    <div className="f2">
      <div><label htmlFor="gc">Código</label><input id="gc" maxLength={12} autoComplete="off" value={v.c} readOnly={!!a} data-af={a ? undefined : ''} onChange={e => pon('c', e.target.value)} /></div>
      <div><label htmlFor="gi">IVA</label><select id="gi" value={v.i} onChange={e => pon('i', e.target.value)}>{[10, 5].map(i => <option key={i} value={i}>{i}%</option>)}</select></div>
      <div className="w"><label htmlFor="gn">Nombre</label><input id="gn" maxLength={60} autoComplete="off" value={v.n} onChange={e => pon('n', e.target.value)} /></div>
      <div className="w"><label htmlFor="gb">Código de barras (opcional)</label><input id="gb" maxLength={20} inputMode="numeric" autoComplete="off" value={v.b} onChange={e => pon('b', e.target.value)} /></div>
      <div><label htmlFor="gt">Categoría</label><input id="gt" maxLength={30} list="gl" autoComplete="off" value={v.cat} onChange={e => pon('cat', e.target.value)} />
        <datalist id="gl">{cats.map(c => <option key={c}>{c}</option>)}</datalist></div>
      <div><label htmlFor="gm">Marca (opcional)</label><input id="gm" maxLength={30} autoComplete="off" value={v.m} onChange={e => pon('m', e.target.value)} /></div>
      <div><label htmlFor="gp">Precio de venta (Gs.)</label><input id="gp" className="num gs" inputMode="numeric" autoComplete="off" value={v.p} onChange={e => ponPrecio(e.target.value)} /></div>
      <div><label htmlFor="gx">Comisión del vendedor (%)</label><input id="gx" className="num" inputMode="decimal" autoComplete="off" value={v.x} onChange={e => pon('x', soloPc(e.target.value))} /></div>
      <div><label htmlFor="gs">Avisar cuando queden</label><input id="gs" className="num gs" inputMode="numeric" autoComplete="off" value={v.s} onChange={e => pon('s', enGs(e.target.value))} /></div>
    </div>
    <h3 style={{ marginTop: 16 }}>Otras formas de venta</h3>
    <div id="gfr">{frm.length ? frm.map((f, i) => {
      const cu = costo * nu(f.u), g = cu && nu(f.p) ? neto({ ...x, precio: nu(f.p), costo: cu }) : null;
      return <div key={i}><div className="frm">
        <div><label htmlFor={'fn' + i}>Forma</label><select id={'fn' + i} value={f.n} onChange={e => ponFrm(i, { n: e.target.value, ...(TRAE[e.target.value] ? { u: String(TRAE[e.target.value]) } : {}) })}>
          {FORMAS.map(n => <option key={n}>{n}</option>)}</select></div>
        <div><label htmlFor={'fu' + i}>Trae</label><input id={'fu' + i} className="num gs" inputMode="numeric" autoComplete="off" value={f.u} onChange={e => ponFrm(i, { u: enGs(e.target.value) })} /></div>
        <div><label htmlFor={'fp' + i}>Precio (Gs.)</label><input id={'fp' + i} className="num gs" inputMode="numeric" autoComplete="off" value={f.p} onChange={e => ponFrm(i, { p: enGs(e.target.value), auto: false })} /></div>
        <button type="button" className="b" onClick={() => setFrm(l => l.filter((_, j) => j !== i))}>Quitar</button>
      </div>{g !== null && <small className={g < 0 ? 'neg' : 'mut'} style={{ display: 'block', marginTop: 4 }}>
        Costó {gs(cu)} · {g < 0 ? 'perdés' : 'ganás'} {gs(Math.abs(g))}{nu(f.p) < Math.ceil(cu) ? '. No puede ser menos de lo que costó.' : ''}</small>}</div>;
    }) : <p className="mut">Se vende solo por unidad.</p>}</div>
    <button type="button" className="b" style={{ marginTop: 8 }} onClick={fr1}>Agregar docena, paquete o caja</button>
    <div className="rz" id="gv">{!precio ? <p className="mut">Sin precio de venta todavía: se puede comprar, pero no se vende hasta que le pongas precio.</p> : costo ? <><Par t="Costo promedio" v={gs(costo)} /><Par t="IVA a pagar" v={gs(ivaP(x))} /><Par t="Comisión" v={gs(comi(x))} />
      <div className="par" style={{ fontWeight: 700 }}>Ganancia real <b className={neto(x) < 0 ? 'neg' : 'pos2'}>{conSigno(neto(x))} ({pc(pcos(x, neto(x)))}%)</b></div></>
      : <><Par t="Comisión por unidad" v={gs(comi(x))} /><p className="mut">La ganancia aparece cuando cargues la primera compra.</p></>}</div>
    <Pie er={er} tx="Guardar" c="g" cerrar={cerrar} />
  </form>;
}

// ---------------------------------------------------------------------------
interface LineaCompra { id: number; formaId: number | null; cantidad: number; costo: number; q: number; u: number }
function Compra({ arts, cats, id, cerrar, listo, recargar }: {
  arts: ProductoInv[]; cats: string[]; id: number | null; cerrar: () => void; listo: () => void; recargar: () => Promise<void>;
}) {
  const [nuevo, setNuevo] = useState<{ c: string; n: string; cat: string; i: string } | null>(null);
  const [provs, setProvs] = useState<Proveedor[]>([]);
  const [prov, setProv] = useState(0);
  const [fac, setFac] = useState('');
  const [l, setL] = useState<LineaCompra[]>([]);
  const [kc, setKc] = useState(id ?? arts[0]?.id ?? 0);
  const [kz, setKz] = useState(0);
  const [kq, setKq] = useState('');
  const [ku, setKu] = useState('');
  const [er, setEr] = useState('');
  useEffect(() => { datos.proveedores().then(p => { setProvs(p); setProv(p[0]?.id ?? 0); }); }, []);
  useEffect(() => { document.getElementById(id ? 'kq' : 'kf')?.focus(); }, [id]);
  const a = arts.find(x => x.id === kc), F = a ? formasDe(a)[kz] ?? formasDe(a)[0] : null;
  const q = F ? nu(kq) * F.u : 0, u = F ? Math.round(nu(ku) / F.u) : 0;
  let kv = '';
  if (a && F) {
    const n = q && u ? prom(a, q, u) : 0, z = n ? neto(cuenta(a, { costo: n })) : 0;
    kv = n ? `${F.u > 1 ? `Entran ${q} a ${gs(u)} cada una. ` : ''}Promedio: ${a.costo && a.stock ? gs(a.costo) + ' → ' : ''}${gs(n)}. `
        + (a.precio === null ? 'Todavía no tiene precio de venta.' : `Vendiendo a ${gs(a.precio)}, ${z < 0 ? 'perdés' : 'te quedan'} ${gs(Math.abs(z))} (${pc(z / n * 100)}%).`)
      : `Hoy hay ${a.stock}. Última compra: ${a.ultimaCompra ? `${gs(a.ultimoCosto || 0)} por ${a.unidad || 'unidad'}, el ${dia(a.ultimaCompra)}` : 'ninguna'}. Promedio: ${gs(a.costo)}.`
        + (a.precio === null ? ' Sin precio de venta.' : '');
  }
  const kadd = () => {
    if (!a || !F) return;
    if (!q || !u) return setEr('Escribí la cantidad y el costo.');
    const x: LineaCompra = { id: a.id, formaId: F.id, cantidad: nu(kq), costo: nu(ku), q, u };
    setL(o => o.some(y => y.id === a.id) ? o.map(y => y.id === a.id ? x : y) : [...o, x]);
    setKq(''); setKu(''); setEr('');
    document.getElementById('kc')?.focus();
  };
  const t = l.reduce((s, x) => s + x.cantidad * x.costo, 0);
  const crear = async () => {
    if (!nuevo) return;
    const c = nuevo.c.trim().toUpperCase();
    if (!c) return setEr('Falta el código del producto nuevo.');
    if (arts.some(y => y.codigo === c)) return setEr('Ya hay un producto con ese código.');
    if (!nuevo.n.trim()) return setEr('Falta el nombre del producto nuevo.');
    if (!nuevo.cat.trim()) return setEr('Falta la categoría del producto nuevo.');
    try {
      const id = await datos.guardarProducto({ id: null, codigo: c, nombre: nuevo.n.trim(), barras: null, marca: null, categoria: nuevo.cat.trim(),
        iva: +nuevo.i as 5 | 10, precio: null, comision: 0, minimo: 0, formas: [] });
      await recargar();
      setNuevo(null); setKc(id); setKz(0); setEr('');
      setTimeout(() => document.getElementById('kq')?.focus());
    } catch (e) { setEr(mensaje(e)); }
  };
  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!l.length) return setEr('Agregá al menos un producto.');
    if (!fac.trim()) return setEr('Falta el número de factura.');
    try {
      await datos.registrarCompra({ proveedorId: prov, factura: fac.trim(), items: l.map(x => ({ productoId: x.id, formaId: x.formaId, cantidad: x.cantidad, costo: x.costo })) });
      listo();
    } catch (e) { setEr(mensaje(e)); }
  };
  return <form id="fk" onSubmit={guardar} noValidate>
    <h2>Nueva compra</h2><p className="mut">Suma stock y recalcula el costo promedio.</p>
    <div className="f2">
      <div><label htmlFor="kp">Proveedor</label><select id="kp" value={prov} onChange={e => setProv(+e.target.value)}>{provs.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
      <div><label htmlFor="kf">N° de factura</label><input id="kf" maxLength={20} autoComplete="off" value={fac} onChange={e => { setFac(e.target.value); setEr(''); }} /></div>
    </div>
    <div className="lc">
      <div><label htmlFor="kc">Producto</label><select id="kc" value={kc} onChange={e => { setKc(+e.target.value); setKz(0); }}>{arts.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></div>
      <div><label htmlFor="kz">Compré por</label><select id="kz" value={kz} onChange={e => setKz(+e.target.value)}>{a && formasDe(a).map((f, i) => <option key={i} value={i}>{f.t}</option>)}</select></div>
      <div><label htmlFor="kq">Cantidad</label><input id="kq" className="num gs" inputMode="numeric" autoComplete="off" value={kq} onChange={e => { setKq(enGs(e.target.value)); setEr(''); }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('ku')?.focus(); } }} /></div>
      <div><label htmlFor="ku">Costo de cada una</label><input id="ku" className="num gs" inputMode="numeric" autoComplete="off" value={ku} onChange={e => { setKu(enGs(e.target.value)); setEr(''); }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); kadd(); } }} /></div>
      <button type="button" className="b" onClick={kadd}>Agregar</button>
    </div>
    <p className="mut" id="kv" style={{ minHeight: 22, marginTop: 8 }}>{kv}</p>
    {!nuevo ? <button type="button" className="b" onClick={() => setNuevo({ c: '', n: '', cat: '', i: '10' })}>Producto nuevo</button>
      : <div className="rz" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); crear(); } }}><h3 style={{ margin: 0 }}>Producto nuevo</h3><p className="mut">El precio de venta se lo ponés después, cuando tengas tiempo.</p>
        <div className="f2">
          <div><label htmlFor="nc">Código</label><input id="nc" maxLength={12} autoComplete="off" value={nuevo.c} onChange={e => { setNuevo({ ...nuevo, c: e.target.value }); setEr(''); }} /></div>
          <div><label htmlFor="ni">IVA</label><select id="ni" value={nuevo.i} onChange={e => setNuevo({ ...nuevo, i: e.target.value })}>{[10, 5].map(i => <option key={i} value={i}>{i}%</option>)}</select></div>
          <div className="w"><label htmlFor="nn">Nombre</label><input id="nn" maxLength={60} autoComplete="off" value={nuevo.n} onChange={e => { setNuevo({ ...nuevo, n: e.target.value }); setEr(''); }} /></div>
          <div className="w"><label htmlFor="nt">Categoría</label><input id="nt" maxLength={30} list="ncl" autoComplete="off" value={nuevo.cat} onChange={e => { setNuevo({ ...nuevo, cat: e.target.value }); setEr(''); }} />
            <datalist id="ncl">{cats.map(c => <option key={c}>{c}</option>)}</datalist></div>
        </div>
        <div className="pie"><button type="button" className="b" onClick={() => setNuevo(null)}>Cancelar</button><button type="button" className="b g" onClick={crear}>Crear producto</button></div></div>}
    {l.length > 0 && <><table><thead><tr><th>Producto</th><th className="n">Cant.</th><th className="n">Costo</th><th className="n">Promedio</th><th className="n">Ganancia real</th><th></th></tr></thead>
      <tbody>{l.map((x, i) => {
        const b = arts.find(y => y.id === x.id)!, n = prom(b, x.q, x.u), z = neto(cuenta(b, { costo: n }));
        return <tr key={x.id}><td>{b.nombre}</td><td className="n">{x.q}</td><td className="n">{gs(x.u)}</td>
          <td className="n">{b.costo ? gs(b.costo) + ' → ' : ''}<b>{gs(n)}</b></td>
          <td className={`n ${z < 0 ? 'neg' : 'pos2'}`}>{b.precio === null ? 'Sin precio' : `${gs(Math.abs(z))} (${pc(z / n * 100)}%)`}</td>
          <td className="n"><button type="button" className="b" onClick={() => setL(o => o.filter((_, j) => j !== i))}>Quitar</button></td></tr>;
      })}</tbody></table>
      <div className="par" style={{ fontSize: 19, fontWeight: 700, marginTop: 10 }}>Total de la compra <b>{gs(t)} Gs.</b></div></>}
    <Pie er={er} tx="Guardar compra" c="g" cerrar={cerrar} />
  </form>;
}

// ---------------------------------------------------------------------------
function Salida({ a, t, cerrar, listo }: { a: ProductoInv; t: 'ajuste' | 'averiado' | 'devolucion_proveedor'; cerrar: () => void; listo: () => void }) {
  const [q, setQ] = useState('');
  const [m, setM] = useState('');
  const [er, setEr] = useState('');
  const aj = t === 'ajuste', re = a.reservado;
  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    const n = nu(q);
    if (!q || (!aj && !n)) return setEr('Escribí la cantidad.');
    if (m.trim().length < 3) return setEr('Escribí el motivo.');
    if (aj && n === a.stock) return setEr('El stock ya es ese.');
    if ((aj ? n : a.stock - n) < re) return setEr(aj ? `No puede quedar menos de ${re}: están reservados para pedidos.`
      : re ? `Podés sacar hasta ${a.stock - re}. Los otros ${re} están reservados para pedidos.` : `Solo hay ${a.stock}.`);
    try { await datos.moverStock(a.id, t, n, m.trim()); listo(); } catch (e) { setEr(mensaje(e)); }
  };
  return <form id="fj" onSubmit={guardar} noValidate>
    <h2>{aj ? 'Ajustar stock' : t === 'averiado' ? 'Productos averiados' : 'Devolución al proveedor'}</h2>
    <p className="mut">{a.nombre}. El sistema tiene {a.stock}.</p>
    <label htmlFor="jq">{aj ? 'Cantidad que contaste' : 'Cantidad que sale'}</label>
    <input id="jq" className="num gs" inputMode="numeric" autoComplete="off" data-af="" value={q} onChange={e => { setQ(enGs(e.target.value)); setEr(''); }} />
    <label htmlFor="jm">Motivo</label><input id="jm" maxLength={80} autoComplete="off" value={m} onChange={e => { setM(e.target.value); setEr(''); }} />
    <Pie er={er} tx="Guardar" c={aj ? 'p' : 'r'} cerrar={cerrar} />
  </form>;
}

function ComisionVarios({ l, cat, cerrar, listo }: { l: ProductoInv[]; cat: string; cerrar: () => void; listo: () => void }) {
  const [v, setV] = useState('');
  const [er, setEr] = useState('');
  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!v.trim()) return setEr('Escribí el porcentaje.');
    try { await datos.comisionAVarios(l.map(a => a.id), leePc(v)); listo(); } catch (e) { setEr(mensaje(e)); }
  };
  return <form id="fw" onSubmit={guardar} noValidate>
    <h2>Comisión a varios</h2>
    <p>Se aplica a los <b>{l.length}</b> productos que estás viendo en la lista{cat ? ` (${cat})` : ''}.</p>
    <label htmlFor="wx">Comisión del vendedor (%)</label>
    <input id="wx" className="num" inputMode="decimal" autoComplete="off" data-af="" value={v} onChange={e => { setV(soloPc(e.target.value)); setEr(''); }} />
    <Pie er={er} tx="Aplicar" c="g" cerrar={cerrar} />
  </form>;
}
