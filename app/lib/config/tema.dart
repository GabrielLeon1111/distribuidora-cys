import 'package:flutter/material.dart';

/// El único archivo de tema de la app: los colores del prototipo (diseno/index.html).
class C {
  static const bg = Color(0xFFF2F3F5);
  static const card = Colors.white;
  static const sub = Color(0xFFF5F6F8);
  static const ink = Color(0xFF101114);
  static const mut = Color(0xFF5B5F68);
  static const mu2 = Color(0xFF8F939D);
  static const line = Color(0xFFDCDEE3);
  static const lin2 = Color(0xFFEAEBEE);
  static const bor = Color(0xFFC4C7CF);
  static const pan = Color(0xFF0B0C0F);
  static const blue = Color(0xFF14306B);
  static const lnk = Color(0xFF14306B);
  static const tint = Color(0xFFE5EAF4);
  static const neg = Color(0xFFC5221F);
  static const pos = Color(0xFF17663A);
  static const red = Color(0xFFDC2626);
  static const ambar = Color(0xFFFFB020);
  static const verde = Color(0xFF4ADE80);
  static const navTexto = Color(0xFFA9B6CA);
  static const comTexto = Color(0xFFD5D7DC);
  static const borradorBorde = Color(0xFFF0C36A);
  static const borradorFondo = Color(0xFFFFFAF0);

  /// Ingreso: los colores de los íconos que flotan (los de los gráficos de la web) y del camión.
  static const flotan = [Color(0xFF338CED), Color(0xFFE76624), Color(0xFF00A888), Color(0xFFD28E05), Color(0xFFE24D8B), Color(0xFF0AAC23), Color(0xFF9887EF), Color(0xFFEB6263)];
  static const camion = Color(0xFF2F6FD6), camionTecho = Color(0xFF4A86E8), camionBase = Color(0xFF2559B5), cabina = Color(0xFF1F4FA8),
      vidrio = Color(0xFFA9C8FF), chasis = Color(0xFF183F87), rueda = Color(0xFF14161C), llanta = Color(0xFFC9D2E3), luz = Color(0xFFFFD36B),
      velocidad = Color(0xFFA3BDF5), brillo = Color(0xFF24488F);
  static const cajas = [Color(0xFFC98A4B), Color(0xFFDBA266), Color(0xFFE9C08F), Color(0xFFD39653), Color(0xFFE3AD72), Color(0xFFEFC997), Color(0xFFB87A3E), Color(0xFFE0B27E)];

  /// Etiquetas .t0 a .t4: fondo y letra.
  static const etiquetas = [
    (Color(0xFFEAEBEE), mut),
    (tint, lnk),
    (Color(0xFFE3F1E8), pos),
    (Color(0xFFFEF3C7), Color(0xFF8A3D0C)),
    (Color(0xFFFEE2E2), neg),
  ];
}

ThemeData tema() {
  final base = ThemeData(useMaterial3: true, colorScheme: ColorScheme.fromSeed(seedColor: C.blue, primary: C.blue, surface: C.card, error: C.neg));
  OutlineInputBorder borde(Color c) => OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: c));
  return base.copyWith(
    scaffoldBackgroundColor: C.bg,
    textTheme: base.textTheme.apply(bodyColor: C.ink, displayColor: C.ink),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: C.card,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      hintStyle: const TextStyle(color: C.mu2),
      border: borde(C.bor),
      enabledBorder: borde(C.bor),
      focusedBorder: borde(const Color(0xFF7F97CC)),
    ),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
      backgroundColor: C.blue, foregroundColor: Colors.white, minimumSize: const Size(44, 44),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)), textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15))),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
      foregroundColor: C.ink, backgroundColor: C.card, minimumSize: const Size(44, 44), side: const BorderSide(color: C.line),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)), textStyle: const TextStyle(fontWeight: FontWeight.w500, fontSize: 15))),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(
      foregroundColor: C.lnk, padding: const EdgeInsets.symmetric(vertical: 5), minimumSize: const Size(0, 30),
      textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13), tapTargetSize: MaterialTapTargetSize.shrinkWrap)),
    dialogTheme: const DialogThemeData(backgroundColor: C.card, shape: RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(12)))),
    dividerColor: C.lin2,
  );
}

const tMut = TextStyle(color: C.mut, fontSize: 13.5);
const tChico = TextStyle(color: C.mut, fontSize: 12.5);
