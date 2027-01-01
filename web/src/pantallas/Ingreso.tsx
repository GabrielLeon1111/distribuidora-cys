// Pantalla de ingreso: a la izquierda un dibujo (camión de reparto e íconos), a la derecha usuario y contraseña.
// En el celular queda solo el formulario con el logo arriba.
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { datos, type Cuenta } from '../datos';
import { mensaje } from '../errores';

const OJO = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
const OJO_NO = '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';
// Íconos que flotan alrededor del camión: [ícono, color (paleta de los gráficos), posición x %, y %, tamaño px, demora s]
const FLOTAN: [string, number, number, number, number, number][] = [
  ['<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.1L21 7H6"/>', 1, 8, 10, 74, 0],
  ['<path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"/><path d="M8 12h8"/>', 2, 72, 4, 64, 1.2],
  ['<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.6"/>', 3, 86, 34, 58, .6],
  ['<path d="M6 8h12l-1 13H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', 4, 0, 28, 60, 1.8],
  ['<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', 5, 40, 0, 56, 2.4],
  ['<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/>', 8, 84, 86, 52, .3],
  ['<path d="M4 20l5-5M14 4l6 6-8 8-6-6z"/><path d="M11 7l6 6"/>', 7, 16, 82, 54, 1.5],
  ['<path d="M12 3c2 3 5 5.5 5 9.5a5 5 0 0 1-10 0C7 8.5 10 6 12 3z"/>', 6, 50, 88, 50, 2.1],
];

// Camión de reparto con cajas, dibujado a mano (sin imágenes de afuera).
function Escena() {
  return (
    <svg className="ing-escena" viewBox="0 0 480 300" aria-hidden="true">
      <ellipse cx="250" cy="262" rx="215" ry="14" fill="#000" opacity=".35" />
      {/* cajas apiladas */}
      <g>
        <rect x="18" y="182" width="78" height="72" rx="6" fill="#c98a4b" /><rect x="18" y="182" width="78" height="14" rx="6" fill="#dba266" />
        <rect x="51" y="182" width="12" height="72" fill="#e9c08f" opacity=".7" />
        <rect x="30" y="122" width="62" height="60" rx="6" fill="#d39653" /><rect x="30" y="122" width="62" height="12" rx="6" fill="#e3ad72" />
        <rect x="56" y="122" width="10" height="60" fill="#efc997" opacity=".7" />
        <rect x="98" y="214" width="46" height="40" rx="5" fill="#b87a3e" /><rect x="116" y="214" width="9" height="40" fill="#e0b27e" opacity=".6" />
      </g>
      {/* caja de carga */}
      <rect x="150" y="96" width="200" height="140" rx="12" fill="#2f6fd6" />
      <rect x="150" y="96" width="200" height="22" rx="12" fill="#4a86e8" />
      <rect x="150" y="206" width="200" height="12" fill="#2559b5" />
      <text x="250" y="178" textAnchor="middle" fill="#fff" fontSize="40" fontWeight="700" letterSpacing="-1.5" fontFamily="IBM Plex Sans,system-ui,sans-serif">CyS</text>
      {/* cabina */}
      <path d="M350 130h52c6 0 11 3 14 8l30 44c2 3 3 6 3 10v36a8 8 0 0 1-8 8h-91z" fill="#1f4fa8" />
      <path d="M364 142h36c4 0 7 2 9 5l22 35h-67z" fill="#a9c8ff" />
      <path d="M364 142h14l-8 40h-6z" fill="#fff" opacity=".35" />
      <rect x="432" y="206" width="16" height="9" rx="3" fill="#ffd36b" />
      <rect x="350" y="214" width="98" height="10" fill="#183f87" />
      {/* ruedas */}
      {[205, 300, 400].map(x => <g key={x}><circle cx={x} cy="240" r="24" fill="#14161c" /><circle cx={x} cy="240" r="10" fill="#c9d2e3" /><circle cx={x} cy="240" r="4" fill="#14161c" /></g>)}
      {/* líneas de velocidad */}
      <g stroke="#a3bdf5" strokeWidth="4" strokeLinecap="round" opacity=".55"><path d="M108 140h28M96 160h36M116 180h18" /></g>
    </svg>
  );
}

const Ico = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />;

