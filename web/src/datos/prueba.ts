// Datos de prueba en memoria, para armar las pantallas sin tocar Supabase.
// Se reemplaza por la capa de Supabase sin cambiar las pantallas.
// Copia las reglas del servidor (db/03 y db/05) para que los avisos salgan igual.
import {
  ErrorCys, type CajaAbierta, type Cliente, type Contadores, type Cuenta, type Datos, type FacturaDeCaja,
  type Negocio, type Producto, type Retiro, type Rol, type Agrupar, type FilaInforme, type Informe, type CobrarMes, type Aviso,
  type ComisionEmpleado, type PagoEmpleado, type TipoPago, type CajaParaPagar,
  type PedidoPrep, type LineaPedido, type MotivoFalta, type PedidoAdmVer,
  type ProductoInv, type Movimiento, type TipoMovimiento,
  type Gasto, type RetiroARevisar, type Empleado, type FacturaHis, type Actividad, type CierreCaja, type PedidoFact, type FacturaCobro, type DocDevolucion, type GrupoActividad, type Sesion, type EstadoEmpleado, type Permiso, type DatosEmpleado, type ClienteAdm,
  type DatosSifen, type DocSifen, type DocSifenAdm, type EstadoFE, type EstadoSifen, type TimbradoE,
} from './tipos';

type CuentaP = Cuenta & { clave: string; estado: EstadoEmpleado; telefono: string | null; correo: string | null; quitados: Permiso[]; ultimaVez: string | null };
const CUENTAS: CuentaP[] = ([
  [1, 'Administrador', 'admin', 'administrador', 'activo', '0981 400 100', 'Hoy, 07:58'],
  [2, 'Ana', 'ana', 'cajero', 'activo', '0982 115 320', 'Hoy, 07:40'],
  [3, 'Luis', 'luis', 'preparador', 'activo', null, 'Hoy, 07:15'],
  [4, 'Marcos', 'marcos', 'vendedor', 'activo', '0971 220 455', 'Hoy, 08:02'],
  [5, 'Sofía', 'sofia', 'vendedor', 'activo', '0985 610 902', 'Ayer, 17:30'],
  [6, 'Pedro', 'pedro', 'cajero', 'bloqueado', null, 'Hace 12 días'],
  [7, 'Rosa', 'rosa', 'vendedor', 'eliminado', null, null],
] as [number, string, string, Rol, EstadoEmpleado, string | null, string | null][]).map(([id, nombre, usuario, rol, estado, telefono, ultimaVez]) => ({
  id, nombre, usuario, rol, estado, telefono, ultimaVez, debeCambiarClave: false, clave: 'prueba', quitados: id === 5 ? ['ver_comision'] : [],
  correo: id === 2 ? 'ana@ejemplo.com' : id === 4 ? 'marcos@ejemplo.com' : null,
}));

const NEGOCIO: Negocio = { nombre: 'Distribuidora CyS', ruc: null, direccion: 'Carapeguá', telefono: null, pausaMinutos: 15, retiroMaximo: null, codigoParaAdmin: false };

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

type ClienteP = Cliente & { telefono: string | null; vendedorId: number | null; activo: boolean };
const CLIENTES: ClienteP[] = ([
  ['Despensa San Juan', '4521367-0', 'Juan Ramírez', 'Ruta 1 km 82, Carapeguá', '0981 552 310', 4, 0, 381000],
  ['Autoservicio Ramos', '80067452-3', 'Autoservicio Ramos S.R.L.', 'Av. San Roque 540, Carapeguá', '0521 432 100', 5, 15000, 0],
  ['Kiosco Lili', '5102834-1', 'Liliana Duarte', 'Calle Escuela San José 115, Carapeguá', null, 4, 0, 151000],
  ['Despensa Ña Elsa', '2765190-4', 'Elsa Benítez', 'Barrio Santa Rosa, Quiindy', '0975 118 204', null, 0, 0],
  ['Copetín El Paso', '3897452-6', 'María Giménez', 'Terminal de ómnibus, local 4, Carapeguá', null, 5, 0, 0],
  ['Almacén Don Toto', '1984532-7', 'Antonio Ayala', 'Compañía Laurelty, Carapeguá', null, null, 0, 0, false],
] as [string, string, string, string, string | null, number | null, number, number, boolean?][]).map(([nombre, ruc, razonSocial, direccion, telefono, vendedorId, credito, , activo], i) => ({
  id: 'c' + (i + 1), nombre, ruc, razonSocial, direccion, telefono, vendedorId, credito, activo: activo ?? true,
}));
const deCaja = ({ telefono: _t, vendedorId: _v, activo: _a, ...c }: ClienteP): Cliente => c;

interface Venta { id: string; numero: string; total: number; efectivo: number; usado: number; clienteId: string | null; items: { p: Producto; u: number }[]; anulada?: boolean; metodo?: string; dia?: string; motivo?: string; pagos?: { metodo: string; monto: number }[] }
interface Caja { numero: number; cajero: string; desde: string; inicial: number; ventas: Venta[]; retiros: Retiro[]; cobros: { facturaId: string; metodo: string; monto: number }[]; devs: { numero: string; monto: number }[] }

