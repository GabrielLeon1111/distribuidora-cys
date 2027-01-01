import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../models/modelos.dart';
import '../repositories/servidor.dart';
import '../repositories/servidor_prueba.dart';
import '../services/almacen.dart';
import '../services/senal.dart';
import '../utils/errores.dart';
import '../utils/formato.dart';

/// Un aviso para mostrar en una ventana (lo que pasó al enviar).
typedef Aviso = ({String titulo, String texto});

/// Todo lo del vendedor. Lo que se hace sin señal queda en la cola y se envía solo cuando vuelve.
class Vendedor extends ChangeNotifier {
  Vendedor({Servidor? servidor, Almacen? almacen, Senal? senal})
      : _almacen = almacen ?? Almacen(),
        _senal = senal ?? Senal() {
    this.servidor = servidor ?? ServidorPrueba(() => _senal.hay);
  }

  late final Servidor servidor;
  final Almacen _almacen;
  final Senal _senal;
  static const _uuid = Uuid();

  bool listo = false;
  Cuenta? cuenta;
  bool get haysenal => _senal.hay;
  bool sincronizando = false;

  List<Producto> productos = [];
  List<Cliente> clientes = [];
  List<Pedido> pedidos = [];
  Comision? comision;
  /// Lo que falta enviar, en orden: {tipo: cliente|pedido|cancelar, id, error?}.
  List<Map<String, dynamic>> cola = [];
  /// Pedidos sin terminar (o cambios sin terminar a uno ya enviado).
  List<Borrador> borradores = [];
  /// El que se está cargando ahora.
  Borrador? actual;
  bool verComision = false;
  final avisos = StreamController<Aviso>.broadcast();

  // ---- Arranque y sesión ----
  Future<void> iniciar() async {
    await _senal.empezar((hay) {
      notifyListeners();
      if (hay) unawaited(refrescar());
    });
    cuenta = await _almacen.sesion();
    if (cuenta != null) {
      final s = servidor;
      if (s is ServidorPrueba) s.retomar(cuenta!);
      _cargar(await _almacen.leer());
    }
    listo = true;
    notifyListeners();
    if (cuenta != null) unawaited(refrescar());
  }

  Future<void> entrar(String usuario, String clave) async {
    final c = await servidor.entrar(usuario, clave);
    final antes = await _almacen.leer();
    // otra cuenta en el mismo teléfono: no se mezcla lo guardado
    if (antes != null && antes['cuenta'] != c.id) await _almacen.borrar();
    cuenta = c;
    await _almacen.guardarSesion(c);
    _cargar(antes != null && antes['cuenta'] == c.id ? antes : null);
    notifyListeners();
    await refrescar();
  }

  Future<CodigoEnviado> recuperarClave(String usuarioOCorreo) => servidor.recuperarClave(usuarioOCorreo.trim());
  Future<void> verificarCodigo(String usuarioOCorreo, String codigo) => servidor.verificarCodigo(usuarioOCorreo.trim(), codigo);
  Future<void> cambiarClaveConCodigo(String usuarioOCorreo, String codigo, String nueva) =>
      servidor.cambiarClaveConCodigo(usuarioOCorreo.trim(), codigo, nueva);

  Future<void> salir() async {
    await servidor.salir();
    await _almacen.guardarSesion(null);
    await _almacen.borrar();
    cuenta = null;
    productos = [];
    clientes = [];
    pedidos = [];
    cola = [];
    borradores = [];
    actual = null;
    comision = null;
    notifyListeners();
  }

  void _cargar(Map<String, dynamic>? d) {
    if (d == null) return;
    List<T> l<T>(String k, T Function(Map<String, dynamic>) f) => (d[k] as List? ?? []).map((x) => f(x as Map<String, dynamic>)).toList();
    productos = l('productos', Producto.deJson);
    clientes = l('clientes', Cliente.deJson);
    pedidos = l('pedidos', Pedido.deJson);
    cola = l('cola', (x) => x);
    borradores = l('borradores', Borrador.deJson);
    actual = d['actual'] == null ? null : Borrador.deJson(d['actual'] as Map<String, dynamic>);
    comision = d['comision'] == null ? null : Comision.deJson(d['comision'] as Map<String, dynamic>);
  }