export function Ingreso({ alEntrar }: { alEntrar: (c: Cuenta, clave: string) => void }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [mayus, setMayus] = useState(false);
  const [olvido, setOlvido] = useState(false);
  const [usuario, setUsuario] = useState('');   // el de la cuenta que recién cambió la contraseña

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const usuario = String(f.get('usuario') ?? '').trim(), clave = String(f.get('clave') ?? '');
    if (!usuario || !clave) return setError('Escribí tu usuario y tu contraseña.');
    setEnviando(true);
    try { alEntrar(await datos.entrar(usuario, clave), clave); }
    catch (x) { setError(mensaje(x)); setEnviando(false); }
  }
  const tecla = (e: KeyboardEvent<HTMLInputElement>) => setMayus(e.getModifierState('CapsLock'));

  return (
    <div className="ingreso">
      <section className="ing-marca" aria-hidden="true">
        <div className="logo"><i>CyS</i><span>Distribuidora</span></div>
        <div className="ing-arte">
          {FLOTAN.map(([d, c, x, y, t, dem], k) => (
            <span key={k} className="ing-ico" style={{ left: `${x}%`, top: `${y}%`, width: t, height: t, background: `var(--c${c})`, animationDelay: `${dem}s` }}><Ico d={d} /></span>
          ))}
          <Escena />
        </div>
        <span />
      </section>

      <div className="ing-lado">
        {olvido ? <Olvido volver={u => { setOlvido(false); setError(''); if (u) setUsuario(u); }} /> :
        <form key={usuario} className="ing-form" onSubmit={entrar} onInput={() => setError('')} noValidate>
          <h2>Iniciar sesión</h2>
          <p className="mut">Entrá con el usuario y la contraseña que te dio el administrador.</p>

          <label htmlFor="us">Usuario</label>
          <div className="ing-campo">
            <Ico d='<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>' />
            <input id="us" name="usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus={!usuario} defaultValue={usuario} aria-invalid={!!error} />
          </div>

          <label htmlFor="co">Contraseña</label>
          <div className="ing-campo">
            <Ico d='<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>' />
            <input id="co" name="clave" autoFocus={!!usuario} type={ver ? 'text' : 'password'} autoComplete="current-password" onKeyUp={tecla} onKeyDown={tecla} aria-invalid={!!error} />
            <button type="button" className="ing-ojo" aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={ver} onClick={() => setVer(!ver)}>
              <Ico d={ver ? OJO_NO : OJO} />
            </button>
          </div>
          {mayus && <p className="ing-may">Las mayúsculas están activadas.</p>}

          <div className="err" role="alert">{error}</div>
          <button className="b p ing-btn" disabled={enviando}>{enviando ? <><i className="ing-gira" aria-hidden="true" />Entrando…</> : 'Entrar'}</button>
          <button type="button" className="lk3 ing-olv" onClick={() => setOlvido(true)}>¿Olvidaste tu contraseña?</button>
        </form>}
      </div>
    </div>
  );
}

const OK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
const RELOJ = '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>';
const CANDADO = '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>';

/** ¿Olvidaste tu contraseña?: usuario o correo → código de 6 letras y números que vence en 5 minutos →
 *  se verifica → recién entonces la contraseña nueva. Responde igual exista o no la cuenta. */
