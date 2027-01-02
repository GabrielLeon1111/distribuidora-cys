// Factura electrónica (administrador): cómo van los documentos en la DNIT, qué hacer con lo rechazado,
// los datos que pide SIFEN del negocio, el timbrado electrónico y la inutilización de números (db/13, docs/SIFEN.md).
// El certificado y el código de seguridad (CSC) no se cargan acá: van en los secretos de la Edge Function.
import { useEffect, useState, type FormEvent } from 'react';
import { datos, type DatosSifen, type DocSifenAdm, type EstadoSifen, type ResumenSifen, type TimbradoE } from '../datos';
import { mensaje } from '../errores';
import { Modal } from '../marco/Modal';
import { useAncho } from '../marco/usos';
import { VistaKude, cdcLegible } from '../marco/Kude';
import { gs } from '../caja/util';
import { Eti, Fila, Nada, Pie, Tabla, fcor, may, type Tono } from './comun';

const ESTADO: Record<EstadoSifen, Tono> = {
  por_firmar: ['Por firmar', 0], firmado: ['Por mandar', 0], enviado: ['En la DNIT', 1], aprobado: ['Aprobado', 2], rechazado: ['Rechazado', 4],
  por_cancelar: ['Cancelando', 3], cancelado: ['Cancelado', 0], por_inutilizar: ['Inutilizando', 3], inutilizado: ['Inutilizado', 0],
};
const AMBIENTE = { apagado: 'Apagada', prueba: 'Pruebas (sin valor fiscal)', produccion: 'Producción' } as const;
const FILTROS: [EstadoSifen | null, string][] = [[null, 'Para revisar'], ['rechazado', 'Rechazados'], ['aprobado', 'Aprobados']];
const doc = (d: DocSifenAdm) => `${d.tipo === 5 ? 'Nota de crédito' : 'Factura'} ${d.numero}`;

type Dlg = { k: 'ver'; id: number } | { k: 'corregir'; id: number } | { k: 'kude'; facturaId: string } | { k: 'datos' } | { k: 'timbrado' } | { k: 'inutilizar' } | { k: 'ok'; t: string; x: string };

