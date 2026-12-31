import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/modelos.dart';

/// Lo que queda en el teléfono para trabajar sin señal: catálogo, clientes, pedidos,
/// lo que falta enviar y los pedidos sin terminar. La sesión va en el almacén seguro.
class Almacen {
  static const _sesion = 'cys_sesion';
  static const _datos = 'cys_datos_v1';
  final _seguro = const FlutterSecureStorage();

  Future<Cuenta?> sesion() async {
    try {
      final t = await _seguro.read(key: _sesion);
      return t == null ? null : Cuenta.deJson(jsonDecode(t) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> guardarSesion(Cuenta? c) =>
      c == null ? _seguro.delete(key: _sesion) : _seguro.write(key: _sesion, value: jsonEncode(c.aJson()));

  Future<Map<String, dynamic>?> leer() async {
    final p = await SharedPreferences.getInstance(), t = p.getString(_datos);
    return t == null ? null : jsonDecode(t) as Map<String, dynamic>;
  }

  Future<void> guardar(Map<String, dynamic> d) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_datos, jsonEncode(d));
  }

  Future<void> borrar() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(_datos);
  }
}
