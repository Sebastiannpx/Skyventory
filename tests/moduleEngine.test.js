const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseManager } = require('../src/database/index');
const { ModuleService } = require('../src/core/moduleService');
const { RecordService } = require('../src/core/recordService');
const { ValidationError } = require('../src/core/validation');

test('Fase 2: Motor de Módulos Dinámicos y Persistencia SQLite', async (t) => {
  let dbManager;
  let moduleService;
  let recordService;

  t.beforeEach(() => {
    // Base de datos SQLite pura en memoria para tests aislados y rápidos
    dbManager = new DatabaseManager(':memory:');
    moduleService = new ModuleService(dbManager);
    recordService = new RecordService(dbManager, moduleService);
  });

  t.afterEach(() => {
    dbManager.close();
  });

  await t.test('Debe crear un módulo con campos tipados (Ejemplo Joyería)', () => {
    const joyeriaMod = moduleService.createModule(
      {
        name: 'Encargos de Joyería',
        description: 'Gestión de metales, pesos, mermas y costos',
        icon: 'gem'
      },
      [
        { name: 'Cliente', key: 'cliente', type: 'text', required: true },
        { name: 'Tipo Metal', key: 'metal', type: 'text', required: true },
        { name: 'Peso Bruto (g)', key: 'peso_bruto', type: 'decimal', required: true },
        { name: 'Merma Estimada (%)', key: 'merma_porc', type: 'decimal', required: false, defaultValue: 0 },
        { name: 'Costo Total', key: 'costo', type: 'money', required: true },
        { name: 'Fecha Entrega', key: 'fecha_entrega', type: 'date', required: true },
        { name: 'Entregado', key: 'entregado', type: 'boolean', defaultValue: false }
      ]
    );

    assert.ok(joyeriaMod.id, 'El módulo tiene ID asignado');
    assert.equal(joyeriaMod.name, 'Encargos de Joyería');
    assert.equal(joyeriaMod.slug, 'encargos_de_joyeria');
    assert.equal(joyeriaMod.fields.length, 7, 'Tiene exactamente 7 campos');
  });

  await t.test('Debe rechazar campos obligatorios ausentes con ValidationError', () => {
    const mod = moduleService.createModule({ name: 'Ventas' }, [
      { name: 'Total', key: 'total', type: 'money', required: true }
    ]);

    assert.throws(
      () => {
        recordService.createRecord(mod.id, {});
      },
      (err) => {
        assert.ok(err instanceof ValidationError);
        assert.match(err.message, /obligatorio/);
        return true;
      }
    );
  });

  await t.test('Debe redondear y validar tipos monetarios y decimales con precisión', () => {
    const mod = moduleService.createModule({ name: 'Caja' }, [
      { name: 'Monto', key: 'monto', type: 'money', required: true }
    ]);

    const record = recordService.createRecord(mod.id, { monto: 149.999 });
    assert.equal(record.data.monto, 150.0, 'Redondeo financiero de centavos correcto');
  });

  await t.test('Debe soportar relaciones entre registros de diferentes módulos (1:N Clientes -> Ventas)', () => {
    // 1. Módulo Clientes
    const clientesMod = moduleService.createModule({ name: 'Clientes' }, [
      { name: 'Nombre', key: 'nombre', type: 'text', required: true },
      { name: 'Teléfono', key: 'telefono', type: 'text' }
    ]);

    // 2. Módulo Ventas con relación a Clientes
    const ventasMod = moduleService.createModule({ name: 'Ventas' }, [
      { name: 'Cliente', key: 'cliente_id', type: 'relation', targetModuleId: clientesMod.id, required: true },
      { name: 'Monto', key: 'monto', type: 'money', required: true }
    ]);

    // Insertar un cliente
    const cliente = recordService.createRecord(clientesMod.id, {
      nombre: 'Carlos Nava',
      telefono: '+52 555-1234'
    });

    // Insertar dos ventas para este cliente
    const venta1 = recordService.createRecord(ventasMod.id, {
      cliente_id: cliente.id,
      monto: 3500.5
    });
    const venta2 = recordService.createRecord(ventasMod.id, {
      cliente_id: cliente.id,
      monto: 1200.0
    });

    // Consultar relaciones directas
    const related = recordService.getRelatedRecords(venta1.id);
    assert.equal(related.length, 1);
    assert.equal(related[0].targetRecordId, cliente.id);
    assert.equal(related[0].data.nombre, 'Carlos Nava');
  });

  await t.test('listModules debe reflejar conteo exacto de registros y campos', () => {
    const mod = moduleService.createModule({ name: 'Gimnasio Socios' }, [
      { name: 'Socio', key: 'socio', type: 'text', required: true }
    ]);

    recordService.createRecord(mod.id, { socio: 'Joel Nava' });
    recordService.createRecord(mod.id, { socio: 'Ana López' });

    const list = moduleService.listModules();
    const found = list.find((m) => m.id === mod.id);
    assert.ok(found);
    assert.equal(found.fieldCount, 1);
    assert.equal(found.recordCount, 2);
  });
});
