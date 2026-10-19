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
  }
});
