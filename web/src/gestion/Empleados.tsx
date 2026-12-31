// Empleados (administrador), igual al prototipo: activos y eliminados, cuenta nueva con su rol,
// editar, permisos, contraseña nueva, bloquear, eliminar y restaurar.
// La contraseña provisoria la arma el servidor y se muestra una sola vez.
import { useEffect, useState, type FormEvent } from 'react';
import { datos, ErrorCys, type Cuenta, type Empleado, type Permiso, type Rol } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { useAncho } from '../marco/usos';
import { gs, norm } from '../caja/util';
import { Eti, Fila, Nada, PideClave, Pie, Tabla, type Tono } from './comun';

export const RO: Record<Rol, string> = { administrador: 'Administrador', cajero: 'Cajera o cajero', preparador: 'Preparador', vendedor: 'Vendedor' };
const ROLES: Rol[] = ['administrador', 'cajero', 'preparador', 'vendedor'];
export const PM: Record<Rol, [Permiso, string][]> = {
  administrador: [], preparador: [],
  cajero: [['anular_factura', 'Anular facturas'], ['retirar_dinero', 'Retirar dinero de la caja'], ['registrar_devolucion', 'Registrar devoluciones']],
  vendedor: [['crear_cliente', 'Cargar clientes nuevos'], ['ver_comision', 'Ver su comisión']],
};
const estE = (x: Empleado): Tono => x.estado === 'bloqueado' ? ['Bloqueado', 4] : x.estado === 'eliminado' ? ['Eliminado', 0] : x.claveProvisoria ? ['Contraseña provisoria', 3] : ['Activo', 2];
const pl = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

type Dlg =
  | { k: 'acciones'; id: number } | { k: 'form'; id: number | null } | { k: 'permisos'; id: number }
  | { k: 'clave'; id: number } | { k: 'miClave' } | { k: 'bloquear'; id: number } | { k: 'eliminar'; id: number }
  | { k: 'restaurar'; id: number } | { k: 'provisoria'; nombre: string; usuario: string; clave: string } | { k: 'aviso'; t: string; x: string };

