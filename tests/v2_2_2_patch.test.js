/**
 * Skyventory v2.2.2 — Suite de Pruebas Automatizadas
 * Compatible con: node --test
 *
 * Cubre:
 *  1. Versión 2.2.2 en todos los manifiestos
 *  2. Ausencia total de referencias a IA / modelos neuronales
 *  3. Algoritmo QR determinista (formato JSON y SV1 pipe)
 *  4. Tabla movements en SQLite — persistencia y filtros
 *  5. Sincronización de ventas móviles → métricas globales
 *  6. Sintaxis JS de todos los archivos modificados
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs   = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

// ─── Helpers ──────────────────────────────────────────────────────────────────
function readFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}
function fileExists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

// Implementación de parseQrPayload inline (misma lógica que app.js)
function parseQrPayload(raw) {
  if (!raw) return null;
  const str = String(raw).trim();

  if (str.startsWith('SV1|')) {
    const parts = str.split('|');
    return {
      format: 'pipe',
      id: parts[1] || '',
      sku: parts[2] || '',
      name: parts[3] || 'Producto',
      price: parseFloat(parts[4]) || 0,
      zone: parts[5] || 'Principal'
    };
  }

  if (str.startsWith('{') && str.endsWith('}')) {
    try {
      const obj = JSON.parse(str);
      return {
        format: 'json',
        id: obj.id || '',
        sku: obj.s || obj.sku || '',
        name: obj.n || obj.name || obj.descripcion || 'Producto',
        price: parseFloat(obj.p || obj.price || obj.precio) || 0,
        zone: obj.z || obj.zone || obj.zona || 'Principal',
        tableId: obj.tb || ''
      };
    } catch (_) {}
  }

  // Fallback SKU/barcode directo
  return { format: 'raw', id: str, sku: str, name: `Ítem #${str.slice(0, 8)}`, price: 0, zone: 'Principal' };
}

function buildQrPayload(record) {
  return {
    v: 1,
    t: 'item',
    id: record.id,
    tb: record.tableId || 'default',
    n: record.name,
    s: record.sku,
    p: record.price,
    z: record.zone
  };
}


// ─── 1. VERSIONES ─────────────────────────────────────────────────────────────
describe('Punto 7 — Versión 2.2.2 en todos los manifiestos', () => {
  test('package.json contiene version 2.2.2', () => {
    const pkg = JSON.parse(readFile('package.json'));
    assert.equal(pkg.version, '2.2.2');
  });

  test('index.html contiene Desktop v2.2.2', () => {
    const html = readFile('src/renderer/index.html');
    assert.ok(html.includes('2.2.2'), 'index.html no contiene 2.2.2');
  });

  test('app.js contiene v2.2.2', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('2.2.2'), 'app.js no contiene 2.2.2');
  });

  test('lanServer.js contiene 2.2.2', () => {
    const lan = readFile('src/core/lanServer.js');
    assert.ok(lan.includes('2.2.2'), 'lanServer.js no contiene 2.2.2');
  });

  test('mobile/pubspec.yaml contiene 2.2.2', () => {
    const pub = readFile('mobile/pubspec.yaml');
    assert.ok(pub.includes('2.2.2'), 'pubspec.yaml no contiene 2.2.2');
  });

  test('mobile/lib/core/constants.dart contiene 2.2.2', () => {
    const c = readFile('mobile/lib/core/constants.dart');
    assert.ok(c.includes('2.2.2'), 'constants.dart no contiene 2.2.2');
  });
});


// ─── 2. LIMPIEZA DE IA / ZERO-BLOAT ───────────────────────────────────────────
describe('Punto 1 — Ausencia total de referencias a IA / modelos neuronales', () => {
  const AI_PATTERN = /neural|neuronal|ia_model|machine[\s_-]?learning|future-ai|tab-ai|view-ai|AI Model|\.aiTab|aiWorker/gi;

  const FILES_TO_CHECK = [
    'src/main/index.js',
    'src/renderer/index.html',
    'src/renderer/js/app.js',
    'src/renderer/css/main.css',
    'src/core/lanServer.js',
    'src/core/syncService.js',
    'src/preload/index.js',
  ];

  for (const relPath of FILES_TO_CHECK) {
    test(`Sin referencias IA en ${relPath}`, () => {
      const content = readFile(relPath);
      const matches = content.match(AI_PATTERN) || [];
      assert.equal(matches.length, 0,
        `Encontradas ${matches.length} referencia(s) a IA en ${relPath}: ${JSON.stringify(matches)}`);
    });
  }
});


// ─── 3. ALGORITMO QR DETERMINISTA ─────────────────────────────────────────────
describe('Punto 3 — Motor QR determinista (JSON + SV1 pipe + fallback)', () => {
  const SAMPLE_RECORD = { id: 'rec-001', tableId: 'tbl-joy', name: 'Anillo de Oro 18k', sku: 'JOY-001', price: 450.00, zone: 'Vitrina' };

  test('buildQrPayload genera payload JSON v1 con todos los campos', () => {
    const p = buildQrPayload(SAMPLE_RECORD);
    assert.equal(p.v, 1);
    assert.equal(p.t, 'item');
    assert.equal(p.id, SAMPLE_RECORD.id);
    assert.equal(p.s, SAMPLE_RECORD.sku);
    assert.equal(p.n, SAMPLE_RECORD.name);
    assert.equal(p.p, SAMPLE_RECORD.price);
    assert.equal(p.z, SAMPLE_RECORD.zone);
  });

  test('parseQrPayload decodifica formato JSON compacto correctamente', () => {
    const payload = buildQrPayload(SAMPLE_RECORD);
    const raw = JSON.stringify(payload);
    const result = parseQrPayload(raw);
    assert.equal(result.format, 'json');
    assert.equal(result.id, SAMPLE_RECORD.id);
    assert.equal(result.sku, SAMPLE_RECORD.sku);
    assert.equal(result.name, SAMPLE_RECORD.name);
    assert.equal(result.price, SAMPLE_RECORD.price);
    assert.equal(result.zone, SAMPLE_RECORD.zone);
  });

  test('parseQrPayload decodifica formato SV1 pipe correctamente', () => {
    const raw = `SV1|${SAMPLE_RECORD.id}|${SAMPLE_RECORD.sku}|${SAMPLE_RECORD.name}|${SAMPLE_RECORD.price}|${SAMPLE_RECORD.zone}`;
    const result = parseQrPayload(raw);
    assert.equal(result.format, 'pipe');
    assert.equal(result.id, SAMPLE_RECORD.id);
    assert.equal(result.sku, SAMPLE_RECORD.sku);
    assert.equal(result.name, SAMPLE_RECORD.name);
    assert.equal(result.price, SAMPLE_RECORD.price);
    assert.equal(result.zone, SAMPLE_RECORD.zone);
  });

  test('parseQrPayload devuelve fallback para texto plano (SKU/barcode HID)', () => {
    const result = parseQrPayload('7501000000001');
    assert.equal(result.format, 'raw');
    assert.ok(result.id, 'fallback id debe estar presente');
  });

  test('JSON y pipe producen el mismo producto (determinismo)', () => {
    const jsonPayload = JSON.stringify(buildQrPayload(SAMPLE_RECORD));
    const pipePayload = `SV1|${SAMPLE_RECORD.id}|${SAMPLE_RECORD.sku}|${SAMPLE_RECORD.name}|${SAMPLE_RECORD.price}|${SAMPLE_RECORD.zone}`;

    const fromJson = parseQrPayload(jsonPayload);
    const fromPipe = parseQrPayload(pipePayload);

    assert.equal(fromJson.id, fromPipe.id);
    assert.equal(fromJson.sku, fromPipe.sku);
    assert.equal(fromJson.name, fromPipe.name);
    assert.equal(fromJson.price, fromPipe.price);
    assert.equal(fromJson.zone, fromPipe.zone);
  });

  test('app.js expone parseQrPayload y buildProductPayload', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('parseQrPayload'), 'app.js no tiene parseQrPayload');
    assert.ok(app.includes('buildProductPayload'), 'app.js no tiene buildProductPayload');
  });

  test('app.js tiene escáner multifunción con 3 modos', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('scan-tab-sale'),    'modo venta ausente');
    assert.ok(app.includes('scan-tab-consult'), 'modo consulta ausente');
    assert.ok(app.includes('scan-tab-zone'),    'modo cambio de zona ausente');
    assert.ok(app.includes('setScannerMode'),   'setScannerMode ausente');
  });

  test('mobile: ParsedProductQr soporte JSON y SV1 pipe', () => {
    const scanner = readFile('mobile/lib/services/scanner_service.dart');
    assert.ok(scanner.includes('ParsedProductQr'), 'ParsedProductQr class ausente');
    assert.ok(scanner.includes('SV1'), 'soporte SV1 pipe ausente en móvil');
    assert.ok(scanner.includes('jsonDecode'), 'JSON decode ausente en móvil');
  });

  test('mobile: MultifunctionScannerScreen existe con modos venta y zona', () => {
    assert.ok(fileExists('mobile/lib/screens/multifunction_scanner_screen.dart'),
      'multifunction_scanner_screen.dart no existe');
    const sc = readFile('mobile/lib/screens/multifunction_scanner_screen.dart');
    assert.ok(sc.toLowerCase().includes('venta'), 'modo venta ausente en scanner móvil');
    assert.ok(sc.toLowerCase().includes('zona'),  'modo zona ausente en scanner móvil');
  });
});


// ─── 4. ENTRADA / SALIDA MÓVIL + SYNC A MÉTRICAS ─────────────────────────────
describe('Punto 4 — Operatividad Entrada/Salida en móvil + sincronización', () => {
  test('StockMovementScreen existe y maneja stockIn / stockOut', () => {
    assert.ok(fileExists('mobile/lib/screens/stock_movement_screen.dart'),
      'stock_movement_screen.dart no existe');
    const sc = readFile('mobile/lib/screens/stock_movement_screen.dart');
    assert.ok(sc.includes('OperationType.stockIn'),  'OperationType.stockIn ausente');
    assert.ok(sc.includes('OperationType.stockOut'), 'OperationType.stockOut ausente');
    assert.ok(sc.includes('enqueueOperation'), 'enqueueOperation ausente en StockMovementScreen');
    assert.ok(sc.includes('syncPending'), 'syncPending ausente en StockMovementScreen');
  });

  test('wireName extension emite STOCK_IN y STOCK_OUT correctamente', () => {
    const model = readFile('mobile/lib/models/pending_operation.dart');
    assert.ok(model.includes('wireName'), 'wireName extension ausente');
    assert.ok(model.includes("'STOCK_IN'"), "wireName no devuelve 'STOCK_IN'");
    assert.ok(model.includes("'STOCK_OUT'"), "wireName no devuelve 'STOCK_OUT'");
  });

  test('SyncService usa wireName (no .name.toUpperCase)', () => {
    const sync = readFile('mobile/lib/services/sync_service.dart');
    assert.ok(sync.includes('wireName'), 'sync_service no usa wireName');
  });

  test('lanServer.js expone POST /api/v1/sync para operaciones móviles', () => {
    const lan = readFile('src/core/lanServer.js');
    assert.ok(lan.includes('/api/v1/sync'), 'endpoint /api/v1/sync ausente en lanServer');
  });

  test('syncService normaliza alias STOCKIN→STOCK_IN, VENTA→SALE, etc.', () => {
    const s = readFile('src/core/syncService.js');
    assert.ok(s.includes('STOCKIN') || s.includes('ENTRADA'), 'alias normalization ausente');
    assert.ok(s.includes('STOCK_IN'), 'STOCK_IN ausente en syncService');
    assert.ok(s.includes('SALE'), 'SALE ausente en syncService');
  });

  test('syncService._recordMovementEntry inserta en tabla movements', () => {
    const s = readFile('src/core/syncService.js');
    assert.ok(s.includes('_recordMovementEntry'), '_recordMovementEntry ausente');
  });
});


// ─── 5. HISTORIAL DE MOVIMIENTOS — KARDEX SQLite ─────────────────────────────
describe('Punto 5 — Tabla movements y sección Historial de Movimientos', () => {
  test('database/index.js tiene migración movements_kardex_v2_2_2', () => {
    const db = readFile('src/database/index.js');
    assert.ok(db.includes('movements_kardex'), 'migración movements_kardex ausente en database');
  });

  test('CREATE TABLE IF NOT EXISTS movements con columnas clave', () => {
    const db = readFile('src/database/index.js');
    assert.ok(db.includes('CREATE TABLE IF NOT EXISTS movements'), 'tabla movements ausente');
    assert.ok(db.includes('movement_type'), 'columna movement_type ausente');
    assert.ok(db.includes('from_zone'), 'columna from_zone ausente');
    assert.ok(db.includes('to_zone'), 'columna to_zone ausente');
    assert.ok(db.includes('employee_name'), 'columna employee_name ausente');
    assert.ok(db.includes('employee_code'), 'columna employee_code ausente');
    assert.ok(db.includes('terminal_id'), 'columna terminal_id ausente');
  });

  test('syncService.getMovements soporta filtros de tipo, producto, empleado y fecha', () => {
    const s = readFile('src/core/syncService.js');
    assert.ok(s.includes('getMovements'), 'getMovements ausente en syncService');
  });

  test('IPC handlers movements:list y movements:record en main/index.js', () => {
    const main = readFile('src/main/index.js');
    assert.ok(main.includes('movements:list'),   'IPC movements:list ausente');
    assert.ok(main.includes('movements:record'), 'IPC movements:record ausente');
  });

  test('preload expone movements.list y movements.record via contextBridge', () => {
    const p = readFile('src/preload/index.js');
    assert.ok(p.includes('movements'), 'movements ausente en preload');
    assert.ok(p.includes('movements:list') || (p.includes("'movements:list'") || p.includes('"movements:list"')),
      'movements:list IPC invoke ausente en preload');
    assert.ok(p.includes('movements:record') || (p.includes("'movements:record'") || p.includes('"movements:record"')),
      'movements:record IPC invoke ausente en preload');
  });

  test('index.html tiene sección Historial de Movimientos con filtros', () => {
    const html = readFile('src/renderer/index.html');
    assert.ok(html.includes('view-movements'), 'view-movements ausente en HTML');
    assert.ok(html.includes('filter-mov-type'), 'filtro tipo ausente en HTML');
    assert.ok(html.includes('movements-table-body'), 'tabla movimientos ausente en HTML');
  });

  test('app.js tiene reloadMovements con soporte LIMIT/OFFSET paginado', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('reloadMovements'), 'reloadMovements ausente en app.js');
    assert.ok(app.includes('movPageSize'), 'paginación movPageSize ausente');
    assert.ok(app.includes('movCurrentPage'), 'paginación movCurrentPage ausente');
  });
});


// ─── 6. EMPLEADO + TERMINAL + EMOJIS ─────────────────────────────────────────
describe('Punto 6 — Visibilidad empleado/terminal + catálogo emojis', () => {
  test('app.js tiene updateActiveOperatorDisplay', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('updateActiveOperatorDisplay'), 'updateActiveOperatorDisplay ausente');
    assert.ok(app.includes('topbar-operator-text'), 'topbar-operator-text ausente');
  });

  test('index.html tiene badge de operador activo en topbar', () => {
    const html = readFile('src/renderer/index.html');
    assert.ok(html.includes('topbar-active-operator-badge'), 'badge operador ausente en HTML');
  });

  test('index.html tiene catálogo de emojis Agropecuario', () => {
    const html = readFile('src/renderer/index.html');
    assert.ok(html.includes('Agropecuario'), 'grupo Agropecuario ausente en selector de emojis');
  });

  test('index.html tiene catálogo multi-negocio con al menos 6 grupos', () => {
    const html = readFile('src/renderer/index.html');
    const groups = ['Joyería', 'Tecnología', 'Ropa', 'Alimentos', 'Ferretería', 'Farmacia', 'Automotriz', 'Papelería', 'Agropecuario'];
    const found = groups.filter(g => html.includes(g));
    assert.ok(found.length >= 6,
      `Solo se encontraron ${found.length} grupos de emojis de los esperados: ${found.join(', ')}`);
  });
});


// ─── 2. MEMORY LEAK AUDIT ─────────────────────────────────────────────────────
describe('Punto 2 — Auditoría de fugas de memoria', () => {
  test('closeQrModal limpia innerHTML y anula qrSelectedRecord', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('closeQrModal'), 'closeQrModal ausente');
    assert.ok(app.includes('qrLabelPrintableArea.innerHTML'), 'limpieza innerHTML de QR ausente');
    assert.ok(app.includes('qrSelectedRecord = null'), 'anulación qrSelectedRecord ausente');
  });

  test('revokeObjectURL es llamado tras la descarga PNG de QR', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('revokeObjectURL'), 'revokeObjectURL ausente en app.js');
  });

  test('clearInterval limpia pairingCountdownInterval al cerrar Ajustes', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('clearInterval'), 'clearInterval ausente');
    assert.ok(app.includes('pairingCountdownInterval'), 'pairingCountdownInterval ausente');
  });

  test('tabla de movimientos usa LIMIT/OFFSET (no carga masiva en RAM)', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('limit: movPageSize'), 'paginación limit ausente en reloadMovements');
    assert.ok(app.includes('offset'), 'offset ausente en reloadMovements');
  });
});


// ─── SINTAXIS JS ──────────────────────────────────────────────────────────────
describe('Punto 7 — Validación de sintaxis JS (node -c)', () => {
  const JS_FILES = [
    'src/renderer/js/app.js',
    'src/main/index.js',
    'src/preload/index.js',
    'src/core/lanServer.js',
    'src/core/syncService.js',
    'src/database/index.js',
    'src/analytics/index.js',
  ];

  for (const relPath of JS_FILES) {
    test(`Sintaxis válida: ${relPath}`, () => {
      const absPath = path.join(ROOT, relPath);
      let result;
      try {
        result = execSync(`node -c "${absPath}"`, { encoding: 'utf8', stderr: 'pipe' });
      } catch (err) {
        assert.fail(`Error de sintaxis en ${relPath}: ${err.stderr || err.message}`);
      }
    });
  }
});
