import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../providers/vendedor.dart';
import '../utils/errores.dart';

/// Entrada del vendedor: usuario (o correo) y contraseña.
class Ingreso extends StatefulWidget {
  const Ingreso({super.key});
  @override
  State<Ingreso> createState() => _IngresoState();
}

class _IngresoState extends State<Ingreso> {
  final _us = TextEditingController(), _co = TextEditingController();
  String _error = '';
  bool _entrando = false, _ver = false;

  Future<void> _entrar() async {
    if (_us.text.trim().isEmpty || _co.text.isEmpty) return setState(() => _error = 'Escribí tu usuario y tu contraseña.');
    setState(() { _entrando = true; _error = ''; });
    try {
      await context.read<Vendedor>().entrar(_us.text, _co.text);
    } catch (e) {
      if (mounted) setState(() { _error = mensaje(e); _entrando = false; });
    }
  }

  @override
  void dispose() {
    _us.dispose();
    _co.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: C.pan,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 400),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  const Text.rich(TextSpan(children: [
                    TextSpan(text: 'CyS', style: TextStyle(fontSize: 34, fontWeight: FontWeight.w800, color: Colors.white)),
                    TextSpan(text: '  Distribuidora', style: TextStyle(fontSize: 16, color: C.comTexto)),
                  ])),
                  const SizedBox(height: 6),
                  const Text('App del vendedor', style: TextStyle(color: C.navTexto, fontSize: 15)),
                  const SizedBox(height: 28),
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(color: C.card, borderRadius: BorderRadius.circular(14)),
                    child: AutofillGroup(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        const Text('Usuario o correo', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: C.mut)),
                        const SizedBox(height: 5),
                        TextField(controller: _us, autocorrect: false, textInputAction: TextInputAction.next, autofillHints: const [AutofillHints.username]),
                        const SizedBox(height: 12),
                        const Text('Contraseña', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: C.mut)),
                        const SizedBox(height: 5),
                        TextField(
                          controller: _co,
                          obscureText: !_ver,
                          autofillHints: const [AutofillHints.password],
                          onSubmitted: (_) => _entrar(),
                          decoration: InputDecoration(suffixIcon: IconButton(
                            tooltip: _ver ? 'Ocultar contraseña' : 'Mostrar contraseña',
                            onPressed: () => setState(() => _ver = !_ver),
                            icon: Icon(_ver ? Icons.visibility_off_outlined : Icons.visibility_outlined))),
                        ),
                        if (_error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error, style: const TextStyle(color: C.neg))),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed: _entrando ? null : _entrar,
                          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                          child: Text(_entrando ? 'Entrando…' : 'Entrar'),
                        ),
                      ]),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text('Datos de prueba: marcos / prueba', textAlign: TextAlign.center, style: TextStyle(color: C.navTexto, fontSize: 13)),
                ]),
              ),
            ),
          ),
        ),
      );
}
