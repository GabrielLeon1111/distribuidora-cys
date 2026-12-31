import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'historial.dart';
import 'inicio.dart';

class Pedidos extends StatelessWidget {
  const Pedidos({super.key});

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), hoy = soloDia(DateTime.now());
    // los de hoy y los que siguen abiertos
    final l = v.pedidos.where((p) => soloDia(p.levantado) == hoy || (!p.cobrado && p.estado != EstadoPedido.noCumplido && !p.devuelto)).toList();
    return Column(children: [
      const Cabecera('Pedidos'),
      Expanded(
        child: RefreshIndicator(
          onRefresh: v.refrescar,
          child: Cuerpo(children: [
            if (v.pendientes > 0 || !v.haysenal) const EstadoSenal(),
            if (v.borradores.isNotEmpty) Borradores(alContinuar: () => abrirProductos(context)),
            BotonGrande('+ Levantar pedido', alTocar: () => levantarPedido(context)),
            for (final p in l) TarjetaPedido(p, alTocar: () => verPedido(context, p)),
            Center(
              child: TextButton(
                onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const Historial())),
                style: TextButton.styleFrom(minimumSize: const Size(0, 44), textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
                child: const Text('Ver historial'),
              ),
            ),
          ]),
        ),
      ),
    ]);
  }
}
