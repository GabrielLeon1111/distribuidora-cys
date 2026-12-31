import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'inicio.dart';
import 'revisar.dart';

/// Un pedido: lo que se pidió (o lo que salió, si ya se armó), su estado y si se puede cambiar.
class Detalle extends StatelessWidget {
  const Detalle({super.key, required this.pedidoId});
  final String pedidoId;

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), p = v.pedido(pedidoId);
    if (p == null) return Scaffold(body: Column(children: [Cabecera('Pedido', volver: () => Navigator.of(context).pop())]));
    final c = v.cliente(p.clienteId);
    final (t, k) = estadoDe(p, conError: v.conError(p.id));
    return Scaffold(
      body: Column(children: [
        Cabecera(p.numero == null ? 'Pedido sin enviar' : 'Pedido N° ${p.numero}', volver: () => Navigator.of(context).pop()),
        Expanded(
          child: Cuerpo(children: [
            Tarjeta(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(c?.nombre ?? '', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
                  Etiqueta(t, k),
                ]),
                Text('${hora(p.levantado)} · ${c?.direccion ?? ''}', style: tChico),
              ]),
            ),
            Container(
              padding: const EdgeInsets.symmetric(vertical: 4),
              decoration: BoxDecoration(color: C.card, borderRadius: BorderRadius.circular(10)),
              child: Column(children: [
                for (final l in p.items) LineaVista(l, p.cantidadDe(l)),
                Container(
                  margin: const EdgeInsets.fromLTRB(12, 4, 12, 0),
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.bor))),
                  child: Row(children: [
                    const Expanded(child: Text('Total', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600))),
                    Text('${gs(p.total)} Gs.', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                  ]),
                ),
              ]),
            ),
            if (p.nota.isNotEmpty) Tarjeta(child: Text('Nota: ${p.nota}')),
            if (p.editable)
              Row(children: [
                Expanded(child: OutlinedButton(onPressed: () => _cancelar(context), child: const Text('Cancelar pedido'))),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    onPressed: () { v.editar(p); abrirProductos(context, reemplazar: true); },
                    child: const Text('Editar'),
                  ),
                ),
              ])
            else
              const Text('Ya se está preparando, por eso no se puede editar.', style: tMut),
          ]),
        ),
      ]),
    );
  }

  Future<void> _cancelar(BuildContext context) async {
    final v = context.read<Vendedor>(), p = v.pedido(pedidoId)!, nav = Navigator.of(context);
    final si = await confirmar(context, p.numero == null ? '¿Cancelar este pedido?' : '¿Cancelar el pedido N° ${p.numero}?',
        'No se va a preparar ni facturar.', no: 'Volver', si: 'Cancelar pedido', peligro: true);
    if (!si) return;
    nav.pop();
    await v.cancelar(p);
  }
}
