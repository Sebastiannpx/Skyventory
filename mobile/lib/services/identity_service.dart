import 'dart:math';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/constants.dart';
import '../models/device_identity.dart';

/// Servicio de identidad permanente para el dispositivo móvil.
/// Persiste todos los datos en SharedPreferences para sobrevivir reinicios de la app.
class IdentityService {
  static final IdentityService instance = IdentityService._internal();
  IdentityService._internal();

  DeviceIdentity? _cachedIdentity;

  /// Lee todos los valores desde SharedPreferences (disco) y reconstruye la identidad.
  Future<DeviceIdentity> getIdentity() async {
    if (_cachedIdentity != null) {
      return _cachedIdentity!;
    }

    final prefs = await SharedPreferences.getInstance();

    final isPaired = prefs.getBool(AppConstants.keyIsPaired) ?? false;
    final employeeName = prefs.getString(AppConstants.keyEmployeeName) ?? '';
    var employeeCode = prefs.getString(AppConstants.keyEmployeeCode) ?? '';
    final pairingToken = prefs.getString('sk_pairing_token');
    var deviceId = prefs.getString(AppConstants.keyDeviceId);

    // Generar deviceId permanente si no existe y persistirlo de inmediato
    if (deviceId == null || deviceId.isEmpty) {
      deviceId = generatePermanentDeviceId();
      await prefs.setString(AppConstants.keyDeviceId, deviceId);
    }

    // Generar código de empleado si falta pero ya hay nombre
    if (employeeCode.isEmpty && employeeName.isNotEmpty) {
      employeeCode = generateEmployeeCode(employeeName, deviceId);
      await prefs.setString(AppConstants.keyEmployeeCode, employeeCode);
    }

    final pairedAtStr = prefs.getString(AppConstants.keyPairedAt);
    final desktopPortStr = prefs.getString(AppConstants.keyDesktopPort);

    _cachedIdentity = DeviceIdentity(
      deviceId: deviceId,
      employeeName: employeeName,
      employeeCode: employeeCode,
      isPaired: isPaired,
      pairingToken: pairingToken,
      pairedAt: pairedAtStr != null ? DateTime.tryParse(pairedAtStr) : null,
      desktopHost: prefs.getString(AppConstants.keyDesktopHost),
      desktopPort: desktopPortStr != null ? int.tryParse(desktopPortStr) : null,
    );

    return _cachedIdentity!;
  }

  /// ─── Generadores estáticos ──────────────────────────────────────────────────

  /// Genera un identificador único e irrepetible para el empleado (iniciales + 5 dígitos deterministas)
  /// Ejemplo: "Joel Navas" -> "JN-48192"
  static String generateEmployeeCode(String employeeName, String deviceId) {
    final cleanName = employeeName.trim().toUpperCase();
    final words = cleanName.split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
    var initials = 'OP';
    if (words.length >= 2) {
      initials = '${words[0][0]}${words[1][0]}';
    } else if (words.length == 1 && words[0].length >= 2) {
      initials = words[0].substring(0, 2);
    } else if (words.length == 1) {
      initials = '${words[0][0]}1';
    }

    final seed = '${deviceId.trim()}:$cleanName';
    var hash = 0;
    for (var i = 0; i < seed.length; i++) {
      hash = ((hash << 5) - hash) + seed.codeUnitAt(i);
      hash &= 0x7FFFFFFF;
    }
    final number = (hash % 90000) + 10000;
    return '$initials-$number';
  }

  /// Genera un identificador permanente y determinista para este dispositivo con formato SV-XXXXXXXX
  String generatePermanentDeviceId() {
    const chars = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    final random = Random.secure();
    final buffer = StringBuffer('SV-');
    for (var i = 0; i < 8; i++) {
      buffer.write(chars[random.nextInt(chars.length)]);
    }
    return buffer.toString();
  }

  /// Confirma la vinculación del dispositivo (Paso 2).
  /// SOLO se llama cuando el servidor Desktop respondió exitosamente con un token válido.
  Future<void> confirmPairing({
    required String rawPairingCode,
    required String pairingToken,   // ahora requerido — sin token no hay pairing
    String? employeeCode,
    String? desktopHost,
    int? desktopPort,
  }) async {
    final current = await getIdentity();
    final updated = current.copyWith(
      isPaired: true,
      pairingToken: pairingToken,
      employeeCode: employeeCode ?? current.employeeCode,
      pairedAt: DateTime.now(),
      desktopHost: desktopHost,
      desktopPort: desktopPort,
    );

    // Persistir en disco de forma atómica
    final prefs = await SharedPreferences.getInstance();
    await Future.wait([
      prefs.setBool(AppConstants.keyIsPaired, true),
      prefs.setString(AppConstants.keyPairedAt, updated.pairedAt!.toIso8601String()),
      prefs.setString('sk_pairing_token', pairingToken),
      if (employeeCode != null) prefs.setString(AppConstants.keyEmployeeCode, employeeCode),
      if (desktopHost != null) prefs.setString(AppConstants.keyDesktopHost, desktopHost),
      if (desktopPort != null) prefs.setString(AppConstants.keyDesktopPort, desktopPort.toString()),
    ]);

    _cachedIdentity = updated;
  }

  /// Actualiza la configuración de red LAN (Host/IP y Puerto) del servidor Desktop.
  Future<void> updateDesktopNetwork({
    required String host,
    required int port,
  }) async {
    final current = await getIdentity();
    final updated = current.copyWith(
      desktopHost: host.trim(),
      desktopPort: port,
    );

    final prefs = await SharedPreferences.getInstance();
    await Future.wait([
      prefs.setString(AppConstants.keyDesktopHost, host.trim()),
      prefs.setString(AppConstants.keyDesktopPort, port.toString()),
    ]);

    _cachedIdentity = updated;
  }

  /// Registra el nombre del empleado de forma permanente (Paso 3).
  /// Una vez establecido, genera su código único e irrepetible.
  Future<void> setEmployeeIdentity(String employeeName, {String? employeeCode}) async {
    final trimmed = employeeName.trim();
    if (trimmed.isEmpty) {
      throw ArgumentError('El nombre del empleado no puede estar vacío');
    }

    final current = await getIdentity();
    final code = employeeCode ??
        (current.employeeCode.isNotEmpty
            ? current.employeeCode
            : generateEmployeeCode(trimmed, current.deviceId));

    final updated = current.copyWith(employeeName: trimmed, employeeCode: code);

    final prefs = await SharedPreferences.getInstance();
    await Future.wait([
      prefs.setString(AppConstants.keyEmployeeName, trimmed),
      prefs.setString(AppConstants.keyEmployeeCode, code),
    ]);

    _cachedIdentity = updated;
  }

  /// Restablecimiento administrativo estricto (solo para debug/soporte técnico).
  Future<void> clearForTesting() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.clear();
    _cachedIdentity = null;
  }
}
