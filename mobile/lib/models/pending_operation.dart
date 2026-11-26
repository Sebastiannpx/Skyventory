enum OperationType {
  sale,         // Nueva venta (SALE)
  stockIn,      // Entrada de stock (STOCK_IN)
  stockOut,     // Salida de stock (STOCK_OUT)
  zoneTransfer, // Cambio de zona (ZONE_TRANSFER)
  scanAudit,    // Verificación física por escáner (SCAN_AUDIT)
  newProduct,   // Registro de nuevo producto desde móvil (NEW_PRODUCT)
}

extension OperationTypeWire on OperationType {
  String get wireName {
    switch (this) {
      case OperationType.sale:
        return 'SALE';
      case OperationType.stockIn:
        return 'STOCK_IN';
      case OperationType.stockOut:
        return 'STOCK_OUT';
      case OperationType.zoneTransfer:
        return 'ZONE_TRANSFER';
      case OperationType.scanAudit:
        return 'SCAN_AUDIT';
      case OperationType.newProduct:
        return 'NEW_PRODUCT';
    }
  }
}

enum SyncStatus {
  pending,  // Guardado localmente, pendiente de enviar a Desktop
  synced,   // Confirmado por Skyventory Desktop
  failed,   // Error de sincronización LAN
}

class PendingOperation {
  final String id;
  final OperationType type;
  final Map<String, dynamic> payload;
  final DateTime createdAt;
  final SyncStatus status;
  final int retryCount;

  const PendingOperation({
    required this.id,
    required this.type,
    required this.payload,
    required this.createdAt,
    this.status = SyncStatus.pending,
    this.retryCount = 0,
  });

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'type': type.name,
      'payload': payload,
      'createdAt': createdAt.toIso8601String(),
      'status': status.name,
      'retryCount': retryCount,
    };
  }

  factory PendingOperation.fromMap(Map<String, dynamic> map) {
    return PendingOperation(
      id: map['id'] as String,
      type: OperationType.values.byName(map['type'] as String),
      payload: Map<String, dynamic>.from(map['payload'] as Map),
      createdAt: DateTime.parse(map['createdAt'] as String),
      status: SyncStatus.values.byName(map['status'] as String? ?? 'pending'),
      retryCount: map['retryCount'] as int? ?? 0,
    );
  }
}