function Olvido({ volver }: { volver: (usuario?: string) => void }) {
  const [paso, setPaso] = useState<'pedir' | 'codigo' | 'nueva' | 'listo'>('pedir');
  const [dato, setDato] = useState('');
  const [codigo, setCodigo] = useState('');
  const [n1, setN1] = useState('');
  const [n2, setN2] = useState('');
  const [ver, setVer] = useState(false);
  const [vence, setVence] = useState(0);
  const [prueba, setPrueba] = useState<string | undefined>();
  const [ahora, setAhora] = useState(Date.now());
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (paso !== 'codigo' && paso !== 'nueva') return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [paso]);
  const falta = Math.max(0, Math.ceil((vence - ahora) / 1000)), vencio = falta === 0;

  async function hacer(f: () => Promise<void>) {
    setEnviando(true); setEr('');
    try { await f(); } catch (x) { setEr(mensaje(x)); return x; } finally { setEnviando(false); }
  }
  async function pedir(e?: FormEvent) {
    e?.preventDefault();
    if (!dato.trim()) return setEr('Escribí tu usuario o tu correo.');
    await hacer(async () => {
      const r = await datos.recuperarClave(dato);
      setVence(Date.parse(r.vence)); setAhora(Date.now()); setPrueba(r.codigoDePrueba); setCodigo(''); setPaso('codigo');
    });
  }
  async function verificar(e: FormEvent) {
    e.preventDefault();
    if (codigo.length !== 6) return setEr('El código tiene 6 letras y números.');
    if (vencio) return setEr('El código venció. Pedí uno nuevo.');
    const x = await hacer(async () => { await datos.verificarCodigo(dato, codigo); setPaso('nueva'); });
    if (x && (x as { codigo?: string }).codigo !== 'CODIGO_INCORRECTO') setCodigo('');
  }
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (n1.length < 8) return setEr('Usá 8 letras o números, o más.');
    if (n1 !== n2) return setEr('Las dos contraseñas no son iguales.');
    const x = await hacer(async () => { await datos.cambiarClaveConCodigo(dato, codigo, n1); setPaso('listo'); });
    const c = (x as { codigo?: string } | undefined)?.codigo ?? '';
    if (c.startsWith('CODIGO')) { setPaso('codigo'); setCodigo(''); }   // venció mientras escribía
  }

  const reloj = <p className={`ing-vence ${vencio ? 'no' : ''}`}><Ico d={RELOJ} />{vencio ? 'El código venció' : `Vence en ${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, '0')}`}</p>;
  const boton = (t: string, tc: string) => <button className="b p ing-btn" disabled={enviando}>{enviando ? <><i className="ing-gira" aria-hidden="true" />{tc}</> : t}</button>;
  const clave = (id: string, t: string, v: string, set: (v: string) => void, foco?: boolean) => <>
    <label htmlFor={id}>{t}</label>
    <div className="ing-campo">
      <Ico d={CANDADO} />
      <input id={id} name={id} type={ver ? 'text' : 'password'} autoComplete="new-password" autoFocus={foco} value={v} onChange={e => set(e.target.value)} aria-invalid={!!er} style={{ paddingRight: 48 }} />
      <button type="button" className="ing-ojo" aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={ver} onClick={() => setVer(!ver)}><Ico d={ver ? OJO_NO : OJO} /></button>
    </div>
  </>;

  if (paso === 'listo') return (
    <div className="ing-form">
      <span className="ing-ok"><Ico d={OK} /></span>
      <h2>Listo</h2>
      <p className="mut">Ya podés entrar con tu contraseña nueva. Se cerraron las sesiones que tenías abiertas en otros equipos.</p>
      <button type="button" className="b p ing-btn" onClick={() => volver(dato.trim())} autoFocus>Iniciar sesión</button>
    </div>
  );
  if (paso === 'nueva') return (
    <form className="ing-form" onSubmit={guardar} onInput={() => setEr('')} noValidate>
      <p className="ing-bien"><Ico d={OK} />Código correcto</p>
      <h2>Contraseña nueva</h2>
      <p className="mut">Elegí una contraseña de 8 letras o números, o más.</p>
      {reloj}
      {clave('n1', 'Contraseña nueva', n1, setN1, true)}
      {clave('n2', 'Repetí la contraseña', n2, setN2)}
      <div className="err" role="alert">{er}</div>
      {boton('Guardar la contraseña', 'Guardando…')}
      <button type="button" className="lk3 ing-olv" onClick={() => volver()}>Volver a iniciar sesión</button>
    </form>
  );
  if (paso === 'codigo') return (
    <form className="ing-form" onSubmit={verificar} onInput={() => setEr('')} noValidate>
      <h2>Revisá tu correo</h2>
      <p className="mut">Si la cuenta tiene un correo cargado, te llegó un código de 6 letras y números. Si no tiene correo, pedile al administrador una contraseña nueva.</p>
      {reloj}
      {prueba && <p className="ing-prueba">Datos de prueba: no se manda ningún correo. El código es <b>{prueba}</b>.</p>}
      <label htmlFor="cod">Código</label>
      <input id="cod" className="ing-cod" maxLength={6} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} autoFocus placeholder="······"
        value={codigo} onChange={e => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} aria-invalid={!!er} />
      <div className="err" role="alert">{er}</div>
      {boton('Verificar código', 'Verificando…')}
      <p className="ing-otro"><button type="button" className="lk3" disabled={enviando} onClick={() => void pedir()}>Mandar otro código</button> · <button type="button" className="lk3" onClick={() => volver()}>Volver</button></p>
    </form>
  );
  return (
    <form className="ing-form" onSubmit={pedir} onInput={() => setEr('')} noValidate>
      <h2>¿Olvidaste tu contraseña?</h2>
      <p className="mut">Escribí tu usuario o tu correo. Te mandamos un código para crear una nueva.</p>
      <label htmlFor="ol">Usuario o correo</label>
      <div className="ing-campo">
        <Ico d='<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>' />
        <input id="ol" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus value={dato} onChange={e => setDato(e.target.value)} aria-invalid={!!er} />
      </div>
      <div className="err" role="alert">{er}</div>
      {boton('Mandar el código', 'Mandando…')}
      <button type="button" className="lk3 ing-olv" onClick={() => volver()}>Volver a iniciar sesión</button>
    </form>
  );
}
