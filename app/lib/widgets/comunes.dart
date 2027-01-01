import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/formato.dart';

/// Barra de arriba de cada pantalla (.tt2), con flecha para volver si hace falta.
class Cabecera extends StatelessWidget {
  const Cabecera(this.titulo, {super.key, this.sub, this.volver});
  final String titulo;
  final String? sub;
  final VoidCallback? volver;

  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(color: C.card, border: Border(bottom: BorderSide(color: C.line))),
        padding: EdgeInsets.fromLTRB(volver == null ? 16 : 6, 14 + MediaQuery.paddingOf(context).top, 16, 10),
        child: Row(children: [
          if (volver != null) IconButton(onPressed: volver, tooltip: 'Volver', icon: const Icon(Icons.chevron_left, size: 28)),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(titulo, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, height: 1.2)),
              if (sub != null) Text(sub!, style: const TextStyle(fontSize: 14)),
            ]),
          ),
        ]),
      );
}

/// Lista con el espacio del prototipo (.tb).
class Cuerpo extends StatelessWidget {
  const Cuerpo({super.key, required this.children, this.controller});
  final List<Widget> children;
  final ScrollController? controller;

  @override
  Widget build(BuildContext context) => ListView(
        controller: controller,
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 18),
        children: [for (final w in children) Padding(padding: const EdgeInsets.only(bottom: 10), child: w)],
      );
}

class Tarjeta extends StatelessWidget {
  const Tarjeta({super.key, required this.child, this.padding = const EdgeInsets.all(14), this.color = C.card, this.borde = C.line});
  final Widget child;
  final EdgeInsets padding;
  final Color color;
  final Color borde;

  @override
  Widget build(BuildContext context) => Container(
      padding: padding,
      decoration: BoxDecoration(color: color, border: Border.all(color: borde), borderRadius: BorderRadius.circular(10)),
      child: child);
}

class Etiqueta extends StatelessWidget {
  const Etiqueta(this.texto, this.tono, {super.key});
  final String texto;
  final int tono;

  @override
  Widget build(BuildContext context) {
    final (fondo, letra) = C.etiquetas[tono];
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: fondo, borderRadius: BorderRadius.circular(99)),
      child: Text(texto, style: TextStyle(color: letra, fontSize: 13, fontWeight: FontWeight.w700)),
    );
  }
}

/// Botón grande (.big): azul o con borde.
class BotonGrande extends StatelessWidget {
  const BotonGrande(this.texto, {super.key, required this.alTocar, this.lleno = true});
  final String texto;
  final VoidCallback? alTocar;
  final bool lleno;

  @override
  Widget build(BuildContext context) {
    const t = TextStyle(fontSize: 17, fontWeight: FontWeight.w600);
    const m = Size.fromHeight(56);
    return lleno
        ? FilledButton(onPressed: alTocar, style: FilledButton.styleFrom(minimumSize: m, textStyle: t), child: Text(texto))
        : OutlinedButton(onPressed: alTocar, style: OutlinedButton.styleFrom(minimumSize: m, textStyle: t), child: Text(texto));
  }
}

/// Estado del pedido para el vendedor (estV del prototipo).
(String, int) estadoDe(Pedido p, {bool conError = false}) {
  if (p.sinEnviar) return conError ? ('No se envió', 4) : ('Sin enviar', 3);
  if (p.devuelto || (p.factura != null && p.total == 0)) return ('Devuelto', 4);
  if (p.cobrado) return ('Cobrado', 2);
  if (p.factura != null) return ('Facturado', 2);
  if (p.estado == EstadoPedido.noCumplido) return ('No cumplido', 4);
  return ('Enviado', 1);
}

class TarjetaPedido extends StatelessWidget {
  const TarjetaPedido(this.p, {super.key, required this.alTocar});
  final Pedido p;
  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), n = p.items.length;
    final (t, k) = estadoDe(p, conError: v.conError(p.id));
    return Material(
      color: C.card,
      shape: RoundedRectangleBorder(side: const BorderSide(color: C.line), borderRadius: BorderRadius.circular(10)),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: alTocar,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Column(children: [
            Row(children: [
              Expanded(child: Text(v.nombreCliente(p.clienteId), style: const TextStyle(fontWeight: FontWeight.w700))),
              Text(gs(p.total), style: const TextStyle(fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()])),
            ]),
            const SizedBox(height: 2),
            Row(children: [
              Expanded(child: Text('${p.numero == null ? '' : 'N° ${p.numero} · '}${hora(p.levantado)} · $n producto${n == 1 ? '' : 's'}', style: tMut)),
              Etiqueta(t, k),
            ]),
          ]),
        ),
      ),
    );
  }
}

