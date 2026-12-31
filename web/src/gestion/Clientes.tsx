// Clientes (administrador), igual al prototipo: buscar por nombre o RUC, filtrar por vendedor,
// cargar, editar, eliminar (deja de aparecer para vender) y restaurar.
import { useEffect, useState, type FormEvent } from 'react';
import { datos, type ClienteAdm, type Empleado } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { useAncho } from '../marco/usos';
import { gs, norm } from '../caja/util';
import { Fila, Nada, Tabla } from './comun';

type Dlg = { k: 'form'; id: string | null } | { k: 'eliminar'; id: string };

export function Clientes() {
  const [lista, setLista] = useState<ClienteAdm[] | null>(null);
  const [vend, setVend] = useState<Empleado[]>([]);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('');           // '' todos, id de vendedor, 'x' eliminados
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);

  const cargar = () => datos.clientesAdm().then(l => { setLista(l); setError(''); }, e => setError(mensaje(e)));
  useEffect(() => {
    void cargar();
    datos.empleados().then(l => setVend(l.filter(y => y.rol === 'vendedor' && y.estado !== 'eliminado')));
  }, []);
  const cerrar = () => setDlg(null);
  const listo = async () => { cerrar(); await cargar(); };

  if (!lista) return error ? <div className="card"><p className="err" role="alert">{error}</p></div> : null;
  const off = lista.filter(c => !c.activo).length, f = norm(busca.trim());
  const L = lista.filter(c => (filtro === 'x' ? !c.activo : c.activo && (!filtro || String(c.vendedorId) === filtro))
    && norm(`${c.nombre} ${c.razonSocial ?? ''} ${c.ruc ?? ''}`).includes(f)).slice(0, 60);
  const cl = (id: string) => lista.find(c => c.id === id)!;

  return (
    <>
      <div className="card">
        <div className="fil fcl">
          <input placeholder="Nombre o RUC" aria-label="Buscar cliente" autoComplete="off" value={busca} onChange={e => setBusca(e.target.value)} />
          <select aria-label="Vendedor" value={filtro} onChange={e => setFiltro(e.target.value)}>
            <option value="">Todos los vendedores</option>
            {vend.filter(y => y.estado === 'activo').map(y => <option key={y.id} value={y.id}>{y.nombre}</option>)}
            {off > 0 && <option value="x">Eliminados ({off})</option>}
          </select>
          <button className="b p" onClick={() => setDlg({ k: 'form', id: null })}>Nuevo cliente</button>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {!L.length ? <Nada>No hay clientes con ese dato.</Nada>
          : ancho ? <Tabla cols={['Cliente', 'RUC o CI', 'Dirección', 'Teléfono', 'Vendedor', '>Crédito a favor', '>Debe', '']}
              filas={L.map(c => ({ k: c.id, al: () => setDlg({ k: 'form', id: c.id }), c: [
                c.nombre, c.ruc || '—', c.direccion || '—', c.telefono || '—', c.vendedor || 'Todos', c.credito ? gs(c.credito) : '—',
                c.debe ? <b className="neg">{gs(c.debe)}</b> : '—', <button className="b" onClick={() => setDlg({ k: 'form', id: c.id })}>Editar</button>] }))} />
          : <div className="hl">{L.map(c => <Fila key={c.id} al={() => setDlg({ k: 'form', id: c.id })} t={c.nombre}
              m={`${c.ruc || 'Sin RUC'} · ${c.vendedor || 'Todos'}`} v={c.debe ? 'Debe ' + gs(c.debe) : ''} />)}</div>}
      </div>

      <Dialogo abierto={!!dlg} alCerrar={cerrar} clave={dlg ? dlg.k + (dlg.id ?? 'n') : ''}>
        {dlg?.k === 'form' && <ClienteForm c={dlg.id === null ? null : cl(dlg.id)} vend={vend} cerrar={cerrar} listo={() => void listo()}
          eliminar={() => setDlg({ k: 'eliminar', id: dlg.id! })} />}
        {dlg?.k === 'eliminar' && <Eliminar c={cl(dlg.id)} cerrar={cerrar} listo={() => void listo()} />}
      </Dialogo>
    </>
  );
}

