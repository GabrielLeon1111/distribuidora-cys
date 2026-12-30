// Datos de prueba en memoria, para armar las pantallas sin tocar Supabase.
// Se reemplaza por la capa de Supabase sin cambiar las pantallas.
// Copia las reglas del servidor (db/03 y db/05) para que los avisos salgan igual.
import {
  ErrorCys, type CajaAbierta, type Cliente, type Contadores, type Cuenta, type Datos, type FacturaDeCaja,
  type Negocio, type Producto, type Retiro, type Rol, type Agrupar, type FilaInforme, type Informe,
} from './tipos';

const CUENTAS: (Cuenta & { clave: string; bloqueada?: boolean })[] = [
  { id: 1, nombre: 'Administrador', usuario: 'admin', rol: 'administrador', debeCambiarClave: false, clave: 'prueba' },
  { id: 2, nombre: 'Ana', usuario: 'ana', rol: 'cajero', debeCambiarClave: false, clave: 'prueba' },
  { id: 3, nombre: 'Luis', usuario: 'luis', rol: 'preparador', debeCambiarClave: false, clave: 'prueba' },
  { id: 4, nombre: 'Marcos', usuario: 'marcos', rol: 'vendedor', debeCambiarClave: false, clave: 'prueba' },
  { id: 6, nombre: 'Pedro', usuario: 'pedro', rol: 'cajero', debeCambiarClave: false, clave: 'prueba', bloqueada: true },
];

const NEGOCIO: Negocio = { nombre: 'Distribuidora CyS', ruc: null, pausaMinutos: 15, retiroMaximo: null };

