// Seguridad (administrador), igual al prototipo: Permisos, Equipos conectados, Reglas y Actividad.
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { datos, type Actividad as Act, type Empleado, type GrupoActividad, type Negocio, type Permiso, type Rol, type Sesion } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { useAncho } from '../marco/usos';
import { gs } from '../caja/util';
import { atras, HOY, may, Nada, Tabla } from '../gestion/comun';
import { PM, RO } from '../gestion/Empleados';

const Intro = ({ children }: { children: ReactNode }) => <p className="mut" style={{ fontSize: 14.5 }}>{children}</p>;
const Err = ({ t }: { t: string }) => (t ? <div className="err" role="alert">{t}</div> : null);
const fdia = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
const hDia = (f: string) => f === HOY() ? 'Hoy' : f === atras(1) ? 'Ayer'
  : may(fdia(f).toLocaleDateString('es-PY', { weekday: innerWidth < 560 ? 'short' : 'long', day: 'numeric' }));
const fl = (f: string) => hDia(f) + (f < atras(1) ? ' de ' + fdia(f).toLocaleDateString('es-PY', { month: 'long' }) : '');

// ---- Permisos ----
export function Permisos() {
  const [lista, setLista] = useState<Empleado[] | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);
  const cargar = () => datos.empleados().then(l => setLista(l), e => setError(mensaje(e)));
  useEffect(() => { void cargar(); }, []);

  async function cambiar(x: Empleado, k: Permiso, si: boolean) {
    const no = new Set(x.quitados);
    if (si) no.delete(k); else no.add(k);
    setLista(l => l!.map(y => (y.id === x.id ? { ...y, quitados: [...no] } : y)));
    try { await datos.guardarPermisos(x.id, [...no]); setError(''); } catch (e) { setError(mensaje(e)); }
    void cargar();
  }

  const T = (rol: Rol, t: string) => {
    const E = (lista ?? []).filter(x => x.rol === rol && x.estado !== 'eliminado'), P = PM[rol];
    const ck = (x: Empleado, k: Permiso, n: string) => (
      <input type="checkbox" className="pmc" checked={!x.quitados.includes(k)} aria-label={`${x.nombre}: ${n}`} onChange={e => void cambiar(x, k, e.target.checked)} />
    );
    return (
      <div className="card">
        <h2 className="ta">{t}</h2>
        {!E.length ? <Nada>No hay empleados con este rol.</Nada> : ancho ? (
          <table className="inv tl">
            <thead><tr><th>Empleado</th>{P.map(([k, n]) => <th key={k} className="ce">{n}</th>)}</tr></thead>
            <tbody>{E.map(x => <tr key={x.id}><td><b>{x.nombre}</b></td>{P.map(([k, n]) => <td key={k} className="ce">{ck(x, k, n)}</td>)}</tr>)}</tbody>
          </table>
        ) : E.map(x => <Fragment key={x.id}><div className="hs">{x.nombre}</div>{P.map(([k, n]) => <label key={k} className="ck">{ck(x, k, n)}{n}</label>)}</Fragment>)}
      </div>
    );
  };

  return <>
    <Intro>Marcá lo que cada uno puede hacer.</Intro>
    <Err t={error} />
    {lista && <>
      <div className="g2 igu">{T('cajero', 'Cajeros')}{T('vendedor', 'Vendedores')}</div>
      <p className="mut">El preparador solo arma pedidos: no ve costos, ganancias ni cobros. El administrador puede todo.</p>
    </>}
  </>;
}

// ---- Equipos conectados ----
export function Equipos() {
  const [lista, setLista] = useState<Sesion[] | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);
  const cargar = () => datos.sesiones().then(setLista, e => setError(mensaje(e)));
  useEffect(() => { void cargar(); }, []);
  async function cerrar(id: string) {
    try { await datos.cerrarSesion(id); setError(''); } catch (e) { setError(mensaje(e)); }
    void cargar();
  }
  const b = (x: Sesion) => (x.esta ? '' : <button className="b" onClick={() => void cerrar(x.id)}>Cerrar sesión</button>);
  return <>
    <Intro>Dónde está abierta cada cuenta. Si se pierde un celular, cerrá su sesión acá.</Intro>
    <Err t={error} />
    {lista && <div className="card">
      {ancho ? <Tabla cols={['Empleado', 'Rol', 'Equipo', 'Última actividad', '']} filas={lista.map(x => ({ k: x.id, c: [<b>{x.nombre}</b>, RO[x.rol], x.equipo, x.ultima, b(x)] }))} />
        : <div className="hl">{lista.map(x => <div key={x.id} className="hf"><span>{x.nombre}<small>{x.equipo} · {x.ultima}</small></span>{b(x)}</div>)}</div>}
    </div>}
  </>;
}

