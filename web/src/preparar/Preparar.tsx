// Módulo 3 · Preparar pedidos (preparador).
// Copia prep(), plin(), plis(), tablaP() y sus ventanas del prototipo (diseno/index.html).
// Cada marca se guarda sola: primero se ve en pantalla y después la confirma el servidor (preparar_linea).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { datos, type Cuenta, type LineaPedido, type MotivoFalta, type PedidoPrep, type Producto } from '../datos';
import { mensaje } from '../errores';
import { Modal } from '../marco/Modal';
import { VistaImpresion, type Hoja } from '../marco/Imprimir';
import { foto } from '../caja/fotos';
import { gs, norm, plu } from '../caja/util';

type Tag = 'Sin empezar' | 'En preparación' | 'Completo' | 'Parcial' | 'No cumplido';
const COL: Record<Tag, number> = { 'Sin empezar': 0, 'En preparación': 1, Completo: 2, Parcial: 3, 'No cumplido': 4 };
const MF: [MotivoFalta, string][] = [['no_hay', 'No hay'], ['no_llego', 'No llegó'], ['danado', 'Está dañado'], ['otro', 'Otro motivo']];
const nomMotivo = (m: MotivoFalta | null) => MF.find(x => x[0] === m)?.[1] ?? 'No hay';

const confirmado = (p: PedidoPrep) => p.estado === 'preparado' || p.estado === 'no_cumplido';
const res = (p: PedidoPrep): Tag => p.items.every(l => l.preparada === l.cantidad) ? 'Completo' : p.items.some(l => (l.preparada ?? 0) > 0) ? 'Parcial' : 'No cumplido';
const est = (p: PedidoPrep): Tag => confirmado(p) ? res(p) : p.items.some(l => l.preparada !== null) ? 'En preparación' : 'Sin empezar';
const TagP = ({ t }: { t: Tag }) => <span className={`tg t${COL[t]}`}>{t}</span>;
const cuan = (l: LineaPedido, q: number) => l.forma ? `${q} ${plu(l.forma, q)}` : q;
const Sub = ({ l }: { l: LineaPedido }) => <>
  {l.forma && <small style={{ display: 'block' }}>{l.forma} de {l.unidades}</small>}
  {l.detalle && <small style={{ display: 'block', color: 'var(--ink)' }}>Detalle: {l.detalle}</small>}
</>;
const Foto = ({ codigo, nombre, f }: { codigo: string; nombre: string; f: string | null }) =>
  <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: foto({ c: codigo, n: nombre, foto: f }) }} />;
const Par = ({ t, v, c }: { t: ReactNode; v: ReactNode; c?: string }) =>
  <div className="par" style={c ? { fontWeight: 700, fontSize: 17 } : undefined}><span>{t}</span><b className={c || ''}>{v}</b></div>;
/** Hoja para imprimir: sin precios; si ya se confirmó y salió algo, lo que se juntó. */
const hojaDe = (x: PedidoPrep): Hoja => {
  const salio = confirmado(x) && x.items.some(l => (l.preparada ?? 0) > 0);
  return { numero: x.numero, cliente: x.cliente, vendedor: x.vendedor, cuando: x.hora, nota: x.nota,
  lineas: x.items.filter(l => !salio || (l.preparada ?? 0) > 0)
    .map(l => ({ cantidad: salio ? l.preparada ?? 0 : l.cantidad, forma: l.forma, unidades: l.unidades, producto: l.producto, codigo: l.codigo, detalle: l.detalle })) };
};
const Vacio = ({ t }: { t: string }) => <div className="vac" style={{ border: 0 }}><b>{t}</b></div>;

type Filtro = 'todos' | 'juntar' | 'listos' | 'faltan';
const FIL: [Filtro, string][] = [['todos', 'Todos'], ['juntar', 'Por juntar'], ['listos', 'Listos'], ['faltan', 'Con faltante']];
const enFiltro = (l: LineaPedido, f: Filtro) => f === 'todos' || (f === 'juntar' ? l.preparada === null : f === 'listos' ? l.preparada === l.cantidad : l.preparada !== null && l.preparada < l.cantidad);
type Dlg = { k: 'aviso'; t: string; x: ReactNode } | { k: 'hoja'; id: string | null } | { k: 'conf' } | { k: 'ver'; pid: number };

