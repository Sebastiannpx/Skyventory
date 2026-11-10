# Plan de Arquitectura e Integración LAN: Skyventory Desktop ↔ Mobile (V2.0.0)

## 1. Principios de Integración
1. **Desktop como Autoridad Central:** Desktop mantiene la base de datos única y fidedigna (SQLite en modo WAL). Mobile es cliente offline-first con cola de operaciones transaccional.
2. **Descubrimiento Cero Configuración (LAN):**
   - Servidor UDP Beacon en Desktop que responde a broadcasts en puerto 43210:
     - Mobile envía un paquete UDP broadcast: `{"cmd": "DISCOVER_SKYVENTORY", "version": "2.0.0"}`
     - Desktop responde con: `{"service": "SKYVENTORY_DESKTOP", "version": "2.0.0", "name": "Skyventory Server", "host": "<IP_LOCAL>", "port": 43211}`
   - Fallback de ingreso manual de IP si la red Wi-Fi aísla clientes (AP Isolation).
3. **Servidor HTTP Local (Node.js nativo `node:http`):**
   - Puerto por defecto: `43211` (configurable si está ocupado).
   - Sin dependencias pesadas externas; usa librerías nativas `node:http`, `node:crypto`, `node:dgram`.
   - Endpoints versionados `/api/v1/`:
     - `GET  /api/v1/health` -> Estado del servidor, versión, nombre del nodo.
     - `POST /api/v1/pairing/request` -> Valida código de 24 caracteres, asocia Device ID y entrega token de sesión permanente.
     - `POST /api/v1/sync` -> Procesa lote de operaciones pendientes con idempotencia estricta por `operation_id`.
     - `GET  /api/v1/products` -> Catálogo de productos para cache offline en Mobile.

4. **Esquema de Migración SQLite en Desktop (`_devices`, `_pairing_codes`, `_operations_log`):**
   - `_devices`: `(id TEXT PRIMARY KEY, employee_name TEXT, pairing_token TEXT UNIQUE, status TEXT, created_at TEXT, last_seen TEXT)`
   - `_pairing_codes`: `(code TEXT PRIMARY KEY, created_at TEXT, expires_at TEXT, used INTEGER DEFAULT 0)`
   - `_operations_log`: `(operation_id TEXT PRIMARY KEY, device_id TEXT, employee_name TEXT, type TEXT, product_id TEXT, quantity REAL, payload_json TEXT, status TEXT, server_timestamp TEXT, client_timestamp TEXT)`

5. **Idempotencia Estricta:**
   - Si `operation_id` ya existe en `_operations_log`:
     - Devuelve `{ operation_id, status: "ALREADY_SYNCED", server_timestamp }` sin duplicar la transacción.
   - Si es nueva:
     - Se valida existencia de producto y stock disponible si es `SALE`/`EXIT`.
     - Si hay inconsistencia, se registra como `status = "CONFLICT"` con motivo explícito y se devuelve al cliente sin alterar el stock erróneamente.
     - Si es válida, se actualiza el stock en `_records` de Desktop mediante transacción atómica y se registra como `SYNCED`.

6. **UI Desktop:**
   - Nueva pestaña / botón de acceso a **Dispositivos Móviles** en la barra de navegación.
   - Modal/Panel para ver lista de terminales vinculadas, estado en vivo, reasignación de empleado, revocación de credenciales y generación de código de pairing de 24 caracteres con temporizador.

7. **UI y Servicios Mobile:**
   - Conexión real en `PairingService` hacia el handshake HTTP contra Desktop.
   - `DesktopSyncService` con escaneo UDP activo y vaciado de cola por lotes hacia `/api/v1/sync`.

