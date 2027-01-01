// Proveedores (administrador): cargar, editar, eliminar y restaurar; ver cuánto se le compró a cada uno
// y sus compras, con lo que trajo cada una. Las compras se cargan en Inventario.
import { useEffect, useState, type FormEvent } from 'react';
import { datos, type CompraProv, type ProveedorAdm } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { useAncho } from '../marco/usos';
import { gs, norm } from '../caja/util';
import { Fila, Nada, Tabla, fcor, may } from './comun';

type Dlg = { k: 'form'; id: number | null } | { k: 'ver'; id: number };
const hace = (f: string | null) => (f ? may(fcor(f)) : 'Nunca');

export function Proveedores() {
  const [lista, setLista] = useState<ProveedorAdm[] | null>(null);
  const [busca, setBusca] = useState('');
  const [borrados, setBorrados] = useState(false);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);

  const cargar = () => datos.proveedoresAdm().then(l => { setLista(l); setError(''); }, e => setError(mensaje(e)));
  useEffect(() => { void cargar(); }, []);
  const cerrar = () => setDlg(null);
  const listo = async () => { cerrar(); await cargar(); };

  if (!lista) return error ? <div className="card"><p className="err" role="alert">{error}</p></div> : null;
  const off = lista.filter(p => !p.activo).length, f = norm(busca.trim());
  const L = lista.filter(p => p.activo === !borrados && norm(`${p.nombre} ${p.ruc ?? ''}`).includes(f));
  const pr = (id: number) => lista.find(p => p.id === id)!;

  return (
    <>
      <div className="card">
        <div className="fil">
          <input placeholder="Nombre o RUC" aria-label="Buscar proveedor" autoComplete="off" value={busca} onChange={e => setBusca(e.target.value)} />
          {off > 0 && <button className={`b ${borrados ? 'on' : ''}`} onClick={() => setBorrados(!borrados)}>Eliminados ({off})</button>}
          <button className="b p" onClick={() => setDlg({ k: 'form', id: null })}>Nuevo proveedor</button>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {!L.length ? <Nada>{borrados ? 'No hay proveedores eliminados.' : 'No hay proveedores con ese dato.'}</Nada>
          : ancho ? <Tabla cols={['Proveedor', 'RUC', 'Teléfono', '>Compras', 'Última compra', '>Comprado', '']}
              filas={L.map(p => ({ k: p.id, al: () => setDlg({ k: 'ver', id: p.id }), c: [
                p.nombre, p.ruc || '—', p.telefono || '—', p.compras || '—', hace(p.ultima), p.comprado ? <b>{gs(p.comprado)}</b> : '—',
                <button className="b" onClick={() => setDlg({ k: 'form', id: p.id })}>Editar</button>] }))} />
          : <div className="hl">{L.map(p => <Fila key={p.id} al={() => setDlg({ k: 'ver', id: p.id })} t={p.nombre}
              m={`${p.compras} compra${p.compras === 1 ? '' : 's'} · última: ${p.ultima ? fcor(p.ultima) : 'nunca'}`} v={p.comprado ? gs(p.comprado) : ''} />)}</div>}
      </div>

      <Dialogo abierto={!!dlg} alCerrar={cerrar} clave={dlg ? dlg.k + (dlg.id ?? 'n') : ''}>
        {dlg?.k === 'form' && <Form p={dlg.id === null ? null : pr(dlg.id)} cerrar={cerrar} listo={() => void listo()} />}
        {dlg?.k === 'ver' && <Ver p={pr(dlg.id)} cerrar={cerrar} editar={() => setDlg({ k: 'form', id: dlg.id })} />}
      </Dialogo>
    </>
  );
}

