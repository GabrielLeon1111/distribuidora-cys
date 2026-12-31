// Contrato entre las pantallas y los datos. Hoy lo cumple datos/prueba.ts;
// después lo cumple una capa con supabase-js que llama a las funciones de db/03, db/04 y db/05.
// La app nunca manda precios, totales, números ni quién lo hizo: los pone el servidor.

export type Rol = 'administrador' | 'cajero' | 'preparador' | 'vendedor';

export interface Cuenta {
  id: number;          // empleados.id
  nombre: string;      // empleados.nombre
  usuario: string;     // empleado_datos.usuario
  rol: Rol;
  debeCambiarClave: boolean;
}

/** Números que se muestran al lado de cada opción del menú. */
export interface Contadores {
  facturar: number;   // pedidos en estado "preparado"
  cobrar: number;     // facturas por cobrar
  preparar: number;   // pedidos sin confirmar (enviado o preparando)
  avisos: number;     // avisos "Para revisar" del resumen
}

/** negocio: datos y reglas. */
export interface Negocio {
  nombre: string;
  ruc: string | null;
  direccion: string | null;
  telefono: string | null;
  pausaMinutos: number;          // caja_pausa_minutos (0 = no se pausa)
  retiroMaximo: number | null;   // retiro_maximo (null = sin tope)
}

/** Caja abierta del cajero (cajas). */
export interface CajaAbierta { numero: number; desde: string }

/** Forma de venta: docena, paquete, caja (producto_formas). */
export interface Forma { id: number; nombre: string; unidades: number; precio: number }

/** Producto como lo ve el cajero (lista_productos): sin costos. */
export interface Producto {
  id: number;
  codigo: string;
  barras: string | null;
  nombre: string;
  marca: string | null;
  categoria: string;
  unidad: string;
  iva: 0 | 5 | 10;
  precio: number;
  libre: number;           // stock - reservado
  foto: string | null;
  formas: Forma[];
}

/** Cliente (lista_clientes). */
export interface Cliente {
  id: string;
  nombre: string;
  ruc: string | null;
  razonSocial: string | null;
  direccion: string | null;
  credito: number;         // crédito a favor
}

export type Metodo = 'efectivo' | 'transferencia' | 'tarjeta_debito' | 'tarjeta_credito';

/** vender_en_caja. El total es el que se vio en pantalla: si un precio cambió, el servidor avisa. */
export interface PedidoVenta {
  id: string;                                                   // lo crea la pantalla: reenviar no duplica
  items: { productoId: number; formaId: number | null; cantidad: number }[];
  pagos: { metodo: Metodo; monto: number }[];
  total: number;
  clienteId: string | null;
  usarCredito: boolean;
}
export interface VentaHecha { facturaId: string; numero: string; total: number; creditoUsado: number }

/** Factura de esta caja que todavía se puede anular. */
export interface FacturaDeCaja { id: string; numero: string; total: number; efectivo: number }

/** ver_retiro: lo que sale en el comprobante. */
export interface Retiro {
  id: number; cajaId: number; monto: number; fecha: string; motivo: string;
  cajero: string; entregadoA: string; negocio: string; ruc: string | null;
}

export interface Datos {
  /** Cuenta con la sesión abierta en este equipo, o null. */
  sesion(): Promise<Cuenta | null>;
  /** Entra con usuario y contraseña. Falla con un código (USUARIO_O_CLAVE, CUENTA_BLOQUEADA, SIN_CONEXION). */
  entrar(usuario: string, clave: string): Promise<Cuenta>;
  salir(): Promise<void>;
  /** Caja en pausa: vuelve a pedir usuario y contraseña de la misma cuenta. */
  reanudar(usuario: string, clave: string): Promise<void>;
  negocio(): Promise<Negocio>;
  /** Datos del negocio (administrador): nombre, RUC, dirección y teléfono. Lo vacío queda null. */
  guardarNegocio(d: { nombre: string; ruc: string; direccion: string; telefono: string }): Promise<void>;
  contadores(rol: Rol): Promise<Contadores>;