export function Empleados({ cuenta }: { cuenta: Cuenta }) {
  const [lista, setLista] = useState<Empleado[] | null>(null);
  const [eliminados, setEliminados] = useState(false);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);

  const cargar = () => datos.empleados().then(l => { setLista(l); setError(''); }, e => setError(mensaje(e)));
  useEffect(() => { void cargar(); }, []);
  const cerrar = () => setDlg(null);
  const em = (id: number) => lista!.find(x => x.id === id)!;
  const listo = async (d: Dlg | null = null) => { await cargar(); setDlg(d); };
  const aviso = (t: string, x: string) => setDlg({ k: 'aviso', t, x });

  if (!lista) return error ? <div className="card"><p className="err" role="alert">{error}</p></div> : null;
  const X = lista.filter(x => x.estado === 'eliminado'), L = eliminados ? X : lista.filter(x => x.estado !== 'eliminado');
  const ro = (x: Empleado) => (x.id === cuenta.id ? 'Administrador (vos)' : RO[x.rol]);
  const abrir = (x: Empleado) => setDlg(eliminados ? { k: 'restaurar', id: x.id } : { k: 'acciones', id: x.id });

  const eliminar = (x: Empleado) => {
    const p = x.pendiente;
    if (p.facturas) return aviso('Todavía no se puede eliminar', `${x.nombre} tiene ${pl(p.facturas, 'factura', 'facturas')} por cobrar (${gs(p.deuda)} Gs.). Recibí esos cobros primero. Mientras tanto, podés bloquear la cuenta.`);
    if (p.pedidos) return aviso('Todavía no se puede eliminar', `${x.nombre} tiene ${pl(p.pedidos, 'pedido', 'pedidos')} sin facturar. Mientras tanto, podés bloquear la cuenta.`);
    if (p.caja) return aviso('Todavía no se puede eliminar', 'Tiene una caja abierta. Hay que cerrarla primero.');
    setDlg({ k: 'eliminar', id: x.id });
  };
  const desbloquear = async (x: Empleado) => {
    try { await datos.bloquearEmpleado(x.id, false); await listo({ k: 'acciones', id: x.id }); } catch (e) { aviso('No se pudo desbloquear', mensaje(e)); }
  };

  return (
    <>
      <div className="card">
        <div className="fil fem">
          <button className={`b ${eliminados ? '' : 'on'}`} onClick={() => setEliminados(false)}>Activos ({lista.length - X.length})</button>
          <button className={`b ${eliminados ? 'on' : ''}`} onClick={() => setEliminados(true)}>Eliminados ({X.length})</button>
          <button className="b p dere" onClick={() => setDlg({ k: 'form', id: null })}>Nuevo empleado</button>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {!L.length ? <Nada>No hay cuentas eliminadas.</Nada>
          : ancho ? <Tabla cols={['Empleado', 'Rol', 'Usuario', 'Teléfono', 'Última vez', '>Vendió este mes', 'Estado', '']}
              filas={L.map(x => ({ k: x.id, al: () => abrir(x), c: [
                x.nombre, ro(x), x.usuario, x.telefono || '—', x.ultimaVez || 'Sin entrar', x.vendioMes === null ? '—' : gs(x.vendioMes),
                <Eti t={estE(x)} />, <button className="b" onClick={() => abrir(x)}>{eliminados ? 'Restaurar' : 'Acciones'}</button>] }))} />
          : <div className="hl">{L.map(x => <Fila key={x.id} al={() => abrir(x)} t={x.nombre} m={ro(x)} v="" tg={estE(x)[0] === 'Activo' ? null : estE(x)} />)}</div>}
      </div>

      <Dialogo abierto={!!dlg} alCerrar={cerrar} clave={dlg ? dlg.k + ('id' in dlg ? dlg.id ?? 'n' : '') : ''}>
        {dlg?.k === 'aviso' && <><h2>{dlg.t}</h2><p>{dlg.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>}
        {dlg?.k === 'provisoria' && <>
          <h2>Contraseña provisoria de {dlg.nombre}</h2>
          <div className="vto">Usuario: {dlg.usuario}<b>{dlg.clave}</b></div>
          <p className="mut" style={{ marginTop: 12 }}>Pasásela ahora, no se vuelve a mostrar. Al entrar, el sistema le pide crear la suya.</p>
          <div className="pie"><button className="b p" data-af="" onClick={cerrar}>Listo</button></div>
        </>}
        {dlg?.k === 'acciones' && (() => {
          const x = em(dlg.id), yo = x.id === cuenta.id;
          const F = ({ al, t, neg }: { al: () => void; t: string; neg?: boolean }) => <button className="hf av" onClick={al}><span className={neg ? 'neg' : ''}>{t}</span></button>;
          return <>
            <h2>{x.nombre}</h2>
            <p className="mut">{RO[x.rol]} · usuario {x.usuario}{x.estado === 'bloqueado' && <> · <span className="neg">Bloqueado</span></>}</p>
            <div className="hl" style={{ margin: '10px -8px 0' }}>
              <F al={() => setDlg({ k: 'form', id: x.id })} t="Editar datos y rol" />
              {PM[x.rol].length > 0 && <F al={() => setDlg({ k: 'permisos', id: x.id })} t="Permisos" />}
              <F al={() => setDlg(yo ? { k: 'miClave' } : { k: 'clave', id: x.id })} t={yo ? 'Cambiar mi contraseña' : 'Darle una contraseña nueva'} />
              {!yo && <>
                <F al={() => x.estado === 'bloqueado' ? void desbloquear(x) : setDlg({ k: 'bloquear', id: x.id })} t={x.estado === 'bloqueado' ? 'Desbloquear cuenta' : 'Bloquear cuenta'} />
                <F al={() => eliminar(x)} t="Eliminar cuenta" neg />
              </>}
            </div>
            <div className="pie"><button className="b p" data-af="" onClick={cerrar}>Listo</button></div>
          </>;
        })()}
        {dlg?.k === 'form' && <EmpForm x={dlg.id === null ? null : em(dlg.id)} yo={cuenta.id} lista={lista} cerrar={cerrar}
          creado={(n, u, c) => void listo({ k: 'provisoria', nombre: n, usuario: u, clave: c })} guardado={() => void listo()} />}
        {dlg?.k === 'permisos' && <Permisos x={em(dlg.id)} cerrar={cerrar} listo={() => void listo()} />}
        {dlg?.k === 'clave' && <ClaveNueva x={em(dlg.id)} cerrar={cerrar} listo={c => { const x = em(dlg.id); void listo({ k: 'provisoria', nombre: x.nombre, usuario: x.usuario, clave: c }); }} />}
        {dlg?.k === 'miClave' && <MiClave cerrar={cerrar} listo={() => aviso('Contraseña cambiada', 'La próxima vez entrá con la nueva.')} />}
        {dlg?.k === 'bloquear' && <Confirmar titulo={`¿Bloquear a ${em(dlg.id).nombre}?`} texto="Se cierran sus sesiones y no puede entrar hasta que lo desbloquees. No se borra nada."
          boton="Bloquear" clase="r" cerrar={cerrar} hacer={() => datos.bloquearEmpleado(dlg.id, true)} listo={() => void listo()} />}
        {dlg?.k === 'eliminar' && <Eliminar x={em(dlg.id)} lista={lista} cerrar={cerrar} listo={() => void listo()} />}
        {dlg?.k === 'restaurar' && (() => {
          const x = em(dlg.id);
          return <Confirmar titulo={`¿Restaurar a ${x.nombre}?`} texto="Vuelve a poder entrar con una contraseña nueva." boton="Restaurar" clase="p" cerrar={cerrar}
            hacer={() => datos.restaurarEmpleado(x.id)} listo={c => void listo({ k: 'provisoria', nombre: x.nombre, usuario: x.usuario, clave: String(c) })} />;
        })()}
      </Dialogo>
    </>
  );
}

