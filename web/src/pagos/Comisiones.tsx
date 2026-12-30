// Comisiones y pagos a empleados (administrador).
// Cada pago queda en Gastos en el momento. La comisión ya salió de la ganancia en cada venta:
// su pago figura en Gastos pero no se vuelve a restar.
import { useEffect, useState, type FormEvent } from 'react';
import { datos, type CajaParaPagar, type ComisionEmpleado, type PagoEmpleado, type TipoPago } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { ROL_CORTO } from '../marco/menu';
import { enGs, gs, nu } from '../caja/util';

const NOMBRE: Record<TipoPago, string> = {
  comision: 'Comisión', adelanto_comision: 'Adelanto de comisión', sueldo: 'Sueldo', adelanto_sueldo: 'Adelanto de sueldo', otro: 'Otro pago',
};
const TOPE = 1000000000;
const sg = (n: number) => (n < 0 ? '−' : '') + gs(Math.abs(n));
const fecha = (t: string) => `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}${t.length > 10 ? ' ' + t.slice(11, 16) : ''}`;
const estado = (c: ComisionEmpleado): [string, number] | null =>
  c.rol !== 'vendedor' ? null : c.saldo > 0 ? ['A pagar', 3] : c.saldo < 0 ? ['En contra', 4] : ['Al día', 2];

type Paso =
  | { k: 'form'; tipos: TipoPago[] }
  | { k: 'confirmar'; tipo: TipoPago; monto: number; caja: CajaParaPagar | null; detalle: string; tipos: TipoPago[] }
  | { k: 'listo'; tipo: TipoPago; monto: number };

