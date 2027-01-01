// Lo que la app guarda y muestra. Los precios, totales y números los pone el servidor;
// lo que se ve antes de enviar es solo una cuenta para el vendedor.

/// Error del servidor o de la app: un código que se traduce con mensaje().
class ErrorCys implements Exception {
  ErrorCys(this.codigo, [this.detalle]);
  final String codigo;
  final String? detalle;
  @override
  String toString() => 'ErrorCys($codigo)';
}

/// No hubo señal: lo que se mandaba queda guardado para después.
class SinSenal implements Exception {}

/// Código para crear una contraseña nueva: se manda al correo y vence a los 5 minutos.
/// codigoDePrueba: solo con los datos de prueba, que no mandan correos.
class CodigoEnviado {
  CodigoEnviado({required this.vence, this.codigoDePrueba});
  final DateTime vence;
  final String? codigoDePrueba;
}

class Cuenta {
  Cuenta({required this.id, required this.nombre, required this.usuario, this.quitados = const []});
  final int id;
  final String nombre;
  final String usuario;
  /// Permisos que el administrador le quitó: crear_cliente, ver_comision.
  final List<String> quitados;
  bool puede(String permiso) => !quitados.contains(permiso);

  Map<String, dynamic> aJson() => {'id': id, 'nombre': nombre, 'usuario': usuario, 'quitados': quitados};
  factory Cuenta.deJson(Map<String, dynamic> j) =>
      Cuenta(id: j['id'] as int, nombre: j['nombre'] as String, usuario: j['usuario'] as String, quitados: List<String>.from(j['quitados'] as List));
}

class Forma {
  Forma({required this.id, required this.nombre, required this.unidades, required this.precio});
  final int id;
  final String nombre;
  final int unidades;
  final int precio;
  Map<String, dynamic> aJson() => {'id': id, 'nombre': nombre, 'unidades': unidades, 'precio': precio};
  factory Forma.deJson(Map<String, dynamic> j) =>
      Forma(id: j['id'] as int, nombre: j['nombre'] as String, unidades: j['unidades'] as int, precio: j['precio'] as int);
}

class Producto {
  Producto({required this.id, required this.codigo, required this.nombre, required this.categoria, required this.unidad,
      required this.precio, required this.libre, this.formas = const []});
  final int id;
  final String codigo;
  final String nombre;
  final String categoria;
  final String unidad;
  final int precio;
  /// Unidades libres (stock menos lo apartado), al momento de la última sincronización.
  final int libre;
  final List<Forma> formas;

  Forma? forma(int? id) => id == null ? null : formas.where((f) => f.id == id).firstOrNull;

  Map<String, dynamic> aJson() => {'id': id, 'codigo': codigo, 'nombre': nombre, 'categoria': categoria, 'unidad': unidad,
      'precio': precio, 'libre': libre, 'formas': formas.map((f) => f.aJson()).toList()};
  factory Producto.deJson(Map<String, dynamic> j) => Producto(id: j['id'] as int, codigo: j['codigo'] as String, nombre: j['nombre'] as String,
      categoria: j['categoria'] as String, unidad: j['unidad'] as String, precio: j['precio'] as int, libre: j['libre'] as int,
      formas: (j['formas'] as List).map((f) => Forma.deJson(f as Map<String, dynamic>)).toList());
}

class Cliente {
  Cliente({required this.id, required this.nombre, required this.razonSocial, required this.ruc, required this.direccion,
      required this.telefono, this.referencia = '', this.credito = 0, this.sinEnviar = false});
  final String id;
  String nombre;
  String razonSocial;
  String ruc;
  String direccion;
  String telefono;
  String referencia;
  /// Crédito a favor (de devoluciones); lo pone el servidor.
  int credito;
  bool sinEnviar;

  Map<String, dynamic> aJson() => {'id': id, 'nombre': nombre, 'razonSocial': razonSocial, 'ruc': ruc, 'direccion': direccion,
      'telefono': telefono, 'referencia': referencia, 'credito': credito, 'sinEnviar': sinEnviar};
  factory Cliente.deJson(Map<String, dynamic> j) => Cliente(id: j['id'] as String, nombre: j['nombre'] as String,
      razonSocial: j['razonSocial'] as String, ruc: j['ruc'] as String, direccion: j['direccion'] as String, telefono: j['telefono'] as String,
      referencia: j['referencia'] as String? ?? '', credito: j['credito'] as int? ?? 0, sinEnviar: j['sinEnviar'] as bool? ?? false);
  Cliente copia() => Cliente.deJson(aJson());
}

/// Una línea de un pedido. precio: el que puso el servidor (o el del catálogo, mientras no se envía).
class Linea {
  Linea({required this.productoId, this.formaId, required this.cantidad, this.detalle = '', required this.precio,
      this.formaNombre, this.unidades = 1, this.preparada, this.devuelto = 0});
  final int productoId;
  final int? formaId;
  int cantidad;
  String detalle;
  int precio;
  final String? formaNombre;
  final int unidades;
  /// Lo que armó el depósito (null: todavía no).
  int? preparada;
  int devuelto;

