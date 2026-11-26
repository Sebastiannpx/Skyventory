const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

/**
 * Project Core - Inicialización de SQLite y Migraciones
 * Estudio: Nava Lab
 */

const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_schema',
    up: (db) => {
      // 1. Tabla de Control de Migraciones
      db.exec(`
        CREATE TABLE IF NOT EXISTS _migrations (
          version INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at TEXT NOT NULL
        );
      `);

      // 2. Tabla de Metadatos de Módulos
      db.exec(`
        CREATE TABLE IF NOT EXISTS _modules (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          description TEXT,
          icon TEXT DEFAULT 'box',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      // 3. Tabla de Metadatos de Campos por Módulo
      db.exec(`
        CREATE TABLE IF NOT EXISTS _fields (
          id TEXT PRIMARY KEY,
          module_id TEXT NOT NULL,
          name TEXT NOT NULL,
          key TEXT NOT NULL,
          type TEXT NOT NULL,
          required INTEGER DEFAULT 0,
          default_value TEXT,
          target_module_id TEXT,
          options_json TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY (module_id) REFERENCES _modules (id) ON DELETE CASCADE,
          UNIQUE (module_id, key)
        );
      `);

      // 4. Tabla de Registros de Datos
      db.exec(`
        CREATE TABLE IF NOT EXISTS _records (
          id TEXT PRIMARY KEY,
          module_id TEXT NOT NULL,
          data_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (module_id) REFERENCES _modules (id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_records_module ON _records (module_id);
        CREATE INDEX IF NOT EXISTS idx_records_created ON _records (created_at);
      `);

      // 5. Tabla de Relaciones Directas entre Registros
      db.exec(`
        CREATE TABLE IF NOT EXISTS _relationships (
          id TEXT PRIMARY KEY,
          source_module_id TEXT NOT NULL,
          source_record_id TEXT NOT NULL,
          target_module_id TEXT NOT NULL,
          target_record_id TEXT NOT NULL,
          field_id TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY (source_record_id) REFERENCES _records (id) ON DELETE CASCADE,
          FOREIGN KEY (target_record_id) REFERENCES _records (id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_rel_source ON _relationships (source_module_id, source_record_id);
        CREATE INDEX IF NOT EXISTS idx_rel_target ON _relationships (target_module_id, target_record_id);
      `);
    }
  },
  {
    version: 2,
    name: 'mobile_sync_and_devices',
    up: (db) => {
      // 6. Dispositivos Móviles Vinculados
      db.exec(`
        CREATE TABLE IF NOT EXISTS _devices (
          id TEXT PRIMARY KEY,
          employee_name TEXT NOT NULL,
          pairing_token TEXT UNIQUE NOT NULL,
          status TEXT NOT NULL DEFAULT 'ACTIVE',
          created_at TEXT NOT NULL,
          last_seen TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_devices_token ON _devices (pairing_token);
        CREATE INDEX IF NOT EXISTS idx_devices_status ON _devices (status);
      `);

      // 7. Códigos Temporales de Pairing (24 caracteres)
      db.exec(`
        CREATE TABLE IF NOT EXISTS _pairing_codes (
          code TEXT PRIMARY KEY,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used INTEGER DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_pairing_code_active ON _pairing_codes (expires_at, used);
      `);

      // 8. Registro de Auditoría de Operaciones Offline/LAN (Idempotencia y Trazabilidad)
      db.exec(`
        CREATE TABLE IF NOT EXISTS _operations_log (
          operation_id TEXT PRIMARY KEY,
          device_id TEXT NOT NULL,
          employee_name TEXT NOT NULL,
          type TEXT NOT NULL,
          product_id TEXT,
          quantity REAL DEFAULT 0,
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL,
          reason TEXT,
          server_timestamp TEXT NOT NULL,
          client_timestamp TEXT NOT NULL,
          FOREIGN KEY (device_id) REFERENCES _devices (id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_ops_device ON _operations_log (device_id);
        CREATE INDEX IF NOT EXISTS idx_ops_type ON _operations_log (type);
        CREATE INDEX IF NOT EXISTS idx_ops_timestamp ON _operations_log (server_timestamp);
      `);
    }
  },
  {
    version: 3,
    name: 'employee_codes_and_sales_cross',
    up: (db) => {
      try {
        db.exec('ALTER TABLE _devices ADD COLUMN employee_code TEXT;');
      } catch (_) {}
    }
  },
  {
    version: 4,
    name: 'movements_kardex_v2_2_2',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS movements (
          id TEXT PRIMARY KEY,
          product_id TEXT,
          product_name TEXT,
          movement_type TEXT NOT NULL,
          quantity REAL DEFAULT 0,
          from_zone TEXT,
          to_zone TEXT,
          employee_name TEXT,
          employee_code TEXT,
          terminal_id TEXT,
          notes TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_movements_type ON movements (movement_type);
        CREATE INDEX IF NOT EXISTS idx_movements_created ON movements (created_at);
        CREATE INDEX IF NOT EXISTS idx_movements_product ON movements (product_id);
        CREATE INDEX IF NOT EXISTS idx_movements_employee ON movements (employee_name);
        CREATE INDEX IF NOT EXISTS idx_movements_terminal ON movements (terminal_id);
      `);
    }
  }
];

class DatabaseManager {
  constructor(dbPath = null) {
    // Si no se especifica ruta, usa memoria para pruebas, o la ruta de datos estándar
    this.dbPath = dbPath || ':memory:';
    this.db = null;
  }

  connect() {
    if (this.db) return this.db;

    if (this.dbPath !== ':memory:') {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    this.db = new DatabaseSync(this.dbPath);
    // Habilitar claves foráneas y modo WAL para máximo rendimiento en disco
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }

    this.runMigrations();
    return this.db;
  }

  runMigrations() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db.prepare('SELECT version FROM _migrations').all();
    const appliedVersions = new Set(appliedRows.map((r) => r.version));

    for (const migration of MIGRATIONS) {
      if (!appliedVersions.has(migration.version)) {
        migration.up(this.db);
        const stmt = this.db.prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)');
        stmt.run(migration.version, migration.name, new Date().toISOString());
      }
    }
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

module.exports = {
  DatabaseManager,
  MIGRATIONS
};
