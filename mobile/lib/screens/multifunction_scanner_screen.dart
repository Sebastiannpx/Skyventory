import 'dart:math';
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/app_theme.dart';
import '../models/device_identity.dart';
import '../models/pending_operation.dart';
import '../services/identity_service.dart';
import '../services/scanner_service.dart';
import '../services/sync_service.dart';
import 'new_sale_screen.dart';

enum ScannerMode {
  sale,          // Modo Venta
  consultation,  // Modo Registro / Consulta de Inventario
  zoneTransfer,  // Modo Cambio de Zona
}

class MultifunctionScannerScreen extends StatefulWidget {
  final ScannerMode initialMode;

  const MultifunctionScannerScreen({
    super.key,
    this.initialMode = ScannerMode.sale,
  });

  @override
  State<MultifunctionScannerScreen> createState() => _MultifunctionScannerScreenState();
}

class _MultifunctionScannerScreenState extends State<MultifunctionScannerScreen>
    with WidgetsBindingObserver {
  late ScannerMode _currentMode;
  final MobileScannerController _scannerController = MobileScannerController(
    detectionSpeed: DetectionSpeed.noDuplicates,
  );

  bool _isProcessing = false;
  DeviceIdentity? _identity;

  static const List<String> availableZones = [
    'Vitrina 1',
    'Vitrina 2',
    'Vitrina Central',
    'Bóveda A',
    'Bóveda B',
    'Bodega Principal',
    'Mostrador',
    'Pasillo A',
    'Corral / Lote',
    'General',
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _currentMode = widget.initialMode;
    _loadIdentity();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (!_scannerController.value.isInitialized) return;
    switch (state) {
      case AppLifecycleState.resumed:
        _scannerController.start();
        break;
      case AppLifecycleState.inactive:
      case AppLifecycleState.paused:
      case AppLifecycleState.detached:
      case AppLifecycleState.hidden:
        _scannerController.stop();
        break;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _scannerController.dispose();
    super.dispose();
  }

  Future<void> _loadIdentity() async {
    final id = await IdentityService.instance.getIdentity();
    if (mounted) {
      setState(() {
        _identity = id;
      });
    }
  }

  void _onDetect(BarcodeCapture capture) {
    if (_isProcessing) return;

    for (final barcode in capture.barcodes) {
      final raw = barcode.rawValue;
      if (raw != null && raw.trim().isNotEmpty) {
        _handleScannedCode(raw.trim());
        break;
      }
    }
  }

  void _handleScannedCode(String raw) {
    final parsed = ScannerService.instance.parsePayload(raw);
    if (parsed == null) return;

    setState(() {
      _isProcessing = true;
    });

    switch (_currentMode) {
      case ScannerMode.sale:
        _handleSaleMode(parsed);
        break;
      case ScannerMode.consultation:
        _handleConsultationMode(parsed);
        break;
      case ScannerMode.zoneTransfer:
        _handleZoneTransferMode(parsed);
        break;
    }
  }

  void _handleSaleMode(ParsedProductQr product) {
    showModalBottomSheet(
      context: context,
      backgroundColor: AppTheme.elevatedOf(context),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
      builder: (ctx) {
        int qty = 1;
        return StatefulBuilder(
          builder: (context, setModalState) {
            final total = product.price * qty;
            return Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(color: AppTheme.primary.withOpacity(0.12), borderRadius: BorderRadius.circular(8)),
                        child: const Icon(Icons.shopping_cart_outlined, color: AppTheme.primary, size: 22),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(product.name, style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 16, fontWeight: FontWeight.w700)),
                            Text('SKU: ${product.sku} | Zona: ${product.zone}', style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11)),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('Precio Unitario: \$${product.price.toStringAsFixed(2)}', style: TextStyle(color: AppTheme.textPrimaryOf(context), fontWeight: FontWeight.w600)),
                      Row(
                        children: [
                          IconButton(
                            icon: Icon(Icons.remove_circle_outline, color: AppTheme.textPrimaryOf(context)),
                            onPressed: qty > 1 ? () => setModalState(() => qty -= 1) : null,
                          ),
                          Text('$qty', style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 16, fontWeight: FontWeight.w700)),
                          IconButton(
                            icon: Icon(Icons.add_circle_outline, color: AppTheme.textPrimaryOf(context)),
                            onPressed: () => setModalState(() => qty += 1),
                          ),
                        ],
                      ),
                    ],
                  ),
                  Divider(color: AppTheme.borderOf(context), height: 24),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('Total Venta:', style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 14)),
                      Text('\$${total.toStringAsFixed(2)}', style: const TextStyle(color: AppTheme.success, fontSize: 20, fontWeight: FontWeight.w800)),
                    ],
                  ),
                  const SizedBox(height: 18),
                  SizedBox(
                    width: double.infinity,
                    height: 48,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primary, foregroundColor: Colors.white),
                      icon: const Icon(Icons.check),
                      label: const Text('Confirmar Venta Rápida', style: TextStyle(fontWeight: FontWeight.w700)),
                      onPressed: () async {
                        final identity = _identity ?? await IdentityService.instance.getIdentity();
                        final empName = identity.employeeName.isNotEmpty ? identity.employeeName : 'Operador';
                        final empCode = identity.employeeCode.isNotEmpty ? identity.employeeCode : IdentityService.generateEmployeeCode(empName, identity.deviceId);

                        final opId = 'SALE-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}';
                        final op = PendingOperation(
                          id: opId,
                          type: OperationType.sale,
                          payload: {
                            'product_id': product.id,
                            'codigo': product.sku,
                            'product_name': product.name,
                            'quantity': qty,
                            'unit_price': product.price,
                            'total_amount': total,
                            'total': total,
                            'precio': product.price,
                            'zone': product.zone,
                            'employee_name': empName,
                            'employee_code': empCode,
                            'device_id': identity.deviceId,
                            'timestamp': DateTime.now().toIso8601String(),
                          },
                          createdAt: DateTime.now(),
                        );

                        await DesktopSyncService.instance.enqueueOperation(op);
                        DesktopSyncService.instance.syncPending();

                        if (context.mounted) {
                          Navigator.of(context).pop();
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              backgroundColor: AppTheme.elevatedOf(context),
                              content: Text('Venta de \$${total.toStringAsFixed(2)} registrada y encolada'),
                              duration: const Duration(seconds: 2),
                            ),
                          );
                        }
                      },
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    ).whenComplete(() {
      setState(() => _isProcessing = false);
    });
  }

  void _handleConsultationMode(ParsedProductQr product) {
    showModalBottomSheet(
      context: context,
      backgroundColor: AppTheme.elevatedOf(context),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
      builder: (ctx) {
        return Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(color: AppTheme.warning.withOpacity(0.15), borderRadius: BorderRadius.circular(8)),
                    child: const Icon(Icons.inventory_2_outlined, color: AppTheme.warning, size: 22),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(product.name, style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 16, fontWeight: FontWeight.w700)),
                        Text('SKU / ID: ${product.sku}', style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 12, fontFamily: 'Courier')),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: AppTheme.surfaceOf(context), borderRadius: BorderRadius.circular(8), border: Border.all(color: AppTheme.borderOf(context))),
                child: Column(
                  children: [
                    Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                      Text('Zona actual:', style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 12)),
                      Text(product.zone, style: TextStyle(color: AppTheme.textPrimaryOf(context), fontWeight: FontWeight.w600)),
                    ]),
                    const SizedBox(height: 8),
                    Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                      Text('Precio asignado:', style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 12)),
                      Text('\$${product.price.toStringAsFixed(2)}', style: const TextStyle(color: AppTheme.success, fontWeight: FontWeight.w700)),
                    ]),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(foregroundColor: AppTheme.textPrimaryOf(context), side: BorderSide(color: AppTheme.borderOf(context))),
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('Cerrar'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primary, foregroundColor: Colors.white),
                      onPressed: () {
                        Navigator.of(context).pop();
                        // Abrir pantalla de venta con datos prellenados
                        Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NewSaleScreen()));
                      },
                      child: const Text('Ir a Vender'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    ).whenComplete(() {
      setState(() => _isProcessing = false);
    });
  }

  void _handleZoneTransferMode(ParsedProductQr product) {
    String destinationZone = availableZones.firstWhere((z) => z != product.zone, orElse: () => 'Bodega Principal');

    showModalBottomSheet(
      context: context,
      backgroundColor: AppTheme.elevatedOf(context),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(16))),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(color: Colors.amber.withOpacity(0.15), borderRadius: BorderRadius.circular(8)),
                        child: const Icon(Icons.transfer_within_a_station_rounded, color: Colors.amber, size: 22),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Traslado de Zona', style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 16, fontWeight: FontWeight.w700)),
                            Text(product.name, style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 12)),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text('Zona Origen: ${product.zone}', style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 13, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 12),
                  Text('SELECCIONA ZONA DESTINO', style: TextStyle(color: AppTheme.textTertiaryOf(context), fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 0.8)),
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    decoration: BoxDecoration(color: AppTheme.surfaceOf(context), borderRadius: BorderRadius.circular(8), border: Border.all(color: AppTheme.borderOf(context))),
                    child: DropdownButtonHideUnderline(
                      child: DropdownButton<String>(
                        value: destinationZone,
                        isExpanded: true,
                        dropdownColor: AppTheme.elevatedOf(context),
                        style: TextStyle(color: AppTheme.textPrimaryOf(context), fontWeight: FontWeight.w600),
                        items: availableZones.map((z) => DropdownMenuItem(value: z, child: Text(z))).toList(),
                        onChanged: (val) {
                          if (val != null) setModalState(() => destinationZone = val);
                        },
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  SizedBox(
                    width: double.infinity,
                    height: 48,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(backgroundColor: Colors.amber.shade700, foregroundColor: Colors.white),
                      icon: const Icon(Icons.check),
                      label: Text('Trasladar a $destinationZone', style: const TextStyle(fontWeight: FontWeight.w700)),
                      onPressed: () async {
                        final identity = _identity ?? await IdentityService.instance.getIdentity();
                        final empName = identity.employeeName.isNotEmpty ? identity.employeeName : 'Operador';
                        final empCode = identity.employeeCode.isNotEmpty ? identity.employeeCode : IdentityService.generateEmployeeCode(empName, identity.deviceId);

                        final opId = 'TRANS-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}';
                        final op = PendingOperation(
                          id: opId,
                          type: OperationType.zoneTransfer,
                          payload: {
                            'product_id': product.id,
                            'codigo': product.sku,
                            'product_name': product.name,
                            'source_zone': product.zone,
                            'target_zone': destinationZone,
                            'from_zone': product.zone,
                            'to_zone': destinationZone,
                            'employee_name': empName,
                            'employee_code': empCode,
                            'device_id': identity.deviceId,
                            'timestamp': DateTime.now().toIso8601String(),
                          },
                          createdAt: DateTime.now(),
                        );

                        await DesktopSyncService.instance.enqueueOperation(op);
                        DesktopSyncService.instance.syncPending();

                        if (context.mounted) {
                          Navigator.of(context).pop();
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              backgroundColor: AppTheme.elevatedOf(context),
                              content: Text('Traslado a $destinationZone registrado con éxito'),
                              duration: const Duration(seconds: 2),
                            ),
                          );
                        }
                      },
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    ).whenComplete(() {
      setState(() => _isProcessing = false);
    });
  }

  void _showManualEntryDialog() {
    final textController = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.elevatedOf(context),
        title: Text('Ingresar Código o Payload', style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 16)),
        content: TextField(
          controller: textController,
          autofocus: true,
          style: TextStyle(color: AppTheme.textPrimaryOf(context), fontFamily: 'Courier'),
          decoration: InputDecoration(hintText: 'Ej. JOY-001 o SV1|...', hintStyle: TextStyle(color: AppTheme.textTertiaryOf(context))),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('Cancelar')),
          ElevatedButton(
            onPressed: () {
              final val = textController.text.trim();
              Navigator.of(ctx).pop();
              if (val.isNotEmpty) _handleScannedCode(val);
            },
            child: const Text('Procesar'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        title: const Text('ESCÁNER MULTIFUNCIÓN'),
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        actions: [
          IconButton(icon: const Icon(Icons.keyboard), tooltip: 'Entrada manual', onPressed: _showManualEntryDialog),
          IconButton(icon: const Icon(Icons.flash_on_rounded), tooltip: 'Linterna', onPressed: () => _scannerController.toggleTorch()),
          IconButton(icon: const Icon(Icons.cameraswitch_rounded), tooltip: 'Cambiar cámara', onPressed: () => _scannerController.switchCamera()),
        ],
      ),
      body: Column(
        children: [
          // Selector de Modo de Escaneo
          Container(
            color: AppTheme.surfaceOf(context),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Row(
              children: [
                _buildModeTab('Venta', Icons.shopping_cart_outlined, ScannerMode.sale, AppTheme.primary),
                const SizedBox(width: 8),
                _buildModeTab('Consulta', Icons.search_rounded, ScannerMode.consultation, AppTheme.warning),
                const SizedBox(width: 8),
                _buildModeTab('Cambio Zona', Icons.near_me_outlined, ScannerMode.zoneTransfer, Colors.amber.shade700),
              ],
            ),
          ),

          // Visor de Cámara
          Expanded(
            child: Stack(
              alignment: Alignment.center,
              children: [
                MobileScanner(
                  controller: _scannerController,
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
                              onPressed: () => _scannerController.start(),
                              icon: const Icon(Icons.refresh_rounded, size: 18),
                              label: const Text('Reintentar'),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
                Container(
                  width: 250,
                  height: 250,
                  decoration: BoxDecoration(
                    border: Border.all(
                      color: _currentMode == ScannerMode.sale
                          ? AppTheme.primary
                          : _currentMode == ScannerMode.consultation
                              ? AppTheme.warning
                              : Colors.amber,
                      width: 2.5,
                    ),
                    borderRadius: BorderRadius.circular(16),
                  ),
                ),
                Positioned(
                  bottom: 24,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(20)),
                    child: Text(
                      _currentMode == ScannerMode.sale
                          ? 'Apunta al QR para VENTA directa'
                          : _currentMode == ScannerMode.consultation
                              ? 'Apunta al QR para CONSULTAR datos'
                              : 'Apunta al QR para TRASLADAR de zona',
                      style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildModeTab(String label, IconData icon, ScannerMode mode, Color activeColor) {
    final isSelected = _currentMode == mode;
    return Expanded(
      child: InkWell(
        onTap: () => setState(() => _currentMode = mode),
        borderRadius: BorderRadius.circular(8),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: isSelected ? activeColor.withOpacity(0.18) : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: isSelected ? activeColor : AppTheme.borderOf(context)),
          ),
          child: Column(
            children: [
              Icon(icon, size: 18, color: isSelected ? activeColor : AppTheme.textTertiaryOf(context)),
              const SizedBox(height: 2),
              Text(
                label,
                style: TextStyle(
                  color: isSelected ? activeColor : AppTheme.textSecondaryOf(context),
                  fontSize: 10,
                  fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