const SESION = 'cys-prueba-sesion';
const espera = () => new Promise(r => setTimeout(r, 120));
const publica = ({ id, nombre, usuario, rol, debeCambiarClave }: CuentaP): Cuenta => ({ id, nombre, usuario, rol, debeCambiarClave });
const yo = () => CUENTAS.find(x => x.id === Number(sessionStorage.getItem(SESION)) && x.estado === 'activo');
const hora = () => new Date().toLocaleString('es-PY', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

let caja: Caja | null = null;
let proxima = 77, correlativo = 10235, idRetiro = 1;
const efectivo = (c: Caja) => c.inicial + c.ventas.filter(v => !v.anulada).reduce((t, v) => t + v.efectivo, 0) - c.retiros.reduce((t, r) => t + r.monto, 0)
  + c.cobros.filter(x => x.metodo === 'efectivo').reduce((t, x) => t + x.monto, 0) - c.devs.reduce((t, d) => t + d.monto, 0);
const laCaja = () => { if (!caja) throw new ErrorCys('PRIMERO_ABRI_LA_CAJA'); return caja; };

// ---- Historial inventado para el informe: ventas de los últimos dos años, iguales en cada carga ----
interface Linea { v: number; p: number; q: number; vendido: number; costo: number; iva: number; com: number; f: number }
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
        r.lineas.push({ v, p, q, vendido, costo, iva, com, f: n });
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
/** Empleados a los que se les paga (todos menos el administrador y los eliminados). v: índice en VENDEDORES de las ventas inventadas. */
const empleadosPago = (): { id: number; nombre: string; rol: Rol; v?: number }[] => CUENTAS
  .filter(c => c.rol !== 'administrador' && c.estado !== 'eliminado')
  .map(c => ({ id: c.id, nombre: c.nombre, rol: c.rol, v: c.rol === 'vendedor' ? (c.id === 4 ? 0 : c.id === 5 ? 1 : -1) : undefined }));
const NOMBRE_PAGO: Record<TipoPago, string> = {
  comision: 'Comisión', adelanto_comision: 'Adelanto de comisión', sueldo: 'Sueldo', adelanto_sueldo: 'Adelanto de sueldo', otro: 'Pago a empleado',
};
interface Pago extends PagoEmpleado { empleadoId: number; dia: string }
let PAGOS: Pago[] | null = null;
let idPago = 1;
/** Comisión que ganó cada vendedor entre dos días: se gana al cobrar (app.comision). */
const comisionEntre = (vendedor: string, desde: string, hasta: string) => facturas()
  .reduce((t, f) => t + (f.vendedor === vendedor && f.cobro && f.cobro.dia >= desde && f.cobro.dia <= hasta ? comisionF(f) : 0), 0);
/** Lo de antes: cada mes pasado se pagó la comisión el día 5 del mes siguiente y los sueldos el día 10. */
function pagos(): Pago[] {
  if (PAGOS) return PAGOS;
  PAGOS = [];
  const hoy = new Date(), ini = new Date(hoy.getFullYear(), hoy.getMonth() - 24, 1);
  for (const m = new Date(ini); m < new Date(hoy.getFullYear(), hoy.getMonth(), 1); m.setMonth(m.getMonth() + 1)) {
    const fin = new Date(m.getFullYear(), m.getMonth() + 1, 0), d5 = new Date(m.getFullYear(), m.getMonth() + 1, 5), d10 = new Date(m.getFullYear(), m.getMonth() + 1, 10);
    for (const e of empleadosPago()) {
      if (e.v !== undefined && d5 <= hoy) {
        const t = comisionEntre(e.nombre, isoDe(m), isoDe(fin));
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
type Ped = Omit<PedidoPrep, 'items'> & { items: Omit<LineaPedido, 'libre'>[]; motivoCancelado?: string };
let idLinea = 1;
const PEDIDOS: Ped[] = ([
  [1041, 0, 'Marcos', '08:20', 'enviado', null, [['A001', 6, null], ['A003', 30, null], ['B001', 12, null]]],
  [1042, 1, 'Marcos', '08:55', 'preparando', 3, [['A003', 24, null], ['A004', 10, 10], ['A005', 24, null], ['L001', 6, null],
    ['Z001', 2, null, 'docena', '6 del 35, 6 del 36, 12 del 38']]],
  [1043, 2, 'Sofía', '09:10', 'enviado', null, [['B001', 24, null], ['B002', 24, null]]],
  [1044, 1, 'Sofía', '09:40', 'preparado', 3, [['B001', 12, 12], ['A002', 10, 10], ['L001', 4, 4]]],
  [1045, 4, 'Marcos', '10:05', 'preparado', 3, [['A003', 12, 8], ['A001', 3, 3]]],
  [1046, 0, 'Sofía', '10:30', 'no_cumplido', 3, [['L002', 6, 0]]],
  [1047, 3, 'Marcos', '11:15', 'cancelado', null, [['A002', 10, null], ['A006', 6, null]]],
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
PEDIDOS.find(p => p.numero === 1047)!.motivoCancelado = 'El cliente pidió anularlo';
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
PRODUCTOS.push({ id: 13, codigo: 'G001', barras: null, nombre: 'Galletita surtida · 400 g', marca: null, categoria: 'Golosinas', unidad: 'unidad', iva: 10, precio: 0, libre: 24, foto: null, formas: [] });
INV.set(13, { costo: 9000, ultimo: 9000, comision: 0, minimo: 0, activo: false, sinPrecio: true, compra: diasAtras(0, '08:10') });
const reservado = (id: number) => PEDIDOS.reduce((t, p) => t + (p.estado === 'preparando' || p.estado === 'preparado'
  ? p.items.reduce((x, l) => x + (l.productoId === id ? (l.preparada ?? 0) * l.unidades : 0), 0) : 0), 0);
const stockDe = (id: number) => PRODUCTOS.find(p => p.id === id)!.libre + reservado(id);
type ProvP = { id: number; nombre: string; ruc: string | null; telefono: string | null; activo: boolean };
const PROVEEDORES: ProvP[] = [
  { id: 1, nombre: 'Mayorista Central', ruc: '80012345-6', telefono: '021 555 120', activo: true },
  { id: 2, nombre: 'Bebidas del Sur', ruc: '80098765-1', telefono: '0981 300 450', activo: true },
  { id: 3, nombre: 'Distribuidora Limpia', ruc: '80045678-9', telefono: null, activo: true },
  { id: 4, nombre: 'Calzados Luque', ruc: '3456789-2', telefono: '0971 220 330', activo: false },
];
let idProv = 5;
/** Compras cargadas (compras + compra_items). cantidad en unidades; costo por unidad. */
type CompraP = { id: number; proveedorId: number; factura: string; fecha: string; items: { p: number; cantidad: number; costo: number }[] };
const COMPRAS: CompraP[] = [];
{ // las de antes: cada proveedor, cada dos o tres semanas, lo de su rubro
  const RUBRO: Record<number, string[]> = { 1: ['A001', 'A002', 'A003', 'A004', 'A005', 'A006'], 2: ['B001', 'B002'], 3: ['L001', 'L002', 'L003'], 4: ['Z001'] };
  const a = azar(11), COSTO: Record<string, number> = { A001: 31000, A002: 6200, A003: 11600, A004: 10400, A005: 3700, A006: 4300, B001: 9800, B002: 2050, L001: 6300, L002: 12100, L003: 4600, Z001: 10500 };
  let n = 4200;
  for (const [pid, cods] of Object.entries(RUBRO)) {
    for (let dias = +pid === 4 ? 200 : 170 - +pid * 3; dias > (+pid === 4 ? 90 : 3); dias -= 14 + Math.floor(a() * 8)) {
      const d = new Date(); d.setDate(d.getDate() - dias); if (d.getDay() === 0) d.setDate(d.getDate() + 1);
      const items = cods.filter(() => a() < 0.7).map(c => ({ p: PRODUCTOS.find(x => x.codigo === c)!.id, cantidad: 12 * (1 + Math.floor(a() * 4)), costo: Math.round(COSTO[c] * (0.96 + a() * 0.06) / 50) * 50 }));
      if (items.length) COMPRAS.push({ id: COMPRAS.length + 1, proveedorId: +pid, factura: `001-00${pid}-000${n++}`, fecha: isoDe(d), items });
    }
  }
  const d = new Date(); d.setDate(d.getDate() - 1);
  COMPRAS.push({ id: COMPRAS.length + 1, proveedorId: 1, factura: '001-002-0004410', fecha: isoDe(d), items: [{ p: 1, cantidad: 20, costo: 31500 }, { p: 3, cantidad: 24, costo: 11800 }] });
}
// La última compra de cada producto es la de su proveedor (la de ayer, a las 15:15)
for (const c of COMPRAS) for (const i of c.items) { const v = INV.get(i.p)!, f = c.factura === '001-002-0004410' ? `${c.fecha}T15:15` : `${c.fecha}T09:30`; if (!v.compra || f > v.compra) v.compra = f; }
const totalC = (c: CompraP) => c.items.reduce((t, i) => t + Math.round(i.cantidad * i.costo), 0);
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

// ---- Gastos: los fijos de cada mes y lo pagado a empleados (cada pago es un gasto que no se toca) ----
let GASTOS: Gasto[] | null = null;
let idGasto = 1;
function gastos(): Gasto[] {
  if (GASTOS) return GASTOS;
  GASTOS = [];
  const hoy = new Date(), mesHoy = isoDe(hoy).slice(0, 7);
  for (const x = new Date(hoy.getFullYear(), hoy.getMonth() - 24, 1); x <= hoy; x.setDate(x.getDate() + 1)) {
    const dia = isoDe(x);
    for (const [tipo, monto] of gastosFijos(dia)) {
      if (tipo === 'Luz' && dia.startsWith(mesHoy)) continue;   // así aparece en "Falta cargar"
      GASTOS.push({ id: idGasto++, tipo, detalle: tipo === 'Alquiler' ? 'Depósito' : null, monto, fecha: dia, todosLosMeses: tipo !== 'Combustible', dePago: false, yaDescontado: false, retiroId: null });
    }
  }
  for (const p of pagos()) GASTOS.push(gastoDePago(p));
  return GASTOS;
}
const gastoDePago = (p: Pago): Gasto => ({
  id: idGasto++, tipo: NOMBRE_PAGO[p.tipo], detalle: CUENTAS.find(c => c.id === p.empleadoId)?.nombre ?? null, monto: p.monto, fecha: p.dia,
  todosLosMeses: false, dePago: true, yaDescontado: p.tipo === 'comision' || p.tipo === 'adelanto_comision', retiroId: null,
});
const mesActual = () => isoDe(new Date()).slice(0, 8) + '01';
/** Retiros de caja: los de la caja de esta sesión y dos de cajas anteriores. es_gasto: sin decir (no está en el mapa), sí o no. */
const ES_GASTO = new Map<number, boolean>();
const RETIROS_DE_PAGO = new Set<number>();
function retiros(): RetiroARevisar[] {
  const hoy = new Date(), dia = (n: number) => { const d = new Date(hoy); d.setDate(Math.max(1, hoy.getDate() - n)); return isoDe(d); };
  return [
    ...(caja ? caja.retiros.filter(r => !RETIROS_DE_PAGO.has(r.id)).map(r => ({ id: r.id, caja: r.cajaId, fecha: isoDe(hoy), motivo: r.motivo, monto: r.monto })) : []),
    { id: 9001, caja: 76, fecha: dia(1), motivo: 'Combustible de la moto', monto: 80000 },
    { id: 9002, caja: 75, fecha: dia(2), motivo: 'Bolsas y cinta para embalar', monto: 45000 },
  ];
}
/** Gastos de todos los meses que el mes pasado se cargaron y este todavía no. */
function gastosQueFaltan() {
  const del = (m: string) => gastos().filter(g => g.fecha.startsWith(m)), d = new Date(), este = del(mesActual().slice(0, 7));
  return del(isoDe(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7))
    .filter(g => g.todosLosMeses && !g.dePago && !este.some(x => x.tipo === g.tipo && (x.detalle ?? '') === (g.detalle ?? '')));
}
/** Para revisar: lo mismo que avis() del prototipo, con los datos de siempre. */
function avisos(): Aviso[] {
  if (yo()?.rol !== 'administrador') return [];
  const A: Aviso[] = [], pl = (n: number, a: string, b: string) => (n === 1 ? `1 ${a}` : `${n} ${b}`), gs = (n: number) => n.toLocaleString('es-PY');
  const atras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDe(d); };
  const dd = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
  for (const c of cierres()) if (c.contado !== null && c.contado !== c.esperado && !c.revisada) {
    const d = c.contado - c.esperado;
    A.push({ ir: 'cajas', titulo: `${d < 0 ? 'Faltaron' : 'Sobraron'} ${gs(Math.abs(d))} Gs. en la caja`, detalle: `Caja N° ${c.numero} · ${c.cajero} · ${dd(c.dia)}`, grave: d < 0 });
  }
  const F = facturas(), viejas = F.filter(f => f.estado === 'por_cobrar' && f.dia < atras(7)).sort((a, b) => a.dia.localeCompare(b.dia));
  if (viejas.length) {
    const dias = Math.round((fechaDe(hoyIso()).getTime() - fechaDe(viejas[0].dia).getTime()) / 864e5);
    A.push({ ir: 'his', titulo: `${pl(viejas.length, 'factura', 'facturas')} sin cobrar hace más de una semana`, detalle: `${gs(viejas.reduce((t, f) => t + pendienteF(f), 0))} Gs. · la más vieja, hace ${dias} días`, grave: true });
  }
  const anuladas = F.filter(f => f.estado === 'anulada' && f.dia >= atras(7));
  if (anuladas.length) A.push({ ir: 'activ', titulo: `${pl(anuladas.length, 'factura anulada', 'facturas anuladas')} en los últimos 7 días`, detalle: `${gs(anuladas.reduce((t, f) => t + totalF(f), 0))} Gs.`, grave: false });
  const inc = PEDIDOS.filter(p => ['preparado', 'facturado', 'no_cumplido'].includes(p.estado) && p.items.some(l => (l.preparada ?? 0) < l.cantidad));
  if (inc.length) A.push({ ir: null, titulo: pl(inc.length, 'pedido salió incompleto', 'pedidos salieron incompletos'), detalle: 'Pedido N° ' + inc.map(p => p.numero).join(', '), grave: false });
  const activos = PRODUCTOS.filter(p => INV.get(p.id)?.activo);
  const pierde = activos.filter(p => { const c = INV.get(p.id)!.costo; return c > 0 && (p.precio < c || p.formas.some(f => f.precio < c * f.unidades)); });
  if (pierde.length) A.push({ ir: 'inv', titulo: `${pl(pierde.length, 'producto se vende', 'productos se venden')} perdiendo dinero`, detalle: pierde.slice(0, 2).map(p => p.nombre).join(', '), grave: true });
  const rep = activos.filter(p => p.libre <= INV.get(p.id)!.minimo);
  if (rep.length) A.push({ ir: 'inv', titulo: `${pl(rep.length, 'producto', 'productos')} por reponer`, detalle: rep.slice(0, 2).map(p => p.nombre).join(', ') + (rep.length > 2 ? ' y más' : ''), grave: false });
  const fj = gastosQueFaltan();
  if (fj.length) A.push({ ir: 'gast', titulo: `${pl(fj.length, 'gasto fijo', 'gastos fijos')} sin cargar este mes`, detalle: fj.map(g => g.tipo).join(', '), grave: false });
  const re = retiros().filter(r => r.fecha.startsWith(hoyIso().slice(0, 7)) && !ES_GASTO.has(r.id));
  if (re.length) A.push({ ir: 'gast', titulo: `${pl(re.length, 'retiro', 'retiros')} de caja para revisar`, detalle: '¿Fue un gasto o no?', grave: false });
  return A;
}
/** Lo que tiene pendiente un empleado: lo mismo que revisa app.cuidar_empleado. */
function pendiente(c: CuentaP) {
  const fac = c.rol === 'vendedor' ? facturas().filter(f => f.vendedor === c.nombre && f.estado === 'por_cobrar') : [];
  return {
    facturas: fac.length, deuda: fac.reduce((t, f) => t + pendienteF(f), 0),
    pedidos: c.rol === 'vendedor' ? PEDIDOS.filter(p => p.vendedor === c.nombre && ['enviado', 'preparando', 'preparado'].includes(p.estado)).length : 0,
    caja: c.rol === 'cajero' && c.id === 2 && caja !== null,
  };
}
const PERMISOS_DE: Record<Rol, Permiso[]> = { administrador: [], preparador: [], cajero: ['anular_factura', 'retirar_dinero', 'registrar_devolucion'], vendedor: ['crear_cliente', 'ver_comision'] };
const NOMBRE_PERMISO: Record<Permiso, string> = { anular_factura: 'anular facturas', retirar_dinero: 'retirar dinero de la caja', registrar_devolucion: 'registrar devoluciones', crear_cliente: 'cargar clientes nuevos', ver_comision: 'ver su comisión' };
const claveProvisoria = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
function laCuenta(id: number) { const c = CUENTAS.find(x => x.id === id); if (!c) throw new ErrorCys('EMPLEADO_NO_ENCONTRADO'); return c; }
function miClave(clave: string) { if (admin().clave !== clave) throw new ErrorCys('TU_CLAVE_NO_ES_ESA'); }
/** app.cuidar_empleado y app.cuidar_mi_cuenta. */
function cuidarEmpleado(c: CuentaP, rol: Rol, estado: EstadoEmpleado) {
  if (c.id === yo()?.id && (rol !== c.rol || estado !== c.estado)) throw new ErrorCys('NO_PODES_CAMBIAR_TU_PROPIA_CUENTA');
  if (c.rol === 'administrador' && c.estado === 'activo' && (rol !== 'administrador' || estado !== 'activo')
    && !CUENTAS.some(x => x.id !== c.id && x.rol === 'administrador' && x.estado === 'activo')) throw new ErrorCys('TIENE_QUE_QUEDAR_UN_ADMINISTRADOR');
  if ((estado === 'eliminado' && c.estado !== 'eliminado') || rol !== c.rol) {
    const p = pendiente(c);
    if (p.caja) throw new ErrorCys('TIENE_LA_CAJA_ABIERTA');
    if (p.facturas) throw new ErrorCys('TIENE_FACTURAS_POR_COBRAR');
    if (p.pedidos) throw new ErrorCys('TIENE_PEDIDOS_SIN_FACTURAR');
    if (CLIENTES.some(x => x.vendedorId === c.id && x.activo)) throw new ErrorCys('TIENE_CLIENTES_A_SU_NOMBRE');
  }
}
function datosEmpleado(d: DatosEmpleado, id: number | null) {
  const nombre = d.nombre.trim().replace(/\s+/g, ' '), usuario = d.usuario.trim().toLowerCase(), telefono = d.telefono.trim().slice(0, 20) || null;
  if (nombre.length < 2 || nombre.length > 60) throw new ErrorCys('FALTA_EL_NOMBRE');
  if (!/^[a-z0-9._-]{3,20}$/.test(usuario)) throw new ErrorCys('USUARIO_NO_VALIDO');
  if (CUENTAS.some(x => x.id !== id && x.usuario === usuario)) throw new ErrorCys('USUARIO_REPETIDO');
  if (CUENTAS.some(x => x.id !== id && x.estado !== 'eliminado' && x.nombre.toLowerCase() === nombre.toLowerCase())) throw new ErrorCys('NOMBRE_REPETIDO');
  if (!PERMISOS_DE[d.rol]) throw new ErrorCys('ELEGI_EL_ROL');
  const correo = d.correo.trim().toLowerCase() || null;
  if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new ErrorCys('CORREO_NO_VALIDO');
  if (correo && CUENTAS.some(x => x.id !== id && x.correo === correo)) throw new ErrorCys('CORREO_REPETIDO');
  return { nombre, usuario, telefono, correo, rol: d.rol };
}

// ---- Facturas: las inventadas de los dos últimos años (una por cada venta del día) y las que se hacen ahora ----
const NOMBRE_METODO: Record<string, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta_debito: 'Tarjeta de débito', tarjeta_credito: 'Tarjeta de crédito' };
/** costo: de cada cantidad (forma incluida), al facturar; pct: comisión del vendedor, en %. */
interface ItemF { id: string; p: Producto; forma: string | null; unidades: number; cantidad: number; precio: number; devuelto: number; costo: number; pct: number }
interface FacP {
  id: string; dia: string; hora: string; numero: string; clienteId: string | null; cliente: string; vendedor: string;   // vendedor 'Caja': venta en la caja
  pedido: number | null; pedidoId: string | null; caja: number | null; estado: FacturaHis['estado']; items: ItemF[];
  usado: number;                     // crédito a favor usado
  pago: string | null;               // cómo se pagó
  cobro: { caja: number | null; metodo: string; monto: number; dia: string } | null;   // cobro de lo entregado
  motivo: string | null; devs: number; devPaga: boolean;   // devoluciones; devPaga: alguna con crédito o dinero
}
let FACTURAS: FacP[] | null = null;
let idItem = 1;
const SIN_NOMBRE = 'Consumidor final (sin nombre)';
const totalF = (f: FacP) => f.items.reduce((t, i) => t + i.cantidad * i.precio, 0);
const netoF = (f: FacP) => f.items.reduce((t, i) => t + (i.cantidad - i.devuelto) * i.precio, 0);
const pendienteF = (f: FacP) => (f.estado === 'por_cobrar' ? Math.max(0, netoF(f) - f.usado) : 0);
/** Lo que deja cada línea que quedó vendida (sin lo devuelto; nada si se anuló). */
const cuentasF = (f: FacP) => f.estado === 'anulada' ? [] : f.items.filter(i => i.cantidad > i.devuelto).map(i => {
  const q = i.cantidad - i.devuelto, vendido = q * i.precio, costo = Math.round(q * i.costo);
  const iva = i.p.iva ? Math.round((vendido - costo) / (i.p.iva === 10 ? 11 : 21)) : 0;
  return { i, unidades: q * i.unidades, vendido, costo, iva, com: Math.round(vendido * i.pct / 100) };
});
const comisionF = (f: FacP) => cuentasF(f).reduce((t, x) => t + x.com, 0);
/** Costo y comisión de lo que se factura ahora. */
const costoYComision = (p: Producto, unidades: number, vendedor: boolean) => { const i = INV.get(p.id); return { costo: Math.round((i?.costo ?? 0) * unidades), pct: vendedor ? i?.comision ?? 0 : 0 }; };
const deudaDe = (clienteId: string) => facturas().reduce((t, f) => t + (f.clienteId === clienteId ? pendienteF(f) : 0), 0);
const hoyIso = () => isoDe(new Date());
const tresMeses = () => { const d = new Date(); d.setMonth(d.getMonth() - 3); return isoDe(d); };
function facturas(): FacP[] {
  if (FACTURAS) return FACTURAS;
  const L: FacP[] = [], hoy = new Date(), a = azar(7);
  for (const d = new Date(hoy.getFullYear() - 2, hoy.getMonth(), hoy.getDate()); d <= hoy; d.setDate(d.getDate() + 1)) {
    const dia = isoDe(d), r = ventasDel(dia);
    for (let n = 0; n < r.facturas; n++) {
      const lineas = r.lineas.filter(l => l.f === n);
      if (!lineas.length) continue;
      const v = lineas[0].v, x = a();
      const propios = CLIENTES.filter(c => c.vendedorId === (v === 0 ? 4 : 5));
      const cl = v === 2 ? (a() < 0.4 ? null : CLIENTES[Math.floor(a() * CLIENTES.length)]) : (propios.length && a() < 0.7 ? propios[Math.floor(a() * propios.length)] : CLIENTES[Math.floor(a() * CLIENTES.length)]);
      // lo entregado se cobra a los días: 6 de cada 10 en 1 día, 3 en menos de una semana, 1 en hasta 3 semanas; lo que cae hoy o después sigue por cobrar
      const y = a(), demora = y < 0.6 ? Math.floor(y / 0.6 * 2) : y < 0.9 ? 2 + Math.floor((y - 0.6) / 0.3 * 5) : 7 + Math.floor((y - 0.9) / 0.1 * 14);
      const cd = new Date(d); cd.setDate(cd.getDate() + demora); if (cd.getDay() === 0) cd.setDate(cd.getDate() + 1);
      const cobroDia = isoDe(cd);
      const estado: FacturaHis['estado'] = v === 2 && x < 0.008 ? 'anulada' : v !== 2 && x < 0.02 ? 'devuelta' : v !== 2 && cobroDia >= hoyIso() ? 'por_cobrar' : 'pagada';
      const metodo = v === 2 ? ['Efectivo', 'Efectivo', 'Efectivo', 'Transferencia', 'Tarjeta de débito', 'Tarjeta de crédito'][Math.floor(a() * 6)] : a() < 0.7 ? 'Efectivo' : 'Transferencia';
      const items = lineas.map(l => ({ id: 'f' + idItem++, p: PRODUCTOS[l.p], forma: null, unidades: 1, cantidad: l.q, precio: PRODUCTOS[l.p].precio, devuelto: estado === 'devuelta' ? l.q : 0,
        costo: l.costo / l.q, pct: v === 2 ? 0 : 2 }));
      const f: FacP = {
        id: '', dia, hora: `${String(8 + Math.floor(n * 9 / r.facturas)).padStart(2, '0')}:${String(Math.floor(a() * 60)).padStart(2, '0')}`, numero: '',
        clienteId: cl?.id ?? null, cliente: cl?.nombre ?? SIN_NOMBRE, vendedor: v === 2 ? 'Caja' : VENDEDORES[v], pedido: null, pedidoId: null, caja: null,
        estado, items, usado: 0, pago: estado === 'pagada' || v === 2 ? metodo : null, cobro: null,
        motivo: estado === 'anulada' ? 'Cobro repetido' : null, devs: estado === 'devuelta' ? 1 : 0, devPaga: false,
      };
      if (v !== 2 && estado === 'pagada') f.cobro = { caja: null, metodo, monto: netoF(f), dia: cobroDia };
      L.push(f);
    }
  }
  const primero = 10234 - L.length + 1;
  let pedido = 1040 - L.filter(f => f.vendedor !== 'Caja').length + 1;
  L.forEach((f, i) => { f.id = 'h' + i; f.numero = '001-001-' + String(primero + i).padStart(7, '0'); if (f.vendedor !== 'Caja') f.pedido = pedido++; });
  FACTURAS = L;
  return L;
}
const laFactura = (id: string) => { const f = facturas().find(x => x.id === id); if (!f) throw new ErrorCys('FACTURA_NO_ENCONTRADA'); return f; };
const nomItem = (i: ItemF) => i.p.nombre + (i.forma ? ` (${i.forma} de ${i.unidades})` : '');
const lineaF = (i: ItemF) => ({ id: i.id, productoId: i.p.id, codigo: i.p.codigo, producto: i.p.nombre, foto: i.p.foto, forma: i.forma, unidades: i.unidades, cantidad: i.cantidad, precio: i.precio, devuelto: i.devuelto });
const sinTilde = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** El cajero puede, salvo que el administrador le haya quitado el permiso (app.puede). */
function puede(k: Permiso) { const c = yo(); if (!c || (c.rol !== 'administrador' && c.rol !== 'cajero') || c.quitados.includes(k)) throw new ErrorCys('NO_AUTORIZADO'); return c; }
const cajero = () => { const c = yo(); if (!c || (c.rol !== 'administrador' && c.rol !== 'cajero')) throw new ErrorCys('NO_AUTORIZADO'); return c; };
interface DevP { cliente: string; hora: string; destino: string; monto: number }
const DEVS: DevP[] = [];

// ---- Cierres de caja: los de antes (Ana, una por día) y la que está abierta hoy ----
type CierreP = CierreCaja;
let CIERRES: CierreP[] | null = null;
let ABIERTA: CierreP | null = null;
const ddmm = (dia: string, h: string) => `${dia.slice(8)}/${dia.slice(5, 7)}, ${h}`;
function deLaCaja(F: FacP[], dia: string, n: number) {
  const ventas = F.filter(f => f.dia === dia && f.vendedor === 'Caja'), cobros = F.filter(f => f.vendedor !== 'Caja' && f.cobro?.dia === dia && f.cobro.monto > 0);
  ventas.forEach(f => { f.caja = n; }); cobros.forEach(f => { f.cobro!.caja = n; });
  const vivas = ventas.filter(f => f.estado !== 'anulada'), por = (m: string) => vivas.filter(f => f.pago === m).reduce((t, f) => t + netoF(f), 0);
  return {
    ventas: por('Efectivo'), cobros: cobros.filter(f => f.cobro!.metodo === 'Efectivo').reduce((t, f) => t + f.cobro!.monto, 0),
    porMetodo: { transferencia: por('Transferencia') + cobros.filter(f => f.cobro!.metodo === 'Transferencia').reduce((t, f) => t + f.cobro!.monto, 0), debito: por('Tarjeta de débito'), credito: por('Tarjeta de crédito') },
    anuladas: ventas.filter(f => f.estado === 'anulada').map(f => ({ numero: f.numero, motivo: f.motivo ?? '', monto: totalF(f) })),
  };
}
function cierres(): CierreP[] {
  if (CIERRES) return CIERRES;
  const F = facturas(), hoy = new Date(), a = azar(11), L: CierreP[] = [];
  let n = 75;
  for (let k = 1; k <= 60; k++) {
    const d = new Date(hoy); d.setDate(d.getDate() - k);
    if (d.getDay() === 0) continue;
    const dia = isoDe(d), x = deLaCaja(F, dia, n);
    const retiros = a() < 0.3 ? [{ motivo: 'Pago a proveedor', monto: 200000 }] : [];
    const esperado = 100000 + x.ventas + x.cobros - retiros.reduce((t, r) => t + r.monto, 0), r = a();
    const contado = r < 0.85 ? esperado : r < 0.95 ? esperado - 5000 : esperado + 2000;
    L.push({ numero: n--, dia, cajero: 'Ana', desde: ddmm(dia, '07:30'), hasta: ddmm(dia, '17:40'), inicial: 100000, ...x, retiros, esperado, contado, revisada: k > 14 });
  }
  const x = deLaCaja(F, isoDe(hoy), CAJA_DEMO.id);
  ABIERTA = { numero: CAJA_DEMO.id, dia: isoDe(hoy), cajero: CAJA_DEMO.cajero, desde: ddmm(isoDe(hoy), '07:30'), hasta: null, inicial: 100000, ...x,
    retiros: [], esperado: 100000 + x.ventas + x.cobros, contado: null, revisada: false };
  CIERRES = L;
  return L;
}
/** La caja de esta sesión, como cierre (contado null: sigue abierta). */
function cierreDe(c: Caja, contado: number | null): CierreP {
  const v = c.ventas.filter(x => !x.anulada), pm = (m: string) => v.reduce((t, x) => t + (x.pagos ?? []).filter(p => p.metodo === m).reduce((s, p) => s + p.monto, 0), 0);
  return {
    numero: c.numero, dia: hoyIso(), cajero: c.cajero, desde: c.desde, hasta: contado === null ? null : hora(), inicial: c.inicial,
    ventas: v.reduce((t, x) => t + x.efectivo, 0), cobros: c.cobros.filter(x => x.metodo === 'efectivo').reduce((t, x) => t + x.monto, 0),
    retiros: [...c.retiros.map(r => ({ motivo: r.motivo, monto: r.monto })), ...c.devs.map(d => ({ motivo: 'Devolución ' + d.numero, monto: d.monto }))],
    esperado: efectivo(c), contado,
    porMetodo: { transferencia: pm('transferencia') + c.cobros.filter(x => x.metodo === 'transferencia').reduce((t, x) => t + x.monto, 0), debito: pm('tarjeta_debito'), credito: pm('tarjeta_credito') },
    anuladas: c.ventas.filter(x => x.anulada).map(x => ({ numero: x.numero, motivo: x.motivo ?? '', monto: x.total })), revisada: false,
  };
}

// ---- Actividad (app.actividad): lo que hizo cada uno ----
let idLog = 1;
const LOG: Actividad[] = [];
let conSemilla = false;
function anota(grupo: GrupoActividad, que: string, detalle: string, monto = 0) {
  semillaLog();
  const d = new Date();
  LOG.unshift({ id: idLog++, dia: isoDe(d), hora: d.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), quien: yo()?.nombre ?? '', grupo, que, detalle, monto });
}
const difT = (d: number) => (d ? `${d < 0 ? 'Falta' : 'Sobra'} ${(Math.abs(d)).toLocaleString('es-PY')}` : 'Justo');
function semillaLog() {
  if (conSemilla) return;
  conSemilla = true;
  const hoy = new Date(), L: Omit<Actividad, 'id'>[] = [];
  const C = cierres();
  for (const c of [...C].reverse().filter(c => c.dia >= isoDe(new Date(hoy.getTime() - 45 * 864e5)))) {
    L.push({ dia: c.dia, hora: '07:30', quien: c.cajero, grupo: 'din', que: 'Apertura de caja', detalle: `Caja N° ${c.numero}`, monto: c.inicial });
    c.retiros.forEach(r => L.push({ dia: c.dia, hora: '11:20', quien: c.cajero, grupo: 'din', que: 'Retiro de dinero', detalle: r.motivo, monto: r.monto }));
    c.anuladas.forEach(v => L.push({ dia: c.dia, hora: '10:05', quien: c.cajero, grupo: 'fac', que: 'Factura anulada', detalle: `${v.numero} · ${v.motivo}`, monto: v.monto }));
    L.push({ dia: c.dia, hora: '17:40', quien: c.cajero, grupo: 'din', que: 'Cierre de caja', detalle: `Caja N° ${c.numero} · ${difT(c.contado! - c.esperado)}`, monto: c.contado! });
  }
  if (ABIERTA) L.push({ dia: ABIERTA.dia, hora: '07:30', quien: ABIERTA.cajero, grupo: 'din', que: 'Apertura de caja', detalle: `Caja N° ${ABIERTA.numero}`, monto: ABIERTA.inicial });
  for (let k = 45; k >= 0; k--) {
    const d = new Date(hoy); d.setDate(d.getDate() - k);
    if (d.getDay() === 0) continue;
    const dia = isoDe(d);
    if (k % 6 === 2) L.push({ dia, hora: '09:15', quien: 'Administrador', grupo: 'sto', que: 'Compra', detalle: 'Mayorista Central · 12 productos', monto: 2450000 });
    if (k % 9 === 4) L.push({ dia, hora: '08:40', quien: 'Administrador', grupo: 'pre', que: 'Cambio de precio', detalle: 'Aceite Girasol 900 ml: de 16.500 a 17.000', monto: 0 });
    if (k % 11 === 3) L.push({ dia, hora: '16:10', quien: 'Administrador', grupo: 'sto', que: 'Ajuste', detalle: 'Detergente 500 ml: −2 · Roto', monto: 0 });
    if (k === 12) L.push({ dia, hora: '08:05', quien: 'Administrador', grupo: 'seg', que: 'Cuenta bloqueada', detalle: 'Pedro', monto: 0 });
    if (k === 20) L.push({ dia, hora: '08:10', quien: 'Administrador', grupo: 'seg', que: 'Permiso quitado', detalle: 'Sofía: ver su comisión', monto: 0 });
    if (k % 15 === 1) L.push({ dia, hora: '09:00', quien: 'Administrador', grupo: 'din', que: 'Gasto cargado', detalle: 'Combustible', monto: 850000 });
  }
  L.sort((x, y) => (y.dia + y.hora).localeCompare(x.dia + x.hora)).forEach(x => LOG.push({ id: idLog++, ...x }));
}

// ---- Sesiones abiertas (auth.sessions) ----
interface SesionP { id: string; empleadoId: number; equipo: string; ultima: string }
const SESIONES: SesionP[] = ([[2, 'Computadora de la caja · Chrome', 'Activo ahora'], [3, 'Tablet del depósito', 'Hace 20 min'],
  [4, 'Celular Android', 'Hace 5 min'], [5, 'Celular Android', 'Ayer, 18:10']] as [number, string, string][])
  .map(([empleadoId, equipo, ultima], i) => ({ id: 's' + (i + 1), empleadoId, equipo, ultima }));
let idSesion = 10;
const cerrarSesionesDe = (id: number) => { for (let i = SESIONES.length - 1; i >= 0; i--) if (SESIONES[i].empleadoId === id) SESIONES.splice(i, 1); };
const SESION_ID = 'cys-prueba-sesion-id';
/** La sesión de este equipo (se vuelve a crear si se recargó la página). */
function miSesion() {
  const c = yo();
  if (!c) return null;
  let x = SESIONES.find(z => z.id === sessionStorage.getItem(SESION_ID));
  if (!x) { x = { id: 's' + idSesion++, empleadoId: c.id, equipo: EQUIPO, ultima: 'Activo ahora' }; SESIONES.unshift(x); sessionStorage.setItem(SESION_ID, x.id); }
  return x;
}
const EQUIPO = 'Esta computadora · ' + (/Edg\//.test(navigator.userAgent) ? 'Edge' : /Firefox/.test(navigator.userAgent) ? 'Firefox' : 'Chrome');

// ---- Recuperar la contraseña: código de 6 números que vence (como el de Supabase) en 5 minutos ----
const CODIGOS = new Map<number, { codigo: string; vence: number; intentos: number }>();
const codigoNuevo = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
const cuentaPor = (dato: string) => { const u = dato.trim().toLowerCase(); return CUENTAS.find(x => x.estado === 'activo' && (x.usuario === u || x.correo === u)); };
/** Que el código exista, no haya vencido y sea ese. Al quinto intento mal se anula. */
function revisarCodigo(dato: string, codigo: string) {
  const c = cuentaPor(dato), x = c && CODIGOS.get(c.id);
  if (!c || !x) throw new ErrorCys('CODIGO_INCORRECTO');
  if (Date.now() > x.vence) { CODIGOS.delete(c.id); throw new ErrorCys('CODIGO_VENCIDO'); }
  if (x.codigo !== codigo.replace(/\D/g, '')) {
    if (++x.intentos >= 5) { CODIGOS.delete(c.id); throw new ErrorCys('CODIGO_ANULADO'); }
    throw new ErrorCys('CODIGO_INCORRECTO');
  }
  return c;
}

/** Los pedidos como los ve el administrador: los de hoy (PEDIDOS) y los de antes, que salen de sus facturas. */
function todosLosPedidos(): PedidoAdmVer[] {
  const F = facturas(), hoy = hoyIso();
  const deHoy = PEDIDOS.map(p => {
    const f = F.find(x => x.pedidoId === p.id && x.estado !== 'anulada') ?? null;
    const conf = ['preparado', 'facturado', 'no_cumplido'].includes(p.estado);
    return {
      id: p.id, numero: p.numero, estado: p.estado, dia: f?.dia ?? hoy, hora: p.hora, cliente: p.cliente, vendedor: p.vendedor, preparador: p.preparador,
      lineas: p.items.length, total: p.items.reduce((t, l) => t + l.cantidad * l.precio, 0),
      preparado: conf ? p.items.reduce((t, l) => t + (l.preparada ?? 0) * l.precio, 0) : null,
      incompletas: conf ? p.items.filter(l => (l.preparada ?? 0) < l.cantidad).length : 0, factura: f?.numero ?? null,
      nota: p.nota, motivo: p.motivoCancelado ?? null,
      items: p.items.map(l => ({ producto: l.producto, forma: l.forma, unidades: l.unidades, cantidad: l.cantidad, preparada: l.preparada, precio: l.precio, detalle: l.detalle, falta: l.motivo })),
    };
  });
  const viejos = F.filter(f => f.pedido !== null && !f.pedidoId).map(f => {
    const total = totalF(f);
    return {
      id: 'h' + f.pedido, numero: f.pedido!, estado: 'facturado' as const, dia: f.dia, hora: f.hora, cliente: f.cliente, vendedor: f.vendedor, preparador: 'Luis',
      lineas: f.items.length, total, preparado: total, incompletas: 0, factura: f.numero, nota: null, motivo: null,
      items: f.items.map(i => ({ producto: i.p.nombre, forma: i.forma, unidades: i.unidades, cantidad: i.cantidad, preparada: i.cantidad, precio: i.precio, detalle: null, falta: null })),
    };
  });
  return [...deHoy, ...viejos].sort((a, b) => b.dia.localeCompare(a.dia) || b.numero - a.numero);
}

// ---- Factura electrónica (SIFEN): un XML de muestra con la misma forma que el firmado, para ver el KuDE ----
const TEXTO_PRUEBA = 'DOCUMENTO ELECTRÓNICO SIN VALOR COMERCIAL NI FISCAL - GENERADO EN AMBIENTE DE PRUEBA';
let SIFEN_DATOS: DatosSifen = {
  ambiente: 'produccion', razonSocial: 'JUAN CARLOS BENITEZ', nombreFantasia: 'C&S Distribuciones', tipoContribuyente: 1, numeroCasa: '0',
  departamentoCodigo: '10', departamento: 'PARAGUARI', distritoCodigo: '129', distrito: 'CARAPEGUA', ciudadCodigo: '5131', ciudad: 'CARAPEGUA (MUNICIPIO)',
  correo: 'ventas@ejemplo.com.py', plazoCredito: '30 días',
  actividades: [{ codigo: '47190', descripcion: 'COMERCIO AL POR MENOR DE OTROS PRODUCTOS EN COMERCIOS NO ESPECIALIZADOS' },
    { codigo: '46450', descripcion: 'COMERCIO AL POR MAYOR DE PRODUCTOS COSMÉTICOS Y DE PERFUMERÍA' }],
};
const TIMBRADOS: TimbradoE[] = [{ id: 1, numero: '12345678', establecimiento: '001', punto: '001', electronico: true, inicio: '2026-12-01', serie: null, siguiente: 10235, ncSiguiente: 3, activo: true, venceEl: '9999-12-31' }];
interface DocP { id: number; facturaId: string; tipo: 1 | 5; numero: string; estado: EstadoSifen; mensajes: { codigo: string; mensaje: string }[]; ruc: string | null; nombre: string | null; eventos: DocSifenAdm['eventos'] }
const DOCS = new Map<string, DocP>();
let idDoc = 1;
// Emisor de muestra (inventado): persona física, como el negocio real.
const RUC_MUESTRA = '1234567', DIR_MUESTRA = 'Ruta PY01 km 84, Barrio San Vicente', TEL_MUESTRA = '0981000000';
const dv11 = (x: string) => { let k = 2, t = 0; for (let i = x.length - 1; i >= 0; i--) { t += +x[i] * k; k = k >= 11 ? 2 : k + 1; } const r = t % 11; return r > 1 ? 11 - r : 0; };
const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function docDe(f: FacP): DocP {
  let d = DOCS.get(f.id);
  if (!d) {
    const viejo = f.dia < atrasP(2), dt = Date.now() - emitidoMs(f), reciente = dt >= 0 && dt < 10 * 60e3;   // la DNIT tarda unos minutos
    d = { id: idDoc++, facturaId: f.id, tipo: 1, numero: f.numero, estado: f.estado === 'anulada' ? (viejo ? 'inutilizado' : 'cancelado') : reciente ? 'enviado' : 'aprobado', mensajes: [], ruc: null, nombre: null, eventos: [] };
    DOCS.set(f.id, d);
  }
  return d;
}
const emitidoMs = (f: FacP) => new Date(`${f.dia}T${f.hora}:00`).getTime();
function estadoFE(f: FacP): EstadoFE {
  const d = docDe(f);
  return { estado: d.estado, aprobadoEn: d.estado === 'aprobado' ? new Date(emitidoMs(f) + 3 * 60e3).toISOString() : null, sinNombre: f.clienteId === null && !d.ruc };
}
const atrasP = (n: number) => { const x = new Date(); x.setDate(x.getDate() - n); return isoDe(x); };
function cdcDe(f: FacP, tipo: number) {
  const b = `${String(tipo).padStart(2, '0')}${RUC_MUESTRA.padStart(8, '0')}${dv11(RUC_MUESTRA)}` + f.numero.replace(/-/g, '') + '1' + f.dia.replace(/-/g, '') + '1' + String(100000000 + (parseInt(f.id.replace(/\D/g, '') || '7') * 7919) % 899999999).slice(0, 9);
  return b + dv11(b);
}
function xmlDe(f: FacP, d: DocP): string {
  const cdc = cdcDe(f, d.tipo), cl = CLIENTES.find(x => x.id === f.clienteId), prueba = SIFEN_DATOS.ambiente === 'prueba';
  const ruc = d.ruc ?? cl?.ruc ?? null, nombre = d.nombre ?? cl?.razonSocial ?? cl?.nombre ?? null;
  const its = d.tipo === 5 ? f.items.filter(i => i.devuelto > 0).map(i => ({ ...i, cantidad: i.devuelto })) : f.items;
  const sub = (t: number) => its.filter(i => i.p.iva === t).reduce((s, i) => s + i.cantidad * i.precio, 0);
  const total = sub(0) + sub(5) + sub(10), i5 = sub(5) / 21, i10 = sub(10) / 11;
  const rec = !ruc ? '<iNatRec>2</iNatRec><iTipIDRec>5</iTipIDRec><dNumIDRec>0</dNumIDRec><dNomRec>Sin Nombre</dNomRec>'
    : ruc.includes('-') ? `<iNatRec>1</iNatRec><dRucRec>${ruc.split('-')[0]}</dRucRec><dDVRec>${ruc.split('-')[1]}</dDVRec><dNomRec>${esc(nombre ?? '')}</dNomRec>`
    : `<iNatRec>2</iNatRec><iTipIDRec>1</iTipIDRec><dNumIDRec>${ruc}</dNumIDRec><dNomRec>${esc(nombre ?? '')}</dNomRec>`;
  const cond = f.pedido === null || f.usado >= totalF(f) ? '<gCamCond><iCondOpe>1</iCondOpe><dDCondOpe>Contado</dDCondOpe></gCamCond>'
    : `<gCamCond><iCondOpe>2</iCondOpe><dDCondOpe>Crédito</dDCondOpe><gPagCred><iCondCred>1</iCondCred><dDCondCred>Plazo</dDCondCred><dPlazoCre>${SIFEN_DATOS.plazoCredito}</dPlazoCre></gPagCred></gCamCond>`;
  const items = its.map((i, k) => `<gCamItem><dCodInt>${i.p.codigo}</dCodInt><dDesProSer>${esc(k === 0 && prueba ? TEXTO_PRUEBA : nomItem(i))}</dDesProSer><dDesUniMed>${i.forma ? 'DOC' : 'UNI'}</dDesUniMed><dCantProSer>${i.cantidad}</dCantProSer>` +
    `<gValorItem><dPUniProSer>${i.precio}</dPUniProSer><gValorRestaItem><dDescItem>0</dDescItem><dTotOpeItem>${i.cantidad * i.precio}</dTotOpeItem></gValorRestaItem></gValorItem><gCamIVA><dTasaIVA>${i.p.iva}</dTasaIVA></gCamIVA></gCamItem>`).join('');
  const nc = d.tipo === 5 ? `<gCamNCDE><iMotEmi>2</iMotEmi><dDesMotEmi>Devolución</dDesMotEmi></gCamNCDE>` : '';
  const aso = d.tipo === 5 ? `<gCamDEAsoc><iTipDocAso>1</iTipDocAso><dCdCDERef>${cdcDe(f, 1)}</dCdCDERef></gCamDEAsoc>` : '';
  const qr = `https://ekuatia.set.gov.py/${prueba ? 'consultas-test' : 'consultas'}/qr?nVersion=150&Id=${cdc}&cHashQR=muestra`;
  const S = SIFEN_DATOS, nro = d.tipo === 5 ? `001-001-${String(d.id).padStart(7, '0')}` : f.numero;
  return `<rDE xmlns="http://ekuatia.set.gov.py/sifen/xsd"><dVerFor>150</dVerFor><DE Id="${cdc}"><gTimb><iTiDE>${d.tipo}</iTiDE><dDesTiDE>${d.tipo === 5 ? 'Nota de crédito electrónica' : 'Factura electrónica'}</dDesTiDE>` +
    `<dNumTim>${TIMBRADOS[0].numero}</dNumTim><dEst>${nro.slice(0, 3)}</dEst><dPunExp>${nro.slice(4, 7)}</dPunExp><dNumDoc>${nro.slice(8)}</dNumDoc><dFeIniT>${TIMBRADOS[0].inicio}</dFeIniT></gTimb>` +
    `<gDatGralOpe><dFeEmiDE>${f.dia}T${f.hora}:00</dFeEmiDE><gOpeCom><iTipTra>1</iTipTra><dDesTipTra>Venta de mercadería</dDesTipTra><cMoneOpe>PYG</cMoneOpe></gOpeCom>` +
    `<gEmis><dRucEm>${RUC_MUESTRA}</dRucEm><dDVEmi>${dv11(RUC_MUESTRA)}</dDVEmi><dNomEmi>${esc(prueba ? TEXTO_PRUEBA : S.razonSocial)}</dNomEmi>${S.nombreFantasia ? `<dNomFanEmi>${esc(S.nombreFantasia)}</dNomFanEmi>` : ''}<dDirEmi>${esc(DIR_MUESTRA)}</dDirEmi><dNumCas>0</dNumCas>` +
    `<dDesCiuEmi>${S.ciudad}</dDesCiuEmi><dTelEmi>${TEL_MUESTRA}</dTelEmi><dEmailE>${S.correo}</dEmailE>${S.actividades.map(a => `<gActEco><cActEco>${a.codigo}</cActEco><dDesActEco>${esc(a.descripcion)}</dDesActEco></gActEco>`).join('')}</gEmis>` +
    `<gDatRec>${rec}${cl?.direccion ? `<dDirRec>${esc(cl.direccion)}</dDirRec>` : ''}${cl?.telefono ? `<dTelRec>${esc(cl.telefono)}</dTelRec>` : ''}</gDatRec></gDatGralOpe>` +
    `<gDtipDE>${d.tipo === 1 ? cond : nc}${items}</gDtipDE><gTotSub><dSubExe>${sub(0)}</dSubExe><dSub5>${sub(5)}</dSub5><dSub10>${sub(10)}</dSub10><dTotGralOpe>${total}</dTotGralOpe>` +
    `<dIVA5>${i5.toFixed(8)}</dIVA5><dIVA10>${i10.toFixed(8)}</dIVA10><dTotIVA>${(i5 + i10).toFixed(8)}</dTotIVA></gTotSub>${aso}</DE><gCamFuFD><dCarQR>${esc(qr)}</dCarQR></gCamFuFD></rDE>`;
}
const docsDe = (f: FacP): { d: DocP; f: FacP }[] => {
  const d = docDe(f), l = [{ d, f }];
  if (f.items.some(i => i.devuelto > 0) && f.estado !== 'anulada') {
    let nc = DOCS.get(f.id + ':nc');
    if (!nc) { nc = { id: idDoc++, facturaId: f.id, tipo: 5, numero: '001-001-' + String(idDoc).padStart(7, '0'), estado: 'aprobado', mensajes: [], ruc: null, nombre: null, eventos: [] }; DOCS.set(f.id + ':nc', nc); }
    l.push({ d: nc, f });
  }
  return l;
};
const firmado = (e: EstadoSifen) => e !== 'por_firmar';

export const datosPrueba: Datos = {
  async sesion() { const c = yo(); return c ? publica(c) : null; },
  async entrar(usuario, clave) {
    await espera();
    const u = usuario.trim().toLowerCase();
    const c = CUENTAS.find(x => x.usuario === u || (x.correo !== null && x.correo === u));
    if (!c || c.clave !== clave || c.estado === 'eliminado') throw new ErrorCys('USUARIO_O_CLAVE');
    if (c.estado === 'bloqueado') throw new ErrorCys('CUENTA_BLOQUEADA');
    c.ultimaVez = 'Hoy, ' + new Date().toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    sessionStorage.setItem(SESION, String(c.id));
    sessionStorage.removeItem(SESION_ID);
    miSesion();
    return publica(c);
  },
  async salir() {
    const x = SESIONES.findIndex(z => z.id === sessionStorage.getItem(SESION_ID));
    if (x >= 0) SESIONES.splice(x, 1);
    sessionStorage.removeItem(SESION); sessionStorage.removeItem(SESION_ID);
  },
  async reanudar(usuario, clave) {
    await espera();
    const c = yo();
    if (!c || c.usuario !== usuario.trim().toLowerCase() || c.clave !== clave) throw new ErrorCys('USUARIO_O_CLAVE');
  },
  async recuperarClave(dato) {
    await espera();
    const u = dato.trim().toLowerCase();
    if (!u) throw new ErrorCys('ESCRIBI_TU_USUARIO_O_CORREO');
    const vence = Date.now() + 5 * 60000, c = cuentaPor(u);
    if (!c?.correo) return { vence: new Date(vence).toISOString() };   // igual que si existiera
    const codigo = codigoNuevo();
    CODIGOS.set(c.id, { codigo, vence, intentos: 0 });
    return { vence: new Date(vence).toISOString(), codigoDePrueba: codigo };
  },
  async verificarCodigo(dato, codigo) {
    await espera();
    revisarCodigo(dato, codigo);
  },
  async cambiarClaveConCodigo(dato, codigo, nueva) {
    await espera();
    const c = revisarCodigo(dato, codigo);
    if (nueva.length < 8) throw new ErrorCys('CLAVE_CORTA');
    c.clave = nueva; c.debeCambiarClave = false;
    CODIGOS.delete(c.id);
    cerrarSesionesDe(c.id);
  },
  async negocio() { return { ...NEGOCIO }; },
  async guardarNegocio(d) {
    await espera();
    admin();
    const t = (x: string) => x.trim().slice(0, 80) || null;
    const nombre = t(d.nombre);
    if (!nombre) throw new ErrorCys('FALTA_EL_NOMBRE_DEL_NEGOCIO');
    Object.assign(NEGOCIO, { nombre, ruc: t(d.ruc), direccion: t(d.direccion), telefono: t(d.telefono) });
    anota('seg', 'Datos del negocio cambiados', nombre);
  },
  async avisos() { await espera(); return avisos(); },
  async contadores(_rol: Rol): Promise<Contadores> { return { facturar: PEDIDOS.filter(p => p.estado === 'preparado').length, cobrar: facturas().filter(f => f.pedido !== null && f.estado === 'por_cobrar').length, preparar: PEDIDOS.filter(p => p.estado === 'enviado' || p.estado === 'preparando').length, nuevos: PEDIDOS.filter(p => p.estado === 'enviado').length, avisos: avisos().length }; },

  async miCaja(): Promise<CajaAbierta | null> { return caja && { numero: caja.numero, desde: caja.desde }; },
  async proximaCaja() { return proxima; },
  async abrirCaja(monto) {
    await espera();
    if (!(monto > 0)) throw new ErrorCys('ESCRIBI_EL_MONTO_INICIAL');
    if (caja) throw new ErrorCys('YA_TENES_UNA_CAJA_ABIERTA');
    caja = { numero: proxima++, cajero: yo()?.nombre ?? '', desde: hora(), inicial: monto, ventas: [], retiros: [], cobros: [], devs: [] };
    anota('din', 'Apertura de caja', `Caja N° ${caja.numero}`, monto);
    return { numero: caja.numero, desde: caja.desde };
  },
  async productos() { return PRODUCTOS.filter(p => INV.get(p.id)?.activo !== false).map(p => ({ ...p, formas: [...p.formas] })); },
  async clientes() { return CLIENTES.filter(c => c.activo).map(deCaja); },
  async crearCliente(nombre, ruc) {
    await espera();
    if (CLIENTES.some(c => c.ruc && c.ruc.split('-')[0] === ruc.split('-')[0])) throw new ErrorCys('RUC_REPETIDO');
    const c: ClienteP = { id: 'c' + (CLIENTES.length + 1), nombre, ruc, razonSocial: null, direccion: null, credito: 0, telefono: null, vendedorId: null, activo: true };
    CLIENTES.push(c);
    return deCaja(c);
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
      return { p, f, q: i.cantidad, u: i.cantidad * (f?.unidades ?? 1), s: i.cantidad * (f?.precio ?? p.precio) };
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
    c.ventas.push({ id: v.id, numero, total, usado, clienteId: v.clienteId, items: lineas.map(({ p, u }) => ({ p, u })), dia: isoDe(new Date()),
      metodo: v.pagos.length > 1 ? 'Combinado' : NOMBRE_METODO[v.pagos[0]?.metodo ?? ''] ?? (usado ? 'Crédito a favor' : 'Efectivo'),
      efectivo: v.pagos.filter(p => p.metodo === 'efectivo').reduce((t, p) => t + p.monto, 0), pagos: v.pagos.map(p => ({ ...p })) });
    const ahora = new Date();
    facturas().push({ id: v.id, dia: isoDe(ahora), hora: ahora.toTimeString().slice(0, 5), numero, clienteId: cli?.id ?? null, cliente: cli?.nombre ?? SIN_NOMBRE,
      vendedor: 'Caja', pedido: null, pedidoId: null, caja: c.numero, estado: 'pagada', usado, cobro: null, motivo: null, devs: 0, devPaga: false,
      pago: c.ventas[c.ventas.length - 1].metodo ?? 'Efectivo',
      items: lineas.map(l => ({ id: 'f' + idItem++, p: l.p, forma: l.f?.nombre ?? null, unidades: l.f?.unidades ?? 1, cantidad: l.q, precio: l.f?.precio ?? l.p.precio, devuelto: 0,
        ...costoYComision(l.p, l.f?.unidades ?? 1, false) })) });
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
    anota('din', 'Retiro de dinero', `${r.motivo} · lo llevó ${r.entregadoA}`, monto);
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
    puede('anular_factura');
    if (!motivo.trim()) throw new ErrorCys('FALTA_EL_MOTIVO');
    const f = facturas().find(x => x.id === id);
    if (!f || (f.estado !== 'por_cobrar' && f.estado !== 'pagada')) throw new ErrorCys('ESA_FACTURA_NO_SE_PUEDE_ANULAR');
    if (f.devs) throw new ErrorCys('YA_TIENE_UNA_DEVOLUCION');
    const fe = estadoFE(f);   // reglas de la DNIT (db/13)
    if (fe.estado === 'enviado') throw new ErrorCys('ESPERA_LA_RESPUESTA_DE_SIFEN');
    if (fe.estado === 'aprobado' && Date.now() - Date.parse(fe.aprobadoEn!) > 48 * 3600e3) throw new ErrorCys('PASO_EL_PLAZO_PARA_ANULAR');
    docDe(f).estado = fe.estado === 'aprobado' ? 'cancelado' : 'inutilizado';
    if (f.caja !== null) {
      const c = laCaja();
      if (f.caja !== c.numero) throw new ErrorCys('SOLO_SE_ANULA_CON_LA_MISMA_CAJA_ABIERTA');
      const v = c.ventas.find(x => x.id === id)!;
      if (v.efectivo > efectivo(c)) throw new ErrorCys('NO_HAY_SUFICIENTE_EFECTIVO');
      v.anulada = true; v.motivo = motivo.trim();
    } else if (f.cobro && f.cobro.monto > 0) throw new ErrorCys('PRIMERO_DESHACE_EL_COBRO');
    const cli = CLIENTES.find(x => x.id === f.clienteId);
    if (cli) cli.credito += f.usado;
    f.items.forEach(i => mover(i.p, 'anulacion', i.cantidad * i.unidades, `Factura ${f.numero} anulada · ${motivo.trim()}`));
    f.estado = 'anulada'; f.motivo = motivo.trim(); f.cobro = null;
    if (f.pedido !== null) {   // el pedido vuelve a la lista por facturar, con lo suyo apartado
      let p = PEDIDOS.find(x => x.id === (f.pedidoId ?? 'p' + f.pedido));
      if (!p) {
        p = { id: 'p' + f.pedido, numero: f.pedido, estado: 'preparado', cliente: f.cliente, vendedor: f.vendedor, hora: f.hora, nota: null, preparadorId: 3, preparador: 'Luis',
          items: f.items.map(i => ({ id: 'i' + idLinea++, productoId: i.p.id, codigo: i.p.codigo, producto: i.p.nombre, foto: i.p.foto, forma: i.forma, unidades: i.unidades,
            cantidad: i.cantidad, precio: i.precio, detalle: null, preparada: i.cantidad, motivo: null })) };
        PEDIDOS.push(p);
      }
      p.estado = 'preparado';
      p.items.forEach(l => { PRODUCTOS.find(x => x.id === l.productoId)!.libre -= (l.preparada ?? 0) * l.unidades; });
      f.pedidoId = p.id;
    }
    anota('fac', 'Factura anulada', `${f.numero}${f.pedido !== null ? ' · ' + f.cliente : ''} · ${motivo.trim()}`, totalF(f));
  },
  async cerrarCaja(contado) {
    await espera();
    if (!(contado >= 0)) throw new ErrorCys('CONTA_EL_EFECTIVO');
    const c = laCaja(), d = contado - efectivo(c);
    cierres().unshift(cierreDe(c, contado));
    anota('din', 'Cierre de caja', `Caja N° ${c.numero} · ${d === 0 ? 'Cuadró' : d > 0 ? `Sobraron ${d.toLocaleString('es-PY')}` : `Faltaron ${(-d).toLocaleString('es-PY')}`}`, contado);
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
      if (c.rol !== 'administrador' && otro && otro.estado === 'activo') throw new ErrorCys('LO_PREPARA_OTRO', otro.nombre);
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
  async proveedores() { admin(); return PROVEEDORES.filter(p => p.activo).map(p => ({ id: p.id, nombre: p.nombre })); },

  // ---- Pedidos y proveedores (administrador) ----
  async pedidosAdm(desde, hasta) {
    await espera();
    admin();
    return todosLosPedidos().filter(p => p.dia >= desde && p.dia <= hasta).map(p => { const { items: _i, nota: _n, motivo: _m, ...r } = p; return r; });
  },
  async verPedidoAdm(id) {
    await espera();
    admin();
    const p = todosLosPedidos().find(x => x.id === id);
    if (!p) throw new ErrorCys('PEDIDO_NO_ENCONTRADO');
    return p;
  },
  async cancelarPedidoAdm(id, motivo) {
    await espera();
    admin();
    const p = PEDIDOS.find(x => x.id === id);
    if (!p) throw new ErrorCys('PEDIDO_NO_ENCONTRADO');
    if (p.estado === 'cancelado') return;
    if (p.estado === 'facturado' || p.estado === 'no_cumplido') throw new ErrorCys('EL_PEDIDO_YA_NO_SE_CANCELA');
    if (!motivo.trim()) throw new ErrorCys('FALTA_EL_MOTIVO');
    if (p.estado === 'preparando' || p.estado === 'preparado')   // lo apartado vuelve a estar libre
      p.items.forEach(l => { PRODUCTOS.find(x => x.id === l.productoId)!.libre += (l.preparada ?? 0) * l.unidades; });
    p.estado = 'cancelado'; p.motivoCancelado = motivo.trim();
    anota('fac', 'Pedido cancelado', `N° ${p.numero} · ${p.cliente} · ${motivo.trim()}`);
  },
  async proveedoresAdm() {
    await espera();
    admin();
    return PROVEEDORES.map(p => {
      const C = COMPRAS.filter(c => c.proveedorId === p.id);
      return { ...p, compras: C.length, comprado: C.reduce((t, c) => t + totalC(c), 0), ultima: C.reduce<string | null>((u, c) => (u && u > c.fecha ? u : c.fecha), null) };
    }).sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre));
  },
  async comprasDe(proveedorId) {
    await espera();
    admin();
    return COMPRAS.filter(c => c.proveedorId === proveedorId).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id).map(c => ({
      id: c.id, fecha: c.fecha, factura: c.factura, total: totalC(c),
      items: c.items.map(i => ({ producto: PRODUCTOS.find(x => x.id === i.p)!.nombre, cantidad: i.cantidad, costo: Math.round(i.costo) })),
    }));
  },
  async guardarProveedor(x) {
    await espera();
    admin();
    const nombre = x.nombre.trim(), ruc = x.ruc.trim().replace(/\./g, ''), telefono = x.telefono.trim();
    if (!nombre) throw new ErrorCys('FALTA_EL_NOMBRE');
    if (ruc && !/^\d{5,8}(-\d)?$/.test(ruc)) throw new ErrorCys('RUC_NO_VALIDO');
    const otro = ruc ? PROVEEDORES.find(p => p.ruc === ruc && p.id !== x.id) : undefined;
    if (otro) throw new ErrorCys('RUC_REPETIDO', otro.nombre);
    if (x.id === null) {
      const p = { id: idProv++, nombre, ruc: ruc || null, telefono: telefono || null, activo: true };
      PROVEEDORES.push(p);
      anota('sto', 'Proveedor nuevo', nombre);
      return p.id;
    }
    const p = PROVEEDORES.find(y => y.id === x.id);
    if (!p) throw new ErrorCys('NO_ENCONTRADO');
    Object.assign(p, { nombre, ruc: ruc || null, telefono: telefono || null });
    anota('sto', 'Proveedor editado', nombre);
    return p.id;
  },
  async activarProveedor(id, activo) {
    await espera();
    admin();
    const p = PROVEEDORES.find(y => y.id === id);
    if (!p) throw new ErrorCys('NO_ENCONTRADO');
    p.activo = activo;
    anota('sto', activo ? 'Proveedor restaurado' : 'Proveedor eliminado', p.nombre);
  },
  async registrarCompra({ proveedorId, factura, items }) {
    await espera();
    admin();
    const f = factura.trim();
    if (!f) throw new ErrorCys('FALTA_EL_NUMERO_DE_FACTURA');
    if (!PROVEEDORES.some(p => p.id === proveedorId && p.activo)) throw new ErrorCys('ELEGI_EL_PROVEEDOR');
    const l = items.map(x => {
      const p = PRODUCTOS.find(y => y.id === x.productoId), fo = x.formaId === null ? null : p?.formas.find(y => y.id === x.formaId);
      if (!p || fo === undefined || !Number.isInteger(x.cantidad) || x.cantidad < 1 || x.cantidad > 1000000 || !Number.isInteger(x.costo) || x.costo <= 0) throw new ErrorCys('REVISA_LOS_PRODUCTOS');
      const u = fo?.unidades ?? 1;
      return { p, q: x.cantidad * u, c: Math.round(x.costo / u * 100) / 100 };
    });
    if (!l.length) throw new ErrorCys('REVISA_LOS_PRODUCTOS');
    if (COMPRAS.some(c => c.proveedorId === proveedorId && c.factura === f)) throw new ErrorCys('ESA_FACTURA_YA_ESTA_CARGADA');
    COMPRAS.push({ id: COMPRAS.length + 1, proveedorId, factura: f, fecha: hoyIso(), items: l.map(x => ({ p: x.p.id, cantidad: x.q, costo: x.c })) });
    const prov = PROVEEDORES.find(p => p.id === proveedorId)!.nombre;
    for (const x of [...l].sort((a, b) => a.p.id - b.p.id)) {
      const i = INV.get(x.p.id)!, antes = stockDe(x.p.id);
      i.costo = Math.round((antes * i.costo + x.q * x.c) / (antes + x.q) * 100) / 100;
      i.ultimo = x.c;
      i.compra = ahoraIso();
      mover(x.p, 'compra', x.q, `Factura ${f} · ${prov}`, x.c);
    }
    return COMPRAS.length;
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
    const filas = new Map<string, FilaInforme>(), ven = new Map<string, { f: number; v: number; g: number; c: number }>();
    const pro = new Map<number, { n: string; u: number; v: number; g: number }>(), gas = new Map<string, { n: number; m: number; d: boolean }>();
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
    const porDia = new Map<string, Gasto[]>();
    for (const g of gastos()) porDia.set(g.fecha, [...(porDia.get(g.fecha) ?? []), g]);
    for (const x = new Date(d0); x <= d1; x.setDate(x.getDate() + 1)) {
      const dia = isoDe(x), f = filas.get(llave(dia))!;
      for (const g of porDia.get(dia) ?? []) gasto(f, g.tipo, g.monto, g.yaDescontado);
    }
    // lo vendido sale de las facturas: sin las anuladas ni lo devuelto
    for (const fa of facturas()) {
      if (fa.dia < desde || fa.dia > hasta) continue;
      const C = cuentasF(fa);
      if (!C.length) continue;
      const f = filas.get(llave(fa.dia))!, k = fa.vendedor === 'Caja' ? 'Venta en caja' : fa.vendedor;
      const e = ven.get(k) ?? { f: 0, v: 0, g: 0, c: 0 };
      f.facturas++; e.f++; ven.set(k, e);
      for (const l of C) {
        const g = l.vendido - l.costo - l.iva - l.com;
        f.vendido += l.vendido; f.costo += l.costo; f.iva += l.iva; f.comision += l.com;
        e.v += l.vendido; e.g += g; e.c += l.com;
        const p = pro.get(l.i.p.id) ?? { n: l.i.p.nombre, u: 0, v: 0, g: 0 }; p.u += l.unidades; p.v += l.vendido; p.g += g; pro.set(l.i.p.id, p);
      }
    }
    for (const f of filas.values()) { f.bruta = f.vendido - f.costo; f.neta = f.bruta - f.iva - f.comision - f.gastos; }
    const total = [...ven.values()].reduce((t, e) => t + e.v, 0);
    return {
      ...vacio, filas: [...filas.values()],
      vendedores: [...ven].sort((a, b) => b[1].v - a[1].v).map(([i, e]) => ({
        vendedor: i, facturas: e.f, vendido: e.v, ganancia: e.g, comision: e.c, parte: total ? Math.round(1000 * e.v / total) / 10 : 0,
      })),
      productos: [...pro.values()].sort((a, b) => b.v - a.v).slice(0, 100).map((p, n) => ({
        puesto: n + 1, producto: p.n, unidades: p.u, vendido: p.v, ganancia: p.g,
      })),
      gastos: [...gas].map(([k, g]) => ({ tipo: k.replace('|d', ''), cantidad: g.n, monto: g.m, yaDescontado: g.d }))
        .sort((a, b) => Number(a.yaDescontado) - Number(b.yaDescontado) || b.monto - a.monto),
    };
  },

  async porCobrarPorMes(meses: number): Promise<CobrarMes[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    // como db/10: lo facturado antes del corte que al corte seguía sin pagar (lo de la caja se paga al momento)
    const hoy = new Date(), out: CobrarMes[] = [], F = facturas().filter(f => f.estado !== 'anulada' && !(f.estado === 'devuelta' && !f.cobro));
    for (let k = Math.max(1, Math.min(meses, 36)) - 1; k >= 0; k--) {
      const ini = new Date(hoy.getFullYear(), hoy.getMonth() - k, 1), corte = isoDe(new Date(hoy.getFullYear(), hoy.getMonth() - k + 1, 1));
      const sin = F.filter(f => {
        const pagada = f.vendedor === 'Caja' ? f.dia : f.cobro?.dia ?? null;
        return f.dia < corte && (pagada === null || (k > 0 && pagada >= corte));
      });
      out.push({ mes: isoDe(ini), monto: sin.reduce((t, f) => t + totalF(f), 0), facturas: sin.length });
    }
    return out;
  },

  // ---- Comisiones y pagos a empleados ----
  async comisiones(): Promise<ComisionEmpleado[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    const hoy = hoyIso(), mes = hoy.slice(0, 8) + '01';
    return empleadosPago().map(e => {
      const vende = e.v !== undefined, ganada = vende ? comisionEntre(e.nombre, '', hoy) : 0, ganadaMes = vende ? comisionEntre(e.nombre, mes, hoy) : 0;
      const porCobrar = vende ? facturas().reduce((t, f) => t + (f.vendedor === e.nombre && f.estado === 'por_cobrar' ? comisionF(f) : 0), 0) : 0;
      const mios = pagos().filter(p => p.empleadoId === e.id);
      const pagado = mios.filter(p => p.tipo === 'comision' || p.tipo === 'adelanto_comision').reduce((t, p) => t + p.monto, 0);
      return {
        id: e.id, nombre: e.nombre, rol: e.rol, ganada, ganadaMes, porCobrar,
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
    const e = empleadosPago().find(x => x.id === empleadoId);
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
      if (c) RETIROS_DE_PAGO.add(idRetiro);
      if (c) c.retiros.push({ id: idRetiro++, cajaId: c.numero, monto, fecha: hora(), motivo: `${NOMBRE_PAGO[tipo]} a ${e.nombre}`, cajero: yo()!.nombre, entregadoA: e.nombre, negocio: NEGOCIO.nombre, ruc: NEGOCIO.ruc });
      else CAJA_DEMO.efectivo -= monto;
    }
    const ahora = new Date(), p: Pago = {
      id: idPago++, empleadoId, tipo, monto, detalle: det || null, cajaId, pagadoPor: yo()!.nombre,
      fecha: `${isoDe(ahora)}T${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`, dia: isoDe(ahora),
    };
    const lista = gastos();          // primero se arma la lista, para no contar este pago dos veces
    pagos().push(p);
    lista.push(gastoDePago(p));
    return p.id;
  },

  // ---- Gastos ----
  async gastosDelMes(mes) {
    await espera();
    admin();
    if (!/^\d{4}-\d{2}$/.test(mes)) throw new ErrorCys('FECHA_NO_VALIDA');
    const del = (m: string) => gastos().filter(g => g.fecha.startsWith(m)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
    const lista = del(mes);
    const faltan = mes === mesActual().slice(0, 7) ? gastosQueFaltan() : [];
    const ganado = facturas().filter(f => f.dia.startsWith(mes)).flatMap(cuentasF).reduce((t, l) => t + l.vendido - l.costo - l.iva - l.com, 0);
    return {
      mes, ganado, gastos: lista.map(g => ({ ...g })), faltan: faltan.map(g => ({ ...g })),
      retiros: retiros().filter(r => r.fecha.startsWith(mes) && !ES_GASTO.has(r.id)),
    };
  },
  async guardarGasto(g) {
    await espera();
    admin();
    const tipo = g.tipo.trim().replace(/\s+/g, ' '), detalle = g.detalle.trim() || null, mes = mesActual();
    if (!tipo || tipo.length > 40) throw new ErrorCys('EN_QUE_SE_GASTO');
    if (!Number.isInteger(g.monto) || g.monto <= 0) throw new ErrorCys('ESCRIBI_EL_MONTO');
    if (g.monto > 10000000000) throw new ErrorCys('MONTO_MUY_GRANDE');
    if (detalle && detalle.length > 60) throw new ErrorCys('DETALLE_MUY_LARGO');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.fecha) || g.fecha > isoDe(new Date())) throw new ErrorCys('FECHA_NO_VALIDA');
    if (g.fecha < mes) throw new ErrorCys('ESE_MES_YA_ESTA_CERRADO');
    if (g.id !== null) {
      const o = gastos().find(x => x.id === g.id);
      if (!o) throw new ErrorCys('GASTO_NO_ENCONTRADO');
      if (o.dePago) throw new ErrorCys('ES_UN_PAGO_A_EMPLEADO');
      if (o.fecha < mes) throw new ErrorCys('ESE_MES_YA_ESTA_CERRADO');
      Object.assign(o, { tipo, detalle, monto: g.monto, fecha: g.fecha, todosLosMeses: g.todosLosMeses });
      return;
    }
    if (g.retiroId !== null) {
      if (!retiros().some(r => r.id === g.retiroId) || ES_GASTO.has(g.retiroId)) throw new ErrorCys('RETIRO_NO_ENCONTRADO');
      ES_GASTO.set(g.retiroId, true);
    }
    gastos().push({ id: idGasto++, tipo, detalle, monto: g.monto, fecha: g.fecha, todosLosMeses: g.todosLosMeses, dePago: false, yaDescontado: false, retiroId: g.retiroId });
  },
  async borrarGasto(id) {
    await espera();
    admin();
    const o = gastos().find(x => x.id === id);
    if (!o) throw new ErrorCys('GASTO_NO_ENCONTRADO');
    if (o.dePago) throw new ErrorCys('ES_UN_PAGO_A_EMPLEADO');
    if (o.fecha < mesActual()) throw new ErrorCys('ESE_MES_YA_ESTA_CERRADO');
    GASTOS = gastos().filter(x => x !== o);
  },
  async retiroNoEsGasto(id) {
    await espera();
    admin();
    if (!retiros().some(r => r.id === id)) throw new ErrorCys('RETIRO_NO_ENCONTRADO');
    ES_GASTO.set(id, false);
    GASTOS = gastos().filter(g => g.retiroId !== id);
  },

  // ---- Empleados ----
  async empleados(): Promise<Empleado[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    const mes = mesActual();
    return CUENTAS.map(c => {
      let vendio: number | null = null;
      if (c.rol === 'vendedor') {
        vendio = facturas().filter(f => f.vendedor === c.nombre && f.dia >= mes).flatMap(cuentasF).reduce((t, l) => t + l.vendido, 0);
      }
      return {
        id: c.id, nombre: c.nombre, usuario: c.usuario, telefono: c.telefono, correo: c.correo, rol: c.rol, estado: c.estado, claveProvisoria: c.debeCambiarClave,
        ultimaVez: c.ultimaVez, vendioMes: vendio, quitados: [...c.quitados], clientes: CLIENTES.filter(x => x.vendedorId === c.id && x.activo).length,
        pendiente: pendiente(c),
      };
    });
  },
  async crearEmpleado(d) {
    await espera();
    admin();
    const x = datosEmpleado(d, null), clave = claveProvisoria();
    CUENTAS.push({ id: Math.max(...CUENTAS.map(c => c.id)) + 1, ...x, estado: 'activo', debeCambiarClave: true, clave, quitados: [], ultimaVez: null });
    anota('seg', 'Empleado nuevo', `${x.nombre} · ${x.rol[0].toUpperCase() + x.rol.slice(1)}`);
    return clave;
  },
  async editarEmpleado(id, d) {
    await espera();
    admin();
    const c = laCuenta(id), x = datosEmpleado(d, id);
    if (c.estado === 'eliminado') throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    cuidarEmpleado(c, x.rol, c.estado);
    if (x.rol !== c.rol) c.quitados = [];
    if (x.nombre !== c.nombre) PEDIDOS.forEach(p => { if (p.vendedor === c.nombre) p.vendedor = x.nombre; });
    anota('seg', x.rol !== c.rol ? 'Cambio de rol' : 'Datos de empleado cambiados', x.rol !== c.rol ? `${x.nombre}: ahora es ${x.rol}` : x.nombre);
    Object.assign(c, x);
  },
  async guardarPermisos(id, quitados) {
    await espera();
    admin();
    const c = laCuenta(id);
    if (quitados.some(k => !PERMISOS_DE[c.rol].includes(k))) throw new ErrorCys('PERMISO_NO_VALIDO');
    c.quitados = [...new Set(quitados)];
    anota('seg', 'Permisos cambiados', `${c.nombre}: ${c.quitados.length ? 'no puede ' + c.quitados.map(k => NOMBRE_PERMISO[k]).join(', ') : 'todos'}`);
  },
  async claveNueva(id, clave) {
    await espera();
    miClave(clave);
    const c = laCuenta(id);
    if (c.id === yo()!.id) throw new ErrorCys('NO_PODES_CAMBIAR_TU_PROPIA_CUENTA');
    if (c.estado === 'eliminado') throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    c.clave = claveProvisoria(); c.debeCambiarClave = true;
    cerrarSesionesDe(c.id);
    anota('seg', 'Contraseña nueva', c.nombre);
    return c.clave;
  },
  async cambiarMiClave(actual, nueva) {
    await espera();
    const c = yo();
    if (!c) throw new ErrorCys('NO_AUTORIZADO');
    if (c.clave !== actual) throw new ErrorCys('TU_CLAVE_NO_ES_ESA');
    if (nueva.length < 8) throw new ErrorCys('CLAVE_CORTA');
    c.clave = nueva; c.debeCambiarClave = false;
    anota('seg', 'Contraseña cambiada', c.nombre);
  },
  async bloquearEmpleado(id, bloqueado) {
    await espera();
    admin();
    const c = laCuenta(id);
    if (c.estado === 'eliminado') throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    const estado = bloqueado ? 'bloqueado' : 'activo';
    cuidarEmpleado(c, c.rol, estado);
    c.estado = estado;
    if (bloqueado) cerrarSesionesDe(c.id);
    anota('seg', bloqueado ? 'Cuenta bloqueada' : 'Cuenta desbloqueada', c.nombre);
  },
  async eliminarEmpleado(id, clave, pasarA) {
    await espera();
    miClave(clave);
    const c = laCuenta(id);
    if (c.estado === 'eliminado') throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    if (pasarA !== null && !CUENTAS.some(x => x.id === pasarA && x.id !== id && x.rol === 'vendedor' && x.estado === 'activo')) throw new ErrorCys('ELEGI_UN_VENDEDOR');
    const antes = CLIENTES.filter(x => x.vendedorId === id).map(x => [x, x.vendedorId] as const);
    CLIENTES.forEach(x => { if (x.vendedorId === id) x.vendedorId = pasarA; });     // app.pasar_clientes
    try { cuidarEmpleado(c, c.rol, 'eliminado'); }
    catch (e) { antes.forEach(([x, v]) => { x.vendedorId = v; }); throw e; }
    c.estado = 'eliminado';
    cerrarSesionesDe(c.id);
    anota('seg', 'Cuenta eliminada', c.nombre + (pasarA !== null ? ` · sus clientes pasaron a ${laCuenta(pasarA).nombre}` : ''));
  },
  async restaurarEmpleado(id) {
    await espera();
    admin();
    const c = laCuenta(id);
    if (c.estado !== 'eliminado') throw new ErrorCys('EMPLEADO_NO_ENCONTRADO');
    if (CUENTAS.some(x => x.id !== id && x.estado !== 'eliminado' && x.nombre.toLowerCase() === c.nombre.toLowerCase())) throw new ErrorCys('NOMBRE_REPETIDO');
    c.estado = 'activo'; c.clave = claveProvisoria(); c.debeCambiarClave = true; c.quitados = [];
    anota('seg', 'Cuenta restaurada', c.nombre);
    return c.clave;
  },

  // ---- Clientes ----
  async clientesAdm(): Promise<ClienteAdm[]> {
    await espera();
    if (yo()?.rol !== 'administrador') return [];
    return CLIENTES.map(c => ({
      id: c.id, nombre: c.nombre, razonSocial: c.razonSocial, ruc: c.ruc, direccion: c.direccion, telefono: c.telefono,
      vendedorId: c.vendedorId, vendedor: CUENTAS.find(x => x.id === c.vendedorId)?.nombre ?? null, activo: c.activo, credito: c.credito, debe: deudaDe(c.id),
      pedidosSinFacturar: PEDIDOS.filter(p => p.cliente === c.nombre && ['enviado', 'preparando', 'preparado'].includes(p.estado)).length,
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  },
  async guardarCliente(d) {
    await espera();
    admin();
    const t = (x: string, n: number) => x.trim().replace(/\s+/g, ' ').slice(0, n) || null;
    const nombre = t(d.nombre, 80), ruc = d.ruc.trim().replace(/\./g, '') || null;
    if (!nombre) throw new ErrorCys('FALTA_EL_NOMBRE_DEL_LOCAL');
    if (!ruc || !/^\d{5,8}(-\d)?$/.test(ruc)) throw new ErrorCys('RUC_NO_VALIDO');
    const otro = CLIENTES.find(x => x.id !== d.id && x.ruc?.split('-')[0] === ruc.split('-')[0]);
    if (otro) throw new ErrorCys('RUC_REPETIDO', otro.nombre);
    if (d.vendedorId !== null && !CUENTAS.some(x => x.id === d.vendedorId && x.rol === 'vendedor' && x.estado === 'activo')) throw new ErrorCys('ELEGI_UN_VENDEDOR');
    const datos = { nombre, ruc, razonSocial: t(d.razonSocial, 80), direccion: t(d.direccion, 80), telefono: t(d.telefono, 30), vendedorId: d.vendedorId };
    if (d.id === null) { CLIENTES.push({ id: 'c' + (CLIENTES.length + 1), ...datos, credito: 0, activo: true }); anota('seg', 'Cliente nuevo', nombre); return; }
    const c = CLIENTES.find(x => x.id === d.id);
    if (!c) throw new ErrorCys('CLIENTE_NO_DISPONIBLE');
    Object.assign(c, datos);
    anota('seg', 'Cliente editado', nombre);
  },
  async activarCliente(id, activo) {
    await espera();
    admin();
    const c = CLIENTES.find(x => x.id === id);
    if (!c) throw new ErrorCys('CLIENTE_NO_DISPONIBLE');
    if (activo && CLIENTES.some(x => x !== c && x.activo && x.ruc?.split('-')[0] === c.ruc?.split('-')[0])) throw new ErrorCys('RUC_REPETIDO');
    c.activo = activo;
    anota('seg', activo ? 'Cliente restaurado' : 'Cliente eliminado', c.nombre);
  },

  // ---- Historial de facturas ----
  async historial(desde, hasta, texto) {
    await espera();
    const c = cajero();
    const tope = c.rol === 'cajero' && desde < tresMeses() ? tresMeses() : desde;
    const q = sinTilde(texto.trim());
    const ruc = (f: FacP) => CLIENTES.find(x => x.id === f.clienteId)?.ruc ?? '';
    return facturas()
      .filter(f => f.dia <= hasta && (f.dia >= tope || (c.rol === 'cajero' && f.estado === 'por_cobrar' && f.dia >= desde)))
      .filter(f => !q || sinTilde(f.cliente).includes(q) || f.numero.includes(q) || ruc(f).includes(q))
      .sort((a, b) => b.dia.localeCompare(a.dia) || b.numero.localeCompare(a.numero))
      .map(f => ({ id: f.id, dia: f.dia, numero: f.numero, cliente: f.cliente, vendedor: f.vendedor, pago: f.pago, estado: f.estado, total: f.estado === 'anulada' ? 0 : netoF(f) }));
  },
  async verFactura(id) {
    await espera();
    cajero();
    const f = laFactura(id), cl = CLIENTES.find(x => x.id === f.clienteId);
    return {
      id: f.id, dia: f.dia, numero: f.numero, cliente: f.cliente, vendedor: f.vendedor, pago: f.pago, estado: f.estado, total: netoF(f),
      ruc: cl?.ruc ?? null, razonSocial: cl?.razonSocial ?? null, direccion: cl?.direccion ?? null, telefono: cl?.telefono ?? null, pedido: f.pedido,
      items: f.items.map(i => ({ nombre: nomItem(i), cantidad: i.cantidad, total: i.cantidad * i.precio })),
      devuelto: f.items.reduce((t, i) => t + i.devuelto * i.precio, 0), credito: f.usado, motivoAnulada: f.motivo,
    };
  },

  // ---- Factura electrónica (SIFEN) ----
  async sifenDeFactura(facturaId) {
    await espera();
    const f = facturas().find(x => x.id === facturaId);
    return f ? estadoFE(f) : null;
  },
  async sifenKude(facturaId) {
    await espera();
    const f = laFactura(facturaId);
    if (f.pedido === null && yo()?.rol === 'vendedor') throw new ErrorCys('NO_AUTORIZADO');
    return docsDe(f).map(({ d }): DocSifen => ({
      id: d.id, tipo: d.tipo, numero: d.numero, estado: d.estado, cdc: firmado(d.estado) ? cdcDe(f, d.tipo) : null,
      qr: null, xml: firmado(d.estado) ? xmlDe(f, d) : null, emitido: f.dia, ambiente: SIFEN_DATOS.ambiente, cdcFactura: d.tipo === 5 ? cdcDe(f, 1) : null,
    }));
  },
  async sifenFirmar() {
    await espera();
    for (const d of DOCS.values()) if (d.estado === 'por_firmar') d.estado = 'enviado';
  },
  async sifenResumen() {
    await espera();
    if (yo()?.rol !== 'administrador') return null;
    const l = [...DOCS.values()];
    return { ambiente: SIFEN_DATOS.ambiente, rechazados: l.filter(d => d.estado === 'rechazado').length, atrasados: 0,
      pendientes: l.filter(d => ['por_firmar', 'firmado', 'enviado', 'por_cancelar', 'por_inutilizar'].includes(d.estado)).length,
      eventosRechazados: l.reduce((t, d) => t + d.eventos.filter(e => e.estado === 'rechazado').length, 0) };
  },
  async sifenLista(estado) {
    await espera();
    admin();
    // las últimas facturas ya tienen su documento; para ver la pantalla, una rechazada por el RUC del cliente
    const recientes = facturas().filter(f => f.dia >= atrasP(3));
    recientes.forEach(docsDe);
    const conRuc = recientes.find(f => f.clienteId && f.estado !== 'anulada' && DOCS.get(f.id)?.estado === 'enviado');
    if (conRuc && ![...DOCS.values()].some(d => d.mensajes.length)) {
      const d = DOCS.get(conRuc.id)!; d.estado = 'rechazado'; d.mensajes = [{ codigo: '1306', mensaje: 'RUC del receptor inexistente' }];
    }
    return [...DOCS.entries()].map(([k, d]) => ({ d, f: laFactura(k.replace(':nc', '')) }))
      .filter(({ d, f }) => estado ? d.estado === estado : (!['aprobado', 'cancelado', 'inutilizado'].includes(d.estado) || f.dia >= atrasP(3)))
      .sort((a, b) => b.f.dia.localeCompare(a.f.dia) || b.d.id - a.d.id)
      .map(({ d, f }): DocSifenAdm => {
        const cl = CLIENTES.find(x => x.id === f.clienteId);
        return {
          id: d.id, tipo: d.tipo, numero: d.numero, estado: d.estado, cdc: firmado(d.estado) ? cdcDe(f, d.tipo) : null, dia: f.dia, hora: f.hora,
          cliente: d.nombre ?? f.cliente, ruc: d.ruc ?? cl?.ruc ?? '44444401-7', total: d.tipo === 5 ? totalF(f) - netoF(f) : totalF(f),
          facturaId: f.id, facturaNumero: f.numero, mensajes: d.mensajes, error: null, intentos: d.estado === 'rechazado' ? 1 : 0, eventos: d.eventos,
        };
      });
  },
  async sifenReintentar(id) {
    await espera(); admin();
    const d = [...DOCS.values()].find(x => x.id === id);
    if (!d || !['rechazado', 'firmado', 'por_firmar'].includes(d.estado)) throw new ErrorCys('ESE_DOCUMENTO_NO_SE_REINTENTA');
    d.estado = 'enviado'; d.mensajes = [];
  },
  async sifenReintentarEvento(id) {
    await espera(); admin();
    const e = [...DOCS.values()].flatMap(d => d.eventos).find(x => x.id === id);
    if (!e || e.estado !== 'rechazado') throw new ErrorCys('ESE_EVENTO_NO_SE_REINTENTA');
    e.estado = 'pendiente';
  },
  async sifenCorregirCliente(id, ruc, nombre) {
    await espera(); admin();
    const d = [...DOCS.values()].find(x => x.id === id);
    if (!nombre.trim()) throw new ErrorCys('FALTA_EL_NOMBRE');
    if (!/^\d{5,8}(-\d)?$/.test(ruc.trim()) || (ruc.includes('-') && dv11(ruc.split('-')[0]) !== +ruc.split('-')[1])) throw new ErrorCys('RUC_DEL_CLIENTE_NO_VALIDO');
    if (!d || d.estado !== 'rechazado') throw new ErrorCys('SOLO_SE_CORRIGE_LO_RECHAZADO');
    d.ruc = ruc.trim(); d.nombre = nombre.trim(); d.estado = 'enviado'; d.mensajes = [];
  },
  async sifenInutilizar(timbradoId, tipo, desde, hasta, motivo) {
    await espera(); admin();
    const t = TIMBRADOS.find(x => x.id === timbradoId);
    if (motivo.trim().length < 5) throw new ErrorCys('EL_MOTIVO_DEBE_TENER_ENTRE_5_Y_500_LETRAS');
    if (!t || !(desde >= 1 && hasta >= desde && hasta < (tipo === 1 ? t.siguiente : t.ncSiguiente))) throw new ErrorCys('RANGO_NO_VALIDO');
    if (tipo === 1 && facturas().some(f => { const x = +f.numero.slice(8); return x >= desde && x <= hasta && f.estado !== 'anulada'; })) throw new ErrorCys('HAY_NUMEROS_USADOS_EN_EL_RANGO');
  },
  async datosSifen() { await espera(); return { ...SIFEN_DATOS }; },
  async guardarDatosSifen(d) {
    await espera(); admin();
    if ([d.departamentoCodigo, d.distritoCodigo, d.ciudadCodigo].some(v => v.trim() && !/^\d{1,5}$/.test(v.trim()))) throw new ErrorCys('CODIGO_DE_LUGAR_NO_VALIDO');
    if (d.correo.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.correo.trim())) throw new ErrorCys('CORREO_NO_VALIDO');
    SIFEN_DATOS = { ...d };
  },
  async timbrados() { await espera(); admin(); return TIMBRADOS.map(t => ({ ...t })); },
  async crearTimbradoElectronico(t) {
    await espera(); admin();
    if (!/^\d{8}$/.test(t.numero) || !/^\d{3}$/.test(t.establecimiento) || !/^\d{3}$/.test(t.punto) || !/^\d{4}-\d{2}-\d{2}$/.test(t.inicio)
        || (t.serie && !/^[A-Z]{2}$/.test(t.serie)) || !(t.siguiente >= 1 && t.siguiente <= 9999999)) throw new ErrorCys('TIMBRADO_NO_VALIDO');
    if (TIMBRADOS.some(x => x.numero === t.numero && x.establecimiento === t.establecimiento && x.punto === t.punto)) throw new ErrorCys('YA_EXISTE');
    TIMBRADOS.forEach(x => { if (!x.electronico) x.activo = false; });
    TIMBRADOS.unshift({ id: TIMBRADOS.length + 1, ...t, serie: t.serie || null, electronico: true, ncSiguiente: 1, activo: true, venceEl: '9999-12-31' });
  },

  // ---- Facturar pedidos y recibir cobros ----
  async pedidosParaFacturar() {
    await espera();
    cajero();
    const hoy = hoyIso(), credito = (nombre: string) => CLIENTES.find(c => c.nombre === nombre)?.credito ?? 0;
    const por: PedidoFact[] = PEDIDOS.filter(p => p.estado === 'preparado').map(p => ({
      id: p.id, numero: p.numero, cliente: p.cliente, vendedor: p.vendedor, hora: p.hora, nota: p.nota, creditoCliente: credito(p.cliente), factura: null,
      items: p.items.filter(l => (l.preparada ?? 0) > 0).map(l => ({ id: l.id, productoId: l.productoId, codigo: l.codigo, producto: l.producto, foto: l.foto,
        forma: l.forma, unidades: l.unidades, cantidad: l.preparada!, precio: l.precio, devuelto: 0 })),
    }));
    const hechas: PedidoFact[] = facturas().filter(f => f.pedido !== null && (f.estado === 'por_cobrar' || f.cobro?.dia === hoy || (f.dia === hoy && f.estado === 'devuelta')))
      .map(f => ({
        id: f.pedidoId ?? 'p' + f.pedido, numero: f.pedido!, cliente: f.cliente, vendedor: f.vendedor, hora: f.hora, nota: null, creditoCliente: credito(f.cliente),
        items: f.items.map(lineaF),
        factura: { id: f.id, numero: f.numero, dia: f.dia, estado: f.estado, total: totalF(f), usado: f.usado, devuelto: totalF(f) - netoF(f), pendiente: pendienteF(f),
          cobro: f.cobro && { metodo: f.cobro.metodo, monto: f.cobro.monto, dia: f.cobro.dia }, conDevolucion: f.devs > 0 },
      }));
    return [...por, ...hechas];
  },
  async facturarPedido(id) {
    await espera();
    cajero();
    const p = PEDIDOS.find(x => x.id === id);
    if (!p || p.estado !== 'preparado') throw new ErrorCys('EL_PEDIDO_NO_ESTA_PARA_FACTURAR');
    const cli = CLIENTES.find(c => c.nombre === p.cliente), numero = '001-001-' + String(correlativo++).padStart(7, '0');
    const items = p.items.filter(l => (l.preparada ?? 0) > 0).map(l => { const pr = PRODUCTOS.find(x => x.id === l.productoId)!; return { id: 'f' + idItem++, p: pr, forma: l.forma, unidades: l.unidades,
      cantidad: l.preparada!, precio: l.precio, devuelto: 0, ...costoYComision(pr, l.unidades, true) }; });
    items.forEach(i => { i.p.libre += i.cantidad * i.unidades; mover(i.p, 'venta', -i.cantidad * i.unidades, `Factura ${numero} · Pedido ${p.numero}`); });
    const total = items.reduce((t, i) => t + i.cantidad * i.precio, 0), usado = cli ? Math.min(cli.credito, total) : 0;
    if (cli) cli.credito -= usado;
    const f: FacP = { id: 'fp' + idItem++, dia: hoyIso(), hora: p.hora, numero, clienteId: cli?.id ?? null, cliente: p.cliente, vendedor: p.vendedor, pedido: p.numero, pedidoId: p.id,
      caja: null, estado: usado === total ? 'pagada' : 'por_cobrar', items, usado, pago: usado === total ? 'Crédito a favor' : null,
      cobro: usado === total ? { caja: null, metodo: 'Crédito a favor', monto: 0, dia: hoyIso() } : null, motivo: null, devs: 0, devPaga: false };
    facturas().push(f);
    p.estado = 'facturado';
    return { facturaId: f.id, numero, total, creditoUsado: usado, pendiente: total - usado };
  },
  async porCobrar(): Promise<FacturaCobro[]> {
    await espera();
    cajero();
    return facturas().filter(f => f.pedido !== null && f.estado === 'por_cobrar').sort((a, b) => a.dia.localeCompare(b.dia) || a.numero.localeCompare(b.numero))
      .map(f => ({ id: f.id, numero: f.numero, pedido: f.pedido!, cliente: f.cliente, vendedor: f.vendedor, dia: f.dia, pendiente: pendienteF(f) }));
  },
  async cobrosDeMiCaja() {
    await espera();
    cajero();
    return (caja?.cobros ?? []).map(x => { const f = laFactura(x.facturaId); return { id: f.id, cliente: f.cliente, vendedor: f.vendedor, metodo: NOMBRE_METODO[x.metodo], monto: x.monto }; }).reverse();
  },
  async recibirCobros(lista) {
    await espera();
    cajero();
    const c = laCaja();
    const fs = lista.map(x => {
      if (x.metodo !== 'efectivo' && x.metodo !== 'transferencia') throw new ErrorCys('PAGO_NO_VALIDO');
      const f = facturas().find(y => y.id === x.facturaId);
      if (!f || f.estado !== 'por_cobrar') throw new ErrorCys('ESA_FACTURA_YA_NO_SE_COBRA');
      return [f, x.metodo] as const;
    });
    if (!fs.length) throw new ErrorCys('ELEGI_UNA_FACTURA');
    let total = 0, ef = 0;
    for (const [f, metodo] of fs) {
      const m = pendienteF(f);
      c.cobros.push({ facturaId: f.id, metodo, monto: m });
      f.cobro = { caja: c.numero, metodo: NOMBRE_METODO[metodo], monto: m, dia: hoyIso() }; f.estado = 'pagada'; f.pago = NOMBRE_METODO[metodo];
      total += m; if (metodo === 'efectivo') ef += m;
    }
    anota('din', 'Cobros recibidos', `${[...new Set(fs.map(x => x[0].vendedor))].join(', ')} · ${fs.length} factura${fs.length === 1 ? '' : 's'}`, total);
    return { facturas: fs.length, total, efectivo: ef };
  },
  async deshacerCobro(id) {
    await espera();
    cajero();
    const c = laCaja(), f = laFactura(id);
    if (f.pedido === null || f.estado !== 'pagada') throw new ErrorCys('ESE_COBRO_NO_SE_PUEDE_DESHACER');
    const k = c.cobros.findIndex(x => x.facturaId === id);
    if (k < 0) throw new ErrorCys('SOLO_SE_DESHACE_CON_LA_MISMA_CAJA_ABIERTA');
    if (f.devPaga) throw new ErrorCys('YA_TIENE_UNA_DEVOLUCION');
    const x = c.cobros[k];
    if (x.metodo === 'efectivo' && x.monto > efectivo(c)) throw new ErrorCys('NO_HAY_SUFICIENTE_EFECTIVO');
    c.cobros.splice(k, 1);
    f.estado = 'por_cobrar'; f.cobro = null; f.pago = null;
    anota('din', 'Cobro deshecho', `${f.cliente} · ${f.numero}`, x.monto);
  },

  // ---- Devoluciones ----
  async facturasParaDevolver(texto) {
    await espera();
    const c = cajero(), q = sinTilde(texto.trim()), tres = tresMeses();
    const doc = (f: FacP): DocDevolucion => ({ id: f.id, numero: f.numero, cliente: f.cliente, conCliente: f.clienteId !== null,
      detalle: f.pedido !== null ? `Pedido ${f.pedido} · ${f.vendedor}` : 'Venta en caja', pagada: f.estado === 'pagada' });
    return facturas().filter(f => f.estado === 'por_cobrar' || (f.estado === 'pagada' && (f.dia >= tres || c.rol === 'administrador')))
      .map(f => [f, doc(f)] as const)
      .filter(([f, d]) => !q || sinTilde(`${d.numero} ${d.cliente} ${CLIENTES.find(x => x.id === f.clienteId)?.ruc ?? ''} ${d.detalle}`).includes(q))
      .sort((a, b) => b[1].numero.localeCompare(a[1].numero)).slice(0, 30).map(x => x[1]);
  },
  async verParaDevolver(id) {
    await espera();
    cajero();
    const f = laFactura(id);
    return { id: f.id, numero: f.numero, cliente: f.cliente, conCliente: f.clienteId !== null, detalle: f.pedido !== null ? `Pedido ${f.pedido} · ${f.vendedor}` : 'Venta en caja',
      pagada: f.estado === 'pagada', items: f.items.map(lineaF) };
  },
  async registrarDevolucion(id, items, motivo, destino) {
    await espera();
    const c = puede('registrar_devolucion');
    if (!motivo.trim()) throw new ErrorCys('FALTA_EL_MOTIVO');
    const f = facturas().find(x => x.id === id);
    if (!f || (f.estado !== 'por_cobrar' && f.estado !== 'pagada') || (f.estado === 'pagada' && f.dia < tresMeses() && c.rol !== 'administrador'))
      throw new ErrorCys('ESA_FACTURA_NO_TIENE_NADA_PARA_DEVOLVER');
    const fe = estadoFE(f);   // reglas de la DNIT (db/13)
    if (fe.estado !== 'aprobado') throw new ErrorCys('LA_FACTURA_NO_ESTA_APROBADA_EN_SIFEN');
    if (fe.sinNombre) throw new ErrorCys('LA_NOTA_DE_CREDITO_NECESITA_CLIENTE');
    let dest: 'credito_a_favor' | 'efectivo' | 'descuento' = 'descuento';
    if (f.estado === 'pagada') {
      if (!destino) throw new ErrorCys('ELEGI_CREDITO_O_DINERO');
      if (destino === 'credito_a_favor' && f.clienteId === null) throw new ErrorCys('SIN_CLIENTE_SOLO_SE_DEVUELVE_DINERO');
      dest = destino;
    }
    const lineas = items.map(x => ({ x, i: f.items.find(i => i.id === x.itemId) }));
    if (!lineas.length || new Set(items.map(x => x.itemId)).size !== items.length
      || lineas.some(({ x, i }) => !i || !Number.isInteger(x.cantidad) || x.cantidad < 1 || x.cantidad > i.cantidad - i.devuelto)) throw new ErrorCys('CANTIDAD_NO_VALIDA');
    const monto = lineas.reduce((t, { x, i }) => t + x.cantidad * i!.precio, 0);
    const k = dest === 'efectivo' ? laCaja() : null;
    if (k && monto > efectivo(k)) throw new ErrorCys('NO_HAY_SUFICIENTE_EFECTIVO');
    for (const { x, i } of lineas) { i!.devuelto += x.cantidad; mover(i!.p, 'devolucion', x.cantidad * i!.unidades, `Factura ${f.numero} · ${motivo.trim()}`); }
    const cli = CLIENTES.find(x => x.id === f.clienteId);
    if (dest === 'credito_a_favor') cli!.credito += monto;
    else if (k) k.devs.push({ numero: f.numero, monto });
    else if (f.usado > netoF(f)) { if (cli) cli.credito += f.usado - netoF(f); f.usado = netoF(f); }   // se le repone el crédito que sobra
    f.devs++; if (dest !== 'descuento') f.devPaga = true;
    if (f.items.every(i => i.devuelto === i.cantidad)) f.estado = 'devuelta';
    else if (f.estado === 'por_cobrar' && pendienteF(f) === 0) { f.estado = 'pagada'; f.cobro = { caja: null, metodo: 'Crédito a favor', monto: 0, dia: hoyIso() }; }
    const t = dest === 'efectivo' ? 'Dinero devuelto' : dest === 'credito_a_favor' ? 'Crédito a favor' : 'Descontado de la factura';
    DEVS.unshift({ cliente: f.cliente, hora: hora(), destino: t, monto });
    anota('fac', 'Devolución', `${f.cliente} · ${f.numero} · ${motivo.trim()} · ${t}`, monto);
    return { monto };
  },
  async ultimasDevoluciones() { await espera(); cajero(); return DEVS.slice(0, 5).map(d => ({ ...d })); },

  // ---- Cierres de caja ----
  async cierresDeCaja() {
    await espera();
    admin();
    const L = cierres();
    return [...(ABIERTA ? [ABIERTA] : []), ...(caja ? [cierreDe(caja, null)] : []), ...L].map(c => ({ ...c, retiros: [...c.retiros], anuladas: [...c.anuladas], porMetodo: { ...c.porMetodo } }));
  },
  async revisarCaja(numero) {
    await espera();
    admin();
    const c = cierres().find(x => x.numero === numero && x.contado !== null);
    if (!c) throw new ErrorCys('CAJA_NO_ENCONTRADA');
    c.revisada = true;
  },

  // ---- Seguridad ----
  async actividad() {
    await espera();
    admin();
    semillaLog();
    return LOG.map(x => ({ ...x }));
  },
  async sesiones(): Promise<Sesion[]> {
    await espera();
    admin();
    const esta = miSesion()!;
    return SESIONES.map(x => {
      const c = laCuenta(x.empleadoId);
      return { id: x.id, empleadoId: x.empleadoId, nombre: c.nombre, rol: c.rol, equipo: x.equipo, ultima: x.ultima, esta: x === esta };
    });
  },
  async cerrarSesion(id) {
    await espera();
    admin();
    const i = SESIONES.findIndex(x => x.id === id);
    if (i < 0 || SESIONES[i] === miSesion()) throw new ErrorCys('SESION_NO_ENCONTRADA');
    const x = SESIONES.splice(i, 1)[0];
    anota('seg', 'Sesión cerrada', `${laCuenta(x.empleadoId).nombre} · ${x.equipo}`);
  },
  async guardarReglas(r) {
    await espera();
    admin();
    if (r.pausaMinutos !== undefined && ![0, 5, 15, 30].includes(r.pausaMinutos)) throw new ErrorCys('REGLA_NO_VALIDA');
    if (r.retiroMaximo !== undefined && r.retiroMaximo !== null && !(r.retiroMaximo > 0)) throw new ErrorCys('REGLA_NO_VALIDA');
    if (r.codigoParaAdmin) throw new ErrorCys('PRIMERO_ENTRA_CON_EL_CODIGO');
    const gs = (n: number) => n.toLocaleString('es-PY');
    if (r.pausaMinutos !== undefined && r.pausaMinutos !== NEGOCIO.pausaMinutos)
      anota('seg', 'Regla de seguridad cambiada', `Caja sin uso: ${r.pausaMinutos ? `A los ${r.pausaMinutos} minutos` : 'Nunca'}`);
    if (r.retiroMaximo !== undefined && r.retiroMaximo !== NEGOCIO.retiroMaximo)
      anota('seg', 'Regla de seguridad cambiada', `Límite de retiro: ${r.retiroMaximo ? gs(r.retiroMaximo) + ' Gs.' : 'Sin límite'}`);
    if (r.codigoParaAdmin === false && NEGOCIO.codigoParaAdmin) anota('seg', 'Regla de seguridad cambiada', 'Código al celular: No pedir');
    Object.assign(NEGOCIO, r);
  },
};
