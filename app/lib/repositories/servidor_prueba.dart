import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

import '../models/modelos.dart';
import 'servidor.dart';

/// Servidor de prueba en el teléfono, con las mismas reglas que db/03.
/// Cuentas: marcos / prueba y sofia / prueba (a Sofía le quitaron "ver su comisión").
/// Guarda lo suyo aparte de la app, como si fuera el servidor de verdad.
class ServidorPrueba implements Servidor {
  ServidorPrueba(this._senal);
  /// Si hay señal ahora (la app la mira con connectivity_plus).
  final bool Function() _senal;

  static const _clave = 'servidor_prueba_v1';
  static final _cuentas = {
    'marcos': Cuenta(id: 4, nombre: 'Marcos', usuario: 'marcos'),
    'marcos@ejemplo.com': Cuenta(id: 4, nombre: 'Marcos', usuario: 'marcos'),
    'sofia': Cuenta(id: 5, nombre: 'Sofía', usuario: 'sofia', quitados: ['ver_comision']),
    'sofia@ejemplo.com': Cuenta(id: 5, nombre: 'Sofía', usuario: 'sofia', quitados: ['ver_comision']),
  };
  /// Códigos para crear una contraseña nueva, por cuenta.
  final Map<int, ({String codigo, DateTime vence, int intentos})> _codigos = {};
  static const _letras = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0, O, 1, I, L para no confundirlas
  static String codigoNuevo(Random r) {
    while (true) {
      final c = List.generate(6, (_) => _letras[r.nextInt(_letras.length)]).join();
      if (c.contains(RegExp(r'[A-Z]')) && c.contains(RegExp(r'[0-9]'))) return c;
    }
  }
  static const _noVendedores = {'admin', 'ana', 'luis'};

  Cuenta? _yo;
  final List<Producto> _productos = _catalogo();
  /// Comisión de cada producto, en %. Solo la ve el servidor.
  static const _pct = {1: 2.0, 2: 1.5, 3: 2.0, 4: 3.0, 5: 3.0, 6: 2.5, 7: 2.0, 8: 2.0, 9: 4.0, 10: 4.0, 11: 4.0, 12: 3.0};
  Map<String, dynamic>? _datos; // clientes (con vendedorId) y pedidos (con vendedorId)
  int _numero = 1047;

  Future<void> _espera() async {
    await Future<void>.delayed(const Duration(milliseconds: 250));
    if (!_senal()) throw SinSenal();
  }

  Future<Map<String, dynamic>> _base() async {
    if (_datos != null) return _datos!;
    final p = await SharedPreferences.getInstance(), t = p.getString(_clave);
    _datos = t == null ? _semilla() : jsonDecode(t) as Map<String, dynamic>;
    _numero = _datos!['numero'] as int;
    return _datos!;
  }

  Future<void> _guardar() async {
    _datos!['numero'] = _numero;
    final p = await SharedPreferences.getInstance();
    await p.setString(_clave, jsonEncode(_datos));
  }

  Cuenta _quien() => _yo ?? (throw ErrorCys('NO_AUTORIZADO'));

  @override
  Future<Cuenta> entrar(String usuario, String clave) async {
    await _espera();
    final u = usuario.trim().toLowerCase();
    if (_noVendedores.contains(u) && clave == 'prueba') throw ErrorCys('SOLO_VENDEDORES');
    final c = _cuentas[u];
    final claves = ((await _base())['claves'] as Map?) ?? {};
    if (c == null || clave != (claves['${c.id}'] ?? 'prueba')) throw ErrorCys('DATOS_INCORRECTOS');
    return _yo = c;
  }

  @override
  Future<CodigoEnviado> recuperarClave(String usuarioOCorreo) async {
    await _espera();
    final vence = DateTime.now().add(const Duration(minutes: 5)), c = _cuentas[usuarioOCorreo.trim().toLowerCase()];
    if (c == null) return CodigoEnviado(vence: vence);   // igual que si existiera
    final codigo = codigoNuevo(Random.secure());
    _codigos[c.id] = (codigo: codigo, vence: vence, intentos: 0);
    return CodigoEnviado(vence: vence, codigoDePrueba: codigo);   // datos de prueba: no se manda ningún correo
  }

