// Modal: todas las ventanas emergentes de la web pasan por acá (la <dialog> nativa del prototipo).
// · Bloquea lo de atrás (foco, lectores de pantalla y scroll) mientras está abierta.
// · Se cierra con Esc o tocando afuera, salvo fijo (la caja en pausa).
// · clave: cambia cuando cambia el contenido (vuelve el foco a su [data-af]).
import { useEffect, useRef, type ReactNode } from 'react';

export function Modal({ abierto, alCerrar, clase, fijo, clave, children }: {
  abierto: boolean; alCerrar: () => void; clase?: string; fijo?: boolean; clave?: string; children: ReactNode;
}) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = d.current;
    if (!el) return;
    if (abierto && !el.open) { el.showModal(); document.documentElement.classList.add('con-modal'); }
    if (!abierto && el.open) el.close();
    return () => { if (!document.querySelector('dialog.modal[open]')) document.documentElement.classList.remove('con-modal'); };
  }, [abierto]);
  // cada contenido nuevo pone el foco en su [data-af] (el autofocus del prototipo)
  useEffect(() => {
    const el = d.current;
    if (!abierto || !el) return;
    el.querySelector<HTMLElement>('[data-af]')?.focus({ preventScroll: true });
    el.scrollTop = 0;
  }, [abierto, clave]);
  return (
    <dialog ref={d} className={'modal' + (clase ? ' ' + clase : '')} aria-modal="true"
      onClose={() => { if (!document.querySelector('dialog.modal[open]')) document.documentElement.classList.remove('con-modal'); if (abierto) alCerrar(); }}
      onCancel={e => { if (fijo) e.preventDefault(); }}
      onMouseDown={e => { if (!fijo && e.target === e.currentTarget && fuera(e.currentTarget, e.clientX, e.clientY)) e.currentTarget.close(); }}>
      {abierto && children}
    </dialog>
  );
}

/** Tocó el fondo oscuro (afuera del cuadro), no un espacio vacío de adentro. */
const fuera = (el: HTMLElement, x: number, y: number) => {
  const r = el.getBoundingClientRect();
  return x < r.left || x > r.right || y < r.top || y > r.bottom;
};
