import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:skyventory_mobile/services/pairing_service.dart';
import 'package:skyventory_mobile/services/identity_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });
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

    test('Debe parsear correctamente payloads de códigos QR generados por Desktop', () {
      const qrJson = '{"type":"SKYVENTORY_PAIR","code":"ABCD-1234-EFGH-5678-IJKL-9012","host":"192.168.1.15","port":43211}';
      final parsed = pairing.parseQrPayload(qrJson);
      expect(parsed, isNotNull);
      expect(parsed!['code'], equals('ABCD-1234-EFGH-5678-IJKL-9012'));
      expect(parsed['host'], equals('192.168.1.15'));
      expect(parsed['port'], equals(43211));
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
      await identity.confirmPairing(
        rawPairingCode: 'ABCD-1234-EFGH-5678-IJKL-9012',
        pairingToken: 'TEST_TOKEN_XYZ123',
      );
      await identity.setEmployeeIdentity('Laura Gómez');

      final current = await identity.getIdentity();
      expect(current.isPaired, isTrue);
      expect(current.employeeName, equals('Laura Gómez'));
      expect(current.employeeCode.startsWith('LG-'), isTrue);
      expect(current.isConfigured, isTrue);
    });

    test('Debe generar códigos únicos deterministas e irrepetibles con iniciales y números', () {
      final code1 = IdentityService.generateEmployeeCode('Joel Navas', 'SV-DEV0001');
      expect(code1, matches(r'^JN-\d{5}$'));

      final code2 = IdentityService.generateEmployeeCode('Ana Gómez', 'SV-DEV0002');
      expect(code2, matches(r'^AG-\d{5}$'));

      // Mismo empleado y dispositivo debe generar el mismo código
      final codeRepeat = IdentityService.generateEmployeeCode('Joel Navas', 'SV-DEV0001');
      expect(codeRepeat, equals(code1));
    });
  });
}