  /// Revisa el código: que exista, que no haya vencido y que sea ese. Al quinto intento mal se anula.
  Cuenta _revisarCodigo(String usuarioOCorreo, String codigo) {
    final c = _cuentas[usuarioOCorreo.trim().toLowerCase()], x = c == null ? null : _codigos[c.id];
    if (c == null || x == null) throw ErrorCys('CODIGO_INCORRECTO');
    if (DateTime.now().isAfter(x.vence)) { _codigos.remove(c.id); throw ErrorCys('CODIGO_VENCIDO'); }
    if (x.codigo != codigo.trim().toUpperCase()) {
      if (x.intentos + 1 >= 5) { _codigos.remove(c.id); throw ErrorCys('CODIGO_ANULADO'); }
      _codigos[c.id] = (codigo: x.codigo, vence: x.vence, intentos: x.intentos + 1);
      throw ErrorCys('CODIGO_INCORRECTO');
    }
    return c;
  }

  @override
  Future<void> verificarCodigo(String usuarioOCorreo, String codigo) async {
    await _espera();
    _revisarCodigo(usuarioOCorreo, codigo);
  }

  @override
  Future<void> cambiarClaveConCodigo(String usuarioOCorreo, String codigo, String nueva) async {
    await _espera();
    final c = _revisarCodigo(usuarioOCorreo, codigo);
    if (nueva.length < 8) throw ErrorCys('CLAVE_CORTA');
    _codigos.remove(c.id);
    final d = await _base();
    (d['claves'] ??= <String, dynamic>{})['${c.id}'] = nueva;
    await _guardar();
  }

  /// La sesión guardada en el teléfono vuelve a valer (sin señal no se pregunta al servidor).
  void retomar(Cuenta c) => _yo = c;

  @override
  Future<void> salir() async => _yo = null;

  /// Lo que hace el depósito al empezar a armar un pedido (para probar los choques).
  Future<void> empezarAPreparar(int numero) async {
    final d = await _base();
    (d['pedidos'] as List).cast<Map<String, dynamic>>().firstWhere((p) => p['numero'] == numero)['estado'] = 'preparando';
    await _guardar();
  }

  @override
  Future<List<Producto>> productos() async {
    await _espera();
    _quien();
    final d = await _base();
    // libre: stock menos lo que está apartado para pedidos ya armados
    return _productos.map((p) {
      var apartado = 0;
      for (final x in (d['pedidos'] as List).cast<Map<String, dynamic>>()) {
        if (x['estado'] != 'preparando' && x['estado'] != 'preparado') continue;
        for (final l in (x['items'] as List).cast<Map<String, dynamic>>()) {
          if (l['productoId'] == p.id) apartado += ((l['preparada'] as int?) ?? 0) * (l['unidades'] as int);
        }
      }
      return Producto(id: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria, unidad: p.unidad, precio: p.precio,
          libre: max(0, p.libre - apartado), formas: p.formas);
    }).toList();
  }

  @override
  Future<List<Cliente>> misClientes() async {
    await _espera();
    final yo = _quien(), d = await _base();
    return (d['clientes'] as List).cast<Map<String, dynamic>>()
        .where((c) => c['activo'] == true && (c['vendedorId'] == yo.id || c['vendedorId'] == null))
        .map(Cliente.deJson).toList();
  }

  @override
  Future<List<Pedido>> misPedidos() async {
    await _espera();
    final yo = _quien(), d = await _base(), desde = DateTime.now().subtract(const Duration(days: 92));
    return (d['pedidos'] as List).cast<Map<String, dynamic>>()
        .where((p) => p['vendedorId'] == yo.id && p['estado'] != 'cancelado')
        .map(Pedido.deJson)
        .where((p) => p.levantado.isAfter(desde) || p.factura == 'por_cobrar')
        .toList()
      ..sort((a, b) => b.levantado.compareTo(a.levantado));
  }

