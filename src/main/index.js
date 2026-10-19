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

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    title: 'Nava Lab - Project Core',
    backgroundColor: '#0f172a', // Slate 900 para arranque suave
    show: false, // Oculta hasta que el HTML termine de renderizar
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,  // Aislamiento de contexto obligatorio
      nodeIntegration: false,   // Prohibido acceso directo a Node en renderer
      sandbox: true             // Sandbox del navegador activo
    }
  });

  // Cargar la interfaz de usuario inicial
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Mostrar la ventana únicamente cuando esté lista para evitar destellos blancos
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
  // Manejador de prueba para verificar enlace bidireccional seguro
  ipcMain.handle('app:get-system-info', async () => {
    return {
      appName: 'Project Core',
      studio: 'Nava Lab',
      version: app.getVersion(),
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      chromeVersion: process.versions.chrome,
      platform: process.platform,
      arch: process.arch
    };
  });
}

// Ciclo de vida de la aplicación
app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
