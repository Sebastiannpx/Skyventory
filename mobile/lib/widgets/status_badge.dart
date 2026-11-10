import 'package:flutter/material.dart';
import '../core/app_theme.dart';

class StatusBadge extends StatelessWidget {
  final bool isOnline;

  const StatusBadge({
    super.key,
    required this.isOnline,
  });

  @override
  Widget build(BuildContext context) {
    final color = isOnline ? AppTheme.statusOnline : AppTheme.statusOffline;
    final text = isOnline ? 'Conectado LAN' : 'Estado: Offline';

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withOpacity(0.35), width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Text(
            text,
            style: TextStyle(
              color: color,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

