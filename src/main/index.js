const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

/**
 * Project Core - Proceso Principal (Main Process)
 * Estudio: Nava Lab
 * 
 * Responsabilidades:
 * 1. Control del ciclo de vida de la aplicación.
 * 2. Creación y gestión segura de ventanas del sistema operativo.
 * 3. Enrutamiento controlado de eventos IPC (Inter-Process Communication).
 */

const { DatabaseManager } = require('../database/index');
const { ModuleService } = require('../core/moduleService');
const { RecordService } = require('../core/recordService');
const { AnalyticsService } = require('../analytics/index');
const { DeviceService } = require('../core/deviceService');
const { SyncService } = require('../core/syncService');
const { LanServer } = require('../core/lanServer');
const QRCode = require('qrcode');

let mainWindow = null;
let dbManager = null;
let moduleService = null;
let recordService = null;
let deviceService = null;
let syncService = null;
let lanServer = null;

function initDatabase() {
  // En producción y desarrollo se usa la carpeta de datos de usuario de Windows (AppData)
  const userDataPath = app.getPath('userData');
  const dbPath = path.join(userDataPath, 'project_core_data.sqlite');
  
  dbManager = new DatabaseManager(dbPath);
  dbManager.connect();
  moduleService = new ModuleService(dbManager);
  recordService = new RecordService(dbManager, moduleService);
  deviceService = new DeviceService(dbManager);
  syncService = new SyncService(dbManager, recordService, moduleService);
  lanServer = new LanServer({ deviceService, syncService });
}

