class AppConstants {
  static const String appName = 'SKYVENTORY';
  static const String appSubtitle = 'Gestión de inventario desde tu dispositivo';
  static const String appVersion = '2.0.0-alpha';

  // Código de vinculación: 24 caracteres alfanuméricos agrupados de 4 en 4
  // Ej: ABCD-EFGH-1234-5678-9012-3456
  static const int pairingCodeRawLength = 24;
  static const int pairingCodeGroupSize = 4;
  static const int pairingCodeTotalLength = 29; // 24 caracteres + 5 guiones

  // Claves de persistencia local
  static const String keyDeviceId = 'sk_device_id';
  static const String keyEmployeeName = 'sk_employee_name';
  static const String keyEmployeeCode = 'sk_employee_code';
  static const String keyIsPaired = 'sk_is_paired';
  static const String keyPairedAt = 'sk_paired_at';
  static const String keyLastSyncAt = 'sk_last_sync_at';
  static const String keyDesktopHost = 'sk_desktop_host';
  static const String keyDesktopPort = 'sk_desktop_port';

  // Base de datos SQLite local
  static const String dbName = 'skyventory_mobile.db';
  static const int dbVersion = 1;
}