  @override
  Future<Comision> miComision() async {
    await _espera();
    final yo = _quien();
    if (!yo.puede('ver_comision')) throw ErrorCys('NO_AUTORIZADO');
    final d = await _base(), hoy = DateTime.now();
    var ganada = 0, porCobrar = 0, enPedidos = 0;
    for (final p in (d['pedidos'] as List).cast<Map<String, dynamic>>().where((p) => p['vendedorId'] == yo.id).map(Pedido.deJson)) {
      final c = p.items.fold<int>(0, (t, l) => t + (l.precio * p.cantidadDe(l) * (_pct[l.productoId] ?? 0) / 100).round());
      if (p.cobrado && p.cobradoEl != null && p.cobradoEl!.year == hoy.year && p.cobradoEl!.month == hoy.month) ganada += c;
      if (p.factura == 'por_cobrar') porCobrar += c;
      if (p.factura == null && const [EstadoPedido.enviado, EstadoPedido.preparando, EstadoPedido.preparado].contains(p.estado)) enPedidos += c;
    }
    return Comision(ganadaMes: ganada, porCobrar: porCobrar, enPedidos: enPedidos);
  }

  @override
  Future<PedidoGuardado> guardarPedido({required String id, required String clienteId, required DateTime levantado,
      required List<Linea> items, required String nota}) async {
    await _espera();
    final yo = _quien(), d = await _base();
    if (items.isEmpty || items.length > 300) throw ErrorCys('EL_PEDIDO_ESTA_VACIO');
    final cli = (d['clientes'] as List).cast<Map<String, dynamic>>().where((c) => c['id'] == clienteId).firstOrNull;
    if (cli == null || cli['activo'] != true || (cli['vendedorId'] != null && cli['vendedorId'] != yo.id)) throw ErrorCys('CLIENTE_NO_DISPONIBLE');
    final pedidos = (d['pedidos'] as List).cast<Map<String, dynamic>>();
    var p = pedidos.where((x) => x['id'] == id).firstOrNull;
    if (p != null && p['vendedorId'] != yo.id) throw ErrorCys('NO_AUTORIZADO');
    if (p != null && p['estado'] != 'enviado') {
      return PedidoGuardado(guardado: false, numero: p['numero'] as int, estado: EstadoPedido.values.byName(p['estado'] as String));
    }
    if (items.map((l) => l.clave).toSet().length != items.length) throw ErrorCys('PRODUCTO_REPETIDO');
    final antes = p == null ? <Linea>[] : (p['items'] as List).map((l) => Linea.deJson(l as Map<String, dynamic>)).toList();
    final lineas = <Linea>[];
    for (final l in items) {
      if (l.cantidad < 1 || l.cantidad > 100000) throw ErrorCys('CANTIDAD_NO_VALIDA');
      final ya = antes.where((a) => a.clave == l.clave).firstOrNull;
      final pr = _productos.where((x) => x.id == l.productoId).firstOrNull, f = pr?.forma(l.formaId);
      if (ya == null && (pr == null || (l.formaId != null && f == null))) throw ErrorCys('PRODUCTO_NO_DISPONIBLE');
      // el precio lo pone el servidor; lo que ya estaba conserva el suyo
      lineas.add(Linea(productoId: l.productoId, formaId: l.formaId, cantidad: l.cantidad, detalle: l.detalle.trim(),
          precio: ya?.precio ?? f?.precio ?? pr!.precio, formaNombre: ya?.formaNombre ?? f?.nombre, unidades: ya?.unidades ?? f?.unidades ?? 1));
    }
    if (p == null) {
      final ahora = DateTime.now();
      p = Pedido(id: id, numero: _numero++, clienteId: clienteId, levantado: levantado.isAfter(ahora) ? ahora : levantado, items: lineas, nota: nota.trim())
          .aJson()..['vendedorId'] = yo.id;
      pedidos.add(p);
    } else {
      p['items'] = lineas.map((l) => l.aJson()).toList();
      p['clienteId'] = clienteId;
      p['nota'] = nota.trim();
    }
    await _guardar();
    return PedidoGuardado(guardado: true, numero: p['numero'] as int, estado: EstadoPedido.enviado);
  }

  @override
  Future<void> cancelarPedido(String id) async {
    await _espera();
    final yo = _quien(), d = await _base();
    final p = (d['pedidos'] as List).cast<Map<String, dynamic>>().where((x) => x['id'] == id).firstOrNull;
    if (p == null || p['vendedorId'] != yo.id) throw ErrorCys('PEDIDO_NO_ENCONTRADO');
    if (p['estado'] == 'cancelado') return;
    if (p['estado'] != 'enviado') throw ErrorCys('EL_PEDIDO_YA_SE_ESTA_PREPARANDO');
    p['estado'] = 'cancelado';
    await _guardar();
  }

