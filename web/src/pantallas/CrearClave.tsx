// Primera vez con la contraseña provisoria: el sistema pide crear la propia antes de seguir.
// Usa el mismo diseño que el ingreso.
import { useState, type FormEvent } from 'react';
import { datos, type Cuenta } from '../datos';
import { mensaje } from '../errores';

export function CrearClave({ cuenta, provisoria, listo, salir }: { cuenta: Cuenta; provisoria: string; listo: () => void; salir: () => void }) {
  const [actual, setActual] = useState(provisoria);
  const [nueva, setNueva] = useState('');
  const [otra, setOtra] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!actual) return setEr('Escribí la contraseña provisoria.');
    if (nueva.length < 8) return setEr('Usá 8 letras o números, o más.');
    if (nueva === actual) return setEr('La nueva tiene que ser distinta de la provisoria.');
    if (nueva !== otra) return setEr('Las dos contraseñas nuevas no son iguales.');
    setEnviando(true);
    try { await datos.cambiarMiClave(actual, nueva); listo(); }
    catch (x) { setEr(mensaje(x)); setEnviando(false); }
  }

  return (
    <div className="ingreso ing-solo">
      <div className="ing-lado">
        <form className="ing-form" onSubmit={guardar} onInput={() => setEr('')} noValidate>
          <h2>Creá tu contraseña</h2>
          <p className="mut">Hola, {cuenta.nombre}. Entraste con una contraseña provisoria: elegí la tuya para seguir.</p>
          {!provisoria && <>
            <label htmlFor="cp0">Contraseña provisoria</label>
            <div className="ing-campo"><input id="cp0" type="password" autoComplete="current-password" style={{ paddingLeft: 14 }} value={actual} onChange={e => setActual(e.target.value)} /></div>
          </>}
          <label htmlFor="cp1">Contraseña nueva</label>
          <div className="ing-campo"><input id="cp1" type="password" autoComplete="new-password" autoFocus style={{ paddingLeft: 14 }} value={nueva} onChange={e => setNueva(e.target.value)} /></div>
          <p className="mut" style={{ margin: '6px 0 0', fontSize: 13.5 }}>8 letras o números, o más.</p>
          <label htmlFor="cp2">Repetila</label>
          <div className="ing-campo"><input id="cp2" type="password" autoComplete="new-password" style={{ paddingLeft: 14 }} value={otra} onChange={e => setOtra(e.target.value)} /></div>
          <div className="err" role="alert">{er}</div>
          <button className="b p ing-btn" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar y entrar'}</button>
          <button type="button" className="lk3" style={{ display: 'block', margin: '14px auto 0', minHeight: 40 }} onClick={salir}>Salir</button>
        </form>
      </div>
    </div>
  );
}

/** Se abrió el enlace del correo: crear una contraseña nueva sin la anterior. */
export function ClaveConEnlace({ listo }: { listo: () => void }) {
  const [nueva, setNueva] = useState('');
  const [otra, setOtra] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [hecho, setHecho] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (nueva.length < 8) return setEr('Usá 8 letras o números, o más.');
    if (nueva !== otra) return setEr('Las dos contraseñas nuevas no son iguales.');
    setEnviando(true);
    try { await datos.claveConEnlace(nueva); setHecho(true); }
    catch (x) { setEr(mensaje(x)); setEnviando(false); }
  }

  return (
    <div className="ingreso ing-solo">
      <div className="ing-lado">
        {hecho ? (
          <div className="ing-form">
            <h2>Contraseña cambiada</h2>
            <p className="mut">Ya podés entrar con tu contraseña nueva. Se cerraron las sesiones que tenías abiertas en otros equipos.</p>
            <button type="button" className="b p ing-btn" onClick={listo} autoFocus>Ir a iniciar sesión</button>
          </div>
        ) : (
          <form className="ing-form" onSubmit={guardar} onInput={() => setEr('')} noValidate>
            <h2>Creá tu contraseña nueva</h2>
            <p className="mut">Elegí una contraseña nueva para tu cuenta.</p>
            <label htmlFor="cp1">Contraseña nueva</label>
            <div className="ing-campo"><input id="cp1" type="password" autoComplete="new-password" autoFocus style={{ paddingLeft: 14 }} value={nueva} onChange={e => setNueva(e.target.value)} /></div>
            <p className="mut" style={{ margin: '6px 0 0', fontSize: 13.5 }}>8 letras o números, o más.</p>
            <label htmlFor="cp2">Repetila</label>
            <div className="ing-campo"><input id="cp2" type="password" autoComplete="new-password" style={{ paddingLeft: 14 }} value={otra} onChange={e => setOtra(e.target.value)} /></div>
            <div className="err" role="alert">{er}</div>
            <button className="b p ing-btn" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" className="lk3" style={{ display: 'block', margin: '14px auto 0', minHeight: 40 }} onClick={listo}>Volver a iniciar sesión</button>
          </form>
        )}
      </div>
    </div>
  );
}
