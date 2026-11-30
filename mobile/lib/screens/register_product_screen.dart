import 'dart:math';
import 'package:flutter/material.dart';
import '../core/app_theme.dart';
import '../models/device_identity.dart';
import '../models/pending_operation.dart';
import '../services/identity_service.dart';
import '../services/scanner_service.dart';
import '../services/sync_service.dart';
import 'qr_scanner_screen.dart';

/// Pantalla para registrar un producto nuevo desde el móvil y enviarlo al PC (Punto 2)
class RegisterProductScreen extends StatefulWidget {
  const RegisterProductScreen({super.key});

  @override
  State<RegisterProductScreen> createState() => _RegisterProductScreenState();
}

class _RegisterProductScreenState extends State<RegisterProductScreen> {
  final _formKey = GlobalKey<FormState>();
  final _skuCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _priceCtrl = TextEditingController();
  final _stockCtrl = TextEditingController(text: '1');
  final _zoneCtrl = TextEditingController(text: 'Almacén');
  final _notesCtrl = TextEditingController();

  String _selectedEmoji = '📦';
  bool _isSaving = false;
  DeviceIdentity? _identity;

  static const List<String> _quickEmojis = [
    '📦', '💎', '💍', '👑', '⌚', '📱', '💻', '🎧', '🎮',
    '👕', '👟', '👗', '👜', '🧢', '🍔', '☕', '🍕', '🛠️',
    '🔧', '⚙️', '💊', '🧴', '🚗', '🔋', '📚', '✏️', '🌾',
    '🐄', '🌽', '🚜', '🥩', '🛞', '🛢️', '🏍️',
  ];

  @override
  void initState() {
    super.initState();
    _loadIdentity();
  }

  @override
  void dispose() {
    _skuCtrl.dispose();
    _nameCtrl.dispose();
    _priceCtrl.dispose();
    _stockCtrl.dispose();
    _zoneCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadIdentity() async {
    final id = await IdentityService.instance.getIdentity();
    if (mounted) setState(() => _identity = id);
  }

  /// Escanea QR de producto existente para pre-llenar el formulario con sus datos
  Future<void> _scanToFill() async {
    final raw = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => const QrScannerScreen(
          title: 'ESCANEAR PARA PRE-LLENAR',
          subtitle: 'Apunta la cámara al código QR del producto',
        ),
      ),
    );
    if (raw == null || raw.isEmpty) return;

    final parsed = ScannerService.instance.parsePayload(raw);
    if (parsed == null) return;

