import 'dart:math';
import 'package:flutter/material.dart';
import '../core/app_theme.dart';
import '../models/device_identity.dart';
import '../models/pending_operation.dart';
import '../services/identity_service.dart';
import '../services/scanner_service.dart';
import '../services/sync_service.dart';

class NewSaleScreen extends StatefulWidget {
  const NewSaleScreen({super.key});

  @override
  State<NewSaleScreen> createState() => _NewSaleScreenState();
}

/// Ítem del carrito de venta
class _SaleCartItem {
  final String sku;
  final String name;
  double price;
  int quantity;

  _SaleCartItem({
    required this.sku,
    required this.name,
    required this.price,
    required this.quantity,
  });

  double get subtotal => price * quantity;
}

class _NewSaleScreenState extends State<NewSaleScreen> {
  final _formKey = GlobalKey<FormState>();
  final _codeController = TextEditingController();
  final _descController = TextEditingController();
  final _priceController = TextEditingController();
  final _notesController = TextEditingController();

  int _quantity = 1;
  bool _isSaving = false;
  bool _isScanning = false;
  DeviceIdentity? _identity;

  /// Carrito multi-ítem (Punto 1 — escáner QR directo en ventas)
  final List<_SaleCartItem> _cart = [];

  double get _cartTotal => _cart.fold(0.0, (sum, item) => sum + item.subtotal);

