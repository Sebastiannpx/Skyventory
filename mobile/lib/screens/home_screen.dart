import 'package:flutter/material.dart';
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
        backgroundColor: AppTheme.elevatedOf(context),
        content: Row(
          children: [
            const Icon(Icons.info_outline, color: AppTheme.primary, size: 18),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Módulo "$actionName" activo (Modo local offline)',
                style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 13),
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
        title: const Text('SKV v2.3.1'),
        centerTitle: false,
        actions: [
          IconButton(
            icon: Icon(Icons.account_circle_outlined, color: AppTheme.textPrimaryOf(context)),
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
                color: AppTheme.surfaceOf(context),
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
                      border: Border.all(color: AppTheme.borderOf(context)),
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
                                style: TextStyle(
                                  color: AppTheme.textPrimaryOf(context),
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
                                    color: AppTheme.elevatedOf(context),
                                    borderRadius: BorderRadius.circular(4),
                                    border: Border.all(color: AppTheme.borderOf(context)),
                                  ),
                                  child: Text(
                                    'OPERADOR',
                                    style: TextStyle(
                                      color: AppTheme.textTertiaryOf(context),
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
                              style: TextStyle(
                                color: AppTheme.textSecondaryOf(context),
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
                      onTap: () {
                        Navigator.of(context)
                            .push(MaterialPageRoute(builder: (_) => const MultifunctionScannerScreen()))
                            .then((_) => _loadState());
                      },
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
                  color: AppTheme.elevatedOf(context),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppTheme.borderOf(context)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.sync_rounded, size: 18, color: AppTheme.textSecondaryOf(context)),
                        const SizedBox(width: 8),
                        Text(
                          'Pendientes:',
                          style: TextStyle(
                            color: AppTheme.textSecondaryOf(context),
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
                                : AppTheme.borderOf(context),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            '$_pendingCount',
                            style: TextStyle(
                              color: _pendingCount > 0 ? AppTheme.statusOffline : AppTheme.textPrimaryOf(context),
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
                              backgroundColor: AppTheme.elevatedOf(context),
                              content: Text(
                                synced > 0
                                    ? '$synced operación(es) enviada(s) al PC exitosamente.'
                                    : 'Sin operaciones pendientes o no se pudo conectar al PC por LAN.',
                                style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 13),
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
      color: isHighlighted ? AppTheme.primary : AppTheme.surfaceOf(context),
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: isHighlighted ? AppTheme.primary : AppTheme.borderOf(context),
              width: 1.2,
            ),
          ),
          child: Row(
            children: [
              Icon(
                icon,
                color: isHighlighted ? Colors.white : AppTheme.textPrimaryOf(context),
                size: 22,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    color: isHighlighted ? Colors.white : AppTheme.textPrimaryOf(context),
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Icon(
                Icons.chevron_right_rounded,
                color: isHighlighted ? Colors.white70 : AppTheme.textTertiaryOf(context),
                size: 20,
              ),
            ],
          ),
        ),
      ),
    );
  }
}