export function Preparar({ cuenta, alCambiar }: { cuenta: Cuenta; alCambiar: () => void }) {
  const [peds, setPeds] = useState<PedidoPrep[] | null>(null);
  const [prods, setProds] = useState<Producto[]>([]);
  const [pid, setPid] = useState<string | null>(null);
  const [pq, setPq] = useState('');
  const [gq, setGq] = useState('');
  const [pfil, setPfil] = useState<Filtro>('todos');
  const [pcat, setPcat] = useState('');
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const ref = useRef<PedidoPrep[]>([]);
  const cola = useRef<Promise<unknown>>(Promise.resolve());
  const pendientes = useRef(0);

  const poner = (l: PedidoPrep[]) => { ref.current = l; setPeds(l); };
  const cargar = async () => { poner(await datos.pedidosParaPreparar()); setProds(await datos.productos()); alCambiar(); };
  useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const aviso = (t: string, x: ReactNode) => setDlg({ k: 'aviso', t, x });
  const elP = () => ref.current.find(p => p.id === pid);
  const porP = () => ref.current.filter(p => !confirmado(p));
  const ajeno = (p: PedidoPrep) => p.estado === 'preparando' && p.preparadorId !== null && p.preparadorId !== cuenta.id && cuenta.rol !== 'administrador';

  /** Guarda varias líneas de un pedido. Lo muestra enseguida y lo manda en orden al servidor. */
  const guardar = (pedidoId: string, cambios: { l: LineaPedido; q: number | null; mo: MotivoFalta | null }[]) => {
    if (!cambios.length) return;
    const antes = ref.current.find(p => p.id === pedidoId)!, empezado = antes.estado === 'preparando' && antes.preparadorId === cuenta.id;
    const menos = new Map<number, number>();
    for (const c of cambios) menos.set(c.l.productoId, (menos.get(c.l.productoId) ?? 0) + ((c.q ?? 0) - (c.l.preparada ?? 0)) * c.l.unidades);
    poner(ref.current.map(p => ({
      ...p,
      ...(p.id === pedidoId && p.preparadorId === null ? { estado: 'preparando' as const, preparadorId: cuenta.id, preparador: cuenta.nombre } : {}),
      items: p.items.map(l => {
        const c = p.id === pedidoId ? cambios.find(x => x.l.id === l.id) : undefined;
        const libre = l.libre - (menos.get(l.productoId) ?? 0);
        return c ? { ...l, libre, preparada: c.q, motivo: c.q !== null && c.q < l.cantidad ? c.mo : null } : { ...l, libre };
      }),
    })));
    pendientes.current++;
    cola.current = cola.current.then(async () => {
      try {
        if (!empezado) await datos.empezarPedido(pedidoId);
        for (const c of cambios) await datos.prepararLinea(c.l.id, c.q, c.q !== null && c.q < c.l.cantidad ? c.mo : null);
      } catch (e) {
        aviso('No se guardó', mensaje(e));
      } finally {
        if (--pendientes.current === 0) await cargar();
      }
    });
  };

  const pon = (i: number, v: number) => {
    const p = elP()!, l = p.items[i], max = Math.min(l.cantidad, (l.preparada ?? 0) + Math.max(0, Math.floor(l.libre / l.unidades)));
    const pide = v;
    v = Math.max(0, Math.min(v, max));
    guardar(p.id, [{ l, q: v, mo: l.motivo ?? 'no_hay' }]);
    if (pide > max && max < l.cantidad) aviso('No alcanza el stock', `Según el sistema solo hay ${max} de ${l.producto} para este pedido.`);
  };
  const pfin = () => { if (!pq) return; setPq(''); setTimeout(() => document.getElementById('pbus')?.focus({ preventScroll: true })); };
  const ptodo = () => {
    const p = elP()!, f: string[] = [], libre = new Map<number, number>(), cambios: { l: LineaPedido; q: number; mo: MotivoFalta }[] = [];
    for (const l of p.items) {
      if (l.preparada !== null) continue;
      const L = libre.get(l.productoId) ?? l.libre, q = Math.min(l.cantidad, Math.max(0, Math.floor(L / l.unidades)));
      libre.set(l.productoId, L - q * l.unidades);
      cambios.push({ l, q, mo: 'no_hay' });
      if (q < l.cantidad) f.push(`${l.producto}: hay ${q} de ${l.cantidad}`);
    }
    setPq('');
    guardar(p.id, cambios);
    if (f.length) aviso('Falta stock de algunos', f.map((t, i) => <span key={i}>{i > 0 && <br />}{t}</span>));
  };
  const gno = (productoId: number, nombre: string) => {
    let n = 0;
    for (const p of porP()) {
      if (ajeno(p)) continue;
      const c = p.items.filter(l => l.productoId === productoId && l.preparada === null).map(l => ({ l, q: 0, mo: 'no_hay' as MotivoFalta }));
      n += c.length;
      guardar(p.id, c);
    }
    setGq('');
    aviso('Marcado como que no hay', `${nombre}, en ${n} pedido${n === 1 ? '' : 's'}. No se va a facturar.`);
  };
  const confsi = async () => {
    const id = pid!;
    setDlg(null);
    await cola.current;
    try { await datos.confirmarPedido(id); setPid(null); } catch (e) { aviso('No se confirmó', mensaje(e)); }
    await cargar();
  };
  const reabrir = async () => {
    await cola.current;
    try { await datos.devolverAPreparacion(pid!); } catch (e) { aviso('No se pudo', mensaje(e)); }
    await cargar();
  };

  if (!peds) return null;
  const p = peds.find(x => x.id === pid);
  const pendientesP = peds.filter(x => !confirmado(x)), confirmados = peds.filter(confirmado);
  const barras = (id: number) => prods.find(x => x.id === id)?.barras ?? '';
  const abrir = (id: string | null) => { setPid(id); setPq(''); setPfil('todos'); setPcat(''); };
  const catDe = (id: number) => prods.find(x => x.id === id)?.categoria ?? '';

  const Item = ({ x }: { x: PedidoPrep }) =>
    <button className={`pd ${x.id === pid ? 'on' : ''}`} onClick={() => abrir(x.id)}>
      <b>{x.cliente}</b><small style={{ display: 'block', color: 'var(--ink)' }}>Vendedor: <b>{x.vendedor}</b></small>
      <span><small>Pedido N° {x.numero}</small><TagP t={est(x)} /></span>
    </button>;
  const Grupo = ({ t, l }: { t: string; l: PedidoPrep[] }) => l.length ? <><h3>{t} ({l.length})</h3>{l.map(x => <Item key={x.id} x={x} />)}</> : null;
  const Mini = ({ l }: { l: LineaPedido }) =>
    <button type="button" className="mini" aria-label={`Ver ${l.producto} en grande`} onClick={() => setDlg({ k: 'ver', pid: l.productoId })}>
      <Foto codigo={l.codigo} nombre={l.producto} f={l.foto} /></button>;

  // ---- lista de la izquierda: pedidos, o lo que se busca en todos ----
  const plis = () => {
    const f = norm(gq).trim();
    if (!f) return <><Grupo t="Por preparar" l={pendientesP} /><Grupo t="Confirmados" l={confirmados} /></>;
    const lineas = pendientesP.flatMap(x => x.items.map(l => ({ p: x, l })));
    const cs = [...new Set(lineas.map(x => x.l.productoId))].map(id => lineas.find(x => x.l.productoId === id)!.l)
      .filter(a => norm(a.codigo + ' ' + a.producto + ' ' + barras(a.productoId)).includes(f));
    if (!cs.length) return <p className="mut" style={{ padding: '10px 4px' }}>Nadie pidió ese producto.</p>;
    return cs.map(a => {
      const L = lineas.filter(x => x.l.productoId === a.productoId), n = L.filter(x => x.l.preparada === null && !ajeno(x.p)).length;
      return <div key={a.productoId} className="pd"><div className="pf"><Mini l={a} /><div><b>{a.producto}</b>
        <small style={{ display: 'block' }}>Pidieron {L.reduce((t, x) => t + x.l.cantidad * x.l.unidades, 0)} · {a.libre} libres</small></div></div>
        {L.map(x => <button key={x.l.id} className="lk" onClick={() => abrir(x.p.id)}><span>{x.p.cliente}</span>
          <b>{x.l.preparada === null ? cuan(x.l, x.l.cantidad) : <>{x.l.preparada} de {cuan(x.l, x.l.cantidad)}</>}</b></button>)}
        {n ? <button className="b" style={{ width: '100%', marginTop: 8 }} onClick={() => gno(a.productoId, a.producto)}>No hay para {n === 1 ? 'este pedido' : `los ${n} pedidos`}</button>
          : <small style={{ display: 'block', marginTop: 6 }}>Ya está revisado en todos.</small>}
      </div>;
    });
  };

  // ---- líneas del pedido abierto ----
  const plin = (x: PedidoPrep) => {
    const f = norm(pq).trim();
    const l = x.items.map((l, i) => {
      if (f && !norm(l.codigo + ' ' + l.producto + ' ' + barras(l.productoId)).includes(f)) return null;
      if (!enFiltro(l, pfil) || (pcat && catDe(l.productoId) !== pcat)) return null;
      const listo = l.preparada === l.cantidad;
      const t: [string, number] = l.preparada === null ? ['Sin revisar', 0] : l.preparada === l.cantidad ? ['Completo', 2]
        : l.preparada ? ['Faltan ' + (l.cantidad - l.preparada), 3] : [nomMotivo(l.motivo), 4];
      return <div key={l.id} className="li">
        <div className="pf">
          <button type="button" className={`chk ${listo ? 'on' : ''}`} role="checkbox" aria-checked={listo} aria-label={`${l.producto}: ya lo tengo`}
            onClick={() => listo ? guardar(x.id, [{ l, q: null, mo: null }]) : (pon(i, l.cantidad), pfin())} />
          <Mini l={l} /><div><b>{l.producto}</b><small>{l.codigo}</small>{l.detalle && <small style={{ color: 'var(--ink)' }}>Detalle: {l.detalle}</small>}</div></div>
        <div className="pi"><small>Pidió</small><b>{cuan(l, l.cantidad)}</b>{l.forma && <small>de {l.unidades}</small>}</div>
        <div className="stp">
          <button className="b" aria-label="Restar uno" onClick={() => pon(i, (l.preparada ?? 0) - 1)}>−</button>
          <input key={l.id + '|' + l.preparada} data-p={i} inputMode="numeric" autoComplete="off" aria-label={`Preparado de ${l.producto}`} defaultValue={l.preparada ?? ''}
            onInput={e => { const t = e.currentTarget; t.value = t.value.replace(/\D/g, '').slice(0, 4); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={e => {
              const v = e.currentTarget.value.trim();
              if (v === String(l.preparada ?? '')) return;
              if (v === '') guardar(x.id, [{ l, q: null, mo: null }]); else pon(i, +v);
            }} />
          <button className="b" aria-label="Sumar uno" onClick={() => pon(i, (l.preparada ?? 0) + 1)}>+</button>
          <button className="b" onClick={() => { pon(i, l.cantidad); pfin(); }}>Todo</button>
          <button className="b" onClick={() => { pon(i, 0); pfin(); }}>No hay</button>
        </div>
        <span className={`tg t${t[1]}`}>{t[0]}</span>
        {l.preparada !== null && l.preparada < l.cantidad && <div className="mof"><label htmlFor={'mo' + i}>¿Por qué falta?</label>
          <select id={'mo' + i} value={l.motivo ?? 'no_hay'} onChange={e => guardar(x.id, [{ l, q: l.preparada, mo: e.target.value as MotivoFalta }])}>
            {MF.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>}
      </div>;
    }).filter(Boolean);
    return l.length ? l : <p className="mut" style={{ padding: '14px 0' }}>{f ? 'Este pedido no tiene ese producto.'
      : pfil === 'juntar' && !pcat ? 'Ya revisaste todo. Falta confirmar el pedido.' : 'No hay productos con ese filtro.'}</p>;
  };

  const cab = (x: PedidoPrep) => <>
    <button className="b vol" style={{ marginBottom: 12 }} onClick={() => abrir(null)}>Volver a la lista</button>
    <div className="row cab"><div><h2>{x.cliente}</h2><p style={{ margin: '2px 0' }}>Vendedor: <b>{x.vendedor}</b></p>
      <small>Pedido N° {x.numero} · {x.hora}</small>{x.nota && <p style={{ marginTop: 4 }}>Nota: {x.nota}</p>}</div><TagP t={est(x)} /></div>
  </>;

  let det: ReactNode = <Vacio t="Elegí un pedido de la lista" />;
  if (p && !confirmado(p)) {
    const n = p.items.filter(l => l.preparada !== null).length, F = p.items.length - n;
    const cats = [...new Set(p.items.map(l => catDe(l.productoId)).filter(Boolean))].sort();
    det = <>{cab(p)}
      <div className="row" style={{ marginBottom: 10 }}>
        <input id="pbus" placeholder="Buscar el producto que falta" aria-label="Buscar en este pedido" autoComplete="off" value={pq}
          onChange={e => setPq(e.target.value)} style={{ flex: '1 1 220px', width: 'auto' }} />
        <button className="b" onClick={() => setDlg({ k: 'hoja', id: p.id })}>Hoja para juntar</button>
      </div>
      <div className="avz" role="progressbar" aria-label="Revisados" aria-valuemin={0} aria-valuemax={p.items.length} aria-valuenow={n}>
        <i style={{ width: `${p.items.length ? n / p.items.length * 100 : 0}%` }} /></div>
      <div className="fil pfil">
        {FIL.map(([k, t]) => <button key={k} className={`b ${pfil === k ? 'on' : ''}`} aria-pressed={pfil === k} onClick={() => setPfil(k)}>
          {t} <small>{p.items.filter(l => enFiltro(l, k)).length}</small></button>)}
        {cats.length > 1 && <select aria-label="Categoría" value={pcat} onChange={e => setPcat(e.target.value)}>
          <option value="">Todas las categorías</option>{cats.map(c => <option key={c}>{c}</option>)}</select>}
      </div>
      <div id="pl">{plin(p)}</div>
      <div className="row" style={{ borderTop: '1px solid var(--lin2)', paddingTop: 14 }}>
        <small style={{ flex: '1 1 200px' }}>{n} de {p.items.length} revisados. Se guarda solo.</small>
        {F > 0 && <button className="b" onClick={ptodo}>{n ? 'Lo demás está completo' : 'Está todo completo'}</button>}
        <button className="b g" disabled={F > 0} onClick={() => setDlg({ k: 'conf' })}>Confirmar pedido</button>
      </div></>;
  } else if (p) {
    det = <>{cab(p)}
      <table><thead><tr><th>Artículo</th><th className="n">Pidió</th><th className="n">Va</th><th className="n">Falta</th><th className="n cod">Precio</th><th className="n">Subtotal</th></tr></thead>
        <tbody>{p.items.map(l => { const va = l.preparada ?? 0, falta = l.cantidad - va; return <tr key={l.id}>
          <td>{l.producto}<Sub l={l} /></td><td className="n">{l.cantidad}</td><td className="n"><b>{va}</b></td>
          <td className="n" style={falta > 0 ? { color: 'var(--neg)', fontWeight: 700 } : undefined}>{falta || '—'}</td>
          <td className="n cod">{gs(l.precio)}</td><td className="n">{gs(l.precio * va)}</td></tr>; })}</tbody></table>
      <div className="pie"><button className="b" onClick={() => setDlg({ k: 'hoja', id: p.id })}>Imprimir</button><button className="b" onClick={reabrir}>Volver a preparar</button></div></>;
  }

  return <>
    <div className={`ped ${p ? 'con' : ''}`}>
      <div className="card lst">
        <input id="gbus" placeholder="Buscar producto en todos" aria-label="Buscar producto en todos los pedidos" autoComplete="off" value={gq} onChange={e => setGq(e.target.value)} />
        <button className="b" style={{ width: '100%', marginTop: 8 }} disabled={!pendientesP.length} onClick={() => setDlg({ k: 'hoja', id: null })}>Hoja para juntar todos</button>
        <div id="gl" style={{ marginTop: 8 }}>{peds.length ? plis() : <Vacio t="No hay pedidos" />}</div>
      </div>
      <div className="card det">{det}</div>
    </div>
    <Modal abierto={!!dlg} alCerrar={() => setDlg(null)} clase={dlg?.k === 'ver' ? 'ancho' : ''} clave={dlg ? dlg.k + ('t' in dlg ? dlg.t : '') : ''}>
      {dlg && <Ventana dlg={dlg} p={p} porP={pendientesP} todos={peds} prods={prods} cerrar={() => setDlg(null)} confsi={confsi} />}
    </Modal>
  </>;
}

function Ventana({ dlg, p, porP, todos, prods, cerrar, confsi }: {
  dlg: Dlg; p: PedidoPrep | undefined; porP: PedidoPrep[]; todos: PedidoPrep[]; prods: Producto[]; cerrar: () => void; confsi: () => void;
}) {
  switch (dlg.k) {
    case 'aviso':
      return <><h2>{dlg.t}</h2><p>{dlg.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>;
    case 'hoja':
      return <VistaImpresion titulo={dlg.id ? 'Hoja para juntar' : 'Hoja para juntar todos'} cerrar={cerrar}
        hojas={(dlg.id ? todos.filter(x => x.id === dlg.id) : porP).map(hojaDe)} />;
    case 'conf': {
      if (!p) return null;
      const R = res(p);
      return <><h2>¿Confirmar el pedido?</h2><p>{p.cliente} queda como <TagP t={R} /></p>
        <p className="mut" style={{ marginTop: 10 }}>{R === 'No cumplido' ? 'No se preparó nada, así que no se factura.' : 'Pasa al cajero para facturar.'}</p>
        <div className="pie"><button className="b" onClick={cerrar}>Seguir preparando</button><button className="b g" data-af="" onClick={confsi}>Confirmar</button></div></>;
    }
    case 'ver': {
      const a = prods.find(x => x.id === dlg.pid);
      if (!a) return <div className="pie"><button className="b p" data-af="" onClick={cerrar}>Cerrar</button></div>;
      const may = (t: string) => t[0].toUpperCase() + t.slice(1);
      return <><div className="vg"><div className="fo"><Foto codigo={a.codigo} nombre={a.nombre} f={a.foto} /></div><div><h2>{a.nombre}</h2>
        <p className="mut">{a.codigo} · {a.categoria}{a.marca ? ' · ' + a.marca : ''}</p>
        <div className="rz"><Par t={a.formas.length ? 'Precio por ' + (a.unidad || 'unidad') : 'Precio'} v={gs(a.precio) + ' Gs.'} c="pos2" />
          {a.formas.map(f => <Par key={f.id} t={`${may(f.nombre)} de ${f.unidades}`} v={gs(f.precio) + ' Gs.'} c="pos2" />)}
          <Par t="Disponible para vender" v={a.libre} /><Par t="IVA" v={a.iva + '%'} /></div></div></div>
        <div className="pie"><button className="b p" data-af="" onClick={cerrar}>Cerrar</button></div></>;
    }
  }
}