  // ---- Caja (módulo 2) ----
  /** Caja abierta de la cuenta (cajero), o null. */
  miCaja(): Promise<CajaAbierta | null>;
  /** Número que va a tener la próxima caja. */
  proximaCaja(): Promise<number>;
  abrirCaja(monto: number): Promise<CajaAbierta>;
  productos(): Promise<Producto[]>;
  clientes(): Promise<Cliente[]>;
  crearCliente(nombre: string, ruc: string): Promise<Cliente>;
  venderEnCaja(v: PedidoVenta): Promise<VentaHecha>;
  /** Devuelve el número del retiro, para imprimir el comprobante. */
  retirarDinero(monto: number, motivo: string, entregadoA: string): Promise<number>;
  verRetiro(id: number): Promise<Retiro>;
  facturasParaAnular(): Promise<FacturaDeCaja[]>;
  anularFactura(id: string, motivo: string): Promise<void>;
  /** Cierre ciego: no devuelve lo esperado ni la diferencia. */
  cerrarCaja(contado: number): Promise<void>;

  // ---- Preparar pedidos (módulo 3, preparador) ----
  /** Por preparar (enviado y preparando) y confirmados sin facturar. lista_pedidos + ver_pedido (db/04). */
  pedidosParaPreparar(): Promise<PedidoPrep[]>;
  /** empezar_pedido: queda a nombre de quien lo prepara. Si ya es suyo, no hace nada. */
  empezarPedido(id: string): Promise<void>;
  /** preparar_linea: lo que se juntó (null = sin revisar). motivo solo si falta. */
  prepararLinea(itemId: string, cantidad: number | null, motivo: MotivoFalta | null): Promise<void>;
  /** confirmar_pedido: queda preparado (pasa al cajero) o no cumplido. */
  confirmarPedido(id: string): Promise<'preparado' | 'no_cumplido'>;
  /** devolver_a_preparacion: vuelve a prepararse sin dueño, con lo ya marcado. */
  devolverAPreparacion(id: string): Promise<void>;

  // ---- Inventario (administrador) ----
  /** Todos los productos, activos e inactivos, con costos y comisión, por código (inventario, db/08). */
  inventario(): Promise<ProductoInv[]>;
  /** lista_movimientos (db/04), del más nuevo al más viejo. despues: id del último que se vio. */
  movimientos(despues: number | null): Promise<{ filas: Movimiento[]; siguiente: number | null }>;
  proveedores(): Promise<Proveedor[]>;
  /** registrar_compra (db/03). cantidad y costo son de la forma elegida (unidad, docena, caja). Fecha: hoy. */
  registrarCompra(c: { proveedorId: number; factura: string; items: { productoId: number; formaId: number | null; cantidad: number; costo: number }[] }): Promise<number>;
  /** mover_stock (db/03). ajuste: cantidad contada. averiado y devolucion_proveedor: lo que sale. Devuelve el stock que quedó. */
  moverStock(productoId: number, tipo: 'ajuste' | 'averiado' | 'devolucion_proveedor', cantidad: number, motivo: string): Promise<number>;
  /** guardar_producto (db/08 y db/09): alta o cambio, con formas y comisión, todo junto. Sin precio: no se vende todavía. */
  guardarProducto(p: ProductoGuardar): Promise<number>;
  /** activar_producto (db/08). */
  activarProducto(id: number, activo: boolean): Promise<void>;
  /** comision_a_varios (db/08). */
  comisionAVarios(ids: number[], pct: number): Promise<void>;

  // ---- Informe de ventas y ganancias (administrador) ----
  /** informe_ventas + informe_gastos (db/06), ventas_por_vendedor y productos_mas_vendidos (db/04). Fechas AAAA-MM-DD. */
  informe(desde: string, hasta: string, por: Agrupar): Promise<Informe>;
  /** por_cobrar_por_mes (db/10): lo que los clientes debían al cerrar cada mes; el último es hasta hoy. */
  porCobrarPorMes(meses: number): Promise<CobrarMes[]>;

  // ---- Comisiones y pagos a empleados (administrador, db/06) ----
  comisiones(): Promise<ComisionEmpleado[]>;
  pagosDeEmpleado(empleadoId: number): Promise<PagoEmpleado[]>;
  /** Cajas abiertas con su efectivo, para pagar desde una de ellas. */
  cajasAbiertas(): Promise<CajaParaPagar[]>;
  /** Paga y deja el gasto cargado. cajaId null: por fuera de la caja. Devuelve el número del pago. */
  pagarEmpleado(p: { empleadoId: number; tipo: TipoPago; monto: number; cajaId: number | null; detalle: string }): Promise<number>;
}

