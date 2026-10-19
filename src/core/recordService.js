const crypto = require('node:crypto');
const { ValidationService, FIELD_TYPES, ValidationError } = require('./validation');

/**
 * Project Core - Servicio de Registros y Relaciones
 * Estudio: Nava Lab
 */

class RecordService {
  constructor(databaseManager, moduleService) {
    this.dbManager = databaseManager;
    this.moduleService = moduleService;
  }

  get db() {
    return this.dbManager.connect();
  }

  /**
   * Crea un registro validando estrictamente sus campos y gestionando relaciones
   */
  createRecord(moduleId, rawData) {
    const moduleObj = this.moduleService.getModuleById(moduleId);
    if (!moduleObj) {
      throw new ValidationError(`El módulo con ID "${moduleId}" no existe.`);
    }

    // 1. Validar y limpiar datos según la definición de los campos
    const cleanedData = ValidationService.validateRecordData(rawData, moduleObj.fields);

    const recordId = crypto.randomUUID();
    const now = new Date().toISOString();

    const insertRecord = this.db.prepare(`
      INSERT INTO _records (id, module_id, data_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertRel = this.db.prepare(`
      INSERT INTO _relationships (id, source_module_id, source_record_id, target_module_id, target_record_id, field_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    this.db.exec('BEGIN TRANSACTION;');
    try {
      insertRecord.run(
        recordId,
        moduleId,
        JSON.stringify(cleanedData),
        now,
        now
      );

      // 2. Si hay campos de tipo 'relation', poblar la tabla de relaciones indexadas
      for (const field of moduleObj.fields) {
        if (field.type === FIELD_TYPES.RELATION && cleanedData[field.key]) {
          const targetRecordId = cleanedData[field.key];
          insertRel.run(
            crypto.randomUUID(),
            moduleId,
            recordId,
            field.targetModuleId,
            targetRecordId,
            field.id,
            now
          );
        }
      }

      this.db.exec('COMMIT;');
      return this.getRecordById(recordId);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Obtiene un registro por ID
   */
  getRecordById(recordId) {
    const row = this.db.prepare('SELECT * FROM _records WHERE id = ?').get(recordId);
    if (!row) return null;

    return {
      id: row.id,
      moduleId: row.module_id,
      data: JSON.parse(row.data_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Lista todos los registros de un módulo con paginación
   */
  listRecords(moduleId, { limit = 100, offset = 0 } = {}) {
    const rows = this.db.prepare(`
      SELECT * FROM _records 
      WHERE module_id = ? 
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `).all(moduleId, limit, offset);

    return rows.map((r) => ({
      id: r.id,
      moduleId: r.module_id,
      data: JSON.parse(r.data_json),
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  deleteRecord(recordId) {
    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare('DELETE FROM _relationships WHERE source_record_id = ? OR target_record_id = ?').run(recordId, recordId);
      const res = this.db.prepare('DELETE FROM _records WHERE id = ?').run(recordId);
      this.db.exec('COMMIT;');
      return res.changes > 0;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Busca registros relacionados
   */
  getRelatedRecords(sourceRecordId) {
    const rels = this.db.prepare(`
      SELECT r.*, rec.data_json, m.name as target_module_name
      FROM _relationships r
      JOIN _records rec ON r.target_record_id = rec.id
      JOIN _modules m ON r.target_module_id = m.id
      WHERE r.source_record_id = ?
    `).all(sourceRecordId);

    return rels.map((r) => ({
      relationshipId: r.id,
      targetModuleId: r.target_module_id,
      targetModuleName: r.target_module_name,
      targetRecordId: r.target_record_id,
      data: JSON.parse(r.data_json)
    }));
  }
}

module.exports = {
  RecordService
};
