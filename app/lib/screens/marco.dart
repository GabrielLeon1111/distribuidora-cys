import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../providers/vendedor.dart';
import '../widgets/comunes.dart';
import 'clientes.dart';
import 'inicio.dart';
import 'pedidos.dart';

/// Pestaña de abajo: 0 Inicio, 1 Pedidos, 2 Clientes. Las otras pantallas la cambian al volver.
final pestana = ValueNotifier<int>(0);

/// El navegador de la app, para volver y avisar desde cualquier pantalla.
final navegador = GlobalKey<NavigatorState>();

/// Vuelve a la pestaña de Pedidos (vfin del prototipo).
void aPedidos([BuildContext? _]) {
  pestana.value = 1;
  navegador.currentState?.popUntil((r) => r.isFirst);
}

/// Aviso que no depende de la pantalla que lo pidió (que puede haberse cerrado).
Future<void> avisoGeneral(String titulo, String texto) async {
  final c = navegador.currentState?.overlay?.context;
  if (c != null) await aviso(c, titulo, texto);
}

class Marco extends StatefulWidget {
  const Marco({super.key});
  @override
  State<Marco> createState() => _MarcoState();
}

class _MarcoState extends State<Marco> {
  StreamSubscription<Aviso>? _sub;

  @override
  void initState() {
    super.initState();
    // lo que pasó al enviar (por ejemplo, el depósito ya lo tomó) se avisa en una ventana
    _sub = context.read<Vendedor>().avisos.stream.listen((a) {
      avisoGeneral(a.titulo, a.texto);
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<int>(
        valueListenable: pestana,
        builder: (context, t, _) => Scaffold(
          body: IndexedStack(index: t, children: const [Inicio(), Pedidos(), Clientes()]),
          bottomNavigationBar: Container(
            color: C.pan,
            padding: EdgeInsets.fromLTRB(8, 7, 8, 9 + MediaQuery.paddingOf(context).bottom),
            child: Row(children: [
              for (final (i, ic, n) in const [(0, Icons.home_outlined, 'Inicio'), (1, Icons.receipt_long_outlined, 'Pedidos'), (2, Icons.people_outline, 'Clientes')])
                Expanded(
                  child: InkWell(
                    onTap: () => pestana.value = i,
                    child: Semantics(
                      selected: t == i,
                      button: true,
                      child: SizedBox(
                        height: 52,
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 3),
                            decoration: BoxDecoration(color: t == i ? C.blue : null, borderRadius: BorderRadius.circular(99)),
                            child: Icon(ic, size: 24, color: t == i ? Colors.white : C.navTexto),
                          ),
                          const SizedBox(height: 3),
                          Text(n, style: TextStyle(fontSize: 13, color: t == i ? Colors.white : C.navTexto, fontWeight: t == i ? FontWeight.w700 : FontWeight.w400)),
                        ]),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      );
}
