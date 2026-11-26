Skyventory

Ecosistema de gestión operativa, inventarios y trazabilidad Local-First, multi-sector y sincronizado en red local (Desktop + Android).

Desarrollado por Nava Lab — Versión actual: v2.3.0

1. Visión y Principios

Local-First & Sin Dependencia de Nube: Todos los datos operativos se almacenan y procesan localmente en SQLite (WAL mode). Funciona al 100% sin conexión a internet y sin suscripciones externas obligatorias.

Sincronización LAN Multi-Dispositivo: El escritorio actúa como servidor local (lanServer.js), permitiendo conectar múltiples terminales móviles Android en la misma red Wi-Fi con idempotencia de transacciones en tiempo real.

Modularidad Multi-Sector: Diseñado para adaptarse a cualquier tipo de operación (comercios, bodegas, agro/ganadería, talleres, joyería, repuestos o servicios) mediante espacios, zonas, campos y emojis personalizables.

Rendimiento Extremo: Huella de memoria optimizada (100–200 MB de RAM en operación normal, techo < 400 MB) en equipos Windows estándar, libre de dependencias pesadas de IA o procesos innecesarios.

Seguridad y Trazabilidad: Proceso de renderizado aislado (contextIsolation: true), comunicación IPC estricta mediante contextBridge, Content Security Policy (CSP) activa y registro de operador + ID de dispositivo en cada movimiento.

2. Arquitectura y Estructura del Proyecto

Skyventory/
├── .gitignore               # Archivos y artefactos ignorados por Git
├── package.json             # Configuración del proyecto, versión (2.3.0) y scripts
├── src/
│   ├── main/                # Proceso principal de Electron (ciclo de vida, ventanas, diálogos)
│   │   └── index.js
│   ├── preload/             # Puente seguro IPC (contextBridge)
│   │   └── index.js
│   ├── renderer/            # Interfaz de escritorio (HTML/CSS/JS desacoplado de Node)
│   │   ├── index.html
│   │   ├── css/main.css
│   │   └── js/app.js
│   ├── server/              # Servidor HTTP/LAN para sincronización con dispositivos móviles
│   │   └── lanServer.js
│   ├── core/                # Servicios centrales, respaldos JSON y validaciones
│   ├── modules/             # Motor dinámico de módulos, zonas y relaciones
│   ├── database/            # Migraciones y repositorios nativos en SQLite
│   └── analytics/           # Motor estadístico determinista y métricas consolidadas
├── mobile/                  # Cliente móvil Android con paridad estética, QR y sincronización LAN
├── tests/                   # Suite de pruebas unitarias y de integración (`node:test`)
├── assets/                  # Iconografía limpia sobre fondo negro (Windows + Android)
└── docs/                    # Documentación técnica, licenciamiento y políticas


3. Características Principales (v2.3.0)

Escritorio (Windows / Electron)

Gestión Multi-Módulo y Zonas: Creación de espacios personalizados, control de stock, entradas, salidas, traslados entre zonas y catálogo visual enriquecido.

Motor QR Integrado: Generación e impresión de códigos QR por ítem/zona para operación rápida desde terminales móviles.

Métricas Consolidadas en Tiempo Real: Dashboard analítico determinista (totales financieros, tendencias, movimientos y ventas) que unifica tanto las operaciones locales del PC como las ventas enviadas desde dispositivos móviles.

Identificación de Operadores y Terminales: Trazabilidad completa mostrando tanto el nombre real del empleado/operador registrado como el ID único del dispositivo (SV-XXXXXXXX).

Copias de Seguridad JSON (Import / Export): Respaldo completo e importación verificada de configuraciones, módulos, productos, empleados, ventas y movimientos mediante diálogos nativos.

Interfaz Moderna y Personalizable: Temas Claro / Oscuro, animaciones fluidas y controles de ventana tipo semáforo refinados.

App Móvil (Android)

Paridad Estética y Controles Semáforo: Misma identidad visual del escritorio con modos Claro/Oscuro y controles rápidos de minimizar, pantalla inmersiva y cierre seguro de sesión.

Escáner QR para Ventas e Inventario: Lectura instantánea de productos para agregar al ticket de venta, consultar existencias o ejecutar movimientos de zona.

Alta de Productos en Campo: Registro de nuevos ítems directamente desde el teléfono con sincronización inmediata hacia la base de datos SQLite del PC.

4. Requisitos y Configuración

Requisitos Previos

Node.js v20 o superior (probado en v24.19.0) con soporte nativo para node:sqlite.

Git.

Red local (Wi-Fi / LAN) para vincular dispositivos móviles Android con la estación principal de escritorio.

Instalación de Dependencias

npm install


(Nota en Windows PowerShell: si las políticas de ejecución restringen scripts, utilizar npm.cmd install).

5. Comandos Disponibles

Iniciar la aplicación de escritorio en modo desarrollo

npm start


(o npm.cmd start)

Ejecutar la suite completa de pruebas automatizadas

npm test


(o node --test tests/**/*.test.js)

6. Hoja de Ruta y Estado de Versiones

[x] v1.x — Arquitectura Base, SQLite Nativo y Motor Analítico: Aislamiento IPC seguro, migraciones versionadas en SQLite y estadísticas deterministas.

[x] v2.2.x — Optimización de Memoria, QR, Temas y Limpieza Core: Eliminación de dependencias pesadas de IA, reducción de consumo a ~100–200 MB de RAM, modo Claro/Oscuro, animaciones y generación QR.

[x] v2.3.0 — Paridad Móvil-Desktop, Respaldos JSON y Trazabilidad Completa: Escáner QR en ventas móviles, registro de productos desde teléfono hacia PC, métricas globales unificadas, visibilidad del nombre real del operador junto al dispositivo, controles semáforo en Android y respaldos JSON exportables/importables.

[ ] v2.4.0 (Próxima) — Licenciamiento Offline Ed25519 y Empaquetado Comercial LTS: Activación criptográfica sin internet vinculada por hardware (Device ID), protección de bytecode V8 (bytenode) y asistente de primer inicio con EULA / Política de Tratamiento de Datos.
