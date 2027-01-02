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
  nuevos: number;     // pedidos que levantaron los vendedores y nadie empezó a preparar (enviado)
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
  codigoParaAdmin: boolean;      // codigo_para_admin: el administrador entra con código del celular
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

  // ---- Gastos ----
  /** mes = AAAA-MM. Los meses pasados se ven pero no se cambian (ESE_MES_YA_ESTA_CERRADO). */
  gastosDelMes(mes: string): Promise<GastosDelMes>;
  /** Con retiroId: el retiro fue un gasto (clasificar_retiro). Si no, insert o update en gastos. */
  guardarGasto(g: GastoNuevo): Promise<void>;
  borrarGasto(id: number): Promise<void>;
  /** El retiro no fue un gasto (clasificar_retiro con false). */
  retiroNoEsGasto(id: number): Promise<void>;

  // ---- Empleados ----
  empleados(): Promise<Empleado[]>;
  /** Crea la cuenta (Edge Function "cuentas": la clave no la ve nadie más). Devuelve la contraseña provisoria. */
  crearEmpleado(d: DatosEmpleado): Promise<string>;
  editarEmpleado(id: number, d: DatosEmpleado): Promise<void>;
  guardarPermisos(id: number, quitados: Permiso[]): Promise<void>;
  /** Pide la contraseña del administrador. Devuelve la provisoria nueva y cierra las sesiones del empleado. */
  claveNueva(id: number, miClave: string): Promise<string>;
  cambiarMiClave(actual: string, nueva: string): Promise<void>;
  bloquearEmpleado(id: number, bloqueado: boolean): Promise<void>;
  /** pasarA: vendedor que se queda con sus clientes (null: todos los vendedores). */
  eliminarEmpleado(id: number, miClave: string, pasarA: number | null): Promise<void>;
  /** Vuelve a activo con una contraseña provisoria nueva. */
  restaurarEmpleado(id: number): Promise<string>;

  // ---- Recuperar la contraseña (sin sesión) ----
  /** Manda al correo de la cuenta, si tiene, un código de 6 números que vence en 5 minutos.
   *  Siempre responde igual (no dice si existe). Pedir otro anula el anterior.
   *  vence: fecha y hora ISO. codigoDePrueba: solo con datos de prueba, porque no se manda ningún correo. */
  recuperarClave(dato: string): Promise<{ vence: string; codigoDePrueba?: string }>;
  /** Verifica el código antes de pedir la contraseña nueva (no lo gasta). Al quinto intento mal se anula.
   *  Errores: CODIGO_INCORRECTO, CODIGO_VENCIDO, CODIGO_ANULADO. */
  verificarCodigo(dato: string, codigo: string): Promise<void>;
  /** Cambia la contraseña con el código verificado; lo gasta y cierra las sesiones abiertas de la cuenta. */
  cambiarClaveConCodigo(dato: string, codigo: string, nueva: string): Promise<void>;

  // ---- Historial de facturas (administrador y cajero) ----
  /** Desde y hasta: AAAA-MM-DD. El cajero ve tres meses (y lo que falta cobrar siempre). */
  historial(desde: string, hasta: string, texto: string): Promise<FacturaHis[]>;
  verFactura(id: string): Promise<FacturaVer>;

  // ---- Factura electrónica (SIFEN, db/13) ----
  /** Los documentos electrónicos de una factura (ella y sus notas de crédito), con el XML firmado para el KuDE. */
  sifenKude(facturaId: string): Promise<DocSifen[]>;
  /** Pide a la Edge Function que firme lo pendiente (apenas se emite). Si no puede, lo hace el trabajo automático. */
  sifenFirmar(): Promise<void>;
  sifenResumen(): Promise<ResumenSifen | null>;
  /** Lo que necesita atención y lo de los últimos 3 días; o todo lo de un estado. */
  sifenLista(estado: EstadoSifen | null): Promise<DocSifenAdm[]>;
  sifenReintentar(id: number): Promise<void>;
  sifenReintentarEvento(id: number): Promise<void>;
  sifenCorregirCliente(id: number, ruc: string, nombre: string): Promise<void>;
  sifenInutilizar(timbradoId: number, tipo: 1 | 5, desde: number, hasta: number, motivo: string): Promise<void>;
  datosSifen(): Promise<DatosSifen>;
  guardarDatosSifen(d: DatosSifen): Promise<void>;
  timbrados(): Promise<TimbradoE[]>;
  crearTimbradoElectronico(t: { numero: string; establecimiento: string; punto: string; inicio: string; serie: string; siguiente: number }): Promise<void>;

  // ---- Seguridad (administrador) ----
  actividad(): Promise<Actividad[]>;
  sesiones(): Promise<Sesion[]>;
  cerrarSesion(id: string): Promise<void>;
  guardarReglas(r: Partial<Reglas>): Promise<void>;

  // ---- Clientes ----
  /** Todos, también los eliminados (activo = false). */
  clientesAdm(): Promise<ClienteAdm[]>;
  guardarCliente(d: DatosCliente): Promise<void>;
  activarCliente(id: string, activo: boolean): Promise<void>;
  contadores(rol: Rol): Promise<Contadores>;
  /** Lo que el administrador tiene para revisar (Resumen). */
  avisos(): Promise<Aviso[]>;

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
  /** Estado en la DNIT de una factura electrónica (null si es de timbrado de papel). */
  sifenDeFactura(facturaId: string): Promise<EstadoFE | null>;
  /** Cierre ciego: no devuelve lo esperado ni la diferencia. */
  cerrarCaja(contado: number): Promise<void>;

  // ---- Facturar pedidos y recibir cobros (módulo 4, cajero) ----
  /** Por facturar (preparados), facturados por cobrar, cobrados hoy y devueltos hoy (lista_pedidos, ver_pedido, ver_factura). */
  pedidosParaFacturar(): Promise<PedidoFact[]>;
  /** facturar_pedido (db/03): usa el crédito a favor del cliente. */
  facturarPedido(id: string): Promise<{ facturaId: string; numero: string; total: number; creditoUsado: number; pendiente: number }>;
  /** por_cobrar (db/03): facturas entregadas que falta cobrar. */
  porCobrar(): Promise<FacturaCobro[]>;
  /** Cobros recibidos en la caja abierta (se pueden deshacer). */
  cobrosDeMiCaja(): Promise<CobroHecho[]>;
  /** recibir_cobros (db/03): se cobra todo lo pendiente de cada una. */
  recibirCobros(c: { facturaId: string; metodo: 'efectivo' | 'transferencia' }[]): Promise<{ facturas: number; total: number; efectivo: number }>;
  deshacerCobro(facturaId: string): Promise<void>;

  // ---- Devoluciones (módulo 5, cajero) ----
  /** Facturas que se pueden devolver: las pagadas de los últimos 3 meses y todas las por cobrar. */
  facturasParaDevolver(texto: string): Promise<DocDevolucion[]>;
  verParaDevolver(id: string): Promise<DocDevolucionVer>;
  /** registrar_devolucion (db/03). destino null: la factura no está pagada (se descuenta de la deuda). */
  registrarDevolucion(facturaId: string, items: { itemId: string; cantidad: number }[], motivo: string, destino: 'credito_a_favor' | 'efectivo' | null): Promise<{ monto: number }>;
  ultimasDevoluciones(): Promise<DevolucionHecha[]>;

  // ---- Cierres de caja (administrador) ----
  /** La abierta primero (contado null) y después las cerradas, de la más nueva a la más vieja. */
  cierresDeCaja(): Promise<CierreCaja[]>;
  /** revisar_caja (db/03): "Ya lo revisé" una caja con diferencia. */
  revisarCaja(numero: number): Promise<void>;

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
  // ---- Pedidos y proveedores (administrador) ----
  /** lista_pedidos (db/04) entre dos fechas; estado '' todos. */
  pedidosAdm(desde: string, hasta: string): Promise<PedidoAdm[]>;
  /** ver_pedido (db/04). */
  verPedidoAdm(id: string): Promise<PedidoAdmVer>;
  /** cancelar_pedido (db/05): el administrador escribe el motivo; lo apartado vuelve a estar libre. */
  cancelarPedidoAdm(id: string, motivo: string): Promise<void>;
  /** proveedores con lo que se les compró (tabla proveedores y compras). */
  proveedoresAdm(): Promise<ProveedorAdm[]>;
  /** Compras de un proveedor, la última primero (compras + ver_compra). */
  comprasDe(proveedorId: number): Promise<CompraProv[]>;
  guardarProveedor(p: DatosProveedor): Promise<number>;
  activarProveedor(id: number, activo: boolean): Promise<void>;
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
/** Proveedor para el administrador. comprado: suma de sus compras; ultima: fecha de la última. */
export interface ProveedorAdm { id: number; nombre: string; ruc: string | null; telefono: string | null; activo: boolean; compras: number; comprado: number; ultima: string | null }
export interface DatosProveedor { id: number | null; nombre: string; ruc: string; telefono: string }
export interface CompraProv { id: number; fecha: string; factura: string; total: number; items: { producto: string; cantidad: number; costo: number }[] }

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

