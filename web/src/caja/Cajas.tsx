// Cierres de caja (administrador), igual a cajas() y cajaV() del prototipo:
// todos o solo los que tuvieron diferencia, la caja abierta ahora y el detalle de cada cierre.
import { useEffect, useState, type ReactNode } from 'react';
import { datos, type CierreCaja } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';
import { useAncho } from '../marco/usos';
import { gs } from './util';
import { atras, Eti, Fila, HOY, may, Nada, Tabla, type Tono } from '../gestion/comun';

const fdia = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
const hDia = (f: string) => f === HOY() ? 'Hoy' : f === atras(1) ? 'Ayer'
  : may(fdia(f).toLocaleDateString('es-PY', { weekday: innerWidth < 560 ? 'short' : 'long', day: 'numeric' }));
const dif = (c: CierreCaja) => (c.contado ?? 0) - c.esperado;
const difT = (d: number) => (d ? `${d < 0 ? 'Falta' : 'Sobra'} ${gs(Math.abs(d))}` : 'Justo');
const difG = (d: number): Tono => [difT(d), d < 0 ? 4 : d ? 3 : 2];
const Par = ({ t, v, b }: { t: ReactNode; v: ReactNode; b?: boolean }) =>
  <div className="par" style={b ? { fontWeight: 700 } : undefined}><span>{t}</span><b>{v}</b></div>;

export function Cajas() {
  const [L, setL] = useState<CierreCaja[] | null>(null);
  const [cf, setCf] = useState(false);
  const [cn, setCn] = useState(12);
  const [ver, setVer] = useState<CierreCaja | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);
  const cargar = () => datos.cierresDeCaja().then(setL, e => setError(mensaje(e)));
  useEffect(() => { void cargar(); }, []);
  if (!L) return error ? <div className="err" role="alert">{error}</div> : null;

  const abiertas = L.filter(c => c.contado === null), cerradas = L.filter(c => c.contado !== null);
  const L0 = cerradas.filter(c => !cf || dif(c));
  const nDif = cerradas.filter(c => dif(c)).length;
  const fil = (k: boolean) => { setCf(k); setCn(12); };
  const filtros = <>
    <button className={`b ${cf ? '' : 'on'}`} onClick={() => fil(false)}>Todos</button>
    <button className={`b ${cf ? 'on' : ''}`} onClick={() => fil(true)}>Con diferencia ({nDif})</button>
  </>;
  const mas = L0.length > cn && <button className="lk3" style={{ display: 'block', margin: '4px auto', minHeight: 44 }} onClick={() => setCn(cn + 20)}>Ver más</button>;
  const fecha = (c: CierreCaja, mes: 'short' | 'long') => hDia(c.dia) + (c.dia < atras(1) ? ' de ' + fdia(c.dia).toLocaleDateString('es-PY', { month: mes }) : '');

  return <>
    {ancho ? (
      <div className="card">
        <div className="fil">{filtros}{abiertas.length > 0 && <button className="b dere" onClick={() => setVer(abiertas[0])}>Ver la caja abierta ahora</button>}</div>
        {L0.length ? <Tabla cols={['Día', 'Caja', 'Cajero', '>Empezó con', '>Ventas', '>Cobros', '>Retiros', '>Tenía que haber', '>Contó', 'Resultado']}
          filas={L0.slice(0, cn).map(c => ({ k: c.numero, al: () => setVer(c), c: [fecha(c, 'short'), 'N° ' + c.numero, c.cajero, gs(c.inicial), gs(c.ventas), gs(c.cobros),
            c.retiros.length ? '−' + gs(c.retiros.reduce((t, r) => t + r.monto, 0)) : '—', gs(c.esperado), <b>{gs(c.contado!)}</b>, <Eti t={difG(dif(c))} />] }))} />
          : <Nada>No hay cierres.</Nada>}
        {mas}
      </div>
    ) : (
      <div className="card" style={{ maxWidth: 720, width: '100%', margin: '0 auto' }}>
        <div className="fil">{filtros}</div>
        <div className="hl">
          {abiertas.map(c => <Fila key={'a' + c.numero} al={() => setVer(c)} t="Abierta ahora" m={`Caja N° ${c.numero} · ${c.cajero}`} v={gs(c.esperado)} />)}
          {L0.slice(0, cn).map(c => <Fila key={c.numero} al={() => setVer(c)} t={fecha(c, innerWidth < 560 ? 'short' : 'long')} m={`Caja N° ${c.numero} · ${c.cajero}`}
            v={gs(c.contado!)} tg={difG(dif(c))} />)}
          {!abiertas.length && !L0.length && <p className="mut" style={{ padding: 12 }}>No hay cierres.</p>}
          {mas}
        </div>
      </div>
    )}
    <Dialogo abierto={!!ver} alCerrar={() => setVer(null)} clave={String(ver?.numero)}>
      {ver && <CajaV c={ver} cerrar={() => setVer(null)} revisar={async () => { await datos.revisarCaja(ver.numero); setVer(null); await cargar(); }} />}
    </Dialogo>
  </>;
}

function CajaV({ c, cerrar, revisar }: { c: CierreCaja; cerrar: () => void; revisar: () => Promise<void> }) {
  const [er, setEr] = useState('');
  const x = c.contado, d = x === null ? 0 : dif(c);
  const P = (t: string, v: number) => (v ? <Par key={t} t={t} v={(v < 0 ? '−' : '') + gs(Math.abs(v))} /> : null);
  const pm = c.porMetodo;
  return <>
    <h2>{x !== null ? 'Caja N° ' + c.numero : 'Caja abierta ahora'}</h2>
    <p className="mut">{c.cajero} · {c.desde}{c.hasta ? ' a ' + c.hasta.split(', ').pop() : ''}</p>
    {x !== null && <div className={`vto ${d < 0 ? 'mal' : d ? 'med' : ''}`}>{d ? d < 0 ? 'Falta dinero' : 'Sobra dinero' : 'Cerró justo'}<b>{d ? gs(Math.abs(d)) + ' Gs.' : '✓'}</b></div>}
    <div className="rz">
      <Par t="Empezó con" v={gs(c.inicial)} />
      {P('Ventas en efectivo', c.ventas)}{P('Cobros de vendedores', c.cobros)}
      {c.retiros.map((r, i) => <div key={i}>{P('Salió: ' + r.motivo, -r.monto)}</div>)}
      <div className="par" style={{ fontWeight: 700, borderTop: '1px dashed var(--bor)', marginTop: 4, paddingTop: 8 }}>
        <span>{x !== null ? 'Tenía que haber' : 'Tiene que haber'}</span><b>{gs(c.esperado)}</b></div>
      {x !== null && <Par t="Contó" v={gs(x)} />}
    </div>
    {(pm.transferencia || pm.debito || pm.credito) ? <div className="rz">{P('Transferencia', pm.transferencia)}{P('Tarjeta de débito', pm.debito)}{P('Tarjeta de crédito', pm.credito)}</div> : null}
    {c.anuladas.length > 0 && <div className="rz">{c.anuladas.map(v => <Par key={v.numero} t={`Anuló ${v.numero.slice(-7)}: ${v.motivo}`} v={gs(v.monto)} />)}</div>}
    <div className="err" role="alert">{er}</div>
    <div className="pie">
      {d !== 0 && !c.revisada && <button className="b" onClick={() => revisar().catch(e => setEr(mensaje(e)))}>Ya lo revisé</button>}
      <button className="b p" data-af="" onClick={cerrar}>Listo</button>
    </div>
  </>;
}
