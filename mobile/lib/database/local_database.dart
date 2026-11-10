import '../models/pending_operation.dart';

/// Capa de abstracción para la base de datos local SQLite de Mobile.
/// 
/// Esquema de persistencia local:
/// 1. `local_products`: Copia local del catálogo de productos para consulta offline.
/// 2. `sync_queue`: Operaciones (ventas, entradas, salidas) pendientes de envío a Desktop.
/// 3. `audit_log`: Registro local de escaneos e inspecciones físicas.
class LocalDatabaseService {
  static final LocalDatabaseService instance = LocalDatabaseService._internal();
  LocalDatabaseService._internal();

  bool _isInitialized = false;
  bool get isInitialized => _isInitialized;

  final List<PendingOperation> _mockPersistedOperations = [];

  Future<void> initialize() async {
    if (_isInitialized) return;
    // En runtime real con sqflite: openDatabase(path, version: 1, onCreate: ...)
    _isInitialized = true;
  }

  Future<void> saveOperation(PendingOperation operation) async {
    await initialize();
    _mockPersistedOperations.add(operation);
  }

  Future<List<PendingOperation>> getPendingOperations() async {
    await initialize();
    return _mockPersistedOperations
        .where((op) => op.status == SyncStatus.pending)
        .toList();
  }

  Future<int> countPendingOperations() async {
    await initialize();
    return _mockPersistedOperations
        .where((op) => op.status == SyncStatus.pending)
        .length;
  }
}

