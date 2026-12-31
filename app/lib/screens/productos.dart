import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';
import '../widgets/comunes.dart';
import 'marco.dart';
import 'revisar.dart';

/// Cargar productos al pedido (pro del prototipo).
class Productos extends StatefulWidget {
  const Productos({super.key});
  @override
  State<Productos> createState() => _ProductosState();
}

class _ProductosState extends State<Productos> {
  String _q = '', _cat = '';
  final _bus = TextEditingController();

  void _salir() {
    context.read<Vendedor>().dejar();
    aPedidos(context);
  }

  /// Lo que coincide: primero el código exacto, después lo que empieza igual; lo agotado al final.
  List<Producto> _lista(Vendedor v) {
    final f = norm(_q.trim());
    if (f.isEmpty) return v.productos.where((p) => _cat.isEmpty || p.categoria == _cat).take(60).toList();
    final w = f.split(RegExp(r'\s+'));
    int pt(Producto p) {
      if (norm(p.codigo) == f) return 0;
      return (p.libre < 1 ? 10 : 0) + (norm(p.nombre).startsWith(f) || norm(p.codigo).startsWith(f) ? 1 : 2);
    }
    final l = v.productos.where((p) {
      final t = norm('${p.codigo} ${p.nombre} ${p.categoria} ${p.formas.map((x) => x.nombre).join(' ')}');
      return w.every(t.contains);
    }).toList()
      ..sort((a, b) => pt(a) - pt(b));
    return l.take(60).toList();
  }

  @override
  void dispose() {
    _bus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), b = v.actual;
    if (b == null) return const Scaffold();
    final c = v.cliente(b.clienteId), u = v.ultimoDe(b.clienteId, b.pedidoId), l = _lista(v), n = b.items.length;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (hecho, _) { if (!hecho) _salir(); },
      child: Scaffold(
        body: Column(children: [
          Cabecera(c?.nombre ?? '', sub: b.pedidoId != null ? 'Editando el pedido N° ${b.numero ?? ''}' : 'Pedido nuevo', volver: _salir),
          Expanded(
            child: ListView(padding: const EdgeInsets.fromLTRB(14, 12, 14, 18), children: [
              TextField(controller: _bus, decoration: const InputDecoration(hintText: 'Buscar producto o código'), onChanged: (t) => setState(() => _q = t)),
              if (u != null && b.items.isEmpty)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(onPressed: () => v.repetir(u), child: Text('Repetir su último pedido (${u.items.length} producto${u.items.length == 1 ? '' : 's'})')),
                ),
              const SizedBox(height: 6),
              SizedBox(
                height: 36,
                child: ListView(scrollDirection: Axis.horizontal, children: [
                  for (final x in ['', ...v.categorias])
                    Padding(
                      padding: const EdgeInsets.only(right: 2),
                      child: TextButton(
                        onPressed: () => setState(() { _cat = x; _q = ''; _bus.clear(); }),
                        style: TextButton.styleFrom(
                          backgroundColor: _cat == x ? C.pan : null,
                          foregroundColor: _cat == x ? Colors.white : C.ink,
                          padding: const EdgeInsets.symmetric(horizontal: 11),
                          shape: const StadiumBorder(),
                          textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
                        ),
                        child: Text(x.isEmpty ? 'Todos' : x),
                      ),
                    ),
                ]),
              ),
              const SizedBox(height: 10),
              Container(
                decoration: BoxDecoration(color: C.card, border: Border.all(color: C.line), borderRadius: BorderRadius.circular(12)),
                clipBehavior: Clip.antiAlias,
                child: l.isEmpty
                    ? const Padding(padding: EdgeInsets.all(12), child: Text('No hay productos con ese nombre.', style: tMut))
                    : Column(children: [for (var i = 0; i < l.length; i++) _Fila(l[i], primero: i == 0)]),
              ),
            ]),
          ),
          Container(
            decoration: const BoxDecoration(color: C.card, border: Border(top: BorderSide(color: C.line))),
            padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
            child: Row(children: [
              Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text('$n producto${n == 1 ? '' : 's'}', style: tChico),
                Text(gs(b.total), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
              ]),
              const SizedBox(width: 12),
              Expanded(
                child: FilledButton(
                  onPressed: n == 0 ? null : () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const Revisar())),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                  child: const Text('Ver pedido'),
                ),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _Fila extends StatelessWidget {
  const _Fila(this.p, {required this.primero});
  final Producto p;
  final bool primero;

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), lineas = v.actual!.items.where((x) => x.productoId == p.id).toList();
    final x = lineas.firstOrNull, unidades = lineas.fold(0, (t, l) => t + l.cantidad * l.unidades), conFormas = p.formas.isNotEmpty;
    return Container(
      decoration: BoxDecoration(border: primero ? null : const Border(top: BorderSide(color: C.lin2))),
      padding: const EdgeInsets.only(left: 10, right: 2),
      child: Column(children: [
        Row(children: [
          Container(width: 30, height: 30, decoration: BoxDecoration(color: C.sub, borderRadius: BorderRadius.circular(6)),
              child: const Icon(Icons.inventory_2_outlined, size: 18, color: C.mu2)),
          const SizedBox(width: 9),
          Expanded(
            child: InkWell(
              onTap: () => hojaForma(context, p, x?.formaId ?? (conFormas && x == null ? p.formas.first.id : null)),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(p.nombre, maxLines: 1, overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 14, fontWeight: x != null ? FontWeight.w600 : FontWeight.w400)),
                    Text.rich(
                      TextSpan(style: const TextStyle(fontSize: 12.5, color: C.mut), children: [
                        if (p.libre < 1) const TextSpan(text: 'Sin stock · ', style: TextStyle(color: C.neg))
                        else if (unidades > p.libre) TextSpan(text: 'Hay ${p.libre} · ', style: const TextStyle(color: C.neg)),
                        TextSpan(text: gs(p.precio)),
                        if (x != null && !conFormas) TextSpan(text: ' · ${x.detalle.isNotEmpty ? x.detalle : '+ Detalle'}', style: const TextStyle(color: C.lnk)),
                      ]),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ]),
                ),
              ),
            ),
          ),
          if (x != null && !conFormas)
            Pasos(cantidad: x.cantidad, nombre: p.nombre, alCambiar: (q) => v.poner(p, null, q))
          else
            IconButton(
              tooltip: 'Agregar ${p.nombre}',
              onPressed: conFormas ? () => hojaForma(context, p, p.formas.first.id) : () => v.poner(p, null, 1),
              icon: const Icon(Icons.add, color: C.lnk),
            ),
        ]),
        if (conFormas)
          for (final l in lineas)
            InkWell(
              onTap: () => hojaForma(context, p, l.formaId),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(39, 2, 12, 6),
                child: Row(children: [
                  Expanded(
                    child: Text.rich(
                      TextSpan(children: [
                        TextSpan(text: '${l.cantidad} ${plu(l.formaNombre ?? p.unidad, l.cantidad)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                        if (l.detalle.isNotEmpty) TextSpan(text: ' · ${l.detalle}'),
                      ]),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13, color: C.lnk),
                    ),
                  ),
                  Text(gs(l.precio * l.cantidad), style: const TextStyle(fontSize: 13, color: C.lnk, fontWeight: FontWeight.w700)),
                ]),
              ),
            ),
      ]),
    );
  }
}

