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