function ClienteForm({ c, vend, cerrar, listo, eliminar }: { c: ClienteAdm | null; vend: Empleado[]; cerrar: () => void; listo: () => void; eliminar: () => void }) {
  const [v, setV] = useState({
    nombre: c?.nombre ?? '', razonSocial: c?.razonSocial ?? '', ruc: c?.ruc ?? '', direccion: c?.direccion ?? '', telefono: c?.telefono ?? '',
    vendedorId: c?.vendedorId == null ? '' : String(c.vendedorId),
  });
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const CAMPOS: [keyof typeof v, string, string][] = [['nombre', 'Nombre del local', 'k1'], ['razonSocial', 'Nombre o razón social', 'k2'], ['ruc', 'RUC o CI', 'k3'], ['direccion', 'Dirección', 'k4'], ['telefono', 'Teléfono', 'k5']];

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const ruc = v.ruc.trim().replace(/\./g, '');
    if (!v.nombre.trim()) return setEr('Falta el nombre del local.');
    if (!/^\d{5,8}(-\d)?$/.test(ruc)) return setEr('El RUC o CI debe ser como 4521367-0 o 4521367.');
    setEnviando(true); setEr('');
    try { await datos.guardarCliente({ id: c?.id ?? null, ...v, ruc, vendedorId: v.vendedorId ? +v.vendedorId : null }); listo(); }
    catch (x) { setEr(mensaje(x)); setEnviando(false); }
  }
  async function restaurar() {
    try { await datos.activarCliente(c!.id, true); listo(); } catch (x) { setEr(mensaje(x)); }
  }
  function quitar() {
    if (c!.debe) return setEr(`Debe ${gs(c!.debe)} Gs. Primero hay que cobrarle.`);
    if (c!.pedidosSinFacturar) return setEr('Tiene un pedido sin facturar.');
    if (c!.credito) return setEr(`Tiene ${gs(c!.credito)} Gs. de crédito a favor.`);
    eliminar();
  }

  return (
    <form onSubmit={guardar} onInput={() => setEr('')} noValidate>
      <h2>{c ? c.nombre : 'Nuevo cliente'}</h2>
      {CAMPOS.map(([k, t, id], i) => (
        <div key={k}>
          <label htmlFor={id}>{t}</label>
          <input id={id} maxLength={80} autoComplete="off" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} {...(i === 0 ? { 'data-af': '' } : {})} />
        </div>
      ))}
      <label htmlFor="k6">Vendedor</label>
      <select id="k6" value={v.vendedorId} onChange={e => setV({ ...v, vendedorId: e.target.value })}>
        <option value="">Todos los vendedores</option>
        {vend.filter(y => y.estado === 'activo' || String(y.id) === v.vendedorId).map(y => <option key={y.id} value={y.id}>{y.nombre}</option>)}
      </select>
      <div className="err" id="er" role="alert">{er}</div>
      <div className="pie">
        {c && <button type="button" className="lk3 ro" style={{ marginRight: 'auto' }} onClick={() => (c.activo ? quitar() : void restaurar())}>{c.activo ? 'Eliminar' : 'Restaurar'}</button>}
        <button type="button" className="b" onClick={cerrar}>Cancelar</button>
        <button className="b p" disabled={enviando}>Guardar</button>
      </div>
    </form>
  );
}

function Eliminar({ c, cerrar, listo }: { c: ClienteAdm; cerrar: () => void; listo: () => void }) {
  const [er, setEr] = useState('');
  const si = async () => { try { await datos.activarCliente(c.id, false); listo(); } catch (x) { setEr(mensaje(x)); } };
  return (
    <>
      <h2>¿Eliminar a {c.nombre}?</h2>
      <p>Deja de aparecer para vender. Sus facturas quedan guardadas.</p>
      <div className="err" role="alert">{er}</div>
      <div className="pie"><button className="b" onClick={cerrar}>Cancelar</button><button className="b r" data-af="" onClick={() => void si()}>Eliminar</button></div>
    </>
  );
}