/// − cantidad + (la cantidad también se escribe).
class Pasos extends StatefulWidget {
  const Pasos({super.key, required this.cantidad, required this.nombre, required this.alCambiar, this.grande = false});
  final int cantidad;
  final String nombre;
  final void Function(int) alCambiar;
  final bool grande;
  @override
  State<Pasos> createState() => _PasosState();
}

class _PasosState extends State<Pasos> {
  late final _t = TextEditingController(text: '${widget.cantidad}');

  @override
  void didUpdateWidget(Pasos old) {
    super.didUpdateWidget(old);
    if (int.tryParse(_t.text) != widget.cantidad) _t.text = '${widget.cantidad}';
  }

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final w = widget.grande ? 44.0 : 36.0;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      SizedBox(width: w, child: IconButton(tooltip: 'Restar uno', onPressed: () => widget.alCambiar(widget.cantidad - 1), icon: const Icon(Icons.remove, color: C.lnk))),
      SizedBox(
        width: widget.grande ? 64 : 40,
        height: widget.grande ? 44 : 30,
        child: Semantics(
          label: 'Cantidad de ${widget.nombre}',
          child: TextField(
            controller: _t,
            keyboardType: TextInputType.number,
            textAlign: TextAlign.center,
            textAlignVertical: TextAlignVertical.center,
            expands: true,
            maxLines: null,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
            decoration: InputDecoration(
              contentPadding: EdgeInsets.zero,
              fillColor: widget.grande ? C.card : C.tint,
              border: widget.grande ? null : const OutlineInputBorder(borderSide: BorderSide.none, borderRadius: BorderRadius.all(Radius.circular(7))),
              enabledBorder: widget.grande ? null : const OutlineInputBorder(borderSide: BorderSide.none, borderRadius: BorderRadius.all(Radius.circular(7))),
            ),
            onChanged: (t) {
              final q = int.tryParse(t.replaceAll(RegExp(r'\D'), ''));
              if (q != null) widget.alCambiar(q.clamp(widget.grande ? 1 : 0, 9999));
            },
          ),
        ),
      ),
      SizedBox(width: w, child: IconButton(tooltip: 'Sumar uno', onPressed: () => widget.alCambiar(widget.cantidad + 1), icon: const Icon(Icons.add, color: C.lnk))),
    ]);
  }
}

