import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'marco.dart';
import 'productos.dart';

/// Revisar el pedido antes de confirmarlo (rev del prototipo).
class Revisar extends StatefulWidget {
  const Revisar({super.key});
  @override
  State<Revisar> createState() => _RevisarState();
}

class _RevisarState extends State<Revisar> {
  bool _nota = false, _enviando = false;
  final _t = TextEditingController();

  @override
  void initState() {
    super.initState();
    _t.text = context.read<Vendedor>().actual?.nota ?? '';
  }

  Future<void> _confirmar() async {
    setState(() => _enviando = true);
    final a = await context.read<Vendedor>().confirmar();
    aPedidos();
    await avisoGeneral(a.titulo, a.texto);
  }

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), b = v.actual;
    if (_enviando) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (b == null || b.items.isEmpty) {
      // se quitó todo: vuelve a cargar productos
      WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && Navigator.of(context).canPop()) Navigator.of(context).pop(); });
      return const Scaffold();
    }
    final c = v.cliente(b.clienteId);
    return Scaffold(
      body: Column(children: [
        Cabecera(c?.nombre ?? '', volver: () => Navigator.of(context).pop()),
        Expanded(
          child: Cuerpo(children: [
            Container(
              padding: const EdgeInsets.symmetric(vertical: 4),
              decoration: BoxDecoration(color: C.card, borderRadius: BorderRadius.circular(10)),
              child: Column(children: [for (final l in b.items) LineaVista(l, l.cantidad, alTocar: () => _cambiar(v, l))]),
            ),
            Row(children: [
              TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('+ Agregar productos')),
              const SizedBox(width: 20),
              if (b.nota.isEmpty && !_nota) TextButton(onPressed: () => setState(() => _nota = true), child: const Text('+ Nota')),
            ]),
            if (b.nota.isNotEmpty || _nota)
              TextField(
                controller: _t,
                autofocus: _nota && b.nota.isEmpty,
                maxLength: 120,
                decoration: const InputDecoration(hintText: 'Nota. Ej: entregar a la mañana', counterText: ''),
                onChanged: v.nota,
              ),
          ]),
        ),
        Container(
          decoration: const BoxDecoration(color: C.card, border: Border(top: BorderSide(color: C.line))),
          padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
          child: Row(children: [
            Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              const Text('Total', style: tChico),
              Text(gs(b.total), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
            ]),
            const SizedBox(width: 12),
            Expanded(
              child: FilledButton(
                onPressed: _enviando ? null : _confirmar,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                child: Text(b.pedidoId != null ? 'Guardar cambios' : 'Confirmar pedido'),
              ),
            ),
          ]),
        ),
      ]),
    );
  }

  void _cambiar(Vendedor v, Linea l) {
    final p = v.producto(l.productoId);
    if (p != null) hojaForma(context, p, l.formaId);
  }
}

/// Una línea del pedido: cantidad, producto (forma y detalle) y subtotal.
class LineaVista extends StatelessWidget {
  const LineaVista(this.l, this.q, {super.key, this.alTocar});
  final Linea l;
  final int q;
  final VoidCallback? alTocar;

  @override
  Widget build(BuildContext context) {
    final p = context.read<Vendedor>().producto(l.productoId);
    final d = [if (l.formaNombre != null) plu(l.formaNombre!, q), if (l.detalle.isNotEmpty) l.detalle].join(' · ');
    final fila = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 34),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 30, child: Text('$q', style: const TextStyle(color: C.mut, fontSize: 13))),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p?.nombre ?? 'Producto', style: const TextStyle(fontSize: 13, height: 1.3)),
              if (d.isNotEmpty) Text(d, style: const TextStyle(fontSize: 11.5, color: C.mut)),
            ]),
          ),
          Text(gs(l.precio * q), style: const TextStyle(fontSize: 13, fontFeatures: [FontFeature.tabularFigures()])),
        ]),
      ),
    );
    return alTocar == null ? fila : InkWell(onTap: alTocar, child: Semantics(button: true, label: 'Cambiar ${p?.nombre ?? ''}', child: fila));
  }
}
