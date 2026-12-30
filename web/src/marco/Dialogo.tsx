// Ventana modal: la misma <dialog> del prototipo.
// fijo: no se cierra con Esc (la caja en pausa). clave: cambia cuando cambia el contenido.
import { useEffect, useRef, type ReactNode } from 'react';

export function Dialogo({ abierto, alCerrar, clase, fijo, clave, children }: {
  abierto: boolean; alCerrar: () => void; clase?: string; fijo?: boolean; clave?: string; children: ReactNode;
}) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = d.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);
  // cada contenido nuevo pone el foco en su [data-af] (el autofocus del prototipo), como abre()
  useEffect(() => {
    const el = d.current;
    if (!abierto || !el) return;
    el.querySelector<HTMLElement>('[data-af]')?.focus({ preventScroll: true });
    el.scrollTop = 0;
  }, [abierto, clave]);
  return (
    <dialog ref={d} className={clase ?? ''} onClose={() => { if (abierto) alCerrar(); }}
      onCancel={e => { if (fijo) e.preventDefault(); }}>
      {abierto && children}
    </dialog>
  );
}
