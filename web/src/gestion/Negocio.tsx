// Datos del negocio (administrador): lo que sale arriba de cada hoja impresa.
// Igual al prototipo: el formulario a la izquierda y "Así sale impreso" a la derecha.
import { useEffect, useState, type FormEvent } from 'react';
import { datos } from '../datos';
import { mensaje } from '../errores';
import { Dialogo } from '../marco/Dialogo';

type Campos = { nombre: string; ruc: string; direccion: string; telefono: string };
const CAMPOS: [keyof Campos, string, string][] = [['nombre', 'Nombre del negocio', 'q1'], ['ruc', 'RUC', 'q2'], ['direccion', 'Dirección', 'q3'], ['telefono', 'Teléfono', 'q4']];

export function Negocio() {
  const [v, setV] = useState<Campos | null>(null);
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    datos.negocio().then(n => setV({ nombre: n.nombre, ruc: n.ruc ?? '', direccion: n.direccion ?? '', telefono: n.telefono ?? '' }),
      e => setEr(mensaje(e)));
  }, []);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!v) return;
    if (!v.nombre.trim()) return setEr('Falta el nombre del negocio.');
    setEnviando(true); setEr('');
    try { await datos.guardarNegocio(v); setOk(true); }
    catch (x) { setEr(mensaje(x)); }
    finally { setEnviando(false); }
  }

  if (!v) return er ? <div className="card"><p className="err" role="alert">{er}</p></div> : null;
  const n = { nombre: v.nombre.trim(), ruc: v.ruc.trim(), direccion: v.direccion.trim(), telefono: v.telefono.trim() };
  return (
    <>
      <div className="g2">
        <div className="card">
          <h2 className="ta">Datos</h2>
          <form className="f2" onSubmit={guardar} noValidate>
            {CAMPOS.map(([k, t, id]) => (
              <div key={k}>
                <label htmlFor={id}>{t}</label>
                <input id={id} maxLength={80} autoComplete="off" value={v[k]} onChange={e => { setV({ ...v, [k]: e.target.value }); setEr(''); }} />
              </div>
            ))}
            <div className="w">
              <div className="err" id="er" role="alert">{er}</div>
              <button className="b p" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </form>
        </div>
        <div className="card">
          <h2 className="ta">Así sale impreso</h2>
          <div className="hoja" style={{ margin: 0 }}>
            <b>{n.nombre}</b>
            {n.ruc && <><br /><small>RUC {n.ruc}</small></>}
            {n.direccion && <><br /><small>{n.direccion}</small></>}
            {n.telefono && <><br /><small>Tel. {n.telefono}</small></>}
            <div className="par" style={{ marginTop: 12 }}>
              <span><b>Juan Ramírez</b><br />Despensa San Juan<br />RUC o CI 4521367-0</span>
              <span style={{ textAlign: 'right' }}>Pedido N° 1041<br />001-001-0001210</span>
            </div>
            <table style={{ marginTop: 10 }}>
              <tbody>
                <tr><td>Arroz tipo 1 · 5 kg</td><td className="n">6</td><td className="n">231.000</td></tr>
                <tr><td>Gaseosa cola · 2 L</td><td className="n">12</td><td className="n">150.000</td></tr>
                <tr><td><b>Total a cobrar</b></td><td></td><td className="n"><b>381.000</b></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <Dialogo abierto={ok} alCerrar={() => setOk(false)}>
        <h2>Guardado</h2><p>Ya sale así en las hojas impresas.</p>
        <div className="pie"><button className="b p" data-af="" onClick={() => setOk(false)}>Entendido</button></div>
      </Dialogo>
    </>
  );
}
