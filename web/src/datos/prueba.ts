// Datos de prueba en memoria, para armar las pantallas sin tocar Supabase.
// Se reemplaza por la capa de Supabase sin cambiar las pantallas.
// Copia las reglas del servidor (db/03 y db/05) para que los avisos salgan igual.
import {
  ErrorCys, type CajaAbierta, type Cliente, type Contadores, type Cuenta, type Datos, type FacturaDeCaja,
  type Negocio, type Producto, type Retiro, type Rol, type Agrupar, type FilaInforme, type Informe, type CobrarMes,
  type ComisionEmpleado, type PagoEmpleado, type TipoPago, type CajaParaPagar,
  type PedidoPrep, type LineaPedido, type MotivoFalta,
  type ProductoInv, type Movimiento, type Proveedor, type TipoMovimiento,
} from './tipos';

const CUENTAS: (Cuenta & { clave: string; bloqueada?: boolean })[] = [
  { id: 1, nombre: 'Administrador', usuario: 'admin', rol: 'administrador', debeCambiarClave: false, clave: 'prueba' },
  { id: 2, nombre: 'Ana', usuario: 'ana', rol: 'cajero', debeCambiarClave: false, clave: 'prueba' },
  { id: 3, nombre: 'Luis', usuario: 'luis', rol: 'preparador', debeCambiarClave: false, clave: 'prueba' },
  { id: 4, nombre: 'Marcos', usuario: 'marcos', rol: 'vendedor', debeCambiarClave: false, clave: 'prueba' },
  { id: 6, nombre: 'Pedro', usuario: 'pedro', rol: 'cajero', debeCambiarClave: false, clave: 'prueba', bloqueada: true },
];

const NEGOCIO: Negocio = { nombre: 'Distribuidora CyS', ruc: null, direccion: 'Carapeguá', telefono: null, pausaMinutos: 15, retiroMaximo: null };

// Los mismos artículos del prototipo
const FORMAS: Record<string, [string, number, number][]> = {
  Z001: [['docena', 12, 174000]], B002: [['paquete', 12, 33000]], A004: [['caja', 12, 158000]],
};
const CAT: Record<string, string> = { A: 'Almacén', B: 'Bebidas', L: 'Limpieza', Z: 'Calzados' };
let idForma = 1;
const PRODUCTOS: Producto[] = ([
  ['A001', 'Arroz tipo 1 · 5 kg', 38500, 40, 10], ['A002', 'Azúcar · 1 kg', 7200, 60, 10], ['A003', 'Aceite de girasol · 900 ml', 14500, 36, 10],
  ['A004', 'Yerba mate · 500 g', 13800, 50, 5], ['A005', 'Fideo tallarín · 400 g', 4900, 80, 10], ['A006', 'Harina de trigo · 1 kg', 5600, 70, 5],
  ['B001', 'Gaseosa cola · 2 L', 12500, 48, 10], ['B002', 'Agua sin gas · 500 ml', 3000, 96, 10], ['L001', 'Detergente · 750 ml', 8900, 30, 10],
  ['L002', 'Jabón en polvo · 800 g', 15900, 24, 10], ['L003', 'Lavandina · 1 L', 6500, 0, 10], ['Z001', 'Zapatilla floreada 34/39', 15000, 60, 10],
] as [string, string, number, number, 0 | 5 | 10][]).map(([codigo, nombre, precio, libre, iva], i) => ({
  id: i + 1, codigo, barras: null, nombre, marca: null, categoria: CAT[codigo[0]], unidad: codigo === 'Z001' ? 'par' : 'unidad',
  iva, precio, libre, foto: null,
  formas: (FORMAS[codigo] ?? []).map(([n, u, p]) => ({ id: idForma++, nombre: n, unidades: u, precio: p })),
}));

const CLIENTES: Cliente[] = ([
  ['Despensa San Juan', '4521367-0', 'Juan Ramírez', 'Ruta 1 km 82, Carapeguá'],
  ['Autoservicio Ramos', '80067452-3', 'Autoservicio Ramos S.R.L.', 'Av. San Roque 540, Carapeguá'],
  ['Kiosco Lili', '5102834-1', 'Liliana Duarte', 'Calle Escuela San José 115, Carapeguá'],
  ['Despensa Ña Elsa', '2765190-4', 'Elsa Benítez', 'Barrio Santa Rosa, Quiindy'],
  ['Copetín El Paso', '3897452-6', 'María Giménez', 'Terminal de ómnibus, local 4, Carapeguá'],
]).map(([nombre, ruc, razonSocial, direccion], i) => ({ id: 'c' + (i + 1), nombre, ruc, razonSocial, direccion, credito: 0 }));

interface Venta { id: string; numero: string; total: number; efectivo: number; usado: number; clienteId: string | null; items: { p: Producto; u: number }[]; anulada?: boolean }
interface Caja { numero: number; desde: string; inicial: number; ventas: Venta[]; retiros: Retiro[] }

