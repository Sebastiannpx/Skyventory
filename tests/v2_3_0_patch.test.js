/**
 * Skyventory v2.3.0 — Suite de Pruebas Automatizadas
 * Compatible con: node --test
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

function readFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function fileExists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

describe('v2.3.0 — Versionado global y letrero SKV v2.3.0 en ambas apps', () => {
  test('package.json contiene version 2.3.0', () => {
    const pkg = JSON.parse(readFile('package.json'));
    assert.equal(pkg.version, '2.3.0');
  });

  test('Desktop index.html y app.js muestran SKV v2.3.0', () => {
    assert.ok(readFile('src/renderer/index.html').includes('SKV v2.3.0'));
    assert.ok(readFile('src/renderer/js/app.js').includes('SKV v2.3.0'));
  });

  test('lanServer.js responde con version 2.3.0', () => {
    assert.ok(readFile('src/core/lanServer.js').includes("'2.3.0'"));
  });

  test('Mobile pubspec.yaml, constants.dart y home_screen.dart muestran 2.3.0 / SKV v2.3.0', () => {
    assert.ok(readFile('mobile/pubspec.yaml').includes('2.3.0'));
    assert.ok(readFile('mobile/lib/core/constants.dart').includes('2.3.0'));
    assert.ok(readFile('mobile/lib/screens/home_screen.dart').includes('SKV v2.3.0'));
  });
});

describe('Punto 1 y 2 — Escáner en Ventas y Registro de Productos desde Móvil', () => {
  test('new_sale_screen.dart integra escáner QR y carrito multi-ítem', () => {
    const sale = readFile('mobile/lib/screens/new_sale_screen.dart');
    assert.ok(sale.includes('ScannerService.instance.parsePayload'));
    assert.ok(sale.includes('_addToCart'));
    assert.ok(sale.includes('_SaleCartItem'));
  });

  test('register_product_screen.dart existe y envía NEW_PRODUCT', () => {
    assert.ok(fileExists('mobile/lib/screens/register_product_screen.dart'));
    const reg = readFile('mobile/lib/screens/register_product_screen.dart');
    assert.ok(reg.includes('OperationType.newProduct'));
    assert.ok(reg.includes('enqueueOperation'));
  });

  test('pending_operation.dart soporta OperationType.newProduct -> NEW_PRODUCT', () => {
    const op = readFile('mobile/lib/models/pending_operation.dart');
    assert.ok(op.includes('newProduct'));
    assert.ok(op.includes("'NEW_PRODUCT'"));
  });

  test('syncService.js procesa NEW_PRODUCT e inserta en SQLite', () => {
    const sync = readFile('src/core/syncService.js');
    assert.ok(sync.includes('OPERATION_TYPES.NEW_PRODUCT'));
    assert.ok(sync.includes('this.recordService.createRecord'));
  });
});

describe('Punto 3 — Visibilidad del nombre real del empleado en Desktop', () => {
  test('app.js muestra employeeName junto al terminal/dispositivo en topbar, dispositivos, ventas y movimientos', () => {
    const app = readFile('src/renderer/js/app.js');
    assert.ok(app.includes('activeDev.employeeName'));
    assert.ok(app.includes('d.employeeName'));
    assert.ok(app.includes('sale.employeeName'));
    assert.ok(app.includes('l.employee_name || l.employeeName'));
  });
});

describe('Punto 4 — Sistema de Respaldo y Restauración JSON en Desktop', () => {
  test('main/index.js expone backup:export-json, backup:preview-json y backup:restore-json', () => {
    const main = readFile('src/main/index.js');
    assert.ok(main.includes('backup:export-json'));
    assert.ok(main.includes('backup:preview-json'));
    assert.ok(main.includes('backup:restore-json'));
    assert.ok(main.includes('showSaveDialog'));
    assert.ok(main.includes('showOpenDialog'));
  });

  test('preload/index.js expone window.navaAPI.backup', () => {
    const preload = readFile('src/preload/index.js');
    assert.ok(preload.includes('backup:'));
    assert.ok(preload.includes('exportJson'));
    assert.ok(preload.includes('previewJson'));
    assert.ok(preload.includes('restoreJson'));
  });

  test('index.html y app.js incluyen botones y flujo de exportación/importación JSON', () => {
    const html = readFile('src/renderer/index.html');
    const app = readFile('src/renderer/js/app.js');
    assert.ok(html.includes('btn-export-backup-json'));
    assert.ok(html.includes('btn-import-backup-json'));
    assert.ok(app.includes('btnExportBackupJson'));
    assert.ok(app.includes('btnImportBackupJson'));
  });
});

describe('Punto 5 — Botones de Semáforo en App Móvil', () => {
  test('home_screen.dart incluye _TrafficLightButtons con colores rojo, amarillo y verde', () => {
    const home = readFile('mobile/lib/screens/home_screen.dart');
    assert.ok(home.includes('_TrafficLightButtons'));
    assert.ok(home.includes('0xFFFF5F56'));
    assert.ok(home.includes('0xFFFFBD2E'));
    assert.ok(home.includes('0xFF27C93F'));
  });
});

describe('Sintaxis JS (node -c) en archivos modificados', () => {
  const JS_FILES = [
    'src/main/index.js',
    'src/preload/index.js',
    'src/core/lanServer.js',
    'src/core/syncService.js',
    'src/renderer/js/app.js'
  ];

  for (const relPath of JS_FILES) {
    test(`Sintaxis válida: ${relPath}`, () => {
      execSync(`node -c "${path.join(ROOT, relPath)}"`, { encoding: 'utf8', stderr: 'pipe' });
    });
  }
});
