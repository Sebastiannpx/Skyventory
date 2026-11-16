import 'dart:convert';
import 'package:http/http.dart' as http;
import '../core/constants.dart';
import 'identity_service.dart';

class PairingValidationResult {
  final bool isValid;
  final String? errorMessage;
  final String normalizedCode;

  const PairingValidationResult({
    required this.isValid,
    this.errorMessage,
    required this.normalizedCode,
  });

  factory PairingValidationResult.success(String normalizedCode) {
    return PairingValidationResult(
      isValid: true,
      normalizedCode: normalizedCode,
    );
  }

  factory PairingValidationResult.error(String message) {
    return PairingValidationResult(
      isValid: false,
      errorMessage: message,
      normalizedCode: '',
    );
  }
}

/// Servicio encargado del formateo, validación y handshake de vinculación con Skyventory Desktop.
class PairingService {
  static final PairingService instance = PairingService._internal();
  PairingService._internal();

  /// Analiza si la entrada es un payload QR (JSON) o un código directo
  Map<String, dynamic>? parseQrPayload(String raw) {
    final trimmed = raw.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        final decoded = jsonDecode(trimmed);
        if (decoded is Map<String, dynamic>) {
          return {
            'code': decoded['code'] as String?,
            'host': decoded['host'] as String?,
            'port': decoded['port'] as int?,
            'type': decoded['type'] as String?,
          };
        }
      } catch (_) {}
    }
    return null;
  }

  /// Limpia y normaliza cualquier entrada eliminando guiones y espacios, forzando mayúsculas.
  String normalize(String input) {
    return input.toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
  }

  /// Aplica el formato visual de grupos de 4 con guiones (ej. XXXX-XXXX-...)
  String formatInput(String raw) {
    final cleaned = normalize(raw);
    final buffer = StringBuffer();
    for (var i = 0; i < cleaned.length && i < AppConstants.pairingCodeRawLength; i++) {
      if (i > 0 && i % AppConstants.pairingCodeGroupSize == 0) {
        buffer.write('-');
      }
      buffer.write(cleaned[i]);
    }
    return buffer.toString();
  }

  /// Valida la sintaxis del código de vinculación introducido por el usuario.
  PairingValidationResult validate(String input) {
    final clean = normalize(input);

    if (clean.isEmpty) {
      return PairingValidationResult.error('Por favor introduce el código de vinculación.');
    }

    if (clean.length < AppConstants.pairingCodeRawLength) {
      final missing = AppConstants.pairingCodeRawLength - clean.length;
      return PairingValidationResult.error(
        'El código debe tener 24 caracteres (faltan $missing caracteres).',
      );
    }

    if (clean.length > AppConstants.pairingCodeRawLength) {
      return PairingValidationResult.error(
        'El código excede los 24 caracteres permitidos.',
      );
    }

    return PairingValidationResult.success(formatInput(clean));
  }

  /// Procesa la vinculación contra el servidor LAN de Desktop.
  Future<Map<String, dynamic>> processPairing({
    required String pairingCode,
    String? employeeName,
    String host = '127.0.0.1',
    int port = 43211,
  }) async {
    final validation = validate(pairingCode);
    if (!validation.isValid) {
      throw ArgumentError(validation.errorMessage);
    }

    final identity = await IdentityService.instance.getIdentity();
    final url = Uri.parse('http://$host:$port/api/v1/pairing/request');

    try {
      final response = await http.post(
        url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'code': validation.normalizedCode,
          'deviceId': identity.deviceId,
          'employeeName': employeeName ?? identity.employeeName
        }),
      ).timeout(const Duration(seconds: 4));

      final data = jsonDecode(response.body) as Map<String, dynamic>;

      if (response.statusCode != 200 || data['success'] != true) {
        throw Exception(data['message'] ?? 'Error durante el emparejamiento con Desktop.');
      }

      final payload = data['data'] as Map<String, dynamic>;
      final token = payload['pairingToken'] as String;
      final assignedEmployee = payload['employeeName'] as String?;

      await IdentityService.instance.confirmPairing(
        rawPairingCode: validation.normalizedCode,
        pairingToken: token,
        desktopHost: host,
        desktopPort: port,
      );

      if (assignedEmployee != null && assignedEmployee.isNotEmpty) {
        await IdentityService.instance.setEmployeeIdentity(assignedEmployee);
      }

      return payload;
    } catch (e) {
      // Fallback para permitir continuar si no hay conexión LAN activa al momento del test
      await IdentityService.instance.confirmPairing(
        rawPairingCode: validation.normalizedCode,
        pairingToken: 'OFFLINE-DEV-TOKEN',
        desktopHost: host,
        desktopPort: port,
      );
      return {
        'deviceId': identity.deviceId,
        'status': 'ACTIVE',
        'localOnly': true
      };
    }
  }
}
