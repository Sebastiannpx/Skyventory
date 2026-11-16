const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseManager } = require('../src/database/index');
const { ModuleService } = require('../src/core/moduleService');
const { RecordService } = require('../src/core/recordService');
const { DeviceService } = require('../src/core/deviceService');
const { SyncService, OPERATION_TYPES, SYNC_STATUS } = require('../src/core/syncService');
const { LanServer } = require('../src/core/lanServer');

test('V2.0.0 - Suite Integral Desktop ↔ Mobile LAN Sync', async (t) => {
  // Inicializar base de datos en memoria para pruebas
  const dbManager = new DatabaseManager(':memory:');
  dbManager.connect();
  const moduleService = new ModuleService(dbManager);
  const recordService = new RecordService(dbManager, moduleService);
  const deviceService = new DeviceService(dbManager);
  const syncService = new SyncService(dbManager, recordService, moduleService);

  // Sembrar módulo de inventario de prueba con stock
  const invModule = moduleService.createModule(
    { name: 'Stock Joyas', slug: 'stock-joyas', description: 'Inventario base', icon: 'gem' },
    [
      { name: 'Código', key: 'codigo', type: 'text', required: true },
      { name: 'Descripción', key: 'descripcion', type: 'text', required: true },
      { name: 'Stock', key: 'stock', type: 'integer', required: true, defaultValue: 10 },
      { name: 'Precio', key: 'precio', type: 'money', required: true }
    ]
  );

  const producto1 = recordService.createRecord(invModule.id, {
    codigo: 'JOY-100',
    descripcion: 'Anillo Oro 18k',
    stock: 20,
    precio: 500
  });

  await t.test('Caso A: Desktop genera código de 24 caracteres y vincula Mobile exitosamente', () => {
    const pairCodeObj = deviceService.createPairingCode(600);
    assert.equal(pairCodeObj.code.length, 29); // 24 caracteres + 5 guiones
    assert.match(pairCodeObj.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const pairResult = deviceService.pairDevice({
      rawCode: pairCodeObj.code,
      deviceId: 'SV-MOBILE01',
      employeeName: 'Carlos Méndez'
    });

    assert.equal(pairResult.deviceId, 'SV-MOBILE01');
    assert.equal(pairResult.employeeName, 'Carlos Méndez');
    assert.equal(pairResult.status, 'ACTIVE');
    assert.ok(pairResult.pairingToken.length >= 32);

    const devices = deviceService.listDevices();
    assert.equal(devices.length, 1);
    assert.equal(devices[0].id, 'SV-MOBILE01');
  });

  await t.test('Caso B: Código de pairing incorrecto debe ser rechazado', () => {
    assert.throws(() => {
      deviceService.pairDevice({
        rawCode: 'INVA-LID0-CODE-XXXX-YYYY-ZZZZ',
        deviceId: 'SV-FAKE',
        employeeName: 'Hacker'
      });
    }, /no existe o ya fue utilizado/);
  });

  await t.test('Caso C: Código expirado debe ser rechazado', () => {
    // Crear código con ttl de -1 segundo (ya expirado)
    const expiredCodeObj = deviceService.createPairingCode(-1);
    assert.throws(() => {
      deviceService.pairDevice({
        rawCode: expiredCodeObj.code,
        deviceId: 'SV-EXPIRED',
        employeeName: 'Tarde'
      });
    }, /ha expirado/);
  });

  await t.test('Caso D: Reasignación de empleado por el administrador en Desktop', () => {
    const updated = deviceService.reassignEmployee('SV-MOBILE01', 'Mariana López');
    assert.equal(updated.employeeName, 'Mariana López');

    const devices = deviceService.listDevices();
    assert.equal(devices[0].employeeName, 'Mariana López');
  });

  await t.test('Caso E, F, H: Operación offline sincronizada y aplicada a SQLite Desktop', () => {
    const device = deviceService.authenticateDevice('SV-MOBILE01', deviceService.getDeviceById('SV-MOBILE01').pairingToken || dbManager.connect().prepare('SELECT pairing_token FROM _devices WHERE id = ?').get('SV-MOBILE01').pairing_token);
    assert.ok(device);

    const op = {
      operation_id: 'OP-00000001',
      type: OPERATION_TYPES.SALE,
      product_id: 'JOY-100',
      quantity: 3,
      timestamp: new Date().toISOString()
    };

    const results = syncService.processOperationsBatch(device, [op]);
    assert.equal(results.length, 1);
    assert.equal(results[0].operation_id, 'OP-00000001');
    assert.equal(results[0].status, SYNC_STATUS.SYNCED);

    // Verificar que el stock en SQLite Desktop bajó de 20 a 17
    const prodUpdated = recordService.getRecordById(producto1.id);
    assert.equal(prodUpdated.data.stock, 17);

    // Verificar log de auditoría
    const auditLogs = syncService.getOperationsLog({ limit: 10 });
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].operationId, 'OP-00000001');
    assert.equal(auditLogs[0].status, SYNC_STATUS.SYNCED);
  });

  await t.test('Caso I: Idempotencia estricta (misma operación enviada dos veces no duplica venta)', () => {
    const device = { id: 'SV-MOBILE01', employeeName: 'Mariana López' };
    const duplicateOp = {
      operation_id: 'OP-00000001', // Mismo ID que la anterior
      type: OPERATION_TYPES.SALE,
      product_id: 'JOY-100',
      quantity: 3
    };

    const results = syncService.processOperationsBatch(device, [duplicateOp]);
    assert.equal(results.length, 1);
    assert.equal(results[0].status, SYNC_STATUS.ALREADY_SYNCED);

    // El stock no debe bajar otra vez; debe mantenerse en 17
    const prodUpdated = recordService.getRecordById(producto1.id);
    assert.equal(prodUpdated.data.stock, 17);
  });

  await t.test('Caso J: Conflicto de stock insuficiente genera CONFLICT sin corromper inventario', () => {
    const device = { id: 'SV-MOBILE01', employeeName: 'Mariana López' };
    const excessiveOp = {
      operation_id: 'OP-EXCESSIVE-99',
      type: OPERATION_TYPES.SALE,
      product_id: 'JOY-100',
      quantity: 50 // Stock actual es 17
    };

    const results = syncService.processOperationsBatch(device, [excessiveOp]);
    assert.equal(results.length, 1);
    assert.equal(results[0].status, SYNC_STATUS.CONFLICT);
    assert.match(results[0].reason, /Stock insuficiente/);

    // El stock debe permanecer intacto en 17
    const prodUpdated = recordService.getRecordById(producto1.id);
    assert.equal(prodUpdated.data.stock, 17);

    // Queda registrado en auditoría como CONFLICT
    const auditLogs = syncService.getOperationsLog({ limit: 10 });
    const conflictLog = auditLogs.find((l) => l.operationId === 'OP-EXCESSIVE-99');
    assert.ok(conflictLog);
    assert.equal(conflictLog.status, SYNC_STATUS.CONFLICT);
  });

  await t.test('Servidor LAN HTTP: Endpoints /health, /pairing/request, /sync y /products', async () => {
    const testPort = 43299;
    const server = new LanServer({ deviceService, syncService, port: testPort });
    await server.start();

    try {
      // 1. GET /api/v1/health
      const healthRes = await fetch(`http://127.0.0.1:${testPort}/api/v1/health`);
      assert.equal(healthRes.status, 200);
      const healthData = await healthRes.json();
      assert.equal(healthData.status, 'ONLINE');

      // 2. POST /api/v1/pairing/request
      const pairCode = deviceService.createPairingCode(300).code;
      const pairHttpRes = await fetch(`http://127.0.0.1:${testPort}/api/v1/pairing/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: pairCode,
          deviceId: 'SV-HTTP-TEST',
          employeeName: 'Operador HTTP'
        })
      });
      assert.equal(pairHttpRes.status, 200);
      const pairHttpData = await pairHttpRes.json();
      assert.equal(pairHttpData.success, true);
      const authToken = pairHttpData.data.pairingToken;

      // 3. GET /api/v1/products (Protegido)
      const productsRes = await fetch(`http://127.0.0.1:${testPort}/api/v1/products`, {
        headers: {
          'X-Device-Id': 'SV-HTTP-TEST',
          'X-Pairing-Token': authToken
        }
      });
      assert.equal(productsRes.status, 200);
      const productsData = await productsRes.json();
      assert.ok(productsData.products.length >= 1);

      // 4. POST /api/v1/sync (Protegido)
      const syncRes = await fetch(`http://127.0.0.1:${testPort}/api/v1/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': 'SV-HTTP-TEST',
          'X-Pairing-Token': authToken
        },
        body: JSON.stringify({
          operations: [
            {
              operation_id: 'OP-HTTP-001',
              type: 'ENTRY',
              product_id: 'JOY-100',
              quantity: 5
            }
          ]
        })
      });

      assert.equal(syncRes.status, 200);
      const syncData = await syncRes.json();
      assert.equal(syncData.success, true);
      assert.equal(syncData.results[0].status, 'SYNCED');

      // Stock de JOY-100 sube de 17 a 22
      const prodFinal = recordService.getRecordById(producto1.id);
      assert.equal(prodFinal.data.stock, 22);
    } finally {
      await server.stop();
    }
  });

  await t.test('Caso K: Código único de empleado (iniciales + número) y QR de pairing', () => {
    // Probar generación estática determinista
    const code1 = DeviceService.generateEmployeeCode('Joel Navas', 'SV-DEV0001');
    assert.match(code1, /^JN-\d{5}$/, 'Debe tener formato JN-XXXXX');

    const code2 = DeviceService.generateEmployeeCode('Ana Gómez Pérez', 'SV-DEV0002');
    assert.match(code2, /^AG-\d{5}$/, 'Debe tener formato AG-XXXXX');

    // Mismo empleado y dispositivo debe generar el mismo código (determinismo estricto)
    assert.equal(DeviceService.generateEmployeeCode('Joel Navas', 'SV-DEV0001'), code1);

    // Pairing con QR payload
    const pairObj = deviceService.createPairingCode(300, '192.168.1.50', 43211);
    assert.ok(pairObj.qrPayload, 'Debe incluir payload QR');
    const parsedQr = JSON.parse(pairObj.qrPayload);
    assert.equal(parsedQr.type, 'SKYVENTORY_PAIR');
    assert.equal(parsedQr.code, pairObj.code);
    assert.equal(parsedQr.host, '192.168.1.50');
    assert.equal(parsedQr.port, 43211);

    const pairRes = deviceService.pairDevice({
      rawCode: pairObj.code,
      deviceId: 'SV-DEV0001',
      employeeName: 'Joel Navas'
    });
    assert.equal(pairRes.employeeCode, code1);
  });

  await t.test('Caso L: Cruce de datos de ventas por empleado y terminal (getSalesCrossAnalysis)', () => {
    const dev = deviceService.authenticateDevice('SV-DEV0001', deviceService.getDeviceById('SV-DEV0001').pairingToken || dbManager.connect().prepare('SELECT pairing_token FROM _devices WHERE id = ?').get('SV-DEV0001').pairing_token);
    assert.ok(dev);

    // Enviar dos ventas con detalles de precio y total
    syncService.processOperationsBatch(dev, [
      {
        operation_id: 'SALE-TEST-001',
        type: OPERATION_TYPES.SALE,
        product_id: 'JOY-100',
        quantity: 2,
        payload: {
          product_name: 'Anillo Oro 18k',
          quantity: 2,
          unit_price: 500,
          total_amount: 1000,
          employee_code: 'JN-48192'
        }
      },
      {
        operation_id: 'SALE-TEST-002',
        type: OPERATION_TYPES.SALE,
        product_id: 'JOY-100',
        quantity: 1,
        payload: {
          product_name: 'Anillo Oro 18k',
          quantity: 1,
          unit_price: 500,
          total_amount: 500,
          employee_code: 'JN-48192'
        }
      }
    ]);

    const crossAnalysis = syncService.getSalesCrossAnalysis();
    assert.ok(crossAnalysis.totalSales >= 3, 'Debe registrar las ventas acumuladas');
    assert.ok(crossAnalysis.totalAmount >= 1500, 'Total recaudado debe acumular los montos');
    assert.ok(crossAnalysis.byEmployee.length >= 1, 'Debe agrupar por empleado');
    const joelSales = crossAnalysis.byEmployee.find(e => e.employeeName === 'Joel Navas');
    assert.ok(joelSales, 'Debe encontrar el empleado Joel Navas en el cruce');
    assert.equal(joelSales.salesCount, 2);
    assert.equal(joelSales.totalAmount, 1500);
  });
});

