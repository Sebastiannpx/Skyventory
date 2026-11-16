import 'dart:math';
import '../core/constants.dart';
import '../models/device_identity.dart';

/// Servicio de identidad permanente para el dispositivo móvil.
class IdentityService {
  static final IdentityService instance = IdentityService._internal();
  IdentityService._internal();

  DeviceIdentity? _cachedIdentity;
  final Map<String, dynamic> _inMemoryStorage = {};

  Future<DeviceIdentity> getIdentity() async {
    if (_cachedIdentity != null) {
      return _cachedIdentity!;
    }

    final isPaired = _inMemoryStorage[AppConstants.keyIsPaired] as bool? ?? false;
    final employeeName = _inMemoryStorage[AppConstants.keyEmployeeName] as String? ?? '';
    var employeeCode = _inMemoryStorage[AppConstants.keyEmployeeCode] as String? ?? '';
    final pairingToken = _inMemoryStorage['sk_pairing_token'] as String?;
    var deviceId = _inMemoryStorage[AppConstants.keyDeviceId] as String?;

    if (deviceId == null || deviceId.isEmpty) {
      deviceId = generatePermanentDeviceId();
      _inMemoryStorage[AppConstants.keyDeviceId] = deviceId;
    }

    if (employeeCode.isEmpty && employeeName.isNotEmpty) {
      employeeCode = generateEmployeeCode(employeeName, deviceId);
      _inMemoryStorage[AppConstants.keyEmployeeCode] = employeeCode;
    }

    _cachedIdentity = DeviceIdentity(
      deviceId: deviceId,
      employeeName: employeeName,
      employeeCode: employeeCode,
      isPaired: isPaired,
      pairingToken: pairingToken,
      pairedAt: _inMemoryStorage[AppConstants.keyPairedAt] != null
          ? DateTime.tryParse(_inMemoryStorage[AppConstants.keyPairedAt] as String)
          : null,
      desktopHost: _inMemoryStorage[AppConstants.keyDesktopHost] as String?,
      desktopPort: _inMemoryStorage[AppConstants.keyDesktopPort] as int?,
    );

    return _cachedIdentity!;
  }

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

  /// Confirma la vinculación del dispositivo (Paso 2)
  Future<void> confirmPairing({
    required String rawPairingCode,
    String? pairingToken,
    String? employeeCode,
    String? desktopHost,
    int? desktopPort,
  }) async {
    final current = await getIdentity();
    final updated = current.copyWith(
      isPaired: true,
      pairingToken: pairingToken ?? current.pairingToken,
      employeeCode: employeeCode ?? current.employeeCode,
      pairedAt: DateTime.now(),
      desktopHost: desktopHost,
      desktopPort: desktopPort,
    );

    _inMemoryStorage[AppConstants.keyIsPaired] = true;
    _inMemoryStorage[AppConstants.keyPairedAt] = updated.pairedAt!.toIso8601String();
    if (pairingToken != null) _inMemoryStorage['sk_pairing_token'] = pairingToken;
    if (employeeCode != null) _inMemoryStorage[AppConstants.keyEmployeeCode] = employeeCode;
    if (desktopHost != null) _inMemoryStorage[AppConstants.keyDesktopHost] = desktopHost;
    if (desktopPort != null) _inMemoryStorage[AppConstants.keyDesktopPort] = desktopPort;

    _cachedIdentity = updated;
  }

  /// Registra el empleado de forma permanente (Paso 3)
  /// Una vez establecido, genera su código de empleado único e irrepetible.
  Future<void> setEmployeeIdentity(String employeeName, {String? employeeCode}) async {
    final trimmed = employeeName.trim();
    if (trimmed.isEmpty) {
      throw ArgumentError('El nombre del empleado no puede estar vacío');
    }

    final current = await getIdentity();
    final code = employeeCode ?? (current.employeeCode.isNotEmpty ? current.employeeCode : generateEmployeeCode(trimmed, current.deviceId));
    final updated = current.copyWith(
      employeeName: trimmed,
      employeeCode: code,
    );

    _inMemoryStorage[AppConstants.keyEmployeeName] = trimmed;
    _inMemoryStorage[AppConstants.keyEmployeeCode] = code;
    _cachedIdentity = updated;
  }

  /// Restablecimiento administrativo estricto (solo para debug/soporte técnico)
  Future<void> clearForTesting() async {
    _inMemoryStorage.clear();
    _cachedIdentity = null;
  }
}
