// Gastos (administrador), igual al prototipo: el mes con lo ganado, los gastos y la ganancia limpia;
// lo que falta cargar, los retiros de caja para revisar y en qué se fue la plata.
// Los meses pasados se ven pero no se cambian. Los pagos a empleados los pone el sistema y no se tocan.
import { useEffect, useState, type FormEvent } from 'react';
import { datos, type Gasto, type GastosDelMes, type RetiroARevisar } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { useAncho } from '../marco/usos';
import { enGs, gs, norm, nu } from '../caja/util';
import { Fila, HOY, Nada, Pie, Tabla, TarjA, fcor, may, mesK, mesN } from './comun';

const TG = ['Sueldos', 'Luz', 'Internet', 'Agua', 'Combustible', 'Flete', 'Alquiler', 'Otros'];
const sg = (n: number) => (n < 0 ? '−' : '') + gs(Math.abs(Math.round(n)));
const gN = (g: { tipo: string; detalle: string | null }) => g.tipo + (g.detalle ? ' · ' + g.detalle : '');
const tipoDe = (g: Gasto) => (g.yaDescontado ? 'Ya descontado' : g.dePago ? 'Pago a empleado' : g.todosLosMeses ? 'Mensual' : 'Una vez');

/** Lo que abre el formulario: un gasto para editar, o uno nuevo con datos ya puestos. */
type Form = { id: number | null; tipo: string; detalle: string; monto: number; fecha: string; todosLosMeses: boolean; retiroId: number | null };
type Dlg = { k: 'form'; g: Form } | { k: 'borrar'; g: Gasto } | { k: 'aviso'; t: string; x: string };

