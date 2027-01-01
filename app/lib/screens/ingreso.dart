import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../config/tema.dart';
import '../models/modelos.dart';
import '../providers/vendedor.dart';
import '../utils/errores.dart';

/// Entrada del vendedor, como el ingreso de la web: arriba el camión de reparto con íconos que flotan,
/// abajo usuario y contraseña, y "¿Olvidaste tu contraseña?".
class Ingreso extends StatefulWidget {
  const Ingreso({super.key});
  @override
  State<Ingreso> createState() => _IngresoState();
}

class _IngresoState extends State<Ingreso> {
  bool _olvido = false;
  String _usuario = '';

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: C.pan,
        resizeToAvoidBottomInset: true,
        body: LayoutBuilder(builder: (context, box) {
          final alto = (box.maxHeight * 0.42).clamp(230.0, 380.0);
          return SingleChildScrollView(
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: box.maxHeight),
              child: IntrinsicHeight(
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  SizedBox(height: alto, child: const _Marca()),
                  Expanded(
                    child: Container(
                      decoration: const BoxDecoration(color: C.card, borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
                      padding: EdgeInsets.fromLTRB(24, 26, 24, 20 + MediaQuery.paddingOf(context).bottom),
                      child: Align(
                        alignment: Alignment.topCenter,
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 420),
                          child: AnimatedSwitcher(
                            duration: const Duration(milliseconds: 220),
                            child: _olvido
                                ? _Olvido(key: const ValueKey('o'), volver: (u) => setState(() { _olvido = false; if (u != null) _usuario = u; }))
                                : _Entrar(key: ValueKey('e$_usuario'), usuario: _usuario, olvide: () => setState(() => _olvido = true)),
                          ),
                        ),
                      ),
                    ),
                  ),
                ]),
              ),
            ),
          );
        }),
      );
}

/// Campo con ícono adelante, como .ing-campo de la web.
InputDecoration _campo(IconData icono, {Widget? sufijo}) => InputDecoration(
      prefixIcon: Icon(icono, size: 21, color: C.mu2),
      suffixIcon: sufijo,
      contentPadding: const EdgeInsets.symmetric(vertical: 15),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: C.bor)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: C.bor)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFF7F97CC), width: 2)),
    );
const _etiqueta = TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: C.ink);
const _titulo = TextStyle(fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: -0.5, color: C.ink);

class _Boton extends StatelessWidget {
  const _Boton({required this.texto, required this.cargando, required this.textoCargando, required this.al});
  final String texto, textoCargando;
  final bool cargando;
  final VoidCallback al;
  @override
  Widget build(BuildContext context) => FilledButton(
        onPressed: cargando ? null : al,
        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), disabledBackgroundColor: C.blue.withValues(alpha: .75),
            disabledForegroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        child: cargando
            ? Row(mainAxisSize: MainAxisSize.min, children: [
                const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)),
                const SizedBox(width: 10),
                Text(textoCargando),
              ])
            : Text(texto),
      );
}

class _Entrar extends StatefulWidget {
  const _Entrar({super.key, required this.olvide, this.usuario = ''});
  final VoidCallback olvide;
  final String usuario;
  @override
  State<_Entrar> createState() => _EntrarState();
}

class _EntrarState extends State<_Entrar> {
  late final _us = TextEditingController(text: widget.usuario);
  final _co = TextEditingController();
  String _error = '';
  bool _entrando = false, _ver = false;

