/**
 * Skyventory Desktop V2.0.0 - Motor de Sincronización, Idempotencia y Auditoría
 * Estudio: Nava Lab
 */

const OPERATION_TYPES = {
  SALE: 'SALE',
  ENTRY: 'ENTRY',
  EXIT: 'EXIT',
  ADJUSTMENT: 'ADJUSTMENT'
};

const SYNC_STATUS = {
  SYNCED: 'SYNCED',
  ALREADY_SYNCED: 'ALREADY_SYNCED',
  CONFLICT: 'CONFLICT',
  FAILED: 'FAILED'
};

class SyncService {
  constructor(databaseManager, recordService, moduleService) {
    this.dbManager = databaseManager;
    this.recordService = recordService;
    this.moduleService = moduleService;
  }

  get db() {
    return this.dbManager.connect();
  }

  /**
   * Procesa un lote de operaciones enviadas por un dispositivo móvil.
   * Garantiza idempotencia estricta, validación de negocio y registro de auditoría.
   */
  processOperationsBatch(device, operations = []) {
    if (!Array.isArray(operations)) {
      throw new Error('El lote de operaciones debe ser una lista.');
    }

    const results = [];
    for (const op of operations) {
      const res = this.processSingleOperation(device, op);
      results.push(res);
    }

    return results;
  }