/// La hoja de un producto: forma (unidad, caja, docena…), cantidad y detalle.
Future<void> hojaForma(BuildContext context, Producto p, int? formaId) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: C.card,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(14))),
      builder: (_) => ChangeNotifierProvider.value(value: context.read<Vendedor>(), child: _Hoja(p, formaId)),
    );

class _Hoja extends StatefulWidget {
  const _Hoja(this.p, this.formaId);
  final Producto p;
  final int? formaId;
  @override
  State<_Hoja> createState() => _HojaState();
}

const _estiloForma = ButtonStyle(minimumSize: WidgetStatePropertyAll(Size.fromHeight(54)), padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 6)));
Widget _textoForma(String t, int pr) => Text('${may(t)}\n${gs(pr)}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 14));

class _HojaState extends State<_Hoja> {
  late int? _f = widget.formaId;
  late int _q;
  late final _det = TextEditingController();
  bool _habia = false;

  @override
  void initState() {
    super.initState();
    _tomar();
  }

  void _tomar() {
    final l = context.read<Vendedor>().lineaDe(widget.p.id, _f);
    _habia = l != null;
    _q = l?.cantidad ?? 1;
    _det.text = l?.detalle ?? '';
  }

  @override
  void dispose() {
    _det.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.p, f = p.forma(_f), u = f?.unidades ?? 1, precio = f?.precio ?? p.precio, hay = p.libre ~/ u, nombreF = f?.nombre ?? p.unidad;
    final formas = [(null, p.unidad, p.precio), for (final x in p.formas) (x.id, '${x.nombre} de ${x.unidades}', x.precio)];
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 18, 18, 18 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(p.nombre, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
        Text('Hay ${p.libre} ${plu(p.unidad, p.libre)}', style: const TextStyle(color: C.mut, fontSize: 14)),
        if (formas.length > 1) ...[
          const SizedBox(height: 10),
          Row(children: [
            for (final (id, t, pr) in formas)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: Semantics(
                    selected: id == _f,
                    child: id == _f
                        ? FilledButton(onPressed: () {}, style: _estiloForma, child: _textoForma(t, pr))
                        : OutlinedButton(onPressed: () => setState(() { _f = id; _tomar(); }), style: _estiloForma, child: _textoForma(t, pr)),
                  ),
                ),
              ),
          ]),
        ],
        const SizedBox(height: 12),
        Row(children: [
          Pasos(cantidad: _q, nombre: p.nombre, grande: true, alCambiar: (q) => setState(() => _q = q.clamp(1, 9999))),
          const Spacer(),
          Text('${gs(precio * _q)} Gs.', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
        ]),
        SizedBox(
          height: 22,
          child: _q > hay ? Text('Hay $hay ${plu(nombreF, hay)}: puede ir incompleto', style: const TextStyle(color: C.neg, fontSize: 13)) : null,
        ),
        const Padding(padding: EdgeInsets.only(bottom: 4), child: Text('Detalle (opcional)', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: C.mut))),
        TextField(controller: _det, maxLength: 100, decoration: const InputDecoration(hintText: 'Ej: 6 del 35, 6 del 36 · colores', counterText: '')),
        const SizedBox(height: 14),
        Row(children: [
          if (_habia)
            TextButton(
              onPressed: () { context.read<Vendedor>().poner(p, _f, 0); Navigator.pop(context); },
              style: TextButton.styleFrom(foregroundColor: C.neg, minimumSize: const Size(0, 44), textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
              child: const Text('Quitar'),
            ),
          const Spacer(),
          OutlinedButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
          const SizedBox(width: 8),
          FilledButton(
            onPressed: () { context.read<Vendedor>().poner(p, _f, _q, detalle: _det.text.trim()); Navigator.pop(context); },
            child: const Text('Listo'),
          ),
        ]),
      ]),
    );
  }
}
