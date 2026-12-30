// Pantalla de ingreso. No está en el prototipo: sigue el estilo de "Caja en pausa"
// (caja-13-pausa.png): logo CyS, usuario, contraseña y un botón.
import { useState, type FormEvent } from 'react';
import { datos, type Cuenta } from '../datos';
import { mensaje } from '../errores';

export function Ingreso({ alEntrar }: { alEntrar: (c: Cuenta) => void }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const usuario = String(f.get('usuario') ?? '').trim(), clave = String(f.get('clave') ?? '');
    if (!usuario || !clave) return setError('Escribí tu usuario y tu contraseña.');
    setEnviando(true);
    try { alEntrar(await datos.entrar(usuario, clave)); }
    catch (x) { setError(mensaje(x)); setEnviando(false); }
  }

  return (
    <div className="ingreso">
      <form className="card" onSubmit={entrar} onInput={() => setError('')} noValidate>
        <div className="logo"><i>CyS</i><span>Distribuidora</span></div>
        <label htmlFor="us">Usuario</label>
        <input id="us" name="usuario" autoComplete="username" autoCapitalize="none" autoFocus />
        <label htmlFor="co">Contraseña</label>
        <input id="co" name="clave" type="password" autoComplete="current-password" />
        <div className="err" role="alert">{error}</div>
        <button className="b g" style={{ width: '100%' }} disabled={enviando}>Entrar</button>
      </form>
    </div>
  );
}