  Future<void> _guardar() => _almacen.guardar({
        'cuenta': cuenta?.id,
        'productos': productos.map((x) => x.aJson()).toList(),
        'clientes': clientes.map((x) => x.aJson()).toList(),
        'pedidos': pedidos.map((x) => x.aJson()).toList(),
        'cola': cola,
        'borradores': borradores.map((x) => x.aJson()).toList(),
        'actual': actual?.aJson(),
        'comision': comision?.aJson(),
      });

  void _cambio() {
    notifyListeners();
    unawaited(_guardar());
  }

  // ---- Con el servidor ----
  /// Lo que falta enviar (lo que se muestra en el botón amarillo).
  int get pendientes => cola.length;

  /// Envía la cola y trae lo nuevo. Sin señal no hace nada.
  Future<void> refrescar() async {
    if (cuenta == null || !haysenalYa()) return;
    await sincronizar();
    try {
      final r = await Future.wait([servidor.productos(), servidor.misClientes(), servidor.misPedidos()]);
      productos = r[0] as List<Producto>;
      final enCola = cola.map((o) => o['id']).toSet();
      clientes = [...(r[1] as List<Cliente>).where((c) => !enCola.contains(c.id)), ...clientes.where((c) => enCola.contains(c.id))];
      clientes.sort((a, b) => norm(a.nombre).compareTo(norm(b.nombre)));
      pedidos = [...(r[2] as List<Pedido>).where((p) => !enCola.contains(p.id)), ...pedidos.where((p) => enCola.contains(p.id) && p.sinEnviar)];
      pedidos.sort((a, b) => b.levantado.compareTo(a.levantado));
      if (cuenta!.puede('ver_comision')) comision = await servidor.miComision();
      _cambio();
    } catch (_) {
      // sin señal o falló: queda lo que había
    }
  }

  bool haysenalYa() => _senal.hay;

  Future<void> sincronizar() async {
    if (sincronizando || !haysenal || cola.isEmpty) return;
    sincronizando = true;
    notifyListeners();
    try {
      final errados = <String>{};
      for (final op in [...cola]) {
        if (op['error'] != null) {
          errados.add(op['id'] as String);
          continue;
        }
        try {
          await _enviar(op, errados);
        } on ErrorCys catch (e) {
          op['error'] = e.codigo;
          errados.add(op['id'] as String);
          avisos.add(_noSeEnvio(op, e));
        }
      }
    } on SinSenal {
      // se sigue cuando vuelva
    } catch (_) {
      // falló la conexión: se sigue después
    } finally {
      sincronizando = false;
      _cambio();
    }
  }

  Future<void> _enviar(Map<String, dynamic> op, Set<String> errados) async {
    final id = op['id'] as String;
    switch (op['tipo']) {
      case 'cliente':
        final c = clientes.firstWhere((x) => x.id == id);
        await servidor.guardarCliente(c);
        c.sinEnviar = false;
      case 'pedido':
        final p = pedidos.firstWhere((x) => x.id == id);
        if (errados.contains(p.clienteId)) return; // primero hay que arreglar el cliente
        final r = await servidor.guardarPedido(id: p.id, clienteId: p.clienteId, levantado: p.levantado, items: p.items, nota: p.nota);
        p.numero = r.numero;
        p.estado = r.estado;
        p.sinEnviar = false;
        if (!r.guardado) {
          avisos.add((titulo: 'No se guardaron los cambios', texto: 'El depósito ya empezó a preparar el pedido N° ${r.numero}.'));
        }
      case 'cancelar':
        await servidor.cancelarPedido(id);
    }
    cola.remove(op);
  }