/** Producto como lo ve el administrador. costo = costo promedio; comision en %.
 *  precio null: se compró pero todavía no tiene precio de venta (no se vende, db/09). */
export interface ProductoInv extends Omit<Producto, 'precio'> {
  precio: number | null; stock: number; reservado: number; minimo: number; activo: boolean;
  costo: number; ultimoCosto: number; comision: number; ultimaCompra: string | null;
}

/** Alta (id null) o cambio. foto: undefined no la cambia, null la quita. */
export interface ProductoGuardar {
  id: number | null; codigo: string; nombre: string; barras: string | null; marca: string | null; categoria: string;
  iva: 0 | 5 | 10; precio: number | null; comision: number; minimo: number; foto?: string | null;
  formas: { nombre: string; unidades: number; precio: number }[];
}

export type TipoMovimiento = 'inicial' | 'compra' | 'venta' | 'anulacion' | 'devolucion' | 'ajuste' | 'averiado' | 'devolucion_proveedor';
export interface Movimiento {
  id: number; fecha: string; producto: string; tipo: TipoMovimiento; cantidad: number;
  costo: number; quedo: number; detalle: string | null; quien: string;
}
export interface Proveedor { id: number; nombre: string }

export type EstadoPedido = 'enviado' | 'preparando' | 'preparado' | 'facturado' | 'no_cumplido' | 'cancelado';
export type MotivoFalta = 'no_hay' | 'no_llego' | 'danado' | 'otro';

/** Línea del pedido (pedido_items). libre: stock − reservado del producto, ya sin lo que apartó esta línea. */
export interface LineaPedido {
  id: string; productoId: number; codigo: string; producto: string; foto: string | null;
  forma: string | null; unidades: number; cantidad: number; precio: number; detalle: string | null;
  preparada: number | null; motivo: MotivoFalta | null; libre: number;
}

export interface PedidoPrep {
  id: string; numero: number; estado: EstadoPedido; cliente: string; vendedor: string;
  preparadorId: number | null; preparador: string | null; hora: string; nota: string | null; items: LineaPedido[];
}

export type TipoPago = 'comision' | 'adelanto_comision' | 'sueldo' | 'adelanto_sueldo' | 'otro';

/** saldo = ganada − pagado. Negativo: adelanto que queda en contra y se descuenta de lo próximo. */
export interface ComisionEmpleado {
  id: number; nombre: string; rol: Rol; ganada: number; ganadaMes: number; porCobrar: number;
  pagado: number; saldo: number; ultimoPago: string | null;
}

export interface PagoEmpleado { id: number; tipo: TipoPago; monto: number; detalle: string | null; cajaId: number | null; pagadoPor: string; fecha: string }

export interface CajaParaPagar { id: number; cajero: string; efectivo: number }

export type Agrupar = 'dia' | 'mes';

/** Una fila por día o por mes. bruta = vendido − costo; neta = bruta − IVA − comisión − gastos.
 *  gastos no incluye los pagos de comisión (comisionesPagadas): ya salieron de la ganancia en cada venta. */
export interface FilaInforme {
  periodo: string; facturas: number; vendido: number; costo: number; bruta: number; iva: number;
  comision: number; gastos: number; neta: number; comisionesPagadas: number;
}

export interface GastoTipo { tipo: string; cantidad: number; monto: number; yaDescontado: boolean }

export interface VentaVendedor { vendedor: string; facturas: number; vendido: number; ganancia: number; comision: number; parte: number }

export interface VentaProducto { puesto: number; producto: string; unidades: number; vendido: number; ganancia: number }

/** mes = AAAA-MM-01. monto = facturas por cobrar a fin de ese mes (el mes actual: hoy). */
export interface CobrarMes { mes: string; monto: number; facturas: number }

export interface Informe {
  negocio: string; desde: string; hasta: string; por: Agrupar;
  filas: FilaInforme[]; vendedores: VentaVendedor[]; productos: VentaProducto[]; gastos: GastoTipo[];
}

/** Error con un código del servidor (STOCK_INSUFICIENTE...). La pantalla lo traduce. */
export class ErrorCys extends Error {
  constructor(public codigo: string, public detalle?: string) { super(codigo); }
}
