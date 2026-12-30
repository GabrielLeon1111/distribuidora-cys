import { useEffect, useState } from 'react';
import type { Vista } from './menu';

/** true si la pantalla mide más que `px` (igual que W() y W2() del prototipo). */
export function useAncho(px: number) {
  const q = `(min-width: ${px + 1}px)`;
  const [si, setSi] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q), f = () => setSi(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [q]);
  return si;
}

/** Pantalla actual en la dirección (#/caja), para que recargar no te saque de donde estabas. */
export function useVista(): [Vista | null, (v: Vista) => void] {
  const lee = () => (location.hash.replace(/^#\/?/, '') || null) as Vista | null;
  const [v, setV] = useState(lee);
  useEffect(() => {
    const f = () => setV(lee());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return [v, (n: Vista) => { location.hash = '/' + n; }];
}

/** Modo oscuro (de entrada) o claro, guardado en el equipo. */
export function useTema(): [boolean, () => void] {
  const [oscuro, setOscuro] = useState(() => document.documentElement.dataset.tema !== 'light');
  return [oscuro, () => {
    const t = oscuro ? 'light' : 'dark';
    try { localStorage.setItem('cys-modo', t); } catch { /* sin almacenamiento */ }
    document.documentElement.dataset.tema = t;
    setOscuro(!oscuro);
  }];
}
