import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';

/// Avisa cuando el teléfono gana o pierde la conexión.
class Senal {
  final _c = Connectivity();
  bool hay = true;
  StreamSubscription<List<ConnectivityResult>>? _sub;

  Future<void> empezar(void Function(bool hay) alCambiar) async {
    hay = _con(await _c.checkConnectivity());
    _sub = _c.onConnectivityChanged.listen((r) {
      final h = _con(r);
      if (h != hay) {
        hay = h;
        alCambiar(h);
      }
    });
  }

  bool _con(List<ConnectivityResult> r) => r.any((x) => x != ConnectivityResult.none);

  void parar() => _sub?.cancel();
}
