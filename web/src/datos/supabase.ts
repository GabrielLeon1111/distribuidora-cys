// Datos reales: Supabase con la clave pública (publishable). Cumple el mismo contrato que datos/prueba.ts.
// · Quién es cada uno lo dice el JWT de Supabase Auth; el servidor lo revisa en cada consulta
//   (RLS de db/02 y las funciones de db/03…db/12). Esta capa no decide permisos: solo los muestra.
// · Se entra y se recupera la contraseña por la Edge Function "cuentas" (la clave de servicio vive allá).
// · La sesión se guarda en sessionStorage: al cerrar el navegador hay que volver a entrar.
// · Los errores del servidor llegan como códigos (STOCK_INSUFICIENTE) y se pasan tal cual a ErrorCys.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  ErrorCys, type Actividad, type Aviso, type CierreCaja, type Cuenta, type Datos, type DocDevolucion, type Empleado,
  type EstadoFactura, type FacturaHis, type Gasto, type GrupoActividad, type LineaFactura, type LineaPedido, type Metodo,
  type Negocio, type PedidoAdm, type PedidoFact, type Permiso, type Producto, type ProductoInv, type Rol,
  type DatosSifen, type DocSifen, type DocSifenAdm, type EstadoFE, type TimbradoE,
} from './tipos';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type F = any;

// ---------- Cliente ----------
let cli: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (cli) return cli;
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !clave) throw new ErrorCys('SIN_CONFIGURAR');
  if (/service_role|sb_secret_/.test(clave)) throw new ErrorCys('SIN_CONFIGURAR');   // nunca la clave de servicio en el navegador
  cli = createClient(url, clave, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'cys-sesion', storage: sessionStorage },
  });
  cli.auth.onAuthStateChange(ev => {
    if (ev === 'SIGNED_OUT') { yo = null; if (!saliendo) dispatchEvent(new Event('cys:sesion-vencida')); }
  });
  return cli;
}

// ---------- Errores ----------
let saliendo = false;
const CODIGO = /^[A-Z][A-Z0-9_]{2,60}$/;
/** Lo que venga del servidor o de la red, como ErrorCys. Nunca se muestra el mensaje crudo. */
function comoError(e: F): ErrorCys {
  if (e instanceof ErrorCys) return e;
  const msg = String(e?.message ?? '');
  if (CODIGO.test(msg)) return new ErrorCys(msg, e?.details ?? e?.detail ?? undefined);
  if (e?.name === 'TypeError' || /fetch|network|Failed to fetch|FunctionsFetchError/i.test(msg + e?.name)) return new ErrorCys('SIN_CONEXION');
  if (e?.code === 'PGRST301' || e?.code === 'PGRST303' || /jwt/i.test(msg) || e?.status === 401) {
    void sb().auth.signOut({ scope: 'local' });
    return new ErrorCys('SESION_VENCIDA');
  }
  if (e?.code === '42501' || e?.status === 403) return new ErrorCys('NO_AUTORIZADO');
  if (e?.code === '23505') return new ErrorCys('YA_EXISTE');
  if (e?.code === 'PGRST202') return new ErrorCys('FALTA_EN_EL_SERVIDOR');
  if (import.meta.env.DEV) console.warn('error sin código', e?.code ?? e?.name);
  return new ErrorCys('NO_SE_PUDO');
}
async function rpc<T = F>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  let r;
  try { r = await sb().rpc(fn, args); } catch (x) { throw comoError(x); }
  if (r.error) throw comoError(r.error);
  return r.data as T;
}
/** Consulta a una tabla (lo que RLS deja ver). */
async function q<T = F[]>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  let r;
  try { r = await p; } catch (x) { throw comoError(x); }
  if (r.error) throw comoError(r.error);
  return r.data as T;
}
/** Edge Function "cuentas". */
async function cuentas<T = F>(accion: string, cuerpo: Record<string, unknown> = {}): Promise<T> {
  let r;
  try { r = await sb().functions.invoke('cuentas', { body: { accion, ...cuerpo } }); } catch (x) { throw comoError(x); }
  if (r.error) {
    const ctx = (r.error as F).context;
    let cod = '';
    try { cod = String((await ctx?.json?.())?.error ?? ''); } catch { /* sin cuerpo */ }
    if (CODIGO.test(cod)) {
      if (cod === 'SESION_VENCIDA') void sb().auth.signOut({ scope: 'local' });
      throw new ErrorCys(cod);
    }
    throw comoError(r.error);
  }
  return r.data as T;
}
/** Listas paginadas de db/04: junta todas las páginas (con tope). */
async function todas(fn: string, args: Record<string, unknown>, paginas = 20): Promise<F[]> {
  const filas: F[] = [];
  let despues: unknown = null;
  for (let i = 0; i < paginas; i++) {
    const r = await rpc<{ filas: F[]; siguiente: unknown }>(fn, { ...args, p_despues: despues, p_limite: 100 });
    filas.push(...r.filas);
    if (!r.siguiente) break;
    despues = r.siguiente;
  }
  return filas;
}

