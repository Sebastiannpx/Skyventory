const crypto = require('node:crypto');
const { ValidationService, FIELD_TYPES } = require('./validation');

/**
 * Project Core - Servicio de Módulos Dinámicos
 * Estudio: Nava Lab
 */

class ModuleService {
  constructor(databaseManager) {
    this.dbManager = databaseManager;
  }

  get db() {
    return this.dbManager.connect();
  }

  /**
   * Crea un módulo junto con sus campos iniciales dentro de una transacción
   */
  createModule(moduleDef, fields = []) {
    const validMod = ValidationService.validateModuleDefinition(moduleDef);
    const validFields = fields.map((f) => ValidationService.validateFieldDefinition(f));

    const moduleId = crypto.randomUUID();
    const now = new Date().toISOString();

    const insertMod = this.db.prepare(`
      INSERT INTO _modules (id, name, slug, description, icon, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertField = this.db.prepare(`
      INSERT INTO _fields (id, module_id, name, key, type, required, default_value, target_module_id, options_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Transacción atómica
    this.db.exec('BEGIN TRANSACTION;');
    try {
      insertMod.run(
        moduleId,
        validMod.name,
        validMod.slug,
        validMod.description,
        validMod.icon,
        now,
        now
      );

      for (const field of validFields) {
        const fieldId = crypto.randomUUID();
        insertField.run(
          fieldId,
          moduleId,
          field.name,
          field.key,
          field.type,
          field.required ? 1 : 0,
          field.defaultValue !== null ? JSON.stringify(field.defaultValue) : null,
          field.targetModuleId,
          JSON.stringify(field.options),
          now
        );
      }

      this.db.exec('COMMIT;');
      return this.getModuleById(moduleId);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Añade un nuevo campo a un módulo existente
   */
  addField(moduleId, fieldDef) {
    const validField = ValidationService.validateFieldDefinition(fieldDef);
    const fieldId = crypto.randomUUID();
    const now = new Date().toISOString();

    const stmt = this.db.prepare(`
      INSERT INTO _fields (id, module_id, name, key, type, required, default_value, target_module_id, options_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      fieldId,
      moduleId,
      validField.name,
      validField.key,
      validField.type,
      validField.required ? 1 : 0,
      validField.defaultValue !== null ? JSON.stringify(validField.defaultValue) : null,
      validField.targetModuleId,
      JSON.stringify(validField.options),
      now
    );

    return this.getFieldById(fieldId);
  }

  /**
   * Obtiene un módulo con todos sus campos
   */
  getModuleById(moduleId) {
    const mod = this.db.prepare('SELECT * FROM _modules WHERE id = ?').get(moduleId);
    if (!mod) return null;

    const fields = this.db.prepare('SELECT * FROM _fields WHERE module_id = ? ORDER BY created_at ASC').all(moduleId);
    return {
      ...mod,
      fields: fields.map(this._formatField)
    };
  }

  /**
   * Obtiene un módulo por su slug
   */
  getModuleBySlug(slug) {
    const mod = this.db.prepare('SELECT * FROM _modules WHERE slug = ?').get(slug);
    if (!mod) return null;

    const fields = this.db.prepare('SELECT * FROM _fields WHERE module_id = ? ORDER BY created_at ASC').all(mod.id);
    return {
      ...mod,
      fields: fields.map(this._formatField)
    };
  }

  /**
   * Lista todos los módulos creados
   */
  listModules() {
    const modules = this.db.prepare('SELECT * FROM _modules ORDER BY created_at ASC').all();
    return modules.map((mod) => {
      const fieldCount = this.db.prepare('SELECT COUNT(*) as count FROM _fields WHERE module_id = ?').get(mod.id).count;
      const recordCount = this.db.prepare('SELECT COUNT(*) as count FROM _records WHERE module_id = ?').get(mod.id).count;
      return {
        ...mod,
        fieldCount: Number(fieldCount),
        recordCount: Number(recordCount)
      };
    });
  }

  deleteModule(moduleId) {
    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare('DELETE FROM _relationships WHERE source_module_id = ? OR target_module_id = ?').run(moduleId, moduleId);
      this.db.prepare('DELETE FROM _records WHERE module_id = ?').run(moduleId);
      this.db.prepare('DELETE FROM _fields WHERE module_id = ?').run(moduleId);
      const res = this.db.prepare('DELETE FROM _modules WHERE id = ?').run(moduleId);
      this.db.exec('COMMIT;');
      return res.changes > 0;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  getFieldById(fieldId) {
    const row = this.db.prepare('SELECT * FROM _fields WHERE id = ?').get(fieldId);
    return row ? this._formatField(row) : null;
  }

  _formatField(row) {
    return {
      id: row.id,
      moduleId: row.module_id,
      name: row.name,
      key: row.key,
      type: row.type,
      required: Boolean(row.required),
      defaultValue: row.default_value ? JSON.parse(row.default_value) : null,
      targetModuleId: row.target_module_id,
      options: row.options_json ? JSON.parse(row.options_json) : {},
      createdAt: row.created_at
    };
  }
}

module.exports = {
  ModuleService
};
