import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../core/app_theme.dart';
import '../core/constants.dart';
import '../models/device_identity.dart';
import '../services/identity_service.dart';
import '../services/sync_service.dart';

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
                style: const TextStyle(
                  color: AppTheme.textPrimary,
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
              const Text(
                'Identificador único e irrepetible',
                style: TextStyle(
                  color: AppTheme.textTertiary,
                  fontSize: 11,
                ),
              ),

              const SizedBox(height: 24),

              // Tarjeta con el QR Único del empleado
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(20.0),
                decoration: BoxDecoration(
                  color: AppTheme.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Column(
                  children: [
                    const Text(
                      'CREDENCIAL DIGITAL QR',
                      style: TextStyle(
                        color: AppTheme.textSecondary,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.2,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Este código QR identifica tus transacciones y ventas en el sistema Desktop.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: AppTheme.textTertiary,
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
                        foregroundColor: AppTheme.textPrimary,
                        side: const BorderSide(color: AppTheme.border),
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

              // Detalles técnicos de la terminal y LAN
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(16.0),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceElevated,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'DETALLES DE LA TERMINAL',
                      style: TextStyle(
                        color: AppTheme.textSecondary,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.0,
                      ),
                    ),
                    const SizedBox(height: 12),
                    _buildDetailRow('Device ID', deviceId, isMono: true),
                    const Divider(color: AppTheme.border, height: 16),
                    _buildDetailRow(
                      'Servidor LAN',
                      identity.desktopHost != null
                          ? '${identity.desktopHost}:${identity.desktopPort ?? 43211}'
                          : 'No asignado',
                      isMono: true,
                    ),
                    const Divider(color: AppTheme.border, height: 16),
                    _buildDetailRow(
                      'Estado LAN',
                      isOnline ? 'CONECTADO' : 'OFFLINE',
                      textColor: isOnline ? AppTheme.statusOnline : AppTheme.statusOffline,
                    ),
                    const Divider(color: AppTheme.border, height: 16),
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
          style: const TextStyle(
            color: AppTheme.textSecondary,
            fontSize: 13,
          ),
        ),
        Text(
          value,
          style: TextStyle(
            color: textColor ?? AppTheme.textPrimary,
            fontSize: 13,
            fontWeight: FontWeight.w600,
            fontFamily: isMono ? 'Courier' : null,
          ),
        ),
      ],
    );
  }
}