  Future<void> _entrar() async {
    if (_us.text.trim().isEmpty || _co.text.isEmpty) return setState(() => _error = 'Escribí tu usuario y tu contraseña.');
    FocusScope.of(context).unfocus();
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
  Widget build(BuildContext context) => AutofillGroup(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          const Text('Iniciar sesión', style: _titulo),
          const SizedBox(height: 6),
          const Text('Entrá con el usuario y la contraseña que te dio el administrador.', style: TextStyle(color: C.mut, fontSize: 15)),
          const SizedBox(height: 20),
          const Text('Usuario o correo', style: _etiqueta),
          const SizedBox(height: 6),
          TextField(
            controller: _us, autocorrect: false, enableSuggestions: false, textInputAction: TextInputAction.next,
            keyboardType: TextInputType.emailAddress, autofillHints: const [AutofillHints.username],
            onChanged: (_) { if (_error.isNotEmpty) setState(() => _error = ''); },
            decoration: _campo(Icons.person_outline),
          ),
          const SizedBox(height: 14),
          const Text('Contraseña', style: _etiqueta),
          const SizedBox(height: 6),
          TextField(
            controller: _co, obscureText: !_ver, autofillHints: const [AutofillHints.password],
            onChanged: (_) { if (_error.isNotEmpty) setState(() => _error = ''); },
            onSubmitted: (_) => _entrar(),
            decoration: _campo(Icons.lock_outline, sufijo: IconButton(
              tooltip: _ver ? 'Ocultar contraseña' : 'Mostrar contraseña',
              onPressed: () => setState(() => _ver = !_ver),
              icon: Icon(_ver ? Icons.visibility_off_outlined : Icons.visibility_outlined, color: C.mut))),
          ),
          SizedBox(
            height: 34,
            child: _error.isEmpty ? null : Align(alignment: Alignment.centerLeft, child: Text(_error, style: const TextStyle(color: C.neg, fontSize: 14))),
          ),
          _Boton(texto: 'Entrar', textoCargando: 'Entrando…', cargando: _entrando, al: _entrar),
          const SizedBox(height: 8),
          Center(child: TextButton(onPressed: widget.olvide, style: TextButton.styleFrom(minimumSize: const Size(0, 44)),
              child: const Text('¿Olvidaste tu contraseña?', style: TextStyle(fontSize: 14.5)))),
          const SizedBox(height: 4),
          const Text('Datos de prueba: marcos / prueba', textAlign: TextAlign.center, style: TextStyle(color: C.mu2, fontSize: 12.5)),
        ]),
      );
}

enum _Paso { pedir, codigo, nueva, listo }

/// ¿Olvidaste tu contraseña?: usuario o correo → código de 6 letras y números (vence en 5 minutos) → se verifica → contraseña nueva.
class _Olvido extends StatefulWidget {
  const _Olvido({super.key, required this.volver});
  final void Function(String? usuario) volver;
  @override
  State<_Olvido> createState() => _OlvidoState();
}

class _OlvidoState extends State<_Olvido> {
  final _d = TextEditingController(), _cod = TextEditingController(), _n1 = TextEditingController(), _n2 = TextEditingController();
  final _focoCodigo = FocusNode();
  _Paso _paso = _Paso.pedir;
  String _error = '';
  bool _enviando = false, _ver = false;
  CodigoEnviado? _enviado;
  Timer? _reloj;
  Duration _falta = Duration.zero;

  void _limpiar() { if (_error.isNotEmpty) setState(() => _error = ''); }

  Future<void> _pedir() async {
    if (_d.text.trim().isEmpty) return setState(() => _error = 'Escribí tu usuario o tu correo.');
    FocusScope.of(context).unfocus();
    setState(() { _enviando = true; _error = ''; });
    try {
      final r = await context.read<Vendedor>().recuperarClave(_d.text);
      if (!mounted) return;
      _cod.clear();
      setState(() { _enviado = r; _paso = _Paso.codigo; _enviando = false; });
      _contar();
    } catch (e) {
      if (mounted) setState(() { _error = mensaje(e); _enviando = false; });
    }
  }

  void _contar() {
    _reloj?.cancel();
    void tic() {
      final f = _enviado!.vence.difference(DateTime.now());
      setState(() => _falta = f.isNegative ? Duration.zero : f);
      if (f.isNegative) _reloj?.cancel();
    }
    tic();
    _reloj = Timer.periodic(const Duration(seconds: 1), (_) => tic());
  }

  Future<void> _verificar() async {
    final cod = _cod.text.trim();
    if (cod.length != 6) return setState(() => _error = 'El código tiene 6 letras y números.');
    if (_falta == Duration.zero) return setState(() => _error = 'El código venció. Pedí uno nuevo.');
    FocusScope.of(context).unfocus();
    setState(() { _enviando = true; _error = ''; });
    try {
      await context.read<Vendedor>().verificarCodigo(_d.text, cod);
      if (mounted) setState(() { _paso = _Paso.nueva; _enviando = false; });
    } on ErrorCys catch (e) {
      if (!mounted) return;
      setState(() { _error = mensaje(e); _enviando = false; });
      if (e.codigo != 'CODIGO_INCORRECTO') {
        _cod.clear();   // vencido o anulado: hay que pedir otro
      } else {
        _cod.selection = TextSelection(baseOffset: 0, extentOffset: _cod.text.length);   // listo para escribirlo de nuevo
        _focoCodigo.requestFocus();
      }
    } catch (e) {
      if (mounted) setState(() { _error = mensaje(e); _enviando = false; });
    }
  }

