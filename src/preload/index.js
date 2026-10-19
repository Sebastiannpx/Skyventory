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
  getSystemInfo: () => ipcRenderer.invoke('app:get-system-info')
});
