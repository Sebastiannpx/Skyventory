import 'dart:math';
import 'package:flutter/material.dart';
import '../core/app_theme.dart';
import '../models/device_identity.dart';
import '../models/pending_operation.dart';
import '../services/identity_service.dart';
import '../services/sync_service.dart';

class NewSaleScreen extends StatefulWidget {
  const NewSaleScreen({super.key});

  @override
  State<NewSaleScreen> createState() => _NewSaleScreenState();
}

class _NewSaleScreenState extends State<NewSaleScreen> {
  final _formKey = GlobalKey<FormState>();
  final _codeController = TextEditingController();
  final _descController = TextEditingController();
  final _priceController = TextEditingController();
  final _notesController = TextEditingController();

  int _quantity = 1;
  double _total = 0.0;
  bool _isSaving = false;
  DeviceIdentity? _identity;

  @override
  void initState() {
    super.initState();
    _loadIdentity();
    _priceController.addListener(_recalculateTotal);
  }

  @override
  void dispose() {
    _codeController.dispose();
    _descController.dispose();
    _priceController.dispose();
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

  void _recalculateTotal() {
    final price = double.tryParse(_priceController.text.replaceAll(',', '.')) ?? 0.0;
    setState(() {
      _total = price * _quantity;
    });
  }

  void _incrementQty() {
    setState(() {
      _quantity += 1;
      _recalculateTotal();
    });
  }

  void _decrementQty() {
    if (_quantity > 1) {
      setState(() {
        _quantity -= 1;
        _recalculateTotal();
      });
    }
  }

  Future<void> _submitSale() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isSaving = true;
    });

    final code = _codeController.text.trim();
    final description = _descController.text.trim().isNotEmpty
        ? _descController.text.trim()
        : 'Producto $code';
    final price = double.tryParse(_priceController.text.replaceAll(',', '.')) ?? 0.0;
    final notes = _notesController.text.trim();

    final identity = _identity ?? await IdentityService.instance.getIdentity();
    final employeeName = identity.employeeName.isNotEmpty ? identity.employeeName : 'Operador';
    final employeeCode = identity.employeeCode.isNotEmpty
        ? identity.employeeCode
        : IdentityService.generateEmployeeCode(employeeName, identity.deviceId);

    final opId = 'SALE-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}';

    final op = PendingOperation(
      id: opId,
      type: OperationType.sale,
      payload: {
        'product_id': code,
        'product_name': description,
        'quantity': _quantity,
        'unit_price': price,
        'total_amount': _total,
        'employee_name': employeeName,
        'employee_code': employeeCode,
        'device_id': identity.deviceId,
        'notes': notes,
        'timestamp': DateTime.now().toIso8601String(),
      },
      createdAt: DateTime.now(),
    );

    // Guardar en cola local
    await DesktopSyncService.instance.enqueueOperation(op);

    // Intentar envío inmediato por LAN al PC si hay conexión
    final synced = await DesktopSyncService.instance.syncPending();

    if (mounted) {
      setState(() {
        _isSaving = false;
      });

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppTheme.surfaceElevated,
          content: Row(
            children: [
              Icon(
                synced > 0 ? Icons.check_circle_rounded : Icons.cloud_off_rounded,
                color: synced > 0 ? AppTheme.statusOnline : AppTheme.statusOffline,
                size: 20,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  synced > 0
                      ? 'Venta de \$$_total enviada y registrada en PC.'
                      : 'Venta de \$$_total guardada localmente (pendiente LAN).',
                  style: const TextStyle(color: AppTheme.textPrimary, fontSize: 13),
                ),
              ),
            ],
          ),
          duration: const Duration(seconds: 3),
        ),
      );

      Navigator.of(context).pop(true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final employeeName = _identity?.employeeName.isNotEmpty == true
        ? _identity!.employeeName
        : 'Cargando...';
    final employeeCode = _identity?.employeeCode.isNotEmpty == true
        ? _identity!.employeeCode
        : '';

    return Scaffold(
      appBar: AppBar(
        title: const Text('NUEVA VENTA'),
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 16.0),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Identificación del vendedor
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppTheme.surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppTheme.border),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.badge_outlined, color: AppTheme.primary, size: 20),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Vendedor: $employeeName',
                              style: const TextStyle(
                                color: AppTheme.textPrimary,
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            if (employeeCode.isNotEmpty)
                              Text(
                                'Código: $employeeCode',
                                style: const TextStyle(
                                  color: AppTheme.textSecondary,
                                  fontSize: 12,
                                  fontFamily: 'Courier',
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 20),

                // Código o identificador del producto
                const Text(
                  'CÓDIGO DE PRODUCTO',
                  style: TextStyle(
                    color: AppTheme.textSecondary,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 6),
                TextFormField(
                  controller: _codeController,
                  textCapitalization: TextCapitalization.characters,
                  decoration: InputDecoration(
                    hintText: 'Ej: JOY-100 o Código de barras',
                    prefixIcon: const Icon(Icons.qr_code_rounded, color: AppTheme.textSecondary, size: 20),
                    filled: true,
                    fillColor: AppTheme.surface,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: const BorderSide(color: AppTheme.border),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: const BorderSide(color: AppTheme.border),
                    ),
                  ),
                  validator: (val) {
                    if (val == null || val.trim().isEmpty) {
                      return 'Por favor ingresa el código del producto.';
                    }
                    return null;
                  },
                ),

                const SizedBox(height: 16),

                // Descripción opcional
                const Text(
                  'DESCRIPCIÓN DEL PRODUCTO',
                  style: TextStyle(
                    color: AppTheme.textSecondary,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 6),
                TextFormField(
                  controller: _descController,
                  decoration: InputDecoration(
                    hintText: 'Ej: Anillo Oro 18k / Cadena',
                    prefixIcon: const Icon(Icons.label_outline_rounded, color: AppTheme.textSecondary, size: 20),
                    filled: true,
                    fillColor: AppTheme.surface,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: const BorderSide(color: AppTheme.border),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: const BorderSide(color: AppTheme.border),
                    ),
                  ),
                ),

                const SizedBox(height: 16),

                // Cantidad y Precio unitario
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Selector de Cantidad
                    Expanded(
                      flex: 4,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'CANTIDAD',
                            style: TextStyle(
                              color: AppTheme.textSecondary,
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.8,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Container(
                            height: 54,
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            decoration: BoxDecoration(
                              color: AppTheme.surface,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AppTheme.border),
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                IconButton(
                                  icon: const Icon(Icons.remove, size: 18),
                                  onPressed: _decrementQty,
                                  color: AppTheme.textPrimary,
                                ),
                                Text(
                                  '$_quantity',
                                  style: const TextStyle(
                                    color: AppTheme.textPrimary,
                                    fontSize: 18,
                                    fontWeight: FontWeight.w700,
                                    fontFamily: 'Courier',
                                  ),
                                ),
                                IconButton(
                                  icon: const Icon(Icons.add, size: 18),
                                  onPressed: _incrementQty,
                                  color: AppTheme.primary,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(width: 14),

                    // Precio Unitario
                    Expanded(
                      flex: 5,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'PRECIO UNITARIO (\$)',
                            style: TextStyle(
                              color: AppTheme.textSecondary,
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.8,
                            ),
                          ),
                          const SizedBox(height: 6),
                          TextFormField(
                            controller: _priceController,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: InputDecoration(
                              hintText: '0.00',
                              prefixText: '\$ ',
                              filled: true,
                              fillColor: AppTheme.surface,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: const BorderSide(color: AppTheme.border),
                              ),
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: const BorderSide(color: AppTheme.border),
                              ),
                            ),
                            validator: (val) {
                              if (val == null || val.trim().isEmpty) {
                                return 'Ingresa el precio';
                              }
                              final num = double.tryParse(val.replaceAll(',', '.'));
                              if (num == null || num <= 0) {
                                return 'Precio inválido';
                              }
                              return null;
                            },
                          ),
                        ],
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: 24),

                // Tarjeta Total a Cobrar
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [
                        AppTheme.primary.withOpacity(0.12),
                        AppTheme.surfaceElevated,
                      ],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.primary.withOpacity(0.3)),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'TOTAL DE LA VENTA:',
                        style: TextStyle(
                          color: AppTheme.textSecondary,
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.0,
                        ),
                      ),
                      Text(
                        '\$${_total.toStringAsFixed(2)}',
                        style: const TextStyle(
                          color: AppTheme.statusOnline,
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                          fontFamily: 'Courier',
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 28),

                // Botón Confirmar Venta
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: ElevatedButton.icon(
                    icon: _isSaving
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                          )
                        : const Icon(Icons.check_circle_rounded),
                    label: Text(
                      _isSaving ? 'REGISTRANDO...' : 'CONFIRMAR Y REGISTRAR VENTA',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.8,
                      ),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primary,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    onPressed: _isSaving ? null : _submitSale,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