  Future<void> _cambiar() async {
    if (_n1.text.length < 8) return setState(() => _error = 'Usá 8 letras o números, o más.');
    if (_n1.text != _n2.text) return setState(() => _error = 'Las dos contraseñas no son iguales.');
    FocusScope.of(context).unfocus();
    setState(() { _enviando = true; _error = ''; });
    try {
      await context.read<Vendedor>().cambiarClaveConCodigo(_d.text, _cod.text.trim(), _n1.text);
      _reloj?.cancel();
      if (mounted) setState(() { _paso = _Paso.listo; _enviando = false; });
    } on ErrorCys catch (e) {
      if (!mounted) return;
      // el código venció o se anuló mientras escribía la contraseña: vuelve a pedir el código
      final volver = e.codigo.startsWith('CODIGO');
      setState(() { _error = mensaje(e); _enviando = false; if (volver) { _paso = _Paso.codigo; _cod.clear(); } });
    } catch (e) {
      if (mounted) setState(() { _error = mensaje(e); _enviando = false; });
    }
  }

  @override
  void dispose() {
    _reloj?.cancel();
    _focoCodigo.dispose();
    for (final c in [_d, _cod, _n1, _n2]) {
      c.dispose();
    }
    super.dispose();
  }

  Widget _errorV() => SizedBox(
        height: 34,
        child: _error.isEmpty ? null : Align(alignment: Alignment.centerLeft, child: Text(_error, style: const TextStyle(color: C.neg, fontSize: 14))),
      );

