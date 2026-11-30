import 'dart:math';
import 'package:flutter/material.dart';
import '../core/app_theme.dart';
import '../models/device_identity.dart';
import '../models/pending_operation.dart';
import '../services/identity_service.dart';
import '../services/scanner_service.dart';
import '../services/sync_service.dart';
import 'pairing_screen.dart';

class StockMovementScreen extends StatefulWidget {
  final OperationType operationType; // OperationType.stockIn u OperationType.stockOut

  const StockMovementScreen({
    super.key,
    required this.operationType,
  });

  @override
  State<StockMovementScreen> createState() => _StockMovementScreenState();
}

class _StockMovementScreenState extends State<StockMovementScreen> {
  final _formKey = GlobalKey<FormState>();
  final _codeController = TextEditingController();
  final _descController = TextEditingController();
  final _notesController = TextEditingController();

  int _quantity = 1;
  String _selectedZone = 'Vitrina 1';
  bool _isSaving = false;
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
    _loadIdentity();
  }

  @override
  void dispose() {
    _codeController.dispose();
    _descController.dispose();
    _notesController.dispose();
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

  bool get isEntry => widget.operationType == OperationType.stockIn;

  String get screenTitle => isEntry ? 'REGISTRAR ENTRADA' : 'REGISTRAR SALIDA';
  String get actionLabel => isEntry ? 'Confirmar Entrada de Stock' : 'Confirmar Salida de Stock';
  Color get accentColor => isEntry ? AppTheme.success : AppTheme.danger;

  Future<void> _scanBarcode() async {
    final result = await Navigator.of(context).push<String>(
      MaterialPageRoute(builder: (_) => const QrScannerScreen()),
    );

    if (result != null && result.isNotEmpty) {
      final parsed = ScannerService.instance.parsePayload(result);
      setState(() {
        if (parsed != null) {
          _codeController.text = parsed.sku.isNotEmpty ? parsed.sku : parsed.id;
          _descController.text = parsed.name;
          if (availableZones.contains(parsed.zone)) {
            _selectedZone = parsed.zone;
          }
        } else {
          _codeController.text = result;
        }
      });
    }
  }

  Future<void> _submitMovement() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isSaving = true;
    });

    final code = _codeController.text.trim();
    final description = _descController.text.trim().isNotEmpty
        ? _descController.text.trim()
        : 'Producto $code';
    final notes = _notesController.text.trim();

    final identity = _identity ?? await IdentityService.instance.getIdentity();
    final employeeName = identity.employeeName.isNotEmpty ? identity.employeeName : 'Operador';
    final employeeCode = identity.employeeCode.isNotEmpty
        ? identity.employeeCode
        : IdentityService.generateEmployeeCode(employeeName, identity.deviceId);

    final prefix = isEntry ? 'IN' : 'OUT';
    final opId = '$prefix-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}';

    final op = PendingOperation(
      id: opId,
      type: widget.operationType,
      payload: {
        'product_id': code,
        'codigo': code,
        'product_name': description,
        'quantity': _quantity,
        'zone': _selectedZone,
        'zona': _selectedZone,
        'from_zone': isEntry ? 'Proveedor / Entrada' : _selectedZone,
        'to_zone': isEntry ? _selectedZone : 'Salida / Merma',
        'notes': notes,
        'reason': notes.isNotEmpty ? notes : (isEntry ? 'Entrada manual' : 'Salida manual'),
        'employee_name': employeeName,
        'employee_code': employeeCode,
        'device_id': identity.deviceId,
        'timestamp': DateTime.now().toIso8601String(),
      },
      createdAt: DateTime.now(),
    );

    await DesktopSyncService.instance.enqueueOperation(op);

    // Intento proactivo de sincronización LAN inmediata si hay enlace
    DesktopSyncService.instance.syncPending();

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppTheme.elevatedOf(context),
          content: Row(
            children: [
              Icon(Icons.check_circle_outline, color: accentColor, size: 20),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  '${isEntry ? "Entrada" : "Salida"} de $_quantity uds. registrada',
                  style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 13),
                ),
              ),
            ],
          ),
          duration: const Duration(seconds: 2),
        ),
      );
      Navigator.of(context).pop(true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(screenTitle),
        backgroundColor: AppTheme.bgOf(context),
        elevation: 0,
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
            children: [
              // Banner del tipo de movimiento
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: isEntry ? AppTheme.success.withOpacity(0.12) : AppTheme.danger.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: isEntry ? AppTheme.success.withOpacity(0.3) : AppTheme.danger.withOpacity(0.3),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      isEntry ? Icons.add_circle_outline_rounded : Icons.remove_circle_outline_rounded,
                      color: accentColor,
                      size: 24,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        isEntry
                            ? 'Aumenta el stock en el inventario y kardex de SQLite.'
                            : 'Descuenta stock por concepto de merma, retiro o salida externa.',
                        style: TextStyle(color: accentColor, fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 20),

              // Código / SKU con botón de escáner
              Text(
                'CÓDIGO O SKU DEL PRODUCTO',
                style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8),
              ),
              const SizedBox(height: 6),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _codeController,
                      style: TextStyle(color: AppTheme.textPrimaryOf(context), fontFamily: 'Courier', fontWeight: FontWeight.w600),
                      decoration: InputDecoration(
                        hintText: 'Ej. JOY-001 o escanea QR',
                        hintStyle: TextStyle(color: AppTheme.textTertiaryOf(context)),
                        filled: true,
                        fillColor: AppTheme.surfaceOf(context),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: AppTheme.borderOf(context))),
                        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: AppTheme.borderOf(context))),
                        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: accentColor)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                      validator: (val) => (val == null || val.trim().isEmpty) ? 'Ingresa o escanea un código' : null,
                    ),
                  ),
                  const SizedBox(width: 10),
                  IconButton.filled(
                    style: IconButton.styleFrom(
                      backgroundColor: AppTheme.elevatedOf(context),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8), side: BorderSide(color: AppTheme.borderOf(context))),
                      padding: const EdgeInsets.all(12),
                    ),
                    icon: Icon(Icons.qr_code_scanner_rounded, color: accentColor),
                    tooltip: 'Escanear con cámara',
                    onPressed: _scanBarcode,
                  ),
                ],
              ),

              const SizedBox(height: 16),

              // Descripción
              Text(
                'DESCRIPCIÓN DEL ARTÍCULO',
                style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _descController,
                style: TextStyle(color: AppTheme.textPrimaryOf(context)),
                decoration: InputDecoration(
                  hintText: 'Ej. Anillo Solitario Oro Blanco',
                  hintStyle: TextStyle(color: AppTheme.textTertiaryOf(context)),
                  filled: true,
                  fillColor: AppTheme.surfaceOf(context),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: AppTheme.borderOf(context))),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: AppTheme.borderOf(context))),
                  focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: accentColor)),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                ),
              ),

              const SizedBox(height: 16),

              // Cantidad y Zona
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Selector de Cantidad
                  Expanded(
                    flex: 4,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'CANTIDAD',
                          style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8),
                        ),
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                          decoration: BoxDecoration(
                            color: AppTheme.surfaceOf(context),
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: AppTheme.borderOf(context)),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              IconButton(
                                icon: Icon(Icons.remove, size: 18, color: AppTheme.textPrimaryOf(context)),
                                onPressed: _quantity > 1 ? () => setState(() => _quantity -= 1) : null,
                              ),
                              Text(
                                '$_quantity',
                                style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 16, fontWeight: FontWeight.w700),
                              ),
                              IconButton(
                                icon: Icon(Icons.add, size: 18, color: AppTheme.textPrimaryOf(context)),
                                onPressed: () => setState(() => _quantity += 1),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(width: 12),

                  // Selector de Zona
                  Expanded(
                    flex: 5,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          isEntry ? 'ZONA DESTINO' : 'ZONA ORIGEN',
                          style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8),
                        ),
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          decoration: BoxDecoration(
                            color: AppTheme.surfaceOf(context),
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: AppTheme.borderOf(context)),
                          ),
                          child: DropdownButtonHideUnderline(
                            child: DropdownButton<String>(
                              value: _selectedZone,
                              isExpanded: true,
                              dropdownColor: AppTheme.elevatedOf(context),
                              style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 13, fontWeight: FontWeight.w600),
                              items: availableZones.map((z) => DropdownMenuItem(value: z, child: Text(z))).toList(),
                              onChanged: (val) {
                                if (val != null) setState(() => _selectedZone = val);
                              },
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 16),

              // Motivo / Notas
              Text(
                'MOTIVO / NOTAS ADICIONALES',
                style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _notesController,
                style: TextStyle(color: AppTheme.textPrimaryOf(context)),
                maxLines: 2,
                decoration: InputDecoration(
                  hintText: isEntry ? 'Ej. Factura proveedor #4910' : 'Ej. Merma por daño en exhibición',
                  hintStyle: TextStyle(color: AppTheme.textTertiaryOf(context)),
                  filled: true,
                  fillColor: AppTheme.surfaceOf(context),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: AppTheme.borderOf(context))),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: AppTheme.borderOf(context))),
                  focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(8), borderSide: BorderSide(color: accentColor)),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                ),
              ),

              const SizedBox(height: 28),

              // Botón Guardar
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: accentColor,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    elevation: 0,
                  ),
                  icon: _isSaving
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                      : Icon(isEntry ? Icons.add_box_rounded : Icons.indeterminate_check_box_rounded),
                  label: Text(actionLabel, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                  onPressed: _isSaving ? null : _submitMovement,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