  Aviso _noSeEnvio(Map<String, dynamic> op, ErrorCys e) {
    if (op['tipo'] == 'cliente') {
      final c = clientes.where((x) => x.id == op['id']).firstOrNull;
      return (titulo: 'No se pudo enviar el cliente', texto: '${c?.nombre ?? ''}: ${mensaje(e)} Abrilo en Clientes y corregilo.');
    }
    final p = pedidos.where((x) => x.id == op['id']).firstOrNull;
    return (titulo: 'No se pudo enviar el pedido', texto: '${p == null ? '' : '${nombreCliente(p.clienteId)}: '}${mensaje(e)}');
  }

  void _encolar(String tipo, String id) {
    final i = cola.indexWhere((o) => o['id'] == id);
    final op = <String, dynamic>{'tipo': tipo, 'id': id};
    if (i < 0) {
      cola.add(op);
    } else {
      cola[i] = op; // queda en su lugar: lo de antes se envía antes
    }
  }

  // ---- Consultas ----
  Cliente? cliente(String id) => clientes.where((c) => c.id == id).firstOrNull;
  String nombreCliente(String id) => cliente(id)?.nombre ?? 'Cliente';
  Producto? producto(int id) => productos.where((p) => p.id == id).firstOrNull;
  Pedido? pedido(String id) => pedidos.where((p) => p.id == id).firstOrNull;
  bool conError(String id) => cola.any((o) => o['id'] == id && o['error'] != null);
  List<String> get categorias => {for (final p in productos) p.categoria}.toList();
  List<Pedido> get deHoy => pedidos.where((p) => soloDia(p.levantado) == soloDia(DateTime.now())).toList();

  // ---- Cargar un pedido ----
  /// Pedido nuevo para un cliente (si había uno sin terminar para él, sigue ese).
  void empezar(String clienteId) {
    final i = borradores.indexWhere((b) => b.clienteId == clienteId && b.pedidoId == null);
    actual = i < 0 ? Borrador(clienteId: clienteId) : borradores.removeAt(i);
    _cambio();
  }

  void empezarSinCliente() {
    actual = null;
    notifyListeners();
  }

  void editar(Pedido p) {
    final i = borradores.indexWhere((b) => b.pedidoId == p.id);
    actual = i < 0
        ? Borrador(pedidoId: p.id, numero: p.numero, clienteId: p.clienteId, nota: p.nota, items: p.items.map((l) => l.copia()..preparada = null).toList())
        : borradores.removeAt(i);
    _cambio();
  }

  void continuar(int i) {
    actual = borradores.removeAt(i);
    _cambio();
  }

  void borrarBorrador(int i) {
    borradores.removeAt(i);
    _cambio();
  }

  /// Sale de la carga: si tenía productos, queda como pedido sin terminar.
  void dejar() {
    final b = actual;
    if (b != null && b.items.isNotEmpty) borradores.insert(0, b);
    actual = null;
    _cambio();
  }

  Linea? lineaDe(int productoId, int? formaId) => actual?.items.where((l) => l.productoId == productoId && l.formaId == formaId).firstOrNull;

  /// Pone la cantidad de un producto (0 lo quita).
  void poner(Producto p, int? formaId, int cantidad, {String? detalle}) {
    final b = actual;
    if (b == null) return;
    final q = cantidad.clamp(0, 9999), l = lineaDe(p.id, formaId), f = p.forma(formaId);
    if (l == null) {
      if (q > 0) {
        b.items.add(Linea(productoId: p.id, formaId: formaId, cantidad: q, detalle: detalle ?? '', precio: f?.precio ?? p.precio,
            formaNombre: f?.nombre, unidades: f?.unidades ?? 1));
      }
    } else if (q > 0) {
      l.cantidad = q;
      if (detalle != null) l.detalle = detalle;
    } else {
      b.items.remove(l);
    }
    _cambio();
  }

  void nota(String t) {
    actual?.nota = t;
    unawaited(_guardar());
  }

  /// El último pedido del cliente, sin lo que ya no se vende.
  Pedido? ultimoDe(String clienteId, String? sinId) => pedidos.where((p) => p.clienteId == clienteId && p.id != sinId).firstOrNull;

