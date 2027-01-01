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
  void _salir() {
    context.read<Vendedor>().dejar();
    aPedidos(context);
  }

  Producto? _producto(Vendedor v, int id) => v.productos.where((p) => p.id == id).firstOrNull;

  /// Como en AM: se abre el buscador y queda abierto mientras se agregan productos.
  Future<void> _agregar() async {
    await hoja<void>(context, conTeclado: true, builder: (_) => const _Buscador());
  }

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), b = v.actual;
    if (b == null) return const Scaffold();
    final c = v.cliente(b.clienteId), u = v.ultimoDe(b.clienteId, b.pedidoId), n = b.items.length;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (hecho, _) { if (!hecho) _salir(); },
      child: Scaffold(
        body: Column(children: [
          Cabecera(c?.nombre ?? '', sub: b.pedidoId != null ? 'Editando el pedido N° ${b.numero ?? ''}' : 'Pedido nuevo', volver: _salir),
          Expanded(
            child: ListView(padding: const EdgeInsets.fromLTRB(14, 8, 14, 18), children: [
              if (u != null && b.items.isEmpty)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(onPressed: () => v.repetir(u), child: Text('Repetir su último pedido (${u.items.length} producto${u.items.length == 1 ? '' : 's'})')),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(2, 6, 0, 6),
                child: Row(children: [
                  Expanded(child: Text('Productos ($n)', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
                  TextButton.icon(onPressed: _agregar, icon: const Icon(Icons.add), label: const Text('Agregar')),
                ]),
              ),
              Material(
                color: C.card,
                shape: RoundedRectangleBorder(side: const BorderSide(color: C.line), borderRadius: BorderRadius.circular(12)),
                clipBehavior: Clip.antiAlias,
                child: n == 0
                    ? InkWell(
                        onTap: _agregar,
                        child: const Padding(
                          padding: EdgeInsets.all(22),
                          child: Column(children: [
                            Icon(Icons.add_shopping_cart, size: 36, color: C.mu2),
                            SizedBox(height: 8),
                            Text('Tocá para agregar el primer producto', style: tMut),
                          ]),
                        ),
                      )
                    : Column(children: [
                        for (var i = 0; i < n; i++) ...[
                          if (i > 0) const Divider(height: 1, color: C.lin2),
                          _FilaLinea(
                            l: b.items[i],
                            p: _producto(v, b.items[i].productoId),
                            alTocar: () { final p = _producto(v, b.items[i].productoId); if (p != null) hojaForma(context, p, b.items[i].formaId); },
                            alQuitar: () { final p = _producto(v, b.items[i].productoId); if (p != null) v.poner(p, b.items[i].formaId, 0); },
                          ),
                        ],
                      ]),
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

/// Una línea ya cargada: se toca para cambiarla y se quita con el tacho.
class _FilaLinea extends StatelessWidget {
  const _FilaLinea({required this.l, required this.p, required this.alTocar, required this.alQuitar});
  final Linea l;
  final Producto? p;
  final VoidCallback alTocar, alQuitar;

  @override
  Widget build(BuildContext context) {
    final unidad = l.formaNombre ?? p?.unidad ?? 'unidad';
    return ListTile(
      onTap: alTocar,
      contentPadding: const EdgeInsets.only(left: 14, right: 4),
      title: Text(p?.nombre ?? 'Producto', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
      subtitle: Text('${l.cantidad} ${plu(unidad, l.cantidad)} × ${gs(l.precio)}${l.detalle.isEmpty ? '' : '\nDetalle: ${l.detalle}'}', style: tChico),
      trailing: Row(mainAxisSize: MainAxisSize.min, children: [
        Text(gs(l.precio * l.cantidad), style: const TextStyle(fontWeight: FontWeight.w800)),
        IconButton(tooltip: 'Quitar', icon: const Icon(Icons.delete_outline, color: C.red), onPressed: alQuitar),
      ]),
    );
  }
}

/// Buscar un producto por código o primeras letras, o bajar la lista y filtrar por categoría (como en AM).
class _Buscador extends StatefulWidget {
  const _Buscador();
  @override
  State<_Buscador> createState() => _BuscadorState();
}

class _BuscadorState extends State<_Buscador> {
  String _q = '';
  String? _cat;
  final _bus = TextEditingController();

  @override
  void dispose() {
    _bus.dispose();
    super.dispose();
  }

  /// La hoja del producto se abre encima; al volver, el panel sigue abierto y la búsqueda queda limpia para el próximo.
  Future<void> _elegir(Producto p) async {
    final l = context.read<Vendedor>().actual?.items.where((x) => x.productoId == p.id).firstOrNull;
    await hojaForma(context, p, l?.formaId ?? (p.formas.isNotEmpty && l == null ? p.formas.first.id : null));
    if (mounted && _q.isNotEmpty) setState(() { _q = ''; _bus.clear(); });
  }

  /// Primero el código exacto, después lo que empieza igual; lo agotado al final.
  List<Producto> _lista(Vendedor v) {
    final f = norm(_q.trim()), w = f.split(RegExp(r'\s+'));
    int pt(Producto p) {
      if (f.isEmpty) return p.libre < 1 ? 10 : 0;
      if (norm(p.codigo) == f) return 0;
      return (p.libre < 1 ? 10 : 0) + (norm(p.nombre).startsWith(f) || norm(p.codigo).startsWith(f) ? 1 : 2);
    }
    final l = v.productos.where((p) {
      if (_cat != null && p.categoria != _cat) return false;
      if (f.isEmpty) return true;
      final t = norm('${p.codigo} ${p.nombre} ${p.categoria} ${p.formas.map((x) => x.nombre).join(' ')}');
      return w.every(t.contains);
    }).toList()
      ..sort((a, b) => pt(a) - pt(b));
    return l;
  }

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), l = _lista(v);
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * .85,
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: Column(children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Align(alignment: Alignment.centerLeft, child: Text('Agregar producto', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700))),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: TextField(
              controller: _bus,
              autofocus: true,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search, color: C.mu2),
                hintText: 'Código o primeras letras',
                suffixIcon: _q.isEmpty ? null : IconButton(tooltip: 'Borrar la búsqueda', icon: const Icon(Icons.close, color: C.mu2), onPressed: () => setState(() { _q = ''; _bus.clear(); })),
              ),
              onChanged: (t) => setState(() => _q = t),
            ),
          ),
          if (v.categorias.length > 1)
            SizedBox(
              height: 48,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                children: [
                  for (final x in [null, ...v.categorias])
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(label: Text(x ?? 'Todas'), selected: _cat == x, onSelected: (_) => setState(() => _cat = x)),
                    ),
                ],
              ),
            ),
          const SizedBox(height: 8),
          Expanded(
            child: l.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text('No hay productos con "${_q.trim()}"${_cat == null ? '' : ' en $_cat'}', textAlign: TextAlign.center, style: tMut),
                    ),
                  )
                : ListView.separated(
                    itemCount: l.length,
                    separatorBuilder: (_, _) => const Divider(height: 1, indent: 16, endIndent: 16, color: C.lin2),
                    itemBuilder: (_, i) {
                      final p = l[i], mias = v.actual?.items.where((x) => x.productoId == p.id).toList() ?? const <Linea>[], ya = mias.isNotEmpty;
                      return ListTile(
                        title: Text(p.nombre, style: TextStyle(fontWeight: ya ? FontWeight.w700 : FontWeight.w400)),
                        subtitle: Text([
                          'Cód. ${p.codigo}',
                          gs(p.precio),
                          for (final f in p.formas) '${may(f.nombre)} ${gs(f.precio)}',
                          if (ya) 'En el pedido: ${mias.map((x) => '${x.cantidad} ${plu(x.formaNombre ?? p.unidad, x.cantidad)}').join(' + ')}',
                        ].join(' · '), style: tChico),
                        trailing: _Stock(p.libre, p.unidad),
                        onTap: () => _elegir(p),
                      );
                    },
                  ),
          ),
          Container(
            decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
            child: Row(children: [
              Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text('${v.actual?.items.length ?? 0} producto${v.actual?.items.length == 1 ? '' : 's'}', style: tChico),
                Text(gs(v.actual?.total ?? 0), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
              ]),
              const SizedBox(width: 12),
              Expanded(
                child: FilledButton(
                  onPressed: () => Navigator.pop(context),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                  child: const Text('Listo'),
                ),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Cuánto hay (verde), poco (ámbar) o nada (rojo).
class _Stock extends StatelessWidget {
  const _Stock(this.libre, this.unidad);
  final int libre;
  final String unidad;
  @override
  Widget build(BuildContext context) {
    final (fondo, texto) = libre < 1 ? (const Color(0xFFFDECEC), C.neg) : libre < 10 ? (const Color(0xFFFFF4E0), const Color(0xFF8A5A00)) : (const Color(0xFFE7F5EC), C.pos);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(color: fondo, borderRadius: BorderRadius.circular(99)),
      child: Text(libre < 1 ? 'Sin stock' : '$libre ${plu(unidad, libre)}', style: TextStyle(color: texto, fontSize: 12.5, fontWeight: FontWeight.w600)),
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
Future<void> hojaForma(BuildContext context, Producto p, int? formaId) => hoja<void>(
      context,
      conTeclado: true,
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
      padding: EdgeInsets.fromLTRB(18, 0, 18, 18 + MediaQuery.viewInsetsOf(context).bottom),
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