// ---- Reglas ----
export function Reglas() {
  const [neg, setNeg] = useState<Negocio | null>(null);
  const [aviso, setAviso] = useState('');
  useEffect(() => { datos.negocio().then(setNeg, e => setAviso(mensaje(e))); }, []);
  async function guardar(r: Partial<Negocio>) {
    try { await datos.guardarReglas(r); setNeg(n => ({ ...n!, ...r })); } catch (e) { setAviso(mensaje(e)); }
  }
  const R = (id: string, t: string, x: string, v: number, o: [number, string][], al: (v: number) => void) => (
    <div className="card">
      <h2 className="ta">{t}</h2>
      <p className="mut">{x}</p>
      <select id={id} aria-label={t} style={{ marginTop: 12 }} value={v} onChange={e => al(+e.target.value)}>
        {o.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
      </select>
    </div>
  );
  return <>
    <Intro>Límites que el sistema hace cumplir solo.</Intro>
    {neg && <div className="g3">
      {R('sina', 'Caja sin uso', 'Si nadie la toca, se pausa y pide la contraseña.', neg.pausaMinutos,
        [[5, 'A los 5 minutos'], [15, 'A los 15 minutos'], [30, 'A los 30 minutos'], [0, 'Nunca']], v => void guardar({ pausaMinutos: v }))}
      {R('slim', 'Límite de retiro', 'Más que esto no lo puede retirar un cajero.', neg.retiroMaximo ?? 0,
        [[0, 'Sin límite'], [100000, '100.000 Gs.'], [200000, '200.000 Gs.'], [500000, '500.000 Gs.']], v => void guardar({ retiroMaximo: v || null }))}
      {R('sdos', 'Código al celular', 'Para entrar como administrador, además de la contraseña.', neg.codigoParaAdmin ? 1 : 0,
        [[0, 'No pedir'], [1, 'Pedir siempre']], v => void guardar({ codigoParaAdmin: v === 1 }))}
    </div>}
    <Dialogo abierto={!!aviso} alCerrar={() => setAviso('')}>
      <h2>No se pudo cambiar</h2>
      <p>{aviso}</p>
      <div className="pie"><button className="b p" onClick={() => setAviso('')} data-af>Listo</button></div>
    </Dialogo>
  </>;
}

// ---- Actividad ----
const AG: [GrupoActividad | '', string][] = [['', 'Todo'], ['din', 'Dinero'], ['fac', 'Facturas'], ['sto', 'Stock'], ['pre', 'Precios'], ['seg', 'Cuentas']];
export function Actividad() {
  const [log, setLog] = useState<Act[] | null>(null);
  const [af, setAf] = useState<GrupoActividad | ''>('');
  const [aq, setAq] = useState('');
  const [an, setAn] = useState(30);
  const [error, setError] = useState('');
  const ancho = useAncho(820);
  useEffect(() => { datos.actividad().then(setLog, e => setError(mensaje(e))); }, []);
  if (!log) return <Err t={error} />;

  const L = log.filter(l => (!af || l.grupo === af) && (!aq || l.quien === aq));
  const G = (() => { const M = new Map<string, Act[]>(); L.slice(0, an).forEach(x => { const l = M.get(x.dia); if (l) l.push(x); else M.set(x.dia, [x]); }); return [...M]; })();
  const fil = AG.map(([k, t]) => <button key={k} className={`b ${af === k ? 'on' : ''}`} onClick={() => { setAf(k); setAn(30); }}>{t}</button>);
  const mas = L.length > an && <button className="lk3" style={{ display: 'block', margin: '4px auto', minHeight: 44 }} onClick={() => setAn(an + 30)}>Ver más</button>;

  if (ancho) return (
    <div className="card">
      <div className="fil">{fil}<span className="dere">
        <select id="aqs" aria-label="Persona" value={aq} onChange={e => { setAq(e.target.value); setAn(30); }}>
          <option value="">Todas las personas</option>{[...new Set(log.map(l => l.quien))].map(q => <option key={q}>{q}</option>)}
        </select>
      </span></div>
      {L.length ? <Tabla cols={['Hora', 'Quién', 'Qué hizo', 'Detalle', '>Monto (Gs.)']}
        filas={G.flatMap(([d, l]) => [{ k: 'd' + d, dd: fl(d) }, ...l.map(x => ({ k: x.id, c: [x.hora, x.quien, <b>{x.que}</b>, x.detalle, x.monto ? gs(x.monto) : ''] }))])} />
        : <Nada>No hay nada todavía.</Nada>}
      {mas}
    </div>
  );
  return (
    <div className="card" style={{ maxWidth: 720, width: '100%', margin: '0 auto' }}>
      <div className="fil">{fil}</div>
      <div className="hl">
        {G.map(([d, l]) => <Fragment key={d}><div className="hs">{fl(d)}</div>
          {l.map(x => <div key={x.id} className="hf"><span>{x.que}<small style={{ whiteSpace: 'normal' }}>{x.hora} · {x.quien} · {x.detalle}</small></span>{x.monto ? <b>{gs(x.monto)}</b> : null}</div>)}
        </Fragment>)}
        {!G.length && <p className="mut" style={{ padding: 12 }}>No hay nada todavía.</p>}
        {mas}
      </div>
    </div>
  );
}