// Los mismos artículos del prototipo
const FORMAS: Record<string, [string, number, number][]> = {
  Z001: [['docena', 12, 174000]], B002: [['paquete', 12, 33000]], A004: [['caja', 12, 158000]],
};
const CAT: Record<string, string> = { A: 'Almacén', B: 'Bebidas', L: 'Limpieza', Z: 'Calzados' };
let idForma = 1;
const PRODUCTOS: Producto[] = ([
  ['A001', 'Arroz tipo 1 · 5 kg', 38500, 37, 10], ['A002', 'Azúcar · 1 kg', 7200, 48, 10], ['A003', 'Aceite de girasol · 900 ml', 14500, 36, 10],
  ['A004', 'Yerba mate · 500 g', 13800, 50, 5], ['A005', 'Fideo tallarín · 400 g', 4900, 80, 10], ['A006', 'Harina de trigo · 1 kg', 5600, 60, 5],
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
function gastosDel(dia: string) {
  const f = fechaDe(dia), a = azar(f.getFullYear() * 13 + f.getMonth());
  if (f > new Date()) return 0;
  return ({ 1: 2500000, 5: 600000 + Math.round(a() * 300) * 1000, 10: 6000000, 15: 700000 + Math.round(a() * 400) * 1000 } as Record<number, number>)[f.getDate()] ?? 0;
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
  async contadores(_rol: Rol): Promise<Contadores> { return { facturar: 2, cobrar: 4, preparar: 3, avisos: 7 }; },

  async miCaja(): Promise<CajaAbierta | null> { return caja && { numero: caja.numero, desde: caja.desde }; },
  async proximaCaja() { return proxima; },
  async abrirCaja(monto) {
    await espera();
    if (!(monto > 0)) throw new ErrorCys('ESCRIBI_EL_MONTO_INICIAL');
    if (caja) throw new ErrorCys('YA_TENES_UNA_CAJA_ABIERTA');
    caja = { numero: proxima++, desde: hora(), inicial: monto, ventas: [], retiros: [] };
    return { numero: caja.numero, desde: caja.desde };
  },
  async productos() { return PRODUCTOS.map(p => ({ ...p, formas: [...p.formas] })); },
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
    lineas.forEach(l => { l.p.libre -= l.u; });
    const numero = '001-001-' + String(correlativo++).padStart(7, '0');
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
    v.items.forEach(i => { i.p.libre += i.u; });
    const cli = CLIENTES.find(x => x.id === v.clienteId);
    if (cli) cli.credito += v.usado;
  },
  async cerrarCaja(contado) {
    await espera();
    if (!(contado >= 0)) throw new ErrorCys('CONTA_EL_EFECTIVO');
    laCaja();
    caja = null;
  },

  async informe(desde: string, hasta: string, por: Agrupar): Promise<Informe> {
    await espera();
    if (yo()?.rol !== 'administrador') return { negocio: NEGOCIO.nombre, desde, hasta, por, filas: [], vendedores: [], productos: [] };
    const d0 = fechaDe(desde), d1 = fechaDe(hasta), largo = Math.round((d1.getTime() - d0.getTime()) / 864e5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || largo < 0) throw new ErrorCys('FECHAS_MAL');
    if ((por === 'dia' && largo > 366) || largo > 3660) throw new ErrorCys('RANGO_MUY_LARGO');
    const filas = new Map<string, FilaInforme>(), ven = new Map<number, { f: number; v: number; g: number; c: number }>();
    const pro = new Map<number, { u: number; v: number; g: number }>();
    const llave = (t: string) => (por === 'mes' ? t.slice(0, 8) + '01' : t);
    for (const x = por === 'mes' ? new Date(d0.getFullYear(), d0.getMonth(), 1) : new Date(d0); x <= d1;
      por === 'mes' ? x.setMonth(x.getMonth() + 1) : x.setDate(x.getDate() + 1)) {
      filas.set(isoDe(x), { periodo: isoDe(x), facturas: 0, vendido: 0, costo: 0, iva: 0, comision: 0, ganancia: 0, gastos: 0, limpia: 0 });
    }
    for (const x = new Date(d0); x <= d1; x.setDate(x.getDate() + 1)) {
      const dia = isoDe(x), f = filas.get(llave(dia))!, r = ventasDel(dia);
      f.facturas += r.facturas;
      f.gastos += gastosDel(dia);
      for (const l of r.lineas) {
        const g = l.vendido - l.costo - l.iva - l.com;
        f.vendido += l.vendido; f.costo += l.costo; f.iva += l.iva; f.comision += l.com;
        const e = ven.get(l.v) ?? { f: 0, v: 0, g: 0, c: 0 }; e.v += l.vendido; e.g += g; e.c += l.com; ven.set(l.v, e);
        const p = pro.get(l.p) ?? { u: 0, v: 0, g: 0 }; p.u += l.q; p.v += l.vendido; p.g += g; pro.set(l.p, p);
      }
      // facturas por vendedor: una por cada vez que empieza otra venta del mismo vendedor
      r.lineas.forEach((l, i) => { if (i === 0 || r.lineas[i - 1].v !== l.v) ven.get(l.v)!.f++; });
    }
    for (const f of filas.values()) { f.ganancia = f.vendido - f.costo - f.iva - f.comision; f.limpia = f.ganancia - f.gastos; }
    const total = [...ven.values()].reduce((t, e) => t + e.v, 0);
    return {
      negocio: NEGOCIO.nombre, desde, hasta, por, filas: [...filas.values()],
      vendedores: [...ven].sort((a, b) => b[1].v - a[1].v).map(([i, e]) => ({
        vendedor: VENDEDORES[i], facturas: e.f, vendido: e.v, ganancia: e.g, comision: e.c, parte: total ? Math.round(1000 * e.v / total) / 10 : 0,
      })),
      productos: [...pro].filter(x => x[1].u > 0).sort((a, b) => b[1].v - a[1].v).slice(0, 100).map(([i, p], n) => ({
        puesto: n + 1, producto: PRODUCTOS[i].nombre, unidades: p.u, vendido: p.v, ganancia: p.g,
      })),
    };
  },
};
