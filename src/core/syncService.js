/**
 * Skyventory Desktop V2.0.0 - Motor de Sincronización, Idempotencia y Auditoría
 * Estudio: Nava Lab
 */

const OPERATION_TYPES = {
  SALE: 'SALE',
  ENTRY: 'ENTRY',
  STOCK_IN: 'STOCK_IN',
  EXIT: 'EXIT',
  STOCK_OUT: 'STOCK_OUT',
  ADJUSTMENT: 'ADJUSTMENT',
  ZONE_TRANSFER: 'ZONE_TRANSFER',
  TRANSFER: 'TRANSFER',
  NEW_PRODUCT: 'NEW_PRODUCT'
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
    let type = (op.type || '').toUpperCase();
    
    // Normalización de alias comunes desde Mobile o Desktop
    if (type === 'STOCKIN' || type === 'ENTRADA') type = OPERATION_TYPES.STOCK_IN;
    if (type === 'STOCKOUT' || type === 'SALIDA') type = OPERATION_TYPES.STOCK_OUT;
    if (type === 'ZONETRANSFER' || type === 'CAMBIO_ZONA' || type === 'TRANSFER') type = OPERATION_TYPES.ZONE_TRANSFER;
    if (type === 'VENTA') type = OPERATION_TYPES.SALE;
    if (type === 'AJUSTE') type = OPERATION_TYPES.ADJUSTMENT;
    if (type === 'NEWPRODUCT' || type === 'NUEVO_PRODUCTO') type = OPERATION_TYPES.NEW_PRODUCT;

    const productId = op.product_id || (op.payload && op.payload.product_id);
    const quantity = Number(op.quantity ?? (op.payload && op.payload.quantity) ?? 1);
    const clientTimestamp = op.timestamp || op.createdAt || new Date().toISOString();
    const serverTimestamp = new Date().toISOString();

    // Validar tipo
    if (!Object.values(OPERATION_TYPES).includes(type)) {
      const conflictRes = {
        operation_id: operationId,
        status: SYNC_STATUS.CONFLICT,
        reason: `Tipo de operación "${type}" no soportado. Tipos permitidos: SALE, ENTRY, STOCK_IN, EXIT, STOCK_OUT, ADJUSTMENT, ZONE_TRANSFER, TRANSFER.`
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

    const employeeName = device ? (device.employeeName || device.employee_name || 'Operador') : 'Operador';
    const employeeCode = (op.payload && op.payload.employee_code) || (device && (device.employeeCode || device.employee_code)) || 'OA-00000';
    const terminalId = device ? (device.id || device.deviceId || 'SV-DESKTOP') : 'SV-DESKTOP';
    const notes = op.notes || (op.payload && (op.payload.notes || op.payload.reason)) || '';

    // Alta de Nuevo Producto desde Móvil (NEW_PRODUCT)
    if (type === OPERATION_TYPES.NEW_PRODUCT) {
      const payload = op.payload || {};
      const modules = this.moduleService ? this.moduleService.getAllModules() : [];
      const targetMod = modules.find(m => m.slug !== 'ventas' && m.slug !== 'sales') || modules[0];
      if (!targetMod) {
        return { operation_id: operationId, status: SYNC_STATUS.CONFLICT, reason: 'No existe ningún módulo de inventario para registrar el producto.' };
      }
      const sku = payload.sku || payload.codigo || productId || `SKU-${Date.now().toString().slice(-6)}`;
      const prodName = payload.product_name || payload.descripcion || payload.nombre || 'Producto Móvil';
      const initialStock = Number(payload.stock ?? payload.stock_inicial ?? quantity ?? 1);
      const price = Number(payload.precio ?? payload.price ?? 0);
      const zone = payload.zona || payload.zone || 'Almacén';

      const created = this.recordService.createRecord(targetMod.id, {
        codigo: sku,
        descripcion: prodName,
        precio: price,
        stock: initialStock,
        zona: zone,
        icono: payload.icon || payload.category_icon || '📦'
      });

      this._recordAuditLog(device, operationId, type, created.id, initialStock, op, SYNC_STATUS.SYNCED, null, serverTimestamp, clientTimestamp);
      this._recordMovementEntry(device, {
        id: operationId,
        productId: created.id,
        productName: prodName,
        movementType: 'ENTRADA',
        quantity: initialStock,
        fromZone: 'Móvil / Alta',
        toZone: zone,
        notes: payload.notes || `Alta de producto desde móvil (${sku})`,
        createdAt: clientTimestamp
      });

      return {
        operation_id: operationId,
        status: SYNC_STATUS.SYNCED,
        new_record_id: created.id,
        sku
      };
    }

    // Traslado de Zona (ZONE_TRANSFER / TRANSFER)
    if (type === OPERATION_TYPES.ZONE_TRANSFER || type === OPERATION_TYPES.TRANSFER) {
      const targetZone = op.target_zone || op.to_zone || op.new_zone || op.zone || (op.payload && (op.payload.target_zone || op.payload.to_zone || op.payload.new_zone || op.payload.zone || op.payload.z)) || 'Principal';
      const sourceZone = op.source_zone || op.from_zone || (op.payload && (op.payload.source_zone || op.payload.from_zone)) || (productRecord ? (productRecord.data.zona || productRecord.data.zona_actual || 'General') : 'General');

      if (!productRecord) {
        const conflictRes = {
          operation_id: operationId,
          status: SYNC_STATUS.CONFLICT,
          product_id: productId,
          reason: `Producto "${productId}" no encontrado para traslado de zona.`
        };
        this._recordAuditLog(device, operationId, type, productId, quantity, op, conflictRes.status, conflictRes.reason, serverTimestamp, clientTimestamp);
        return conflictRes;
      }

      const updatedData = {
        ...productRecord.data,
        zona: targetZone,
        zona_actual: targetZone
      };

      this.db.prepare(
        'UPDATE _records SET data_json = ?, updated_at = ? WHERE id = ?'
      ).run(JSON.stringify(updatedData), new Date().toISOString(), productRecord.id);

      const auditPayload = {
        ...(op.payload || {}),
        from_zone: sourceZone,
        to_zone: targetZone,
        product_name: productRecord.data.descripcion || productRecord.data.nombre || productId,
        employee_code: employeeCode
      };

      this._recordAuditLog(device, operationId, type, productId, quantity, auditPayload, SYNC_STATUS.SYNCED, null, serverTimestamp, clientTimestamp);

      // Registrar en Kardex / Bitácora de Movimientos
      this._recordMovementEntry({
        id: operationId,
        productId,
        productName: productRecord.data.descripcion || productRecord.data.nombre || productId,
        movementType: 'CAMBIO_ZONA',
        quantity: quantity || 1,
        fromZone: sourceZone,
        toZone: targetZone,
        employeeName,
        employeeCode,
        terminalId,
        notes,
        createdAt: serverTimestamp
      });

      return {
        operation_id: operationId,
        status: SYNC_STATUS.SYNCED,
        server_timestamp: serverTimestamp,
        _isSale: false,
        _productRecord: productRecord
      };
    }

    // Comprobar stock (SALE / EXIT / STOCK_OUT)
    const isOutOperation = (type === OPERATION_TYPES.SALE || type === OPERATION_TYPES.EXIT || type === OPERATION_TYPES.STOCK_OUT);
    if (productRecord && isOutOperation) {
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
    let currentStock = productRecord ? Number(productRecord.data.stock ?? 0) : 0;
    let newStock = currentStock;

    if (productRecord && inventoryModuleId) {
      if (isOutOperation) {
        newStock = currentStock - quantity;
      } else if (type === OPERATION_TYPES.ENTRY || type === OPERATION_TYPES.STOCK_IN) {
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

    // Mapeo a Kardex de Movimientos
    let movementType = 'AJUSTE';
    let fromZone = productRecord ? (productRecord.data.zona || productRecord.data.zona_actual || 'General') : 'General';
    let toZone = fromZone;

    if (type === OPERATION_TYPES.SALE) {
      movementType = 'VENTA';
      toZone = 'Cliente';
    } else if (type === OPERATION_TYPES.ENTRY || type === OPERATION_TYPES.STOCK_IN) {
      movementType = 'ENTRADA';
      fromZone = op.from_zone || 'Proveedor / Entrada';
    } else if (type === OPERATION_TYPES.EXIT || type === OPERATION_TYPES.STOCK_OUT) {
      movementType = 'SALIDA';
      toZone = op.to_zone || 'Salida / Merma';
    }

    const prodName = productRecord ? (productRecord.data.descripcion || productRecord.data.nombre || productId) : ((op.payload && op.payload.product_name) || productId || 'Ítem');

    this._recordMovementEntry({
      id: operationId,
      productId,
      productName: prodName,
      movementType,
      quantity,
      fromZone,
      toZone,
      employeeName,
      employeeCode,
      terminalId,
      notes: notes || (type === OPERATION_TYPES.SALE ? `Venta $${(op.payload && (op.payload.total_amount ?? op.payload.total)) || 0}` : ''),
      createdAt: serverTimestamp
    });

    return {
      operation_id: operationId,
      status: SYNC_STATUS.SYNCED,
      server_timestamp: serverTimestamp,
      _isSale: type === OPERATION_TYPES.SALE,
      _productRecord: productRecord
    };
  }

  /**
   * Registra una entrada en la tabla movements
   */
  _recordMovementEntry({
    id,
    productId,
    productName,
    movementType,
    quantity,
    fromZone,
    toZone,
    employeeName,
    employeeCode,
    terminalId,
    notes,
    createdAt
  }) {
    try {
      this.db.prepare(`
        INSERT OR REPLACE INTO movements (
          id, product_id, product_name, movement_type, quantity, from_zone, to_zone, employee_name, employee_code, terminal_id, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id || `MOV-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        productId || null,
        productName || 'Ítem',
        movementType || 'AJUSTE',
        Number(quantity || 0),
        fromZone || null,
        toZone || null,
        employeeName || 'Desconocido',
        employeeCode || 'N/A',
        terminalId || 'SV-DESKTOP',
        notes || '',
        createdAt || new Date().toISOString()
      );
    } catch (e) {
      console.warn('[SyncService] Error registrando en tabla movements:', e.message);
    }
  }

  /**
   * Consulta pública de movimientos (Kardex) con paginación y filtros completos
   */
  getMovements({ limit = 50, offset = 0, type = null, product = null, employee = null, terminal = null, startDate = null, endDate = null } = {}) {
    const whereClauses = [];
    const params = [];

    if (type && type !== 'ALL') {
      const uType = type.toUpperCase();
      if (uType === 'VENTA' || uType === 'SALE') {
        whereClauses.push("movement_type = 'VENTA'");
      } else if (uType === 'ENTRADA' || uType === 'ENTRY' || uType === 'STOCK_IN' || uType === 'STOCKIN') {
        whereClauses.push("movement_type = 'ENTRADA'");
      } else if (uType === 'SALIDA' || uType === 'EXIT' || uType === 'STOCK_OUT' || uType === 'STOCKOUT') {
        whereClauses.push("movement_type = 'SALIDA'");
      } else if (uType === 'CAMBIO_ZONA' || uType === 'ZONE_TRANSFER' || uType === 'TRANSFER') {
        whereClauses.push("movement_type = 'CAMBIO_ZONA'");
      } else if (uType === 'AJUSTE' || uType === 'ADJUSTMENT') {
        whereClauses.push("movement_type = 'AJUSTE'");
      } else {
        whereClauses.push("movement_type = ?");
        params.push(uType);
      }
    }

    if (product && product.trim()) {
      whereClauses.push("(product_id LIKE ? OR product_name LIKE ?)");
      params.push(`%${product.trim()}%`, `%${product.trim()}%`);
    }

    if (employee && employee.trim()) {
      whereClauses.push("(employee_name LIKE ? OR employee_code LIKE ?)");
      params.push(`%${employee.trim()}%`, `%${employee.trim()}%`);
    }

    if (terminal && terminal.trim()) {
      whereClauses.push("terminal_id LIKE ?");
      params.push(`%${terminal.trim()}%`);
    }

    if (startDate) {
      whereClauses.push("created_at >= ?");
      params.push(startDate);
    }
    if (endDate) {
      whereClauses.push("created_at <= ?");
      params.push(endDate.includes('T') ? endDate : `${endDate}T23:59:59.999Z`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db.prepare(`SELECT COUNT(*) as count FROM movements ${whereSql}`).get(...params);
    const totalCount = countRow ? countRow.count : 0;

    const rows = this.db.prepare(`
      SELECT * FROM movements
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    rows.totalCount = totalCount;
    return rows;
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
    const devId = device ? (device.id || device.deviceId || 'UNKNOWN') : 'UNKNOWN';
    const empName = device ? (device.employeeName || device.employee_name || 'Desconocido') : 'Desconocido';

    this.db.prepare(`
      INSERT INTO _operations_log (
        operation_id, device_id, employee_name, type, product_id, quantity, payload_json, status, reason, server_timestamp, client_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      operationId,
      devId,
      empName,
      type,
      productId || null,
      Number(quantity || 0),
      JSON.stringify(payload || {}),
      status,
      reason || null,
      serverTimestamp,
      clientTimestamp
    );
  }

  _findProductRecord(productId) {
    if (!productId) return null;
    const cleanId = String(productId).trim().toLowerCase();
    const modules = this.moduleService.listModules();
    for (const mod of modules) {
      const records = this.recordService.listRecords(mod.id, { limit: 10000 });
      for (const r of records) {
        if (
          r.id === productId ||
          (r.data.codigo && String(r.data.codigo).trim().toLowerCase() === cleanId) ||
          (r.data.sku && String(r.data.sku).trim().toLowerCase() === cleanId) ||
          (r.data.descripcion && r.data.descripcion.toLowerCase() === cleanId) ||
          (r.data.nombre && r.data.nombre.toLowerCase() === cleanId)
        ) {
          return { record: r, moduleId: mod.id };
        }
      }
    }
    return null;
  }

  /**
   * Consulta el log de auditoría / historial de movimientos para Desktop con filtros y paginación
   */
  getOperationsLog({ limit = 50, offset = 0, type = null, employee = null, startDate = null, endDate = null } = {}) {
    const whereClauses = [];
    const params = [];

    if (type && type !== 'ALL') {
      const upperType = type.toUpperCase();
      if (upperType === 'SALE') {
        whereClauses.push("type = 'SALE'");
      } else if (upperType === 'STOCK_IN' || upperType === 'ENTRY') {
        whereClauses.push("(type = 'ENTRY' OR type = 'STOCK_IN')");
      } else if (upperType === 'STOCK_OUT' || upperType === 'EXIT') {
        whereClauses.push("(type = 'EXIT' OR type = 'STOCK_OUT')");
      } else if (upperType === 'ZONE_TRANSFER' || upperType === 'TRANSFER') {
        whereClauses.push("(type = 'ZONE_TRANSFER' OR type = 'TRANSFER')");
      } else {
        whereClauses.push("type = ?");
        params.push(upperType);
      }
    }

    if (employee && employee.trim()) {
      whereClauses.push("employee_name LIKE ?");
      params.push(`%${employee.trim()}%`);
    }

    if (startDate) {
      whereClauses.push("server_timestamp >= ?");
      params.push(startDate);
    }
    if (endDate) {
      whereClauses.push("server_timestamp <= ?");
      params.push(endDate.includes('T') ? endDate : `${endDate}T23:59:59.999Z`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = this.db.prepare(`SELECT COUNT(*) as count FROM _operations_log ${whereSql}`).get(...params);
    const totalCount = countRow ? countRow.count : 0;

    const rows = this.db.prepare(`
      SELECT * FROM _operations_log
      ${whereSql}
      ORDER BY server_timestamp DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    const items = rows.map((row) => {
      let parsedPayload = {};
      try {
        parsedPayload = JSON.parse(row.payload_json || '{}');
      } catch (_) {}

      return {
        operationId: row.operation_id,
        deviceId: row.device_id,
        employeeName: row.employee_name,
        type: row.type,
        productId: row.product_id,
        quantity: row.quantity,
        payload: parsedPayload,
        status: row.status,
        reason: row.reason,
        serverTimestamp: row.server_timestamp,
        clientTimestamp: row.client_timestamp
      };
    });

    items.totalCount = totalCount;
    return items;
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
          code: r.data.codigo || r.data.sku || r.id.substring(0, 8),
          description: r.data.descripcion || r.data.nombre || 'Sin descripción',
          price: Number(r.data.precio ?? r.data.costo ?? 0),
          stock: Number(r.data.stock ?? 0),
          zone: r.data.zona || r.data.zona_actual || 'Principal',
          zona: r.data.zona || r.data.zona_actual || 'Principal'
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
        vendedor: device ? (device.employeeName || device.employee_name || 'Desconocido') : 'Desconocido',
        codigo_empleado: employeeCode || (device ? (device.employeeCode || device.employee_code) : 'N/A') || 'N/A',
        dispositivo: device ? (device.id || device.deviceId || 'N/A') : 'N/A'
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
      WHERE (type = 'SALE' OR type = 'VENTA') AND status = 'SYNCED'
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

