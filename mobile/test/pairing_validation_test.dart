import 'package:flutter_test/flutter_test.dart';
import 'package:skyventory_mobile/services/pairing_service.dart';
import 'package:skyventory_mobile/services/identity_service.dart';

void main() {
  group('PairingService - Validación y Formateo', () {
    final pairing = PairingService.instance;

    test('Debe formatear cadenas alfanuméricas con guiones cada 4 caracteres', () {
      final formatted = pairing.formatInput('ABCD1234EFGH5678IJKL9012');
      expect(formatted, equals('ABCD-1234-EFGH-5678-IJKL-9012'));
    });

    test('Debe rechazar códigos incompletos de menos de 24 caracteres', () {
      final result = pairing.validate('ABCD-1234');
      expect(result.isValid, isFalse);
      expect(result.errorMessage, contains('faltan'));
    });

    test('Debe aceptar códigos válidos de 24 caracteres sin importar mayúsculas/minúsculas', () {
      final result = pairing.validate('abcd-1234-efgh-5678-ijkl-9012');
      expect(result.isValid, isTrue);
      expect(result.normalizedCode, equals('ABCD-1234-EFGH-5678-IJKL-9012'));
    });

    test('Debe rechazar códigos que superen los 24 caracteres', () {
      final result = pairing.validate('ABCD-1234-EFGH-5678-IJKL-9012-EXTRA');
      expect(result.isValid, isFalse);
      expect(result.errorMessage, contains('excede'));
    });
  });

  group('IdentityService - Identidad del Dispositivo', () {
    final identity = IdentityService.instance;

    test('Debe generar un identificador con prefijo SV-XXXXXXXX', () {
      final deviceId = identity.generatePermanentDeviceId();
      expect(deviceId.startsWith('SV-'), isTrue);
      expect(deviceId.length, equals(11)); // 'SV-' (3) + 8 caracteres alfanuméricos
    });

    test('Debe registrar y bloquear nombre de empleado', () async {
      await identity.confirmPairing(rawPairingCode: 'ABCD-1234-EFGH-5678-IJKL-9012');
      await identity.setEmployeeIdentity('Laura Gómez');

      final current = await identity.getIdentity();
      expect(current.isPaired, isTrue);
      expect(current.employeeName, equals('Laura Gómez'));
      expect(current.isConfigured, isTrue);
    });
  });
}

