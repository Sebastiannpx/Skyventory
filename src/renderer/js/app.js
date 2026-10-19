/**
 * Project Core - Lógica del Renderer (Front-end)
 * Estudio: Nava Lab
 */

document.addEventListener('DOMContentLoaded', async () => {
  const isolationEl = document.getElementById('isolation-status');
  const ipcEl = document.getElementById('ipc-status');
  const platformEl = document.getElementById('platform-status');
  const versionsEl = document.getElementById('versions-detail');
  const footerVersionEl = document.getElementById('footer-version');

  // 1. Verificación de Aislamiento de Contexto
  // Si contextIsolation está activo, window.require o process NO deben existir en window.
  const isIsolated = (typeof window.require === 'undefined') && (typeof window.process === 'undefined');
  if (isIsolated) {
    isolationEl.textContent = 'Activo y Seguro';
    isolationEl.classList.add('active');
  } else {
    isolationEl.textContent = 'ADVERTENCIA: No aislado';
    isolationEl.style.color = 'var(--status-error)';
  }

  // 2. Verificación de Puente Seguro (navaAPI expuesto desde preload)
  if (window.navaAPI && typeof window.navaAPI.getSystemInfo === 'function') {
    try {
      const info = await window.navaAPI.getSystemInfo();
      ipcEl.textContent = 'Enlazado (Bidireccional)';
      ipcEl.classList.add('active');

      platformEl.textContent = `${info.platform} (${info.arch})`;
      versionsEl.textContent = `Electron v${info.electronVersion} | Node v${info.nodeVersion}`;
      footerVersionEl.textContent = `${info.appName} v${info.version}`;
    } catch (err) {
      ipcEl.textContent = 'Error al invocar IPC';
      ipcEl.style.color = 'var(--status-error)';
      console.error('Error al invocar navaAPI:', err);
    }
  } else {
    ipcEl.textContent = 'No disponible';
    ipcEl.style.color = 'var(--status-error)';
  }
});
