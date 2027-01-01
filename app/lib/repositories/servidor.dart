import '../models/modelos.dart';

/// Lo que la app le pide al servidor. Hoy lo contesta ServidorPrueba;
/// después se cambia por Supabase (app.guardar_pedido, app.cancelar_pedido, app.mi_comision,
/// lista_productos, lista_clientes, lista_pedidos) sin tocar las pantallas.
/// Si no hay señal, cada método tira SinSenal.
abstract class Servidor {
  Future<Cuenta> entrar(String usuario, String clave);
  Future<void> salir();
  /// ¿Olvidaste tu contraseña?: manda al correo de la cuenta un código de 6 letras y números que vence en 5 minutos.
  /// Contesta igual exista o no la cuenta. Pedir otro anula el anterior.
  Future<CodigoEnviado> recuperarClave(String usuarioOCorreo);
  /// Verifica el código antes de pedir la contraseña nueva (no lo gasta). Cuenta los intentos.
  Future<void> verificarCodigo(String usuarioOCorreo, String codigo);
  /// Cambia la contraseña con el código ya verificado. Sirve una sola vez; al quinto intento mal se anula.
  /// Errores: CODIGO_INCORRECTO, CODIGO_VENCIDO, CODIGO_ANULADO, CLAVE_CORTA.
  Future<void> cambiarClaveConCodigo(String usuarioOCorreo, String codigo, String nueva);

  Future<List<Producto>> productos();
  Future<List<Cliente>> misClientes();
  /// Los de los últimos tres meses y los que siguen sin cobrar.
  Future<List<Pedido>> misPedidos();
  Future<Comision> miComision();

  /// Guarda o reemplaza el pedido. El servidor pone número, precios y vendedor.
  /// guardado false: el depósito ya lo tomó y no se cambió.
  Future<PedidoGuardado> guardarPedido({required String id, required String clienteId, required DateTime levantado,
      required List<Linea> items, required String nota});
  Future<void> cancelarPedido(String id);
  /// Alta o cambio de un cliente propio.
  Future<void> guardarCliente(Cliente c);
}