export function Comisiones() {
  const [lista, setLista] = useState<ComisionEmpleado[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [hist, setHist] = useState<PagoEmpleado[]>([]);
  const [error, setError] = useState('');
  const [paso, setPaso] = useState<Paso | null>(null);
  const [todos, setTodos] = useState(false);

  const cargar = async (id?: number | null) => {
    try {
      const l = await datos.comisiones();
      setLista(l);
      const s = id ?? sel ?? l[0]?.id ?? null;
      setSel(s);
      if (s !== null) setHist(await datos.pagosDeEmpleado(s));
    } catch (e) { setError(mensaje(e)); }
  };
  useEffect(() => { void cargar(); }, []);
  const elegir = async (id: number) => { setSel(id); setHist([]); setTodos(false); setHist(await datos.pagosDeEmpleado(id)); };

  const e = lista?.find(x => x.id === sel);
  const debe = lista?.filter(x => x.rol === 'vendedor' && x.saldo > 0).reduce((t, x) => t + x.saldo, 0) ?? 0;

  return (
    <>
      {error && <div className="card"><p className="err" role="alert" style={{ margin: 0 }}>{error}</p></div>}
      <div className="hp pag">
        <div className="card">
          <h2 className="ta">Empleados</h2>
          <p className="mut" style={{ margin: '0 0 8px' }}>Comisiones a pagar: <b>{gs(debe)}</b></p>
          <div className="hl">
            {lista?.map(c => {
              const t = estado(c);
              return (
                <button key={c.id} className="hf" aria-current={c.id === sel} onClick={() => void elegir(c.id)}>
                  <span>{c.nombre}<small className="mut">{ROL_CORTO[c.rol]}{c.rol === 'vendedor' ? ` · este mes ganó ${gs(c.ganadaMes)}` : ''}</small></span>
                  {t && <i className={`tg t${t[1]}`}>{t[0]}</i>}
                  {c.rol === 'vendedor' && <b className={c.saldo < 0 ? 'neg' : ''}>{sg(c.saldo)}</b>}
                </button>
              );
            })}
          </div>
        </div>

        {e && (
          <div className="card">
            <h2 style={{ marginBottom: 2 }}>{e.nombre}</h2>
            <p className="mut" style={{ marginTop: 0 }}>{ROL_CORTO[e.rol]}{e.ultimoPago ? ` · último pago el ${fecha(e.ultimoPago)}` : ''}</p>
            {e.rol === 'vendedor' ? (
              <>
                <div className="k3 k4">
                  <div><span>Ganó este mes</span><b>{gs(e.ganadaMes)}</b><small>De lo ya cobrado</small></div>
                  <div><span>Falta cobrar</span><b>{gs(e.porCobrar)}</b><small>La gana cuando se cobre</small></div>
                  <div><span>Ya se le pagó</span><b>{gs(e.pagado)}</b><small>Comisiones y adelantos</small></div>
                  <div className={`osc ${e.saldo < 0 ? 'men' : ''}`}><span>{e.saldo < 0 ? 'En contra' : 'Se le debe'}</span><b>{gs(Math.abs(e.saldo))}</b>
                    <small>{e.saldo < 0 ? 'Se descuenta de sus próximas comisiones' : 'Comisión ganada que falta pagar'}</small></div>
                </div>
                <div className="pie" style={{ justifyContent: 'flex-start' }}>
                  <button className="b p" disabled={e.saldo <= 0} onClick={() => setPaso({ k: 'form', tipos: ['comision'] })}>Pagar comisión</button>
                  <button className="b" onClick={() => setPaso({ k: 'form', tipos: ['adelanto_comision'] })}>Adelantar</button>
                  <button className="b" onClick={() => setPaso({ k: 'form', tipos: ['sueldo', 'adelanto_sueldo', 'otro'] })}>Sueldo u otro pago</button>
                </div>
              </>
            ) : (
              <div className="pie" style={{ justifyContent: 'flex-start' }}>
                <button className="b p" onClick={() => setPaso({ k: 'form', tipos: ['sueldo'] })}>Pagar sueldo</button>
                <button className="b" onClick={() => setPaso({ k: 'form', tipos: ['adelanto_sueldo'] })}>Adelantar sueldo</button>
                <button className="b" onClick={() => setPaso({ k: 'form', tipos: ['otro'] })}>Otro pago</button>
              </div>
            )}

            <h3 style={{ margin: '20px 0 6px' }}>Pagos</h3>
            {hist.length ? (
              <table className="inv tl">
                <thead><tr><th>Fecha</th><th>Qué</th><th>De dónde</th><th>Pagó</th><th className="n">Monto</th></tr></thead>
                <tbody>{(todos ? hist : hist.slice(0, 12)).map(p => (
                  <tr key={p.id}>
                    <td className="nm">{fecha(p.fecha)}</td>
                    <td data-l="Qué">{NOMBRE[p.tipo]}{p.detalle && <small className="mut">{p.detalle}</small>}</td>
                    <td data-l="De dónde">{p.cajaId ? `Caja N° ${p.cajaId}` : 'Por fuera de la caja'}</td>
                    <td data-l="Pagó">{p.pagadoPor}</td>
                    <td className="n" data-l="Monto"><b>{gs(p.monto)}</b></td>
                  </tr>
                ))}</tbody>
              </table>
            ) : <p className="mut">Todavía no tiene pagos.</p>}
            {hist.length > 12 && <button className="b" style={{ marginTop: 10 }} onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver todos (${hist.length})`}</button>}
          </div>
        )}
      </div>

      <Dialogo abierto={!!paso && !!e} alCerrar={() => setPaso(null)} clave={paso?.k}>
        {paso && e && <Pago e={e} paso={paso} ir={setPaso} cerrar={() => setPaso(null)}
          pagado={async (tipo, monto) => { setPaso({ k: 'listo', tipo, monto }); await cargar(e.id); }} />}
      </Dialogo>
    </>
  );
}

function Pago({ e, paso, ir, cerrar, pagado }: {
  e: ComisionEmpleado; paso: Paso; ir: (p: Paso) => void; cerrar: () => void; pagado: (t: TipoPago, m: number) => Promise<void>;
}) {
  const [tipo, setTipo] = useState<TipoPago>(paso.k === 'confirmar' ? paso.tipo : paso.k === 'form' ? paso.tipos[0] : 'sueldo');
  const [monto, setMonto] = useState(paso.k === 'confirmar' ? gs(paso.monto) : paso.k === 'form' && paso.tipos[0] === 'comision' && e.saldo > 0 ? gs(e.saldo) : '');
  const [cajaId, setCajaId] = useState<number | null>(paso.k === 'confirmar' ? paso.caja?.id ?? null : null);
  const [detalle, setDetalle] = useState(paso.k === 'confirmar' ? paso.detalle : '');
  const [cajas, setCajas] = useState<CajaParaPagar[]>([]);
  const [er, setEr] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { datos.cajasAbiertas().then(setCajas, () => setCajas([])); }, []);

  if (paso.k === 'listo') {
    return <><h2 style={{ color: 'var(--pos)' }}>Pago registrado</h2>
      <p>Se le pagaron {gs(paso.monto)} Gs. a {e.nombre} ({NOMBRE[paso.tipo].toLowerCase()}).</p>
      <p className="mut">Ya figura en Gastos{paso.tipo === 'comision' || paso.tipo === 'adelanto_comision' ? ', sin restarse otra vez de la ganancia.' : '.'}</p>
      <div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>;
  }

  if (paso.k === 'confirmar') {
    const pagar = async () => {
      setOcupado(true); setEr('');
      try {
        await datos.pagarEmpleado({ empleadoId: e.id, tipo: paso.tipo, monto: paso.monto, cajaId: paso.caja?.id ?? null, detalle: paso.detalle });
        await pagado(paso.tipo, paso.monto);
      } catch (x) { setEr(mensaje(x)); setOcupado(false); }
    };
    const comision = paso.tipo === 'comision' || paso.tipo === 'adelanto_comision';
    return <><h2 style={{ color: 'var(--lnk)' }}>¿Seguro que le pagás a {e.nombre}?</h2>
      <div className="vto vue"><span>{NOMBRE[paso.tipo]} (Gs.)</span><b>{gs(paso.monto)}</b></div>
      <div className="rz">
        <div className="par">Sale de <b>{paso.caja ? `Caja N° ${paso.caja.id} (${paso.caja.cajero})` : 'Por fuera de la caja'}</b></div>
        {paso.detalle && <div className="par">Detalle <b>{paso.detalle}</b></div>}
        {paso.tipo === 'adelanto_comision' && e.saldo - paso.monto < 0 &&
          <div className="par">Queda en contra <b className="neg">{gs(paso.monto - Math.max(e.saldo, 0))}</b></div>}
      </div>
      <p className="mut">Aparece en Gastos en el momento{comision ? '. No se resta otra vez: la comisión ya salió de la ganancia de cada venta.' : '.'}</p>
      <div className="err" role="alert">{er}</div>
      <div className="pie">
        <button className="b" disabled={ocupado} onClick={() => ir({ k: 'form', tipos: paso.tipos })}>No, volver</button>
        <button className="b g" data-af="" disabled={ocupado} onClick={() => void pagar()}>{ocupado ? 'Pagando…' : 'Sí, pagar'} <kbd>Enter</kbd></button>
      </div></>;
  }

  // Formulario: se valida todo antes de preguntar
  const caja = cajas.find(c => c.id === cajaId) ?? null;
  const seguir = (ev: FormEvent) => {
    ev.preventDefault();
    const m = nu(monto), d = detalle.trim();
    if (!m) return setEr('Escribí el monto.');
    if (m > TOPE) return setEr('El monto es demasiado grande. Revisalo.');
    if (tipo === 'comision' && m > e.saldo) return setEr(e.saldo > 0 ? `Se le deben ${gs(e.saldo)}. Para darle más, usá «Adelantar».` : 'No se le debe comisión. Para darle dinero, usá «Adelantar».');
    if (tipo === 'otro' && !d) return setEr('Escribí qué le pagás.');
    if (d.length > 120) return setEr('El detalle es muy largo: hasta 120 letras.');
    if (cajaId !== null && !caja) return setEr('Esa caja ya se cerró. Elegí otra o pagá por fuera de la caja.');
    if (caja && m > caja.efectivo) return setEr(`En la Caja N° ${caja.id} hay ${gs(caja.efectivo)} en efectivo. No alcanza.`);
    ir({ k: 'confirmar', tipo, monto: m, caja, detalle: d, tipos: paso.tipos });
  };
  const titulo = paso.tipos.length > 1 ? `Pago a ${e.nombre}` : `${NOMBRE[paso.tipos[0]]} para ${e.nombre}`;
  return <form onSubmit={seguir}>
    <h2>{titulo}</h2>
    {paso.tipos.length > 1 && <>
      <label htmlFor="pt">Qué le pagás</label>
      <select id="pt" value={tipo} onChange={x => { setTipo(x.target.value as TipoPago); setEr(''); }}>
        {paso.tipos.map(t => <option key={t} value={t}>{NOMBRE[t]}</option>)}
      </select></>}
    <label htmlFor="pm">Monto (Gs.)</label>
    <input id="pm" className="num gs" inputMode="numeric" autoComplete="off" data-af="" value={monto}
      onChange={x => { setMonto(enGs(x.target.value)); setEr(''); }} />
    {e.rol === 'vendedor' && (tipo === 'comision' || tipo === 'adelanto_comision') &&
      <p className="mut" style={{ margin: '6px 0 0' }}>{e.saldo >= 0 ? `Se le deben ${gs(e.saldo)}.` : `Ya tiene ${gs(-e.saldo)} en contra.`}</p>}
    <label>¿De dónde sale el dinero?</label>
    <div className="rz" style={{ marginTop: 0 }}>
      <label className="ck"><input type="radio" name="de" checked={cajaId === null} onChange={() => { setCajaId(null); setEr(''); }} />
        <span>Por fuera de la caja<small className="mut" style={{ display: 'block', fontWeight: 400 }}>Transferencia o efectivo que no está en una caja</small></span></label>
      {cajas.map(c => (
        <label key={c.id} className="ck"><input type="radio" name="de" checked={cajaId === c.id} onChange={() => { setCajaId(c.id); setEr(''); }} />
          <span>Caja N° {c.id} · {c.cajero}<small className="mut" style={{ display: 'block', fontWeight: 400 }}>Hay {gs(c.efectivo)} en efectivo</small></span></label>
      ))}
    </div>
    <label htmlFor="pd">Detalle {tipo === 'otro' ? '' : '(si querés)'}</label>
    <input id="pd" maxLength={120} autoComplete="off" value={detalle} placeholder={tipo === 'otro' ? 'Ej.: aguinaldo, viático' : ''}
      onChange={x => { setDetalle(x.target.value); setEr(''); }} />
    <div className="err" role="alert">{er}</div>
    <div className="pie"><button type="button" className="b" onClick={cerrar}>Cancelar</button><button className="b p">Seguir</button></div>
  </form>;
}