  @override
  Future<void> guardarCliente(Cliente c) async {
    await _espera();
    final yo = _quien(), d = await _base(), clientes = (d['clientes'] as List).cast<Map<String, dynamic>>();
    final ya = clientes.where((x) => x['id'] == c.id).firstOrNull;
    if (ya == null && !yo.puede('crear_cliente')) throw ErrorCys('NO_AUTORIZADO');
    if (ya != null && ya['vendedorId'] != yo.id) throw ErrorCys('NO_AUTORIZADO');
    if (c.nombre.trim().isEmpty || !RegExp(r'^\d{5,8}(-\d)?$').hasMatch(c.ruc)) throw ErrorCys('DATOS_DEL_CLIENTE');
    final base = c.ruc.split('-').first;
    final otro = clientes.where((x) => x['id'] != c.id && (x['ruc'] as String).split('-').first == base).firstOrNull;
    if (otro != null) throw ErrorCys('RUC_REPETIDO', otro['nombre'] as String);
    final j = c.aJson()
      ..remove('sinEnviar')
      ..['credito'] = ya?['credito'] ?? 0
      ..['vendedorId'] = yo.id
      ..['activo'] = true;
    if (ya == null) {
      clientes.add(j);
    } else {
      ya.addAll(j);
    }
    await _guardar();
  }

  // ---- Lo que ya había: los mismos artículos y clientes de la web ----
  static List<Producto> _catalogo() {
    const cat = {'A': 'Almacén', 'B': 'Bebidas', 'L': 'Limpieza', 'Z': 'Calzados'};
    final formas = {
      'Z001': [Forma(id: 1, nombre: 'docena', unidades: 12, precio: 174000)],
      'B002': [Forma(id: 2, nombre: 'paquete', unidades: 12, precio: 33000)],
      'A004': [Forma(id: 3, nombre: 'caja', unidades: 12, precio: 158000)],
    };
    const l = [
      ['A001', 'Arroz tipo 1 · 5 kg', 38500, 40], ['A002', 'Azúcar · 1 kg', 7200, 60], ['A003', 'Aceite de girasol · 900 ml', 14500, 36],
      ['A004', 'Yerba mate · 500 g', 13800, 50], ['A005', 'Fideo tallarín · 400 g', 4900, 80], ['A006', 'Harina de trigo · 1 kg', 5600, 70],
      ['B001', 'Gaseosa cola · 2 L', 12500, 48], ['B002', 'Agua sin gas · 500 ml', 3000, 96], ['L001', 'Detergente · 750 ml', 8900, 30],
      ['L002', 'Jabón en polvo · 800 g', 15900, 24], ['L003', 'Lavandina · 1 L', 6500, 0], ['Z001', 'Zapatilla floreada 34/39', 15000, 60],
    ];
    return [
      for (var i = 0; i < l.length; i++)
        Producto(id: i + 1, codigo: l[i][0] as String, nombre: l[i][1] as String, categoria: cat[(l[i][0] as String)[0]]!,
            unidad: l[i][0] == 'Z001' ? 'par' : 'unidad', precio: l[i][2] as int, libre: l[i][3] as int, formas: formas[l[i][0]] ?? const []),
    ];
  }

