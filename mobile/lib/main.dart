import 'package:flutter/material.dart';
import 'core/app_theme.dart';
import 'core/constants.dart';
import 'screens/welcome_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SkyventoryMobileApp());
}

class SkyventoryMobileApp extends StatelessWidget {
  const SkyventoryMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.darkTheme,
      home: const WelcomeScreen(),
    );
  }
}

