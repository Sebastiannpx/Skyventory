const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Arquitectura y Configuración del Proyecto - Fase 1', async (t) => {
  await t.test('package.json debe tener la entrada principal en src/main/index.js', () => {
    const pkgPath = path.join(__dirname, '../package.json');
    assert.ok(fs.existsSync(pkgPath), 'package.json existe');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    assert.equal(pkg.main, 'src/main/index.js');
    assert.ok(pkg.devDependencies && pkg.devDependencies.electron, 'electron está en devDependencies');
  });

  await t.test('Estructura de archivos clave de Fase 1 debe existir', () => {
    const requiredFiles = [
      'src/main/index.js',
      'src/preload/index.js',
      'src/renderer/index.html',
      'src/renderer/css/main.css',
      'src/renderer/js/app.js',
      '.gitignore'
    ];

    for (const file of requiredFiles) {
      const fullPath = path.join(__dirname, '..', file);
      assert.ok(fs.existsSync(fullPath), `El archivo ${file} debe existir`);
    }
  });

  await t.test('Preload debe implementar contextBridge sin filtrar ipcRenderer en bruto', () => {
    const preloadPath = path.join(__dirname, '../src/preload/index.js');
    const content = fs.readFileSync(preloadPath, 'utf-8');
    assert.match(content, /contextBridge\.exposeInMainWorld/, 'Debe usar contextBridge');
    assert.match(content, /navaAPI/, 'Debe exponer navaAPI');
    assert.doesNotMatch(content, /exposeInMainWorld\([^,]+,\s*ipcRenderer\)/, 'No debe exponer ipcRenderer directamente');
  });

  await t.test('index.html debe tener Content Security Policy (CSP)', () => {
    const htmlPath = path.join(__dirname, '../src/renderer/index.html');
    const content = fs.readFileSync(htmlPath, 'utf-8');
    assert.match(content, /Content-Security-Policy/i, 'Debe incluir meta CSP');
  });
});
