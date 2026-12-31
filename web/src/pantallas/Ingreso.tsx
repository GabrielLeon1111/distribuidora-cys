// Pantalla de ingreso: a la izquierda la marca, a la derecha usuario y contraseña.
// En el celular queda solo el formulario con el logo arriba.
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { datos, type Cuenta } from '../datos';
import { mensaje } from '../errores';

const OJO = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
const OJO_NO = '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';
const PUNTOS: [string, string, string][] = [
  ['<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>', 'Caja y cobros', 'Ventas, retiros y cierre del día.'],
  ['<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/>', 'Stock e inventario', 'Compras, formas de venta y lo que falta reponer.'],
  ['<path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6"/>', 'Resumen del negocio', 'Cuánto se vendió y cuánto quedó de verdad.'],
];
const Ico = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />;

export function Ingreso({ alEntrar }: { alEntrar: (c: Cuenta) => void }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [mayus, setMayus] = useState(false);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const usuario = String(f.get('usuario') ?? '').trim(), clave = String(f.get('clave') ?? '');
    if (!usuario || !clave) return setError('Escribí tu usuario y tu contraseña.');
    setEnviando(true);
    try { alEntrar(await datos.entrar(usuario, clave)); }
    catch (x) { setError(mensaje(x)); setEnviando(false); }
  }
  const tecla = (e: KeyboardEvent<HTMLInputElement>) => setMayus(e.getModifierState('CapsLock'));

  return (
    <div className="ingreso">
      <section className="ing-marca" aria-hidden="true">
        <div className="logo"><i>CyS</i><span>Distribuidora</span></div>
        <div className="ing-txt">
          <h1>Todo el negocio en un solo lugar.</h1>
          <ul>{PUNTOS.map(([d, t, x]) => <li key={t}><span><Ico d={d} /></span><div><b>{t}</b><small>{x}</small></div></li>)}</ul>
        </div>
        <small className="ing-pie">© {new Date().getFullYear()} Distribuidora CyS</small>
      </section>

      <div className="ing-lado">
        <form className="ing-form" onSubmit={entrar} onInput={() => setError('')} noValidate>
          <div className="logo ing-movil"><i>CyS</i><span>Distribuidora</span></div>
          <h2>Iniciar sesión</h2>
          <p className="mut">Entrá con el usuario y la contraseña que te dio el administrador.</p>

          <label htmlFor="us">Usuario</label>
          <div className="ing-campo">
            <Ico d='<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>' />
            <input id="us" name="usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus aria-invalid={!!error} />
          </div>

          <label htmlFor="co">Contraseña</label>
          <div className="ing-campo">
            <Ico d='<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>' />
            <input id="co" name="clave" type={ver ? 'text' : 'password'} autoComplete="current-password" onKeyUp={tecla} onKeyDown={tecla} aria-invalid={!!error} />
            <button type="button" className="ing-ojo" aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={ver} onClick={() => setVer(!ver)}>
              <Ico d={ver ? OJO_NO : OJO} />
            </button>
          </div>
          {mayus && <p className="ing-may">Las mayúsculas están activadas.</p>}

          <div className="err" role="alert">{error}</div>
          <button className="b p ing-btn" disabled={enviando}>{enviando ? <><i className="ing-gira" aria-hidden="true" />Entrando…</> : 'Entrar'}</button>
        </form>
      </div>
    </div>
  );
}