export function Gastos() {
  const hoy = HOY().slice(0, 7);
  const [mes, setMes] = useState(hoy);
  const [d, setD] = useState<GastosDelMes | null>(null);
  const [error, setError] = useState('');
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [empleados, setEmpleados] = useState<string[]>([]);
  const ancho = useAncho(820);

  const cargar = (m = mes) => datos.gastosDelMes(m).then(r => { setD(r); setError(''); }, e => setError(mensaje(e)));
  useEffect(() => { void cargar(mes); }, [mes]);
  useEffect(() => { datos.empleados().then(l => setEmpleados(l.filter(x => x.id > 1 && x.estado !== 'eliminado').map(x => x.nombre))); }, []);

  const cerrar = () => setDlg(null);
  const nuevo = () => setDlg({ k: 'form', g: { id: null, tipo: 'Sueldos', detalle: '', monto: 0, fecha: HOY(), todosLosMeses: false, retiroId: null } });
  const abrir = (g: Gasto) => {
    if (g.dePago) return setDlg({ k: 'aviso', t: 'Es un pago a un empleado', x: 'Lo cargó el sistema al pagar en Comisiones y pagos. No se cambia ni se borra.' });
    if (g.fecha.slice(0, 7) < hoy) return setDlg({ k: 'aviso', t: 'Ese mes ya está cerrado', x: 'Lo de meses pasados no se carga, no se cambia ni se borra.' });
    setDlg({ k: 'form', g: { id: g.id, tipo: g.tipo, detalle: g.detalle ?? '', monto: g.monto, fecha: g.fecha, todosLosMeses: g.todosLosMeses, retiroId: g.retiroId } });
  };
  const cargarFijo = (g: Gasto) => setDlg({ k: 'form', g: { id: null, tipo: g.tipo, detalle: g.detalle ?? '', monto: g.monto, fecha: HOY(), todosLosMeses: true, retiroId: null } });
  const deRetiro = (r: RetiroARevisar) => {
    const tt = TG.find(t => norm(r.motivo).includes(norm(t)));
    setDlg({ k: 'form', g: { id: null, tipo: tt || may(r.motivo), detalle: tt ? r.motivo : '', monto: r.monto, fecha: r.fecha, todosLosMeses: false, retiroId: r.id } });
  };
  const noEs = async (r: RetiroARevisar) => {
    try { await datos.retiroNoEsGasto(r.id); await cargar(); } catch (e) { setDlg({ k: 'aviso', t: 'No se guardó', x: mensaje(e) }); }
  };
  const listo = async (f?: string) => { cerrar(); if (f && f.slice(0, 7) !== mes) setMes(f.slice(0, 7)); else await cargar(); };

  if (!d) return error ? <div className="card"><p className="err" role="alert">{error}</p></div> : null;
  const resta = d.gastos.filter(g => !g.yaDescontado), T = resta.reduce((t, g) => t + g.monto, 0), G = d.ganado - T;
  const pt = new Map<string, number>();
  resta.forEach(g => pt.set(g.tipo, (pt.get(g.tipo) ?? 0) + g.monto));
  const PT = [...pt].sort((a, b) => b[1] - a[1]);
  const otros = [...new Set(d.gastos.map(g => g.tipo))].filter(t => !TG.includes(t));

  return (
    <>
      <div className="fil" style={{ margin: 0, alignItems: 'center' }}>
        <button className="b" aria-label="Mes anterior" onClick={() => setMes(mesK(mes, -1))}>‹</button>
        <b className="mn">{mesN(mes)}</b>
        <button className="b" aria-label="Mes siguiente" disabled={mes >= hoy} onClick={() => setMes(mesK(mes, 1))}>›</button>
        <button className="b p dere" onClick={nuevo}>Nuevo gasto</button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}

      <div className="k3 kg">
        <div><span>Ganado en ventas</span><b>{sg(d.ganado)}</b></div>
        <div><span>Gastos</span><b className={T ? 'neg' : ''}>{T ? '−' : ''}{gs(T)}</b></div>
        <div className={`osc ${G < 0 ? 'men' : ''}`}><span>Ganancia limpia</span><b>{sg(G)}</b></div>
      </div>

      <div className="g2">
        <div className="card">
          <h2 className="ta">Gastos de {mesN(mes).split(' ')[0].toLowerCase()}</h2>
          {!d.gastos.length ? <Nada>Todavía no hay gastos en este mes.</Nada>
            : ancho ? <Tabla cols={['Gasto', 'Detalle', 'Día', 'Tipo', '>Monto (Gs.)']}
                filas={d.gastos.map(g => ({ k: g.id, al: () => abrir(g), c: [g.tipo, g.detalle || '—', +g.fecha.slice(8), tipoDe(g), <b>{gs(g.monto)}</b>] }))} />
            : <div className="hl">{d.gastos.map(g => <Fila key={g.id} al={() => abrir(g)} t={g.tipo} m={`${fcor(g.fecha)}${g.detalle ? ' · ' + g.detalle : ''}`} v={gs(g.monto)} />)}</div>}
        </div>
        <div style={{ display: 'grid', gap: 14 }}>
          {d.faltan.length > 0 && (
            <TarjA t="Falta cargar">
              {d.faltan.map(g => (
                <div key={g.id} className="hf"><span>{gN(g)}<small>El mes pasado: {gs(g.monto)}</small></span><button className="b" onClick={() => cargarFijo(g)}>Cargar</button></div>
              ))}
            </TarjA>
          )}
          {d.retiros.length > 0 && (
            <TarjA t="Retiros de la caja">
              <p className="mut" style={{ padding: '0 12px 6px' }}>¿Fueron gastos?</p>
              {d.retiros.slice(0, 5).map(r => (
                <div key={r.id} className="hf">
                  <span>{r.motivo}<small>{fcor(r.fecha)} · Caja N° {r.caja} · {gs(r.monto)}</small></span>
                  <button className="b" onClick={() => void noEs(r)}>No</button>
                  <button className="b p" onClick={() => deRetiro(r)}>Sí</button>
                </div>
              ))}
              {d.retiros.length > 5 && <p className="mut" style={{ padding: '8px 12px' }}>Hay {d.retiros.length - 5} más.</p>}
            </TarjA>
          )}
          {PT.length > 0 && (
            <TarjA t="En qué se fue">
              {PT.map(([t, m]) => <div key={t} className="bg"><span>{t}</span><b>{gs(m)}</b><i style={{ width: `${Math.max(2, m / PT[0][1] * 100)}%` }} /></div>)}
            </TarjA>
          )}
        </div>
      </div>

      <Dialogo abierto={!!dlg} alCerrar={cerrar} clave={dlg ? dlg.k + ('g' in dlg ? dlg.g.id ?? 'n' : '') : ''}>
        {dlg?.k === 'aviso' && <><h2>{dlg.t}</h2><p>{dlg.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>}
        {dlg?.k === 'form' && <GastoForm g={dlg.g} otros={otros} empleados={empleados} cerrar={cerrar} listo={listo}
          borrar={() => { const g = d.gastos.find(x => x.id === dlg.g.id); if (g) setDlg({ k: 'borrar', g }); }} />}
        {dlg?.k === 'borrar' && <Borrar g={dlg.g} cerrar={cerrar} listo={listo} />}
      </Dialogo>
    </>
  );
}