export function Sifen() {
  const [res, setRes] = useState<ResumenSifen | null>(null);
  const [lista, setLista] = useState<DocSifenAdm[] | null>(null);
  const [tims, setTims] = useState<TimbradoE[]>([]);
  const [filtro, setFiltro] = useState<EstadoSifen | null>(null);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [error, setError] = useState('');
  const ancho = useAncho(820);

  const cargar = async (f = filtro) => {
    try {
      const [r, l, t] = await Promise.all([datos.sifenResumen(), datos.sifenLista(f), datos.timbrados()]);
      setRes(r); setLista(l); setTims(t); setError('');
    } catch (e) { setError(mensaje(e)); }
  };
  useEffect(() => { void cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cerrar = () => setDlg(null);
  const listo = async (t: string, x: string) => { setDlg({ k: 'ok', t, x }); await cargar(); };

  if (!lista) return error ? <div className="card"><p className="err" role="alert">{error}</p></div> : null;
  const elec = tims.find(t => t.electronico && t.activo);
  const d = dlg && 'id' in dlg ? lista.find(x => x.id === dlg.id) : undefined;

  return (
    <>
      <div className="res2">
        <div className="card">
          <h2 className="ta">Estado</h2>
          <dl className="rcu">
            <dt>Factura electrónica</dt><dd><b>{AMBIENTE[res?.ambiente ?? 'apagado']}</b></dd>
            <dt>Timbrado electrónico</dt><dd>{elec ? `${elec.numero} · ${elec.establecimiento}-${elec.punto}` : 'Sin cargar'}</dd>
            <dt>Rechazados por la DNIT</dt><dd>{res?.rechazados ? <b style={{ color: 'var(--neg)' }}>{res.rechazados}</b> : 0}</dd>
            <dt>Esperando la DNIT</dt><dd>{res?.pendientes ?? 0}</dd>
            <dt>Sin respuesta hace más de un día</dt><dd>{res?.atrasados ? <b style={{ color: 'var(--neg)' }}>{res.atrasados}</b> : 0}</dd>
            <dt>Avisos de anulación rechazados</dt><dd>{res?.eventosRechazados ? <b style={{ color: 'var(--neg)' }}>{res.eventosRechazados}</b> : 0}</dd>
          </dl>
          <p className="mut rsub">Se firma al facturar y se manda a la DNIT cada 5 minutos, de a lotes.</p>
        </div>
        <div className="card">
          <h2 className="ta">Configuración</h2>
          <p className="mut rsub">Los datos del negocio que pide la DNIT, el timbrado electrónico y los números que no se usaron.
            El certificado y el código de seguridad se cargan en los secretos del servidor, no acá.</p>
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button className="b" onClick={() => setDlg({ k: 'datos' })}>Datos para la DNIT</button>
            <button className="b" onClick={() => setDlg({ k: 'timbrado' })}>{elec ? 'Timbrado electrónico' : 'Cargar timbrado electrónico'}</button>
            <button className="b" disabled={!elec} onClick={() => setDlg({ k: 'inutilizar' })}>Inutilizar números</button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="fil">
          {FILTROS.map(([k, t]) => <button key={t} className={`b ${filtro === k ? 'on' : ''}`} onClick={() => { setFiltro(k); void cargar(k); }}>{t}</button>)}
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {!lista.length ? <Nada>{filtro ? 'No hay documentos en ese estado.' : 'Todo al día: no hay nada para revisar.'}</Nada>
          : ancho ? <Tabla cols={['Documento', 'Cliente', 'RUC o CI', 'Emitido', '>Total', 'Estado']}
              filas={lista.map(x => ({ k: x.id, al: () => setDlg({ k: 'ver', id: x.id }), c: [doc(x), x.cliente, x.ruc, `${may(fcor(x.dia))} ${x.hora}`, <b>{gs(x.total)}</b>, <Eti t={ESTADO[x.estado]} />] }))} />
          : <div className="hl">{lista.map(x => <Fila key={x.id} al={() => setDlg({ k: 'ver', id: x.id })} t={doc(x)} m={`${x.cliente} · ${fcor(x.dia)} ${x.hora}`} tg={ESTADO[x.estado]} v={gs(x.total)} />)}</div>}
      </div>

      <Modal abierto={!!dlg} alCerrar={cerrar} clave={dlg ? dlg.k + ('id' in dlg ? dlg.id : '') : ''}>
        {dlg?.k === 'ver' && d && <Ver d={d} cerrar={cerrar} ir={setDlg} listo={listo} />}
        {dlg?.k === 'corregir' && d && <Corregir d={d} cerrar={cerrar} listo={listo} />}
        {dlg?.k === 'kude' && <VistaKude facturaId={dlg.facturaId} cerrar={cerrar} />}
        {dlg?.k === 'datos' && <Datos cerrar={cerrar} listo={listo} />}
        {dlg?.k === 'timbrado' && <Timbrado actual={elec ?? null} cerrar={cerrar} listo={listo} />}
        {dlg?.k === 'inutilizar' && elec && <Inutilizar t={elec} cerrar={cerrar} listo={listo} />}
        {dlg?.k === 'ok' && <><h2>{dlg.t}</h2><p>{dlg.x}</p><div className="pie"><button className="b p" data-af="" onClick={cerrar}>Entendido</button></div></>}
      </Modal>
    </>
  );
}

type Listo = (t: string, x: string) => Promise<void>;

function Ver({ d, cerrar, ir, listo }: { d: DocSifenAdm; cerrar: () => void; ir: (x: Dlg) => void; listo: Listo }) {
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const hacer = async (f: () => Promise<void>, t: string, x: string) => {
    setEnviando(true); setEr('');
    try { await f(); await listo(t, x); } catch (e) { setEr(mensaje(e)); } finally { setEnviando(false); }
  };
  const reintento = ['rechazado', 'firmado', 'por_firmar'].includes(d.estado);
  return <>
    <h2>{doc(d)}</h2>
    <p className="mut">{d.cliente} · RUC o CI {d.ruc} · {gs(d.total)} Gs. · {may(fcor(d.dia))} {d.hora}</p>
    <p><Eti t={ESTADO[d.estado]} /></p>
    {d.cdc && <p>CDC: <b>{cdcLegible(d.cdc)}</b></p>}
    {d.tipo === 5 && <p className="mut">Nota de crédito de la factura {d.facturaNumero}.</p>}
    {d.mensajes.length > 0 && <><h3>Lo que contestó la DNIT</h3><ul>{d.mensajes.map((m, i) => <li key={i}><b>{m.codigo}</b> {m.mensaje}</li>)}</ul></>}
    {d.error && <p className="err">No se pudo mandar: {d.error}</p>}
    {d.estado === 'rechazado' && <p className="mut">Si el error es del cliente (RUC, nombre), corregilo y se vuelve a mandar con el mismo CDC.
      Si es de otro dato (del negocio o de un producto), arreglalo y tocá «Volver a mandar». Si no tiene arreglo, anulá la factura: el número se inutiliza.</p>}
    {d.eventos.map(e => <p key={e.id} className={e.estado === 'rechazado' ? 'err' : 'mut'}>
      {e.tipo === 'cancelacion' ? 'Aviso de cancelación' : 'Aviso de inutilización'}: {e.estado}{e.mensaje ? ` · ${e.mensaje}` : ''}
      {e.estado === 'rechazado' && <> <button className="lk3" disabled={enviando} onClick={() => void hacer(() => datos.sifenReintentarEvento(e.id), 'Se vuelve a mandar', 'El aviso sale en la próxima vuelta, en menos de 5 minutos.')}>Volver a mandar el aviso</button></>}
    </p>)}
    <div className="err" role="alert">{er}</div>
    <div className="pie hp-pie">
      <button className="b" onClick={cerrar}>Cerrar</button>
      {d.cdc && <button className="b" onClick={() => ir({ k: 'kude', facturaId: d.facturaId })}>Ver KuDE</button>}
      {d.estado === 'rechazado' && <button className="b" onClick={() => ir({ k: 'corregir', id: d.id })}>Corregir cliente</button>}
      {reintento && <button className="b p" disabled={enviando} onClick={() => void hacer(() => datos.sifenReintentar(d.id), 'Se vuelve a mandar', 'Se firma de nuevo y sale en la próxima vuelta, en menos de 5 minutos.')}>Volver a mandar</button>}
    </div>
  </>;
}

function Corregir({ d, cerrar, listo }: { d: DocSifenAdm; cerrar: () => void; listo: Listo }) {
  const [ruc, setRuc] = useState(d.ruc === '44444401-7' ? '' : d.ruc);
  const [nombre, setNombre] = useState(d.cliente);
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setEr('Escribí el nombre o razón social.');
    if (!/^\d{5,8}(-\d)?$/.test(ruc.trim())) return setEr('Escribí el RUC con el guion y el dígito (1234567-8), o la cédula.');
    setEnviando(true); setEr('');
    try { await datos.sifenCorregirCliente(d.id, ruc, nombre); await listo('Corregido', 'Se firma de nuevo con el mismo CDC y sale en la próxima vuelta.'); }
    catch (x) { setEr(mensaje(x)); } finally { setEnviando(false); }
  }
  return <form onSubmit={enviar} noValidate>
    <h2>Corregir cliente</h2>
    <p className="mut">Solo en este documento electrónico. Para las próximas facturas, corregí también el cliente en «Clientes».</p>
    <label htmlFor="sc1">RUC o CI</label><input id="sc1" maxLength={10} autoComplete="off" data-af="" value={ruc} onChange={e => { setRuc(e.target.value); setEr(''); }} />
    <label htmlFor="sc2">Nombre o razón social</label><input id="sc2" maxLength={120} autoComplete="off" value={nombre} onChange={e => { setNombre(e.target.value); setEr(''); }} />
    <Pie er={er} texto={enviando ? 'Guardando…' : 'Guardar y mandar'} clase="p" cancelar={cerrar} enviando={enviando} />
  </form>;
}

const CAMPOS: [keyof DatosSifen, string, number][] = [
  ['razonSocial', 'Razón social (como en el RUC)', 120], ['nombreFantasia', 'Nombre de fantasía', 120],
  ['departamentoCodigo', 'Código de departamento', 5], ['departamento', 'Departamento', 40],
  ['distritoCodigo', 'Código de distrito (opcional)', 5], ['distrito', 'Distrito', 60],
  ['ciudadCodigo', 'Código de ciudad', 5], ['ciudad', 'Ciudad', 60], ['numeroCasa', 'Número de casa (0 si no tiene)', 6],
  ['correo', 'Correo', 80],
  ['plazoCredito', 'Plazo de las ventas a crédito', 15],
];

function Datos({ cerrar, listo }: { cerrar: () => void; listo: Listo }) {
  const [v, setV] = useState<DatosSifen | null>(null);
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { datos.datosSifen().then(setV, e => setEr(mensaje(e))); }, []);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!v) return;
    if (v.ambiente !== 'apagado' && (!v.razonSocial.trim() || !v.tipoContribuyente || !v.departamentoCodigo.trim() || !v.ciudadCodigo.trim() || !v.correo.trim() || !v.actividades.some(x => x.codigo.trim())))
      return setEr('Para prender la factura electrónica completá razón social, tipo, departamento, ciudad, correo y al menos una actividad.');
    if (v.actividades.some(x => x.codigo.trim() && (!/^\d{1,8}$/.test(x.codigo.trim()) || !x.descripcion.trim())))
      return setEr('Cada actividad lleva el código (solo números) y la descripción, como en la constancia de RUC.');
    setEnviando(true); setEr('');
    try { await datos.guardarDatosSifen(v); await listo('Guardado', 'Las próximas facturas salen con estos datos.'); }
    catch (x) { setEr(mensaje(x)); } finally { setEnviando(false); }
  }
  if (!v) return <p className="err" role="alert">{er}</p>;
  return <form onSubmit={enviar} noValidate>
    <h2>Datos para la DNIT</h2>
    <p className="mut">El RUC, la dirección y el teléfono son los de «Datos del negocio». Los códigos son los de las tablas de la DNIT (Manual Técnico).</p>
    <label htmlFor="sd0">Factura electrónica</label>
    <select id="sd0" value={v.ambiente} onChange={e => setV({ ...v, ambiente: e.target.value as DatosSifen['ambiente'] })}>
      <option value="apagado">Apagada</option><option value="prueba">Pruebas (sin valor fiscal)</option><option value="produccion">Producción</option>
    </select>
    <label htmlFor="sdt">Tipo de contribuyente</label>
    <select id="sdt" value={v.tipoContribuyente ?? ''} onChange={e => setV({ ...v, tipoContribuyente: e.target.value ? (Number(e.target.value) as 1 | 2) : null })}>
      <option value="">Elegí</option><option value="1">Persona física</option><option value="2">Persona jurídica (empresa)</option>
    </select>
    {CAMPOS.map(([k, t, max]) => <div key={k}>
      <label htmlFor={'sd' + k}>{t}</label>
      <input id={'sd' + k} maxLength={max} autoComplete="off" inputMode={k.endsWith('Codigo') ? 'numeric' : undefined} value={String(v[k] ?? '')}
        onChange={e => { setV({ ...v, [k]: e.target.value }); setEr(''); }} />
    </div>)}
    <label>Actividades económicas (como en la constancia de RUC, hasta 9)</label>
    {v.actividades.map((x, i) => <div key={i} className="row" style={{ gap: 8, marginBottom: 6 }}>
      <input aria-label={`Código de la actividad ${i + 1}`} placeholder="Código" maxLength={8} inputMode="numeric" autoComplete="off" style={{ width: 110, flex: 'none' }}
        value={x.codigo} onChange={e => { setV({ ...v, actividades: v.actividades.map((y, j) => (j === i ? { ...y, codigo: e.target.value.replace(/\D/g, '') } : y)) }); setEr(''); }} />
      <input aria-label={`Descripción de la actividad ${i + 1}`} placeholder="Descripción" maxLength={300} autoComplete="off" style={{ flex: 1 }}
        value={x.descripcion} onChange={e => { setV({ ...v, actividades: v.actividades.map((y, j) => (j === i ? { ...y, descripcion: e.target.value } : y)) }); setEr(''); }} />
      <button type="button" className="b" aria-label={`Quitar la actividad ${i + 1}`} onClick={() => setV({ ...v, actividades: v.actividades.filter((_, j) => j !== i) })}>Quitar</button>
    </div>)}
    {v.actividades.length < 9 && <button type="button" className="b" onClick={() => setV({ ...v, actividades: [...v.actividades, { codigo: '', descripcion: '' }] })}>Agregar actividad</button>}
    <Pie er={er} texto={enviando ? 'Guardando…' : 'Guardar'} clase="p" cancelar={cerrar} enviando={enviando} />
  </form>;
}

