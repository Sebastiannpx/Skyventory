class DeviceIdentity {
  final String deviceId;
  final String employeeName;
  final String employeeCode;
  final bool isPaired;
  final String? pairingToken;
  final DateTime? pairedAt;
  final String? desktopHost;
  final int? desktopPort;

  const DeviceIdentity({
    required this.deviceId,
    required this.employeeName,
    this.employeeCode = '',
    required this.isPaired,
    this.pairingToken,
    this.pairedAt,
    this.desktopHost,
    this.desktopPort,
  });

  bool get isConfigured => isPaired && employeeName.trim().isNotEmpty;

  Map<String, dynamic> toMap() {
    return {
      'deviceId': deviceId,
      'employeeName': employeeName,
      'employeeCode': employeeCode,
      'isPaired': isPaired,
      'pairingToken': pairingToken,
      'pairedAt': pairedAt?.toIso8601String(),
      'desktopHost': desktopHost,
      'desktopPort': desktopPort,
    };
  }

  factory DeviceIdentity.fromMap(Map<String, dynamic> map) {
    return DeviceIdentity(
      deviceId: map['deviceId'] as String? ?? '',
      employeeName: map['employeeName'] as String? ?? '',
      employeeCode: map['employeeCode'] as String? ?? '',
      isPaired: map['isPaired'] as bool? ?? false,
      pairingToken: map['pairingToken'] as String?,
      pairedAt: map['pairedAt'] != null
          ? DateTime.tryParse(map['pairedAt'] as String)
          : null,
      desktopHost: map['desktopHost'] as String?,
      desktopPort: map['desktopPort'] as int?,
    );
  }

  DeviceIdentity copyWith({
    String? deviceId,
    String? employeeName,
    String? employeeCode,
    bool? isPaired,
    String? pairingToken,
    DateTime? pairedAt,
    String? desktopHost,
    int? desktopPort,
  }) {
    return DeviceIdentity(
      deviceId: deviceId ?? this.deviceId,
      employeeName: employeeName ?? this.employeeName,
      employeeCode: employeeCode ?? this.employeeCode,
      isPaired: isPaired ?? this.isPaired,
      pairingToken: pairingToken ?? this.pairingToken,
      pairedAt: pairedAt ?? this.pairedAt,
      desktopHost: desktopHost ?? this.desktopHost,
      desktopPort: desktopPort ?? this.desktopPort,
    );
  }
}