/** Pedido para el administrador (lista_pedidos). total: lo pedido; preparado: lo que salió (null si no se confirmó). */
export interface PedidoAdm {
  id: string; numero: number; estado: EstadoPedido; dia: string; hora: string; cliente: string; vendedor: string; preparador: string | null;
  lineas: number; total: number; preparado: number | null; incompletas: number; factura: string | null;
}
export interface PedidoAdmVer extends PedidoAdm {
  nota: string | null; motivo: string | null;
  items: { producto: string; forma: string | null; unidades: number; cantidad: number; preparada: number | null; precio: number; detalle: string | null; falta: MotivoFalta | null }[];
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
/** ir: pantalla donde se arregla; null si no hay una. grave: punto rojo. */
export interface Aviso { ir: 'cajas' | 'his' | 'activ' | 'inv' | 'gast' | null; titulo: string; detalle: string; grave: boolean }
export interface CobrarMes { mes: string; monto: number; facturas: number }

export interface Informe {
  negocio: string; desde: string; hasta: string; por: Agrupar;
  filas: FilaInforme[]; vendedores: VentaVendedor[]; productos: VentaProducto[]; gastos: GastoTipo[];
}

// ---- Gastos (administrador) ----
/** dePago: lo puso pagar_empleado y no se toca. yaDescontado: pago de comisión (no se vuelve a restar). */
export interface Gasto {
  id: number; tipo: string; detalle: string | null; monto: number; fecha: string;
  todosLosMeses: boolean; dePago: boolean; yaDescontado: boolean; retiroId: number | null;
}
/** Retiro de caja que el administrador todavía no dijo si fue gasto (caja_retiros.es_gasto vacío). */
export interface RetiroARevisar { id: number; caja: number; fecha: string; motivo: string; monto: number }
/** ganado = ganancia de las ventas del mes (vendido − costo − IVA − comisión), antes de gastos.
 *  faltan = gastos "todos los meses" del mes anterior que este mes todavía no se cargaron. */
export interface GastosDelMes { mes: string; ganado: number; gastos: Gasto[]; faltan: Gasto[]; retiros: RetiroARevisar[] }
export interface GastoNuevo { id: number | null; tipo: string; detalle: string; monto: number; fecha: string; todosLosMeses: boolean; retiroId: number | null }

// ---- Empleados (administrador) ----
export type EstadoEmpleado = 'activo' | 'bloqueado' | 'eliminado';
export type Permiso = 'anular_factura' | 'retirar_dinero' | 'registrar_devolucion' | 'crear_cliente' | 'ver_comision';
export interface Empleado {
  id: number; nombre: string; usuario: string; telefono: string | null; correo: string | null; rol: Rol; estado: EstadoEmpleado;
  claveProvisoria: boolean;          // empleado_datos.debe_cambiar_clave
  ultimaVez: string | null;          // última vez que entró
  vendioMes: number | null;          // solo vendedores
  quitados: Permiso[];               // permisos_quitados
  clientes: number;                  // clientes activos a su nombre
  pendiente: { facturas: number; deuda: number; pedidos: number; caja: boolean };
}
export interface DatosEmpleado { nombre: string; usuario: string; telefono: string; correo: string; rol: Rol }

// ---- Clientes (administrador) ----
export interface ClienteAdm {
  id: string; nombre: string; razonSocial: string | null; ruc: string | null; direccion: string | null; telefono: string | null;
  vendedorId: number | null; vendedor: string | null; activo: boolean; credito: number; debe: number; pedidosSinFacturar: number;
}
export interface DatosCliente { id: string | null; nombre: string; razonSocial: string; ruc: string; direccion: string; telefono: string; vendedorId: number | null }

// ---- Facturar y cobrar ----
export interface LineaFactura { id: string; productoId: number; codigo: string; producto: string; foto: string | null; forma: string | null; unidades: number; cantidad: number; precio: number; devuelto: number }
/** Pedido preparado (factura null) o ya facturado. creditoCliente: el crédito a favor que tiene el cliente ahora. */
export interface PedidoFact {
  id: string; numero: number; cliente: string; vendedor: string; hora: string; nota: string | null; creditoCliente: number;
  items: LineaFactura[];
  factura: null | {
    id: string; numero: string; dia: string; estado: EstadoFactura; total: number; usado: number; devuelto: number; pendiente: number;
    cobro: { metodo: string; monto: number; dia: string } | null; conDevolucion: boolean;
  };
}
export interface FacturaCobro { id: string; numero: string; pedido: number; cliente: string; vendedor: string; dia: string; pendiente: number }
export interface CobroHecho { id: string; cliente: string; vendedor: string; metodo: string; monto: number }
// ---- Devoluciones ----
export interface DocDevolucion { id: string; numero: string; cliente: string; conCliente: boolean; detalle: string; pagada: boolean }
export interface DocDevolucionVer extends DocDevolucion { items: LineaFactura[] }
export interface DevolucionHecha { cliente: string; hora: string; destino: string; monto: number }
// ---- Cierres de caja ----
/** porMetodo: lo que entró por transferencia, débito y crédito. contado null: sigue abierta. */
export interface CierreCaja {
  numero: number; dia: string; cajero: string; desde: string; hasta: string | null; inicial: number; ventas: number; cobros: number;
  retiros: { motivo: string; monto: number }[]; esperado: number; contado: number | null;
  porMetodo: { transferencia: number; debito: number; credito: number }; anuladas: { numero: string; motivo: string; monto: number }[]; revisada: boolean;
}

// ---- Historial de facturas ----
export type EstadoFactura = 'pagada' | 'por_cobrar' | 'devuelta' | 'anulada';
/** Una factura en el historial (lista_facturas). vendedor 'Caja': venta en la caja. */
export interface FacturaHis { id: string; dia: string; numero: string; cliente: string; vendedor: string; pago: string | null; estado: EstadoFactura; total: number }
export interface FacturaVer extends FacturaHis {
  ruc: string | null; razonSocial: string | null; direccion: string | null; telefono: string | null; pedido: number | null;
  items: { nombre: string; cantidad: number; total: number }[]; devuelto: number; credito: number; motivoAnulada: string | null;
}

// ---- Factura electrónica (SIFEN) ----
export type EstadoSifen = 'por_firmar' | 'firmado' | 'enviado' | 'aprobado' | 'rechazado' | 'por_cancelar' | 'cancelado' | 'por_inutilizar' | 'inutilizado';
export type AmbienteSifen = 'apagado' | 'prueba' | 'produccion';
/** tipo 1 factura, 5 nota de crédito. xml: el rDE firmado (null mientras no se firma). */
export interface DocSifen {
  id: number; tipo: 1 | 5; numero: string; estado: EstadoSifen; cdc: string | null; qr: string | null; xml: string | null;
  emitido: string; ambiente: AmbienteSifen; cdcFactura: string | null;
}
/** Lo que hace falta para avisar antes de anular o devolver una factura electrónica. */
export interface EstadoFE { estado: EstadoSifen; aprobadoEn: string | null; sinNombre: boolean }
export interface DocSifenAdm {
  id: number; tipo: 1 | 5; numero: string; estado: EstadoSifen; cdc: string | null; dia: string; hora: string;
  cliente: string; ruc: string; total: number; facturaId: string; facturaNumero: string;
  mensajes: { codigo: string; mensaje: string }[]; error: string | null; intentos: number;
  eventos: { id: number; tipo: 'cancelacion' | 'inutilizacion'; estado: 'pendiente' | 'aprobado' | 'rechazado'; mensaje: string }[];
}
export interface ResumenSifen { ambiente: AmbienteSifen; rechazados: number; atrasados: number; pendientes: number; eventosRechazados: number }
/** Lo que pide SIFEN del emisor (negocio, db/13). Los códigos son los de las tablas de la DNIT. */
export interface DatosSifen {
  ambiente: AmbienteSifen; razonSocial: string; nombreFantasia: string; tipoContribuyente: 1 | 2 | null; numeroCasa: string;
  departamentoCodigo: string; departamento: string; distritoCodigo: string; distrito: string; ciudadCodigo: string; ciudad: string;
  correo: string; actividades: { codigo: string; descripcion: string }[]; plazoCredito: string;   // hasta 9 actividades (DNIT)
}
export interface TimbradoE {
  id: number; numero: string; establecimiento: string; punto: string; electronico: boolean; inicio: string | null; serie: string | null;
  siguiente: number; ncSiguiente: number; activo: boolean; venceEl: string;
}

// ---- Seguridad ----
/** din dinero, fac facturas, sto stock, pre precios, seg cuentas. */
export type GrupoActividad = 'din' | 'fac' | 'sto' | 'pre' | 'seg';
export interface Actividad { id: number; dia: string; hora: string; quien: string; grupo: GrupoActividad; que: string; detalle: string; monto: number }
/** Sesión abierta (db/11 sesiones). esta: la de este equipo. */
export interface Sesion { id: string; empleadoId: number; nombre: string; rol: Rol; equipo: string; ultima: string; esta: boolean }
export interface Reglas { pausaMinutos: number; retiroMaximo: number | null; codigoParaAdmin: boolean }

/** Error con un código del servidor (STOCK_INSUFICIENTE...). La pantalla lo traduce. */
export class ErrorCys extends Error {
  constructor(public codigo: string, public detalle?: string) { super(codigo); }
}