  Widget _clave(TextEditingController c, String t, {VoidCallback? listo}) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(t, style: _etiqueta),
        const SizedBox(height: 6),
        TextField(
          controller: c, obscureText: !_ver, autofocus: c == _n1, autofillHints: const [AutofillHints.newPassword], onChanged: (_) => _limpiar(),
          textInputAction: listo == null ? TextInputAction.next : TextInputAction.done, onSubmitted: listo == null ? null : (_) => listo(),
          decoration: _campo(Icons.lock_outline, sufijo: IconButton(
            tooltip: _ver ? 'Ocultar contraseña' : 'Mostrar contraseña',
            onPressed: () => setState(() => _ver = !_ver),
            icon: Icon(_ver ? Icons.visibility_off_outlined : Icons.visibility_outlined, color: C.mut))),
        ),
      ]);

  @override
  Widget build(BuildContext context) => switch (_paso) {
        _Paso.pedir => Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            const Text('¿Olvidaste tu contraseña?', style: _titulo),
            const SizedBox(height: 6),
            const Text('Escribí tu usuario o tu correo. Te mandamos un código para crear una nueva.', style: TextStyle(color: C.mut, fontSize: 15)),
            const SizedBox(height: 20),
            const Text('Usuario o correo', style: _etiqueta),
            const SizedBox(height: 6),
            TextField(
              controller: _d, autofocus: true, autocorrect: false, enableSuggestions: false, keyboardType: TextInputType.emailAddress,
              onChanged: (_) => _limpiar(), onSubmitted: (_) => _pedir(), decoration: _campo(Icons.mail_outline),
            ),
            _errorV(),
            _Boton(texto: 'Mandar el código', textoCargando: 'Mandando…', cargando: _enviando, al: _pedir),
            const SizedBox(height: 8),
            Center(child: TextButton(onPressed: () => widget.volver(null), style: TextButton.styleFrom(minimumSize: const Size(0, 44)),
                child: const Text('Volver a iniciar sesión', style: TextStyle(fontSize: 14.5)))),
          ]),
        _Paso.codigo => _pasoCodigo(),
        _Paso.nueva => _pasoNueva(),
        _Paso.listo => Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            Align(alignment: Alignment.centerLeft, child: Container(
              width: 52, height: 52, decoration: BoxDecoration(color: const Color(0xFFE3F1E8), borderRadius: BorderRadius.circular(14)),
              child: const Icon(Icons.check_rounded, color: C.pos, size: 30))),
            const SizedBox(height: 16),
            const Text('Listo', style: _titulo),
            const SizedBox(height: 8),
            const Text('Ya podés entrar con tu contraseña nueva.', style: TextStyle(color: C.mut, fontSize: 15)),
            const SizedBox(height: 24),
            _Boton(texto: 'Iniciar sesión', textoCargando: '', cargando: false, al: () => widget.volver(_d.text.trim())),
          ]),
      };

  Widget _vence() {
    final vencio = _falta == Duration.zero, mm = _falta.inMinutes, ss = _falta.inSeconds % 60;
    return Align(alignment: Alignment.centerLeft, child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: vencio ? const Color(0xFFFEE2E2) : C.tint, borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(vencio ? Icons.timer_off_outlined : Icons.timer_outlined, size: 17, color: vencio ? C.neg : C.lnk),
        const SizedBox(width: 6),
        Text(vencio ? 'El código venció' : 'Vence en $mm:${ss.toString().padLeft(2, '0')}',
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5, color: vencio ? C.neg : C.lnk, fontFeatures: const [FontFeature.tabularFigures()])),
      ]),
    ));
  }

  Widget _otro() => Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        TextButton(onPressed: _enviando ? null : _pedir, style: TextButton.styleFrom(minimumSize: const Size(0, 44)),
            child: const Text('Mandar otro código', style: TextStyle(fontSize: 14.5))),
        const Text('  ·  ', style: TextStyle(color: C.mu2)),
        TextButton(onPressed: () => widget.volver(null), style: TextButton.styleFrom(minimumSize: const Size(0, 44)),
            child: const Text('Volver', style: TextStyle(fontSize: 14.5))),
      ]);

  /// Paso 2: escribir el código; se verifica antes de pedir la contraseña.
  Widget _pasoCodigo() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        const Text('Revisá tu correo', style: _titulo),
        const SizedBox(height: 6),
        const Text('Si la cuenta tiene un correo cargado, te llegó un código de 6 letras y números. '
            'Si no tiene correo, pedile al administrador una contraseña nueva.', style: TextStyle(color: C.mut, fontSize: 15, height: 1.35)),
        const SizedBox(height: 12),
        _vence(),
        if (_enviado?.codigoDePrueba != null) Container(
          margin: const EdgeInsets.only(top: 12), padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: C.sub, borderRadius: BorderRadius.circular(10)),
          child: Text('Datos de prueba: no se manda ningún correo. El código es ${_enviado!.codigoDePrueba}.', style: const TextStyle(fontSize: 13.5, color: C.mut)),
        ),
        const SizedBox(height: 16),
        const Text('Código', style: _etiqueta),
        const SizedBox(height: 6),
        TextField(
          controller: _cod, focusNode: _focoCodigo, autofocus: true, autocorrect: false, enableSuggestions: false, maxLength: 6, textAlign: TextAlign.center,
          textCapitalization: TextCapitalization.characters, keyboardType: TextInputType.visiblePassword,
          inputFormatters: [_Mayusculas(), FilteringTextInputFormatter.allow(RegExp('[A-Z0-9]'))],
          onChanged: (_) => _limpiar(), onSubmitted: (_) => _verificar(),
          style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: 10, fontFamily: 'monospace'),
          decoration: _campo(Icons.pin_outlined).copyWith(counterText: '', hintText: '······', hintStyle: const TextStyle(color: C.bor, letterSpacing: 10)),
        ),
        _errorV(),
        _Boton(texto: 'Verificar código', textoCargando: 'Verificando…', cargando: _enviando, al: _verificar),
        const SizedBox(height: 8),
        _otro(),
      ]);

  /// Paso 3: el código sirvió; ahora la contraseña nueva (antes de que venza).
  Widget _pasoNueva() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        Row(children: [
          Container(width: 30, height: 30, decoration: BoxDecoration(color: const Color(0xFFE3F1E8), borderRadius: BorderRadius.circular(99)),
              child: const Icon(Icons.check_rounded, color: C.pos, size: 20)),
          const SizedBox(width: 8),
          const Text('Código correcto', style: TextStyle(color: C.pos, fontWeight: FontWeight.w600, fontSize: 14.5)),
        ]),
        const SizedBox(height: 12),
        const Text('Contraseña nueva', style: _titulo),
        const SizedBox(height: 6),
        const Text('Elegí una contraseña de 8 letras o números, o más.', style: TextStyle(color: C.mut, fontSize: 15)),
        const SizedBox(height: 12),
        _vence(),
        const SizedBox(height: 16),
        _clave(_n1, 'Contraseña nueva'),
        const SizedBox(height: 14),
        _clave(_n2, 'Repetí la contraseña', listo: _cambiar),
        _errorV(),
        _Boton(texto: 'Guardar la contraseña', textoCargando: 'Guardando…', cargando: _enviando, al: _cambiar),
        const SizedBox(height: 8),
        Center(child: TextButton(onPressed: () => widget.volver(null), style: TextButton.styleFrom(minimumSize: const Size(0, 44)),
            child: const Text('Volver a iniciar sesión', style: TextStyle(fontSize: 14.5)))),
      ]);
}