const SESION = 'cys-prueba-sesion';
const espera = () => new Promise(r => setTimeout(r, 120));
const publica = ({ clave: _c, bloqueada: _b, ...c }: (typeof CUENTAS)[number]): Cuenta => c;
const yo = () => CUENTAS.find(x => x.id === Number(sessionStorage.getItem(SESION)) && !x.bloqueada);
const hora = () => new Date().toLocaleString('es-PY', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

let caja: Caja | null = null;
let proxima = 77, correlativo = 1235, idRetiro = 1;
const efectivo = (c: Caja) => c.inicial + c.ventas.filter(v => !v.anulada).reduce((t, v) => t + v.efectivo, 0) - c.retiros.reduce((t, r) => t + r.monto, 0);
const laCaja = () => { if (!caja) throw new ErrorCys('PRIMERO_ABRI_LA_CAJA'); return caja; };

// ---- Historial inventado para el informe: ventas de los últimos dos años, iguales en cada carga ----
interface Linea { v: number; p: number; q: number; vendido: number; costo: number; iva: number; com: number }
const VENDEDORES = ['Marcos', 'Sofía', 'Venta en caja'];
const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fechaDe = (t: string) => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); };
const azar = (semilla: number) => () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const DIAS = new Map<string, { facturas: number; lineas: Linea[] }>();
function ventasDel(dia: string) {
  let r = DIAS.get(dia);
  if (r) return r;
  const f = fechaDe(dia), hoy = new Date();
  r = { facturas: 0, lineas: [] };
  if (f <= hoy && f.getDay() !== 0 && (hoy.getTime() - f.getTime()) < 731 * 864e5) {
    const a = azar(f.getFullYear() * 400 + f.getMonth() * 32 + f.getDate());
    r.facturas = 6 + Math.floor(a() * 13);
    for (let n = 0; n < r.facturas; n++) {
      const v = Math.floor(a() * 3);
      for (let k = 1 + Math.floor(a() * 4); k > 0; k--) {
        const p = Math.floor(a() * PRODUCTOS.length), pr = PRODUCTOS[p], q = 2 + Math.floor(a() * 22);
        const vendido = pr.precio * q, costo = Math.round(vendido * (0.78 + a() * 0.08));
        const iva = pr.iva ? Math.round((vendido - costo) / (pr.iva === 10 ? 11 : 21)) : 0;
        const com = v === 2 ? 0 : Math.round(vendido * 0.02);
        r.lineas.push({ v, p, q, vendido, costo, iva, com });
      }
    }
  }
  DIAS.set(dia, r);
  return r;
}
/** Gastos fijos de cada mes, cargados en su día. */
function gastosFijos(dia: string) {
  const f = fechaDe(dia), a = azar(f.getFullYear() * 13 + f.getMonth());
  if (f > new Date()) return [] as [string, number][];
  const d = f.getDate();
  return ([[1, 'Alquiler', 2500000], [5, 'Luz', 600000 + Math.round(a() * 300) * 1000], [15, 'Combustible', 700000 + Math.round(a() * 400) * 1000]] as [number, string, number][])
    .filter(x => x[0] === d).map(x => [x[1], x[2]] as [string, number]);
}

// ---- Empleados y sus pagos (comisiones, adelantos, sueldos) ----
const EMPLEADOS: { id: number; nombre: string; rol: Rol; v?: number }[] = [
  { id: 4, nombre: 'Marcos', rol: 'vendedor', v: 0 }, { id: 5, nombre: 'Sofía', rol: 'vendedor', v: 1 },
  { id: 2, nombre: 'Ana', rol: 'cajero' }, { id: 6, nombre: 'Pedro', rol: 'cajero' }, { id: 3, nombre: 'Luis', rol: 'preparador' },
];
const NOMBRE_PAGO: Record<TipoPago, string> = {
  comision: 'Comisión', adelanto_comision: 'Adelanto de comisión', sueldo: 'Sueldo', adelanto_sueldo: 'Adelanto de sueldo', otro: 'Pago a empleado',
};
interface Pago extends PagoEmpleado { empleadoId: number; dia: string }
let PAGOS: Pago[] | null = null;
let idPago = 1;
/** Comisión ganada por un vendedor por día, con las ventas inventadas. */
const comisionDelDia = (v: number, dia: string) => ventasDel(dia).lineas.reduce((t, l) => t + (l.v === v ? l.com : 0), 0);
/** Lo de antes: cada mes pasado se pagó la comisión el día 5 del mes siguiente y los sueldos el día 10. */
function pagos(): Pago[] {
  if (PAGOS) return PAGOS;
  PAGOS = [];
  const hoy = new Date(), ini = new Date(hoy.getFullYear(), hoy.getMonth() - 24, 1);
  for (const m = new Date(ini); m < new Date(hoy.getFullYear(), hoy.getMonth(), 1); m.setMonth(m.getMonth() + 1)) {
    const fin = new Date(m.getFullYear(), m.getMonth() + 1, 0), d5 = new Date(m.getFullYear(), m.getMonth() + 1, 5), d10 = new Date(m.getFullYear(), m.getMonth() + 1, 10);
    for (const e of EMPLEADOS) {
      if (e.v !== undefined && d5 <= hoy) {
        let t = 0;
        for (const x = new Date(m); x <= fin; x.setDate(x.getDate() + 1)) t += comisionDelDia(e.v, isoDe(x));
        if (t > 0) PAGOS.push({ id: idPago++, empleadoId: e.id, tipo: 'comision', monto: t, detalle: null, cajaId: null, pagadoPor: 'Administrador', fecha: isoDe(d5) + 'T09:00', dia: isoDe(d5) });
      }
      if (e.v === undefined && e.id !== 6 && d10 <= hoy) {
        PAGOS.push({ id: idPago++, empleadoId: e.id, tipo: 'sueldo', monto: e.rol === 'cajero' ? 2900000 : 2700000, detalle: null, cajaId: null, pagadoPor: 'Administrador', fecha: isoDe(d10) + 'T09:00', dia: isoDe(d10) });
      }
    }
  }
  return PAGOS;
}
/** Caja abierta para pagar cuando esta sesión no abrió ninguna. */
const CAJA_DEMO = { id: 76, cajero: 'Ana', efectivo: 1250000 };