function EmpForm({ x, yo, lista, cerrar, creado, guardado }: {
  x: Empleado | null; yo: number; lista: Empleado[]; cerrar: () => void; creado: (n: string, u: string, c: string) => void; guardado: () => void;
}) {
  const [nombre, setNombre] = useState(x?.nombre ?? '');
  const [usuario, setUsuario] = useState(x?.usuario ?? '');
  const [telefono, setTelefono] = useState(x?.telefono ?? '');
  const [correo, setCorreo] = useState(x?.correo ?? '');
  const [rol, setRol] = useState<Rol>(x?.rol ?? 'vendedor');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const n = nombre.trim(), us = usuario.trim().toLowerCase();
    if (n.length < 2) return setEr('Falta el nombre.');
    if (!/^[a-z0-9._-]{3,20}$/.test(us)) return setEr('El usuario va sin espacios ni acentos, con 3 letras o más.');
    if (lista.some(y => y.id !== x?.id && y.usuario === us)) return setEr('Ese usuario ya existe.');
    if (lista.some(y => y.id !== x?.id && y.estado !== 'eliminado' && norm(y.nombre) === norm(n))) return setEr('Ya hay un empleado con ese nombre. Agregale el apellido.');
    const co = correo.trim().toLowerCase();
    if (co && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(co)) return setEr(mensaje(new ErrorCys('CORREO_NO_VALIDO')));
    setEnviando(true); setEr('');
    try {
      const d = { nombre: n, usuario: us, telefono, correo: co, rol };
      if (x) { await datos.editarEmpleado(x.id, d); guardado(); }
      else creado(n, us, await datos.crearEmpleado(d));
    } catch (y) { setEr(mensaje(y)); setEnviando(false); }
  }

  return (
    <form onSubmit={guardar} onInput={() => setEr('')} noValidate>
      <h2>{x ? 'Editar datos' : 'Nuevo empleado'}</h2>
      <label htmlFor="e1">Nombre</label>
      <input id="e1" maxLength={40} autoComplete="off" value={nombre} onChange={e => setNombre(e.target.value)} {...(x ? {} : { 'data-af': '' })} />
      <label htmlFor="e2">Usuario para entrar</label>
      <input id="e2" maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} value={usuario} onChange={e => setUsuario(e.target.value)} />
      <label htmlFor="e3">Teléfono (opcional)</label>
      <input id="e3" maxLength={20} inputMode="tel" autoComplete="off" value={telefono} onChange={e => setTelefono(e.target.value)} />
      <label htmlFor="e5">Correo (opcional, para recuperar la contraseña)</label>
      <input id="e5" type="email" maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false} value={correo} onChange={e => setCorreo(e.target.value)} />
      {x?.id !== yo && <>
        <label htmlFor="e4">Rol</label>
        <select id="e4" value={rol} onChange={e => setRol(e.target.value as Rol)}>{ROLES.map(k => <option key={k} value={k}>{RO[k]}</option>)}</select>
      </>}
      <Pie er={er} texto={x ? 'Guardar' : 'Crear cuenta'} clase="p" cancelar={cerrar} enviando={enviando} />
    </form>
  );
}

function Permisos({ x, cerrar, listo }: { x: Empleado; cerrar: () => void; listo: () => void }) {
  const [no, setNo] = useState(new Set(x.quitados));
  const [er, setEr] = useState('');
  async function guardar(e: FormEvent) {
    e.preventDefault();
    try { await datos.guardarPermisos(x.id, [...no]); listo(); } catch (y) { setEr(mensaje(y)); }
  }
  return (
    <form onSubmit={guardar} noValidate>
      <h2>Permisos de {x.nombre}</h2>
      <div style={{ marginTop: 10 }}>
        {PM[x.rol].map(([k, t]) => (
          <label key={k} className="ck">
            <input type="checkbox" checked={!no.has(k)} onChange={e => { const s = new Set(no); if (e.target.checked) s.delete(k); else s.add(k); setNo(s); }} />{t}
          </label>
        ))}
      </div>
      <Pie er={er} texto="Guardar" clase="p" cancelar={cerrar} />
    </form>
  );
}

