import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/app_theme.dart';
import '../services/identity_service.dart';
import '../services/pairing_service.dart';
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

/// Pantalla con cámara y visor para escaneo de códigos QR de vinculación
class QrScannerScreen extends StatefulWidget {
  const QrScannerScreen({super.key});

  @override
  State<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends State<QrScannerScreen>
    with WidgetsBindingObserver {
  final MobileScannerController _controller = MobileScannerController(
    detectionSpeed: DetectionSpeed.noDuplicates,
  );
  bool _hasScanned = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (!_controller.value.hasCameraPermission) return;
    switch (state) {
      case AppLifecycleState.resumed:
        _controller.start();
        break;
      case AppLifecycleState.inactive:
      case AppLifecycleState.paused:
      case AppLifecycleState.detached:
      case AppLifecycleState.hidden:
        _controller.stop();
        break;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _controller.dispose();
    super.dispose();
  }

  void _onDetect(BarcodeCapture capture) {
    if (_hasScanned) return;
    for (final barcode in capture.barcodes) {
      final value = barcode.rawValue;
      if (value != null && value.trim().isNotEmpty) {
        _hasScanned = true;
        Navigator.of(context).pop(value.trim());
        break;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        title: const Text('ESCANEAR CÓDIGO QR'),
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            icon: const Icon(Icons.flash_on_rounded),
            tooltip: 'Linterna',
            onPressed: () => _controller.toggleTorch(),
          ),
          IconButton(
            icon: const Icon(Icons.cameraswitch_rounded),
            tooltip: 'Cambiar cámara',
            onPressed: () => _controller.switchCamera(),
          ),
        ],
      ),
      body: Stack(
        alignment: Alignment.center,
        children: [
          MobileScanner(
            controller: _controller,
            onDetect: _onDetect,
            errorBuilder: (context, error, child) {
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.videocam_off_rounded, color: AppTheme.danger, size: 48),
                      const SizedBox(height: 12),
                      Text(
                        error.errorCode == MobileScannerErrorCode.permissionDenied
                            ? 'Permiso de cámara denegado.\nActívalo en los ajustes de tu dispositivo.'
                            : 'No se pudo iniciar la cámara (${error.errorCode.name}).',
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Colors.white, fontSize: 14),
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton.icon(
                        onPressed: () => _controller.start(),
                        icon: const Icon(Icons.refresh_rounded, size: 18),
                        label: const Text('Reintentar'),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
          // Borde guía del escáner
          Container(
            width: 260,
            height: 260,
            decoration: BoxDecoration(
              border: Border.all(color: AppTheme.primary, width: 2.5),
              borderRadius: BorderRadius.circular(16),
            ),
          ),
          Positioned(
            bottom: 40,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              decoration: BoxDecoration(
                color: Colors.black.withOpacity(0.75),
                borderRadius: BorderRadius.circular(20),
              ),
              child: const Text(
                'Apunta al código QR en Skyventory Desktop',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ),
        ],
      ),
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
  final TextEditingController _hostController = TextEditingController();
  final TextEditingController _portController = TextEditingController();

  bool _isLoading = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadInitialNetworkConfig();
  }

  Future<void> _loadInitialNetworkConfig() async {
    final identity = await IdentityService.instance.getIdentity();
    if (mounted) {
      setState(() {
        if (identity.desktopHost != null && identity.desktopHost!.isNotEmpty) {
          _hostController.text = identity.desktopHost!;
        }
        _portController.text = (identity.desktopPort ?? 43211).toString();
      });
    }
  }

  @override
  void dispose() {
    _codeController.dispose();
    _hostController.dispose();
    _portController.dispose();
    super.dispose();
  }

  Future<void> _openQrScanner() async {
    final scanned = await Navigator.of(context).push<String>(
      MaterialPageRoute(builder: (_) => const QrScannerScreen()),
    );

    if (scanned != null && scanned.isNotEmpty && mounted) {
      await _applyScannedPayloadAndPair(scanned);
    }
  }

  Future<void> _applyScannedPayloadAndPair(String rawPayload) async {
    final qrData = PairingService.instance.parseQrPayload(rawPayload);

    String codeToUse = rawPayload;
    String? hostToUse;
    int? portToUse;

    if (qrData != null) {
      if (qrData['code'] != null) {
        codeToUse = qrData['code'] as String;
      }
      if (qrData['host'] != null && (qrData['host'] as String).trim().isNotEmpty) {
        hostToUse = (qrData['host'] as String).trim();
      }
      if (qrData['port'] != null && qrData['port'] is int) {
        portToUse = qrData['port'] as int;
      }
    }

    setState(() {
      _codeController.text = PairingService.instance.formatInput(codeToUse);
      if (hostToUse != null && hostToUse.isNotEmpty) {
        _hostController.text = hostToUse;
      }
      if (portToUse != null) {
        _portController.text = portToUse.toString();
      }
      _errorMessage = null;
    });

    final finalHost = _hostController.text.trim().isNotEmpty
        ? _hostController.text.trim()
        : (hostToUse ?? '192.168.40.13');
    final finalPort = int.tryParse(_portController.text.trim()) ?? (portToUse ?? 43211);

    // Guardar inmediatamente host y port en IdentityService
    await IdentityService.instance.updateDesktopNetwork(
      host: finalHost,
      port: finalPort,
    );

    // Disparar vinculación de inmediato
    await _handlePairing();
  }

  Future<void> _handlePairing() async {
    setState(() {
      _errorMessage = null;
    });

    final rawCode = _codeController.text.trim();
    final qrData = PairingService.instance.parseQrPayload(rawCode);
    final targetCode = (qrData != null && qrData['code'] != null)
        ? qrData['code'] as String
        : rawCode;

    if (qrData != null) {
      if (qrData['host'] != null && (qrData['host'] as String).trim().isNotEmpty) {
        _hostController.text = (qrData['host'] as String).trim();
      }
      if (qrData['port'] != null && qrData['port'] is int) {
        _portController.text = qrData['port'].toString();
      }
    }

    final validation = PairingService.instance.validate(targetCode);
    if (!validation.isValid) {
      setState(() {
        _errorMessage = validation.errorMessage;
      });
      return;
    }

    final rawHost = _hostController.text.trim();
    final targetHost = rawHost.isNotEmpty ? rawHost : '192.168.40.13';
    final targetPort = int.tryParse(_portController.text.trim()) ?? 43211;

    // Guardar host y puerto en IdentityService antes de lanzar la petición HTTP
    // para asegurar que nunca intente conectarse a localhost
    await IdentityService.instance.updateDesktopNetwork(
      host: targetHost,
      port: targetPort,
    );

    setState(() {
      _isLoading = true;
    });

    try {
      await PairingService.instance.processPairing(
        pairingCode: validation.normalizedCode,
        host: targetHost,
        port: targetPort,
      );

      if (mounted) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => const IdentityScreen()),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString().replaceFirst('Exception: ', '');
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

              // Campo de entrada del código de 24 caracteres con escáner QR conectado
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
                  errorMaxLines: 3,
                  prefixIcon: IconButton(
                    icon: const Icon(Icons.qr_code_scanner_rounded, color: AppTheme.primary),
                    tooltip: 'Escanear código QR',
                    onPressed: _isLoading ? null : _openQrScanner,
                  ),
                  suffixIcon: IconButton(
                    icon: const Icon(Icons.camera_alt_outlined, color: AppTheme.textSecondary),
                    tooltip: 'Abrir cámara QR',
                    onPressed: _isLoading ? null : _openQrScanner,
                  ),
                ),
                onSubmitted: (_) => _handlePairing(),
              ),

              const SizedBox(height: 12),
              const Text(
                'El código contiene 24 caracteres alfanuméricos generados desde Desktop o escanea el QR.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textTertiary,
                  fontSize: 11,
                  height: 1.3,
                ),
              ),

              const SizedBox(height: 28),

              // Sección: Ajuste manual de Host / IP y Puerto LAN
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    flex: 3,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Host / IP del servidor',
                          style: TextStyle(
                            color: AppTheme.textSecondary,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _hostController,
                          keyboardType: TextInputType.text,
                          style: const TextStyle(
                            color: AppTheme.textPrimary,
                            fontSize: 13,
                            fontFamily: 'Courier',
                          ),
                          decoration: const InputDecoration(
                            hintText: '192.168.40.13',
                            hintStyle: TextStyle(
                              color: AppTheme.textTertiary,
                              fontFamily: 'Courier',
                            ),
                            prefixIcon: Icon(
                              Icons.lan_outlined,
                              size: 18,
                              color: AppTheme.textTertiary,
                            ),
                            isDense: true,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 2,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Puerto',
                          style: TextStyle(
                            color: AppTheme.textSecondary,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _portController,
                          keyboardType: TextInputType.number,
                          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                          style: const TextStyle(
                            color: AppTheme.textPrimary,
                            fontSize: 13,
                            fontFamily: 'Courier',
                          ),
                          decoration: const InputDecoration(
                            hintText: '43211',
                            hintStyle: TextStyle(
                              color: AppTheme.textTertiary,
                              fontFamily: 'Courier',
                            ),
                            prefixIcon: Icon(
                              Icons.tag,
                              size: 18,
                              color: AppTheme.textTertiary,
                            ),
                            isDense: true,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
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