function createWindow() {
  const iconPath = path.join(__dirname, '../../assets/icon.png');

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 850,
    minHeight: 620,
    title: 'Skyventory',
    frame: false,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0b0f19',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    console.log(`[RENDERER CONSOLE L${level}] ${message} (${sourceId}:${line})`);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();

    if (process.env.TEST_CLOSE_AFTER_MS) {
      const delay = parseInt(process.env.TEST_CLOSE_AFTER_MS, 10);
      setTimeout(() => {
        if (mainWindow) {
          mainWindow.close();
        }
      }, delay);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Configuración de manejadores IPC seguros
function registerIpcHandlers() {
  // 1. Diagnóstico de Sistema
  ipcMain.handle('app:get-system-info', async () => {
    return {
      appName: 'Skyventory',
      studio: 'Nava Lab',
      version: app.getVersion(),
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      chromeVersion: process.versions.chrome,
      platform: process.platform,
      arch: process.arch,
      databasePath: dbManager ? dbManager.dbPath : ':memory:'
    };
  });

  // Controles de Ventana macOS (Traffic Lights: Minimizar, Maximizar/Restaurar, Cerrar)
  ipcMain.handle('window:minimize', async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
    return true;
  });

  ipcMain.handle('window:maximize', async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    }
    return mainWindow ? mainWindow.isMaximized() : false;
  });

  ipcMain.handle('window:close', async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
    return true;
  });

  ipcMain.handle('window:is-maximized', async () => {
    return (mainWindow && !mainWindow.isDestroyed()) ? mainWindow.isMaximized() : false;
  });

  // 2. Módulos Dinámicos
  ipcMain.handle('modules:list', async () => {
    return moduleService.listModules();
  });

  ipcMain.handle('modules:create', async (_event, { moduleDef, fields }) => {
    return moduleService.createModule(moduleDef, fields);
  });

  ipcMain.handle('modules:get', async (_event, moduleId) => {
    return moduleService.getModuleById(moduleId);
  });

  ipcMain.handle('modules:delete', async (_event, moduleId) => {
    return moduleService.deleteModule(moduleId);
  });

  // 3. Registros de Datos
  ipcMain.handle('records:list', async (_event, { moduleId, limit, offset }) => {
    return recordService.listRecords(moduleId, { limit, offset });
  });

  ipcMain.handle('records:create', async (_event, { moduleId, data }) => {
    return recordService.createRecord(moduleId, data);
  });

  ipcMain.handle('records:delete', async (_event, recordId) => {
    return recordService.deleteRecord(recordId);
  });

  ipcMain.handle('records:get-related', async (_event, recordId) => {
    return recordService.getRelatedRecords(recordId);
  });

  // 4. Analítica Determinista Local
  ipcMain.handle('analytics:field-stats', async (_event, { moduleId, fieldKey }) => {
    const records = recordService.listRecords(moduleId, { limit: 10000 });
    const values = records.map((r) => r.data[fieldKey]).filter((v) => v !== undefined && v !== null);
    const stats = AnalyticsService.computeDescriptiveStats(values);
    const trend = AnalyticsService.computeLinearTrend(values);
    return { fieldKey, stats, trend };
  });

  ipcMain.handle('analytics:extract-matrix', async (_event, { moduleId, numericKeys }) => {
    const records = recordService.listRecords(moduleId, { limit: 10000 });
    return AnalyticsService.extractFeatureMatrix(records, numericKeys);
  });

  // 5. Gestión de Dispositivos Móviles y Servidor LAN (V2.0.0)
  ipcMain.handle('lan:get-status', async () => {
    return {
      isRunning: lanServer ? lanServer.isRunning : false,
      host: lanServer ? lanServer.getLocalIpAddress() : '127.0.0.1',
      port: lanServer ? lanServer.port : 43211
    };
  });

  ipcMain.handle('lan:start-server', async () => {
    if (!lanServer) return { error: 'Servidor no inicializado' };
    return lanServer.start();
  });

  ipcMain.handle('lan:stop-server', async () => {
    if (!lanServer) return { status: 'STOPPED' };
    return lanServer.stop();
  });

  ipcMain.handle('devices:create-pairing-code', async (_event, { ttlSeconds } = {}) => {
    const host = lanServer ? lanServer.getLocalIpAddress() : '127.0.0.1';
    const port = lanServer ? lanServer.port : 43211;
    const pairData = deviceService.createPairingCode(ttlSeconds, host, port);
    let qrSvg = '';
    try {
      qrSvg = await QRCode.toString(pairData.qrPayload, {
        type: 'svg',
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' }
      });
    } catch (_) {}
    return {
      ...pairData,
      qrSvg
    };
  });

  ipcMain.handle('devices:list', async () => {
    return deviceService.listDevices();
  });

  ipcMain.handle('devices:reassign', async (_event, { deviceId, newEmployeeName }) => {
    return deviceService.reassignEmployee(deviceId, newEmployeeName);
  });

  ipcMain.handle('devices:set-status', async (_event, { deviceId, status }) => {
    return deviceService.setDeviceStatus(deviceId, status);
  });

  ipcMain.handle('sync:get-operations-log', async (_event, options = {}) => {
    return syncService.getOperationsLog(options);
  });

  ipcMain.handle('sync:get-sales-cross-analysis', async () => {
    return syncService.getSalesCrossAnalysis();
  });

  // Historial de Movimientos (Kardex Dedicado en SQLite)
  ipcMain.handle('movements:list', async (_event, options = {}) => {
    return syncService.getMovements(options);
  });

  ipcMain.handle('movements:record', async (_event, movementData = {}) => {
    return syncService._recordMovementEntry(movementData);
  });

  // Generador de QR ISO/IEC 18004 (Nivel M estándar / Nivel Q joyería) en SVG vectorial ligero
  ipcMain.handle('utils:generate-qr-svg', async (_event, text, options = {}) => {
    if (!text) return '';
    const level = (options.errorCorrectionLevel || options.level || 'M').toUpperCase();
    return QRCode.toString(text, {
      type: 'svg',
      errorCorrectionLevel: level === 'Q' ? 'Q' : 'M',
      margin: options.margin !== undefined ? options.margin : 1,
      color: { dark: '#000000', light: '#ffffff' }
    });
  });

  // Generador de PNG base64 para descarga directa
  ipcMain.handle('utils:generate-qr-data-url', async (_event, text, options = {}) => {
    if (!text) return '';
    const level = (options.errorCorrectionLevel || options.level || 'M').toUpperCase();
    return QRCode.toDataURL(text, {
      errorCorrectionLevel: level === 'Q' ? 'Q' : 'M',
      margin: options.margin !== undefined ? options.margin : 1,
      width: options.width || 512,
      color: { dark: '#000000', light: '#ffffff' }
    });
  });

  // ── RESPALDO Y RESTAURACIÓN JSON (v2.3.0) ──────────────────────────────────
  ipcMain.handle('backup:export-json', async (_event, clientSettings = {}) => {
    const db = dbManager.connect();
    const defaultName = `skyventory-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Copia de Seguridad Skyventory',
      defaultPath: defaultName,
      filters: [{ name: 'Respaldo JSON', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { canceled: true };

    const backupData = {
      app: 'Skyventory Desktop',
      version: '2.3.0',
      exportedAt: new Date().toISOString(),
      settings: clientSettings || {},
      data: {
        modules: db.prepare('SELECT * FROM _modules').all(),
        fields: db.prepare('SELECT * FROM _fields').all(),
        records: db.prepare('SELECT * FROM _records').all(),
        devices: db.prepare('SELECT * FROM _devices').all(),
        operations_log: db.prepare('SELECT * FROM _operations_log').all(),
        movements: db.prepare('SELECT * FROM movements').all()
      }
    };

    fs.writeFileSync(filePath, JSON.stringify(backupData, null, 2), 'utf8');
    return {
      canceled: false,
      filePath,
      counts: {
        modules: backupData.data.modules.length,
        records: backupData.data.records.length,
        devices: backupData.data.devices.length,
        movements: backupData.data.movements.length
      }
    };
  });

  ipcMain.handle('backup:preview-json', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar Copia de Seguridad Skyventory (.json)',
      properties: ['openFile'],
      filters: [{ name: 'Respaldo JSON', extensions: ['json'] }]
    });
    if (canceled || !filePaths || filePaths.length === 0) return { canceled: true };

    const filePath = filePaths[0];
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || !Array.isArray(parsed.data.modules) || !Array.isArray(parsed.data.records)) {
      throw new Error('El archivo seleccionado no es un respaldo válido de Skyventory.');
    }

    return {
      canceled: false,
      filePath,
      version: parsed.version || 'Desconocida',
      exportedAt: parsed.exportedAt || null,
      counts: {
        modules: parsed.data.modules.length,
        records: parsed.data.records.length,
        devices: (parsed.data.devices || []).length,
        operations_log: (parsed.data.operations_log || []).length,
        movements: (parsed.data.movements || []).length
      }
    };
  });

  ipcMain.handle('backup:restore-json', async (_event, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error('Archivo de respaldo no encontrado.');
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || !parsed.data) {
      throw new Error('Estructura de respaldo inválida.');
    }

    const db = dbManager.connect();
    const d = parsed.data;
    db.exec('BEGIN TRANSACTION;');
    try {
      db.exec('DELETE FROM _records; DELETE FROM _fields; DELETE FROM _modules; DELETE FROM _devices; DELETE FROM _operations_log; DELETE FROM movements;');

      const insMod = db.prepare('INSERT INTO _modules (id, name, slug, icon, description, created_at) VALUES (?, ?, ?, ?, ?, ?)');
      for (const m of (d.modules || [])) {
        insMod.run(m.id, m.name, m.slug, m.icon, m.description, m.created_at);
      }

      const insField = db.prepare('INSERT INTO _fields (id, module_id, name, key, type, required, order_index) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const f of (d.fields || [])) {
        insField.run(f.id, f.module_id, f.name, f.key, f.type, f.required, f.order_index);
      }

      const insRec = db.prepare('INSERT INTO _records (id, module_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
      for (const r of (d.records || [])) {
        insRec.run(r.id, r.module_id, r.data_json, r.created_at, r.updated_at);
      }

      const insDev = db.prepare('INSERT INTO _devices (id, employee_name, employee_code, pairing_token, status, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const dev of (d.devices || [])) {
        insDev.run(dev.id, dev.employee_name, dev.employee_code, dev.pairing_token, dev.status, dev.created_at, dev.last_seen);
      }

      const insOp = db.prepare('INSERT INTO _operations_log (operation_id, device_id, employee_name, type, product_id, quantity, payload_json, status, reason, server_timestamp, client_timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const op of (d.operations_log || [])) {
        insOp.run(op.operation_id, op.device_id, op.employee_name, op.type, op.product_id, op.quantity, op.payload_json, op.status, op.reason, op.server_timestamp, op.client_timestamp);
      }

      const insMov = db.prepare('INSERT INTO movements (id, product_id, product_name, movement_type, quantity, from_zone, to_zone, employee_name, employee_code, terminal_id, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const mov of (d.movements || [])) {
        insMov.run(mov.id, mov.product_id, mov.product_name, mov.movement_type, mov.quantity, mov.from_zone, mov.to_zone, mov.employee_name, mov.employee_code, mov.terminal_id, mov.notes, mov.created_at);
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return {
      success: true,
      settings: parsed.settings || {},
      counts: {
        modules: (d.modules || []).length,
        records: (d.records || []).length,
        devices: (d.devices || []).length,
        movements: (d.movements || []).length
      }
    };
  });
}

// Ciclo de vida de la aplicación
app.whenReady().then(async () => {
  initDatabase();
  registerIpcHandlers();
  createWindow();

  // Iniciar automáticamente el servidor LAN en segundo plano
  try {
    lanServer.onSyncCallback = (payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('lan:sync-received', payload);
      }
    };
    await lanServer.start();
    console.log(`[LAN SERVER] Activo en http://${lanServer.getLocalIpAddress()}:${lanServer.port}`);
  } catch (err) {
    console.error('[LAN SERVER ERROR]', err.message);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', async () => {
  if (lanServer) {
    await lanServer.stop();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
