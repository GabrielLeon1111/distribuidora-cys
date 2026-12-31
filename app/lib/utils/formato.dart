import 'package:intl/intl.dart';

final _miles = NumberFormat('#,##0', 'es_PY');

/// Guaraníes con punto de miles: 1.250.000
String gs(int n) => _miles.format(n).replaceAll(',', '.');

/// Plural simple del prototipo: unidad → unidades, par → pares, docena → docenas.
String plu(String t, int n) {
  if (n == 1) return t;
  if (RegExp(r'[aeiou]$').hasMatch(t)) return '${t}s';
  return '${t}es';
}

String may(String t) => t.isEmpty ? t : t[0].toUpperCase() + t.substring(1);

/// Sin tildes y en minúscula, para buscar.
String norm(String t) {
  const de = 'áéíóúüñÁÉÍÓÚÜÑ', a = 'aeiouunAEIOUUN';
  final b = StringBuffer();
  for (final c in t.split('')) {
    final i = de.indexOf(c);
    b.write(i < 0 ? c : a[i]);
  }
  return b.toString().toLowerCase();
}

DateTime soloDia(DateTime d) => DateTime(d.year, d.month, d.day);
String iso(DateTime d) => DateFormat('yyyy-MM-dd').format(d);
String hora(DateTime d) => DateFormat('HH:mm').format(d);

/// Hoy, Ayer o "Martes 12" (y el mes si es de antes).
String nombreDia(DateTime d) {
  final hoy = soloDia(DateTime.now()), x = soloDia(d), n = hoy.difference(x).inDays;
  if (n == 0) return 'Hoy';
  if (n == 1) return 'Ayer';
  return may(DateFormat("EEEE d 'de' MMMM", 'es').format(x));
}

String nombreMes(DateTime d) {
  final m = may(DateFormat('MMMM', 'es').format(d));
  return d.year == DateTime.now().year ? m : '$m ${d.year}';
}

String fechaLarga(DateTime d) => DateFormat("EEEE d 'de' MMMM", 'es').format(d);
String fechaCorta(DateTime d) => DateFormat('dd/MM/yyyy').format(d);