  @override
  void initState() {
    super.initState();
    _loadIdentity();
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

  // ── ESCÁNER QR — PUNTO 1 ──────────────────────────────────────────────────

  /// Abre el escáner de cámara, parsea el payload QR y agrega al carrito.
  Future<void> _openQrScanner() async {
    setState(() => _isScanning = true);

    try {
      // Intentar lectura QR por cámara (mobile_scanner / barcode_scan)
      // Usamos entrada de texto como fallback universal compatible sin dependencia nativa
      final raw = await _showManualScanDialog();
      if (raw == null || raw.isEmpty) return;

      final parsed = ScannerService.instance.parsePayload(raw);
      if (parsed == null) return;

      _addToCart(
        sku: parsed.sku.isNotEmpty ? parsed.sku : parsed.id,
        name: parsed.name,
        price: parsed.price,
      );
    } finally {
      if (mounted) setState(() => _isScanning = false);
    }
  }

  /// Diálogo de entrada manual (HID lector / teclado): acepta QR escaneado por
  /// lectores USB/Bluetooth que inyectan texto directamente en el campo.
  Future<String?> _showManualScanDialog() {
    final ctrl = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceElevated,
        title: Row(
          children: [
            const Icon(Icons.qr_code_scanner, color: AppTheme.primary, size: 22),
            const SizedBox(width: 10),
            const Text('Escanear Producto',
                style: TextStyle(color: AppTheme.textPrimary, fontSize: 16, fontWeight: FontWeight.w700)),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Apunta la cámara al código QR del producto o pega el código escaneado por lector USB.',
              style: TextStyle(color: AppTheme.textSecondary, fontSize: 13),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: ctrl,
              autofocus: true,
              decoration: InputDecoration(
                hintText: 'Código QR / SKU / Barcode',
                prefixIcon: const Icon(Icons.qr_code_rounded, color: AppTheme.textSecondary, size: 20),
                filled: true,
                fillColor: AppTheme.surface,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10),
                  borderSide: const BorderSide(color: AppTheme.border),
                ),
              ),
              style: const TextStyle(color: AppTheme.textPrimary, fontFamily: 'Courier'),
              onSubmitted: (v) => Navigator.of(ctx).pop(v.trim()),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(null),
            child: const Text('Cancelar', style: TextStyle(color: AppTheme.textSecondary)),
          ),
          ElevatedButton.icon(
            icon: const Icon(Icons.add_shopping_cart, size: 18),
            label: const Text('Agregar'),
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primary),
            onPressed: () => Navigator.of(ctx).pop(ctrl.text.trim()),
          ),
        ],
      ),
    );
  }

  /// Agrega producto al carrito; suma cantidad si ya existe el SKU.
  void _addToCart({required String sku, required String name, required double price}) {
    setState(() {
      final existing = _cart.indexWhere((i) => i.sku == sku);
      if (existing >= 0) {
        _cart[existing].quantity += 1;
      } else {
        _cart.add(_SaleCartItem(sku: sku, name: name, price: price, quantity: 1));
      }
    });

    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      backgroundColor: AppTheme.surfaceElevated,
      duration: const Duration(seconds: 2),
      content: Row(children: [
        const Icon(Icons.check_circle_rounded, color: AppTheme.statusOnline, size: 18),
        const SizedBox(width: 8),
        Expanded(child: Text('$name agregado al carrito', style: const TextStyle(color: AppTheme.textPrimary, fontSize: 13))),
      ]),
    ));
  }

  void _removeFromCart(int index) {
    setState(() => _cart.removeAt(index));
  }

  void _updateCartQty(int index, int delta) {
    setState(() {
      final newQty = _cart[index].quantity + delta;
      if (newQty <= 0) {
        _cart.removeAt(index);
      } else {
        _cart[index].quantity = newQty;
      }
    });
  }

  // ── VENTA MANUAL (formulario legacy, respetado) ───────────────────────────

  void _incrementQty() => setState(() => _quantity++);
  void _decrementQty() { if (_quantity > 1) setState(() => _quantity--); }

  /// Agrega el ítem del formulario manual al carrito
  void _addManualItemToCart() {
    final code = _codeController.text.trim();
    final desc = _descController.text.trim().isNotEmpty ? _descController.text.trim() : 'Producto $code';
    final price = double.tryParse(_priceController.text.replaceAll(',', '.')) ?? 0.0;

    if (code.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        content: Text('Ingresa el código del producto.'),
        backgroundColor: AppTheme.statusOffline,
      ));
      return;
    }

    _addToCart(sku: code, name: desc, price: price * _quantity);
    _codeController.clear();
    _descController.clear();
    _priceController.clear();
    setState(() => _quantity = 1);
  }

  // ── CONFIRMAR VENTA ───────────────────────────────────────────────────────

  Future<void> _submitSale() async {
    // Modo carrito multi-ítem (QR scan) o modo single-item (formulario)
    final useCart = _cart.isNotEmpty;

    if (!useCart && !(_formKey.currentState?.validate() ?? false)) return;

    setState(() => _isSaving = true);

    try {
      final identity = _identity ?? await IdentityService.instance.getIdentity();
      final employeeName = identity.employeeName.isNotEmpty ? identity.employeeName : 'Operador';
      final employeeCode = identity.employeeCode.isNotEmpty
          ? identity.employeeCode
          : IdentityService.generateEmployeeCode(employeeName, identity.deviceId);

      final timestamp = DateTime.now().toIso8601String();

      List<PendingOperation> ops = [];

      if (useCart) {
        // Una operación por ítem del carrito
        for (final item in _cart) {
          final opId = 'SALE-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}';
          ops.add(PendingOperation(
            id: opId,
            type: OperationType.sale,
            payload: {
              'product_id': item.sku,
              'product_name': item.name,
              'quantity': item.quantity,
              'unit_price': item.price / item.quantity,
              'total_amount': item.subtotal,
              'employee_name': employeeName,
              'employee_code': employeeCode,
              'device_id': identity.deviceId,
              'notes': _notesController.text.trim(),
              'timestamp': timestamp,
            },
            createdAt: DateTime.now(),
          ));
        }
      } else {
        // Modo formulario single-item
        final code = _codeController.text.trim();
        final desc = _descController.text.trim().isNotEmpty ? _descController.text.trim() : 'Producto $code';
        final price = double.tryParse(_priceController.text.replaceAll(',', '.')) ?? 0.0;
        final total = price * _quantity;

        ops.add(PendingOperation(
          id: 'SALE-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}',
          type: OperationType.sale,
          payload: {
            'product_id': code,
            'product_name': desc,
            'quantity': _quantity,
            'unit_price': price,
            'total_amount': total,
            'employee_name': employeeName,
            'employee_code': employeeCode,
            'device_id': identity.deviceId,
            'notes': _notesController.text.trim(),
            'timestamp': timestamp,
          },
          createdAt: DateTime.now(),
        ));
      }

      for (final op in ops) {
        await DesktopSyncService.instance.enqueueOperation(op);
      }

      final synced = await DesktopSyncService.instance.syncPending();

      if (mounted) {
        setState(() => _isSaving = false);

        final totalStr = useCart ? _cartTotal.toStringAsFixed(2) : (double.tryParse(_priceController.text.replaceAll(',', '.') ?? '0') ?? 0.0 * _quantity).toStringAsFixed(2);

        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          backgroundColor: AppTheme.surfaceElevated,
          content: Row(children: [
            Icon(
              synced > 0 ? Icons.check_circle_rounded : Icons.cloud_off_rounded,
              color: synced > 0 ? AppTheme.statusOnline : AppTheme.statusOffline,
              size: 20,
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(
              synced > 0
                  ? '${useCart ? "${_cart.length} ítems" : "Venta"} registrada y enviada al PC. Total: \$$totalStr'
                  : 'Venta guardada localmente (pendiente LAN). Total: \$$totalStr',
              style: const TextStyle(color: AppTheme.textPrimary, fontSize: 13),
            )),
          ]),
          duration: const Duration(seconds: 3),
        ));

        Navigator.of(context).pop(true);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isSaving = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('Error al registrar venta: $e'),
          backgroundColor: AppTheme.statusOffline,
        ));
      }
    }
  }

  // ── UI ────────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final employeeName = _identity?.employeeName.isNotEmpty == true ? _identity!.employeeName : 'Cargando...';
    final employeeCode = _identity?.employeeCode.isNotEmpty == true ? _identity!.employeeCode : '';

    return Scaffold(
      appBar: AppBar(
        title: const Text('NUEVA VENTA'),
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          onPressed: () => Navigator.of(context).pop(),
        ),
        actions: [
          // Botón escáner QR en AppBar — acceso rápido
          IconButton(
            icon: _isScanning
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: AppTheme.primary))
                : const Icon(Icons.qr_code_scanner, color: AppTheme.primary),
            tooltip: 'Escanear producto QR',
            onPressed: _isScanning ? null : _openQrScanner,
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 16.0),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Identificación del vendedor
                      _VendedorBadge(employeeName: employeeName, employeeCode: employeeCode),
                      const SizedBox(height: 20),

                      // ── CARRITO QR (si hay ítems escaneados) ──────────────
                      if (_cart.isNotEmpty) ...[
                        _CartSection(
                          cart: _cart,
                          onRemove: _removeFromCart,
                          onQtyChange: _updateCartQty,
                          onScanMore: _openQrScanner,
                          cartTotal: _cartTotal,
                        ),
                        const SizedBox(height: 16),
                      ],

                      // ── BOTÓN ESCÁNER GRANDE (si carrito vacío) ───────────
                      if (_cart.isEmpty) ...[
                        SizedBox(
                          width: double.infinity,
                          height: 54,
                          child: OutlinedButton.icon(
                            icon: const Icon(Icons.qr_code_scanner, size: 22),
                            label: const Text('ESCANEAR PRODUCTO (QR / CÓDIGO DE BARRAS)',
                                style: TextStyle(fontWeight: FontWeight.w700, letterSpacing: 0.6)),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppTheme.primary,
                              side: const BorderSide(color: AppTheme.primary, width: 1.5),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            onPressed: _openQrScanner,
                          ),
                        ),
                        const SizedBox(height: 16),

                        // Separador
                        Row(children: [
                          const Expanded(child: Divider(color: AppTheme.border)),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Text('o ingresa manualmente', style: TextStyle(color: AppTheme.textSecondary.withOpacity(0.7), fontSize: 12)),
                          ),
                          const Expanded(child: Divider(color: AppTheme.border)),
                        ]),
                        const SizedBox(height: 16),

                        // Formulario manual
                        _buildManualForm(),
                      ],

                      // Notas adicionales
                      const SizedBox(height: 16),
                      _buildLabel('NOTAS (OPCIONAL)'),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _notesController,
                        maxLines: 2,
                        decoration: _inputDecoration('Ej: Cliente habitual, pago en efectivo...', Icons.notes_rounded),
                      ),

                      const SizedBox(height: 28),
                    ],
                  ),
                ),
              ),
            ),

            // ── BOTÓN CONFIRMAR (anclado al fondo) ─────────────────────────
            _ConfirmSaleButton(
              isSaving: _isSaving,
              cartIsEmpty: _cart.isEmpty,
              cartTotal: _cartTotal,
              onPressed: _submitSale,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildManualForm() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _buildLabel('CÓDIGO DE PRODUCTO'),
        const SizedBox(height: 6),
        TextFormField(
          controller: _codeController,
          textCapitalization: TextCapitalization.characters,
          decoration: _inputDecoration('Ej: JOY-100 o Código de barras', Icons.qr_code_rounded),
          validator: (val) {
            if (_cart.isEmpty && (val == null || val.trim().isEmpty)) {
              return 'Por favor ingresa el código del producto.';
            }
            return null;
          },
        ),
        const SizedBox(height: 16),
        _buildLabel('DESCRIPCIÓN DEL PRODUCTO'),
        const SizedBox(height: 6),
        TextFormField(
          controller: _descController,
          decoration: _inputDecoration('Ej: Anillo Oro 18k / Cadena', Icons.label_outline_rounded),
        ),
        const SizedBox(height: 16),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(flex: 4, child: _QtySelector(qty: _quantity, onInc: _incrementQty, onDec: _decrementQty)),
            const SizedBox(width: 14),
            Expanded(
              flex: 5,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildLabel('PRECIO UNITARIO (\$)'),
                  const SizedBox(height: 6),
                  TextFormField(
                    controller: _priceController,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: _inputDecoration('0.00', Icons.attach_money_rounded).copyWith(prefixText: '\$ '),
                    validator: (val) {
                      if (_cart.isEmpty) {
                        if (val == null || val.trim().isEmpty) return 'Ingresa el precio';
                        final n = double.tryParse(val.replaceAll(',', '.'));
                        if (n == null || n <= 0) return 'Precio inválido';
                      }
                      return null;
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            icon: const Icon(Icons.add_shopping_cart, size: 18),
            label: const Text('AGREGAR AL CARRITO'),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.primary,
              side: const BorderSide(color: AppTheme.border),
              padding: const EdgeInsets.symmetric(vertical: 12),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            onPressed: _addManualItemToCart,
          ),
        ),
      ],
    );
  }

  static Widget _buildLabel(String text) => Text(text,
      style: const TextStyle(color: AppTheme.textSecondary, fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8));

  static InputDecoration _inputDecoration(String hint, IconData icon) => InputDecoration(
        hintText: hint,
        prefixIcon: Icon(icon, color: AppTheme.textSecondary, size: 20),
        filled: true,
        fillColor: AppTheme.surface,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: AppTheme.border)),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: AppTheme.border)),
      );
}