function GastoForm({ g, otros, empleados, cerrar, listo, borrar }: {
  g: Form; otros: string[]; empleados: string[]; cerrar: () => void; listo: (f?: string) => void; borrar: () => void;
}) {
  const esOtro = !!g.tipo && (!TG.includes(g.tipo) || g.tipo === 'Otros');
  const [tipo, setTipo] = useState(esOtro ? 'Otros' : g.tipo || 'Sueldos');
  const [otro, setOtro] = useState(TG.includes(g.tipo) ? '' : g.tipo);
  const [monto, setMonto] = useState(g.monto ? gs(g.monto) : '');
  const [detalle, setDetalle] = useState(g.detalle);
  const [fecha, setFecha] = useState(g.fecha || HOY());
  const [fijo, setFijo] = useState(g.todosLosMeses);
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const mes0 = HOY().slice(0, 8) + '01';

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const m = nu(monto);
    if (!m) return setEr('Escribí el monto.');
    if (!fecha || fecha > HOY()) return setEr('Elegí un día que ya pasó o el de hoy.');
    if (fecha < mes0) return setEr('Ese mes ya está cerrado: elegí un día de este mes.');
    let ti = tipo;
    if (ti === 'Otros') {
      const o = may(otro.trim()).trim();
      if (!o) return setEr('Escribí en qué se gastó.');
      ti = [...TG.slice(0, -1), ...otros].find(t => norm(t) === norm(o)) || o;
    }
    setEnviando(true); setEr('');
    try {
      await datos.guardarGasto({ id: g.id, tipo: ti, detalle, monto: m, fecha, todosLosMeses: fijo, retiroId: g.retiroId });
      listo(fecha);
    } catch (x) { setEr(mensaje(x)); setEnviando(false); }
  }

  return (
    <form onSubmit={guardar} onInput={() => setEr('')} noValidate>
      <h2>{g.id ? 'Editar gasto' : 'Nuevo gasto'}</h2>
      <label htmlFor="u1">¿Qué se pagó?</label>
      <select id="u1" value={tipo} onChange={e => setTipo(e.target.value)}>{TG.map(t => <option key={t}>{t}</option>)}</select>
      {tipo === 'Otros' && (
        <div>
          <label htmlFor="u0">¿En qué se gastó?</label>
          <input id="u0" maxLength={40} autoComplete="off" list="u0l" placeholder="Ej: Reparación del vehículo" value={otro} onChange={e => setOtro(e.target.value)} />
          <datalist id="u0l">{otros.map(t => <option key={t} value={t} />)}</datalist>
        </div>
      )}
      <label htmlFor="u2">Monto (Gs.)</label>
      <input id="u2" className="num gs" inputMode="numeric" autoComplete="off" data-af="" value={monto} onChange={e => setMonto(enGs(e.target.value))} />
      <label htmlFor="u3">Detalle (opcional)</label>
      <input id="u3" maxLength={60} autoComplete="off" list="u3l" placeholder="Ej: Luis, adelanto" value={detalle} onChange={e => setDetalle(e.target.value)} />
      <datalist id="u3l">{empleados.map(n => <option key={n} value={n} />)}</datalist>
      <label htmlFor="u4">Día</label>
      <input id="u4" type="date" min={mes0} max={HOY()} value={fecha} onChange={e => setFecha(e.target.value)} />
      <label className="ck" style={{ border: 0, marginTop: 8 }}><input type="checkbox" checked={fijo} onChange={e => setFijo(e.target.checked)} />Se paga todos los meses</label>
      <p className="mut">La mercadería no va acá: ya se descuenta en el costo de cada producto.</p>
      <Pie er={er} texto="Guardar" clase="p" cancelar={cerrar} enviando={enviando}
        antes={g.id ? <button type="button" className="lk3 ro" style={{ marginRight: 'auto' }} onClick={borrar}>Borrar</button> : null} />
    </form>
  );
}

function Borrar({ g, cerrar, listo }: { g: Gasto; cerrar: () => void; listo: () => void }) {
  const [er, setEr] = useState('');
  const si = async () => { try { await datos.borrarGasto(g.id); listo(); } catch (x) { setEr(mensaje(x)); } };
  return (
    <>
      <h2>¿Borrar este gasto?</h2>
      <p>{gN(g)} · {gs(g.monto)} Gs.</p>
      <div className="err" role="alert">{er}</div>
      <div className="pie"><button className="b" onClick={cerrar}>Cancelar</button><button className="b r" data-af="" onClick={() => void si()}>Borrar</button></div>
    </>
  );
}
