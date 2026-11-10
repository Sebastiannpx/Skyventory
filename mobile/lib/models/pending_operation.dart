enum OperationType {
  sale,      // Nueva venta
  stockIn,   // Entrada de stock
  stockOut,  // Salida / Merma / Traslado
  scanAudit, // Verificación física por escáner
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

