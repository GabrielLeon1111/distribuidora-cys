import 'dart:math';

import 'package:cys_vendedor/models/modelos.dart';
import 'package:cys_vendedor/providers/vendedor.dart';
import 'package:cys_vendedor/repositories/servidor_prueba.dart';
import 'package:cys_vendedor/services/senal.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Señal que la prueba prende y apaga.
class SenalFalsa extends Senal {
  void Function(bool)? _cb;
  @override
  Future<void> empezar(void Function(bool hay) alCambiar) async => _cb = alCambiar;
  void poner(bool h) {
    hay = h;
    _cb?.call(h);
  }
  @override
  void parar() {}
}

Future<(Vendedor, SenalFalsa)> armar() async {
  final s = SenalFalsa();
  final v = Vendedor(senal: s);
  await v.iniciar();
  await v.entrar('marcos', 'prueba');
  return (v, s);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  test('entra solo el vendedor y trae lo suyo', () async {
    final s = SenalFalsa(), v = Vendedor(senal: s);
    await v.iniciar();
    expect(() => v.entrar('ana', 'prueba'), throwsA(isA<ErrorCys>().having((e) => e.codigo, 'codigo', 'SOLO_VENDEDORES')));
    expect(() => v.entrar('marcos', 'mal'), throwsA(isA<ErrorCys>().having((e) => e.codigo, 'codigo', 'DATOS_INCORRECTOS')));
    await v.entrar('marcos', 'prueba');
    expect(v.productos, hasLength(12));
    expect(v.clientes.map((c) => c.nombre), containsAll(['Despensa San Juan', 'Kiosco Lili', 'Despensa Ña Elsa']));
    expect(v.clientes.map((c) => c.nombre), isNot(contains('Autoservicio Ramos'))); // es de Sofía
    expect(v.clientes.map((c) => c.nombre), isNot(contains('Almacén Don Toto'))); // inactivo
    expect(v.pedidos.every((p) => p.numero != null), isTrue);
    expect(v.comision, isNotNull);
  });

  test('pedido con señal: el servidor pone número y precio', () async {
    final (v, _) = await armar();
    final c = v.clientes.first, p = v.productos.first;
    v.empezar(c.id);
    v.poner(p, null, 3);
    final a = await v.confirmar();
    expect(a.titulo, 'Pedido enviado');
    final nuevo = v.pedidos.first;
    expect(nuevo.numero, 1047);
    expect(nuevo.sinEnviar, isFalse);
    expect(nuevo.total, p.precio * 3);
    expect(v.pendientes, 0);
  });

  test('sin señal queda en el teléfono y se envía al volver', () async {
    final (v, s) = await armar();
    s.poner(false);
    final c = v.clientes.first;
    v.empezar(c.id);
    v.poner(v.productos[1], null, 5);
    final a = await v.confirmar();
    expect(a.titulo, 'Pedido guardado en el teléfono');
    expect(a.texto, contains('se envía solo cuando vuelva la señal'));
    expect(v.pendientes, 1);
    expect(v.pedidos.first.sinEnviar, isTrue);
    expect(v.pedidos.first.numero, isNull);
    s.poner(true);
    await Future<void>.delayed(const Duration(seconds: 2));
    expect(v.pendientes, 0);
    expect(v.pedidos.first.numero, isNotNull);
    expect(v.pedidos.where((p) => p.sinEnviar), isEmpty);
  });

  test('cliente nuevo sin señal y su pedido: se envían en orden', () async {
    final (v, s) = await armar();
    s.poner(false);
    final c = v.nuevoCliente()
      ..nombre = 'Despensa Nueva'
      ..razonSocial = 'Pedro Gómez'
      ..ruc = '6543210-1'
      ..direccion = 'Calle 1'
      ..telefono = '0981 111222';
    expect(v.revisarCliente(c), isNull);
    await v.guardarCliente(c);
    v.empezar(c.id);
    v.poner(v.productos[2], null, 2);
    await v.confirmar();
    expect(v.pendientes, 2);
    s.poner(true);
    await Future<void>.delayed(const Duration(seconds: 2));
    expect(v.pendientes, 0);
    expect(v.clientes.firstWhere((x) => x.id == c.id).sinEnviar, isFalse);
  });

  test('RUC repetido y datos que faltan', () async {
    final (v, _) = await armar();
    final c = v.nuevoCliente()
      ..nombre = 'Otro'
      ..ruc = '4521367'
      ..direccion = 'x'
      ..telefono = '098111111';
    expect(v.revisarCliente(c), 'Ese RUC o CI ya está cargado: Despensa San Juan.');
    expect(v.revisarCliente(c..ruc = '12'), startsWith('El RUC o CI debe ser'));
    expect(v.revisarCliente(c..ruc = '1234567..'.replaceAll('.', '')..telefono = '12'), 'Falta el teléfono.');
  });

  test('editar: si el depósito ya lo tomó no se cambia', () async {
    final (v, _) = await armar();
    final p = v.pedidos.firstWhere((x) => x.numero == 1041);
    expect(p.editable, isTrue);
    v.editar(p);
    v.poner(v.productos.first, null, 10);
    final a = await v.confirmar();
    expect(v.cola, isEmpty);
    expect(a.titulo, 'Pedido enviado');
    expect(v.pedidos.firstWhere((x) => x.numero == 1041).items.firstWhere((l) => l.productoId == 1).cantidad, 10);
    final q = v.pedidos.firstWhere((x) => x.numero == 1042);
    expect(q.editable, isFalse);
  });

  test('cambio sin señal a un pedido que el depósito tomó mientras tanto', () async {
    final (v, s) = await armar();
    final p = v.pedidos.firstWhere((x) => x.numero == 1041);
    s.poner(false);
    v.editar(p);
    v.poner(v.productos.first, null, 99);
    await v.confirmar();
    // mientras tanto el depósito empezó a preparar
    await (v.servidor as ServidorPrueba).empezarAPreparar(1041);
    final avisos = <String>[];
    v.avisos.stream.listen((a) => avisos.add(a.titulo));
    s.poner(true);
    await Future<void>.delayed(const Duration(seconds: 2));
    expect(avisos, contains('No se guardaron los cambios'));
    expect(v.pendientes, 0);
  });

  test('cancelar: el que nunca se envió se borra; el enviado pide al servidor', () async {
    final (v, s) = await armar();
    s.poner(false);
    v.empezar(v.clientes.first.id);
    v.poner(v.productos.first, null, 1);
    await v.confirmar();
    final local = v.pedidos.first;
    await v.cancelar(local);
    expect(v.pendientes, 0);
    s.poner(true);
    final p = v.pedidos.firstWhere((x) => x.numero == 1041);
    await v.cancelar(p);
    await v.refrescar();
    expect(v.pedidos.where((x) => x.numero == 1041), isEmpty);
  });

  test('pedido sin terminar queda guardado y se retoma', () async {
    final (v, _) = await armar();
    final c = v.clientes.first;
    v.empezar(c.id);
    v.poner(v.productos.first, null, 2);
    v.dejar();
    expect(v.borradores, hasLength(1));
    v.empezar(c.id);
    expect(v.actual!.items, hasLength(1));
    expect(v.borradores, isEmpty);
  });

  test('Sofía no ve su comisión', () async {
    final s = SenalFalsa(), v = Vendedor(senal: s);
    await v.iniciar();
    await v.entrar('sofia', 'prueba');
    expect(v.cuenta!.puede('ver_comision'), isFalse);
    expect(v.comision, isNull);
  });

  test('código para una contraseña nueva: 6 letras y números, un solo uso, 5 intentos', () async {
    final r = Random(3);
    for (var i = 0; i < 200; i++) {
      final c = ServidorPrueba.codigoNuevo(r);
      expect(c, matches(RegExp(r'^[A-HJKMNP-Z2-9]{6}$')));
      expect(c, matches(RegExp('[A-Z]')));
      expect(c, matches(RegExp('[0-9]')));
    }
    final s = SenalFalsa(), v = Vendedor(senal: s);
    await v.iniciar();
    Future<ErrorCys?> err(Future<void> f) async { try { await f; return null; } on ErrorCys catch (e) { return e; } }
    final e1 = await v.recuperarClave('marcos');
    expect(e1.vence.difference(DateTime.now()).inSeconds, inInclusiveRange(290, 300));
    final e2 = await v.recuperarClave('marcos@ejemplo.com');
    expect((await err(v.cambiarClaveConCodigo('marcos', e1.codigoDePrueba!, 'nuevaclave')))?.codigo, e1.codigoDePrueba == e2.codigoDePrueba ? null : 'CODIGO_INCORRECTO');
    expect((await err(v.verificarCodigo('marcos', 'AAAA22')))?.codigo, 'CODIGO_INCORRECTO');
    await v.verificarCodigo('marcos', e2.codigoDePrueba!);   // verificar no lo gasta
    expect((await err(v.cambiarClaveConCodigo('marcos', e2.codigoDePrueba!, 'corta')))?.codigo, 'CLAVE_CORTA');
    await v.cambiarClaveConCodigo('marcos', e2.codigoDePrueba!.toLowerCase(), 'nuevaclave');
    expect((await err(v.cambiarClaveConCodigo('marcos', e2.codigoDePrueba!, 'otraclave1')))?.codigo, 'CODIGO_INCORRECTO');
    expect((await err(v.entrar('marcos', 'prueba')))?.codigo, 'DATOS_INCORRECTOS');
    await v.entrar('marcos', 'nuevaclave');
    expect(v.cuenta?.usuario, 'marcos');
    // cuenta que no existe: contesta igual, sin código
    expect((await v.recuperarClave('nadie')).codigoDePrueba, isNull);
    // cinco intentos mal anulan el código
    final e3 = await v.recuperarClave('sofia');
    for (var i = 0; i < 4; i++) {
      expect((await err(v.verificarCodigo('sofia', 'ZZZZ22')))?.codigo, 'CODIGO_INCORRECTO');
    }
    expect((await err(v.verificarCodigo('sofia', 'ZZZZ22')))?.codigo, 'CODIGO_ANULADO');
    expect((await err(v.cambiarClaveConCodigo('sofia', e3.codigoDePrueba!, 'nuevaclave')))?.codigo, 'CODIGO_INCORRECTO');
  });
}