function Timbrado({ actual, cerrar, listo }: { actual: TimbradoE | null; cerrar: () => void; listo: Listo }) {
  const [t, setT] = useState({ numero: '', establecimiento: '001', punto: '001', inicio: '', serie: '', siguiente: '1' });
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (actual) return <>
    <h2>Timbrado electrónico</h2>
    <dl className="rcu">
      <dt>Número</dt><dd>{actual.numero}</dd><dt>Establecimiento y punto</dt><dd>{actual.establecimiento}-{actual.punto}</dd>
      <dt>Inicio de vigencia</dt><dd>{actual.inicio}</dd>{actual.serie && <><dt>Serie</dt><dd>{actual.serie}</dd></>}
      <dt>Próxima factura</dt><dd>{actual.establecimiento}-{actual.punto}-{String(actual.siguiente).padStart(7, '0')}</dd>
      <dt>Próxima nota de crédito</dt><dd>{actual.establecimiento}-{actual.punto}-{String(actual.ncSiguiente).padStart(7, '0')}</dd>
    </dl>
    <div className="pie"><button className="b p" data-af="" onClick={cerrar}>Listo</button></div>
  </>;
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true); setEr('');
    try {
      await datos.crearTimbradoElectronico({ ...t, serie: t.serie.trim().toUpperCase(), siguiente: Number(t.siguiente) });
      await listo('Timbrado cargado', 'Desde ahora las facturas y las notas de crédito salen electrónicas. El timbrado de papel ya no se usa.');
    } catch (x) { setEr(mensaje(x)); } finally { setEnviando(false); }
  }
  const campo = (k: keyof typeof t, l: string, max: number, tipo = 'text') => <div key={k}>
    <label htmlFor={'st' + k}>{l}</label>
    <input id={'st' + k} type={tipo} maxLength={max} autoComplete="off" inputMode={tipo === 'text' && k !== 'serie' ? 'numeric' : undefined} value={t[k]}
      onChange={e => { setT({ ...t, [k]: e.target.value }); setEr(''); }} />
  </div>;
  return <form onSubmit={enviar} noValidate>
    <h2>Cargar timbrado electrónico</h2>
    <p className="mut">Lo da la DNIT al habilitarte como facturador electrónico (Marangatu). Al cargarlo, las facturas nuevas salen electrónicas.</p>
    {campo('numero', 'Número de timbrado', 8)}{campo('establecimiento', 'Establecimiento', 3)}{campo('punto', 'Punto de expedición', 3)}
    {campo('inicio', 'Fecha de inicio de vigencia', 10, 'date')}{campo('serie', 'Serie (opcional, 2 letras)', 2)}{campo('siguiente', 'Número de la primera factura', 7)}
    <Pie er={er} texto={enviando ? 'Guardando…' : 'Cargar'} clase="p" cancelar={cerrar} enviando={enviando} />
  </form>;
}

