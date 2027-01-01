// Badge: el número rojo de lo que espera (pedidos nuevos sin revisar, por facturar, por cobrar, avisos).
// Cuando el número sube, late una vez para que se note lo nuevo.
import { useEffect, useRef, useState } from 'react';

export function Badge({ n, titulo }: { n: number; titulo?: string }) {
  const antes = useRef(n);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (n > antes.current) { setLate(true); const t = setTimeout(() => setLate(false), 900); antes.current = n; return () => clearTimeout(t); }
    antes.current = n;
  }, [n]);
  if (!n) return null;
  return <i className={'badge' + (late ? ' late' : '')} aria-label={titulo ?? `${n} para revisar`}>{n > 99 ? '99+' : n}</i>;
}
