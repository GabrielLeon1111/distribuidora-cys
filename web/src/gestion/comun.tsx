// Piezas de las pantallas de Gestión, iguales a las del prototipo: tabla(), fila(), nada(), eti(), tarjA() y pie().
import type { ReactNode } from 'react';

/** Etiqueta de color: [texto, tono 0 a 4] (eti del prototipo). */
export type Tono = [string, number];
export const Eti = ({ t }: { t: Tono | null | undefined }) => (t ? <span className={`tg t${t[1]}`}>{t[0]}</span> : null);

export const Nada = ({ children }: { children: ReactNode }) => <p className="mut" style={{ padding: '14px 8px' }}>{children}</p>;

/** Tabla para pantalla ancha. Columnas con '>' adelante: números, a la derecha. La primera celda abre la fila. */
/** Fila de la tabla, o el título de un grupo (dd: el día). */
export type FilaT = { k: string | number; al?: () => void; c: ReactNode[] } | { k: string | number; dd: ReactNode };
export function Tabla({ cols, filas }: { cols: string[]; filas: FilaT[] }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="inv tl">
        <thead><tr>{cols.map((c, i) => <th key={i} className={c[0] === '>' ? 'n' : undefined}>{c.replace('>', '')}</th>)}</tr></thead>
        <tbody>
          {filas.map(f => 'dd' in f ? <tr key={f.k} className="dd"><td colSpan={cols.length}>{f.dd}</td></tr> : (
            <tr key={f.k} data-a={f.al ? '' : undefined} onClick={f.al ? e => { if (!(e.target as HTMLElement).closest('button')) f.al!(); } : undefined}>
              {f.c.map((v, i) => (
                <td key={i} className={cols[i][0] === '>' ? 'n' : undefined}>
                  {i === 0 && f.al ? <button className="nm" onClick={f.al}>{v}</button> : v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Fila de lista para el celular (fila del prototipo). */
export function Fila({ al, t, m, v, tg }: { al: () => void; t: ReactNode; m?: ReactNode; v?: ReactNode; tg?: Tono | null }) {
  return (
    <button className="hf" onClick={al}>
      <span>{t}{m ? <small>{m}</small> : null}</span>
      {tg ? <i className={`tg t${tg[1]}`}>{tg[0]}</i> : null}
      {v === undefined || v === '' ? null : <b>{v}</b>}
    </button>
  );
}

export const TarjA = ({ t, children }: { t: ReactNode; children: ReactNode }) => (
  <div className="card"><h2 className="ta">{t}</h2><div className="hl" style={{ margin: '0 -8px' }}>{children}</div></div>
);

/** Error y botones del pie de un formulario: Cancelar y el principal (pie del prototipo). */
export function Pie({ er, texto, clase, cancelar, enviando, antes }: {
  er: string; texto: string; clase: 'p' | 'r' | 'g'; cancelar: () => void; enviando?: boolean; antes?: ReactNode;
}) {
  return (
    <>
      <div className="err" id="er" role="alert">{er}</div>
      <div className="pie">
        {antes}
        <button type="button" className="b" onClick={cancelar}>Cancelar</button>
        <button className={`b ${clase}`} disabled={enviando}>{texto}</button>
      </div>
    </>
  );
}

/** "Tu contraseña de administrador" (pideC del prototipo, sin la nota de prueba). */
export const PideClave = ({ valor, cambiar }: { valor: string; cambiar: (v: string) => void }) => (
  <>
    <label htmlFor="gp1">Tu contraseña de administrador</label>
    <input id="gp1" type="password" autoComplete="current-password" value={valor} onChange={e => cambiar(e.target.value)} />
  </>
);

export const may = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const HOY = () => iso(new Date());
export const atras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const fdia = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
/** hoy, ayer o "3 de mayo" (fcor del prototipo). */
export const fcor = (f: string) => (f === HOY() ? 'hoy' : f === atras(1) ? 'ayer' : fdia(f).toLocaleDateString('es-PY', { day: 'numeric', month: 'long' }));
/** "Mayo 2026" (mesN del prototipo). */
export const mesN = (k: string) => may(fdia(k + '-15').toLocaleDateString('es-PY', { month: 'long' })) + ' ' + k.slice(0, 4);
export const mesK = (k: string, n: number) => iso(new Date(+k.slice(0, 4), +k.slice(5, 7) - 1 + n, 1)).slice(0, 7);
export const finDeMes = (k: string) => iso(new Date(+k.slice(0, 4), +k.slice(5, 7), 0));
