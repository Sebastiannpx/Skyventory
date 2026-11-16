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
   * Genera un código de empleado único e irrepetible combinando iniciales y un número determinista de 5 dígitos
   * Ejemplo: "Joel Navas" -> "JN-48192"
   */
  static generateEmployeeCode(name, deviceId) {
    const cleanName = (name || 'Operador').trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const words = cleanName.split(/\s+/).filter(Boolean);
    let initials = 'OP';
    if (words.length >= 2) {
      initials = (words[0][0] || 'E') + (words[1][0] || 'O');
    } else if (words.length === 1 && words[0].length >= 2) {
      initials = words[0].slice(0, 2);
    } else if (words.length === 1) {
      initials = words[0][0] + '1';
    }

    // Hash numérico determinista de 5 dígitos basado en el deviceId para garantizar que sea único e irrepetible
    let hash = 0;
    const seed = (deviceId || 'SV-00000000') + ':' + cleanName;
    for (let i = 0; i < seed.length; i++) {
      hash = ((hash << 5) - hash) + seed.charCodeAt(i);
      hash |= 0;
    }
    const uniqueNumber = Math.abs(hash % 90000) + 10000; // Rango 10000-99999
    return `${initials}-${uniqueNumber}`;
  }

  /**
   * Genera un código de pairing único de 24 caracteres agrupado en 6 bloques de 4
   * Formato: XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
   * Expira por defecto en 10 minutos (600 segundos)
   */
  createPairingCode(ttlSeconds = 600, host = '127.0.0.1', port = 43211) {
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

    const qrPayload = JSON.stringify({
      type: 'SKYVENTORY_PAIR',
      code: formattedCode,
      host,
      port,
      serverName: 'Skyventory Desktop Server'
    });

    return {
      code: formattedCode,
      createdAt: now.toISOString(),
      expiresAt,
      ttlSeconds,
      host,
      port,
      qrPayload
    };
  }

  /**
   * Valida y consume el código de 24 caracteres para vincular un dispositivo.
   * Entrega un pairingToken permanente e inmutable y su código de empleado único.
   */
  pairDevice({ rawCode, deviceId, employeeName, employeeCode }) {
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
    const computedCode = employeeCode || (existingDevice && existingDevice.employee_code ? existingDevice.employee_code : DeviceService.generateEmployeeCode(assignedEmployee, deviceId));

    this.db.exec('BEGIN TRANSACTION;');
    try {
      // Marcar código como usado
      this.db.prepare('UPDATE _pairing_codes SET used = 1 WHERE code = ?').run(cleanCode);

      if (existingDevice) {
        // Actualizar dispositivo existente
        this.db.prepare(`
          UPDATE _devices
          SET pairing_token = ?, employee_name = ?, employee_code = ?, status = 'ACTIVE', last_seen = ?
          WHERE id = ?
        `).run(token, assignedEmployee, computedCode, now.toISOString(), deviceId);
      } else {
        // Insertar nuevo dispositivo
        this.db.prepare(`
          INSERT INTO _devices (id, employee_name, employee_code, pairing_token, status, created_at, last_seen)
          VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)
        `).run(deviceId, assignedEmployee, computedCode, token, now.toISOString(), now.toISOString());
      }

      this.db.exec('COMMIT;');

      return {
        deviceId,
        employeeName: assignedEmployee,
        employeeCode: computedCode,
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
      employeeCode: device.employee_code || DeviceService.generateEmployeeCode(device.employee_name, device.id),
      status: device.status,
      createdAt: device.created_at,
      lastSeen: new Date().toISOString()
    };
  }

  /**
   * Lista todos los dispositivos vinculados para el panel de administración Desktop
   */
  listDevices() {
    return this.db.prepare('SELECT id, employee_name, employee_code, status, created_at, last_seen FROM _devices ORDER BY created_at DESC').all()
      .map((d) => ({
        id: d.id,
        employeeName: d.employee_name,
        employeeCode: d.employee_code || DeviceService.generateEmployeeCode(d.employee_name, d.id),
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

    const newCode = DeviceService.generateEmployeeCode(trimmed, deviceId);
    const res = this.db.prepare('UPDATE _devices SET employee_name = ?, employee_code = ? WHERE id = ?').run(trimmed, newCode, deviceId);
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
    const d = this.db.prepare('SELECT id, employee_name, employee_code, status, created_at, last_seen FROM _devices WHERE id = ?').get(deviceId);
    if (!d) return null;
    return {
      id: d.id,
      employeeName: d.employee_name,
      employeeCode: d.employee_code || DeviceService.generateEmployeeCode(d.employee_name, d.id),
      status: d.status,
      createdAt: d.created_at,
      lastSeen: d.last_seen
    };
  }
}

module.exports = { DeviceService };