  /**
   * Procesa una sola operación de forma atómica e idempotente.
   */
  processSingleOperation(device, op) {
    const operationId = op.operation_id || op.id;
    if (!operationId) {
      return {
        operation_id: null,
        status: SYNC_STATUS.FAILED,
        reason: 'La operación no incluye operation_id único.'
      };
    }

    // 1. Verificación de Idempotencia: ¿Ya existe en _operations_log?
    const existing = this.db.prepare(`
      SELECT * FROM _operations_log WHERE operation_id = ?
    `).get(operationId);

    if (existing) {
      return {
        operation_id: existing.operation_id,
        status: SYNC_STATUS.ALREADY_SYNCED,
        server_timestamp: existing.server_timestamp,
        reason: 'Operación procesada con anterioridad (idempotencia verificada).'
      };
    }

    const type = (op.type || '').toUpperCase();
    const productId = op.product_id || (op.payload && op.payload.product_id);
    const quantity = Number(op.quantity ?? (op.payload && op.payload.quantity) ?? 1);
    const clientTimestamp = op.timestamp || op.createdAt || new Date().toISOString();
    const serverTimestamp = new Date().toISOString();

    // 2. Validar que la operación tenga un tipo admitido
    if (!Object.values(OPERATION_TYPES).includes(type)) {
      const conflictRes = {
        operation_id: operationId,
        status: SYNC_STATUS.CONFLICT,
        reason: `Tipo de operación "${type}" no soportado. Tipos permitidos: SALE, ENTRY, EXIT, ADJUSTMENT.`
      };
      this._recordAuditLog(device, operationId, type, productId, quantity, op, conflictRes.status, conflictRes.reason, serverTimestamp, clientTimestamp);
      return conflictRes;
    }

    // 3. Obtener el producto del inventario de SQLite (si se especifica producto)
    let productRecord = null;
    let inventoryModuleId = null;

    if (productId) {
      const findRes = this._findProductRecord(productId);
      if (findRes) {
        productRecord = findRes.record;
        inventoryModuleId = findRes.moduleId;
      }
    }

    // 4. Si es SALE o EXIT y el producto existe, comprobar stock disponible
    if (productRecord && (type === OPERATION_TYPES.SALE || type === OPERATION_TYPES.EXIT)) {
      const currentStock = Number(productRecord.data.stock ?? 0);
      if (currentStock < quantity) {
        const conflictRes = {
          operation_id: operationId,
          status: SYNC_STATUS.CONFLICT,
          product_id: productId,
          reason: `Stock insuficiente en Desktop. Stock actual: ${currentStock}, Solicitado: ${quantity}.`
        };
        this._recordAuditLog(device, operationId, type, productId, quantity, op, conflictRes.status, conflictRes.reason, serverTimestamp, clientTimestamp);
        return conflictRes;
      }
    }

    // 5. Aplicar la operación al inventario de forma atómica en SQLite
    this.db.exec('BEGIN TRANSACTION;');
    try {
      if (productRecord && inventoryModuleId) {
        const currentStock = Number(productRecord.data.stock ?? 0);
        let newStock = currentStock;

        if (type === OPERATION_TYPES.SALE || type === OPERATION_TYPES.EXIT) {
          newStock = currentStock - quantity;
        } else if (type === OPERATION_TYPES.ENTRY) {
          newStock = currentStock + quantity;
        } else if (type === OPERATION_TYPES.ADJUSTMENT) {
          newStock = quantity;
        }

        const updatedData = { ...productRecord.data, stock: Math.max(0, newStock) };
        const now = new Date().toISOString();

        this.db.prepare(`
          UPDATE _records
          SET data_json = ?, updated_at = ?
          WHERE id = ?
        `).run(JSON.stringify(updatedData), now, productRecord.id);
      }

      // 6. Registrar en _operations_log (Auditoría permanente)
      this._recordAuditLog(device, operationId, type, productId, quantity, op, SYNC_STATUS.SYNCED, null, serverTimestamp, clientTimestamp);

      this.db.exec('COMMIT;');

      // 7. Si es una VENTA, registrar en el módulo de ventas de Desktop para cruce de datos (después del commit principal)
      if (type === OPERATION_TYPES.SALE) {
        this._recordSaleInSalesModule(device, op, productRecord);
      }

      return {
        operation_id: operationId,
        status: SYNC_STATUS.SYNCED,
        server_timestamp: serverTimestamp
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      return {
        operation_id: operationId,
        status: SYNC_STATUS.FAILED,
        reason: err.message
      };
    }
  }

  _recordAuditLog(device, operationId, type, productId, quantity, payload, status, reason, serverTimestamp, clientTimestamp) {
    this.db.prepare(`
      INSERT INTO _operations_log (
        operation_id, device_id, employee_name, type, product_id, quantity, payload_json, status, reason, server_timestamp, client_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      operationId,
      device ? device.id : 'UNKNOWN',
      device ? device.employeeName : 'Desconocido',
      type,
      productId || null,
      quantity,
      JSON.stringify(payload),
      status,
      reason || null,
      serverTimestamp,
      clientTimestamp
    );
  }

  _findProductRecord(productId) {
    // Buscar en los módulos que tengan campo 'stock' o 'codigo'
    const modules = this.moduleService.listModules();
    for (const mod of modules) {
      const records = this.recordService.listRecords(mod.id, { limit: 1000 });
      for (const r of records) {
        if (r.id === productId || r.data.codigo === productId || (r.data.descripcion && r.data.descripcion.toLowerCase() === productId.toLowerCase())) {
          return { record: r, moduleId: mod.id };
        }
      }
    }
    return null;
  }

  /**
   * Consulta el log de auditoría para el panel administrativo Desktop
   */
  getOperationsLog({ limit = 50, offset = 0 } = {}) {
    return this.db.prepare(`
      SELECT * FROM _operations_log
      ORDER BY server_timestamp DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset).map((row) => ({
      operationId: row.operation_id,
      deviceId: row.device_id,
      employeeName: row.employee_name,
      type: row.type,
      productId: row.product_id,
      quantity: row.quantity,
      status: row.status,
      reason: row.reason,
      serverTimestamp: row.server_timestamp,
      clientTimestamp: row.client_timestamp
    }));
  }

  /**
   * Retorna catálogo compacto para consumo offline de Mobile
   */
  getProductsCatalog() {
    const modules = this.moduleService.listModules();
    const catalog = [];

    for (const mod of modules) {
      const records = this.recordService.listRecords(mod.id, { limit: 1000 });
      for (const r of records) {
        catalog.push({
          id: r.id,
          moduleId: mod.id,
          moduleName: mod.name,
          code: r.data.codigo || r.id.substring(0, 8),
          description: r.data.descripcion || r.data.nombre || 'Sin descripción',
          price: Number(r.data.precio ?? r.data.costo ?? 0),
          stock: Number(r.data.stock ?? 0)
        });
      }
    }

    return catalog;
  }

  /**
   * Registra automáticamente la venta en el módulo de registros de Desktop
   */
  _recordSaleInSalesModule(device, op, productRecord) {
    if (!this.moduleService || !this.recordService) return;
    try {
      const modules = this.moduleService.listModules();
      let salesMod = modules.find((m) => m.slug === 'ventas' || m.slug === 'sales');
      if (!salesMod) {
        // Auto-crear módulo de ventas para registrar el cruce de datos
        salesMod = this.moduleService.createModule(
          { name: 'Ventas Móviles', slug: 'ventas', description: 'Registro automático de ventas sincronizadas por LAN', icon: 'shopping-cart' },
          [
            { name: 'Código Producto', key: 'codigo_producto', type: 'text', required: true },
            { name: 'Descripción', key: 'descripcion', type: 'text', required: true },
            { name: 'Cantidad', key: 'cantidad', type: 'integer', required: true, defaultValue: 1 },
            { name: 'Total', key: 'total', type: 'money', required: true },
            { name: 'Vendedor', key: 'vendedor', type: 'text', required: true },
            { name: 'Código Empleado', key: 'codigo_empleado', type: 'text', required: false },
            { name: 'Dispositivo', key: 'dispositivo', type: 'text', required: true }
          ]
        );
      }

      const payload = op.payload || {};
      const unitPrice = Number(payload.unit_price ?? payload.precio ?? (productRecord ? productRecord.data.precio : 0));
      const quantity = Number(op.quantity ?? payload.quantity ?? 1);
      const totalAmount = Number(payload.total_amount ?? payload.total ?? (unitPrice * quantity));
      const employeeCode = payload.employee_code || (device ? device.employeeCode : null);

      this.recordService.createRecord(salesMod.id, {
        codigo_producto: op.product_id || (productRecord ? productRecord.data.codigo : 'N/A'),
        descripcion: payload.product_name || (productRecord ? productRecord.data.descripcion : 'Venta Móvil'),
        cantidad: quantity,
        total: totalAmount,
        vendedor: device ? device.employeeName : 'Desconocido',
        codigo_empleado: employeeCode || 'N/A',
        dispositivo: device ? device.id : 'N/A'
      });
    } catch (e) {
      console.warn('[SyncService] No se pudo registrar en módulo de ventas:', e.message);
    }
  }

  /**
   * Genera el reporte consolidado de cruce de datos de ventas por empleado y terminal
   */
  getSalesCrossAnalysis() {
    const rows = this.db.prepare(`
      SELECT * FROM _operations_log
      WHERE type = 'SALE' AND status = 'SYNCED'
      ORDER BY server_timestamp DESC
    `).all();

    let totalAmount = 0;
    const employeeMap = new Map();
    const recentSales = [];

    for (const row of rows) {
      let opData = {};
      try {
        opData = JSON.parse(row.payload_json || '{}');
      } catch (_) {}

      const innerPayload = (opData && opData.payload && typeof opData.payload === 'object') ? opData.payload : opData;
      const quantity = Number(row.quantity || innerPayload.quantity || 1);
      const unitPrice = Number(innerPayload.unit_price ?? innerPayload.precio ?? opData.unit_price ?? 0);
      const amount = Number(innerPayload.total_amount ?? innerPayload.total ?? opData.total_amount ?? opData.total ?? (unitPrice * quantity));
      totalAmount += amount;

      const empName = row.employee_name || 'Desconocido';
      const empCode = innerPayload.employee_code || opData.employee_code || (row.device_id ? `OP-${row.device_id.replace(/[^0-9]/g, '').slice(-4)}` : 'N/A');
      const empKey = `${empName}_${empCode}`;

      if (!employeeMap.has(empKey)) {
        employeeMap.set(empKey, {
          employeeName: empName,
          employeeCode: empCode,
          deviceId: row.device_id,
          salesCount: 0,
          totalAmount: 0,
          lastSale: row.server_timestamp
        });
      }

      const empData = employeeMap.get(empKey);
      empData.salesCount += 1;
      empData.totalAmount += amount;

      recentSales.push({
        operationId: row.operation_id,
        deviceId: row.device_id,
        employeeName: empName,
        employeeCode: empCode,
        productId: row.product_id,
        productName: innerPayload.product_name || opData.product_name || (row.product_id ? row.product_id : 'Producto'),
        quantity,
        unitPrice,
        totalAmount: amount,
        timestamp: row.server_timestamp,
        status: row.status
      });
    }

    return {
      totalSales: rows.length,
      totalAmount: Math.round(totalAmount * 100) / 100,
      activeEmployeesCount: employeeMap.size,
      byEmployee: Array.from(employeeMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
      recentSales: recentSales.slice(0, 50)
    };
  }
}

module.exports = {
  SyncService,
  OPERATION_TYPES,
  SYNC_STATUS
};