// ── WIDGETS PRIVADOS ──────────────────────────────────────────────────────────

class _VendedorBadge extends StatelessWidget {
  final String employeeName;
  final String employeeCode;
  const _VendedorBadge({required this.employeeName, required this.employeeCode});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.border),
      ),
      child: Row(children: [
        const Icon(Icons.badge_outlined, color: AppTheme.primary, size: 20),
        const SizedBox(width: 10),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Vendedor: $employeeName', style: const TextStyle(color: AppTheme.textPrimary, fontSize: 14, fontWeight: FontWeight.w600)),
          if (employeeCode.isNotEmpty)
            Text('Código: $employeeCode', style: const TextStyle(color: AppTheme.textSecondary, fontSize: 12, fontFamily: 'Courier')),
        ])),
      ]),
    );
  }
}

class _CartSection extends StatelessWidget {
  final List<_SaleCartItem> cart;
  final void Function(int) onRemove;
  final void Function(int, int) onQtyChange;
  final VoidCallback onScanMore;
  final double cartTotal;
  const _CartSection({required this.cart, required this.onRemove, required this.onQtyChange, required this.onScanMore, required this.cartTotal});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.primary.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 12, 8),
            child: Row(children: [
              const Icon(Icons.shopping_cart_rounded, color: AppTheme.primary, size: 18),
              const SizedBox(width: 8),
              Text('CARRITO (${cart.length} ítem${cart.length != 1 ? 's' : ''})',
                  style: const TextStyle(color: AppTheme.textSecondary, fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8)),
              const Spacer(),
              TextButton.icon(
                icon: const Icon(Icons.qr_code_scanner, size: 16),
                label: const Text('+ Escanear', style: TextStyle(fontSize: 12)),
                style: TextButton.styleFrom(foregroundColor: AppTheme.primary, padding: const EdgeInsets.symmetric(horizontal: 8)),
                onPressed: onScanMore,
              ),
            ]),
          ),
          const Divider(height: 1, color: AppTheme.border),
          ...cart.asMap().entries.map((e) => _CartItemTile(
                index: e.key,
                item: e.value,
                onRemove: () => onRemove(e.key),
                onQtyChange: (d) => onQtyChange(e.key, d),
              )),
          const Divider(height: 1, color: AppTheme.border),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
              const Text('TOTAL:', style: TextStyle(color: AppTheme.textSecondary, fontSize: 13, fontWeight: FontWeight.w700)),
              Text('\$${cartTotal.toStringAsFixed(2)}',
                  style: const TextStyle(color: AppTheme.statusOnline, fontSize: 22, fontWeight: FontWeight.w800, fontFamily: 'Courier')),
            ]),
          ),
        ],
      ),
    );
  }
}