function Ver({ p, cerrar, editar }: { p: ProveedorAdm; cerrar: () => void; editar: () => void }) {
  const [C, setC] = useState<CompraProv[] | null>(null);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [er, setEr] = useState('');
  useEffect(() => { datos.comprasDe(p.id).then(setC, e => setEr(mensaje(e))); }, [p.id]);
  return (
    <>
      <h2>{p.nombre}</h2>
      <p className="mut">{[p.ruc && 'RUC ' + p.ruc, p.telefono && 'Tel. ' + p.telefono].filter(Boolean).join(' · ') || 'Sin RUC ni teléfono'}{p.activo ? '' : ' · Eliminado'}</p>
      <div className="prv-k">
        <div><small>Compras</small><b>{p.compras}</b></div>
        <div><small>Comprado</small><b>{gs(p.comprado)}</b></div>
        <div><small>Última</small><b>{hace(p.ultima)}</b></div>
      </div>
      {er && <p className="err" role="alert">{er}</p>}
      {C && (C.length ? <div className="hl prv-l">{C.map(c => {
        const o = abierta === c.id;
        return <div key={c.id}>
          <button className="hm" aria-expanded={o} onClick={() => setAbierta(o ? null : c.id)}>
            <span>Factura {c.factura}<small>{fcor(c.fecha)} · {c.items.length} producto{c.items.length === 1 ? '' : 's'}</small></span><b>{gs(c.total)}</b>
          </button>
          {o && <table className="prv-t"><tbody>{c.items.map((i, k) => (
            <tr key={k}><td>{i.producto}</td><td className="n">{i.cantidad} × {gs(i.costo)}</td><td className="n">{gs(i.cantidad * i.costo)}</td></tr>
          ))}</tbody></table>}
        </div>;
      })}</div> : <Nada>Todavía no se le compró nada. Las compras se cargan en Inventario.</Nada>)}
      <div className="pie">
        <button type="button" className="b" onClick={editar}>Editar</button>
        <button className="b p" data-af onClick={cerrar}>Listo</button>
      </div>
    </>
  );
}

function Form({ p, cerrar, listo }: { p: ProveedorAdm | null; cerrar: () => void; listo: () => void }) {
  const [v, setV] = useState({ nombre: p?.nombre ?? '', ruc: p?.ruc ?? '', telefono: p?.telefono ?? '' });
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [seguro, setSeguro] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const ruc = v.ruc.trim().replace(/\./g, '');
    if (!v.nombre.trim()) return setEr('Falta el nombre.');
    if (ruc && !/^\d{5,8}(-\d)?$/.test(ruc)) return setEr('El RUC o CI debe ser como 80012345-6 o 4521367.');
    setEnviando(true); setEr('');
    try { await datos.guardarProveedor({ id: p?.id ?? null, ...v, ruc }); listo(); }
    catch (x) { setEr(mensaje(x)); setEnviando(false); }
  }
  async function activar(a: boolean) {
    try { await datos.activarProveedor(p!.id, a); listo(); } catch (x) { setEr(mensaje(x)); }
  }
  if (seguro) return <>
    <h2>¿Eliminar a {p!.nombre}?</h2>
    <p>Deja de aparecer para cargar compras. Sus compras quedan guardadas.</p>
    <div className="err" role="alert">{er}</div>
    <div className="pie"><button className="b" onClick={() => setSeguro(false)}>Cancelar</button><button className="b r" data-af onClick={() => void activar(false)}>Eliminar</button></div>
  </>;
  return (
    <form onSubmit={guardar} onInput={() => setEr('')} noValidate>
      <h2>{p ? p.nombre : 'Nuevo proveedor'}</h2>
      <label htmlFor="v1">Nombre</label>
      <input id="v1" maxLength={80} autoComplete="off" data-af value={v.nombre} onChange={e => setV({ ...v, nombre: e.target.value })} />
      <label htmlFor="v2">RUC (opcional)</label>
      <input id="v2" maxLength={20} autoComplete="off" value={v.ruc} onChange={e => setV({ ...v, ruc: e.target.value })} />
      <label htmlFor="v3">Teléfono (opcional)</label>
      <input id="v3" maxLength={30} autoComplete="off" inputMode="tel" value={v.telefono} onChange={e => setV({ ...v, telefono: e.target.value })} />
      <div className="err" role="alert">{er}</div>
      <div className="pie">
        {p && <button type="button" className="lk3 ro" style={{ marginRight: 'auto' }} onClick={() => (p.activo ? setSeguro(true) : void activar(true))}>{p.activo ? 'Eliminar' : 'Restaurar'}</button>}
        <button type="button" className="b" onClick={cerrar}>Cancelar</button>
        <button className="b p" disabled={enviando}>Guardar</button>
      </div>
    </form>
  );
}