class _Mayusculas extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue a, TextEditingValue b) => b.copyWith(text: b.text.toUpperCase());
}

/// Arriba: el logo, la cuadrícula con brillo azul, el camión y los íconos que flotan.
class _Marca extends StatefulWidget {
  const _Marca();
  @override
  State<_Marca> createState() => _MarcaState();
}

class _MarcaState extends State<_Marca> with SingleTickerProviderStateMixin {
  late final AnimationController _a = AnimationController(vsync: this, duration: const Duration(seconds: 6));
  // ícono, color, x, y (en partes del dibujo), tamaño relativo, demora
  static const _flotan = <(IconData, int, double, double, double, double)>[
    (Icons.shopping_cart_outlined, 0, .04, .06, .16, 0),
    (Icons.local_drink_outlined, 1, .74, .02, .14, .2),
    (Icons.sell_outlined, 2, .87, .34, .125, .1),
    (Icons.shopping_bag_outlined, 3, .0, .34, .13, .3),
    (Icons.lightbulb_outline, 4, .42, .0, .12, .4),
    (Icons.favorite_border, 7, .86, .8, .11, .05),
    (Icons.cleaning_services_outlined, 6, .14, .8, .115, .25),
    (Icons.water_drop_outlined, 5, .5, .84, .105, .35),
  ];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _a.stop();
    } else if (!_a.isAnimating) {
      _a.repeat();
    }
  }

  @override
  void dispose() {
    _a.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(children: [
        const Positioned.fill(child: CustomPaint(painter: _Fondo())),
        SafeArea(
          bottom: false,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(24, 14, 24, 0),
              child: Text.rich(TextSpan(children: [
                TextSpan(text: 'CyS', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: -0.8)),
                TextSpan(text: '  Distribuidora', style: TextStyle(fontSize: 14, color: C.comTexto)),
              ])),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(28, 8, 28, 18),
                child: Center(
                  child: AspectRatio(
                    aspectRatio: 1 / .78,
                    child: LayoutBuilder(builder: (context, b) => AnimatedBuilder(
                      animation: _a,
                      builder: (context, _) => Stack(clipBehavior: Clip.none, children: [
                        Positioned(left: b.maxWidth * .04, right: b.maxWidth * .04, top: b.maxHeight * .2,
                            child: const AspectRatio(aspectRatio: 480 / 300, child: CustomPaint(painter: _Camion()))),
                        for (final (ic, c, x, y, t, dem) in _flotan)
                          Positioned(
                            left: x * b.maxWidth,
                            top: y * b.maxHeight + math.sin((_a.value + dem) * 2 * math.pi) * 6,
                            child: _Icono(ic, C.flotan[c], t * b.maxWidth),
                          ),
                      ]),
                    )),
                  ),
                ),
              ),
            ),
          ]),
        ),
      ]);
}

class _Icono extends StatelessWidget {
  const _Icono(this.icono, this.color, this.lado);
  final IconData icono;
  final Color color;
  final double lado;
  @override
  Widget build(BuildContext context) => Container(
        width: lado, height: lado,
        decoration: BoxDecoration(
          color: color, borderRadius: BorderRadius.circular(lado * .28),
          boxShadow: const [BoxShadow(color: Color(0x77000000), blurRadius: 18, offset: Offset(0, 8))],
          border: Border.all(color: Colors.white.withValues(alpha: .12)),
        ),
        child: Icon(icono, color: Colors.white, size: lado * .52),
      );
}