  Map<String, dynamic> _semilla() {
    Map<String, dynamic> cli(String id, String n, String ruc, String rz, String dir, String tel, int? v, int credito, [bool activo = true]) =>
        Cliente(id: id, nombre: n, razonSocial: rz, ruc: ruc, direccion: dir, telefono: tel, credito: credito).aJson()
          ..remove('sinEnviar')
          ..['vendedorId'] = v
          ..['activo'] = activo;
    final clientes = [
      cli('c1', 'Despensa San Juan', '4521367-0', 'Juan Ramírez', 'Ruta 1 km 82, Carapeguá', '0981 552 310', 4, 0),
      cli('c2', 'Autoservicio Ramos', '80067452-3', 'Autoservicio Ramos S.R.L.', 'Av. San Roque 540, Carapeguá', '0521 432 100', 5, 15000),
      cli('c3', 'Kiosco Lili', '5102834-1', 'Liliana Duarte', 'Calle Escuela San José 115, Carapeguá', '', 4, 0),
      cli('c4', 'Despensa Ña Elsa', '2765190-4', 'Elsa Benítez', 'Barrio Santa Rosa, Quiindy', '0975 118 204', null, 0),
      cli('c5', 'Copetín El Paso', '3897452-6', 'María Giménez', 'Terminal de ómnibus, local 4, Carapeguá', '', 5, 0),
      cli('c6', 'Almacén Don Toto', '1984532-7', 'Antonio Ayala', 'Compañía Laurelty, Carapeguá', '', null, 0, false),
    ];
    final hoy = DateTime.now(), r = Random(7), pedidos = <Map<String, dynamic>>[];
    final propios = {4: ['c1', 'c3', 'c4'], 5: ['c2', 'c5', 'c4']};
    // dos meses de pedidos de cada vendedor: casi todos cobrados, algunos por cobrar, uno devuelto y uno no cumplido
    for (var k = 60; k >= 1; k--) {
      final dia = hoy.subtract(Duration(days: k));
      if (dia.weekday == DateTime.sunday) continue;
      for (final v in [4, 5]) {
        if (r.nextDouble() < 0.35) continue;
        final items = <Linea>[];
        for (final i in ({for (var j = 0; j < 1 + r.nextInt(3); j++) r.nextInt(10)})) {
          final p = _productos[i], q = 2 + r.nextInt(12);
          items.add(Linea(productoId: p.id, cantidad: q, precio: p.precio, preparada: q));
        }
        final x = r.nextDouble();
        final factura = k <= 6 && x < 0.5 ? 'por_cobrar' : x > 0.97 ? 'devuelta' : 'pagada';
        if (factura == 'devuelta') {
          for (final l in items) {
            l.devuelto = l.preparada!;
          }
        }
        final noCumplido = x > 0.95 && x <= 0.97;
        if (noCumplido) {
          for (final l in items) {
            l.preparada = 0;
          }
        }
        final lev = DateTime(dia.year, dia.month, dia.day, 8 + r.nextInt(8), r.nextInt(60));
        pedidos.add(Pedido(id: '', clienteId: propios[v]![r.nextInt(3)], levantado: lev,
            estado: noCumplido ? EstadoPedido.noCumplido : EstadoPedido.facturado, items: items,
            factura: noCumplido ? null : factura, cobradoEl: factura == 'pagada' && !noCumplido ? lev.add(Duration(days: r.nextInt(3))) : null)
            .aJson()..['vendedorId'] = v);
      }
    }
    // numerados para que el último de antes sea el 1040
    for (var i = 0; i < pedidos.length; i++) {
      final n = 1040 - pedidos.length + 1 + i;
      pedidos[i]
        ..['id'] = 'p$n'
        ..['numero'] = n;
    }
    // los de hoy, como en la web
    Map<String, dynamic> deHoy(int numero, String cl, int v, int h, int m, EstadoPedido e, List<List<int?>> l) => Pedido(
        id: 'p$numero', numero: numero, clienteId: cl, levantado: DateTime(hoy.year, hoy.month, hoy.day, h, m), estado: e,
        items: [for (final x in l) Linea(productoId: x[0]!, cantidad: x[1]!, precio: _productos[x[0]! - 1].precio, preparada: x[2])])
        .aJson()..['vendedorId'] = v;
    pedidos.addAll([
      deHoy(1041, 'c1', 4, 8, 20, EstadoPedido.enviado, [[1, 6, null], [3, 30, null], [7, 12, null]]),
      deHoy(1042, 'c3', 4, 8, 55, EstadoPedido.preparando, [[3, 24, null], [4, 10, 10], [5, 24, null]]),
      deHoy(1043, 'c2', 5, 9, 10, EstadoPedido.enviado, [[7, 24, null], [8, 24, null]]),
      deHoy(1045, 'c4', 4, 10, 5, EstadoPedido.preparado, [[3, 12, 8], [1, 3, 3]]),
    ]);
    return {'clientes': clientes, 'pedidos': pedidos, 'numero': 1047};
  }
}
