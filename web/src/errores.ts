// Los errores llegan como códigos (STOCK_INSUFICIENTE...). Acá se traducen.
import { ErrorCys } from './datos';

const gs = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const TEXTOS: Record<string, string | ((d?: string) => string)> = {
  USUARIO_O_CLAVE: 'Usuario o contraseña incorrectos.',
  CUENTA_BLOQUEADA: 'Tu cuenta está bloqueada. Hablá con el administrador.',
  SIN_CONEXION: 'No hay conexión. Probá de nuevo en un momento.',
  FALTA_EL_NOMBRE_DEL_NEGOCIO: 'Falta el nombre del negocio.',
  // gastos
  EN_QUE_SE_GASTO: 'Escribí en qué se gastó.',
  ESE_MES_YA_ESTA_CERRADO: 'Ese mes ya está cerrado: lo de meses pasados no se carga, no se cambia ni se borra.',
  ES_UN_PAGO_A_EMPLEADO: 'Es un pago a un empleado: no se cambia ni se borra.',
  GASTO_NO_ENCONTRADO: 'Ese gasto ya no está. Puede que lo hayan borrado.',
  RETIRO_NO_ENCONTRADO: 'Ese retiro ya está revisado.',
  // empleados
  USUARIO_NO_VALIDO: 'El usuario va sin espacios ni acentos, con 3 letras o más.',
  USUARIO_REPETIDO: 'Ese usuario ya existe.',
  NOMBRE_REPETIDO: 'Ya hay un empleado con ese nombre. Agregale el apellido.',
  ELEGI_EL_ROL: 'Elegí el rol.',
  TU_CLAVE_NO_ES_ESA: 'Tu contraseña no es esa.',
  NO_SE_PUDO: 'No se pudo hacer. Probá de nuevo en un momento.',
  CLAVE_CORTA: 'Usá 8 letras o números, o más.',
  NO_PODES_CAMBIAR_TU_PROPIA_CUENTA: 'No podés bloquear, eliminar ni cambiarle el rol a tu propia cuenta.',
  TIENE_QUE_QUEDAR_UN_ADMINISTRADOR: 'Tiene que quedar al menos un administrador.',
  TIENE_LA_CAJA_ABIERTA: 'Tiene una caja abierta. Cerrala primero.',
  TIENE_FACTURAS_POR_COBRAR: 'Tiene facturas por cobrar. Recibí esos cobros primero.',
  TIENE_PEDIDOS_SIN_FACTURAR: 'Tiene pedidos sin facturar.',
  TIENE_CLIENTES_A_SU_NOMBRE: 'Tiene clientes a su nombre. Pasalos primero a otro vendedor.',
  PERMISO_NO_VALIDO: 'Ese permiso no es de su rol.',
  ELEGI_UN_VENDEDOR: 'Elegí un vendedor activo.',
  CORREO_NO_VALIDO: 'El correo debe ser como nombre@ejemplo.com.',
  CORREO_REPETIDO: 'Ese correo ya es de otra cuenta.',
  // facturar, cobrar y devolver
  ESA_FACTURA_YA_NO_SE_COBRA: 'Una de las facturas ya no está por cobrar. Volvé a abrir la lista.',
  ELEGI_UNA_FACTURA: 'Marcá cómo pagó al menos una factura.',
  ESE_COBRO_NO_SE_PUEDE_DESHACER: 'Ese cobro no se puede deshacer.',
  SOLO_SE_DESHACE_CON_LA_MISMA_CAJA_ABIERTA: 'Ese cobro se recibió en otra caja: solo se deshace con esa caja abierta.',
  PRIMERO_DESHACE_EL_COBRO: 'Ya se cobró. Primero deshacé el cobro.',
  ESA_FACTURA_NO_TIENE_NADA_PARA_DEVOLVER: 'Esa factura ya no tiene nada para devolver.',
  ELEGI_CREDITO_O_DINERO: 'Elegí si le queda crédito a favor o si le devolvés el dinero.',
  SIN_CLIENTE_SOLO_SE_DEVUELVE_DINERO: 'Sin nombre en la factura, solo se le puede devolver el dinero.',
  CAJA_NO_ENCONTRADA: 'Esa caja no está.',
  // seguridad
  SESION_NO_ENCONTRADA: 'Esa sesión ya está cerrada.',
  REGLA_NO_VALIDA: 'Elegí una de las opciones.',
  PRIMERO_ENTRA_CON_EL_CODIGO: 'El código al celular todavía no está listo. Por ahora queda en No pedir.',
  CODIGO_INCORRECTO: 'El código no es correcto. Revisalo y probá de nuevo.',
  CODIGO_VENCIDO: 'El código venció. Pedí uno nuevo.',
  CODIGO_ANULADO: 'Probaste demasiadas veces y el código se anuló. Pedí uno nuevo.',
  DEMASIADOS_INTENTOS: 'Demasiados intentos. Esperá unos minutos y probá de nuevo.',
  ESCRIBI_TU_USUARIO_O_CORREO: 'Escribí tu usuario o tu correo.',
  FACTURA_NO_ENCONTRADA: 'Esa factura no está.',
  // clientes
  FALTA_EL_NOMBRE_DEL_LOCAL: 'Falta el nombre del local.',
  RUC_NO_VALIDO: 'El RUC o CI debe ser como 4521367-0 o 4521367.',
  NO_AUTORIZADO: 'No tenés permiso. Pedile al administrador que lo haga o que te habilite.',
  // caja
  PRIMERO_ABRI_LA_CAJA: 'Primero abrí la caja.',
  YA_TENES_UNA_CAJA_ABIERTA: 'Ya tenés una caja abierta.',
  ESCRIBI_EL_MONTO_INICIAL: 'Escribí con cuánto dinero empezás.',
  ESCRIBI_EL_MONTO: 'Escribí el monto.',
  FALTA_EL_MOTIVO: 'Escribí el motivo.',
  FALTA_QUIEN_LO_LLEVA: 'Escribí quién se lleva el dinero.',
  RETIRO_MUY_GRANDE: d => `Retiros de más de ${gs(Number(d))} los hace el administrador.`,
  NO_HAY_SUFICIENTE_EFECTIVO: 'No hay suficiente efectivo en la caja.',
  STOCK_INSUFICIENTE: d => `No alcanza el stock${d ? ' de ' + d : ''}.`,
  CAMBIO_UN_PRECIO: d => `Cambió un precio recién. El total ahora es ${gs(Number(d))} Gs. Revisalo antes de cobrar.`,
  EL_PAGO_NO_COINCIDE: d => `La suma de los pagos tiene que ser ${gs(Number(d))} Gs.`,
  PAGO_NO_VALIDO: 'Revisá los montos del pago.',
  PRODUCTO_NO_DISPONIBLE: 'Un artículo ya no está a la venta. Quitalo y volvé a cargarlo.',
  CLIENTE_NO_DISPONIBLE: 'Ese cliente ya no está disponible. Elegí otro.',
  NO_HAY_TIMBRADO_VIGENTE: 'No hay timbrado vigente para facturar. Avisale al administrador.',
  RUC_REPETIDO: d => d ? `Ese RUC o CI ya está cargado: ${d}.` : 'Ya hay un cliente con ese RUC o CI.',
  ESA_FACTURA_NO_SE_PUEDE_ANULAR: 'Esa factura ya no se puede anular.',
  SOLO_SE_ANULA_CON_LA_MISMA_CAJA_ABIERTA: 'Solo se pueden anular las facturas emitidas en esta caja.',
  YA_TIENE_UNA_DEVOLUCION: 'Esa factura ya tiene una devolución: no se puede anular.',
  CONTA_EL_EFECTIVO: 'Contá el efectivo.',
  // preparar pedidos
  PEDIDO_NO_ENCONTRADO: 'No se encontró ese pedido. Puede que lo hayan cancelado.',
  LO_PREPARA_OTRO: d => `Este pedido lo está preparando ${d || 'otra persona'}.`,
  EL_PEDIDO_YA_NO_SE_PREPARA: 'Este pedido ya no está para preparar.',
  EL_PEDIDO_NO_SE_ESTA_PREPARANDO: 'Este pedido ya no está para preparar.',
  PRIMERO_EMPEZA_EL_PEDIDO: 'Primero empezá el pedido.',
  CANTIDAD_NO_VALIDA: 'Revisá la cantidad: no puede ser más de lo que pidió.',
  FALTAN_PRODUCTOS_POR_MARCAR: 'Faltan productos por revisar.',
  EL_PEDIDO_NO_ESTA_PARA_FACTURAR: 'Este pedido ya no se puede volver a preparar.',
  // inventario
  FALTA_EL_NUMERO_DE_FACTURA: 'Falta el número de factura.',
  ELEGI_EL_PROVEEDOR: 'Elegí el proveedor.',
  REVISA_LOS_PRODUCTOS: 'Revisá los productos: cada uno con cantidad y costo.',
  ESA_FACTURA_YA_ESTA_CARGADA: 'Esa factura de ese proveedor ya está cargada.',
  FECHA_NO_VALIDA: 'Revisá la fecha.',
  HAY_PRODUCTOS_APARTADOS_PARA_PEDIDOS: d => `No puede quedar menos de ${d || 'lo apartado'}: están reservados para pedidos.`,
  FALTA_EL_CODIGO: 'Falta el código.',
  FALTA_EL_NOMBRE: 'Falta el nombre.',
  FALTA_LA_CATEGORIA: 'Falta la categoría.',
  FALTA_EL_PRECIO: 'Falta el precio de venta.',
  CODIGO_REPETIDO: 'Ya hay un producto con ese código.',
  BARRAS_REPETIDO: 'Ese código de barras ya es de otro producto.',
  FORMA_NO_VALIDA: 'En cada forma de venta, poné cuántos trae y el precio.',
  FORMA_REPETIDA: 'Hay una forma de venta repetida.',
  COMISION_NO_VALIDA: 'La comisión va de 0 a 100%.',
  DATOS_DEL_PRODUCTO: 'Revisá los datos del producto.',
  PRECIO_MENOR_AL_COSTO: d => `Ese precio es menos de lo que costó (${gs(Number(d))} Gs.). Así perdés plata.`,
  ELEGI_LOS_PRODUCTOS: 'No hay productos con ese filtro.',
  // informe
  FECHAS_MAL: 'Revisá las fechas: «Desde» tiene que ser antes que «Hasta».',
  RANGO_MUY_LARGO: 'Por día se ve hasta un año. Para más tiempo elegí «Por mes».',
  // pagos a empleados
  ELEGI_EL_TIPO_DE_PAGO: 'Elegí qué le pagás.',
  MONTO_MUY_GRANDE: 'El monto es demasiado grande. Revisalo.',
  DETALLE_MUY_LARGO: 'El detalle es muy largo: hasta 120 letras.',
  FALTA_EL_DETALLE: 'Escribí qué le pagás.',
  EMPLEADO_NO_ENCONTRADO: 'No se encontró ese empleado.',
  SOLO_LOS_VENDEDORES_TIENEN_COMISION: 'Solo los vendedores tienen comisión.',
  MAS_DE_LO_QUE_SE_LE_DEBE: d => (Number(d) > 0
    ? `Se le deben ${gs(Number(d))}. Para darle más, usá «Adelantar».`
    : 'No se le debe comisión. Para darle dinero, usá «Adelantar».'),
  ESA_CAJA_NO_ESTA_ABIERTA: 'Esa caja ya se cerró. Elegí otra o pagá por fuera de la caja.',
};

export const mensaje = (e: unknown) => {
  const x = e instanceof ErrorCys ? TEXTOS[e.codigo] : undefined;
  if (!x) return 'Algo salió mal. Probá de nuevo.';
  return typeof x === 'function' ? x((e as ErrorCys).detalle) : x;
};
