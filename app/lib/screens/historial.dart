import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'inicio.dart';

/// Mis pedidos de los últimos tres meses: por mes y por día, o buscando un cliente o un número.
class Historial extends StatefulWidget {
  const Historial({super.key});
  @override
  State<Historial> createState() => _HistorialState();
}

class _HistorialState extends State<Historial> {
  final _min = soloDia(DateTime.now().subtract(const Duration(days: 92)));
  late DateTime _a = _min, _b = soloDia(DateTime.now());
  String _q = '', _mes = '', _dia = '';
  int _cuantos = 30, _meses = 4;

  Future<void> _fecha(bool desde) async {
    final d = await showDatePicker(context: context, initialDate: desde ? _a : _b, firstDate: _min, lastDate: soloDia(DateTime.now()));
    if (d != null) setState(() { if (desde) { _a = d; } else { _b = d; } _cuantos = 30; });
  }

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), f = norm(_q.trim());
    final l = v.pedidos.where((p) {
      final d = soloDia(p.levantado);
      return !d.isBefore(_a) && !d.isAfter(_b) && norm('${v.nombreCliente(p.clienteId)} ${p.numero ?? ''}').contains(f);
    }).toList();
    return Scaffold(
      body: Column(children: [
        Cabecera('Historial', volver: () => Navigator.of(context).pop()),
        Expanded(
          child: Cuerpo(children: [
            TextField(decoration: const InputDecoration(hintText: 'Cliente o número'), onChanged: (t) => setState(() { _q = t; _cuantos = 30; })),
            Row(children: [
              Expanded(child: _Fecha('Desde', _a, () => _fecha(true))),
              const SizedBox(width: 8),
              Expanded(child: _Fecha('Hasta', _b, () => _fecha(false))),
            ]),
            Container(
              decoration: BoxDecoration(color: C.card, borderRadius: BorderRadius.circular(10)),
              clipBehavior: Clip.antiAlias,
              child: l.isEmpty
                  ? const Padding(padding: EdgeInsets.fromLTRB(12, 16, 12, 16), child: Text('No hay nada con ese dato en estas fechas.', style: tMut))
                  : _q.trim().isNotEmpty || _b.difference(_a).inDays < 8 ? _porDia(l) : _porMes(l),
            ),
          ]),
        ),
      ]),
    );
  }

  Map<String, List<Pedido>> _grupos(List<Pedido> l, String Function(Pedido) k) {
    final m = <String, List<Pedido>>{};
    for (final p in l) {
      (m[k(p)] ??= []).add(p);
    }
    return m;
  }

  String _n(List<Pedido> l) => '${l.length} pedido${l.length == 1 ? '' : 's'}';
  Widget _tot(List<Pedido> l) => Text(gs(l.fold(0, (t, p) => t + p.total)), style: const TextStyle(fontWeight: FontWeight.w600));

  Widget _porDia(List<Pedido> l) {
    final g = _grupos(l.take(_cuantos).toList(), (p) => iso(p.levantado));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final e in g.entries) ...[
        Padding(padding: const EdgeInsets.fromLTRB(12, 10, 12, 4), child: Text(nombreDia(DateTime.parse(e.key)), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: C.mut))),
        for (final p in e.value) _fila(p, 12),
      ],
      if (l.length > _cuantos) Center(child: TextButton(onPressed: () => setState(() => _cuantos += 30), child: const Text('Ver más'))),
    ]);
  }

  Widget _porMes(List<Pedido> l) {
    final g = _grupos(l, (p) => iso(p.levantado).substring(0, 7)).entries.toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final e in g.take(_meses)) ...[
        _cabeza(nombreMes(DateTime.parse('${e.key}-01')), _n(e.value), _tot(e.value), abierto: _mes == e.key,
            alTocar: () => setState(() { _mes = _mes == e.key ? '' : e.key; _dia = ''; })),
        if (_mes == e.key)
          for (final d in _grupos(e.value, (p) => iso(p.levantado)).entries) ...[
            _cabeza(nombreDia(DateTime.parse(d.key)), _n(d.value), _tot(d.value), abierto: _dia == d.key, sub: true,
                alTocar: () => setState(() => _dia = _dia == d.key ? '' : d.key)),
            if (_dia == d.key) for (final p in d.value) _fila(p, 36),
          ],
      ],
      if (g.length > _meses) Center(child: TextButton(onPressed: () => setState(() => _meses += 4), child: const Text('Ver meses anteriores'))),
    ]);
  }

  Widget _cabeza(String t, String sub2, Widget tot, {required bool abierto, required VoidCallback alTocar, bool sub = false}) => Material(
        color: sub ? C.sub : C.card,
        child: InkWell(
          onTap: alTocar,
          child: Container(
            constraints: BoxConstraints(minHeight: sub ? 44 : 48),
            padding: EdgeInsets.fromLTRB(sub ? 24 : 12, 6, 12, 6),
            decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.lin2))),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(t, style: TextStyle(fontSize: sub ? 14 : 15, fontWeight: abierto ? FontWeight.w700 : FontWeight.w400)),
                  Text(sub2, style: const TextStyle(fontSize: 12.5)),
                ]),
              ),
              tot,
              const SizedBox(width: 10),
              Icon(abierto ? Icons.expand_less : Icons.expand_more, color: C.mu2, size: 20),
            ]),
          ),
        ),
      );

  Widget _fila(Pedido p, double izq) {
    final v = context.read<Vendedor>();
    final (t, k) = estadoDe(p, conError: v.conError(p.id));
    return InkWell(
      onTap: () => verPedido(context, p),
      child: Container(
        constraints: const BoxConstraints(minHeight: 44),
        padding: EdgeInsets.fromLTRB(izq, 6, 12, 6),
        decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.lin2))),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(v.nombreCliente(p.clienteId), style: const TextStyle(fontSize: 13.5)),
              Text(p.numero == null ? 'Sin número todavía' : 'N° ${p.numero}', style: const TextStyle(fontSize: 12.5)),
            ]),
          ),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(gs(p.total), style: const TextStyle(fontSize: 13.5)),
            const SizedBox(height: 2),
            Etiqueta(t, k),
          ]),
        ]),
      ),
    );
  }
}

class _Fecha extends StatelessWidget {
  const _Fecha(this.t, this.d, this.alTocar);
  final String t;
  final DateTime d;
  final VoidCallback alTocar;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t, style: tChico),
        const SizedBox(height: 3),
        OutlinedButton(
          onPressed: alTocar,
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(40), side: const BorderSide(color: C.bor), alignment: Alignment.centerLeft),
          child: Text(fechaCorta(d)),
        ),
      ]);
}
