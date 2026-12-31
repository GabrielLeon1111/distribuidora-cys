import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/vendedor.dart';
import '../widgets/comunes.dart';
import 'clientes.dart';
import 'inicio.dart';
import 'marco.dart';

/// ¿Para qué cliente? (primer paso del pedido).
class ElegirCliente extends StatefulWidget {
  const ElegirCliente({super.key});
  @override
  State<ElegirCliente> createState() => _ElegirClienteState();
}

class _ElegirClienteState extends State<ElegirCliente> {
  String _q = '';

  void _salir() {
    context.read<Vendedor>().dejar();
    aPedidos(context);
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: false,
        onPopInvokedWithResult: (hecho, _) { if (!hecho) _salir(); },
        child: Scaffold(
          body: Column(children: [
            Cabecera('¿Para qué cliente?', volver: _salir),
            Expanded(
              child: Cuerpo(children: [
                TextField(autofocus: true, decoration: const InputDecoration(hintText: 'Buscar por nombre o RUC'), onChanged: (t) => setState(() => _q = t)),
                OutlinedButton(onPressed: () => clienteNuevo(context, paraPedido: true), child: const Text('+ Cliente nuevo')),
                ListaClientes(q: _q, alElegir: (c) {
                  context.read<Vendedor>().empezar(c.id);
                  abrirProductos(context, reemplazar: true);
                }),
              ]),
            ),
          ]),
        ),
      );
}