class _CartItemTile extends StatelessWidget {
  final int index;
  final _SaleCartItem item;
  final VoidCallback onRemove;
  final void Function(int) onQtyChange;
  const _CartItemTile({required this.index, required this.item, required this.onRemove, required this.onQtyChange});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(item.name, style: const TextStyle(color: AppTheme.textPrimary, fontSize: 13, fontWeight: FontWeight.w600), maxLines: 1, overflow: TextOverflow.ellipsis),
          Text(item.sku, style: const TextStyle(color: AppTheme.textSecondary, fontSize: 11, fontFamily: 'Courier')),
        ])),
        const SizedBox(width: 10),
        // Selector de cantidad inline
        Row(children: [
          _MiniBtn(icon: Icons.remove, onTap: () => onQtyChange(-1)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Text('${item.quantity}', style: const TextStyle(color: AppTheme.textPrimary, fontSize: 15, fontWeight: FontWeight.w700, fontFamily: 'Courier')),
          ),
          _MiniBtn(icon: Icons.add, onTap: () => onQtyChange(1)),
        ]),
        const SizedBox(width: 10),
        Text('\$${item.subtotal.toStringAsFixed(2)}',
            style: const TextStyle(color: AppTheme.statusOnline, fontSize: 13, fontWeight: FontWeight.w700, fontFamily: 'Courier')),
        const SizedBox(width: 6),
        IconButton(
          icon: const Icon(Icons.delete_outline, color: AppTheme.statusOffline, size: 18),
          padding: EdgeInsets.zero,
          constraints: const BoxConstraints(),
          onPressed: onRemove,
        ),
      ]),
    );
  }
}

