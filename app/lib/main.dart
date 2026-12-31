import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';

import 'config/tema.dart';
import 'providers/vendedor.dart';
import 'screens/ingreso.dart';
import 'screens/marco.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('es');
  final v = Vendedor();
  await v.iniciar();
  runApp(ChangeNotifierProvider.value(value: v, child: const App()));
}

class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    final v = context.watch<Vendedor>();
    return MaterialApp(
      title: 'CyS Vendedor',
      navigatorKey: navegador,
      debugShowCheckedModeBanner: false,
      theme: tema(),
      locale: const Locale('es', 'PY'),
      supportedLocales: const [Locale('es', 'PY'), Locale('es')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      home: !v.listo ? const Scaffold(backgroundColor: C.pan) : v.cuenta == null ? const Ingreso() : const Marco(),
    );
  }
}
