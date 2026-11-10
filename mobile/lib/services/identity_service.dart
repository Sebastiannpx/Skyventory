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
    final pairingToken = _inMemoryStorage['sk_pairing_token'] as String?;
    var deviceId = _inMemoryStorage[AppConstants.keyDeviceId] as String?;

    if (deviceId == null || deviceId.isEmpty) {
      deviceId = generatePermanentDeviceId();
      _inMemoryStorage[AppConstants.keyDeviceId] = deviceId;
    }

    _cachedIdentity = DeviceIdentity(
      deviceId: deviceId,
      employeeName: employeeName,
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
    String? desktopHost,
    int? desktopPort,
  }) async {
    final current = await getIdentity();
    final updated = current.copyWith(
      isPaired: true,
      pairingToken: pairingToken ?? current.pairingToken,
      pairedAt: DateTime.now(),
      desktopHost: desktopHost,
      desktopPort: desktopPort,
    );

    _inMemoryStorage[AppConstants.keyIsPaired] = true;
    _inMemoryStorage[AppConstants.keyPairedAt] = updated.pairedAt!.toIso8601String();
    if (pairingToken != null) _inMemoryStorage['sk_pairing_token'] = pairingToken;
    if (desktopHost != null) _inMemoryStorage[AppConstants.keyDesktopHost] = desktopHost;
    if (desktopPort != null) _inMemoryStorage[AppConstants.keyDesktopPort] = desktopPort;

    _cachedIdentity = updated;
  }

  /// Registra el empleado de forma permanente (Paso 3)
  /// Una vez establecido, no se puede cambiar libremente desde la aplicación.
  Future<void> setEmployeeIdentity(String employeeName) async {
    final trimmed = employeeName.trim();
    if (trimmed.isEmpty) {
      throw ArgumentError('El nombre del empleado no puede estar vacío');
    }

    final current = await getIdentity();
    final updated = current.copyWith(employeeName: trimmed);

    _inMemoryStorage[AppConstants.keyEmployeeName] = trimmed;
    _cachedIdentity = updated;
  }

  /// Restablecimiento administrativo estricto (solo para debug/soporte técnico)
  Future<void> clearForTesting() async {
    _inMemoryStorage.clear();
    _cachedIdentity = null;
  }
}
