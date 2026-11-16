const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');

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
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 850,
    minHeight: 620,
    title: 'Nava Lab - Project Core',
    backgroundColor: '#0f172a', // Slate 900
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
      appName: 'Project Core',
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

  // 4. Analítica Determinista (Plan Gratis y Base IA)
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

  ipcMain.handle('sync:get-operations-log', async (_event, { limit, offset } = {}) => {
    return syncService.getOperationsLog({ limit, offset });
  });

  ipcMain.handle('sync:get-sales-cross-analysis', async () => {
    return syncService.getSalesCrossAnalysis();
  });

  ipcMain.handle('utils:generate-qr-svg', async (_event, text) => {
    if (!text) return '';
    return QRCode.toString(text, {
      type: 'svg',
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
  });
}

// Ciclo de vida de la aplicación
app.whenReady().then(async () => {
  initDatabase();
  registerIpcHandlers();
  createWindow();

  // Iniciar automáticamente el servidor LAN en segundo plano
  try {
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
