import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/pending_operation.dart';
import 'identity_service.dart';

enum ConnectionStateLAN {
  offline,
  searchingDesktop,
  syncing,
  connected,
  error,
}

/// Servicio encargado de la comunicación por LAN/Wi-Fi y sincronización
/// de operaciones pendientes con Skyventory Desktop V2.0.0.
class DesktopSyncService {
  static final DesktopSyncService instance = DesktopSyncService._internal();
  DesktopSyncService._internal();

  ConnectionStateLAN _state = ConnectionStateLAN.offline;
  ConnectionStateLAN get state => _state;

  final List<PendingOperation> _pendingQueue = [];
  List<PendingOperation> get pendingQueue => List.unmodifiable(_pendingQueue);

  int get pendingCount => _pendingQueue.where((op) => op.status == SyncStatus.pending).length;

  /// Registra una operación local en la cola offline
  Future<void> enqueueOperation(PendingOperation operation) async {
    _pendingQueue.add(operation);
  }

  /// Intento de descubrimiento y comprobación de salud contra Desktop
  Future<bool> probeDesktopConnection({String? host, int? port}) async {
    final identity = await IdentityService.instance.getIdentity();
    final targetHost = host ?? identity.desktopHost ?? '127.0.0.1';
    final targetPort = port ?? identity.desktopPort ?? 43211;

    final url = Uri.parse('http://$targetHost:$targetPort/api/v1/health');

    try {
      _state = ConnectionStateLAN.searchingDesktop;
      final res = await http.get(url).timeout(const Duration(seconds: 2));

      if (res.statusCode == 200) {
        _state = ConnectionStateLAN.connected;
        return true;
      }
    } catch (_) {
      _state = ConnectionStateLAN.offline;
    }

    _state = ConnectionStateLAN.offline;
    return false;
  }

  /// Procesa las operaciones encoladas cuando se restablece la conexión LAN.
  /// Si la conexión se pierde a mitad de la solicitud HTTP, todas las operaciones
  /// quedan como PENDING para reintento — no se elimina ninguna de la cola.
  Future<int> syncPending() async {
    final pendingOps = _pendingQueue.where((op) => op.status == SyncStatus.pending).toList();
    if (pendingOps.isEmpty) return 0;

    final identity = await IdentityService.instance.getIdentity();
    final host = identity.desktopHost ?? '127.0.0.1';
    final port = identity.desktopPort ?? 43211;

    final isAlive = await probeDesktopConnection(host: host, port: port);
    if (!isAlive) {
      _state = ConnectionStateLAN.offline;
      return 0; // Mantener datos en cola — sin pérdida
    }

    _state = ConnectionStateLAN.syncing;
    final url = Uri.parse('http://$host:$port/api/v1/sync');

    try {
      final payload = {
        'operations': pendingOps.map((op) => {
          'operation_id': op.id,
          'type': op.type.wireName,
          'product_id': op.payload['product_id'] ?? op.payload['action'] ?? op.payload['codigo'],
          'quantity': op.payload['quantity'] ?? 1,
          'timestamp': op.createdAt.toIso8601String(),
          'payload': op.payload
        }).toList()
      };

      final response = await http.post(
        url,
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': identity.deviceId,
          'X-Pairing-Token': identity.pairingToken ?? ''
        },
        body: jsonEncode(payload),
      ).timeout(
        const Duration(seconds: 10),
        onTimeout: () {
          // Timeout = conexión perdida a mitad del envío: NO tocar la cola
          _state = ConnectionStateLAN.offline;
          throw Exception('Timeout: conexión perdida. Las operaciones permanecen pendientes para reintento.');
        },
      );

      if (response.statusCode != 200) {
        _state = ConnectionStateLAN.error;
        return 0; // No tocar la cola — el servidor podría no haber procesado nada
      }

      final data = jsonDecode(response.body) as Map<String, dynamic>;
      final results = (data['results'] as List?) ?? [];

      int confirmedCount = 0;
      for (final r in results) {
        final opId = r['operation_id'];
        final status = r['status'];

        // Solo eliminar de la cola si el servidor confirmó explícitamente
        if (status == 'SYNCED' || status == 'ALREADY_SYNCED') {
          _pendingQueue.removeWhere((item) => item.id == opId);
          confirmedCount++;
        }
        // FAILED o CONFLICT: mantener en cola para que el usuario decida
      }

      _state = confirmedCount > 0 ? ConnectionStateLAN.connected : ConnectionStateLAN.error;
      return confirmedCount;
    } catch (_) {
      // Cualquier excepción de red: mantener todos los datos en cola sin modificar
      _state = ConnectionStateLAN.offline;
      return 0;
    }
  }

  /// Obtiene el catálogo de productos desde Skyventory Desktop para consulta offline
  Future<List<Map<String, dynamic>>> fetchProductsCatalog() async {
    final identity = await IdentityService.instance.getIdentity();
    final host = identity.desktopHost ?? '127.0.0.1';
    final port = identity.desktopPort ?? 43211;

    final url = Uri.parse('http://$host:$port/api/v1/products');
    try {
      final res = await http.get(
        url,
        headers: {
          'X-Device-Id': identity.deviceId,
          'X-Pairing-Token': identity.pairingToken ?? '',
        },
      ).timeout(const Duration(seconds: 4));

      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final list = (data['products'] as List?)?.cast<Map<String, dynamic>>() ?? [];
        return list;
      }
    } catch (_) {}
    return [];
  }
}
