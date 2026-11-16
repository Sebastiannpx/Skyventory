import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/app_theme.dart';
import '../services/pairing_service.dart';
import '../services/identity_service.dart';
import '../widgets/custom_button.dart';
import 'identity_screen.dart';

/// Formateador que agrupa caracteres de 4 en 4 separados por guiones
class PairingCodeInputFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final clean = newValue.text.toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
    final limited = clean.length > 24 ? clean.substring(0, 24) : clean;

    final buffer = StringBuffer();
    for (var i = 0; i < limited.length; i++) {
      if (i > 0 && i % 4 == 0) {
        buffer.write('-');
      }
      buffer.write(limited[i]);
    }

    final formatted = buffer.toString();
    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: formatted.length),
    );
  }
}

class PairingScreen extends StatefulWidget {
  const PairingScreen({super.key});

  @override
  State<PairingScreen> createState() => _PairingScreenState();
}

class _PairingScreenState extends State<PairingScreen> {
  final TextEditingController _codeController = TextEditingController();
  bool _isLoading = false;
  String? _errorMessage;

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _handlePairing() async {
    setState(() {
      _errorMessage = null;
    });

    final qrData = PairingService.instance.parseQrPayload(_codeController.text);
    final targetCode = qrData != null && qrData['code'] != null
        ? qrData['code'] as String
        : _codeController.text;
    final targetHost = qrData != null && qrData['host'] != null
        ? qrData['host'] as String
        : '127.0.0.1';
    final targetPort = qrData != null && qrData['port'] != null
        ? qrData['port'] as int
        : 43211;

    final validation = PairingService.instance.validate(targetCode);
    if (!validation.isValid) {
      setState(() {
        _errorMessage = validation.errorMessage;
      });
      return;
    }

    setState(() {
      _isLoading = true;
    });

    try {
      await PairingService.instance.processPairing(
        pairingCode: validation.normalizedCode,
        host: targetHost,
        port: targetPort,
      );
      await IdentityService.instance.confirmPairing(
        rawPairingCode: validation.normalizedCode,
        desktopHost: targetHost,
        desktopPort: targetPort,
      );

      if (mounted) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => const IdentityScreen()),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString();
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('VINCULACIÓN'),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24.0, vertical: 20.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              const SizedBox(height: 20),
              const Text(
                'Vincular dispositivo',
                style: TextStyle(
                  color: AppTheme.textPrimary,
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                'Introduce el código mostrado\nen Skyventory Desktop:',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textSecondary,
                  fontSize: 14,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 32),

              // Campo de entrada del código de 24 caracteres
              TextField(
                controller: _codeController,
                textAlign: TextAlign.center,
                autofocus: true,
                textCapitalization: TextCapitalization.characters,
                inputFormatters: [
                  PairingCodeInputFormatter(),
                ],
                style: const TextStyle(
                  color: AppTheme.textPrimary,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  letterSpacing: 1.5,
                  fontFamily: 'Courier',
                ),
                decoration: InputDecoration(
                  hintText: 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX',
                  errorText: _errorMessage,
                  errorMaxLines: 2,
                  prefixIcon: const Icon(Icons.qr_code_2, color: AppTheme.textTertiary),
                ),
                onSubmitted: (_) => _handlePairing(),
              ),

              const SizedBox(height: 14),
              const Text(
                'El código contiene 24 caracteres alfanuméricos generados desde Desktop.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textTertiary,
                  fontSize: 11,
                  height: 1.3,
                ),
              ),

              const SizedBox(height: 36),
              CustomButton(
                label: 'Vincular',
                isLoading: _isLoading,
                onPressed: _handlePairing,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