// ---------- Fechas (del negocio: America/Asuncion) ----------
const ZONA = 'America/Asuncion';
const fDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });
const fHora = new Intl.DateTimeFormat('es-PY', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fDiaHora = new Intl.DateTimeFormat('es-PY', { timeZone: ZONA, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dia = (t: string | Date) => fDia.format(new Date(t));
const hh = (t: string | Date) => fHora.format(new Date(t));
const dm = (t: string | Date) => fDiaHora.format(new Date(t));
const hoy = () => dia(new Date());
const masDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mesDe = (iso: string) => iso.slice(0, 7);
const finDeMes = (mes: string) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
const n = (v: unknown) => Number(v ?? 0);
const uuid = () => crypto.randomUUID();
const vacio = (s: string | null | undefined) => (s ?? '').trim() || null;

// ---------- Mi cuenta ----------
type Yo = Cuenta & { permisos: Permiso[] };
let yo: Yo | null = null;
async function miCuenta(): Promise<Yo | null> {
  const r = await rpc<F>('mi_cuenta');
  if (!r) return null;
  yo = { id: n(r.id), nombre: r.nombre, usuario: r.usuario, rol: r.rol as Rol, debeCambiarClave: !!r.debe_cambiar_clave, permisos: r.permisos ?? [] };
  return yo;
}
const quien = async () => yo ?? (await miCuenta()) ?? (() => { throw new ErrorCys('SESION_VENCIDA'); })();
const publica = (c: Yo): Cuenta => ({ id: c.id, nombre: c.nombre, usuario: c.usuario, rol: c.rol, debeCambiarClave: c.debeCambiarClave });
/** La caja abierta de la cuenta, o null. */
async function cajaAbierta() {
  const c = await quien();
  const [x] = await q(sb().from('cajas').select('id, abierta_en').eq('cajero_id', c.id).is('cerrada_en', null).limit(1));
  return x ? { id: n(x.id), abierta: x.abierta_en as string } : null;
}
async function nombres(ids: number[]) {
  const u = [...new Set(ids.filter(Boolean))];
  if (!u.length) return new Map<number, string>();
  const r = await q(sb().from('empleados').select('id, nombre').in('id', u));
  return new Map<number, string>(r.map((e: F) => [n(e.id), e.nombre]));
}
let permisoClave: { dato: string; permiso: string } | null = null;   // del código verificado, solo en memoria

// ---------- Actividad: de la tabla a un grupo ----------
const GRUPO: Record<string, GrupoActividad> = {
  cajas: 'din', caja_retiros: 'din', pagos: 'din', gastos: 'din', pagos_empleados: 'din', caja_resultados: 'din',
  facturas: 'fac', devoluciones: 'fac', pedidos: 'fac',
  movimientos_stock: 'sto', compras: 'sto', proveedores: 'sto',
  productos: 'pre', producto_formas: 'pre', producto_costos: 'pre', categorias: 'pre',
};
const ACCION: Record<string, string> = { alta: 'Alta', cambio: 'Cambio', baja: 'Baja', sesion_cerrada: 'Sesión cerrada', empleado_creado: 'Cuenta creada', clave_nueva: 'Contraseña provisoria nueva', empleado_restaurado: 'Cuenta restaurada' };
const TABLA: Record<string, string> = {
  cajas: 'caja', caja_retiros: 'retiro de caja', pagos: 'pago', gastos: 'gasto', pagos_empleados: 'pago a empleado', facturas: 'factura',
  devoluciones: 'devolución', pedidos: 'pedido', movimientos_stock: 'movimiento de stock', compras: 'compra', proveedores: 'proveedor',
  productos: 'producto', producto_formas: 'forma de venta', producto_costos: 'comisión', categorias: 'categoría', empleados: 'empleado',
  empleado_datos: 'datos de empleado', permisos_quitados: 'permiso', negocio: 'datos del negocio', clientes: 'cliente',
};

// ---------- Mapeos ----------
const producto = (p: F): Producto => ({
  id: n(p.id), codigo: p.codigo, barras: p.codigo_barras, nombre: p.nombre, marca: p.marca, categoria: p.categoria ?? '', unidad: p.unidad,
  iva: n(p.iva_pct) as 0 | 5 | 10, precio: n(p.precio_venta), libre: n(p.libre ?? n(p.stock) - n(p.reservado)), foto: p.foto,
  formas: (p.formas ?? []).map((f: F) => ({ id: n(f.id), nombre: f.nombre, unidades: n(f.unidades), precio: n(f.precio) })),
});
const lineaPedido = (i: F): LineaPedido => ({
  id: i.id, productoId: n(i.producto_id), codigo: i.codigo, producto: i.producto, foto: i.foto, forma: i.forma_nombre, unidades: n(i.unidades),
  cantidad: n(i.cantidad), precio: n(i.precio), detalle: i.detalle, preparada: i.cantidad_preparada ?? null, motivo: i.motivo ?? null, libre: n(i.libre),
});
const NOMBRE_PAGO: Record<string, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta_debito: 'Débito', tarjeta_credito: 'Crédito', credito_a_favor: 'Crédito a favor' };
const vivos = (pagos: F[]) => pagos.filter(p => !p.deshecho_en);

export const datosSupabase: Datos = {
  // ---------- Sesión ----------
  async sesion() {
    const { data } = await sb().auth.getSession();
    if (!data.session) return null;
    try {
      const c = await miCuenta();
      if (!c) { saliendo = true; await sb().auth.signOut({ scope: 'local' }); saliendo = false; }
      return c && publica(c);
    } catch (e) {
      if (e instanceof ErrorCys && e.codigo === 'SESION_VENCIDA') return null;
      throw e;
    }
  },
  async entrar(usuario, clave) {
    if (!usuario.trim() || !clave) throw new ErrorCys('USUARIO_O_CLAVE');
    const t = await cuentas<{ access_token: string; refresh_token: string }>('entrar', { usuario: usuario.trim().toLowerCase(), clave });
    const { error } = await sb().auth.setSession(t);
    if (error) throw comoError(error);
    const c = await miCuenta();
    if (!c) { saliendo = true; await sb().auth.signOut({ scope: 'local' }); saliendo = false; throw new ErrorCys('USUARIO_O_CLAVE'); }
    return publica(c);
  },
  async salir() {
    saliendo = true;
    try { await sb().auth.signOut({ scope: 'local' }); } finally { saliendo = false; yo = null; }
  },
  async reanudar(usuario, clave) {
    const c = await quien();
    if (usuario.trim().toLowerCase() !== c.usuario) throw new ErrorCys('USUARIO_O_CLAVE');
    const t = await cuentas<{ access_token: string; refresh_token: string }>('entrar', { usuario: c.usuario, clave });
    saliendo = true;
    try { await sb().auth.signOut({ scope: 'local' }); } finally { saliendo = false; }
    const { error } = await sb().auth.setSession(t);
    if (error) throw comoError(error);
  },
  async negocio(): Promise<Negocio> {
    const x = await q<F>(sb().from('negocio').select('*').single());
    return { nombre: x.nombre, ruc: x.ruc, direccion: x.direccion, telefono: x.telefono, pausaMinutos: n(x.caja_pausa_minutos), retiroMaximo: x.retiro_maximo ?? null, codigoParaAdmin: !!x.codigo_para_admin };
  },
  async guardarNegocio(d) {
    if (!d.nombre.trim()) throw new ErrorCys('FALTA_EL_NOMBRE_DEL_NEGOCIO');
    const x = await q<F>(sb().from('negocio').select('id').single());
    await q(sb().from('negocio').update({ nombre: d.nombre.trim(), ruc: vacio(d.ruc), direccion: vacio(d.direccion), telefono: vacio(d.telefono) }).eq('id', x.id));
  },

  // ---------- Gastos ----------
  async gastosDelMes(mes) {
    if (!/^\d{4}-\d{2}$/.test(mes)) throw new ErrorCys('FECHA_NO_VALIDA');
    const desde = mes + '-01', hasta = finDeMes(mes), antes = masDias(desde, -1);
    const [gs, ant, inf, rets] = await Promise.all([
      q(sb().from('gastos').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: false }).order('id', { ascending: false })),
      q(sb().from('gastos').select('*').gte('fecha', mesDe(antes) + '-01').lte('fecha', antes).eq('todos_los_meses', true)),
      rpc<F[]>('informe_ventas', { p_desde: desde, p_hasta: hasta, p_por: 'mes' }),
      q(sb().from('caja_retiros').select('id, caja_id, creado_en, motivo, monto').is('es_gasto', null).order('id', { ascending: false }).limit(100)),
    ]);
    const gasto = (g: F): Gasto => ({ id: n(g.id), tipo: g.tipo, detalle: g.detalle, monto: n(g.monto), fecha: g.fecha, todosLosMeses: !!g.todos_los_meses, dePago: g.pago_id != null, yaDescontado: !!g.ya_descontado, retiroId: g.retiro_id ?? null });
    const hay = new Set(gs.map((g: F) => String(g.tipo).toLowerCase()));
    return {
      mes,
      ganado: inf.reduce((t, f) => t + n(f.bruta) - n(f.iva) - n(f.comision), 0),
      gastos: gs.map(gasto),
      faltan: mes === mesDe(hoy()) ? ant.filter((g: F) => !hay.has(String(g.tipo).toLowerCase())).map(gasto) : [],
      retiros: rets.map((r: F) => ({ id: n(r.id), caja: n(r.caja_id), fecha: dia(r.creado_en), motivo: r.motivo, monto: n(r.monto) })),
    };
  },
  async guardarGasto(g) {
    if (!g.tipo.trim()) throw new ErrorCys('EN_QUE_SE_GASTO');
    if (g.retiroId !== null) return void (await rpc('clasificar_retiro', { p_retiro: g.retiroId, p_es_gasto: true, p_tipo: g.tipo.trim() }));
    const fila = { tipo: g.tipo.trim(), detalle: vacio(g.detalle), monto: Math.round(g.monto), fecha: g.fecha, todos_los_meses: g.todosLosMeses };
    if (g.id === null) await q(sb().from('gastos').insert(fila));
    else await q(sb().from('gastos').update(fila).eq('id', g.id));
  },
  async borrarGasto(id) { await q(sb().from('gastos').delete().eq('id', id)); },
  async retiroNoEsGasto(id) { await rpc('clasificar_retiro', { p_retiro: id, p_es_gasto: false }); },

  // ---------- Empleados ----------
  async empleados() {
    const c = await quien();
    if (c.rol !== 'administrador') return [];
    const desdeMes = mesDe(hoy()) + '-01';
    const [es, ds, qs, cl, pc, pe, cj, vv, se] = await Promise.all([
      q(sb().from('empleados').select('id, nombre, rol, estado').order('nombre')),
      q(sb().from('empleado_datos').select('*')),
      q(sb().from('permisos_quitados').select('empleado_id, permiso')),
      q(sb().from('clientes').select('vendedor_id').eq('activo', true).not('vendedor_id', 'is', null)),
      rpc<F[]>('por_cobrar'),
      q(sb().from('pedidos').select('vendedor_id').in('estado', ['enviado', 'preparando', 'preparado'])),
      q(sb().from('cajas').select('cajero_id').is('cerrada_en', null)),
      rpc<F[]>('ventas_por_vendedor', { p_desde: desdeMes, p_hasta: hoy() }),
      rpc<F[]>('sesiones').catch(() => [] as F[]),
    ]);
    const cuenta = <T>(l: T[], f: (x: T) => boolean) => l.filter(f).length;
    return es.map((e: F): Empleado => {
      const id = n(e.id), d = ds.find((x: F) => n(x.empleado_id) === id) ?? {};
      const fac = pc.filter(f => n(f.vendedor_id) === id);
      const ult = se.filter(s => n(s.empleado_id) === id).map(s => s.ultima as string).sort().pop();
      return {
        id, nombre: e.nombre, usuario: d.usuario ?? '', telefono: d.telefono ?? null, correo: d.correo ?? null, rol: e.rol, estado: e.estado,
        claveProvisoria: !!d.debe_cambiar_clave, ultimaVez: ult ? dm(ult) : null,
        vendioMes: e.rol === 'vendedor' ? n(vv.find(v => n(v.vendedor_id) === id)?.vendido) : null,
        quitados: qs.filter((x: F) => n(x.empleado_id) === id).map((x: F) => x.permiso),
        clientes: cuenta(cl, (x: F) => n(x.vendedor_id) === id),
        pendiente: { facturas: fac.length, deuda: fac.reduce((t, f) => t + n(f.pendiente), 0), pedidos: cuenta(pe, (x: F) => n(x.vendedor_id) === id), caja: cj.some((x: F) => n(x.cajero_id) === id) },
      };
    });
  },
  async crearEmpleado(d) {
    const r = await cuentas<{ clave: string }>('crear', { nombre: d.nombre, usuario: d.usuario, telefono: d.telefono, correo: d.correo, rol: d.rol });
    return r.clave;
  },
  async editarEmpleado(id, d) {
    const [e] = await q(sb().from('empleados').select('nombre, rol').eq('id', id));
    const [x] = await q(sb().from('empleado_datos').select('*').eq('empleado_id', id));
    if (!e) throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    const nombre = d.nombre.trim().replace(/\s+/g, ' ');
    if (nombre !== e.nombre || d.rol !== e.rol) await q(sb().from('empleados').update({ nombre, rol: d.rol }).eq('id', id));
    if ((vacio(d.telefono) ?? null) !== (x?.telefono ?? null)) await q(sb().from('empleado_datos').update({ telefono: vacio(d.telefono) }).eq('empleado_id', id));
    const usuario = d.usuario.trim().toLowerCase();
    if (x && usuario !== x.usuario) await cuentas('usuario', { id, usuario });
    const correo = (d.correo ?? '').trim().toLowerCase();
    if (x && correo !== (x.correo ?? '')) await cuentas('correo', { id, correo });
  },
  async guardarPermisos(id, quitados) {
    await q(sb().from('permisos_quitados').delete().eq('empleado_id', id));
    if (quitados.length) await q(sb().from('permisos_quitados').insert(quitados.map(p => ({ empleado_id: id, permiso: p }))));
  },
  async claveNueva(id, miClave) { return (await cuentas<{ clave: string }>('clave', { id, miClave })).clave; },
  async cambiarMiClave(actual, nueva) {
    if (nueva.length < 8) throw new ErrorCys('CLAVE_CORTA');
    await cuentas('miClave', { actual, nueva });
    if (yo) yo.debeCambiarClave = false;
  },
  async bloquearEmpleado(id, bloqueado) { await q(sb().from('empleados').update({ estado: bloqueado ? 'bloqueado' : 'activo' }).eq('id', id)); },
  async eliminarEmpleado(id, miClave, pasarA) { await cuentas('eliminar', { id, miClave, pasarA }); },
  async restaurarEmpleado(id) { return (await cuentas<{ clave: string }>('restaurar', { id })).clave; },

  // ---------- Recuperar la contraseña (código de 6 números de Supabase) ----------
  async recuperarClave(dato) {
    const d = dato.trim().toLowerCase();
    if (!d) throw new ErrorCys('ESCRIBI_TU_USUARIO_O_CORREO');
    permisoClave = null;
    return { vence: (await cuentas<{ vence: string }>('recuperar', { dato: d })).vence };
  },
  async verificarCodigo(dato, codigo) {
    const d = dato.trim().toLowerCase();
    const r = await cuentas<{ permiso: string }>('verificar', { dato: d, codigo: codigo.replace(/\D/g, '') });
    permisoClave = { dato: d, permiso: r.permiso };
  },
  async cambiarClaveConCodigo(dato, _codigo, nueva) {
    if (nueva.length < 8) throw new ErrorCys('CLAVE_CORTA');
    if (!permisoClave || permisoClave.dato !== dato.trim().toLowerCase()) throw new ErrorCys('CODIGO_VENCIDO');
    await cuentas('nueva', { permiso: permisoClave.permiso, clave: nueva });
    permisoClave = null;
  },

  // ---------- Historial ----------
  async historial(desde, hasta, texto) {
    const fs = await todas('lista_facturas', { p_texto: texto.trim() || null, p_desde: desde, p_hasta: hasta }, 10);
    const pagos = fs.length ? await q(sb().from('pagos').select('factura_id, metodo, deshecho_en').in('factura_id', fs.map(f => f.id))).catch(() => [] as F[]) : [];
    return fs.map((f): FacturaHis => {
      const m = [...new Set(vivos(pagos).filter((p: F) => p.factura_id === f.id).map((p: F) => NOMBRE_PAGO[p.metodo] ?? p.metodo))];
      return { id: f.id, dia: dia(f.emitida_en), numero: f.numero, cliente: f.cliente_nombre, vendedor: f.vendedor ?? 'Caja', pago: m.length ? m.join(' + ') : null, estado: f.estado, total: n(f.total) };
    });
  },
  async verFactura(id) {
    const f = await rpc<F>('ver_factura', { p_id: id });
    if (!f) throw new ErrorCys('FACTURA_NO_ENCONTRADA');
    const [cl] = f.cliente_id ? await q(sb().from('clientes').select('razon_social, direccion, telefono').eq('id', f.cliente_id)) : [null];
    const [pe] = f.pedido_id ? await q(sb().from('pedidos').select('numero').eq('id', f.pedido_id)) : [null];
    const pagos = vivos(f.pagos ?? []);
    const m = [...new Set(pagos.map((p: F) => NOMBRE_PAGO[p.metodo] ?? p.metodo))];
    return {
      id: f.id, dia: dia(f.emitida_en), numero: f.numero, cliente: f.cliente_nombre, vendedor: f.vendedor ?? 'Caja', pago: m.length ? m.join(' + ') : null,
      estado: f.estado as EstadoFactura, total: n(f.total), ruc: f.cliente_ruc, razonSocial: cl?.razon_social ?? null, direccion: cl?.direccion ?? null,
      telefono: cl?.telefono ?? null, pedido: pe ? n(pe.numero) : null,
      items: (f.items ?? []).map((i: F) => ({ nombre: i.forma_nombre ? `${i.descripcion} (${i.forma_nombre})` : i.descripcion, cantidad: n(i.cantidad), total: n(i.subtotal ?? n(i.cantidad) * n(i.precio)) })),
      devuelto: (f.devoluciones ?? []).reduce((t: number, d: F) => t + n(d.monto), 0),
      credito: pagos.filter((p: F) => p.metodo === 'credito_a_favor').reduce((t: number, p: F) => t + n(p.monto), 0),
      motivoAnulada: f.anulada_motivo ?? null,
    };
  },

  // ---------- Factura electrónica (SIFEN) ----------
  async sifenKude(facturaId) {
    const l = await rpc<F[] | null>('sifen_kude', { p_factura: facturaId });
    return (l ?? []).map((d: F): DocSifen => ({
      id: n(d.id), tipo: n(d.tipo_de) === 5 ? 5 : 1, numero: d.numero, estado: d.estado, cdc: d.cdc ?? null, qr: d.qr ?? null, xml: d.xml ?? null,
      emitido: d.emitido_en, ambiente: d.ambiente, cdcFactura: d.cdc_factura ?? null,
    }));
  },
  async sifenFirmar() {
    // Lo pendiente lo firma igual el trabajo automático: si ahora no se puede, no se avisa.
    try { await sb().functions.invoke('sifen', { body: { accion: 'firmar' } }); } catch { /* sin conexión */ }
  },
  async sifenResumen() {
    const r = await rpc<F | null>('sifen_resumen');
    return r && { ambiente: r.ambiente, rechazados: n(r.rechazados), atrasados: n(r.atrasados), pendientes: n(r.pendientes), eventosRechazados: n(r.eventos_rechazados) };
  },
  async sifenLista(estado) {
    const l = await rpc<F[]>('sifen_lista', { p_estado: estado, p_limite: 200 });
    return (l ?? []).map((d: F): DocSifenAdm => ({
      id: n(d.id), tipo: n(d.tipo_de) === 5 ? 5 : 1, numero: d.numero, estado: d.estado, cdc: d.cdc ?? null, dia: dia(d.emitido_en), hora: hh(d.emitido_en),
      cliente: d.cliente, ruc: d.ruc, total: n(d.total), facturaId: d.factura_id, facturaNumero: d.factura_numero,
      mensajes: d.mensajes ?? [], error: d.error ?? null, intentos: n(d.intentos),
      eventos: (d.eventos ?? []).map((e: F) => ({ id: n(e.id), tipo: e.tipo, estado: e.estado,
        mensaje: e.respuesta?.error ?? (e.respuesta?.mensajes ?? []).map((m: F) => `${m.codigo} ${m.mensaje}`).join(' · ') })),
    }));
  },
  async sifenReintentar(id) { await rpc('sifen_reintentar', { p_id: id }); },
  async sifenReintentarEvento(id) { await rpc('sifen_reintentar_evento', { p_id: id }); },
  async sifenCorregirCliente(id, ruc, nombre) { await rpc('sifen_corregir_cliente', { p_id: id, p_ruc: ruc.trim(), p_nombre: nombre.trim() }); },
  async sifenInutilizar(timbradoId, tipo, desde, hasta, motivo) {
    await rpc('sifen_inutilizar', { p_timbrado: timbradoId, p_tipo_de: tipo, p_desde: desde, p_hasta: hasta, p_motivo: motivo.trim() });
  },
  async datosSifen() {
    const x = await q<F>(sb().from('negocio').select('*').single());
    const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));
    return {
      ambiente: x.sifen_ambiente ?? 'apagado', razonSocial: t(x.razon_social), nombreFantasia: t(x.nombre_fantasia), tipoContribuyente: x.tipo_contribuyente ?? null,
      numeroCasa: t(x.numero_casa), departamentoCodigo: t(x.departamento_codigo), departamento: t(x.departamento), distritoCodigo: t(x.distrito_codigo),
      distrito: t(x.distrito), ciudadCodigo: t(x.ciudad_codigo), ciudad: t(x.ciudad), correo: t(x.correo),
      actividades: ((x.actividades ?? []) as F[]).map(a => ({ codigo: t(a.codigo), descripcion: t(a.descripcion) })),
      plazoCredito: t(x.plazo_credito),
    };
  },
  async guardarDatosSifen(d: DatosSifen) {
    const ent = (v: string) => (v.trim() ? Number(v) : null);
    if ([d.departamentoCodigo, d.distritoCodigo, d.ciudadCodigo].some(v => v.trim() && !/^\d{1,5}$/.test(v.trim()))) throw new ErrorCys('CODIGO_DE_LUGAR_NO_VALIDO');
    if (d.correo.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.correo.trim())) throw new ErrorCys('CORREO_NO_VALIDO');
    const x = await q<F>(sb().from('negocio').select('id').single());
    await q(sb().from('negocio').update({
      sifen_ambiente: d.ambiente, razon_social: vacio(d.razonSocial), nombre_fantasia: vacio(d.nombreFantasia), tipo_contribuyente: d.tipoContribuyente,
      numero_casa: d.numeroCasa.trim() || '0', departamento_codigo: ent(d.departamentoCodigo), departamento: vacio(d.departamento),
      distrito_codigo: ent(d.distritoCodigo), distrito: vacio(d.distrito), ciudad_codigo: ent(d.ciudadCodigo), ciudad: vacio(d.ciudad),
      correo: vacio(d.correo), plazo_credito: d.plazoCredito.trim() || '30 días',
      actividades: d.actividades.map(a => ({ codigo: a.codigo.trim(), descripcion: a.descripcion.trim() })).filter(a => a.codigo),
    }).eq('id', x.id));
  },
  async timbrados() {
    const l = await q(sb().from('timbrados').select('*').order('id', { ascending: false }));
    return l.map((t: F): TimbradoE => ({
      id: n(t.id), numero: t.numero, establecimiento: t.establecimiento, punto: t.punto, electronico: !!t.electronico, inicio: t.inicio ?? null,
      serie: t.serie ?? null, siguiente: n(t.siguiente), ncSiguiente: n(t.nc_siguiente), activo: !!t.activo, venceEl: t.vence_el,
    }));
  },
  async crearTimbradoElectronico(t) {
    if (!/^\d{8}$/.test(t.numero) || !/^\d{3}$/.test(t.establecimiento) || !/^\d{3}$/.test(t.punto) || !/^\d{4}-\d{2}-\d{2}$/.test(t.inicio)) throw new ErrorCys('TIMBRADO_NO_VALIDO');
    if (t.serie && !/^[A-Z]{2}$/.test(t.serie)) throw new ErrorCys('TIMBRADO_NO_VALIDO');
    if (!Number.isInteger(t.siguiente) || t.siguiente < 1 || t.siguiente > 9999999) throw new ErrorCys('TIMBRADO_NO_VALIDO');
    // El timbrado electrónico no vence: se carga hasta el último número y sin fecha de fin
    await q(sb().from('timbrados').insert({
      numero: t.numero, establecimiento: t.establecimiento, punto: t.punto, desde: 1, hasta: 9999999, siguiente: t.siguiente,
      vence_el: '9999-12-31', electronico: true, inicio: t.inicio, serie: t.serie || null,
    }));
    // desde ahora se factura con el electrónico: el de papel deja de usarse (db/03 toma el primero activo)
    await q(sb().from('timbrados').update({ activo: false }).eq('activo', true).eq('electronico', false));
  },

  // ---------- Seguridad ----------
  async actividad() {
    const fs = await todas('lista_actividad', {}, 3);
    return fs.map((a): Actividad => ({
      id: n(a.id), dia: dia(a.creado_en), hora: hh(a.creado_en), quien: a.empleado ?? 'Sistema', grupo: GRUPO[a.tabla] ?? 'seg',
      que: `${ACCION[a.accion] ?? a.accion}${TABLA[a.tabla] && !ACCION[a.accion]?.includes(' ') ? ' de ' + TABLA[a.tabla] : ''}`,
      detalle: a.datos?.nombre ?? a.datos?.motivo ?? a.registro ?? '', monto: n(a.monto),
    }));
  },
  async sesiones() {
    const r = await rpc<F[]>('sesiones');
    return r.map(s => ({ id: s.id, empleadoId: n(s.empleado_id), nombre: s.nombre, rol: s.rol, equipo: s.equipo, ultima: s.es_esta ? 'Activo ahora' : dm(s.ultima), esta: !!s.es_esta }));
  },
  async cerrarSesion(id) { await rpc('cerrar_sesion', { p_id: id }); },
  async guardarReglas(r) {
    const x = await q<F>(sb().from('negocio').select('id').single());
    const cambio: Record<string, unknown> = {};
    if (r.pausaMinutos !== undefined) cambio.caja_pausa_minutos = r.pausaMinutos;
    if (r.retiroMaximo !== undefined) cambio.retiro_maximo = r.retiroMaximo;
    if (r.codigoParaAdmin !== undefined) cambio.codigo_para_admin = r.codigoParaAdmin;
    await q(sb().from('negocio').update(cambio).eq('id', x.id));
  },

  // ---------- Clientes ----------
  async clientesAdm() {
    if ((await quien()).rol !== 'administrador') return [];
    const [cs, es, cr, pc, fs, pe] = await Promise.all([
      q(sb().from('clientes').select('*').order('nombre')),
      q(sb().from('empleados').select('id, nombre')),
      q(sb().from('creditos_cliente').select('cliente_id, monto')),
      rpc<F[]>('por_cobrar'),
      q(sb().from('facturas').select('id, cliente_id').eq('estado', 'por_cobrar')),
      q(sb().from('pedidos').select('cliente_id').in('estado', ['enviado', 'preparando', 'preparado'])),
    ]);
    const clienteDe = new Map<string, string>(fs.map((f: F) => [f.id, f.cliente_id]));
    return cs.map((c: F) => ({
      id: c.id, nombre: c.nombre, razonSocial: c.razon_social, ruc: c.ruc, direccion: c.direccion, telefono: c.telefono,
      vendedorId: c.vendedor_id ?? null, vendedor: es.find((e: F) => e.id === c.vendedor_id)?.nombre ?? null, activo: !!c.activo,
      credito: cr.filter((k: F) => k.cliente_id === c.id).reduce((t: number, k: F) => t + n(k.monto), 0),
      debe: pc.filter(f => clienteDe.get(f.factura_id) === c.id).reduce((t, f) => t + n(f.pendiente), 0),
      pedidosSinFacturar: pe.filter((p: F) => p.cliente_id === c.id).length,
    }));
  },
  async guardarCliente(d) {
    const fila = { nombre: d.nombre.trim(), razon_social: vacio(d.razonSocial), ruc: vacio(d.ruc), direccion: vacio(d.direccion), telefono: vacio(d.telefono), vendedor_id: d.vendedorId };
    if (d.id === null) await q(sb().from('clientes').insert({ id: uuid(), ...fila }));
    else await q(sb().from('clientes').update(fila).eq('id', d.id));
  },
  async activarCliente(id, activo) { await q(sb().from('clientes').update({ activo }).eq('id', id)); },
  async contadores(rol) {
    const cuenta = async (p: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await p; return r.error ? 0 : n(r.count); };
    const ped = (estados: string[]) => sb().from('pedidos').select('id', { count: 'exact', head: true }).in('estado', estados);
    const [facturar, cobrar, preparar, nuevos, avisos] = await Promise.all([
      rol === 'cajero' || rol === 'administrador' ? cuenta(ped(['preparado'])) : 0,
      rol === 'cajero' || rol === 'administrador' ? cuenta(sb().from('facturas').select('id', { count: 'exact', head: true }).eq('estado', 'por_cobrar').not('pedido_id', 'is', null)) : 0,
      rol === 'preparador' || rol === 'administrador' ? cuenta(ped(['enviado', 'preparando'])) : 0,
      rol === 'administrador' ? cuenta(ped(['enviado'])) : 0,
      rol === 'administrador' ? datosSupabase.avisos().then(a => a.length, () => 0) : 0,
    ]);
    return { facturar, cobrar, preparar, nuevos, avisos };
  },
  async avisos() {
    if ((await quien()).rol !== 'administrador') return [];
    const A: Aviso[] = [], pl = (k: number, a: string, b: string) => (k === 1 ? `1 ${a}` : `${k} ${b}`), gs = (k: number) => k.toLocaleString('es-PY');
    const semana = masDias(hoy(), -7);
    const [cj, pc, an, inv, peds, gm] = await Promise.all([
      datosSupabase.cierresDeCaja(),
      rpc<F[]>('por_cobrar'),
      q(sb().from('facturas').select('total').eq('estado', 'anulada').gte('anulada_en', semana)),
      rpc<F[]>('inventario'),
      todas('lista_pedidos', { p_estados: ['preparado', 'facturado', 'no_cumplido'], p_desde: semana }, 3),
      datosSupabase.gastosDelMes(mesDe(hoy())),
    ]);
    for (const c of cj) if (c.contado !== null && c.contado !== c.esperado && !c.revisada) {
      const d = c.contado - c.esperado;
      A.push({ ir: 'cajas', titulo: `${d < 0 ? 'Faltaron' : 'Sobraron'} ${gs(Math.abs(d))} Gs. en la caja`, detalle: `Caja N° ${c.numero} · ${c.cajero} · ${c.dia.slice(8)}/${c.dia.slice(5, 7)}`, grave: d < 0 });
    }
    const viejas = pc.filter(f => dia(f.emitida_en) < semana).sort((a, b) => String(a.emitida_en).localeCompare(b.emitida_en));
    if (viejas.length) {
      const dias = Math.round((Date.now() - new Date(viejas[0].emitida_en).getTime()) / 864e5);
      A.push({ ir: 'his', titulo: `${pl(viejas.length, 'factura', 'facturas')} sin cobrar hace más de una semana`, detalle: `${gs(viejas.reduce((t, f) => t + n(f.pendiente), 0))} Gs. · la más vieja, hace ${dias} días`, grave: true });
    }
    if (an.length) A.push({ ir: 'activ', titulo: `${pl(an.length, 'factura anulada', 'facturas anuladas')} en los últimos 7 días`, detalle: `${gs(an.reduce((t: number, f: F) => t + n(f.total), 0))} Gs.`, grave: false });
    const inc = peds.filter(p => n(p.incompletas) > 0);
    if (inc.length) A.push({ ir: null, titulo: pl(inc.length, 'pedido salió incompleto', 'pedidos salieron incompletos'), detalle: 'Pedido N° ' + inc.map(p => p.numero).join(', '), grave: false });
    const activos = inv.filter(p => p.activo && p.precio_venta != null);
    const pierde = activos.filter(p => { const c = n(p.costo_promedio); return c > 0 && (n(p.precio_venta) < c || (p.formas ?? []).some((f: F) => n(f.precio) < c * n(f.unidades))); });
    if (pierde.length) A.push({ ir: 'inv', titulo: `${pl(pierde.length, 'producto se vende', 'productos se venden')} perdiendo dinero`, detalle: pierde.slice(0, 2).map(p => p.nombre).join(', '), grave: true });
    const rep = activos.filter(p => n(p.stock) - n(p.reservado) <= n(p.stock_minimo));
    if (rep.length) A.push({ ir: 'inv', titulo: `${pl(rep.length, 'producto', 'productos')} por reponer`, detalle: rep.slice(0, 2).map(p => p.nombre).join(', ') + (rep.length > 2 ? ' y más' : ''), grave: false });
    if (gm.faltan.length) A.push({ ir: 'gast', titulo: `${pl(gm.faltan.length, 'gasto fijo', 'gastos fijos')} sin cargar este mes`, detalle: gm.faltan.map(g => g.tipo).join(', '), grave: false });
    const re = gm.retiros.filter(r => r.fecha.startsWith(mesDe(hoy())));
    if (re.length) A.push({ ir: 'gast', titulo: `${pl(re.length, 'retiro', 'retiros')} de caja para revisar`, detalle: '¿Fue un gasto o no?', grave: false });
    return A;
  },

  // ---------- Caja ----------
  async miCaja() { const c = await cajaAbierta(); return c && { numero: c.id, desde: hh(c.abierta) }; },
  async proximaCaja() {
    // El número lo pone el servidor; el cajero solo ve sus cajas, así que esto es una estimación para mostrar.
    const [x] = await q(sb().from('cajas').select('id').order('id', { ascending: false }).limit(1));
    return x ? n(x.id) + 1 : 1;
  },
  async abrirCaja(monto) {
    const id = await rpc<number>('abrir_caja', { p_monto: Math.round(monto) });
    return { numero: n(id), desde: hh(new Date()) };
  },
  async productos() { return (await todas('lista_productos', {})).map(producto); },
  async clientes() {
    const cs = await todas('lista_clientes', {});
    return cs.map(c => ({ id: c.id, nombre: c.nombre, ruc: c.ruc, razonSocial: c.razon_social, direccion: c.direccion, credito: n(c.credito_a_favor) }));
  },
  async crearCliente(nombre, ruc) {
    const id = uuid();
    const c = await q<F>(sb().from('clientes').insert({ id, nombre: nombre.trim(), ruc: vacio(ruc) }).select('id, nombre, ruc, razon_social, direccion').single());
    return { id: c.id, nombre: c.nombre, ruc: c.ruc, razonSocial: c.razon_social, direccion: c.direccion, credito: 0 };
  },
  async venderEnCaja(v) {
    const r = await rpc<F>('vender_en_caja', {
      p_id: v.id, p_items: v.items.map(i => ({ producto_id: i.productoId, forma_id: i.formaId, cantidad: i.cantidad })),
      p_pagos: v.pagos.map((p: { metodo: Metodo; monto: number }) => ({ metodo: p.metodo, monto: Math.round(p.monto) })),
      p_total: Math.round(v.total), p_cliente: v.clienteId, p_usar_credito: v.usarCredito,
    });
    return { facturaId: r.factura_id, numero: r.numero, total: n(r.total), creditoUsado: n(r.credito_usado) };
  },
  async retirarDinero(monto, motivo, entregadoA) { return n(await rpc('retirar_dinero', { p_monto: Math.round(monto), p_motivo: motivo, p_entregado_a: entregadoA })); },
  async verRetiro(id) {
    const r = await rpc<F>('ver_retiro', { p_id: id });
    return { id: n(r.id), cajaId: n(r.caja_id), monto: n(r.monto), fecha: r.fecha, motivo: r.motivo, cajero: r.cajero, entregadoA: r.entregado_a, negocio: r.negocio, ruc: r.ruc };
  },
  async facturasParaAnular() {
    const c = await cajaAbierta();
    if (!c) return [];
    const fs = await q(sb().from('facturas').select('id, numero, total').eq('caja_id', c.id).eq('estado', 'pagada').order('emitida_en', { ascending: false }));
    const ps = fs.length ? await q(sb().from('pagos').select('factura_id, metodo, monto, deshecho_en').in('factura_id', fs.map((f: F) => f.id))) : [];
    return fs.map((f: F) => ({ id: f.id, numero: f.numero, total: n(f.total), efectivo: vivos(ps).filter((p: F) => p.factura_id === f.id && p.metodo === 'efectivo').reduce((t: number, p: F) => t + n(p.monto), 0) }));
  },
  async anularFactura(id, motivo) { await rpc('anular_factura', { p_factura: id, p_motivo: motivo }); },
  async sifenDeFactura(id) {
    const [x] = await q<F>(sb().from('sifen_documentos').select('estado, aprobado_en, receptor_ruc, factura:facturas(cliente_ruc)')
      .eq('factura_id', id).eq('tipo_de', 1).limit(1));
    if (!x) return null;
    const ruc = String(x.receptor_ruc ?? x.factura?.cliente_ruc ?? '').trim();
    return { estado: x.estado, aprobadoEn: x.aprobado_en ?? null, sinNombre: /^(44444401(-7)?)?$/.test(ruc) } satisfies EstadoFE;
  },
  async cerrarCaja(contado) { await rpc('cerrar_caja', { p_contado: Math.round(contado) }); },

  // ---------- Facturar y cobrar ----------
  async pedidosParaFacturar() {
    const lista = await todas('lista_pedidos', { p_estados: ['preparado', 'facturado'], p_desde: masDias(hoy(), -90) }, 5);
    const vistos = await Promise.all(lista.map(p => rpc<F>('ver_pedido', { p_id: p.id })));
    const facts = await Promise.all(vistos.map(p => (p.factura ? rpc<F>('ver_factura', { p_id: p.factura.id }) : null)));
    const pc = new Map<string, number>((await rpc<F[]>('por_cobrar')).map(f => [f.factura_id, n(f.pendiente)]));
    const cr = await q(sb().from('creditos_cliente').select('cliente_id, monto'));
    const credito = (id: string | null) => cr.filter((k: F) => k.cliente_id === id).reduce((t: number, k: F) => t + n(k.monto), 0);
    const h = hoy(), out: PedidoFact[] = [];
    vistos.forEach((p, k) => {
      const f = facts[k];
      const porId = new Map<number, F>((p.items ?? []).map((i: F) => [n(i.producto_id), i]));
      if (p.estado === 'facturado') {
        if (!f) return;
        const hoyDev = (f.devoluciones ?? []).some((d: F) => dia(d.creada_en) === h);
        const pagos = vivos(f.pagos ?? []), cobro = pagos.filter((x: F) => x.metodo !== 'credito_a_favor').pop();
        if (!(f.estado === 'por_cobrar' || (f.pagada_en && dia(f.pagada_en) === h) || hoyDev)) return;
        const items: LineaFactura[] = (f.items ?? []).map((i: F) => ({ id: String(i.id), productoId: n(i.producto_id), codigo: porId.get(n(i.producto_id))?.codigo ?? '', producto: i.descripcion, foto: porId.get(n(i.producto_id))?.foto ?? null, forma: i.forma_nombre, unidades: n(i.unidades), cantidad: n(i.cantidad), precio: n(i.precio), devuelto: n(i.devuelto) }));
        out.push({
          id: p.id, numero: n(p.numero), cliente: p.cliente?.nombre ?? '', vendedor: p.vendedor ?? '', hora: hh(p.recibido_en), nota: p.nota, creditoCliente: credito(p.cliente_id), items,
          factura: {
            id: f.id, numero: f.numero, dia: dia(f.emitida_en), estado: f.estado, total: n(f.total),
            usado: pagos.filter((x: F) => x.metodo === 'credito_a_favor').reduce((t: number, x: F) => t + n(x.monto), 0),
            devuelto: (f.devoluciones ?? []).reduce((t: number, d: F) => t + n(d.monto), 0), pendiente: pc.get(f.id) ?? 0,
            cobro: cobro ? { metodo: cobro.metodo, monto: n(cobro.monto), dia: dia(cobro.creado_en) } : null, conDevolucion: (f.devoluciones ?? []).length > 0,
          },
        });
      } else {
        out.push({
          id: p.id, numero: n(p.numero), cliente: p.cliente?.nombre ?? '', vendedor: p.vendedor ?? '', hora: hh(p.recibido_en), nota: p.nota, creditoCliente: credito(p.cliente_id), factura: null,
          items: (p.items ?? []).filter((i: F) => n(i.cantidad_preparada) > 0).map((i: F) => ({ id: i.id, productoId: n(i.producto_id), codigo: i.codigo, producto: i.producto, foto: i.foto, forma: i.forma_nombre, unidades: n(i.unidades), cantidad: n(i.cantidad_preparada), precio: n(i.precio), devuelto: 0 })),
        });
      }
    });
    return out;
  },
  async facturarPedido(id) {
    const r = await rpc<F>('facturar_pedido', { p_id: id });
    return { facturaId: r.factura_id, numero: r.numero, total: n(r.total), creditoUsado: n(r.credito_usado), pendiente: n(r.pendiente) };
  },
  async porCobrar() {
    const fs = await rpc<F[]>('por_cobrar');
    const [ps, ns] = await Promise.all([
      fs.length ? q(sb().from('pedidos').select('id, numero').in('id', fs.map(f => f.pedido_id).filter(Boolean))) : Promise.resolve([] as F[]),
      nombres(fs.map(f => n(f.vendedor_id))),
    ]);
    return fs.filter(f => f.pedido_id).map(f => ({ id: f.factura_id, numero: f.numero, pedido: n(ps.find((p: F) => p.id === f.pedido_id)?.numero), cliente: f.cliente, vendedor: ns.get(n(f.vendedor_id)) ?? '', dia: dia(f.emitida_en), pendiente: n(f.pendiente) }));
  },
  async cobrosDeMiCaja() {
    const c = await cajaAbierta();
    if (!c) return [];
    const ps = vivos(await q(sb().from('pagos').select('factura_id, metodo, monto, deshecho_en').eq('caja_id', c.id)));
    const fs = ps.length ? await q(sb().from('facturas').select('id, cliente_nombre, vendedor_id, pedido_id').in('id', ps.map((p: F) => p.factura_id)).not('pedido_id', 'is', null)) : [];
    const ns = await nombres(fs.map((f: F) => n(f.vendedor_id)));
    return fs.map((f: F) => {
      const mis = ps.filter((p: F) => p.factura_id === f.id);
      return { id: f.id, cliente: f.cliente_nombre, vendedor: ns.get(n(f.vendedor_id)) ?? '', metodo: mis[0]?.metodo ?? 'efectivo', monto: mis.reduce((t: number, p: F) => t + n(p.monto), 0) };
    });
  },
  async recibirCobros(c) {
    const r = await rpc<F>('recibir_cobros', { p_cobros: c.map(x => ({ factura_id: x.facturaId, metodo: x.metodo })) });
    return { facturas: n(r.facturas), total: n(r.total), efectivo: n(r.efectivo) };
  },
  async deshacerCobro(id) { await rpc('deshacer_cobro', { p_factura: id }); },

  // ---------- Devoluciones ----------
  async facturasParaDevolver(texto) {
    const t = texto.trim() || null;
    const [pag, por] = await Promise.all([
      rpc<F>('lista_facturas', { p_texto: t, p_estado: 'pagada', p_limite: 30 }),
      rpc<F>('lista_facturas', { p_texto: t, p_estado: 'por_cobrar', p_limite: 30 }),
    ]);
    const fs = [...pag.filas, ...por.filas] as F[];
    const ps = fs.length ? await q(sb().from('pedidos').select('id, numero').in('id', fs.map(f => f.pedido_id).filter(Boolean))).catch(() => [] as F[]) : [];
    return fs.sort((a, b) => String(b.numero).localeCompare(a.numero)).slice(0, 30).map((f): DocDevolucion => ({
      id: f.id, numero: f.numero, cliente: f.cliente_nombre, conCliente: f.cliente_id != null,
      detalle: f.pedido_id ? `Pedido ${ps.find((p: F) => p.id === f.pedido_id)?.numero ?? ''} · ${f.vendedor ?? ''}` : 'Venta en caja', pagada: f.estado === 'pagada',
    }));
  },
  async verParaDevolver(id) {
    const f = await rpc<F>('ver_factura', { p_id: id });
    if (!f) throw new ErrorCys('FACTURA_NO_ENCONTRADA');
    const ids = (f.items ?? []).map((i: F) => n(i.producto_id));
    const ps = ids.length ? await q(sb().from('productos').select('id, codigo, foto').in('id', ids)) : [];
    const [pe] = f.pedido_id ? await q(sb().from('pedidos').select('numero').eq('id', f.pedido_id)) : [null];
    return {
      id: f.id, numero: f.numero, cliente: f.cliente_nombre, conCliente: f.cliente_id != null, pagada: f.estado === 'pagada',
      detalle: f.pedido_id ? `Pedido ${pe?.numero ?? ''} · ${f.vendedor ?? ''}` : 'Venta en caja',
      items: (f.items ?? []).map((i: F) => { const p = ps.find((x: F) => n(x.id) === n(i.producto_id)); return { id: String(i.id), productoId: n(i.producto_id), codigo: p?.codigo ?? '', producto: i.descripcion, foto: p?.foto ?? null, forma: i.forma_nombre, unidades: n(i.unidades), cantidad: n(i.cantidad), precio: n(i.precio), devuelto: n(i.devuelto) }; }),
    };
  },
  async registrarDevolucion(facturaId, items, motivo, destino) {
    const r = await rpc<F>('registrar_devolucion', { p_factura: facturaId, p_items: items.map(i => ({ factura_item_id: Number(i.itemId), cantidad: i.cantidad })), p_motivo: motivo, p_destino: destino });
    return { monto: n(r.monto) };
  },
  async ultimasDevoluciones() {
    const ds = await q(sb().from('devoluciones').select('factura_id, destino, monto, creada_en').order('id', { ascending: false }).limit(5));
    const fs = ds.length ? await q(sb().from('facturas').select('id, cliente_nombre').in('id', ds.map((d: F) => d.factura_id))) : [];
    const DEST: Record<string, string> = { efectivo: 'Efectivo', credito_a_favor: 'Crédito a favor', descuento_deuda: 'Se descontó de la deuda' };
    return ds.map((d: F) => ({ cliente: fs.find((f: F) => f.id === d.factura_id)?.cliente_nombre ?? '', hora: hh(d.creada_en), destino: DEST[d.destino] ?? d.destino, monto: n(d.monto) }));
  },

  // ---------- Cierres de caja ----------
  async cierresDeCaja() {
    const cs = await q(sb().from('cajas').select('*').order('id', { ascending: false }).limit(60));
    if (!cs.length) return [];
    const ids = cs.map((c: F) => c.id);
    const [rs, re, ps, fs, ds, ns] = await Promise.all([
      q(sb().from('caja_resultados').select('*').in('caja_id', ids)),
      q(sb().from('caja_retiros').select('caja_id, motivo, monto').in('caja_id', ids)),
      q(sb().from('pagos').select('caja_id, factura_id, metodo, monto, deshecho_en').in('caja_id', ids)),
      q(sb().from('facturas').select('id, caja_id, pedido_id, numero, total, estado, anulada_motivo').in('caja_id', ids)),
      q(sb().from('devoluciones').select('caja_id, factura_id, monto, destino').in('caja_id', ids)),
      nombres(cs.map((c: F) => n(c.cajero_id))),
    ]);
    const facturaDe = new Map<string, F>(fs.map((f: F) => [f.id, f]));
    const numeros = ds.length ? await q(sb().from('facturas').select('id, numero').in('id', ds.map((d: F) => d.factura_id))) : [];
    return cs.map((c: F): CierreCaja => {
      const id = n(c.id), r = rs.find((x: F) => n(x.caja_id) === id);
      const mp = vivos(ps).filter((p: F) => n(p.caja_id) === id && facturaDe.get(p.factura_id)?.estado !== 'anulada');
      const suma = (l: F[]) => l.reduce((t, p) => t + n(p.monto), 0);
      const ef = mp.filter((p: F) => p.metodo === 'efectivo');
      const ventas = suma(ef.filter((p: F) => !facturaDe.get(p.factura_id)?.pedido_id));
      const cobros = suma(ef.filter((p: F) => facturaDe.get(p.factura_id)?.pedido_id));
      const retiros = [
        ...re.filter((x: F) => n(x.caja_id) === id).map((x: F) => ({ motivo: x.motivo, monto: n(x.monto) })),
        ...ds.filter((d: F) => n(d.caja_id) === id && d.destino === 'efectivo').map((d: F) => ({ motivo: 'Devolución ' + (numeros.find((f: F) => f.id === d.factura_id)?.numero ?? ''), monto: n(d.monto) })),
      ];
      const esperado = r ? n(r.efectivo_esperado) : n(c.monto_inicial) + ventas + cobros - suma(retiros);
      return {
        numero: id, dia: dia(c.abierta_en), cajero: ns.get(n(c.cajero_id)) ?? '', desde: hh(c.abierta_en), hasta: c.cerrada_en ? hh(c.cerrada_en) : null,
        inicial: n(c.monto_inicial), ventas, cobros, retiros, esperado, contado: c.cerrada_en ? n(c.efectivo_contado) : null,
        porMetodo: { transferencia: suma(mp.filter((p: F) => p.metodo === 'transferencia')), debito: suma(mp.filter((p: F) => p.metodo === 'tarjeta_debito')), credito: suma(mp.filter((p: F) => p.metodo === 'tarjeta_credito')) },
        anuladas: fs.filter((f: F) => n(f.caja_id) === id && f.estado === 'anulada').map((f: F) => ({ numero: f.numero, motivo: f.anulada_motivo ?? '', monto: n(f.total) })),
        revisada: !!r?.revisado_en || n(r?.diferencia) === 0,
      };
    });
  },
  async revisarCaja(numero) { await rpc('revisar_caja', { p_caja: numero }); },

  // ---------- Preparar ----------
  async pedidosParaPreparar() {
    const lista = await todas('lista_pedidos', { p_estados: ['enviado', 'preparando', 'preparado'] }, 5);
    const vistos = await Promise.all(lista.map(p => rpc<F>('ver_pedido', { p_id: p.id })));
    return vistos.map(p => ({
      id: p.id, numero: n(p.numero), estado: p.estado, cliente: p.cliente?.nombre ?? '', vendedor: p.vendedor ?? '', preparadorId: p.preparador_id ?? null,
      preparador: p.preparador ?? null, hora: hh(p.recibido_en), nota: p.nota, items: (p.items ?? []).map(lineaPedido),
    }));
  },
  async empezarPedido(id) { await rpc('empezar_pedido', { p_id: id }); },
  async prepararLinea(itemId, cantidad, motivo) { await rpc('preparar_linea', { p_item: itemId, p_cantidad: cantidad, p_motivo: motivo }); },
  async confirmarPedido(id) { return rpc('confirmar_pedido', { p_id: id }); },
  async devolverAPreparacion(id) { await rpc('devolver_a_preparacion', { p_id: id }); },

  // ---------- Inventario ----------
  async inventario() {
    const r = await rpc<F[]>('inventario');
    return r.map((p): ProductoInv => ({
      ...producto(p), precio: p.precio_venta == null ? null : n(p.precio_venta), stock: n(p.stock), reservado: n(p.reservado), minimo: n(p.stock_minimo), activo: !!p.activo,
      costo: Math.round(n(p.costo_promedio)), ultimoCosto: Math.round(n(p.ultimo_costo)), comision: n(p.comision_pct), ultimaCompra: p.ultima_compra ? dia(p.ultima_compra) : null,
    }));
  },
  async movimientos(despues) {
    const r = await rpc<F>('lista_movimientos', { p_despues: despues, p_limite: 30 });
    return {
      filas: r.filas.map((m: F) => ({ id: n(m.id), fecha: dm(m.creado_en), producto: m.producto, tipo: m.tipo, cantidad: n(m.cantidad), costo: Math.round(n(m.costo_unitario)), quedo: n(m.stock_despues), detalle: m.motivo ?? m.comprobante ?? null, quien: m.empleado })),
      siguiente: r.siguiente == null ? null : n(r.siguiente),
    };
  },
  async proveedores() { return (await q(sb().from('proveedores').select('id, nombre').eq('activo', true).order('nombre'))).map((p: F) => ({ id: n(p.id), nombre: p.nombre })); },

  // ---------- Pedidos y proveedores (administrador) ----------
  async pedidosAdm(desde, hasta) {
    const ps = await todas('lista_pedidos', { p_desde: desde, p_hasta: hasta }, 20);
    const fs = ps.length ? await q(sb().from('facturas').select('pedido_id, numero').in('pedido_id', ps.map(p => p.id)).neq('estado', 'anulada')) : [];
    return ps.map((p): PedidoAdm => ({
      id: p.id, numero: n(p.numero), estado: p.estado, dia: dia(p.recibido_en), hora: hh(p.recibido_en), cliente: p.cliente ?? '', vendedor: p.vendedor ?? '', preparador: p.preparador ?? null,
      lineas: n(p.lineas), total: n(p.total), preparado: p.confirmado_en ? n(p.total_preparado) : null, incompletas: p.confirmado_en ? n(p.incompletas) : 0,
      factura: fs.find((f: F) => f.pedido_id === p.id)?.numero ?? null,
    }));
  },
  async verPedidoAdm(id) {
    const p = await rpc<F>('ver_pedido', { p_id: id });
    if (!p) throw new ErrorCys('PEDIDO_NO_ENCONTRADO');
    const items = p.items ?? [];
    const total = items.reduce((t: number, i: F) => t + n(i.cantidad) * n(i.precio), 0);
    const prep = items.reduce((t: number, i: F) => t + n(i.cantidad_preparada) * n(i.precio), 0);
    return {
      id: p.id, numero: n(p.numero), estado: p.estado, dia: dia(p.recibido_en), hora: hh(p.recibido_en), cliente: p.cliente?.nombre ?? '', vendedor: p.vendedor ?? '', preparador: p.preparador ?? null,
      lineas: items.length, total, preparado: p.confirmado_en ? prep : null, incompletas: p.confirmado_en ? items.filter((i: F) => n(i.cantidad_preparada) < n(i.cantidad)).length : 0,
      factura: p.factura?.numero ?? null, nota: p.nota, motivo: p.cancelado_motivo ?? null,
      items: items.map((i: F) => ({ producto: i.producto, forma: i.forma_nombre, unidades: n(i.unidades), cantidad: n(i.cantidad), preparada: i.cantidad_preparada ?? null, precio: n(i.precio), detalle: i.detalle, falta: i.motivo ?? null })),
    };
  },
  async cancelarPedidoAdm(id, motivo) { await rpc('cancelar_pedido', { p_id: id, p_motivo: motivo }); },
  async proveedoresAdm() {
    const [ps, cs] = await Promise.all([q(sb().from('proveedores').select('*').order('nombre')), q(sb().from('compras').select('proveedor_id, total, fecha'))]);
    return ps.map((p: F) => {
      const mis = cs.filter((c: F) => n(c.proveedor_id) === n(p.id));
      return { id: n(p.id), nombre: p.nombre, ruc: p.ruc, telefono: p.telefono, activo: !!p.activo, compras: mis.length, comprado: mis.reduce((t: number, c: F) => t + n(c.total), 0), ultima: mis.map((c: F) => c.fecha as string).sort().pop() ?? null };
    });
  },
  async comprasDe(proveedorId) {
    const cs = await q(sb().from('compras').select('id, fecha, factura, total, compra_items(cantidad, costo_unitario, productos(nombre))').eq('proveedor_id', proveedorId).order('fecha', { ascending: false }).order('id', { ascending: false }));
    return cs.map((c: F) => ({ id: n(c.id), fecha: c.fecha, factura: c.factura, total: n(c.total), items: (c.compra_items ?? []).map((i: F) => ({ producto: i.productos?.nombre ?? '', cantidad: n(i.cantidad), costo: Math.round(n(i.costo_unitario)) })) }));
  },
  async guardarProveedor(p) {
    const fila = { nombre: p.nombre.trim(), ruc: vacio(p.ruc), telefono: vacio(p.telefono) };
    if (p.id === null) return n((await q<F>(sb().from('proveedores').insert(fila).select('id').single())).id);
    await q(sb().from('proveedores').update(fila).eq('id', p.id));
    return p.id;
  },
  async activarProveedor(id, activo) { await q(sb().from('proveedores').update({ activo }).eq('id', id)); },
  async registrarCompra(c) {
    return n(await rpc('registrar_compra', { p_proveedor: c.proveedorId, p_factura: c.factura, p_fecha: hoy(), p_items: c.items.map(i => ({ producto_id: i.productoId, forma_id: i.formaId, cantidad: i.cantidad, costo: Math.round(i.costo) })) }));
  },
  async moverStock(productoId, tipo, cantidad, motivo) { return n(await rpc('mover_stock', { p_producto: productoId, p_tipo: tipo, p_cantidad: cantidad, p_motivo: motivo })); },
  async guardarProducto(p) {
    const j: Record<string, unknown> = {
      id: p.id, codigo: p.codigo, nombre: p.nombre, codigo_barras: p.barras, marca: p.marca, categoria: p.categoria, iva_pct: p.iva,
      precio_venta: p.precio, comision_pct: p.comision, stock_minimo: p.minimo, formas: p.formas,
    };
    if (p.foto !== undefined) j.foto = p.foto;
    return n(await rpc('guardar_producto', { p: j }));
  },
  async activarProducto(id, activo) { await rpc('activar_producto', { p_id: id, p_activo: activo }); },
  async comisionAVarios(ids, pct) { await rpc('comision_a_varios', { p_ids: ids, p_pct: pct }); },

  // ---------- Informe ----------
  async informe(desde, hasta, por) {
    const [ng, fi, ve, pr, ga] = await Promise.all([
      q<F>(sb().from('negocio').select('nombre').single()),
      rpc<F[]>('informe_ventas', { p_desde: desde, p_hasta: hasta, p_por: por }),
      rpc<F[]>('ventas_por_vendedor', { p_desde: desde, p_hasta: hasta }),
      rpc<F[]>('productos_mas_vendidos', { p_desde: desde, p_hasta: hasta, p_limite: 10 }),
      rpc<F[]>('informe_gastos', { p_desde: desde, p_hasta: hasta }),
    ]);
    return {
      negocio: ng.nombre, desde, hasta, por,
      filas: fi.map(f => ({ periodo: f.periodo, facturas: n(f.facturas), vendido: n(f.vendido), costo: n(f.costo), bruta: n(f.bruta), iva: n(f.iva), comision: n(f.comision), gastos: n(f.gastos), neta: n(f.neta), comisionesPagadas: n(f.comisiones_pagadas) })),
      vendedores: ve.map(v => ({ vendedor: v.vendedor, facturas: n(v.facturas), vendido: n(v.vendido), ganancia: n(v.ganancia), comision: n(v.comision), parte: n(v.parte) })),
      productos: pr.map(p => ({ puesto: n(p.puesto), producto: p.producto, unidades: n(p.unidades), vendido: n(p.vendido), ganancia: n(p.ganancia) })),
      gastos: ga.map(g => ({ tipo: g.tipo, cantidad: n(g.cantidad), monto: n(g.monto), yaDescontado: !!g.ya_descontado })),
    };
  },
  async porCobrarPorMes(meses) {
    const r = await rpc<F[]>('por_cobrar_por_mes', { p_meses: meses });
    return r.map(x => ({ mes: x.mes, monto: n(x.monto), facturas: n(x.facturas) })).sort((a, b) => a.mes.localeCompare(b.mes));
  },

  // ---------- Comisiones y pagos ----------
  async comisiones() {
    const r = await rpc<F[]>('comisiones_empleados');
    return r.map(c => ({ id: n(c.empleado_id), nombre: c.nombre, rol: c.rol, ganada: n(c.ganada), ganadaMes: n(c.ganada_mes), porCobrar: n(c.por_cobrar), pagado: n(c.pagado), saldo: n(c.saldo), ultimoPago: c.ultimo_pago ? dia(c.ultimo_pago) : null }));
  },
  async pagosDeEmpleado(empleadoId) {
    const r = await rpc<F[]>('pagos_de_empleado', { p_empleado: empleadoId });
    return r.map(p => ({ id: n(p.id), tipo: p.tipo, monto: n(p.monto), detalle: p.detalle, cajaId: p.caja_id ?? null, pagadoPor: p.pagado_por, fecha: dia(p.creado_en) }));
  },
  async cajasAbiertas() { return (await rpc<F[]>('cajas_abiertas')).map(c => ({ id: n(c.caja_id), cajero: c.cajero, efectivo: n(c.efectivo) })); },
  async pagarEmpleado(p) { return n(await rpc('pagar_empleado', { p_empleado: p.empleadoId, p_tipo: p.tipo, p_monto: Math.round(p.monto), p_caja: p.cajaId, p_detalle: vacio(p.detalle) })); },
};