function Inutilizar({ t, cerrar, listo }: { t: TimbradoE; cerrar: () => void; listo: Listo }) {
  const [tipo, setTipo] = useState<1 | 5>(1);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [motivo, setMotivo] = useState('');
  const [er, setEr] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    const a = Number(desde), b = Number(hasta || desde);
    if (!a || !b) return setEr('Escribí los números.');
    if (motivo.trim().length < 5) return setEr('Escribí el motivo (5 letras o más).');
    setEnviando(true); setEr('');
    try { await datos.sifenInutilizar(t.id, tipo, a, b, motivo); await listo('Inutilización pedida', 'Sale a la DNIT en la próxima vuelta. Se puede hacer hasta el día 15 del mes siguiente.'); }
    catch (x) { setEr(mensaje(x)); } finally { setEnviando(false); }
  }
  return <form onSubmit={enviar} noValidate>
    <h2>Inutilizar números</h2>
    <p className="mut">Para números del timbrado {t.numero} que no se usaron. Lo anulado o rechazado se inutiliza solo, no hace falta cargarlo.</p>
    <label htmlFor="si0">Documento</label>
    <select id="si0" value={tipo} onChange={e => setTipo(Number(e.target.value) as 1 | 5)}><option value={1}>Factura</option><option value={5}>Nota de crédito</option></select>
    <label htmlFor="si1">Desde el número</label><input id="si1" inputMode="numeric" maxLength={7} autoComplete="off" value={desde} onChange={e => { setDesde(e.target.value.replace(/\D/g, '')); setEr(''); }} />
    <label htmlFor="si2">Hasta el número</label><input id="si2" inputMode="numeric" maxLength={7} autoComplete="off" value={hasta} placeholder={desde} onChange={e => { setHasta(e.target.value.replace(/\D/g, '')); setEr(''); }} />
    <label htmlFor="si3">Motivo</label><input id="si3" maxLength={200} autoComplete="off" value={motivo} onChange={e => { setMotivo(e.target.value); setEr(''); }} />
    <Pie er={er} texto={enviando ? 'Enviando…' : 'Inutilizar'} clase="r" cancelar={cerrar} enviando={enviando} />
  </form>;
}