/// Cuadrícula tenue y un brillo azul abajo a la izquierda (.ing-marca::before y ::after de la web).
class _Fondo extends CustomPainter {
  const _Fondo();
  @override
  void paint(Canvas canvas, Size s) {
    final r = Rect.fromLTWH(0, 0, s.width, s.height);
    canvas.drawRect(r, Paint()..shader = RadialGradient(center: const Alignment(-1.1, 1.3), radius: 1.1,
        colors: [C.brillo.withValues(alpha: .55), C.brillo.withValues(alpha: 0)]).createShader(r));
    final linea = Paint()..strokeWidth = 1;
    const paso = 34.0;
    for (double x = 0; x <= s.width; x += paso) {
      for (double y = 0; y <= s.height; y += paso) {
        final fuerza = (1 - ((Offset(x, y) - Offset(s.width * .2, s.height)).distance / (s.width * .9))).clamp(0.0, 1.0);
        linea.color = Colors.white.withValues(alpha: .05 * fuerza);
        canvas.drawLine(Offset(x, y), Offset(x + paso, y), linea);
        canvas.drawLine(Offset(x, y), Offset(x, y + paso), linea);
      }
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// El camión de reparto con cajas, el mismo dibujo de la web (viewBox 480 × 300).
class _Camion extends CustomPainter {
  const _Camion();
  @override
  void paint(Canvas canvas, Size s) {
    canvas.scale(s.width / 480, s.height / 300);
    Paint p(Color c, [double op = 1]) => Paint()..color = c.withValues(alpha: op);
    RRect rr(double x, double y, double w, double h, double r) => RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r));
    canvas.drawOval(Rect.fromCenter(center: const Offset(250, 262), width: 430, height: 28), p(Colors.black, .35));
    // cajas apiladas
    final k = C.cajas;
    canvas.drawRRect(rr(18, 182, 78, 72, 6), p(k[0]));
    canvas.drawRRect(rr(18, 182, 78, 14, 6), p(k[1]));
    canvas.drawRect(const Rect.fromLTWH(51, 182, 12, 72), p(k[2], .7));
    canvas.drawRRect(rr(30, 122, 62, 60, 6), p(k[3]));
    canvas.drawRRect(rr(30, 122, 62, 12, 6), p(k[4]));
    canvas.drawRect(const Rect.fromLTWH(56, 122, 10, 60), p(k[5], .7));
    canvas.drawRRect(rr(98, 214, 46, 40, 5), p(k[6]));
    canvas.drawRect(const Rect.fromLTWH(116, 214, 9, 40), p(k[7], .6));
    // caja de carga
    canvas.drawRRect(rr(150, 96, 200, 140, 12), p(C.camion));
    canvas.drawRRect(rr(150, 96, 200, 22, 12), p(C.camionTecho));
    canvas.drawRect(const Rect.fromLTWH(150, 206, 200, 12), p(C.camionBase));
    final tp = TextPainter(
      text: const TextSpan(text: 'CyS', style: TextStyle(color: Colors.white, fontSize: 40, fontWeight: FontWeight.w700, letterSpacing: -1.5)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(250 - tp.width / 2, 178 - tp.height * .78));
    // cabina
    canvas.drawPath(Path()..moveTo(350, 130)..lineTo(402, 130)..quadraticBezierTo(412, 130, 416, 138)..lineTo(446, 182)
      ..quadraticBezierTo(449, 186, 449, 192)..lineTo(449, 228)..quadraticBezierTo(449, 236, 441, 236)..lineTo(350, 236)..close(), p(C.cabina));
    canvas.drawPath(Path()..moveTo(364, 142)..lineTo(400, 142)..quadraticBezierTo(405, 142, 409, 147)..lineTo(431, 182)..lineTo(364, 182)..close(), p(C.vidrio));
    canvas.drawPath(Path()..moveTo(364, 142)..lineTo(378, 142)..lineTo(370, 182)..lineTo(364, 182)..close(), p(Colors.white, .35));
    canvas.drawRRect(rr(432, 206, 16, 9, 3), p(C.luz));
    canvas.drawRect(const Rect.fromLTWH(350, 214, 98, 10), p(C.chasis));
    // ruedas
    for (final x in [205.0, 300.0, 400.0]) {
      canvas.drawCircle(Offset(x, 240), 24, p(C.rueda));
      canvas.drawCircle(Offset(x, 240), 10, p(C.llanta));
      canvas.drawCircle(Offset(x, 240), 4, p(C.rueda));
    }
    // líneas de velocidad
    final v = Paint()..color = C.velocidad.withValues(alpha: .55)..strokeWidth = 4..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(108, 140), const Offset(136, 140), v);
    canvas.drawLine(const Offset(96, 160), const Offset(132, 160), v);
    canvas.drawLine(const Offset(116, 180), const Offset(134, 180), v);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
