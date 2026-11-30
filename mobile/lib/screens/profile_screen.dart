import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:qr_flutter/qr_flutter.dart';
import '../core/app_theme.dart';
import '../core/constants.dart';
import '../models/device_identity.dart';
import '../services/identity_service.dart';
import '../services/sync_service.dart';
import '../services/theme_service.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  DeviceIdentity? _identity;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadIdentity();
  }

  Future<void> _loadIdentity() async {
    final id = await IdentityService.instance.getIdentity();
    if (mounted) {
      setState(() {
        _identity = id;
        _isLoading = false;
      });
    }
  }

  String _getQrPayload() {
    if (_identity == null) return '';
    return jsonEncode({
      'type': 'SKYVENTORY_EMPLOYEE',
      'employeeCode': _identity!.employeeCode,
      'employeeName': _identity!.employeeName,
      'deviceId': _identity!.deviceId,
      'status': 'ACTIVE',
    });
  }

  String _getInitials(String name) {
    final clean = name.trim().toUpperCase();
    final parts = clean.split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.length >= 2) {
      return '${parts[0][0]}${parts[1][0]}';
    } else if (parts.isNotEmpty && parts[0].length >= 2) {
      return parts[0].substring(0, 2);
    } else if (parts.isNotEmpty) {
      return '${parts[0][0]}1';
    }
    return 'OP';
  }

  /// Prueba directa de conectividad LAN al servidor Desktop
  Future<void> _testConnectionDirectly() async {
    final host = _identity?.desktopHost ?? '192.168.40.13';
    final port = _identity?.desktopPort ?? 43211;

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Comprobando conexión con http://$host:$port/api/v1/health...'),
        duration: const Duration(seconds: 1),
      ),
    );

    try {
      final url = Uri.parse('http://$host:$port/api/v1/health');
      final response = await http.get(url).timeout(const Duration(seconds: 4));

      if (!mounted) return;
      if (response.statusCode == 200) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: AppTheme.statusOnline,
            content: Text('¡Conectado! Skyventory Desktop responde correctamente en $host:$port'),
            duration: const Duration(seconds: 3),
          ),
        );
        await _loadIdentity();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: AppTheme.statusOffline,
            content: Text('Servidor respondió con código HTTP ${response.statusCode}'),
            duration: const Duration(seconds: 3),
          ),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppTheme.statusOffline,
          content: Text('Error de conexión con $host:$port: ${e.toString().replaceFirst("Exception: ", "")}'),
          duration: const Duration(seconds: 3),
        ),
      );
    }
  }

  /// Diálogo modal para configuración y prueba de Red LAN
  Future<void> _showNetworkConfigDialog() async {
    final hostController = TextEditingController(text: _identity?.desktopHost ?? '');
    final portController = TextEditingController(text: (_identity?.desktopPort ?? 43211).toString());
    String? testStatusMessage;
    bool isTesting = false;
    bool? testSuccess;

    await showDialog<void>(
      context: context,
      builder: (context) {
        return StatefulBuilder(
          builder: (dialogContext, setDialogState) {
            Future<void> runTest() async {
              final host = hostController.text.trim().isNotEmpty
                  ? hostController.text.trim()
                  : '192.168.40.13';
              final port = int.tryParse(portController.text.trim()) ?? 43211;

              setDialogState(() {
                isTesting = true;
                testStatusMessage = null;
                testSuccess = null;
              });

              try {
                final urlHealth = Uri.parse('http://$host:$port/api/v1/health');
                final response = await http.get(urlHealth).timeout(
                  const Duration(seconds: 4),
                  onTimeout: () => throw Exception('Timeout: Sin respuesta del servidor en 4 segundos.'),
                );

                if (response.statusCode == 200) {
                  setDialogState(() {
                    testSuccess = true;
                    testStatusMessage = '¡Conexión exitosa! Skyventory Desktop está respondiendo en $host:$port.';
                    isTesting = false;
                  });
                } else {
                  // Fallback: ping
                  final urlPing = Uri.parse('http://$host:$port/api/v1/ping');
                  final pingRes = await http.get(urlPing).timeout(const Duration(seconds: 2));
                  if (pingRes.statusCode == 200) {
                    setDialogState(() {
                      testSuccess = true;
                      testStatusMessage = '¡Conexión exitosa (ping OK) en $host:$port!';
                      isTesting = false;
                    });
                  } else {
                    setDialogState(() {
                      testSuccess = false;
                      testStatusMessage = 'El servidor respondió con código HTTP ${response.statusCode}.';
                      isTesting = false;
                    });
                  }
                }
              } catch (e) {
                setDialogState(() {
                  testSuccess = false;
                  testStatusMessage = 'Error de conexión: ${e.toString().replaceFirst("Exception: ", "")}';
                  isTesting = false;
                });
              }
            }

            Future<void> saveConfig() async {
              final host = hostController.text.trim().isNotEmpty
                  ? hostController.text.trim()
                  : '192.168.40.13';
              final port = int.tryParse(portController.text.trim()) ?? 43211;

              await IdentityService.instance.updateDesktopNetwork(host: host, port: port);
              if (mounted) {
                Navigator.of(dialogContext).pop();
                await _loadIdentity();
                ScaffoldMessenger.of(this.context).showSnackBar(
                  const SnackBar(
                    content: Text('Configuración de red LAN actualizada.'),
                    duration: Duration(seconds: 2),
                  ),
                );
              }
            }

            return AlertDialog(
              backgroundColor: AppTheme.elevatedOf(context),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: BorderSide(color: AppTheme.borderOf(context)),
              ),
              title: Row(
                children: [
                  Icon(Icons.wifi_tethering_rounded, color: AppTheme.primary, size: 22),
                  SizedBox(width: 8),
                  Text(
                    'Configuración Red LAN',
                    style: TextStyle(
                      color: AppTheme.textPrimaryOf(context),
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              content: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Ajusta la IP y el puerto de Skyventory Desktop en tu red Wi-Fi:',
                      style: TextStyle(color: AppTheme.textSecondaryOf(context), fontSize: 13),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Host / IP del servidor',
                      style: TextStyle(
                        color: AppTheme.textSecondaryOf(context),
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: hostController,
                      keyboardType: TextInputType.text,
                      style: TextStyle(
                        color: AppTheme.textPrimaryOf(context),
                        fontSize: 13,
                        fontFamily: 'Courier',
                      ),
                      decoration: InputDecoration(
                        hintText: '192.168.40.13',
                        hintStyle: TextStyle(color: AppTheme.textTertiaryOf(context), fontFamily: 'Courier'),
                        prefixIcon: Icon(Icons.lan_outlined, size: 18, color: AppTheme.textTertiaryOf(context)),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'Puerto',
                      style: TextStyle(
                        color: AppTheme.textSecondaryOf(context),
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: portController,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      style: TextStyle(
                        color: AppTheme.textPrimaryOf(context),
                        fontSize: 13,
                        fontFamily: 'Courier',
                      ),
                      decoration: InputDecoration(
                        hintText: '43211',
                        hintStyle: TextStyle(color: AppTheme.textTertiaryOf(context), fontFamily: 'Courier'),
                        prefixIcon: Icon(Icons.tag, size: 18, color: AppTheme.textTertiaryOf(context)),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 16),

                    if (testStatusMessage != null) ...[
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: (testSuccess == true ? AppTheme.statusOnline : AppTheme.statusOffline)
                              .withOpacity(0.12),
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(
                            color: (testSuccess == true ? AppTheme.statusOnline : AppTheme.statusOffline)
                                .withOpacity(0.4),
                          ),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              testSuccess == true
                                  ? Icons.check_circle_rounded
                                  : Icons.error_outline_rounded,
                              color: testSuccess == true
                                  ? AppTheme.statusOnline
                                  : AppTheme.statusOffline,
                              size: 18,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                testStatusMessage!,
                                style: TextStyle(
                                  color: testSuccess == true
                                      ? AppTheme.statusOnline
                                      : AppTheme.statusOffline,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],

                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: isTesting ? null : runTest,
                        icon: isTesting
                            ? const SizedBox(
                                width: 14,
                                height: 14,
                                child: CircularProgressIndicator(strokeWidth: 2, color: AppTheme.primary),
                              )
                            : const Icon(Icons.network_check_rounded, size: 18),
                        label: Text(isTesting ? 'Probando...' : 'Probar conexión'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppTheme.primary,
                          side: BorderSide(color: AppTheme.borderOf(context)),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  child: Text('Cancelar', style: TextStyle(color: AppTheme.textSecondaryOf(context))),
                ),
                ElevatedButton(
                  onPressed: saveConfig,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                  ),
                  child: const Text('Guardar'),
                ),
              ],
            );
          },
        );
      },
    );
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

    final identity = _identity!;
    final employeeName = identity.employeeName.isNotEmpty
        ? identity.employeeName
        : 'Empleado Asignado';
    final deviceId = identity.deviceId.isNotEmpty
        ? identity.deviceId
        : 'SV-XXXXXXXX';
    final employeeCode = identity.employeeCode.isNotEmpty
        ? identity.employeeCode
        : IdentityService.generateEmployeeCode(employeeName, deviceId);
    final isOnline = DesktopSyncService.instance.state == ConnectionStateLAN.connected;

    return Scaffold(
      appBar: AppBar(
        title: const Text('PERFIL DE EMPLEADO'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // Avatar con iniciales
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [AppTheme.primary, Color(0xFF1D4ED8)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: AppTheme.primary.withOpacity(0.3),
                      blurRadius: 16,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Center(
                  child: Text(
                    _getInitials(employeeName),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 26,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 1.5,
                    ),
                  ),
                ),
              ),

              const SizedBox(height: 14),

              // Nombre y Apellido
              Text(
                employeeName,
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textPrimaryOf(context),
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                ),
              ),

              const SizedBox(height: 6),

              // Código único e irrepetible (Iniciales + Número)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                decoration: BoxDecoration(
                  color: AppTheme.primary.withOpacity(0.15),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppTheme.primary.withOpacity(0.4)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.verified_user_rounded, color: AppTheme.primary, size: 16),
                    const SizedBox(width: 6),
                    Text(
                      employeeCode,
                      style: const TextStyle(
                        color: AppTheme.primary,
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        fontFamily: 'Courier',
                        letterSpacing: 1.2,
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 4),
              Text(
                'Identificador único e irrepetible',
                style: TextStyle(
                  color: AppTheme.textTertiaryOf(context),
                  fontSize: 11,
                ),
              ),

              const SizedBox(height: 24),

              // Tarjeta con el QR Único del empleado
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(20.0),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOf(context),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.borderOf(context)),
                ),
                child: Column(
                  children: [
                    Text(
                      'CREDENCIAL DIGITAL QR',
                      style: TextStyle(
                        color: AppTheme.textSecondaryOf(context),
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.2,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Este código QR identifica tus transacciones y ventas en el sistema Desktop.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: AppTheme.textTertiaryOf(context),
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 16),

                    // Renderizado del código QR
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(12),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withOpacity(0.2),
                            blurRadius: 10,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: QrImageView(
                        data: _getQrPayload(),
                        version: QrVersions.auto,
                        size: 200.0,
                        backgroundColor: Colors.white,
                        eyeStyle: const QrEyeStyle(
                          eyeShape: QrEyeShape.square,
                          color: Color(0xFF0F172A),
                        ),
                        dataModuleStyle: const QrDataModuleStyle(
                          dataModuleShape: QrDataModuleShape.square,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                    ),

                    const SizedBox(height: 16),

                    // Botón para copiar código
                    OutlinedButton.icon(
                      icon: const Icon(Icons.copy_rounded, size: 16),
                      label: const Text('Copiar Identificador'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppTheme.textPrimaryOf(context),
                        side: BorderSide(color: AppTheme.borderOf(context)),
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                      ),
                      onPressed: () {
                        Clipboard.setData(ClipboardData(text: employeeCode));
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Código de empleado copiado al portapapeles.'),
                            duration: Duration(seconds: 2),
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 20),

              // Sección: Apariencia (Modo Claro / Oscuro)
              ValueListenableBuilder<ThemeMode>(
                valueListenable: ThemeService.instance.themeModeNotifier,
                builder: (context, currentTheme, _) {
                  final isDark = Theme.of(context).brightness == Brightness.dark;
                  final cardBg = isDark ? AppTheme.elevatedOf(context) : AppTheme.lightSurface;
                  final borderCol = isDark ? AppTheme.borderOf(context) : AppTheme.lightBorder;
                  final secondaryText = isDark ? AppTheme.textSecondaryOf(context) : AppTheme.lightTextSecondary;

                  return Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16.0),
                    decoration: BoxDecoration(
                      color: cardBg,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: borderCol),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.brightness_6_rounded, color: AppTheme.primary, size: 18),
                            const SizedBox(width: 8),
                            Text(
                              'APARIENCIA',
                              style: TextStyle(
                                color: secondaryText,
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.0,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        SizedBox(
                          width: double.infinity,
                          child: SegmentedButton<ThemeMode>(
                            style: SegmentedButton.styleFrom(
                              selectedBackgroundColor: AppTheme.primary,
                              selectedForegroundColor: Colors.white,
                              foregroundColor: AppTheme.textPrimaryOf(context),
                              backgroundColor: AppTheme.bgOf(context),
                              side: BorderSide(color: AppTheme.borderOf(context)),
                            ),
                            segments: const [
                            ButtonSegment<ThemeMode>(
                              value: ThemeMode.light,
                              label: Text('Claro'),
                              icon: Icon(Icons.light_mode_rounded, size: 16),
                            ),
                            ButtonSegment<ThemeMode>(
                              value: ThemeMode.dark,
                              label: Text('Oscuro'),
                              icon: Icon(Icons.dark_mode_rounded, size: 16),
                            ),
                            ButtonSegment<ThemeMode>(
                              value: ThemeMode.system,
                              label: Text('Sistema'),
                              icon: Icon(Icons.settings_brightness_rounded, size: 16),
                            ),
                          ],
                          selected: {currentTheme},
                            onSelectionChanged: (Set<ThemeMode> selection) {
                              if (selection.isNotEmpty) {
                                ThemeService.instance.setThemeMode(selection.first);
                              }
                            },
                          ),
                        ),
                        ),
                      ],
                    ),
                  );
                },
              ),

              const SizedBox(height: 20),

              // Sección: Configuración de Red LAN
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(16.0),
                decoration: BoxDecoration(
                  color: AppTheme.elevatedOf(context),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.borderOf(context)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.settings_ethernet_rounded, color: AppTheme.primary, size: 18),
                            SizedBox(width: 8),
                            Text(
                              'CONFIGURACIÓN DE RED LAN',
                              style: TextStyle(
                                color: AppTheme.textSecondaryOf(context),
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.0,
                              ),
                            ),
                          ],
                        ),
                        TextButton.icon(
                          onPressed: _showNetworkConfigDialog,
                          icon: const Icon(Icons.edit_rounded, size: 14),
                          label: const Text('Editar'),
                          style: TextButton.styleFrom(
                            foregroundColor: AppTheme.primary,
                            visualDensity: VisualDensity.compact,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      identity.desktopHost != null && identity.desktopHost!.isNotEmpty
                          ? 'http://${identity.desktopHost}:${identity.desktopPort ?? 43211}'
                          : 'No asignado (predeterminado: 192.168.40.13:43211)',
                      style: TextStyle(
                        color: AppTheme.textPrimaryOf(context),
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        fontFamily: 'Courier',
                      ),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.network_check_rounded, size: 16),
                      label: const Text('Probar conexión'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppTheme.textPrimaryOf(context),
                        side: BorderSide(color: AppTheme.borderOf(context)),
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      ),
                      onPressed: _testConnectionDirectly,
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 20),

              // Detalles técnicos de la terminal y LAN
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(16.0),
                decoration: BoxDecoration(
                  color: AppTheme.elevatedOf(context),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.borderOf(context)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'DETALLES DE LA TERMINAL',
                      style: TextStyle(
                        color: AppTheme.textSecondaryOf(context),
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.0,
                      ),
                    ),
                    const SizedBox(height: 12),
                    _buildDetailRow('Device ID', deviceId, isMono: true),
                    Divider(color: AppTheme.borderOf(context), height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Servidor LAN',
                          style: TextStyle(
                            color: AppTheme.textSecondaryOf(context),
                            fontSize: 13,
                          ),
                        ),
                        InkWell(
                          onTap: _showNetworkConfigDialog,
                          borderRadius: BorderRadius.circular(4),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                            child: Row(
                              children: [
                                Text(
                                  identity.desktopHost != null && identity.desktopHost!.isNotEmpty
                                      ? '${identity.desktopHost}:${identity.desktopPort ?? 43211}'
                                      : 'No asignado',
                                  style: TextStyle(
                                    color: AppTheme.textPrimaryOf(context),
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    fontFamily: 'Courier',
                                  ),
                                ),
                                const SizedBox(width: 4),
                                const Icon(Icons.edit_rounded, size: 14, color: AppTheme.primary),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    Divider(color: AppTheme.borderOf(context), height: 16),
                    _buildDetailRow(
                      'Estado LAN',
                      isOnline ? 'CONECTADO' : 'OFFLINE',
                      textColor: isOnline ? AppTheme.statusOnline : AppTheme.statusOffline,
                    ),
                    Divider(color: AppTheme.borderOf(context), height: 16),
                    _buildDetailRow(
                      'Versión',
                      AppConstants.appVersion,
                      isMono: true,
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

  Widget _buildDetailRow(String label, String value, {bool isMono = false, Color? textColor}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: TextStyle(
            color: AppTheme.textSecondaryOf(context),
            fontSize: 13,
          ),
        ),
        Text(
          value,
          style: TextStyle(
            color: textColor ?? AppTheme.textPrimaryOf(context),
            fontSize: 13,
            fontWeight: FontWeight.w600,
            fontFamily: isMono ? 'Courier' : null,
          ),
        ),
      ],
    );
  }
}
