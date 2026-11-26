const { contextBridge, ipcRenderer } = require('electron');

/**
 * Project Core - Preload Script (Puente Seguro)
 * Estudio: Nava Lab
 * 
 * Reglas de seguridad:
 * 1. NO exponer ipcRenderer directamente ni APIs completas de Node.js.
 * 2. Exponer únicamente funciones específicas con parámetros validados.
 * 3. Todas las llamadas asíncronas devuelven promesas seguras.
 */

contextBridge.exposeInMainWorld('navaAPI', {
  getSystemInfo: () => ipcRenderer.invoke('app:get-system-info'),

  // Módulos Dinámicos
  modules: {
    list: () => ipcRenderer.invoke('modules:list'),
    create: (moduleDef, fields) => ipcRenderer.invoke('modules:create', { moduleDef, fields }),
    get: (moduleId) => ipcRenderer.invoke('modules:get', moduleId),
    delete: (moduleId) => ipcRenderer.invoke('modules:delete', moduleId)
  },

  // Registros y Relaciones
  records: {
    list: (moduleId, options = {}) => ipcRenderer.invoke('records:list', { moduleId, ...options }),
    create: (moduleId, data) => ipcRenderer.invoke('records:create', { moduleId, data }),
    delete: (recordId) => ipcRenderer.invoke('records:delete', recordId),
    getRelated: (recordId) => ipcRenderer.invoke('records:get-related', recordId)
  },

  // Analítica Determinista
  analytics: {
    getFieldStats: (moduleId, fieldKey) => ipcRenderer.invoke('analytics:field-stats', { moduleId, fieldKey }),
    extractMatrix: (moduleId, numericKeys) => ipcRenderer.invoke('analytics:extract-matrix', { moduleId, numericKeys })
  },

  // Gestión de Dispositivos Móviles y Servidor LAN (V2.0.0)
  lan: {
    getStatus: () => ipcRenderer.invoke('lan:get-status'),
    startServer: () => ipcRenderer.invoke('lan:start-server'),
    stopServer: () => ipcRenderer.invoke('lan:stop-server')
  },
  devices: {
    createPairingCode: (options = {}) => ipcRenderer.invoke('devices:create-pairing-code', options),
    list: () => ipcRenderer.invoke('devices:list'),
    reassign: (deviceId, newEmployeeName) => ipcRenderer.invoke('devices:reassign', { deviceId, newEmployeeName }),
    setStatus: (deviceId, status) => ipcRenderer.invoke('devices:set-status', { deviceId, status })
  },
  sync: {
    getOperationsLog: (options = {}) => ipcRenderer.invoke('sync:get-operations-log', options),
    getSalesCrossAnalysis: () => ipcRenderer.invoke('sync:get-sales-cross-analysis'),
    onSyncReceived: (cb) => {
      const handler = (_event, data) => cb(data);
      ipcRenderer.on('lan:sync-received', handler);
      return () => ipcRenderer.removeListener('lan:sync-received', handler);
    }
  },
  movements: {
    list: (options = {}) => ipcRenderer.invoke('movements:list', options),
    record: (movement) => ipcRenderer.invoke('movements:record', movement)
  },
  utils: {
    generateQrSvg: (text, options = {}) => ipcRenderer.invoke('utils:generate-qr-svg', text, options),
    generateQrDataUrl: (text, options = {}) => ipcRenderer.invoke('utils:generate-qr-data-url', text, options)
  },
  backup: {
    exportJson: (clientSettings = {}) => ipcRenderer.invoke('backup:export-json', clientSettings),
    previewJson: () => ipcRenderer.invoke('backup:preview-json'),
    restoreJson: (filePath) => ipcRenderer.invoke('backup:restore-json', filePath)
  },
  windowControls: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized')
  }
});
