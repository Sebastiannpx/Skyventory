/// Contrato y servicio de escáner de códigos de barra (EAN-13, Code128) y QR.
/// 
/// Diseñado para operar 100% offline sin servicios de nube:
/// - Lectura por cámara integrada de Android.
/// - Compatibilidad con lectores de código de barras industriales/láser vía teclado (KeyEvents).
class ScannerService {
  static final ScannerService instance = ScannerService._internal();
  ScannerService._internal();

  /// Simula o procesa un código capturado por la cámara
  Future<String?> parseBarcodeFromCamera() async {
    // Preparado para el plugin de cámara offline (mobile_scanner / camera) en v2.1.0
    return null;
  }

  /// Limpia y valida el código de producto leído
  bool isValidProductBarcode(String raw) {
    final trimmed = raw.trim();
    return trimmed.isNotEmpty && trimmed.length >= 3 && trimmed.length <= 48;
  }
}