/// Botón amarillo para enviar lo que quedó en el teléfono, o el aviso de que no hay señal.
class EstadoSenal extends StatelessWidget {
  const EstadoSenal({super.key});

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>(), n = v.pendientes;
    if (n == 0) return v.haysenal ? const SizedBox.shrink() : const Text('Sin señal. Podés seguir levantando pedidos.', style: TextStyle(color: C.mut, fontSize: 14));
    return Material(
      color: C.ambar,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: v.sincronizando
            ? null
            : () {
                if (!v.haysenal) {
                  aviso(context, 'Todavía no hay señal', 'Tus pedidos están guardados en el teléfono. Se envían solos cuando vuelva.');
                } else {
                  v.refrescar();
                }
              },
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            v.sincronizando
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF2B1A00)))
                : const Icon(Icons.sync, color: Color(0xFF2B1A00)),
            const SizedBox(width: 10),
            Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(v.sincronizando ? 'Sincronizando…' : 'Sincronizar',
                  style: const TextStyle(color: Color(0xFF2B1A00), fontWeight: FontWeight.w700, fontSize: 16)),
              Text('$n sin enviar', style: const TextStyle(color: Color(0xFF4A3000), fontWeight: FontWeight.w500, fontSize: 13)),
            ]),
          ]),
        ),
      ),
    );
  }
}

/// Pedidos sin terminar (.bor): borrar o continuar.
class Borradores extends StatelessWidget {
  const Borradores({super.key, required this.alContinuar});
  final VoidCallback alContinuar;

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>();
    return Column(children: [
      for (var i = 0; i < v.borradores.length; i++)
        Padding(
          padding: EdgeInsets.only(bottom: i < v.borradores.length - 1 ? 10 : 0),
          child: Tarjeta(
            color: C.borradorFondo,
            borde: C.borradorBorde,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(v.borradores[i].pedidoId != null ? 'Cambios sin terminar · N° ${v.borradores[i].numero ?? ''}' : 'Pedido sin terminar', style: tChico),
              Text(v.nombreCliente(v.borradores[i].clienteId), style: const TextStyle(fontWeight: FontWeight.w700)),
              Text('${v.borradores[i].items.length} producto${v.borradores[i].items.length == 1 ? '' : 's'} · ${gs(v.borradores[i].total)} Gs.', style: tChico),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: OutlinedButton(onPressed: () => _borrar(context, i), child: const Text('Borrar'))),
                const SizedBox(width: 10),
                Expanded(child: FilledButton(onPressed: () { v.continuar(i); alContinuar(); }, child: const Text('Continuar'))),
              ]),
            ]),
          ),
        ),
    ]);
  }

  Future<void> _borrar(BuildContext context, int i) async {
    final v = context.read<Vendedor>();
    final si = await confirmar(context, '¿Borrar este pedido?', 'Se borra lo que cargaste para ${v.nombreCliente(v.borradores[i].clienteId)}.',
        no: 'Volver', si: 'Borrar', peligro: true);
    if (si) v.borrarBorrador(i);
  }
}

/// Bottom sheet: todas las ventanas de la app suben desde abajo (con la manija para bajarlas).
Future<T?> hoja<T>(BuildContext context, {required WidgetBuilder builder, bool conTeclado = false}) => showModalBottomSheet<T>(
      context: context,
      isScrollControlled: conTeclado,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: C.card,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
      builder: builder,
    );

/// Título y texto de una hoja, con sus botones abajo a todo el ancho.
class _Mensaje extends StatelessWidget {
  const _Mensaje(this.titulo, this.texto, this.botones);
  final String titulo, texto;
  final List<Widget> botones;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(titulo, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Text(texto, style: const TextStyle(fontSize: 15.5, height: 1.35)),
          const SizedBox(height: 20),
          Row(children: [for (final (i, b) in botones.indexed) ...[if (i > 0) const SizedBox(width: 10), Expanded(child: b)]]),
        ]),
      );
}

const _alto = ButtonStyle(minimumSize: WidgetStatePropertyAll(Size.fromHeight(50)));

Future<void> aviso(BuildContext context, String titulo, String texto) => hoja<void>(
      context,
      builder: (c) => _Mensaje(titulo, texto, [FilledButton(style: _alto, autofocus: true, onPressed: () => Navigator.pop(c), child: const Text('Entendido'))]),
    );

Future<bool> confirmar(BuildContext context, String titulo, String texto, {required String no, required String si, bool peligro = false}) async =>
    await hoja<bool>(
      context,
      builder: (c) => _Mensaje(titulo, texto, [
        OutlinedButton(style: _alto, onPressed: () => Navigator.pop(c, false), child: Text(no)),
        FilledButton(
            style: peligro ? _alto.merge(FilledButton.styleFrom(backgroundColor: C.red)) : _alto,
            onPressed: () => Navigator.pop(c, true),
            child: Text(si)),
      ]),
    ) ??
    false;
