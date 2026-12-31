import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'cliente_form.dart';

/// Mis clientes (y los que no tienen vendedor).
class Clientes extends StatefulWidget {
  const Clientes({super.key});
  @override
  State<Clientes> createState() => _ClientesState();
}

class _ClientesState extends State<Clientes> {
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>();
    return Column(children: [
      const Cabecera('Mis clientes'),
      Expanded(
        child: RefreshIndicator(
          onRefresh: v.refrescar,
          child: Cuerpo(children: [
            if (v.pendientes > 0 || !v.haysenal) const EstadoSenal(),
            BotonGrande('+ Cliente nuevo', alTocar: () => clienteNuevo(context, paraPedido: false)),
            TextField(
              decoration: const InputDecoration(hintText: 'Buscar por nombre o RUC'),
              onChanged: (t) => setState(() => _q = t),
            ),
            ListaClientes(q: _q, alElegir: (c) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ClienteForm(cliente: c)))),
          ]),
        ),
      ),
    ]);
  }
}

void clienteNuevo(BuildContext context, {required bool paraPedido}) {
  final v = context.read<Vendedor>();
  if (!(v.cuenta?.puede('crear_cliente') ?? false)) {
    aviso(context, 'No tenés permiso', 'Pedile al administrador que lo haga o que te habilite.');
    return;
  }
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ClienteForm(paraPedido: paraPedido)));
}

class ListaClientes extends StatelessWidget {
  const ListaClientes({super.key, required this.q, required this.alElegir});
  final String q;
  final void Function(Cliente) alElegir;

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), f = norm(q.trim());
    final l = v.clientes.where((c) => norm('${c.nombre} ${c.razonSocial} ${c.ruc}').contains(f)).toList();
    if (l.isEmpty) return const Text('No tenés un cliente con ese nombre. Cargalo como cliente nuevo.', style: tMut);
    return Column(children: [
      for (final c in l)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Material(
            color: C.card,
            shape: RoundedRectangleBorder(side: const BorderSide(color: C.line), borderRadius: BorderRadius.circular(10)),
            child: InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: () => alElegir(c),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(c.nombre, style: const TextStyle(fontWeight: FontWeight.w700))),
                    if (c.sinEnviar) v.conError(c.id) ? const Etiqueta('No se envió', 4) : const Etiqueta('Sin enviar', 3),
                  ]),
                  const SizedBox(height: 2),
                  Text('${c.ruc} · ${c.direccion.isEmpty ? 'Sin dirección' : c.direccion}', style: tMut),
                  if (c.credito > 0) Text('Crédito a favor: ${gs(c.credito)} Gs.', style: const TextStyle(color: C.pos, fontSize: 13.5)),
                ]),
              ),
            ),
          ),
        ),
    ]);
  }
}