// ---- Pedidos para preparar: los mismos del prototipo. Lo ya preparado está apartado (descontado de libre). ----
type Ped = Omit<PedidoPrep, 'items'> & { items: Omit<LineaPedido, 'libre'>[] };
let idLinea = 1;
const PEDIDOS: Ped[] = ([
  [1041, 0, 'Marcos', '08:20', 'enviado', null, [['A001', 6, null], ['A003', 30, null], ['B001', 12, null]]],
  [1042, 1, 'Marcos', '08:55', 'preparando', 3, [['A003', 24, null], ['A004', 10, 10], ['A005', 24, null], ['L001', 6, null],
    ['Z001', 2, null, 'docena', '6 del 35, 6 del 36, 12 del 38']]],
  [1043, 2, 'Sofía', '09:10', 'enviado', null, [['B001', 24, null], ['B002', 24, null]]],
  [1045, 4, 'Marcos', '10:05', 'preparado', 3, [['A003', 12, 8], ['A001', 3, 3]]],
  [1046, 0, 'Sofía', '10:30', 'no_cumplido', 3, [['L002', 6, 0]]],
] as [number, number, string, string, PedidoPrep['estado'], number | null, [string, number, number | null, string?, string?][]][])
  .map(([numero, cl, vendedor, hora, estado, prep, l]) => ({
    id: 'p' + numero, numero, estado, cliente: CLIENTES[cl].nombre, vendedor, hora, nota: null,
    preparadorId: prep, preparador: prep ? CUENTAS.find(c => c.id === prep)!.nombre : null,
    items: l.map(([cod, cantidad, preparada, fn, detalle]) => {
      const p = PRODUCTOS.find(x => x.codigo === cod)!, f = fn ? p.formas.find(x => x.nombre === fn)! : null;
      return {
        id: 'i' + idLinea++, productoId: p.id, codigo: p.codigo, producto: p.nombre, foto: p.foto, forma: f?.nombre ?? null,
        unidades: f?.unidades ?? 1, cantidad, precio: f?.precio ?? p.precio, detalle: detalle ?? null, preparada,
        motivo: preparada !== null && preparada < cantidad ? 'no_hay' as MotivoFalta : null,
      };
    }).sort((a, b) => a.producto.localeCompare(b.producto) || a.unidades - b.unidades),
  }));
// Lo ya preparado está apartado: se descuenta de lo libre (el stock no cambia).
for (const p of PEDIDOS) if (p.estado === 'preparando' || p.estado === 'preparado')
  for (const l of p.items) if (l.preparada) PRODUCTOS.find(x => x.id === l.productoId)!.libre -= l.preparada * l.unidades;

// ---- Inventario: costos, comisión y aviso de cada producto (los del prototipo) ----
const INV = new Map<number, { costo: number; ultimo: number; comision: number; minimo: number; activo: boolean; sinPrecio?: boolean; compra: string | null }>(([
  ['A001', 31000, 31500, 2, 15], ['A002', 6200, 6200, 1.5, 20], ['A003', 11600, 11800, 2, 12], ['A004', 10400, 10700, 3, 15],
  ['A005', 3700, 3700, 3, 24], ['A006', 4300, 4300, 2.5, 20], ['B001', 9800, 9900, 2, 18], ['B002', 2050, 2050, 2, 48],
  ['L001', 6300, 6300, 4, 12], ['L002', 12100, 12100, 4, 30], ['L003', 4600, 4600, 4, 12], ['Z001', 10500, 10500, 3, 24],
] as [string, number, number, number, number][]).map(([c, costo, ultimo, comision, minimo]) =>
  [PRODUCTOS.find(p => p.codigo === c)!.id, { costo, ultimo, comision, minimo, activo: true, compra: null }]));
// Última compra de cada uno (días atrás), y un producto comprado hoy que todavía no tiene precio
const diasAtras = (n: number, h = '09:30') => { const d = new Date(); d.setDate(d.getDate() - n); return `${isoDe(d)}T${h}`; };
PRODUCTOS.forEach((p, i) => { INV.get(p.id)!.compra = p.codigo === 'A001' || p.codigo === 'A003' ? diasAtras(1, '15:15') : diasAtras(4 + i * 3); });
PRODUCTOS.push({ id: 13, codigo: 'G001', barras: null, nombre: 'Galletita surtida · 400 g', marca: null, categoria: 'Golosinas', unidad: 'unidad', iva: 10, precio: 0, libre: 24, foto: null, formas: [] });
INV.set(13, { costo: 9000, ultimo: 9000, comision: 0, minimo: 0, activo: false, sinPrecio: true, compra: diasAtras(0, '08:10') });
const reservado = (id: number) => PEDIDOS.reduce((t, p) => t + (p.estado === 'preparando' || p.estado === 'preparado'
  ? p.items.reduce((x, l) => x + (l.productoId === id ? (l.preparada ?? 0) * l.unidades : 0), 0) : 0), 0);
