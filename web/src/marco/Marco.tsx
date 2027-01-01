// Marco de la web: menú lateral (arriba o abajo en pantallas chicas), título y contenido.
// Copia la estructura de draw() del prototipo para que se vea igual.
import { useEffect, useState, type ReactNode } from 'react';
import type { Contadores, Cuenta } from '../datos';
import { Modal } from './Modal';
import { Badge } from './Badge';
import { GRUPOS, ICONOS, LUNA, MENU, ROL_CORTO, SOL, esGrupo, type Grupo, type Vista } from './menu';
import { useAncho, useTema } from './usos';

const Icono = ({ k }: { k: string }) =>
  ICONOS[k] ? <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONOS[k] }} /> : null;

export function Marco({ cuenta, vista, irA, titulo, chip, contadores, alSalir, children }: {
  cuenta: Cuenta;
  vista: Vista | null;
  irA: (v: Vista) => void;
  titulo: string;
  chip?: { texto: string; ok: boolean };
  contadores: Contadores | null;
  alSalir: () => void;
  children: ReactNode;
}) {
  const [oscuro, cambiarTema] = useTema();
  const ancho = useAncho(1080);                     // W2() del prototipo
  const [abiertos, setAbiertos] = useState<Partial<Record<Grupo, boolean>>>({});
  const [lista, setLista] = useState<Grupo | null>(null);
  const [salir, setSalir] = useState(false);
  const adm = cuenta.rol === 'administrador';

  useEffect(() => {
    document.body.className = adm ? 'esadm' : cuenta.rol === 'cajero' && vista === 'caja' ? 'encaja' : '';
    return () => { document.body.className = ''; };
  }, [adm, cuenta.rol, vista]);

  const grupo = (k: Grupo) => (ancho ? setAbiertos(a => ({ ...a, [k]: !a[k] })) : setLista(k));

  return (
    <div id="app">
      <aside>
        <div className="logo"><i>CyS</i><span>Distribuidora</span></div>
        <nav id="nav">
          {MENU[cuenta.rol].map(o => {
            if (esGrupo(o.k)) {
              const k = o.k, abierto = !!abiertos[k] && ancho;
              return [
                <button key={k} className={'grp' + (GRUPOS[k].some(([v]) => v === vista) ? ' den' : '')}
                  aria-expanded={!!abiertos[k]} onClick={() => grupo(k)}><Icono k={k} />{o.n}</button>,
                ...(abierto ? GRUPOS[k].map(([v, n]) =>
                  <button key={v} className={'subn' + (vista === v ? ' on' : '')} onClick={() => irA(v)}>{n}</button>) : []),
              ];
            }
            const v = o.k as Vista, c = o.c && contadores ? contadores[o.c] : 0;
            return <button key={v} className={vista === v ? 'on' : ''} onClick={() => irA(v)}>
              {adm && <Icono k={v} />}{o.n}<Badge n={c} titulo={o.c === 'nuevos' ? `${c} pedidos nuevos sin revisar` : undefined} />
            </button>;
          })}
        </nav>
        <button className="tema" id="tema" role="switch" aria-checked={oscuro} aria-label="Modo oscuro" onClick={cambiarTema}>
          <span>Modo oscuro</span>
          <i className="sw" aria-hidden="true"><b><svg viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: oscuro ? LUNA : SOL }} /></b></i>
        </button>
        <div className="me">
          <button className="cuenta" onClick={() => setSalir(true)} aria-label={`${cuenta.nombre}, cerrar sesión`}>
            {cuenta.nombre === ROL_CORTO[cuenta.rol] ? cuenta.nombre : `${cuenta.nombre} · ${ROL_CORTO[cuenta.rol]}`}
          </button>
        </div>
      </aside>
      <div>
        <header>
          <h1 id="tit">{titulo}</h1>
          {chip && <span id="chip" className={chip.ok ? 'ok' : 'no'}>{chip.texto}</span>}
        </header>
        <main id="v">{children}</main>
      </div>

      <Modal abierto={!!lista} alCerrar={() => setLista(null)}>
        {lista && <>
          <h2>{lista === 'ges' ? 'Gestión' : 'Seguridad'}</h2>
          <div className="hl" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {GRUPOS[lista].map(([v, n]) =>
              <button key={v} className="hf av" onClick={() => { setLista(null); irA(v); }}><span>{n}</span></button>)}
          </div>
          <div className="pie"><button className="b p" data-af="" onClick={() => setLista(null)}>Listo</button></div>
        </>}
      </Modal>

      <Modal abierto={salir} alCerrar={() => setSalir(false)}>
        <h2>¿Cerrar sesión?</h2>
        <p>Para volver a entrar vas a necesitar tu usuario y contraseña.</p>
        <div className="pie">
          <button className="b" onClick={() => setSalir(false)}>Cancelar</button>
          <button className="b r" data-af="" onClick={() => { setSalir(false); alSalir(); }}>Salir</button>
        </div>
      </Modal>
    </div>
  );
}
