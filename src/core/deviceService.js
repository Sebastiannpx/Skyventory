const crypto = require('node:crypto');

/**
 * Skyventory Desktop V2.0.0 - Servicio de Gestión de Dispositivos Móviles y Pairing
 * Estudio: Nava Lab
 */

class DeviceService {
  constructor(databaseManager) {
    this.dbManager = databaseManager;
  }

  get db() {
    return this.dbManager.connect();
  }

  /**
   * Genera un código de pairing único de 24 caracteres agrupado en 6 bloques de 4
   * Formato: XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
   * Expira por defecto en 10 minutos (600 segundos)
   */
  createPairingCode(ttlSeconds = 600) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Base 32 sin caracteres confusos (0, O, 1, I)
    const bytes = crypto.randomBytes(24);
    let raw = '';
    for (let i = 0; i < 24; i++) {
      raw += chars[bytes[i] % chars.length];
    }

    const formattedCode = raw.match(/.{1,4}/g).join('-');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();

    const stmt = this.db.prepare(`
      INSERT INTO _pairing_codes (code, created_at, expires_at, used)
      VALUES (?, ?, ?, 0)
    `);
    stmt.run(formattedCode, now.toISOString(), expiresAt);

    return {
      code: formattedCode,
      createdAt: now.toISOString(),
      expiresAt,
      ttlSeconds
    };
  }

  /**
   * Valida y consume el código de 24 caracteres para vincular un dispositivo.
   * Entrega un pairingToken permanente e inmutable.
   */
  pairDevice({ rawCode, deviceId, employeeName }) {
    if (!rawCode || !deviceId) {
      throw new Error('Código de vinculación y Device ID son requeridos.');
    }

    // Normalizar código
    const cleanCode = rawCode.toUpperCase().trim();

    const codeRow = this.db.prepare(`
      SELECT * FROM _pairing_codes
      WHERE code = ? AND used = 0
    `).get(cleanCode);

    if (!codeRow) {
      throw new Error('El código de vinculación no existe o ya fue utilizado.');
    }

    const now = new Date();
    if (new Date(codeRow.expires_at) < now) {
      throw new Error('El código de vinculación ha expirado. Genera uno nuevo en Desktop.');
    }

    // Comprobar si el dispositivo ya está registrado
    const existingDevice = this.db.prepare('SELECT * FROM _devices WHERE id = ?').get(deviceId);
    const token = crypto.randomBytes(32).toString('hex');
    const assignedEmployee = (employeeName && employeeName.trim()) ? employeeName.trim() : (existingDevice ? existingDevice.employee_name : 'Operador Asignado');

    this.db.exec('BEGIN TRANSACTION;');
    try {
      // Marcar código como usado
      this.db.prepare('UPDATE _pairing_codes SET used = 1 WHERE code = ?').run(cleanCode);

      if (existingDevice) {
        // Actualizar dispositivo existente
        this.db.prepare(`
          UPDATE _devices
          SET pairing_token = ?, employee_name = ?, status = 'ACTIVE', last_seen = ?
          WHERE id = ?
        `).run(token, assignedEmployee, now.toISOString(), deviceId);
      } else {
        // Insertar nuevo dispositivo
        this.db.prepare(`
          INSERT INTO _devices (id, employee_name, pairing_token, status, created_at, last_seen)
          VALUES (?, ?, ?, 'ACTIVE', ?, ?)
        `).run(deviceId, assignedEmployee, token, now.toISOString(), now.toISOString());
      }

      this.db.exec('COMMIT;');

      return {
        deviceId,
        employeeName: assignedEmployee,
        pairingToken: token,
        status: 'ACTIVE',
        pairedAt: now.toISOString()
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Valida las credenciales permanentes de un dispositivo para operar en la API
   */
  authenticateDevice(deviceId, pairingToken) {
    if (!deviceId || !pairingToken) return null;

    const device = this.db.prepare(`
      SELECT * FROM _devices
      WHERE id = ? AND pairing_token = ?
    `).get(deviceId, pairingToken);

    if (!device) return null;
    if (device.status !== 'ACTIVE') return null;

    // Actualizar heartbeat / last seen
    this.db.prepare('UPDATE _devices SET last_seen = ? WHERE id = ?')
      .run(new Date().toISOString(), deviceId);

    return {
      id: device.id,
      employeeName: device.employee_name,
      status: device.status,
      createdAt: device.created_at,
      lastSeen: new Date().toISOString()
    };
  }

  /**
   * Lista todos los dispositivos vinculados para el panel de administración Desktop
   */
  listDevices() {
    return this.db.prepare('SELECT id, employee_name, status, created_at, last_seen FROM _devices ORDER BY created_at DESC').all()
      .map((d) => ({
        id: d.id,
        employeeName: d.employee_name,
        status: d.status,
        createdAt: d.created_at,
        lastSeen: d.last_seen
      }));
  }

  /**
   * Reasignar empleado desde Desktop (Requisito: solo el admin puede cambiarlo)
   */
  reassignEmployee(deviceId, newEmployeeName) {
    const trimmed = (newEmployeeName || '').trim();
    if (!trimmed) throw new Error('El nombre del empleado no puede estar vacío.');

    const res = this.db.prepare('UPDATE _devices SET employee_name = ? WHERE id = ?').run(trimmed, deviceId);
    if (res.changes === 0) throw new Error(`Dispositivo "${deviceId}" no encontrado.`);

    return this.getDeviceById(deviceId);
  }

  /**
   * Desactivar / Revocar acceso de un dispositivo móvil
   */
  setDeviceStatus(deviceId, status) {
    const allowed = ['ACTIVE', 'REVOKED', 'INACTIVE'];
    if (!allowed.includes(status)) throw new Error('Estado de dispositivo inválido.');

    const res = this.db.prepare('UPDATE _devices SET status = ? WHERE id = ?').run(status, deviceId);
    if (res.changes === 0) throw new Error(`Dispositivo "${deviceId}" no encontrado.`);

    return this.getDeviceById(deviceId);
  }

  getDeviceById(deviceId) {
    const d = this.db.prepare('SELECT id, employee_name, status, created_at, last_seen FROM _devices WHERE id = ?').get(deviceId);
    if (!d) return null;
    return {
      id: d.id,
      employeeName: d.employee_name,
      status: d.status,
      createdAt: d.created_at,
      lastSeen: d.last_seen
    };
  }
}

module.exports = { DeviceService };

