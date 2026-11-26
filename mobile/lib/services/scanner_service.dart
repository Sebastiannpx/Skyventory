import 'dart:convert';

/// Información estructurada y determinista de un producto escaneado mediante QR / Código de barras.
class ParsedProductQr {
  final String id;
  final String sku;
  final String name;
  final double price;
  final String zone;
  final String? table;
  final int version;

  const ParsedProductQr({
    required this.id,
    required this.sku,
    required this.name,
    this.price = 0.0,
    this.zone = 'Principal',
    this.table,
    this.version = 1,
  });

  /// Serializa a formato JSON compacto ISO/IEC 18004
  String toJsonPayload() {
    return jsonEncode({
      'v': version,
      't': 'item',
      'id': id,
      if (table != null) 'tb': table,
      'n': name,
      's': sku,
      'p': price,
      'z': zone,
    });
  }

  /// Serializa a formato URI estructurada de alta densidad (SV1|id|sku|nombre|precio|zona)
  String toPipeUri() {
    return 'SV1|$id|$sku|$name|$price|$zone';
  }
}

/// Contrato y servicio de escáner multifunción de códigos QR y de barras.
///
/// Soporta decodificación offline determinista:
/// 1. Formato Pipe URI: `SV1|id|sku|nombre|precio|zona`
/// 2. Formato JSON compacto: `{"v":1,"t":"item","id":"...","n":"...","s":"...","p":...,"z":"..."}`
/// 3. Código simple (SKU / Barcode estándar) con fallback
class ScannerService {
  static final ScannerService instance = ScannerService._internal();
  ScannerService._internal();

  /// Decodifica de forma determinista el contenido sin conexión a internet
  ParsedProductQr? parsePayload(String raw) {
    final clean = raw.trim();
    if (clean.isEmpty) return null;

    // 1. Formato URI Pipe SV1
    if (clean.startsWith('SV1|')) {
      final parts = clean.split('|');
      if (parts.length >= 6) {
        return ParsedProductQr(
          id: parts[1].trim(),
          sku: parts[2].trim(),
          name: parts[3].trim(),
          price: double.tryParse(parts[4].trim()) ?? 0.0,
          zone: parts[5].trim().isNotEmpty ? parts[5].trim() : 'Principal',
        );
      }
    }

    // 2. Formato JSON compacto
    if (clean.startsWith('{') && clean.endsWith('}')) {
      try {
        final map = jsonDecode(clean) as Map<String, dynamic>;
        final id = (map['id'] ?? map['s'] ?? '').toString();
        final sku = (map['s'] ?? map['sku'] ?? map['codigo'] ?? id).toString();
        final name = (map['n'] ?? map['name'] ?? map['descripcion'] ?? 'Producto').toString();
        final price = (map['p'] is num) ? (map['p'] as num).toDouble() : (double.tryParse('${map['p']}') ?? 0.0);
        final zone = (map['z'] ?? map['zona'] ?? 'Principal').toString();
        final table = map['tb']?.toString();
        final version = (map['v'] as int?) ?? 1;

        if (id.isNotEmpty) {
          return ParsedProductQr(
            id: id,
            sku: sku,
            name: name,
            price: price,
            zone: zone,
            table: table,
            version: version,
          );
        }
      } catch (_) {}
    }

    // 3. Fallback código simple / SKU
    if (clean.length >= 2) {
      return ParsedProductQr(
        id: clean,
        sku: clean,
        name: 'Producto $clean',
      );
    }

    return null;
  }

  /// Limpia y valida el código de producto leído
  bool isValidProductBarcode(String raw) {
    final trimmed = raw.trim();
    return trimmed.isNotEmpty && trimmed.length >= 2 && trimmed.length <= 128;
  }
}
