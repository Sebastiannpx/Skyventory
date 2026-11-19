# Skyventory Mobile (V2.1.0 Architecture)

Cliente móvil para la plataforma **Skyventory**, diseñado con arquitectura **offline-first** para dispositivos Android (escalable a iOS).

---

## 1. Principios de Arquitectura

- **Desacoplamiento total de Desktop**: El proyecto móvil reside en `mobile/` y es 100% autónomo. No comparte librerías Node.js ni altera la base de datos SQLite de Desktop.
- **Offline-first**: Toda transacción, lectura de inventario o escaneo se guarda en la base de datos local SQLite de Mobile (`skyventory_mobile.db`) y se encola en una cola de sincronización persistente (`sync_queue`).
- **Identidad de Dispositivo Inmutable**: Cada dispositivo genera un `device_id` único con prefijo `SV-XXXXXXXX`. Una vez vinculado e identificado con el nombre del empleado, dicha identidad queda fijada en el dispositivo y protegida de alteraciones casuales.
- **Preparado para Escaneo y LAN**: La arquitectura incluye contratos de servicios para cámara/escaneo de códigos de barra/QR (`ScannerService`), sincronización LAN (`DesktopSyncService`) y persistencia local (`DatabaseService`).

---

## 2. Estructura del Código

```text
mobile/
├── android/                   # Configuración y manifiesto nativo para Android
├── lib/
│   ├── main.dart              # Punto de entrada y orquestación de tema / rutas
│   ├── core/                  # Constantes, temas y utilidades globales
│   │   ├── app_theme.dart
│   │   └── constants.dart
│   ├── database/              # Persistencia SQLite local y cola de operaciones offline
│   │   └── local_database.dart
│   ├── models/                # Entidades de dominio
│   │   ├── device_identity.dart
│   │   └── pending_operation.dart
│   ├── services/              # Lógica de vinculación, persistencia y comunicación LAN
│   │   ├── pairing_service.dart
│   │   ├── identity_service.dart
│   │   ├── sync_service.dart
│   │   └── scanner_service.dart
│   ├── screens/               # Vistas del flujo inicial
│   │   ├── welcome_screen.dart
│   │   ├── pairing_screen.dart
│   │   ├── identity_screen.dart
│   │   └── home_screen.dart
│   └── widgets/               # Componentes UI reutilizables
│       ├── custom_button.dart
│       └── status_badge.dart
├── test/
│   └── pairing_validation_test.dart
├── pubspec.yaml
└── README.md
```

---

## 3. Flujo Inicial Implementado

1. **Pantalla Inicial (`WelcomeScreen`)**:
   - Presentación de Skyventory Mobile.
   - Botón `[ Vincular dispositivo ]`. Si el dispositivo ya está vinculado, redirige directo a Home.
2. **Pantalla de Vinculación (`PairingScreen`)**:
   - Formateador y validador de código de vinculación de 24 caracteres (`XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`).
   - Botón `[ Vincular ]` que valida formato y prepara la asociación con el Desktop.
3. **Identidad del Dispositivo (`IdentityScreen`)**:
   - Registra el nombre del empleado asignado.
   - Asocia el `device_id` permanente.
   - Tras confirmar, bloquea el cambio accidental de empleado.
4. **Pantalla Principal (`HomeScreen`)**:
   - Header con empleado y código de dispositivo (`SV-XXXXXXXX`).
   - Badge de estado: `Offline` (por defecto) / `Conectado LAN`.
   - Botones funcionales:
     - `[ Escanear producto ]`
     - `[ Nueva venta ]`
     - `[ Entrada ]`
     - `[ Salida ]`
   - Contador de `Operaciones pendientes: 0`.

---

## 4. Requisitos para Compilar y Ejecutar en Android

1. **Instalar Flutter SDK**:
   - Descarga el SDK desde https://docs.flutter.dev/get-started/install/windows
   - Agrega la carpeta `flutter/bin` a tu variable de entorno `PATH`.
2. **Instalar Android Studio** (o Android SDK Command-Line Tools):
   - Abre Android Studio y asegura tener instalada una versión de Android SDK (API 33/34 recomendada).
3. **Verificar el entorno**:
   ```bash
   flutter doctor
   ```
4. **Instalar dependencias del proyecto Mobile**:
   ```bash
   cd mobile
   flutter pub get
   ```
5. **Ejecutar en emulador o dispositivo físico**:
   - Conecta un celular Android con la **Depuración USB** activada (o abre un emulador AVD).
   - Ejecuta:
     ```bash
     flutter run
     ```
6. **Compilar el APK instalable**:
   ```bash
   flutter build apk --release
   ```
   El archivo generado se ubicará en `mobile/build/app/outputs/flutter-apk/app-release.apk`.

