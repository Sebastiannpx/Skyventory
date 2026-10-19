/**
 * Project Core - Tipos de Campo Permitidos y Validaciones
 * Estudio: Nava Lab
 */

const FIELD_TYPES = Object.freeze({
  TEXT: 'text',
  INTEGER: 'integer',
  DECIMAL: 'decimal',
  DATE: 'date',
  BOOLEAN: 'boolean',
  MONEY: 'money',
  RELATION: 'relation'
});

class ValidationError extends Error {
  constructor(message, fieldKey = null) {
    super(message);
    this.name = 'ValidationError';
    this.fieldKey = fieldKey;
  }
}

/**
 * Validador central de datos y metadatos
 */
class ValidationService {
  /**
   * Valida la definición de un módulo
   */
  static validateModuleDefinition(def) {
    if (!def || typeof def !== 'object') {
      throw new ValidationError('La definición del módulo debe ser un objeto.');
    }
    if (!def.name || typeof def.name !== 'string' || def.name.trim().length === 0) {
      throw new ValidationError('El nombre del módulo es obligatorio y no puede estar vacío.');
    }
    if (def.name.length > 60) {
      throw new ValidationError('El nombre del módulo no puede exceder los 60 caracteres.');
    }

    const slug = (def.slug || def.name)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '_')
      .replace(/^-+|-+$/g, '');

    if (!slug) {
      throw new ValidationError('El slug del módulo generado no es válido.');
    }

    return {
      name: def.name.trim(),
      slug,
      description: def.description ? String(def.description).trim() : '',
      icon: def.icon ? String(def.icon).trim() : 'box'
    };
  }

  /**
   * Valida la definición de un campo
   */
  static validateFieldDefinition(field) {
    if (!field || typeof field !== 'object') {
      throw new ValidationError('La definición del campo debe ser un objeto.');
    }
    if (!field.name || typeof field.name !== 'string' || field.name.trim().length === 0) {
      throw new ValidationError('El nombre del campo es obligatorio.');
    }

    const key = (field.key || field.name)
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '_')
      .replace(/^-+|-+$/g, '');

    if (!key) {
      throw new ValidationError('La clave (key) del campo no es válida.');
    }

    const type = String(field.type || '').toLowerCase();
    const validTypes = Object.values(FIELD_TYPES);
    if (!validTypes.includes(type)) {
      throw new ValidationError(`Tipo de campo inválido: "${type}". Tipos admitidos: ${validTypes.join(', ')}`);
    }

    if (type === FIELD_TYPES.RELATION) {
      if (!field.targetModuleId) {
        throw new ValidationError('Un campo de tipo "relation" requiere especificar "targetModuleId".', key);
      }
    }

    return {
      name: field.name.trim(),
      key,
      type,
      required: Boolean(field.required),
      defaultValue: field.defaultValue !== undefined ? field.defaultValue : null,
      targetModuleId: field.targetModuleId || null,
      options: field.options || {}
    };
  }

  /**
   * Valida un registro completo frente a la lista de campos de un módulo
   */
  static validateRecordData(data, fields) {
    if (!data || typeof data !== 'object') {
      throw new ValidationError('Los datos del registro deben ser un objeto.');
    }

    const cleanedData = {};

    for (const field of fields) {
      const val = data[field.key];

      // 1. Verificación de campo obligatorio
      const isEmpty = val === undefined || val === null || val === '';
      if (field.required && isEmpty) {
        throw new ValidationError(`El campo "${field.name}" es obligatorio.`, field.key);
      }

      if (isEmpty) {
        cleanedData[field.key] = field.defaultValue !== undefined ? field.defaultValue : null;
        continue;
      }

      // 2. Validación y coerción estricta por tipo
      cleanedData[field.key] = this.validateAndCoerceValue(val, field);
    }

    return cleanedData;
  }

  /**
   * Coerción y validación de tipos
   */
  static validateAndCoerceValue(val, field) {
    const { key, name, type } = field;

    switch (type) {
      case FIELD_TYPES.TEXT:
        return String(val).trim();

      case FIELD_TYPES.INTEGER: {
        const num = Number(val);
        if (!Number.isInteger(num)) {
          throw new ValidationError(`El campo "${name}" debe ser un número entero.`, key);
        }
        return num;
      }

      case FIELD_TYPES.DECIMAL: {
        const num = Number(val);
        if (Number.isNaN(num) || !Number.isFinite(num)) {
          throw new ValidationError(`El campo "${name}" debe ser un número decimal válido.`, key);
        }
        return num;
      }

      case FIELD_TYPES.MONEY: {
        const num = Number(val);
        if (Number.isNaN(num) || !Number.isFinite(num)) {
          throw new ValidationError(`El campo "${name}" debe ser un valor monetario válido.`, key);
        }
        // Redondeo exacto a 2 decimales para evitar problemas de coma flotante
        return Math.round(num * 100) / 100;
      }

      case FIELD_TYPES.BOOLEAN:
        return Boolean(val);

      case FIELD_TYPES.DATE: {
        const timestamp = Date.parse(val);
        if (Number.isNaN(timestamp)) {
          throw new ValidationError(`El campo "${name}" debe tener una fecha válida (formato YYYY-MM-DD o ISO).`, key);
        }
        return new Date(timestamp).toISOString();
      }

      case FIELD_TYPES.RELATION: {
        if (typeof val !== 'string' && typeof val !== 'number') {
          throw new ValidationError(`El campo relacional "${name}" debe contener el ID del registro relacionado.`, key);
        }
        return String(val);
      }

      default:
        return val;
    }
  }
}

module.exports = {
  FIELD_TYPES,
  ValidationError,
  ValidationService
};
