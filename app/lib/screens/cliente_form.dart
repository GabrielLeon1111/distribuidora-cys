import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../widgets/comunes.dart';
import 'inicio.dart';

/// Cliente nuevo o datos de uno propio.
class ClienteForm extends StatefulWidget {
  const ClienteForm({super.key, this.cliente, this.paraPedido = false});
  final Cliente? cliente;
  /// Vino de "¿Para qué cliente?": al guardar sigue con el pedido.
  final bool paraPedido;
  @override
  State<ClienteForm> createState() => _ClienteFormState();
}

class _ClienteFormState extends State<ClienteForm> {
  late final Cliente _c = widget.cliente?.copia() ?? context.read<Vendedor>().nuevoCliente();
  late final _t = [
    TextEditingController(text: _c.nombre),
    TextEditingController(text: _c.razonSocial),
    TextEditingController(text: _c.ruc),
    TextEditingController(text: _c.direccion),
    TextEditingController(text: _c.telefono),
    TextEditingController(text: _c.referencia),
  ];
  String _error = '';

  Future<void> _guardar() async {
    final v = context.read<Vendedor>(), g = [for (final t in _t) t.text.trim()];
    _c
      ..nombre = g[0]
      ..razonSocial = g[1].isEmpty ? g[0] : g[1]
      ..ruc = g[2].replaceAll('.', '')
      ..direccion = g[3]
      ..telefono = g[4]
      ..referencia = g[5];
    final e = v.revisarCliente(_c);
    if (e != null) return setState(() => _error = e);
    await v.guardarCliente(_c);
    if (!mounted) return;
    if (widget.paraPedido) {
      v.empezar(_c.id);
      abrirProductos(context, reemplazar: true);
    } else {
      Navigator.of(context).pop();
    }
  }

  @override
  void dispose() {
    for (final t in _t) {
      t.dispose();
    }
    super.dispose();
  }

  Widget _campo(int i, String titulo, {String? ayuda, TextInputType? tipo}) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(padding: const EdgeInsets.fromLTRB(0, 10, 0, 4), child: Text(titulo, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: C.mut))),
        TextField(controller: _t[i], maxLength: 80, keyboardType: tipo, decoration: InputDecoration(hintText: ayuda, counterText: '')),
      ]);

  @override
  Widget build(BuildContext context) {
    final existe = widget.cliente != null;
    return Scaffold(
      body: Column(children: [
        Cabecera(existe ? 'Datos del cliente' : 'Cliente nuevo', volver: () => Navigator.of(context).pop()),
        Expanded(
          child: Cuerpo(children: [
            Tarjeta(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                _campo(0, 'Nombre del local', ayuda: 'Ej: Despensa San Roque'),
                const Padding(padding: EdgeInsets.only(top: 18), child: Text('Datos para la factura', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
                _campo(1, 'Nombre o razón social', ayuda: 'Como figura en el RUC'),
                _campo(2, 'RUC o CI', ayuda: 'Ej: 4521367-0'),
                _campo(3, 'Dirección'),
                _campo(4, 'Teléfono o WhatsApp', ayuda: 'Ej: 0981 123456', tipo: TextInputType.phone),
                const Padding(padding: EdgeInsets.only(top: 18), child: Text('Para la entrega', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
                _campo(5, 'Cómo llegar (opcional)', ayuda: 'Ej: portón verde, al lado de la escuela'),
                if (_error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_error, style: const TextStyle(color: C.neg))),
                const SizedBox(height: 8),
                BotonGrande('Guardar cliente', alTocar: _guardar),
              ]),
            ),
            if (existe)
              BotonGrande('Levantar pedido', alTocar: () {
                context.read<Vendedor>().empezar(widget.cliente!.id);
                abrirProductos(context, reemplazar: true);
              }),
          ]),
        ),
      ]),
    );
  }
}
