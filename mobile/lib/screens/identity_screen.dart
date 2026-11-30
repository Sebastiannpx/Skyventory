import 'package:flutter/material.dart';
import '../core/app_theme.dart';
import '../services/identity_service.dart';
import '../widgets/custom_button.dart';
import 'home_screen.dart';

class IdentityScreen extends StatefulWidget {
  const IdentityScreen({super.key});

  @override
  State<IdentityScreen> createState() => _IdentityScreenState();
}

class _IdentityScreenState extends State<IdentityScreen> {
  final TextEditingController _nameController = TextEditingController();
  bool _isLoading = false;
  String? _errorMessage;

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  Future<void> _handleConfirmIdentity() async {
    final name = _nameController.text.trim();
    if (name.isEmpty) {
      setState(() {
        _errorMessage = 'Debes introducir el nombre del empleado responsable.';
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      await IdentityService.instance.setEmployeeIdentity(name);

      if (mounted) {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const HomeScreen()),
          (route) => false,
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString();
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('IDENTIDAD'),
        automaticallyImplyLeading: false,
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24.0, vertical: 20.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              Center(
                child: Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                    color: AppTheme.statusOnline.withOpacity(0.12),
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: AppTheme.statusOnline.withOpacity(0.4),
                      width: 1.5,
                    ),
                  ),
                  child: const Icon(
                    Icons.check_circle_outline_rounded,
                    color: AppTheme.statusOnline,
                    size: 32,
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Center(
                child: Text(
                  'Dispositivo vinculado',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textPrimaryOf(context),
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 10),
              Center(
                child: Text(
                  'Este dispositivo será utilizado por:',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textSecondaryOf(context),
                    fontSize: 14,
                  ),
                ),
              ),
              const SizedBox(height: 36),

              Text(
                'Nombre del empleado:',
                style: TextStyle(
                  color: AppTheme.textPrimaryOf(context),
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 8),

              TextField(
                controller: _nameController,
                autofocus: true,
                textCapitalization: TextCapitalization.words,
                style: TextStyle(
                  color: AppTheme.textPrimaryOf(context),
                  fontSize: 15,
                  fontWeight: FontWeight.w500,
                ),
                decoration: InputDecoration(
                  hintText: 'Ej. Carlos Méndez',
                  errorText: _errorMessage,
                  prefixIcon: Icon(Icons.person_outline, color: AppTheme.textTertiaryOf(context)),
                ),
                onSubmitted: (_) => _handleConfirmIdentity(),
              ),

              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppTheme.elevatedOf(context),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: AppTheme.borderOf(context)),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(Icons.info_outline, size: 16, color: AppTheme.textSecondaryOf(context)),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Esta identidad quedará vinculada permanentemente al dispositivo para trazabilidad de ventas y auditorías. No podrá modificarse sin desvinculación administrativa.',
                        style: TextStyle(
                          color: AppTheme.textSecondaryOf(context),
                          fontSize: 11,
                          height: 1.35,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 32),
              CustomButton(
                label: 'Confirmar identidad',
                isLoading: _isLoading,
                onPressed: _handleConfirmIdentity,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

