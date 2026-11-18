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
   *
   * GARANTÍA TRANSACCIONAL: Todo el lote se ejecuta dentro de una única transacción
   * SQLite. Si la conexión se interrumpe a mitad del lote o alguna operación falla
   * de forma inesperada, se hace ROLLBACK de TODO — ningún dato parcial queda guardado.
   *
   * Idempotencia: las operaciones con operation_id ya registrado se marcan
   * ALREADY_SYNCED y no vuelven a ejecutarse (safe para reenvíos tras desconexión).
   */
  processOperationsBatch(device, operations = []) {
    if (!Array.isArray(operations)) {
      throw new Error('El lote de operaciones debe ser una lista.');
    }

    if (operations.length === 0) return [];

    // ── Pre-validación fuera de la transacción ─────────────────────────────
    // Separar las ya sincronizadas (idempotentes) de las nuevas
    const alreadySynced = [];
    const toProcess = [];

    for (const op of operations) {
      const operationId = op.operation_id || op.id;
      if (!operationId) {
        alreadySynced.push({
          operation_id: null,
          status: SYNC_STATUS.FAILED,
          reason: 'La operación no incluye operation_id único.'
        });
        continue;
      }
      const existing = this.db.prepare(
        'SELECT operation_id, server_timestamp FROM _operations_log WHERE operation_id = ?'
      ).get(operationId);

      if (existing) {
        alreadySynced.push({
          operation_id: existing.operation_id,
          status: SYNC_STATUS.ALREADY_SYNCED,
          server_timestamp: existing.server_timestamp,
          reason: 'Operación procesada con anterioridad (idempotencia verificada).'
        });
      } else {
        toProcess.push(op);
      }
    }

    if (toProcess.length === 0) {
      return alreadySynced;
    }

    // ── Transacción única para TODO el lote ────────────────────────────────
    // Si falla cualquier operación (incluyendo pérdida de conexión), ROLLBACK total.
    const batchResults = [];
    const salesForPostCommit = []; // ventas a registrar en módulo de ventas post-commit

    this.db.exec('BEGIN TRANSACTION;');
    try {
      for (const op of toProcess) {
        const result = this._processSingleOperationInTx(device, op);
        batchResults.push(result);

        // Si alguna operación critica falló, abortar todo el lote
        if (result.status === SYNC_STATUS.FAILED) {
          this.db.exec('ROLLBACK;');
          // Marcar las demás como canceladas por el rollback
          const failedResults = [...alreadySynced, ...batchResults];
          for (const pending of toProcess.slice(batchResults.length)) {
            failedResults.push({
              operation_id: pending.operation_id || pending.id,
              status: SYNC_STATUS.FAILED,
              reason: `Lote cancelado por fallo en operación anterior: ${result.reason}`
            });
          }
          return failedResults;
        }

        if (result._isSale) {
          salesForPostCommit.push({ op, productRecord: result._productRecord });
          delete result._isSale;
          delete result._productRecord;
        }
      }

      this.db.exec('COMMIT;');

      // Post-commit: registrar ventas en módulo de ventas (fuera de tx para evitar anidamiento)
      for (const { op: saleOp, productRecord } of salesForPostCommit) {
        this._recordSaleInSalesModule(device, saleOp, productRecord);
      }

      return [...alreadySynced, ...batchResults];
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch (_) {}
      console.error('[SyncService] ROLLBACK del lote por error inesperado:', err.message);

      // Devolver todos como FAILED para que el móvil los reintente
      const failedResults = [...alreadySynced];
      for (const op of toProcess) {
        failedResults.push({
          operation_id: op.operation_id || op.id,
          status: SYNC_STATUS.FAILED,
          reason: `Lote revertido (ROLLBACK): ${err.message}`
        });
      }
      return failedResults;
    }
  }

  /**
   * Procesa una operación dentro de una transacción ya abierta.
   * NO abre ni cierra transacciones — eso lo hace processOperationsBatch.
   * Retorna { _isSale, _productRecord } como campos internos para el post-commit.
   */
  _processSingleOperationInTx(device, op) {
    const operationId = op.operation_id || op.id;
    const type = (op.type || '').toUpperCase();
    const productId = op.product_id || (op.payload && op.payload.product_id);
    const quantity = Number(op.quantity ?? (op.payload && op.payload.quantity) ?? 1);
    const clientTimestamp = op.timestamp || op.createdAt || new Date().toISOString();
    const serverTimestamp = new Date().toISOString();

    // Validar tipo
    if (!Object.values(OPERATION_TYPES).includes(type)) {
      const conflictRes = {
        operation_id: operationId,
        status: SYNC_STATUS.CONFLICT,
        reason: `Tipo de operación "${type}" no soportado. Tipos permitidos: SALE, ENTRY, EXIT, ADJUSTMENT.`
      };
      this._recordAuditLog(device, operationId, type, productId, quantity, op, conflictRes.status, conflictRes.reason, serverTimestamp, clientTimestamp);
      return conflictRes;
    }

    // Buscar producto
    let productRecord = null;
    let inventoryModuleId = null;
    if (productId) {
      const findRes = this._findProductRecord(productId);
      if (findRes) {
        productRecord = findRes.record;
        inventoryModuleId = findRes.moduleId;
      }
    }

    // Comprobar stock (SALE / EXIT)
    if (productRecord && (type === OPERATION_TYPES.SALE || type === OPERATION_TYPES.EXIT)) {
      const currentStock = Number(productRecord.data.stock ?? 0);
      if (currentStock < quantity) {
        const conflictRes = {
          operation_id: operationId,
          status: SYNC_STATUS.CONFLICT,
          product_id: productId,
          reason: `Stock insuficiente. Stock actual: ${currentStock}, Solicitado: ${quantity}.`
        };
        this._recordAuditLog(device, operationId, type, productId, quantity, op, conflictRes.status, conflictRes.reason, serverTimestamp, clientTimestamp);
        return conflictRes;
      }
    }

    // Actualizar stock dentro de la transacción abierta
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
      this.db.prepare(
        'UPDATE _records SET data_json = ?, updated_at = ? WHERE id = ?'
      ).run(JSON.stringify(updatedData), new Date().toISOString(), productRecord.id);
    }

    // Registrar en log de auditoría (dentro de la transacción)
    this._recordAuditLog(device, operationId, type, productId, quantity, op, SYNC_STATUS.SYNCED, null, serverTimestamp, clientTimestamp);

    return {
      operation_id: operationId,
      status: SYNC_STATUS.SYNCED,
      server_timestamp: serverTimestamp,
      _isSale: type === OPERATION_TYPES.SALE,
      _productRecord: productRecord
    };
  }

  /**
   * @deprecated Reemplazado por _processSingleOperationInTx.
   * Mantenido para compatibilidad con tests unitarios existentes.
   */
  processSingleOperation(device, op) {
    const operationId = op.operation_id || op.id;
    if (!operationId) {
      return { operation_id: null, status: SYNC_STATUS.FAILED, reason: 'La operación no incluye operation_id único.' };
    }

    const existing = this.db.prepare('SELECT * FROM _operations_log WHERE operation_id = ?').get(operationId);
    if (existing) {
      return { operation_id: existing.operation_id, status: SYNC_STATUS.ALREADY_SYNCED, server_timestamp: existing.server_timestamp, reason: 'Idempotencia verificada.' };
    }

    this.db.exec('BEGIN TRANSACTION;');
    try {
      const result = this._processSingleOperationInTx(device, op);
      this.db.exec('COMMIT;');
      if (result._isSale) { this._recordSaleInSalesModule(device, op, result._productRecord); }
      delete result._isSale; delete result._productRecord;
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      return { operation_id: operationId, status: SYNC_STATUS.FAILED, reason: err.message };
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

