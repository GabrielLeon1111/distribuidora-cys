import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'detalle.dart';
import 'elegir_cliente.dart';
import 'productos.dart';

class Inicio extends StatelessWidget {
  const Inicio({super.key});

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), c = v.comision, hoy = v.deHoy, abiertos = v.pedidos.where((p) => p.abierto).length;
    String oc(int n) => v.verComision ? '${gs(n)} Gs.' : '••••••';
    return Column(children: [
      Cabecera('Hola, ${v.cuenta?.nombre ?? ''}', sub: may(fechaLarga(DateTime.now()))),
      Expanded(
        child: RefreshIndicator(
          onRefresh: v.refrescar,
          child: Cuerpo(children: [
            if (v.pendientes > 0 || !v.haysenal) const EstadoSenal(),
            if (v.borradores.isNotEmpty) Borradores(alContinuar: () => abrirProductos(context)),
            if (v.cuenta?.puede('ver_comision') ?? false)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: C.pan, borderRadius: BorderRadius.circular(14)),
                child: DefaultTextStyle(
                  style: const TextStyle(color: C.comTexto, fontSize: 15),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('Tu comisión si se concretan los pedidos'),
                    Row(children: [
                      Expanded(
                        child: FittedBox(
                          alignment: Alignment.centerLeft,
                          fit: BoxFit.scaleDown,
                          child: Text(oc((c?.enPedidos ?? 0) + (c?.porCobrar ?? 0)),
                              style: const TextStyle(fontSize: 33, color: C.verde, fontWeight: FontWeight.w700, height: 1.2)),
                        ),
                      ),
                      IconButton(
                        onPressed: v.alternarComision,
                        tooltip: v.verComision ? 'Ocultar mi comisión' : 'Mostrar mi comisión',
                        style: IconButton.styleFrom(backgroundColor: const Color(0x1CFFFFFF), foregroundColor: Colors.white),
                        icon: Icon(v.verComision ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                      ),
                    ]),
                    Text('$abiertos pedido${abiertos == 1 ? '' : 's'} por concretar'),
                    const Divider(color: Color(0x24FFFFFF), height: 20),
                    Row(children: [
                      const Expanded(child: Text('Ya cobradas este mes')),
                      Text(oc(c?.ganadaMes ?? 0), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                    ]),
                  ]),
                ),
              ),
            BotonGrande('+ Levantar pedido', alTocar: () => levantarPedido(context)),
            Row(children: [
              Expanded(child: _Dato('Pedidos de hoy', '${hoy.length}')),
              const SizedBox(width: 10),
              Expanded(child: _Dato('Total de hoy', gs(hoy.fold(0, (t, p) => t + p.total)))),
            ]),
            const Text('Últimos pedidos', style: TextStyle(fontWeight: FontWeight.w700)),
            for (final p in v.pedidos.take(3)) TarjetaPedido(p, alTocar: () => verPedido(context, p)),
          ]),
        ),
      ),
    ]);
  }
}

class _Dato extends StatelessWidget {
  const _Dato(this.t, this.n);
  final String t, n;
  @override
  Widget build(BuildContext context) => Tarjeta(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t, style: tChico),
        Text(n, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
      ]));
}

void levantarPedido(BuildContext context) {
  context.read<Vendedor>().empezarSinCliente();
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ElegirCliente()));
}

void abrirProductos(BuildContext context, {bool reemplazar = false}) {
  final r = MaterialPageRoute<void>(builder: (_) => const Productos());
  reemplazar ? Navigator.of(context).pushReplacement(r) : Navigator.of(context).push(r);
}

void verPedido(BuildContext context, Pedido p) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => Detalle(pedidoId: p.id)));