    setState(() {
      if (parsed.sku.isNotEmpty) _skuCtrl.text = parsed.sku;
      if (parsed.name.isNotEmpty) _nameCtrl.text = parsed.name;
      if (parsed.price > 0) _priceCtrl.text = parsed.price.toStringAsFixed(2);
      if (parsed.zone.isNotEmpty) _zoneCtrl.text = parsed.zone;
    });
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isSaving = true);

    try {
      final identity = _identity ?? await IdentityService.instance.getIdentity();
      final employeeName = identity.employeeName.isNotEmpty ? identity.employeeName : 'Operador';
      final employeeCode = identity.employeeCode.isNotEmpty
          ? identity.employeeCode
          : IdentityService.generateEmployeeCode(employeeName, identity.deviceId);

      final sku = _skuCtrl.text.trim();
      final name = _nameCtrl.text.trim();
      final price = double.tryParse(_priceCtrl.text.replaceAll(',', '.')) ?? 0.0;
      final stock = int.tryParse(_stockCtrl.text.trim()) ?? 1;
      final zone = _zoneCtrl.text.trim().isNotEmpty ? _zoneCtrl.text.trim() : 'Almacén';

      final opId = 'NEW_PRODUCT-${DateTime.now().millisecondsSinceEpoch}-${Random().nextInt(9999)}';

      final op = PendingOperation(
        id: opId,
        type: OperationType.newProduct,
        payload: {
          'operation': 'NEW_PRODUCT',
          'sku': sku,
          'codigo': sku,
          'product_name': name,
          'descripcion': name,
          'nombre': name,
          'precio': price,
          'price': price,
          'stock': stock,
          'stock_inicial': stock,
          'zona': zone,
          'zone': zone,
          'icon': _selectedEmoji,
          'category_icon': _selectedEmoji,
          'notes': _notesCtrl.text.trim(),
          'employee_name': employeeName,
          'employee_code': employeeCode,
          'device_id': identity.deviceId,
          'timestamp': DateTime.now().toIso8601String(),
        },
        createdAt: DateTime.now(),
      );

      await DesktopSyncService.instance.enqueueOperation(op);
      final synced = await DesktopSyncService.instance.syncPending();

      if (mounted) {
        setState(() => _isSaving = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          backgroundColor: AppTheme.elevatedOf(context),
          duration: const Duration(seconds: 3),
          content: Row(children: [
            Icon(synced > 0 ? Icons.check_circle_rounded : Icons.cloud_off_rounded,
                color: synced > 0 ? AppTheme.statusOnline : AppTheme.statusOffline, size: 20),
            const SizedBox(width: 10),
            Expanded(child: Text(
              synced > 0
                  ? 'Producto "$name" registrado y guardado en el PC.'
                  : 'Producto "$name" guardado localmente (pendiente LAN).',
              style: TextStyle(color: AppTheme.textPrimaryOf(context), fontSize: 13),
            )),
          ]),
        ));
        Navigator.of(context).pop(true);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isSaving = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('Error al registrar producto: $e'),
          backgroundColor: AppTheme.statusOffline,
        ));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('NUEVO PRODUCTO'),
        leading: IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.of(context).pop()),
        actions: [
          IconButton(
            icon: const Icon(Icons.qr_code_scanner, color: AppTheme.primary),
            tooltip: 'Pre-llenar desde QR',
            onPressed: _scanToFill,
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Tarjeta info
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppTheme.primary.withOpacity(0.08),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: AppTheme.primary.withOpacity(0.25)),
                        ),
                        child: Row(children: [
                          Icon(Icons.info_outline_rounded, color: AppTheme.primary, size: 18),
                          SizedBox(width: 10),
                          Expanded(child: Text(
                            'El producto se guardará en el PC vía LAN y quedará disponible en el inventario inmediatamente.',
                            style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 12),
                          )),
                        ]),
                      ),
                      const SizedBox(height: 20),

                      // Selector de emoji/ícono
                      _buildLabel('ÍCONO / CATEGORÍA'),
                      const SizedBox(height: 8),
                      _EmojiPicker(
                        selected: _selectedEmoji,
                        emojis: _quickEmojis,
                        onSelected: (e) => setState(() => _selectedEmoji = e),
                      ),
                      const SizedBox(height: 20),

                      _buildLabel('SKU / CÓDIGO'),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _skuCtrl,
                        textCapitalization: TextCapitalization.characters,
                        decoration: _dec('Ej: JOY-001 o BAR-100', Icons.qr_code_rounded),
                        validator: (v) => (v == null || v.trim().isEmpty) ? 'El SKU es obligatorio.' : null,
                      ),
                      const SizedBox(height: 16),

                      _buildLabel('NOMBRE DEL PRODUCTO'),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _nameCtrl,
                        decoration: _dec('Ej: Anillo de Oro 18k / Tornillo M8', Icons.label_outline_rounded),
                        validator: (v) => (v == null || v.trim().isEmpty) ? 'El nombre es obligatorio.' : null,
                      ),
                      const SizedBox(height: 16),

                      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          _buildLabel('PRECIO (\$)'),
                          const SizedBox(height: 6),
                          TextFormField(
                            controller: _priceCtrl,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: _dec('0.00', Icons.attach_money_rounded).copyWith(prefixText: '\$ '),
                            validator: (v) {
                              if (v == null || v.trim().isEmpty) return 'Requerido';
                              final n = double.tryParse(v.replaceAll(',', '.'));
                              if (n == null || n < 0) return 'Inválido';
                              return null;
                            },
                          ),
                        ])),
                        const SizedBox(width: 14),
                        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          _buildLabel('STOCK INICIAL'),
                          const SizedBox(height: 6),
                          TextFormField(
                            controller: _stockCtrl,
                            keyboardType: TextInputType.number,
                            decoration: _dec('1', Icons.inventory_2_outlined),
                            validator: (v) {
                              if (v == null || v.trim().isEmpty) return 'Requerido';
                              if (int.tryParse(v.trim()) == null) return 'Número entero';
                              return null;
                            },
                          ),
                        ])),
                      ]),
                      const SizedBox(height: 16),

                      _buildLabel('ZONA / UBICACIÓN'),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _zoneCtrl,
                        decoration: _dec('Ej: Vitrina, Bodega, Pasillo A', Icons.location_on_outlined),
                      ),
                      const SizedBox(height: 16),

                      _buildLabel('NOTAS (OPCIONAL)'),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _notesCtrl,
                        maxLines: 2,
                        decoration: _dec('Proveedor, descripción adicional...', Icons.notes_rounded),
                      ),

                      const SizedBox(height: 28),
                    ],
                  ),
                ),
              ),
            ),

            // Botón de acción anclado al fondo
            Container(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
              decoration: BoxDecoration(color: AppTheme.elevatedOf(context), border: Border(top: BorderSide(color: AppTheme.borderOf(context)))),
              child: SizedBox(
                width: double.infinity,
                height: 52,
                child: ElevatedButton.icon(
                  icon: _isSaving
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                      : const Icon(Icons.cloud_upload_rounded),
                  label: Text(_isSaving ? 'GUARDANDO...' : 'GUARDAR PRODUCTO EN PC',
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, letterSpacing: 0.6)),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  onPressed: _isSaving ? null : _submit,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  static Widget _buildLabel(String text) => Text(text,
      style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8));

  static InputDecoration _dec(String hint, IconData icon) => InputDecoration(
        hintText: hint,
        prefixIcon: Icon(icon, color: AppTheme.textSecondaryOf(context), size: 20),
        filled: true,
        fillColor: AppTheme.surfaceOf(context),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: AppTheme.borderOf(context))),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: AppTheme.borderOf(context))),
      );
}

class _EmojiPicker extends StatelessWidget {
  final String selected;
  final List<String> emojis;
  final void Function(String) onSelected;
  const _EmojiPicker({required this.selected, required this.emojis, required this.onSelected});

  @override
  Widget build(BuildContext context) {
    return Wrap(spacing: 8, runSpacing: 8, children: emojis.map((e) {
      final isSelected = e == selected;
      return GestureDetector(
        onTap: () => onSelected(e),
        child: Container(
          width: 42, height: 42,
          decoration: BoxDecoration(
            color: isSelected ? AppTheme.primary.withOpacity(0.15) : AppTheme.surfaceOf(context),
            border: Border.all(color: isSelected ? AppTheme.primary : AppTheme.borderOf(context), width: isSelected ? 2 : 1),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Center(child: Text(e, style: const TextStyle(fontSize: 20))),
        ),
      );
    }).toList());
  }
}
