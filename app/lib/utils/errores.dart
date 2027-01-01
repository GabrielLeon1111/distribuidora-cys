import '../models/modelos.dart';

/// Lo que se le dice al vendedor por cada código del servidor.
const _textos = {
  'DATOS_INCORRECTOS': 'Usuario o contraseña incorrectos.',
  'CUENTA_BLOQUEADA': 'Tu cuenta está bloqueada. Hablá con el administrador.',
  'SOLO_VENDEDORES': 'Esta app es para los vendedores. Entrá desde la computadora.',
  'NO_AUTORIZADO': 'No tenés permiso. Pedile al administrador que lo haga o que te habilite.',
  'EL_PEDIDO_ESTA_VACIO': 'El pedido no tiene productos.',
  'CLIENTE_NO_DISPONIBLE': 'Ese cliente ya no está disponible.',
  'PRODUCTO_NO_DISPONIBLE': 'Un producto del pedido ya no se vende. Sacalo y volvé a confirmar.',
  'PRODUCTO_REPETIDO': 'Hay un producto repetido en el pedido.',
  'CANTIDAD_NO_VALIDA': 'Revisá las cantidades.',
  'PEDIDO_NO_ENCONTRADO': 'No se encontró el pedido.',
  'EL_PEDIDO_YA_SE_ESTA_PREPARANDO': 'El depósito ya empezó a preparar este pedido.',
  'RUC_REPETIDO': 'Ese RUC o CI ya está cargado.',
  'DATOS_DEL_CLIENTE': 'Revisá los datos del cliente.',
  'CODIGO_INCORRECTO': 'El código no es correcto. Revisalo y probá de nuevo.',
  'CODIGO_VENCIDO': 'El código venció. Pedí uno nuevo.',
  'CODIGO_ANULADO': 'Probaste demasiadas veces y el código se anuló. Pedí uno nuevo.',
  'CLAVE_CORTA': 'Usá 8 letras o números, o más.',
};

String mensaje(Object e) {
  if (e is SinSenal) return 'No hay señal. Probá de nuevo cuando vuelva.';
  if (e is ErrorCys) {
    if (e.codigo == 'RUC_REPETIDO' && e.detalle != null) return 'Ese RUC o CI ya está cargado: ${e.detalle}.';
    return _textos[e.codigo] ?? 'No se pudo hacer. Probá de nuevo.';
  }
  return 'No se pudo hacer. Probá de nuevo.';
}
