import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Servicio singleton para gestionar y persistir el modo de tema (Claro / Oscuro / Sistema).
class ThemeService {
  static final ThemeService instance = ThemeService._internal();
  ThemeService._internal();

  static const String _themePrefKey = 'skyventory_theme_mode';

  final ValueNotifier<ThemeMode> themeModeNotifier = ValueNotifier<ThemeMode>(ThemeMode.dark);

  ThemeMode get currentMode => themeModeNotifier.value;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_themePrefKey);
    switch (saved) {
      case 'light':
        themeModeNotifier.value = ThemeMode.light;
        break;
      case 'system':
        themeModeNotifier.value = ThemeMode.system;
        break;
      case 'dark':
      default:
        themeModeNotifier.value = ThemeMode.dark;
        break;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    themeModeNotifier.value = mode;
    final prefs = await SharedPreferences.getInstance();
    final value = switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.system => 'system',
      ThemeMode.dark => 'dark',
    };
    await prefs.setString(_themePrefKey, value);
  }
}
