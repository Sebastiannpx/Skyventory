import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/app_theme.dart';
import '../models/device_identity.dart';
import '../models/pending_operation.dart';
import '../services/identity_service.dart';
import '../services/sync_service.dart';
import '../widgets/status_badge.dart';
import 'new_sale_screen.dart';
import 'profile_screen.dart';
import 'register_product_screen.dart';
import 'stock_movement_screen.dart';
import 'multifunction_scanner_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  DeviceIdentity? _identity;
  int _pendingCount = 0;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadState();
  }

  Future<void> _loadState() async {
    final identity = await IdentityService.instance.getIdentity();
    final pending = DesktopSyncService.instance.pendingCount;

    if (mounted) {
      setState(() {
        _identity = identity;
        _pendingCount = pending;
        _isLoading = false;
      });
    }
  }

  void _showActionFeedback(String actionName) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: AppTheme.surfaceElevated,
        content: Row(
          children: [
            const Icon(Icons.info_outline, color: AppTheme.primary, size: 18),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Módulo "$actionName" activo (Modo local offline)',
                style: const TextStyle(color: AppTheme.textPrimary, fontSize: 13),
              ),
            ),
          ],
        ),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  void _recordSampleOperation(OperationType type, String actionName) {
    final op = PendingOperation(
      id: 'OP-${DateTime.now().millisecondsSinceEpoch}',
      type: type,
      payload: {
        'action': actionName,
        'timestamp': DateTime.now().toIso8601String(),
        'employee': _identity?.employeeName ?? 'Desconocido',
        'deviceId': _identity?.deviceId ?? 'SV-UNKNOWN',
      },
      createdAt: DateTime.now(),
    );

    DesktopSyncService.instance.enqueueOperation(op);
    setState(() {
      _pendingCount = DesktopSyncService.instance.pendingCount;
    });

    _showActionFeedback(actionName);
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: AppTheme.primary),
        ),
      );
    }

    final employeeName = _identity?.employeeName.isNotEmpty == true
        ? _identity!.employeeName
        : 'Empleado Asignado';
    final deviceId = _identity?.deviceId.isNotEmpty == true
        ? _identity!.deviceId
        : 'SV-XXXXXXXX';

    return Scaffold(
      appBar: AppBar(
        title: const Text('SKV v2.3.0'),
        centerTitle: false,
        actions: [
          _TrafficLightButtons(),
          const SizedBox(width: 6),
          IconButton(
            icon: const Icon(Icons.account_circle_outlined, color: AppTheme.textPrimary),
            tooltip: 'Ver Perfil y QR',
            onPressed: () {
              Navigator.of(context)
                  .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                  .then((_) => _loadState());
            },
          ),
          Padding(
            padding: const EdgeInsets.only(right: 16.0),
            child: StatusBadge(
              isOnline: DesktopSyncService.instance.state == ConnectionStateLAN.connected,
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Ficha de identidad permanente (tocable para ir a Perfil)
              Material(
                color: AppTheme.surface,
                borderRadius: BorderRadius.circular(12),
                child: InkWell(
                  onTap: () {
                    Navigator.of(context)
                        .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                        .then((_) => _loadState());
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16.0),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppTheme.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                employeeName,
                                style: const TextStyle(
                                  color: AppTheme.textPrimary,
                                  fontSize: 18,
                                  fontWeight: FontWeight.w700,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: AppTheme.surfaceElevated,
                                    borderRadius: BorderRadius.circular(4),
                                    border: Border.all(color: AppTheme.border),
                                  ),
                                  child: const Text(
                                    'OPERADOR',
                                    style: TextStyle(
                                      color: AppTheme.textTertiary,
                                      fontSize: 9,
                                      fontWeight: FontWeight.w700,
                                      letterSpacing: 0.8,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                const Icon(Icons.qr_code_2_rounded, size: 20, color: AppTheme.primary),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Dispositivo $deviceId',
                              style: const TextStyle(
                                color: AppTheme.textSecondary,
                                fontSize: 13,
                                fontWeight: FontWeight.w500,
                                fontFamily: 'Courier',
                              ),
                            ),
                            if (_identity?.employeeCode.isNotEmpty == true)
                              Text(
                                _identity!.employeeCode,
                                style: const TextStyle(
                                  color: AppTheme.primary,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  fontFamily: 'Courier',
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),

              const SizedBox(height: 24),

              // Botonera de acciones operativas
              Expanded(
                child: ListView(
                  physics: const BouncingScrollPhysics(),
                  children: [
                    _buildOperationButton(
                      label: 'Escanear producto',
                      icon: Icons.qr_code_scanner_rounded,
                      isHighlighted: true,
                      onTap: () => _recordSampleOperation(OperationType.scanAudit, 'Escanear producto'),
                    ),
                    const SizedBox(height: 12),
                    _buildOperationButton(
                      label: 'Nueva venta',
                      icon: Icons.shopping_cart_outlined,
                      onTap: () {
                        Navigator.of(context)
                            .push(MaterialPageRoute(builder: (_) => const NewSaleScreen()))
                            .then((_) => _loadState());
                      },
                    ),
                    const SizedBox(height: 12),
                    _buildOperationButton(
                      label: 'Entrada',
                      icon: Icons.add_circle_outline_rounded,
                      onTap: () {
                        Navigator.of(context)
                            .push(MaterialPageRoute(builder: (_) => const StockMovementScreen(operationType: OperationType.stockIn)))
                            .then((_) => _loadState());
                      },
                    ),
                    const SizedBox(height: 12),
                    _buildOperationButton(
                      label: 'Salida',
                      icon: Icons.remove_circle_outline_rounded,
                      onTap: () {
                        Navigator.of(context)
                            .push(MaterialPageRoute(builder: (_) => const StockMovementScreen(operationType: OperationType.stockOut)))
                            .then((_) => _loadState());
                      },
                    ),
                    const SizedBox(height: 12),
                    _buildOperationButton(
                      label: 'Registrar producto',
                      icon: Icons.add_box_outlined,
                      onTap: () {
                        Navigator.of(context)
                            .push(MaterialPageRoute(builder: (_) => const RegisterProductScreen()))
                            .then((_) => _loadState());
                      },
                    ),
                  ],
                ),
              ),

              // Pie con contador y botón de sincronización directa por LAN
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceElevated,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.sync_rounded, size: 18, color: AppTheme.textSecondary),
                        const SizedBox(width: 8),
                        const Text(
                          'Pendientes:',
                          style: TextStyle(
                            color: AppTheme.textSecondary,
                            fontSize: 13,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: _pendingCount > 0
                                ? AppTheme.statusOffline.withOpacity(0.2)
                                : AppTheme.border,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            '$_pendingCount',
                            style: TextStyle(
                              color: _pendingCount > 0 ? AppTheme.statusOffline : AppTheme.textPrimary,
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              fontFamily: 'Courier',
                            ),
                          ),
                        ),
                      ],
                    ),
                    ElevatedButton.icon(
                      icon: const Icon(Icons.wifi_protected_setup_rounded, size: 16),
                      label: const Text('Enviar al PC', style: TextStyle(fontSize: 12)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primary,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      onPressed: () async {
                        final synced = await DesktopSyncService.instance.syncPending();
                        await _loadState();
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              backgroundColor: AppTheme.surfaceElevated,
                              content: Text(
                                synced > 0
                                    ? '$synced operación(es) enviada(s) al PC exitosamente.'
                                    : 'Sin operaciones pendientes o no se pudo conectar al PC por LAN.',
                                style: const TextStyle(color: AppTheme.textPrimary, fontSize: 13),
                              ),
                              duration: const Duration(seconds: 2),
                            ),
                          );
                        }
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildOperationButton({
    required String label,
    required IconData icon,
    required VoidCallback onTap,
    bool isHighlighted = false,
  }) {
    return Material(
      color: isHighlighted ? AppTheme.primary : AppTheme.surface,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: isHighlighted ? AppTheme.primary : AppTheme.border,
              width: 1.2,
            ),
          ),
          child: Row(
            children: [
              Icon(
                icon,
                color: isHighlighted ? Colors.white : AppTheme.textPrimary,
                size: 22,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    color: isHighlighted ? Colors.white : AppTheme.textPrimary,
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Icon(
                Icons.chevron_right_rounded,
                color: isHighlighted ? Colors.white70 : AppTheme.textTertiary,
                size: 20,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── BOTONES DE SEMÁFORO ANDROID (Punto 5) ────────────────────────────────────
class _TrafficLightButtons extends StatefulWidget {
  @override
  State<_TrafficLightButtons> createState() => _TrafficLightButtonsState();
}

class _TrafficLightButtonsState extends State<_TrafficLightButtons> {
  bool _isFullscreen = false;

  void _minimize() {
    SystemNavigator.pop(animated: true);
  }

  void _toggleFullscreen() {
    setState(() => _isFullscreen = !_isFullscreen);
    if (_isFullscreen) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    } else {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    }
  }

  void _exitApp() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceElevated,
        title: const Row(children: [
          Icon(Icons.logout_rounded, color: Color(0xFFFF5F56), size: 20),
          SizedBox(width: 10),
          Text('Cerrar sesión', style: TextStyle(color: AppTheme.textPrimary, fontSize: 16, fontWeight: FontWeight.w700)),
        ]),
        content: const Text(
          '¿Deseas cerrar la sesión actual y salir de Skyventory Mobile?',
          style: TextStyle(color: AppTheme.textSecondary, fontSize: 13),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('Cancelar', style: TextStyle(color: AppTheme.textSecondary))),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFFF5F56)),
            onPressed: () {
              Navigator.of(ctx).pop();
              SystemNavigator.pop(animated: false);
            },
            child: const Text('Salir', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        _Dot(color: const Color(0xFFFF5F56), onTap: _exitApp, tooltip: 'Cerrar sesión'),
        const SizedBox(width: 6),
        _Dot(color: const Color(0xFFFFBD2E), onTap: _minimize, tooltip: 'Minimizar'),
        const SizedBox(width: 6),
        _Dot(color: const Color(0xFF27C93F), onTap: _toggleFullscreen, tooltip: _isFullscreen ? 'Restaurar vista' : 'Pantalla completa'),
      ]),
    );
  }
}

class _Dot extends StatelessWidget {
  final Color color;
  final VoidCallback onTap;
  final String tooltip;
  const _Dot({required this.color, required this.onTap, required this.tooltip});

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          width: 13, height: 13,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle, boxShadow: [
            BoxShadow(color: color.withOpacity(0.4), blurRadius: 4, spreadRadius: 1),
          ]),
        ),
      ),
    );
  }
}