  void repetir(Pedido p) {
    final b = actual;
    if (b == null) return;
    for (final l in p.items) {
      final pr = producto(l.productoId);
      if (pr == null || (l.formaId != null && pr.forma(l.formaId) == null)) continue;
      final f = pr.forma(l.formaId);
      b.items.add(Linea(productoId: l.productoId, formaId: l.formaId, cantidad: l.cantidad, detalle: l.detalle, precio: f?.precio ?? pr.precio,
          formaNombre: f?.nombre, unidades: f?.unidades ?? 1));
    }
    _cambio();
  }

  /// Confirma el pedido. Devuelve el aviso para mostrar.
  Future<Aviso> confirmar() async {
    final b = actual!, nombre = nombreCliente(b.clienteId);
    Pedido? p = b.pedidoId == null ? null : pedido(b.pedidoId!);
    if (p != null && !p.editable) {
      actual = null;
      _cambio();
      return (titulo: 'No se guardaron los cambios', texto: 'El depósito ya empezó a preparar este pedido.');
    }
    final items = b.items.map((l) => l.copia()).toList();
    if (p == null) {
      p = Pedido(id: _uuid.v4(), clienteId: b.clienteId, levantado: DateTime.now(), items: items, nota: b.nota.trim(), sinEnviar: true);
      pedidos.insert(0, p);
    } else {
      p
        ..items = items
        ..nota = b.nota.trim()
        ..sinEnviar = true;
    }
    _encolar('pedido', p.id);
    actual = null;
    _cambio();
    await sincronizar();
    if (!p.sinEnviar && !conError(p.id)) {
      return (titulo: 'Pedido enviado', texto: 'El pedido N° ${p.numero} de $nombre ya está en el depósito.');
    }
    if (conError(p.id)) return (titulo: 'Pedido guardado en el teléfono', texto: 'El pedido de $nombre no se pudo enviar. Revisalo.');
    return (titulo: 'Pedido guardado en el teléfono',
        texto: p.numero == null ? 'El pedido de $nombre se envía solo cuando vuelva la señal.' : 'El pedido N° ${p.numero} de $nombre se envía solo cuando vuelva la señal.');
  }

  Future<void> cancelar(Pedido p) async {
    borradores.removeWhere((b) => b.pedidoId == p.id);
    pedidos.remove(p);
    if (p.numero == null) {
      cola.removeWhere((o) => o['id'] == p.id); // nunca llegó al servidor
    } else {
      _encolar('cancelar', p.id);
    }
    _cambio();
    await sincronizar();
  }

  // ---- Clientes ----
  Cliente nuevoCliente() => Cliente(id: _uuid.v4(), nombre: '', razonSocial: '', ruc: '', direccion: '', telefono: '');

  /// Revisa los datos como el prototipo; null si está bien.
  String? revisarCliente(Cliente c) {
    if (c.nombre.isEmpty) return 'Falta el nombre del local.';
    if (!RegExp(r'^\d{5,8}(-\d)?$').hasMatch(c.ruc)) return 'El RUC o CI debe ser como 4521367-0 o 4521367.';
    if (c.direccion.isEmpty) return 'Falta la dirección.';
    if (c.telefono.replaceAll(RegExp(r'\D'), '').length < 6) return 'Falta el teléfono.';
    final y = clientes.where((x) => x.id != c.id && x.ruc.split('-').first == c.ruc.split('-').first).firstOrNull;
    if (y != null) return 'Ese RUC o CI ya está cargado: ${y.nombre}.';
    return null;
  }

  Future<void> guardarCliente(Cliente c) async {
    c.sinEnviar = true;
    final i = clientes.indexWhere((x) => x.id == c.id);
    if (i < 0) {
      clientes.add(c);
    } else {
      clientes[i] = c;
    }
    clientes.sort((a, b) => norm(a.nombre).compareTo(norm(b.nombre)));
    _encolar('cliente', c.id);
    _cambio();
    await sincronizar();
  }

  void alternarComision() {
    verComision = !verComision;
    notifyListeners();
  }

  @override
  void dispose() {
    _senal.parar();
    avisos.close();
    super.dispose();
  }
}