  String get clave => '$productoId|${formaId ?? ''}';
  Map<String, dynamic> aJson() => {'productoId': productoId, 'formaId': formaId, 'cantidad': cantidad, 'detalle': detalle, 'precio': precio,
      'formaNombre': formaNombre, 'unidades': unidades, 'preparada': preparada, 'devuelto': devuelto};
  factory Linea.deJson(Map<String, dynamic> j) => Linea(productoId: j['productoId'] as int, formaId: j['formaId'] as int?,
      cantidad: j['cantidad'] as int, detalle: j['detalle'] as String? ?? '', precio: j['precio'] as int, formaNombre: j['formaNombre'] as String?,
      unidades: j['unidades'] as int? ?? 1, preparada: j['preparada'] as int?, devuelto: j['devuelto'] as int? ?? 0);
  Linea copia() => Linea.deJson(aJson());
}

enum EstadoPedido { enviado, preparando, preparado, facturado, noCumplido, cancelado }

class Pedido {
  Pedido({required this.id, this.numero, required this.clienteId, required this.levantado, this.estado = EstadoPedido.enviado,
      required this.items, this.nota = '', this.factura, this.cobradoEl, this.sinEnviar = false});
  /// Lo genera el teléfono (uuid): así el mismo pedido no se guarda dos veces.
  final String id;
  int? numero;
  String clienteId;
  final DateTime levantado;
  EstadoPedido estado;
  List<Linea> items;
  String nota;
  /// Estado de su factura: por_cobrar, pagada o devuelta (null: sin facturar).
  String? factura;
  DateTime? cobradoEl;
  bool sinEnviar;

  /// El depósito terminó de armarlo: desde ahí cuenta lo que salió, no lo que se pidió.
  bool get confirmado => const [EstadoPedido.preparado, EstadoPedido.facturado, EstadoPedido.noCumplido].contains(estado);
  /// Lo que se puede cambiar: el depósito todavía no lo tocó.
  bool get editable => estado == EstadoPedido.enviado && items.every((l) => l.preparada == null);
  int cantidadDe(Linea l) => confirmado ? (l.preparada ?? 0) - l.devuelto : l.cantidad;
  int get total => items.fold(0, (t, l) => t + l.precio * cantidadDe(l));
  bool get cobrado => factura == 'pagada';
  bool get devuelto => factura == 'devuelta';
  /// Abierto: todavía puede dar comisión.
  bool get abierto => !cobrado && !devuelto && estado != EstadoPedido.noCumplido && estado != EstadoPedido.cancelado;

  Map<String, dynamic> aJson() => {'id': id, 'numero': numero, 'clienteId': clienteId, 'levantado': levantado.toIso8601String(),
      'estado': estado.name, 'items': items.map((l) => l.aJson()).toList(), 'nota': nota, 'factura': factura,
      'cobradoEl': cobradoEl?.toIso8601String(), 'sinEnviar': sinEnviar};
  factory Pedido.deJson(Map<String, dynamic> j) => Pedido(id: j['id'] as String, numero: j['numero'] as int?, clienteId: j['clienteId'] as String,
      levantado: DateTime.parse(j['levantado'] as String), estado: EstadoPedido.values.byName(j['estado'] as String),
      items: (j['items'] as List).map((l) => Linea.deJson(l as Map<String, dynamic>)).toList(), nota: j['nota'] as String? ?? '',
      factura: j['factura'] as String?, cobradoEl: j['cobradoEl'] == null ? null : DateTime.parse(j['cobradoEl'] as String),
      sinEnviar: j['sinEnviar'] as bool? ?? false);
}

/// Pedido que se está cargando (o los cambios a uno ya enviado) y todavía no se confirmó.
class Borrador {
  Borrador({this.pedidoId, this.numero, required this.clienteId, List<Linea>? items, this.nota = ''}) : items = items ?? [];
  final String? pedidoId;
  final int? numero;
  String clienteId;
  final List<Linea> items;
  String nota;
  int get total => items.fold(0, (t, l) => t + l.precio * l.cantidad);

  Map<String, dynamic> aJson() => {'pedidoId': pedidoId, 'numero': numero, 'clienteId': clienteId, 'items': items.map((l) => l.aJson()).toList(), 'nota': nota};
  factory Borrador.deJson(Map<String, dynamic> j) => Borrador(pedidoId: j['pedidoId'] as String?, numero: j['numero'] as int?,
      clienteId: j['clienteId'] as String, items: (j['items'] as List).map((l) => Linea.deJson(l as Map<String, dynamic>)).toList(),
      nota: j['nota'] as String? ?? '');
}

/// Comisión del vendedor (app.mi_comision): lo ganado al cobrar, lo que va a ganar cuando cobren y lo de los pedidos abiertos.
class Comision {
  const Comision({this.ganadaMes = 0, this.porCobrar = 0, this.enPedidos = 0});
  final int ganadaMes;
  final int porCobrar;
  final int enPedidos;
  Map<String, dynamic> aJson() => {'ganadaMes': ganadaMes, 'porCobrar': porCobrar, 'enPedidos': enPedidos};
  factory Comision.deJson(Map<String, dynamic> j) =>
      Comision(ganadaMes: j['ganadaMes'] as int, porCobrar: j['porCobrar'] as int, enPedidos: j['enPedidos'] as int);
}

/// Lo que contesta el servidor al guardar un pedido (app.guardar_pedido).
class PedidoGuardado {
  const PedidoGuardado({required this.guardado, required this.numero, required this.estado});
  final bool guardado;
  final int numero;
  final EstadoPedido estado;
}
