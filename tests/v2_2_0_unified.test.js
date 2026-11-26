const test = require('node:test');
const assert = require('node:assert/strict');
const QRCode = require('qrcode');
const { DatabaseManager } = require('../src/database/index');
const { ModuleService } = require('../src/core/moduleService');
const { RecordService } = require('../src/core/recordService');
const { DeviceService } = require('../src/core/deviceService');
const { SyncService, OPERATION_TYPES, SYNC_STATUS } = require('../src/core/syncService');

test('V2.2.0 - Suite Integral de Actualización Unificada Desktop', async (t) => {
  const dbManager = new DatabaseManager(':memory:');
  dbManager.connect();
  const moduleService = new ModuleService(dbManager);
  const recordService = new RecordService(dbManager, moduleService);
  const deviceService = new DeviceService(dbManager);
  const syncService = new SyncService(dbManager, recordService, moduleService);

  // Sembrar módulo de inventario con campo zona
  const invModule = moduleService.createModule(
    { name: 'Joyería Alta Gama', slug: 'joyeria-alta-gama', description: 'Inventario v2.2.0', icon: '💎' },
    [
      { name: 'Código', key: 'codigo', type: 'text', required: true },
      { name: 'Descripción', key: 'descripcion', type: 'text', required: true },
      { name: 'Zona', key: 'zona', type: 'text', required: false, defaultValue: 'Vitrina 1' },
      { name: 'Stock', key: 'stock', type: 'integer', required: true, defaultValue: 10 },
      { name: 'Precio', key: 'precio', type: 'money', required: true }
    ]
  );

  const producto = recordService.createRecord(invModule.id, {
    codigo: 'JOY-900',
    descripcion: 'Anillo Diamante Solitario',
    zona: 'Vitrina 1',
    stock: 15,
    precio: 1500
  });

  // Vincular dispositivo con empleado y código
  const pairCodeObj = deviceService.createPairingCode(600);
  const device = deviceService.pairDevice({
    rawCode: pairCodeObj.code,
    deviceId: 'SV-TERM0001',
    employeeName: 'Oscar Alarcón'
  });

  await t.test('1. Identidad del Empleado: Código Único y Terminal en Dispositivos Vinculados', () => {
    assert.equal(device.employeeName, 'Oscar Alarcón');
    assert.match(device.employeeCode, /^OA-\d{5}$/, 'El código debe tener formato OA-XXXXX');
    assert.equal(device.deviceId, 'SV-TERM0001');

    const devices = deviceService.listDevices();
    assert.equal(devices.length, 1);
    assert.equal(devices[0].employeeName, 'Oscar Alarcón');
    assert.equal(devices[0].employeeCode, device.employeeCode);
  });

  await t.test('2. Consolidación de Operación ZONE_TRANSFER: Traslado transaccional de zona en SQLite', () => {
    const transferOp = {
      operation_id: 'OP-TRANSFER-001',
      type: OPERATION_TYPES.ZONE_TRANSFER,
      product_id: 'JOY-900',
      quantity: 1,
      target_zone: 'Bóveda Principal',
      source_zone: 'Vitrina 1',
      payload: {
        target_zone: 'Bóveda Principal',
        source_zone: 'Vitrina 1'
      }
    };

    const results = syncService.processOperationsBatch(device, [transferOp]);
    assert.equal(results.length, 1);
    assert.equal(results[0].status, SYNC_STATUS.SYNCED);

    // Verificar que el registro en SQLite actualizó su zona a 'Bóveda Principal'
    const updatedProd = recordService.getRecordById(producto.id);
    assert.equal(updatedProd.data.zona, 'Bóveda Principal');
    // El stock se mantiene intacto
    assert.equal(updatedProd.data.stock, 15);
  });

  await t.test('3. Operaciones STOCK_IN y STOCK_OUT en lote transaccional', () => {
    const stockInOp = {
      operation_id: 'OP-IN-001',
      type: OPERATION_TYPES.STOCK_IN,
      product_id: 'JOY-900',
      quantity: 5
    };

    const stockOutOp = {
      operation_id: 'OP-OUT-001',
      type: OPERATION_TYPES.STOCK_OUT,
      product_id: 'JOY-900',
      quantity: 2
    };

    const results = syncService.processOperationsBatch(device, [stockInOp, stockOutOp]);
    assert.equal(results.length, 2);
    assert.equal(results[0].status, SYNC_STATUS.SYNCED);
    assert.equal(results[1].status, SYNC_STATUS.SYNCED);

    // 15 + 5 - 2 = 18
    const updatedProd = recordService.getRecordById(producto.id);
    assert.equal(updatedProd.data.stock, 18);
  });

  await t.test('4. Historial de Movimientos: Paginación y Filtros por Tipo y Empleado', () => {
    // Consultar todos
    const allMovs = syncService.getOperationsLog({ limit: 10, offset: 0 });
    assert.ok(allMovs.length >= 3);
    assert.ok(allMovs.totalCount >= 3);

    // Filtrar solo ZONE_TRANSFER
    const transfers = syncService.getOperationsLog({ limit: 10, offset: 0, type: 'ZONE_TRANSFER' });
    assert.equal(transfers.length, 1);
    assert.equal(transfers[0].type, 'ZONE_TRANSFER');

    // Filtrar por Empleado
    const byEmp = syncService.getOperationsLog({ limit: 10, offset: 0, employee: 'Oscar' });
    assert.ok(byEmp.length >= 3);

    // Paginación con offset
    const paged = syncService.getOperationsLog({ limit: 1, offset: 0 });
    assert.equal(paged.length, 1);
    assert.ok(paged.totalCount >= 3);
  });

  await t.test('5. Generador de Etiquetas QR ISO/IEC 18004 Nivel M y Nivel Q con Payload Compacto', async () => {
    const compactPayload = {
      v: 1,
      t: 'item',
      id: producto.id,
      tb: invModule.id,
      n: 'Anillo Diamante Solitario',
      s: 'JOY-900',
      p: 1500,
      z: 'Bóveda Principal'
    };

    const payloadStr = JSON.stringify(compactPayload);
    assert.ok(payloadStr.includes('"v":1'));
    assert.ok(payloadStr.includes('"t":"item"'));
    assert.ok(payloadStr.includes('"s":"JOY-900"'));

    // Generar SVG con Nivel Q (Joyería / tamaño compacto)
    const svgQ = await QRCode.toString(payloadStr, {
      type: 'svg',
      errorCorrectionLevel: 'Q',
      margin: 1
    });
    assert.ok(svgQ.startsWith('<svg'));
    assert.ok(svgQ.includes('</svg>'));

    // Generar SVG con Nivel M (Estándar 50x30mm)
    const svgM = await QRCode.toString(payloadStr, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1
    });
    assert.ok(svgM.startsWith('<svg'));

    // Generar DataURL PNG para descarga
    const pngUrl = await QRCode.toDataURL(payloadStr, {
      errorCorrectionLevel: 'Q',
      margin: 1,
      width: 512
    });
    assert.ok(pngUrl.startsWith('data:image/png;base64,'));
  });

  await t.test('6. Consolidación de Venta Móvil en Métricas y Estadísticas Globales', () => {
    const saleOp = {
      operation_id: 'OP-SALE-001',
      type: OPERATION_TYPES.SALE,
      product_id: 'JOY-900',
      quantity: 3,
      payload: {
        product_name: 'Anillo Diamante Solitario',
        unit_price: 1500,
        total_amount: 4500,
        employee_code: device.employeeCode
      }
    };

    const results = syncService.processOperationsBatch(device, [saleOp]);
    assert.equal(results[0].status, SYNC_STATUS.SYNCED);

    // Stock bajó de 18 a 15
    const prodAfterSale = recordService.getRecordById(producto.id);
    assert.equal(prodAfterSale.data.stock, 15);

    // Verificación de métricas consolidadas
    const cross = syncService.getSalesCrossAnalysis();
    assert.ok(cross.totalSales >= 1);
    assert.ok(cross.totalAmount >= 4500);

    const oscarSales = cross.byEmployee.find(e => e.employeeName === 'Oscar Alarcón');
    assert.ok(oscarSales);
    assert.equal(oscarSales.salesCount, 1);
    assert.equal(oscarSales.totalAmount, 4500);
    assert.equal(oscarSales.employeeCode, device.employeeCode);
  });
});