const stockDe = (id: number) => PRODUCTOS.find(p => p.id === id)!.libre + reservado(id);
const PROVEEDORES: Proveedor[] = [{ id: 1, nombre: 'Mayorista Central' }, { id: 2, nombre: 'Bebidas del Sur' }, { id: 3, nombre: 'Distribuidora Limpia' }];
const COMPRAS = new Set<string>(['1|001-002-0004410']);
let idMov = 1;
const ayer = (h: string) => { const d = new Date(); d.setDate(d.getDate() - 1); return `${isoDe(d)}T${h}`; };
const MOVS: Movimiento[] = ([
  ['10:20', 'B002', 'ajuste', -4, 2000, 96, 'Diferencia en el conteo'], ['15:15', 'A001', 'compra', 20, 31500, 40, 'Factura 001-002-0004410 · Mayorista Central'],
  ['15:15', 'A003', 'compra', 24, 11800, 36, 'Factura 001-002-0004410 · Mayorista Central'], ['16:40', 'L001', 'averiado', -2, 6300, 30, 'Se rompieron en el depósito'],
] as [string, string, TipoMovimiento, number, number, number, string][]).map(([h, c, tipo, cantidad, costo, quedo, detalle]) => ({
  id: idMov++, fecha: ayer(h), producto: PRODUCTOS.find(p => p.codigo === c)!.nombre, tipo, cantidad, costo, quedo, detalle, quien: 'Administrador',
})).reverse();
const ahoraIso = () => { const d = new Date(); return `${isoDe(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Mueve el stock (lo libre) y anota el movimiento, como movimientos_stock. */
function mover(p: Producto, tipo: TipoMovimiento, cantidad: number, detalle: string | null, costo?: number) {
  if (!cantidad) return;
  p.libre += cantidad;
  MOVS.unshift({ id: idMov++, fecha: ahoraIso(), producto: p.nombre, tipo, cantidad, costo: Math.round(costo ?? INV.get(p.id)!.costo),
    quedo: stockDe(p.id), detalle, quien: yo()?.nombre ?? '' });
}
const admin = () => { const c = yo(); if (c?.rol !== 'administrador') throw new ErrorCys('NO_AUTORIZADO'); return c; };
let idProducto = 100;

const MOTIVOS: MotivoFalta[] = ['no_hay', 'no_llego', 'danado', 'otro'];
/** Rol que puede preparar (app.entrar('preparador','administrador')). */
const preparador = () => { const c = yo(); if (!c || (c.rol !== 'preparador' && c.rol !== 'administrador')) throw new ErrorCys('NO_AUTORIZADO'); return c; };
/** app.pedido_en_preparacion con la corrección de db/05. */
function enPreparacion(p: Ped | undefined, quien: number) {
  if (!p) throw new ErrorCys('PEDIDO_NO_ENCONTRADO');
  if (p.estado !== 'preparando') throw new ErrorCys('EL_PEDIDO_NO_SE_ESTA_PREPARANDO');
  if (p.preparadorId === null) throw new ErrorCys('PRIMERO_EMPEZA_EL_PEDIDO');
  if (p.preparadorId !== quien) throw new ErrorCys('LO_PREPARA_OTRO', p.preparador ?? '');
  return p;
}

export const datosPrueba: Datos = {
  async sesion() { const c = yo(); return c ? publica(c) : null; },
  async entrar(usuario, clave) {
    await espera();
    const c = CUENTAS.find(x => x.usuario === usuario.trim().toLowerCase());
    if (!c || c.clave !== clave) throw new ErrorCys('USUARIO_O_CLAVE');
    if (c.bloqueada) throw new ErrorCys('CUENTA_BLOQUEADA');
    sessionStorage.setItem(SESION, String(c.id));
    return publica(c);
  },
  async salir() { sessionStorage.removeItem(SESION); },
  async reanudar(usuario, clave) {
    await espera();
    const c = yo();
    if (!c || c.usuario !== usuario.trim().toLowerCase() || c.clave !== clave) throw new ErrorCys('USUARIO_O_CLAVE');
  },
  async negocio() { return { ...NEGOCIO }; },
  async guardarNegocio(d) {
    await espera();
    admin();
    const t = (x: string) => x.trim().slice(0, 80) || null;
    const nombre = t(d.nombre);
    if (!nombre) throw new ErrorCys('FALTA_EL_NOMBRE_DEL_NEGOCIO');
    Object.assign(NEGOCIO, { nombre, ruc: t(d.ruc), direccion: t(d.direccion), telefono: t(d.telefono) });
  },
  async contadores(_rol: Rol): Promise<Contadores> { return { facturar: 2, cobrar: 4, preparar: PEDIDOS.filter(p => p.estado === 'enviado' || p.estado === 'preparando').length, avisos: 7 }; },

  async miCaja(): Promise<CajaAbierta | null> { return caja && { numero: caja.numero, desde: caja.desde }; },
  async proximaCaja() { return proxima; },
  async abrirCaja(monto) {
    await espera();
    if (!(monto > 0)) throw new ErrorCys('ESCRIBI_EL_MONTO_INICIAL');
    if (caja) throw new ErrorCys('YA_TENES_UNA_CAJA_ABIERTA');
    caja = { numero: proxima++, desde: hora(), inicial: monto, ventas: [], retiros: [] };
    return { numero: caja.numero, desde: caja.desde };
  },
  async productos() { return PRODUCTOS.filter(p => INV.get(p.id)?.activo !== false).map(p => ({ ...p, formas: [...p.formas] })); },
  async clientes() { return CLIENTES.map(c => ({ ...c })); },
  async crearCliente(nombre, ruc) {
    await espera();
    if (CLIENTES.some(c => c.ruc && c.ruc.split('-')[0] === ruc.split('-')[0])) throw new ErrorCys('RUC_REPETIDO');
    const c: Cliente = { id: 'c' + (CLIENTES.length + 1), nombre, ruc, razonSocial: null, direccion: null, credito: 0 };
    CLIENTES.push(c);
    return { ...c };
  },
  async venderEnCaja(v) {
    await espera();
    const c = laCaja();
    const repetida = c.ventas.find(x => x.id === v.id);
    if (repetida) return { facturaId: repetida.id, numero: repetida.numero, total: repetida.total, creditoUsado: repetida.usado };
    const lineas = v.items.map(i => {
      const p = PRODUCTOS.find(x => x.id === i.productoId);
      const f = p?.formas.find(x => x.id === i.formaId);
      if (!p || (i.formaId && !f) || !(i.cantidad >= 1)) throw new ErrorCys('PRODUCTO_NO_DISPONIBLE');
      return { p, u: i.cantidad * (f?.unidades ?? 1), s: i.cantidad * (f?.precio ?? p.precio) };
    });
    const falta = lineas.filter(l => lineas.filter(x => x.p === l.p).reduce((t, x) => t + x.u, 0) > l.p.libre);
    if (falta.length) throw new ErrorCys('STOCK_INSUFICIENTE', falta[0].p.nombre);
    const total = lineas.reduce((t, l) => t + l.s, 0);
    if (total !== v.total) throw new ErrorCys('CAMBIO_UN_PRECIO', String(total));
    const cli = CLIENTES.find(x => x.id === v.clienteId);
    if (v.clienteId && !cli) throw new ErrorCys('CLIENTE_NO_DISPONIBLE');
    const usado = v.usarCredito && cli ? Math.min(cli.credito, total) : 0;
    if (v.pagos.some(p => !(p.monto > 0))) throw new ErrorCys('PAGO_NO_VALIDO');
    if (v.pagos.reduce((t, p) => t + p.monto, 0) !== total - usado) throw new ErrorCys('EL_PAGO_NO_COINCIDE', String(total - usado));
    if (cli) cli.credito -= usado;
    const numero = '001-001-' + String(correlativo++).padStart(7, '0');
    lineas.forEach(l => mover(l.p, 'venta', -l.u, 'Factura ' + numero));
    c.ventas.push({ id: v.id, numero, total, usado, clienteId: v.clienteId, items: lineas.map(({ p, u }) => ({ p, u })),
      efectivo: v.pagos.filter(p => p.metodo === 'efectivo').reduce((t, p) => t + p.monto, 0) });
    return { facturaId: v.id, numero, total, creditoUsado: usado };
  },
  async retirarDinero(monto, motivo, entregadoA) {
    await espera();
    if (!(monto > 0)) throw new ErrorCys('ESCRIBI_EL_MONTO');
    if (!motivo.trim()) throw new ErrorCys('FALTA_EL_MOTIVO');
    if (entregadoA.trim().length < 2) throw new ErrorCys('FALTA_QUIEN_LO_LLEVA');
    if (NEGOCIO.retiroMaximo && monto > NEGOCIO.retiroMaximo) throw new ErrorCys('RETIRO_MUY_GRANDE', String(NEGOCIO.retiroMaximo));
    const c = laCaja();
    if (monto > efectivo(c)) throw new ErrorCys('NO_HAY_SUFICIENTE_EFECTIVO');
    const r: Retiro = { id: idRetiro++, cajaId: c.numero, monto, fecha: new Date().toISOString(), motivo: motivo.trim(),
      cajero: yo()?.nombre ?? '', entregadoA: entregadoA.trim(), negocio: NEGOCIO.nombre, ruc: NEGOCIO.ruc };
    c.retiros.push(r);
    return r.id;
  },
  async verRetiro(id) {
    const r = caja?.retiros.find(x => x.id === id);
    if (!r) throw new ErrorCys('RETIRO_NO_ENCONTRADO');
    return { ...r };
  },
  async facturasParaAnular(): Promise<FacturaDeCaja[]> {
    return laCaja().ventas.filter(v => !v.anulada).reverse().map(v => ({ id: v.id, numero: v.numero, total: v.total, efectivo: v.efectivo }));
  },
  async anularFactura(id, motivo) {
    await espera();
    if (!motivo.trim()) throw new ErrorCys('FALTA_EL_MOTIVO');
    const c = laCaja(), v = c.ventas.find(x => x.id === id && !x.anulada);
    if (!v) throw new ErrorCys('ESA_FACTURA_NO_SE_PUEDE_ANULAR');
    if (v.efectivo > efectivo(c)) throw new ErrorCys('NO_HAY_SUFICIENTE_EFECTIVO');
    v.anulada = true;
    v.items.forEach(i => mover(i.p, 'anulacion', i.u, `Factura ${v.numero} anulada`));
    const cli = CLIENTES.find(x => x.id === v.clienteId);
    if (cli) cli.credito += v.usado;
  },
  async cerrarCaja(contado) {
    await espera();
    if (!(contado >= 0)) throw new ErrorCys('CONTA_EL_EFECTIVO');
    laCaja();
    caja = null;
  },

  // ---- Preparar pedidos ----
  async pedidosParaPreparar() {
    await espera();
    preparador();
    return PEDIDOS.filter(p => ['enviado', 'preparando', 'preparado', 'no_cumplido'].includes(p.estado)).map(p => ({
      ...p, items: p.items.map(l => ({ ...l, libre: PRODUCTOS.find(x => x.id === l.productoId)!.libre })),
    }));
  },
  async empezarPedido(id) {
    await espera();
    const c = preparador(), p = PEDIDOS.find(x => x.id === id);
    if (!p) throw new ErrorCys('PEDIDO_NO_ENCONTRADO');
    if (p.estado === 'preparando') {
      if (p.preparadorId === c.id) return;
      // solo se toma el de otro si es el administrador o si esa persona ya no trabaja
      const otro = CUENTAS.find(x => x.id === p.preparadorId);
      if (c.rol !== 'administrador' && otro && !otro.bloqueada) throw new ErrorCys('LO_PREPARA_OTRO', otro.nombre);
    } else if (p.estado !== 'enviado') throw new ErrorCys('EL_PEDIDO_YA_NO_SE_PREPARA');
    p.estado = 'preparando'; p.preparadorId = c.id; p.preparador = c.nombre;
  },
  async prepararLinea(itemId, cantidad, motivo) {
    await espera();
    const c = preparador(), p = PEDIDOS.find(x => x.items.some(l => l.id === itemId));
    enPreparacion(p, c.id);
    const l = p!.items.find(x => x.id === itemId)!, pr = PRODUCTOS.find(x => x.id === l.productoId)!;
    if (cantidad !== null && (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > l.cantidad)) throw new ErrorCys('CANTIDAD_NO_VALIDA');
    if (motivo !== null && !MOTIVOS.includes(motivo)) throw new ErrorCys('CANTIDAD_NO_VALIDA');
    const mas = ((cantidad ?? 0) - (l.preparada ?? 0)) * l.unidades;
    if (mas > pr.libre) throw new ErrorCys('STOCK_INSUFICIENTE', String(Math.floor(pr.libre / l.unidades) + (l.preparada ?? 0)));
    pr.libre -= mas;
    l.preparada = cantidad;
    l.motivo = cantidad !== null && cantidad < l.cantidad ? motivo : null;
  },
  async confirmarPedido(id) {
    await espera();
    const c = preparador(), p = enPreparacion(PEDIDOS.find(x => x.id === id), c.id);
    if (p.items.some(l => l.preparada === null)) throw new ErrorCys('FALTAN_PRODUCTOS_POR_MARCAR');
    if (p.items.some(l => l.preparada! < l.cantidad && !l.motivo)) throw new ErrorCys('FALTA_EL_MOTIVO');
    p.estado = p.items.some(l => l.preparada! > 0) ? 'preparado' : 'no_cumplido';
    return p.estado as 'preparado' | 'no_cumplido';
  },
  async devolverAPreparacion(id) {
    await espera();
    const c = yo();
    if (!c || c.rol === 'vendedor') throw new ErrorCys('NO_AUTORIZADO');
    const p = PEDIDOS.find(x => x.id === id);
    // db/07: también el preparador, y también el no cumplido
    if (!p || (p.estado !== 'preparado' && p.estado !== 'no_cumplido')) throw new ErrorCys('EL_PEDIDO_NO_ESTA_PARA_FACTURAR');
    p.estado = 'preparando'; p.preparadorId = null; p.preparador = null;
  },

  // ---- Inventario ----
  async inventario(): Promise<ProductoInv[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    return PRODUCTOS.map(p => {
      const i = INV.get(p.id)!;
      return { ...p, precio: i.sinPrecio ? null : p.precio, formas: [...p.formas], stock: stockDe(p.id), reservado: reservado(p.id), minimo: i.minimo, activo: i.activo,
        costo: i.costo, ultimoCosto: i.ultimo, comision: i.comision, ultimaCompra: i.compra };
    }).sort((a, b) => a.codigo.localeCompare(b.codigo));
  },
  async movimientos(despues) {
    await espera();
    if (yo()?.rol !== 'administrador') return { filas: [], siguiente: null };
    const l = MOVS.filter(m => despues === null || m.id < despues), n = 30;
    return { filas: l.slice(0, n).map(m => ({ ...m })), siguiente: l.length > n ? l[n - 1].id : null };
  },
  async proveedores() { admin(); return PROVEEDORES.map(p => ({ ...p })); },
  async registrarCompra({ proveedorId, factura, items }) {
    await espera();
    admin();
    const f = factura.trim();
    if (!f) throw new ErrorCys('FALTA_EL_NUMERO_DE_FACTURA');
    if (!PROVEEDORES.some(p => p.id === proveedorId)) throw new ErrorCys('ELEGI_EL_PROVEEDOR');
    const l = items.map(x => {
      const p = PRODUCTOS.find(y => y.id === x.productoId), fo = x.formaId === null ? null : p?.formas.find(y => y.id === x.formaId);
      if (!p || fo === undefined || !Number.isInteger(x.cantidad) || x.cantidad < 1 || x.cantidad > 1000000 || !Number.isInteger(x.costo) || x.costo <= 0) throw new ErrorCys('REVISA_LOS_PRODUCTOS');
      const u = fo?.unidades ?? 1;
      return { p, q: x.cantidad * u, c: Math.round(x.costo / u * 100) / 100 };
    });
    if (!l.length) throw new ErrorCys('REVISA_LOS_PRODUCTOS');
    if (COMPRAS.has(proveedorId + '|' + f)) throw new ErrorCys('ESA_FACTURA_YA_ESTA_CARGADA');
    COMPRAS.add(proveedorId + '|' + f);
    const prov = PROVEEDORES.find(p => p.id === proveedorId)!.nombre;
    for (const x of [...l].sort((a, b) => a.p.id - b.p.id)) {
      const i = INV.get(x.p.id)!, antes = stockDe(x.p.id);
      i.costo = Math.round((antes * i.costo + x.q * x.c) / (antes + x.q) * 100) / 100;
      i.ultimo = x.c;
      i.compra = ahoraIso();
      mover(x.p, 'compra', x.q, `Factura ${f} · ${prov}`, x.c);
    }
    return COMPRAS.size;
  },
  async moverStock(productoId, tipo, cantidad, motivo) {
    await espera();
    admin();
    const p = PRODUCTOS.find(x => x.id === productoId);
    if (!p) throw new ErrorCys('PRODUCTO_NO_DISPONIBLE');
    if (!['ajuste', 'averiado', 'devolucion_proveedor'].includes(tipo) || !Number.isInteger(cantidad) || cantidad < 0 || (cantidad === 0 && tipo !== 'ajuste')) throw new ErrorCys('CANTIDAD_NO_VALIDA');
    if (!motivo.trim()) throw new ErrorCys('FALTA_EL_MOTIVO');
    const st = stockDe(p.id), re = reservado(p.id), v = tipo === 'ajuste' ? cantidad - st : -cantidad;
    if (v === 0) return st;
    if (st + v < re) throw new ErrorCys('HAY_PRODUCTOS_APARTADOS_PARA_PEDIDOS', String(re));
    if (st + v < 0) throw new ErrorCys('STOCK_INSUFICIENTE');
    mover(p, tipo, v, motivo.trim());
    return st + v;
  },
  async guardarProducto(g) {
    await espera();
    admin();
    const cod = g.codigo.trim().toUpperCase(), nom = g.nombre.trim(), cat = g.categoria.trim(), bar = g.barras?.trim() || null, mar = g.marca?.trim() || null;
    if (g.id === null && !cod) throw new ErrorCys('FALTA_EL_CODIGO');
    if (!nom) throw new ErrorCys('FALTA_EL_NOMBRE');
    if (!cat) throw new ErrorCys('FALTA_LA_CATEGORIA');
    if (g.precio !== null && !(g.precio > 0)) throw new ErrorCys('FALTA_EL_PRECIO');
    if (cod.length > 12 || nom.length > 60 || (bar?.length ?? 0) > 20 || (mar?.length ?? 0) > 30 || cat.length > 30 || (g.precio ?? 0) > 1e10
      || !(g.minimo >= 0 && g.minimo <= 1e6) || ![0, 5, 10].includes(g.iva) || (g.foto?.length ?? 0) > 1500000) throw new ErrorCys('DATOS_DEL_PRODUCTO');
    if (!(g.comision >= 0 && g.comision <= 100)) throw new ErrorCys('COMISION_NO_VALIDA');
    if (bar && PRODUCTOS.some(x => x.barras === bar && x.id !== g.id)) throw new ErrorCys('BARRAS_REPETIDO');
    if (g.formas.some(f => !f.nombre.trim() || f.nombre.length > 20 || !Number.isInteger(f.unidades) || f.unidades < 2 || f.unidades > 100000 || !(f.precio > 0) || f.precio > 1e10)) throw new ErrorCys('FORMA_NO_VALIDA');
    if (new Set(g.formas.map(f => f.nombre.trim().toLowerCase())).size < g.formas.length) throw new ErrorCys('FORMA_REPETIDA');
    let p = g.id === null ? undefined : PRODUCTOS.find(x => x.id === g.id);
    if (g.id !== null && !p) throw new ErrorCys('PRODUCTO_NO_DISPONIBLE');
    if (!p && PRODUCTOS.some(x => x.codigo === cod)) throw new ErrorCys('CODIGO_REPETIDO');
    const costo = p ? INV.get(p.id)!.costo : 0;
    const inv0 = p ? INV.get(p.id)! : undefined;
    if (inv0 && !inv0.sinPrecio && g.precio === null) throw new ErrorCys('FALTA_EL_PRECIO');
    if (costo > 0) {
      if (g.precio !== null && g.precio < Math.ceil(costo)) throw new ErrorCys('PRECIO_MENOR_AL_COSTO', String(Math.ceil(costo)));
      const f = g.formas.find(f => f.precio < Math.ceil(costo * f.unidades));
      if (f) throw new ErrorCys('PRECIO_MENOR_AL_COSTO', String(Math.ceil(costo * f.unidades)));
    }
    if (!p) {
      p = { id: idProducto++, codigo: cod, barras: null, nombre: nom, marca: null, categoria: cat, unidad: 'unidad', iva: g.iva, precio: g.precio ?? 0, libre: 0, foto: null, formas: [] };
      PRODUCTOS.push(p);
      INV.set(p.id, { costo: 0, ultimo: 0, comision: 0, minimo: 0, activo: g.precio !== null, sinPrecio: g.precio === null, compra: null });
    }
    const viejas = p.formas;
    const iv = INV.get(p.id)!;
    if (iv.sinPrecio && g.precio !== null) { iv.sinPrecio = false; iv.activo = true; }   // al ponerle precio ya se vende
    Object.assign(p, { barras: bar, nombre: nom, marca: mar, categoria: cat, iva: g.iva, precio: g.precio ?? 0,
      ...(g.foto !== undefined ? { foto: g.foto } : {}),
      formas: g.formas.map(f => {
        const n = f.nombre.trim().toLowerCase(), v = viejas.find(x => x.nombre.toLowerCase() === n);
        return { id: v?.id ?? idForma++, nombre: n, unidades: f.unidades, precio: f.precio };
      }).sort((a, b) => a.unidades - b.unidades) });
    Object.assign(INV.get(p.id)!, { comision: Math.round(g.comision * 10) / 10, minimo: g.minimo });
    return p.id;
  },
  async activarProducto(id, activo) {
    await espera();
    admin();
    const i = INV.get(id);
    if (!i) throw new ErrorCys('PRODUCTO_NO_DISPONIBLE');
    if (activo && i.sinPrecio) throw new ErrorCys('FALTA_EL_PRECIO');
    if (!activo && reservado(id) > 0) throw new ErrorCys('HAY_PRODUCTOS_APARTADOS_PARA_PEDIDOS', String(reservado(id)));
    i.activo = activo;
  },
  async comisionAVarios(ids, pct) {
    await espera();
    admin();
    if (!(pct >= 0 && pct <= 100)) throw new ErrorCys('COMISION_NO_VALIDA');
    if (!ids.length) throw new ErrorCys('ELEGI_LOS_PRODUCTOS');
    for (const id of ids) { const i = INV.get(id); if (i) i.comision = Math.round(pct * 10) / 10; }
  },

  async informe(desde: string, hasta: string, por: Agrupar): Promise<Informe> {
    await espera();
    const vacio: Informe = { negocio: NEGOCIO.nombre, desde, hasta, por, filas: [], vendedores: [], productos: [], gastos: [] };
    const d0 = fechaDe(desde), d1 = fechaDe(hasta), largo = Math.round((d1.getTime() - d0.getTime()) / 864e5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || !(largo >= 0)) throw new ErrorCys('FECHAS_MAL');
    if ((por === 'dia' && largo > 366) || largo > 3660) throw new ErrorCys('RANGO_MUY_LARGO');
    if (yo()?.rol !== 'administrador') return vacio;
    const filas = new Map<string, FilaInforme>(), ven = new Map<number, { f: number; v: number; g: number; c: number }>();
    const pro = new Map<number, { u: number; v: number; g: number }>(), gas = new Map<string, { n: number; m: number; d: boolean }>();
    const llave = (t: string) => (por === 'mes' ? t.slice(0, 8) + '01' : t);
    const gasto = (f: FilaInforme, tipo: string, m: number, descontado: boolean) => {
      if (descontado) f.comisionesPagadas += m; else f.gastos += m;
      const k = tipo + (descontado ? '|d' : ''), g = gas.get(k) ?? { n: 0, m: 0, d: descontado };
      g.n++; g.m += m; gas.set(k, g);
    };
    for (const x = por === 'mes' ? new Date(d0.getFullYear(), d0.getMonth(), 1) : new Date(d0); x <= d1;
      por === 'mes' ? x.setMonth(x.getMonth() + 1) : x.setDate(x.getDate() + 1)) {
      filas.set(isoDe(x), { periodo: isoDe(x), facturas: 0, vendido: 0, costo: 0, bruta: 0, iva: 0, comision: 0, gastos: 0, neta: 0, comisionesPagadas: 0 });
    }
    const porDia = new Map<string, Pago[]>();
    for (const p of pagos()) porDia.set(p.dia, [...(porDia.get(p.dia) ?? []), p]);
    for (const x = new Date(d0); x <= d1; x.setDate(x.getDate() + 1)) {
      const dia = isoDe(x), f = filas.get(llave(dia))!, r = ventasDel(dia);
      f.facturas += r.facturas;
      for (const [t, m] of gastosFijos(dia)) gasto(f, t, m, false);
      for (const p of porDia.get(dia) ?? []) gasto(f, NOMBRE_PAGO[p.tipo], p.monto, p.tipo === 'comision' || p.tipo === 'adelanto_comision');
      for (const l of r.lineas) {
        const g = l.vendido - l.costo - l.iva - l.com;
        f.vendido += l.vendido; f.costo += l.costo; f.iva += l.iva; f.comision += l.com;
        const e = ven.get(l.v) ?? { f: 0, v: 0, g: 0, c: 0 }; e.v += l.vendido; e.g += g; e.c += l.com; ven.set(l.v, e);
        const p = pro.get(l.p) ?? { u: 0, v: 0, g: 0 }; p.u += l.q; p.v += l.vendido; p.g += g; pro.set(l.p, p);
      }
      // facturas por vendedor: una por cada vez que empieza otra venta del mismo vendedor
      r.lineas.forEach((l, i) => { if (i === 0 || r.lineas[i - 1].v !== l.v) ven.get(l.v)!.f++; });
    }
    for (const f of filas.values()) { f.bruta = f.vendido - f.costo; f.neta = f.bruta - f.iva - f.comision - f.gastos; }
    const total = [...ven.values()].reduce((t, e) => t + e.v, 0);
    return {
      ...vacio, filas: [...filas.values()],
      vendedores: [...ven].sort((a, b) => b[1].v - a[1].v).map(([i, e]) => ({
        vendedor: VENDEDORES[i], facturas: e.f, vendido: e.v, ganancia: e.g, comision: e.c, parte: total ? Math.round(1000 * e.v / total) / 10 : 0,
      })),
      productos: [...pro].filter(x => x[1].u > 0).sort((a, b) => b[1].v - a[1].v).slice(0, 100).map(([i, p], n) => ({
        puesto: n + 1, producto: PRODUCTOS[i].nombre, unidades: p.u, vendido: p.v, ganancia: p.g,
      })),
      gastos: [...gas].map(([k, g]) => ({ tipo: k.replace('|d', ''), cantidad: g.n, monto: g.m, yaDescontado: g.d }))
        .sort((a, b) => Number(a.yaDescontado) - Number(b.yaDescontado) || b.monto - a.monto),
    };
  },

  async porCobrarPorMes(meses: number): Promise<CobrarMes[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    const hoy = new Date(), out: CobrarMes[] = [];
    // datos de prueba: queda sin cobrar parte de lo que los vendedores vendieron en los últimos 25 días del mes
    for (let k = Math.max(1, Math.min(meses, 36)) - 1; k >= 0; k--) {
      const ini = new Date(hoy.getFullYear(), hoy.getMonth() - k, 1);
      const fin = k === 0 ? hoy : new Date(hoy.getFullYear(), hoy.getMonth() - k + 1, 0);
      let monto = 0;
      for (let i = 0; i < 25; i++) {
        const d = new Date(fin); d.setDate(d.getDate() - i);
        for (const l of ventasDel(isoDe(d)).lineas) if (l.v !== 2) monto += l.vendido * (0.55 - i * 0.02);
      }
      monto = Math.round(monto / 100) * 100;
      out.push({ mes: isoDe(ini), monto, facturas: Math.round(monto / 380000) });
    }
    return out;
  },

  // ---- Comisiones y pagos a empleados ----
  async comisiones(): Promise<ComisionEmpleado[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    const hoy = new Date(), mes = isoDe(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
    return EMPLEADOS.map(e => {
      let ganada = 0, ganadaMes = 0;
      if (e.v !== undefined) for (const x = new Date(hoy.getFullYear(), hoy.getMonth() - 24, 1); x <= hoy; x.setDate(x.getDate() + 1)) {
        const dia = isoDe(x), c = comisionDelDia(e.v, dia);
        ganada += c; if (dia >= mes) ganadaMes += c;
      }
      const mios = pagos().filter(p => p.empleadoId === e.id);
      const pagado = mios.filter(p => p.tipo === 'comision' || p.tipo === 'adelanto_comision').reduce((t, p) => t + p.monto, 0);
      return {
        id: e.id, nombre: e.nombre, rol: e.rol, ganada, ganadaMes, porCobrar: e.v === undefined ? 0 : Math.round(ganadaMes * 0.35),
        pagado, saldo: ganada - pagado, ultimoPago: mios.length ? mios[mios.length - 1].fecha : null,
      };
    });
  },
  async pagosDeEmpleado(empleadoId) {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    return pagos().filter(p => p.empleadoId === empleadoId).slice(-50).reverse()
      .map(({ empleadoId: _e, dia: _d, ...p }) => p);
  },
  async cajasAbiertas(): Promise<CajaParaPagar[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    return caja ? [{ id: caja.numero, cajero: 'Ana', efectivo: efectivo(caja) }] : [{ ...CAJA_DEMO }];
  },
  async pagarEmpleado({ empleadoId, tipo, monto, cajaId, detalle }) {
    await espera();
    if (yo()?.rol !== 'administrador') throw new ErrorCys('NO_AUTORIZADO');
    const det = detalle.trim();
    if (!tipo || !NOMBRE_PAGO[tipo]) throw new ErrorCys('ELEGI_EL_TIPO_DE_PAGO');
    if (!Number.isInteger(monto) || monto <= 0) throw new ErrorCys('ESCRIBI_EL_MONTO');
    if (monto > 1000000000) throw new ErrorCys('MONTO_MUY_GRANDE');
    if (det.length > 120) throw new ErrorCys('DETALLE_MUY_LARGO');
    if (tipo === 'otro' && !det) throw new ErrorCys('FALTA_EL_DETALLE');
    const e = EMPLEADOS.find(x => x.id === empleadoId);
    if (!e) throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    if ((tipo === 'comision' || tipo === 'adelanto_comision') && e.rol !== 'vendedor') throw new ErrorCys('SOLO_LOS_VENDEDORES_TIENEN_COMISION');
    if (tipo === 'comision') {
      const s = (await this.comisiones()).find(x => x.id === empleadoId)!.saldo;
      if (monto > s) throw new ErrorCys('MAS_DE_LO_QUE_SE_LE_DEBE', String(Math.max(s, 0)));
    }
    if (cajaId !== null) {
      const c = caja && caja.numero === cajaId ? caja : CAJA_DEMO.id === cajaId && !caja ? null : undefined;
      if (c === undefined) throw new ErrorCys('ESA_CAJA_NO_ESTA_ABIERTA');
      const hay = c ? efectivo(c) : CAJA_DEMO.efectivo;
      if (monto > hay) throw new ErrorCys('NO_HAY_SUFICIENTE_EFECTIVO');
      if (c) c.retiros.push({ id: idRetiro++, cajaId: c.numero, monto, fecha: hora(), motivo: `${NOMBRE_PAGO[tipo]} a ${e.nombre}`, cajero: yo()!.nombre, entregadoA: e.nombre, negocio: NEGOCIO.nombre, ruc: NEGOCIO.ruc });
      else CAJA_DEMO.efectivo -= monto;
    }
    const ahora = new Date(), p: Pago = {
      id: idPago++, empleadoId, tipo, monto, detalle: det || null, cajaId, pagadoPor: yo()!.nombre,
      fecha: `${isoDe(ahora)}T${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`, dia: isoDe(ahora),
    };
    pagos().push(p);
    return p.id;
  },
};