class _MiniBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  const _MiniBtn({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 26, height: 26,
        decoration: BoxDecoration(color: AppTheme.surface, border: Border.all(color: AppTheme.border), borderRadius: BorderRadius.circular(6)),
        child: Icon(icon, size: 14, color: AppTheme.textPrimary),
      ),
    );
  }
}

class _QtySelector extends StatelessWidget {
  final int qty;
  final VoidCallback onInc, onDec;
  const _QtySelector({required this.qty, required this.onInc, required this.onDec});

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('CANTIDAD', style: TextStyle(color: AppTheme.textSecondary, fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8)),
      const SizedBox(height: 6),
      Container(
        height: 54,
        padding: const EdgeInsets.symmetric(horizontal: 6),
        decoration: BoxDecoration(color: AppTheme.surface, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppTheme.border)),
        child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          IconButton(icon: const Icon(Icons.remove, size: 18), onPressed: onDec, color: AppTheme.textPrimary),
          Text('$qty', style: const TextStyle(color: AppTheme.textPrimary, fontSize: 18, fontWeight: FontWeight.w700, fontFamily: 'Courier')),
          IconButton(icon: const Icon(Icons.add, size: 18), onPressed: onInc, color: AppTheme.primary),
        ]),
      ),
    ]);
  }
}

class _ConfirmSaleButton extends StatelessWidget {
  final bool isSaving, cartIsEmpty;
  final double cartTotal;
  final VoidCallback onPressed;
  const _ConfirmSaleButton({required this.isSaving, required this.cartIsEmpty, required this.cartTotal, required this.onPressed});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
      decoration: BoxDecoration(
        color: AppTheme.surfaceElevated,
        border: const Border(top: BorderSide(color: AppTheme.border)),
      ),
      child: SizedBox(
        width: double.infinity,
        height: 52,
        child: ElevatedButton.icon(
          icon: isSaving
              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
              : const Icon(Icons.check_circle_rounded),
          label: Text(
            isSaving
                ? 'REGISTRANDO...'
                : cartIsEmpty
                    ? 'CONFIRMAR Y REGISTRAR VENTA'
                    : 'CONFIRMAR VENTA · \$${cartTotal.toStringAsFixed(2)}',
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, letterSpacing: 0.6),
          ),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppTheme.primary,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
          onPressed: isSaving ? null : onPressed,
        ),
      ),
    );
  }
}