function ClaveNueva({ x, cerrar, listo }: { x: Empleado; cerrar: () => void; listo: (c: string) => void }) {
  const [mia, setMia] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function dar(e: FormEvent) {
    e.preventDefault();
    if (!mia) return setEr('Escribí tu contraseña.');
    setEnviando(true);
    try { listo(await datos.claveNueva(x.id, mia)); } catch (y) { setEr(mensaje(y)); setEnviando(false); }
  }
  return (
    <form onSubmit={dar} onInput={() => setEr('')} noValidate>
      <h2>¿Darle una contraseña nueva a {x.nombre}?</h2>
      <p>La que usa ahora deja de servir y se cierran sus sesiones.</p>
      <PideClave valor={mia} cambiar={setMia} />
      <Pie er={er} texto="Dar contraseña nueva" clase="p" cancelar={cerrar} enviando={enviando} />
    </form>
  );
}

function MiClave({ cerrar, listo }: { cerrar: () => void; listo: () => void }) {
  const [mia, setMia] = useState('');
  const [nueva, setNueva] = useState('');
  const [er, setEr] = useState('');
  async function cambiar(e: FormEvent) {
    e.preventDefault();
    if (!mia) return setEr('Escribí tu contraseña.');
    if (nueva.length < 8) return setEr('Usá 8 letras o números, o más.');
    try { await datos.cambiarMiClave(mia, nueva); listo(); } catch (y) { setEr(mensaje(y)); }
  }
  return (
    <form onSubmit={cambiar} onInput={() => setEr('')} noValidate>
      <h2>Cambiar mi contraseña</h2>
      <PideClave valor={mia} cambiar={setMia} />
      <label htmlFor="gp2">Contraseña nueva</label>
      <input id="gp2" type="password" autoComplete="new-password" value={nueva} onChange={e => setNueva(e.target.value)} />
      <Pie er={er} texto="Cambiar" clase="p" cancelar={cerrar} />
    </form>
  );
}

function Eliminar({ x, lista, cerrar, listo }: { x: Empleado; lista: Empleado[]; cerrar: () => void; listo: () => void }) {
  const O = lista.filter(y => y.rol === 'vendedor' && y.estado === 'activo' && y.id !== x.id);
  const [pasa, setPasa] = useState(O[0] ? String(O[0].id) : '');
  const [mia, setMia] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function si(e: FormEvent) {
    e.preventDefault();
    if (!mia) return setEr('Escribí tu contraseña.');
    setEnviando(true);
    try { await datos.eliminarEmpleado(x.id, mia, x.clientes && pasa ? +pasa : null); listo(); }
    catch (y) { setEr(mensaje(y)); setEnviando(false); }
  }
  return (
    <form onSubmit={si} onInput={() => setEr('')} noValidate>
      <h2>¿Eliminar la cuenta de {x.nombre}?</h2>
      <p>Ya no va a poder entrar. Sus ventas y facturas quedan guardadas con su nombre.</p>
      {x.clientes > 0 && <>
        <label htmlFor="gpa">Sus {x.clientes} cliente{x.clientes === 1 ? '' : 's'} pasa{x.clientes === 1 ? '' : 'n'} a</label>
        <select id="gpa" value={pasa} onChange={e => setPasa(e.target.value)}>
          {O.map(y => <option key={y.id} value={y.id}>{y.nombre}</option>)}
          <option value="">Todos los vendedores</option>
        </select>
      </>}
      <PideClave valor={mia} cambiar={setMia} />
      <Pie er={er} texto="Eliminar cuenta" clase="r" cancelar={cerrar} enviando={enviando} />
    </form>
  );
}

function Confirmar<T>({ titulo, texto, boton, clase, cerrar, hacer, listo }: {
  titulo: string; texto: string; boton: string; clase: 'p' | 'r'; cerrar: () => void; hacer: () => Promise<T>; listo: (r: T) => void;
}) {
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const si = async () => { setEnviando(true); try { listo(await hacer()); } catch (y) { setEr(mensaje(y)); setEnviando(false); } };
  return (
    <>
      <h2>{titulo}</h2>
      <p>{texto}</p>
      <div className="err" role="alert">{er}</div>
      <div className="pie"><button className="b" onClick={cerrar}>Cancelar</button><button className={`b ${clase}`} data-af="" disabled={enviando} onClick={() => void si()}>{boton}</button></div>
    </>
  );
}
