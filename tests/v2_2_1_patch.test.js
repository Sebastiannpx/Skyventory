const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('V2.2.1 - Suite Integral de Parche Visual y Estructural Desktop', async (t) => {
  const rootDir = path.resolve(__dirname, '..');

  await t.test('1. Versionado unificado a v2.2.1 en package.json, lanServer y vistas', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '2.2.1', 'package.json debe estar en 2.2.1');

    const lanServerCode = fs.readFileSync(path.join(rootDir, 'src/core/lanServer.js'), 'utf8');
    assert.match(lanServerCode, /version:\s*'2\.2\.1'/, 'lanServer UDP y health deben reportar 2.2.1');

    const htmlContent = fs.readFileSync(path.join(rootDir, 'src/renderer/index.html'), 'utf8');
    assert.match(htmlContent, /Desktop v2\.2\.1/, 'index.html debe reflejar Desktop v2.2.1');

    const appJsContent = fs.readFileSync(path.join(rootDir, 'src/renderer/js/app.js'), 'utf8');
    assert.match(appJsContent, /v2\.2\.1/, 'app.js debe reflejar v2.2.1');
  });

  await t.test('2. Logotipos oficiales y assets de resolución gráfica', () => {
    const requiredAssets = [
      'assets/icon.svg',
      'assets/splash-logo.svg',
      'assets/icon.png',
      'assets/icon.ico',
      'src/renderer/assets/icon.svg',
      'src/renderer/assets/splash-logo.svg',
      'src/renderer/assets/icon.png',
      'src/renderer/assets/icon.ico'
    ];

    for (const relPath of requiredAssets) {
      const fullPath = path.join(rootDir, relPath);
      assert.ok(fs.existsSync(fullPath), `El asset ${relPath} debe existir en el proyecto`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 0, `El asset ${relPath} no debe estar vacío`);
    }
  });

  await t.test('3. Configuración de BrowserWindow y Traffic Lights macOS en Electron Main y Preload', () => {
    const mainIndexCode = fs.readFileSync(path.join(rootDir, 'src/main/index.js'), 'utf8');
    assert.match(mainIndexCode, /frame:\s*false/, 'BrowserWindow debe ser frameless (frame: false)');
    assert.match(mainIndexCode, /ipcMain\.handle\('window:minimize'/, 'Debe registrar handler window:minimize');
    assert.match(mainIndexCode, /ipcMain\.handle\('window:maximize'/, 'Debe registrar handler window:maximize');
    assert.match(mainIndexCode, /ipcMain\.handle\('window:close'/, 'Debe registrar handler window:close');
    assert.match(mainIndexCode, /ipcMain\.handle\('window:is-maximized'/, 'Debe registrar handler window:is-maximized');

    const preloadCode = fs.readFileSync(path.join(rootDir, 'src/preload/index.js'), 'utf8');
    assert.match(preloadCode, /windowControls:\s*\{/, 'Preload debe exponer windowControls');
    assert.match(preloadCode, /minimize:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('window:minimize'\)/);
    assert.match(preloadCode, /maximize:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('window:maximize'\)/);
    assert.match(preloadCode, /close:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('window:close'\)/);
  });

  await t.test('4. Barra superior de navegación: Reubicación de Ventas Móviles con Badge en Tiempo Real', () => {
    const htmlContent = fs.readFileSync(path.join(rootDir, 'src/renderer/index.html'), 'utf8');
    assert.match(htmlContent, /id="tab-sales"/, 'Debe existir la pestaña tab-sales en la barra superior');
    assert.match(htmlContent, /id="sales-counter-pill"/, 'Debe existir el badge contador sales-counter-pill');
    assert.match(htmlContent, /id="view-sales"/, 'Debe existir la sección de vista view-sales');
    assert.match(htmlContent, /id="sales-cross-table-body"/, 'Debe existir la tabla de cruce de ventas por vendedor');
    assert.match(htmlContent, /id="recent-sales-table-body"/, 'Debe existir la tabla de transacciones de ventas recientes');

    const cssContent = fs.readFileSync(path.join(rootDir, 'src/renderer/css/main.css'), 'utf8');
    assert.match(cssContent, /\.badge-sales-pill/, 'Debe incluir estilos para el pill de ventas');
  });

  await t.test('5. Controles de Ventana macOS y Áreas de Arrastre en CSS', () => {
    const cssContent = fs.readFileSync(path.join(rootDir, 'src/renderer/css/main.css'), 'utf8');
    assert.match(cssContent, /\.sidebar-header\s*\{[^}]*-webkit-app-region:\s*drag/, 'sidebar-header debe tener -webkit-app-region: drag');
    assert.match(cssContent, /\.topbar\s*\{[^}]*-webkit-app-region:\s*drag/, 'topbar debe tener -webkit-app-region: drag');
    assert.match(cssContent, /\.window-decorations\s*\{[^}]*-webkit-app-region:\s*no-drag/, 'window-decorations debe ser no-drag');
    assert.match(cssContent, /\.mac-traffic-btn/, 'Debe definir clase .mac-traffic-btn');
    assert.match(cssContent, /\.btn-mac-close/, 'Debe definir clase .btn-mac-close (#FF5F56)');
    assert.match(cssContent, /\.btn-mac-minimize/, 'Debe definir clase .btn-mac-minimize (#FFBD2E)');
    assert.match(cssContent, /\.btn-mac-maximize/, 'Debe definir clase .btn-mac-maximize (#27C93F)');
    assert.match(cssContent, /\.mac-traffic-glyph/, 'Debe definir clase .mac-traffic-glyph para los íconos al hover');
  });

  await t.test('6. Pantalla de Bienvenida (Splash Screen) y Desmontaje del DOM para Prevenir Fugas de RAM', () => {
    const htmlContent = fs.readFileSync(path.join(rootDir, 'src/renderer/index.html'), 'utf8');
    assert.match(htmlContent, /id="app-splash-screen"/, 'Debe existir el contenedor del splash screen');
    assert.match(htmlContent, /assets\/splash-logo\.svg/, 'Debe usar splash-logo.svg');

    const cssContent = fs.readFileSync(path.join(rootDir, 'src/renderer/css/main.css'), 'utf8');
    assert.match(cssContent, /\.splash-screen-overlay/, 'Debe incluir estilos para overlay de splash screen');
    assert.match(cssContent, /\.splash-logo/, 'Debe definir estilo para splash-logo a 180px');
    assert.match(cssContent, /\.splash-fade-out/, 'Debe definir transición splash-fade-out');

    const appJsContent = fs.readFileSync(path.join(rootDir, 'src/renderer/js/app.js'), 'utf8');
    assert.match(appJsContent, /appSplashScreen\.remove\(\)/, 'Debe desmontar permanentemente el nodo del DOM tras la animación');
  });

  await t.test('7. Exclusión estricta de Ventas Móviles en la lista de MÓDULOS ACTIVOS del Sidebar', () => {
    const appJsContent = fs.readFileSync(path.join(rootDir, 'src/renderer/js/app.js'), 'utf8');
    assert.match(appJsContent, /isCustomModule/, 'Debe tener función de filtrado para módulos personalizados');
    assert.match(appJsContent, /allModules\.filter\(isCustomModule\)/, 'reloadModules debe filtrar y excluir ventas de módulos del sidebar');
    assert.match(appJsContent, /modules\.filter\(isCustomModule\)/, 'renderSidebarMenu debe renderizar únicamente módulos personalizados');
  });
});
