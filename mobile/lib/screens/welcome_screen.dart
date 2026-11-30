import 'package:flutter/material.dart';
import '../core/app_theme.dart';
import '../core/constants.dart';
import '../services/identity_service.dart';
import '../widgets/custom_button.dart';
import 'pairing_screen.dart';
import 'home_screen.dart';

class WelcomeScreen extends StatefulWidget {
  const WelcomeScreen({super.key});

  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen> {
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _checkInitialState();
  }

  Future<void> _checkInitialState() async {
    final identity = await IdentityService.instance.getIdentity();
    if (mounted) {
      if (identity.isConfigured) {
        // Dispositivo ya vinculado e identificado, va directo a Home
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => const HomeScreen()),
        );
      } else {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  void _navigateToPairing() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const PairingScreen()),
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

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 28.0, vertical: 36.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              const Spacer(flex: 2),

              // Logo / Isotipo corporativo
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  color: AppTheme.elevatedOf(context),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.borderOf(context), width: 1.5),
                ),
                child: const Center(
                  child: Icon(
                    Icons.inventory_2_outlined,
                    size: 36,
                    color: AppTheme.primary,
                  ),
                ),
              ),
              const SizedBox(height: 28),

              // Título
              Text(
                'SKYVENTORY MOBILE',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textPrimaryOf(context),
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.6,
                ),
              ),
              const SizedBox(height: 12),

              // Subtítulo
              Text(
                'Gestión de inventario desde tu dispositivo.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textSecondaryOf(context),
                  fontSize: 15,
                  height: 1.4,
                ),
              ),

              const Spacer(flex: 3),

              // Botón de acción
              CustomButton(
                label: 'Vincular dispositivo',
                icon: Icons.link_rounded,
                onPressed: _navigateToPairing,
              ),

              const SizedBox(height: 12),
              Text(
                'Versión ${AppConstants.appVersion} • Offline-first • Sincronización LAN local',
                style: TextStyle(
                  color: AppTheme.textTertiaryOf(context),
                  fontSize: 11,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

