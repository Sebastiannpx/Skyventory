import 'package:flutter/material.dart';
import 'core/app_theme.dart';
import 'core/constants.dart';
import 'screens/welcome_screen.dart';
import 'services/theme_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ThemeService.instance.init();
  runApp(const SkyventoryMobileApp());
}

class SkyventoryMobileApp extends StatelessWidget {
  const SkyventoryMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<ThemeMode>(
      valueListenable: ThemeService.instance.themeModeNotifier,
      builder: (context, themeMode, _) {
        return MaterialApp(
          title: AppConstants.appName,
          debugShowCheckedModeBanner: false,
          theme: AppTheme.lightTheme,
          darkTheme: AppTheme.darkTheme,
          themeMode: themeMode,
          home: const WelcomeScreen(),
        );
      },
    );
  }
}

