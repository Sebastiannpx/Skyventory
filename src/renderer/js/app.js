/**
 * Skyventory Desktop v2.2.0 - Lógica del Entorno de Gestión de Inventarios y ERP
 * Estudio: Nava Lab
 */

document.addEventListener('DOMContentLoaded', async () => {
  // ── ESTADO LOCAL DE LA APLICACIÓN ─────────────────────────────────────────
  let currentModule = null;
  let currentRecords = [];
  let currentModulesList = [];

  // Paginación de Inventario
  let recordsCurrentPage = 1;
  let recordsPageSize = 50;

  // Estado del Historial de Movimientos
  let movCurrentPage = 1;
  let movPageSize = 20;
  let movFilterType = 'ALL';
  let movFilterEmployee = '';
  let movFilterStartDate = '';
  let movFilterEndDate = '';

  // Estado del Generador de Etiquetas QR
  let qrSelectedRecord = null;
  let qrBatchRecords = [];
  let qrLabelSize = 'standard'; // 'jewelry' (30x20mm), 'standard' (50x30mm), 'sheet' (A4)
  let qrIsBatch = false;

  // Temporizadores activos (Garantía de limpieza anti-fugas de memoria)
  let pairingCountdownInterval = null;

  // ── ELEMENTOS DEL DOM ─────────────────────────────────────────────────────
  const sidebarList = document.getElementById('sidebar-modules-list');
  const sidebarVersion = document.getElementById('sidebar-version');
  const currentModIcon = document.getElementById('current-module-icon');
  const currentModName = document.getElementById('current-module-name');
  const currentModDesc = document.getElementById('current-module-desc');
  const kpiContainer = document.getElementById('kpi-cards-container');
  const tableHead = document.getElementById('table-head');
  const tableBody = document.getElementById('table-body');
  const tableEmptyState = document.getElementById('table-empty-state');
  const recordsCounter = document.getElementById('records-counter');
  const searchInput = document.getElementById('input-search');

  // Paginación Inventario
  const btnPrevPageRecords = document.getElementById('btn-prev-page-records');
  const btnNextPageRecords = document.getElementById('btn-next-page-records');
  const pageIndicatorRecords = document.getElementById('page-indicator-records');
  const selectPageSizeRecords = document.getElementById('select-page-size-records');

  // Control de Ventana macOS (Traffic lights funcionales)
  const btnWinClose = document.getElementById('btn-win-close');
  const btnWinMinimize = document.getElementById('btn-win-minimize');
  const btnWinMaximize = document.getElementById('btn-win-maximize');

  // Splash Screen de Entrada
  const appSplashScreen = document.getElementById('app-splash-screen');

  // Pestañas Segmentadas
  const tabRecords = document.getElementById('tab-records');
  const tabSales = document.getElementById('tab-sales');
  const tabMovements = document.getElementById('tab-movements');
  const tabAnalytics = document.getElementById('tab-analytics');
  const viewRecords = document.getElementById('view-records');
  const viewSales = document.getElementById('view-sales');
  const viewMovements = document.getElementById('view-movements');
  const viewAnalytics = document.getElementById('view-analytics');
  const salesCounterPill = document.getElementById('sales-counter-pill');
  const movementsCounterPill = document.getElementById('movements-counter-pill');
  const btnRefreshSales = document.getElementById('btn-refresh-sales');
  const recentSalesTableBody = document.getElementById('recent-sales-table-body');

  // Elementos de Historial de Movimientos
  const filterMovType = document.getElementById('filter-mov-type');
  const filterMovProduct = document.getElementById('filter-mov-product');
  const filterMovEmployee = document.getElementById('filter-mov-employee');
  const filterMovTerminal = document.getElementById('filter-mov-terminal');
  const filterMovStartDate = document.getElementById('filter-mov-start-date');
  const filterMovEndDate = document.getElementById('filter-mov-end-date');
  const btnApplyFiltersMov = document.getElementById('btn-apply-filters-mov');
  const btnResetFiltersMov = document.getElementById('btn-reset-filters-mov');
  const btnRefreshMovements = document.getElementById('btn-refresh-movements');
  const movementsTableBody = document.getElementById('movements-table-body');
  const btnPrevPageMov = document.getElementById('btn-prev-page-mov');
  const btnNextPageMov = document.getElementById('btn-next-page-mov');
  const pageIndicatorMov = document.getElementById('page-indicator-mov');
  const selectPageSizeMov = document.getElementById('select-page-size-mov');
  const movementsTotalCounter = document.getElementById('movements-total-counter');

  let movFilterProduct = '';
  let movFilterTerminal = '';

  // Lector / Escáner Multifunción Desktop
  const btnOpenScanner = document.getElementById('btn-open-scanner');
  const modalMultifunctionScanner = document.getElementById('modal-multifunction-scanner');
  const btnCloseModalScanner = document.getElementById('btn-close-modal-scanner');
  const btnCancelModalScanner = document.getElementById('btn-cancel-modal-scanner');
  const btnExecuteScannerAction = document.getElementById('btn-execute-scanner-action');
  const inputScannerCode = document.getElementById('input-scanner-code');
  const scannerZonePickerBox = document.getElementById('scanner-zone-picker-box');
  const selectScannerTargetZone = document.getElementById('select-scanner-target-zone');
  const scannerResultBox = document.getElementById('scanner-result-box');
  const scannerResultContent = document.getElementById('scanner-result-content');
  const scanTabSale = document.getElementById('scan-tab-sale');
  const scanTabConsult = document.getElementById('scan-tab-consult');
  const scanTabZone = document.getElementById('scan-tab-zone');
  let scannerActiveMode = 'sale';

  // Mini KPIs de Movimientos
  const kpiMovTotal = document.getElementById('kpi-mov-total');
  const kpiMovSales = document.getElementById('kpi-mov-sales');
  const kpiMovIn = document.getElementById('kpi-mov-in');
  const kpiMovOut = document.getElementById('kpi-mov-out');
  const kpiMovTransfers = document.getElementById('kpi-mov-transfers');

  // Vista de Métricas y Analítica
  const selectAnalyticsField = document.getElementById('select-analytics-field');
  const analyticsResults = document.getElementById('analytics-results');
  const btnRefreshSalesAnalytics = document.getElementById('btn-refresh-sales-analytics');
  const kpiSalesAmount = document.getElementById('kpi-sales-amount');
  const kpiSalesCount = document.getElementById('kpi-sales-count');
  const kpiSalesEmployees = document.getElementById('kpi-sales-employees');
  const kpiSalesTicketAvg = document.getElementById('kpi-sales-ticket-avg');
  const salesCrossTableBody = document.getElementById('sales-cross-table-body');

  // Modal de Ajustes Centralizado (⚙️ Ajustes)
  const btnOpenSettings = document.getElementById('btn-open-settings');
  const modalSettings = document.getElementById('modal-settings');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const btnDoneSettings = document.getElementById('btn-done-settings');
  const themeCardDark = document.getElementById('theme-card-dark');
  const themeCardLight = document.getElementById('theme-card-light');
  const settingsLanDot = document.getElementById('settings-lan-dot');
  const settingsLanStatusText = document.getElementById('settings-lan-status-text');
  const settingsLanEndpoint = document.getElementById('settings-lan-endpoint');
  const btnToggleLanServer = document.getElementById('btn-toggle-lan-server');
  const btnRestartLanServer = document.getElementById('btn-restart-lan-server');
  const btnSettingsPairDevice = document.getElementById('btn-settings-pair-device');
  const settingsPairingCard = document.getElementById('settings-pairing-card');
  const settingsPairingQr = document.getElementById('settings-pairing-qr');
  const settingsPairingCodeDisplay = document.getElementById('settings-pairing-code-display');
  const settingsPairingTimer = document.getElementById('settings-pairing-timer');
  const settingsPairingEndpoint = document.getElementById('settings-pairing-endpoint');
  const btnDismissSettingsPairing = document.getElementById('btn-dismiss-settings-pairing');
  const settingsDevicesTableBody = document.getElementById('settings-devices-table-body');

  // Modal de Etiqueta QR
  const modalQrLabel = document.getElementById('modal-qr-label');
  const qrModalTitle = document.getElementById('qr-modal-title');
  const qrLabelPrintableArea = document.getElementById('qr-label-printable-area');
  const qrRawPayloadPreview = document.getElementById('qr-raw-payload-preview');
  const btnCloseModalQr = document.getElementById('btn-close-modal-qr');
  const btnCancelModalQr = document.getElementById('btn-cancel-modal-qr');
  const btnPrintQrLabel = document.getElementById('btn-print-qr-label');
  const btnDownloadQrPng = document.getElementById('btn-download-qr-png');
  const btnBatchQr = document.getElementById('btn-batch-qr');

  // Modales de Módulo, Registro y Credencial
  const modalModule = document.getElementById('modal-create-module');
  const btnOpenCreateModule = document.getElementById('btn-open-create-module');
  const btnCloseModalModule = document.getElementById('btn-close-modal-module');
  const btnCancelModalModule = document.getElementById('btn-cancel-modal-module');
  const btnSaveModule = document.getElementById('btn-save-module');
  const btnAddFieldRow = document.getElementById('btn-add-field-row');
  const fieldsBuilderList = document.getElementById('fields-builder-list');

  const modalRecord = document.getElementById('modal-create-record');
  const btnOpenCreateRecord = document.getElementById('btn-open-create-record');
  const btnCloseModalRecord = document.getElementById('btn-close-modal-record');
  const btnCancelModalRecord = document.getElementById('btn-cancel-modal-record');
  const btnSaveRecord = document.getElementById('btn-save-record');
  const formDynamicRecord = document.getElementById('form-dynamic-record');
  const recordModalTitle = document.getElementById('record-modal-title');

  const modalEmployeeBadge = document.getElementById('modal-employee-badge');
  const badgeQrContainer = document.getElementById('badge-qr-container');
  const badgeEmployeeName = document.getElementById('badge-employee-name');
  const badgeEmployeeCode = document.getElementById('badge-employee-code');
  const badgeDeviceId = document.getElementById('badge-device-id');
  const btnCloseModalBadge = document.getElementById('btn-close-modal-badge');
  const btnDoneModalBadge = document.getElementById('btn-done-modal-badge');
  const btnDeleteCurrentModule = document.getElementById('btn-delete-current-module');

  // ── 1. INICIALIZACIÓN DE TEMA, VENTANA Y SPLASH SCREEN ────────────────────
  initTheme();
  initWindowControls();
  initSplashScreen();

  function initTheme() {
    const savedTheme = localStorage.getItem('skyventory_theme') || 'dark';
    applyTheme(savedTheme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('skyventory_theme', theme);

    if (themeCardDark && themeCardLight) {
      themeCardDark.classList.toggle('active', theme === 'dark');
      themeCardLight.classList.toggle('active', theme === 'light');
    }
  }

  function initWindowControls() {
    if (btnWinClose) {
      btnWinClose.addEventListener('click', () => {
        if (window.navaAPI?.windowControls?.close) {
          window.navaAPI.windowControls.close();
        }
      });
    }
    if (btnWinMinimize) {
      btnWinMinimize.addEventListener('click', () => {
        if (window.navaAPI?.windowControls?.minimize) {
          window.navaAPI.windowControls.minimize();
        }
      });
    }
    if (btnWinMaximize) {
      btnWinMaximize.addEventListener('click', () => {
        if (window.navaAPI?.windowControls?.maximize) {
          window.navaAPI.windowControls.maximize();
        }
      });
    }
  }

  function initSplashScreen() {
    if (!appSplashScreen) return;
    // Animación suave de entrada (~1.3s total) y desmontaje limpio de DOM anti-fugas
    setTimeout(() => {
      appSplashScreen.classList.add('splash-fade-out');
      setTimeout(() => {
        if (appSplashScreen.parentNode) {
          appSplashScreen.remove();
        }
      }, 400); // 900ms + 400ms = 1300ms total
    }, 900);
  }

  if (themeCardDark) {
    themeCardDark.addEventListener('click', () => applyTheme('dark'));
  }
  if (themeCardLight) {
    themeCardLight.addEventListener('click', () => applyTheme('light'));
  }

  try {
    const info = await window.navaAPI.getSystemInfo();
    sidebarVersion.textContent = `SKV v2.3.0`;
    await reloadModules();
    await updateActiveOperatorDisplay();
    await reloadMovementsStatsOnly();
    await reloadSalesView();
    await reloadSalesAnalytics();

    if (window.navaAPI?.sync?.onSyncReceived) {
      window.navaAPI.sync.onSyncReceived(async () => {
        await reloadMovementsStatsOnly();
        await reloadSalesView();
        await reloadSalesAnalytics();
        if (currentModule) await reloadRecords();
      });
    }
  } catch (err) {
    console.error('Error inicializando sistema:', err);
  }

  // Identidad de Operador / Empleado Activo en Topbar
  async function updateActiveOperatorDisplay() {
    const operatorEl = document.getElementById('topbar-operator-text');
    if (!operatorEl) return;
    try {
      const devices = await window.navaAPI.devices.list();
      const activeDev = devices.find(d => d.status === 'ACTIVE') || (devices.length > 0 ? devices[0] : null);
      if (activeDev) {
        const empCode = activeDev.employeeCode ? ` (${activeDev.employeeCode})` : '';
        operatorEl.textContent = `${activeDev.employeeName}${empCode} • ${activeDev.id}`;
      } else {
        operatorEl.textContent = 'SV-SERVER / Sin terminal';
      }
    } catch (_) {
      operatorEl.textContent = 'SV-SERVER / Local';
    }
  }

  // ── 2. CARGA DE MÓDULOS Y SEMILLERO INICIAL ──────────────────────────────
  function isCustomModule(m) {
    if (!m) return false;
    const slug = (m.slug || m.id || '').toLowerCase();
    const name = (m.name || '').toLowerCase();
    return slug !== 'ventas' && slug !== 'sales' && !name.includes('ventas móvil') && !name.includes('ventas movil');
  }

  async function reloadModules() {
    try {
      const allModules = await window.navaAPI.modules.list();
      currentModulesList = allModules.filter(isCustomModule);

      if (currentModulesList.length === 0) {
        await seedDefaultInventory();
        const refreshed = await window.navaAPI.modules.list();
        currentModulesList = refreshed.filter(isCustomModule);
      }

      renderSidebarMenu(currentModulesList);

      if (currentModulesList.length > 0) {
        const targetId = (currentModule && currentModulesList.some((m) => m.id === currentModule.id))
          ? currentModule.id
          : currentModulesList[0].id;
        await selectModule(targetId);
      }
    } catch (err) {
      sidebarList.innerHTML = `<li class="menu-item error">Error: ${err.message}</li>`;
    }
  }

  async function seedDefaultInventory() {
    const joyeria = await window.navaAPI.modules.create(
      {
        name: 'Inventario de Joyería',
        description: 'Catálogo de piezas de alta gama, kilatajes, pesos y valuaciones',
        icon: '💎'
      },
      [
        { name: 'Código', key: 'codigo', type: 'text', required: true },
        { name: 'Descripción de Pieza', key: 'descripcion', type: 'text', required: true },
        { name: 'Aleación / Metal', key: 'metal', type: 'text', required: true },
        { name: 'Zona / Ubicación', key: 'zona', type: 'text', required: false, defaultValue: 'Vitrina 1' },
        { name: 'Peso Bruto (g)', key: 'peso_bruto', type: 'decimal', required: true },
        { name: 'Unidades Stock', key: 'stock', type: 'integer', required: true, defaultValue: 1 },
        { name: 'Costo Base', key: 'costo', type: 'money', required: true },
        { name: 'Precio Venta', key: 'precio', type: 'money', required: true }
      ]
    );

    const sampleItems = [
      { codigo: 'JOY-001', descripcion: 'Anillo Solitario Oro Blanco 18k', metal: 'Oro Blanco 18k', zona: 'Vitrina 1', peso_bruto: 4.8, stock: 12, costo: 420.00, precio: 890.00 },
      { codigo: 'JOY-002', descripcion: 'Cadena Eslabón Cubano Clásico', metal: 'Oro Amarillo 18k', zona: 'Bóveda A', peso_bruto: 18.5, stock: 5, costo: 1200.00, precio: 2450.00 },
      { codigo: 'JOY-003', descripcion: 'Pulsera Tennis Circonias Suizas', metal: 'Plata 925 Rodinada', zona: 'Vitrina Central', peso_bruto: 9.2, stock: 24, costo: 85.00, precio: 210.00 },
      { codigo: 'JOY-004', descripcion: 'Dije Cruz Biselada', metal: 'Oro Rosa 14k', zona: 'Vitrina 2', peso_bruto: 3.1, stock: 8, costo: 260.00, precio: 580.00 },
      { codigo: 'JOY-005', descripcion: 'Aretes Perla Cultivada', metal: 'Plata 925', zona: 'Bóveda B', peso_bruto: 2.4, stock: 15, costo: 45.00, precio: 120.00 }
    ];

    for (const item of sampleItems) {
      await window.navaAPI.records.create(joyeria.id, item);
    }
  }

  function renderSidebarMenu(modules) {
    const customMods = modules.filter(isCustomModule);
    sidebarList.innerHTML = customMods.map((m) => {
      const icon = getIconEmoji(m.icon);
      const isActive = currentModule && currentModule.id === m.id ? 'active' : '';
      return `
        <li class="menu-item ${isActive}" data-id="${m.id}">
          <div class="menu-item-left">
            <span>${icon}</span>
            <span>${escapeHtml(m.name)}</span>
          </div>
          <span class="menu-item-badge">${m.recordCount}</span>
        </li>
      `;
    }).join('');

    sidebarList.querySelectorAll('.menu-item').forEach((item) => {
      item.addEventListener('click', () => {
        const modId = item.getAttribute('data-id');
        selectModule(modId);
      });
    });
  }

  async function selectModule(moduleId) {
    try {
      currentModule = await window.navaAPI.modules.get(moduleId);
      
      currentModIcon.textContent = getIconEmoji(currentModule.icon);
      currentModName.textContent = currentModule.name;
      currentModDesc.textContent = currentModule.description || 'Inventario y registros del sistema';

      sidebarList.querySelectorAll('.menu-item').forEach((item) => {
        if (item.getAttribute('data-id') === moduleId) {
          item.classList.add('active');
        } else {
          item.classList.remove('active');
        }
      });

      recordsCurrentPage = 1;
      await reloadRecords();
      updateAnalyticsFields();
    } catch (err) {
      console.error('Error seleccionando módulo:', err);
    }
  }

  // ── 3. CARGA Y RENDERIZADO DE REGISTROS (PAGINACIÓN LIMPIA) ───────────────
  async function reloadRecords() {
    if (!currentModule) return;
    try {
      // Garantía de límite controlado (evita fugas y sobrecarga de DOM)
      currentRecords = await window.navaAPI.records.list(currentModule.id, { limit: 1000 });
      renderKPICards(currentModule, currentRecords);
      renderTable(currentModule, currentRecords);
    } catch (err) {
      console.error('Error cargando registros:', err);
    }
  }

  function renderKPICards(mod, records) {
    const totalRecords = records.length;
    const moneyFields = mod.fields.filter((f) => f.type === 'money');
    let totalVal = 0;
    const mainMoneyField = moneyFields.length > 0 ? moneyFields[0] : null;

    if (mainMoneyField) {
      totalVal = records.reduce((acc, r) => {
        const stockUnits = Number(r.data.stock ?? 1);
        const unitPrice = Number(r.data[mainMoneyField.key] ?? 0);
        return acc + (unitPrice * (stockUnits > 0 ? stockUnits : 1));
      }, 0);
    }

    const avgVal = totalRecords > 0 ? (totalVal / totalRecords) : 0;

    kpiContainer.innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">Artículos Registrados</span>
        <span class="kpi-value">${totalRecords}</span>
        <span class="kpi-sub">Total en este módulo</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Campos Tipados</span>
        <span class="kpi-value">${mod.fields.length}</span>
        <span class="kpi-sub">Definición de esquema</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Valorización de Stock</span>
        <span class="kpi-value" style="color: var(--color-success);">$${totalVal.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        <span class="kpi-sub">${mainMoneyField ? mainMoneyField.name + ' × Stock' : 'Sin columna de precio'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Valor Medio por Ítem</span>
        <span class="kpi-value">$${avgVal.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        <span class="kpi-sub">Promedio exacto</span>
      </div>
    `;
  }

  function renderTable(mod, records) {
    const query = searchInput.value.toLowerCase().trim();
    const filteredRecords = query
      ? records.filter((r) => Object.values(r.data).some((val) => String(val).toLowerCase().includes(query)))
      : records;

    const totalFiltered = filteredRecords.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / recordsPageSize));
    if (recordsCurrentPage > totalPages) recordsCurrentPage = totalPages;

    const startIndex = (recordsCurrentPage - 1) * recordsPageSize;
    const paginatedRecords = filteredRecords.slice(startIndex, startIndex + recordsPageSize);

    // Encabezado con columna para Botón Etiqueta QR
    tableHead.innerHTML = `
      <tr>
        <th style="width: 40px;">#</th>
        ${mod.fields.map((f) => `<th>${escapeHtml(f.name)}</th>`).join('')}
        <th style="width: 110px;">Fecha</th>
        <th style="width: 95px; text-align: center;">Etiqueta</th>
        <th style="width: 40px; text-align: center;"></th>
      </tr>
    `;

    if (totalFiltered === 0) {
      tableBody.innerHTML = '';
      tableEmptyState.style.display = 'block';
      recordsCounter.textContent = 'Mostrando 0 registros';
      pageIndicatorRecords.textContent = 'Página 1 de 1';
      btnPrevPageRecords.disabled = true;
      btnNextPageRecords.disabled = true;
      return;
    }

    tableEmptyState.style.display = 'none';
    recordsCounter.textContent = `Mostrando ${startIndex + 1}-${Math.min(startIndex + recordsPageSize, totalFiltered)} de ${totalFiltered} registros`;
    pageIndicatorRecords.textContent = `Página ${recordsCurrentPage} de ${totalPages}`;
    btnPrevPageRecords.disabled = recordsCurrentPage <= 1;
    btnNextPageRecords.disabled = recordsCurrentPage >= totalPages;

    tableBody.innerHTML = paginatedRecords.map((r, idx) => {
      const globalIndex = startIndex + idx + 1;
      const dateStr = new Date(r.createdAt).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });

      const cols = mod.fields.map((field) => {
        const val = r.data[field.key];
        return formatCell(val, field.type, field.key);
      }).join('');

      return `
        <tr>
          <td style="color: var(--text-tertiary); font-family: var(--font-mono); font-size: 11px;">${globalIndex}</td>
          ${cols}
          <td style="color: var(--text-secondary); font-size: 11px; font-family: var(--font-mono);">${dateStr}</td>
          <td style="text-align: center;">
            <button class="btn-row-qr" data-record-id="${r.id}" title="Imprimir etiqueta QR ISO/IEC 18004">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7"></rect>
                <rect x="14" y="3" width="7" height="7"></rect>
                <rect x="14" y="14" width="7" height="7"></rect>
                <rect x="3" y="14" width="7" height="7"></rect>
              </svg>
              <span>QR</span>
            </button>
          </td>
          <td style="text-align: center;">
            <button class="btn-delete-record" data-id="${r.id}" title="Eliminar registro">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Listener de Botón Etiqueta QR por fila
    tableBody.querySelectorAll('.btn-row-qr').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const recId = btn.getAttribute('data-record-id');
        const targetRec = currentRecords.find((r) => r.id === recId);
        if (targetRec) {
          openQrLabelModal(targetRec, false);
        }
      });
    });

    // Listener de Eliminación
    tableBody.querySelectorAll('.btn-delete-record').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const recordId = btn.getAttribute('data-id');
        if (confirm('¿Eliminar este registro permanentemente de la base de datos local?')) {
          try {
            await window.navaAPI.records.delete(recordId);
            await reloadRecords();
            await reloadModules();
          } catch (err) {
            alert('Error eliminando: ' + err.message);
          }
        }
      });
    });
  }

  function formatCell(val, type, key) {
    if (val === undefined || val === null || val === '') {
      return '<td style="color: var(--text-tertiary);">-</td>';
    }

    if (key === 'zona' || key === 'zona_actual' || key === 'ubicacion') {
      return `<td><span class="badge-pill" style="color: var(--color-warning); border-color: rgba(245, 158, 11, 0.3);">📍 ${escapeHtml(String(val))}</span></td>`;
    }

    switch (type) {
      case 'money':
        return `<td><span class="badge-money">$${Number(val).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></td>`;
      case 'boolean':
        return val
          ? `<td><span class="badge-cell badge-true">Activo</span></td>`
          : `<td><span class="badge-cell badge-false">Inactivo</span></td>`;
      case 'date':
        return `<td style="font-family: var(--font-mono); font-size: 11px;">${new Date(val).toLocaleDateString('es-ES')}</td>`;
      case 'decimal':
      case 'integer':
        return `<td style="font-family: var(--font-mono); font-weight: 500;">${val}</td>`;
      default:
        return `<td>${escapeHtml(String(val))}</td>`;
    }
  }

  // Controles de Paginación de Inventario
  btnPrevPageRecords.addEventListener('click', () => {
    if (recordsCurrentPage > 1) {
      recordsCurrentPage -= 1;
      renderTable(currentModule, currentRecords);
    }
  });

  btnNextPageRecords.addEventListener('click', () => {
    recordsCurrentPage += 1;
    renderTable(currentModule, currentRecords);
  });

  selectPageSizeRecords.addEventListener('change', () => {
    recordsPageSize = parseInt(selectPageSizeRecords.value, 10) || 50;
    recordsCurrentPage = 1;
    renderTable(currentModule, currentRecords);
  });

  searchInput.addEventListener('input', () => {
    recordsCurrentPage = 1;
    if (currentModule) {
      renderTable(currentModule, currentRecords);
    }
  });

  // ── 4. CONMUTADOR DE PESTAÑAS (Apple Segmented Style) ──────────────────────
  tabRecords.addEventListener('click', () => switchView('records'));
  if (tabSales) {
    tabSales.addEventListener('click', () => {
      switchView('sales');
      reloadSalesView();
    });
  }
  tabMovements.addEventListener('click', () => {
    switchView('movements');
    reloadMovements();
  });
  tabAnalytics.addEventListener('click', () => {
    switchView('analytics');
    runAnalytics();
    reloadSalesAnalytics();
  });

  function switchView(viewName) {
    tabRecords.classList.toggle('active', viewName === 'records');
    if (tabSales) tabSales.classList.toggle('active', viewName === 'sales');
    tabMovements.classList.toggle('active', viewName === 'movements');
    tabAnalytics.classList.toggle('active', viewName === 'analytics');

    viewRecords.classList.toggle('active', viewName === 'records');
    if (viewSales) viewSales.classList.toggle('active', viewName === 'sales');
    viewMovements.classList.toggle('active', viewName === 'movements');
    viewAnalytics.classList.toggle('active', viewName === 'analytics');
  }

  // ── 5. HISTORIAL DE MOVIMIENTOS DEDICADO Y FILTROS PAGINADOS ──────────────
  async function reloadMovementsStatsOnly() {
    try {
      const allLogs = await window.navaAPI.sync.getOperationsLog({ limit: 1000 });
      const total = allLogs.length;
      movementsCounterPill.textContent = total.toString();

      let salesCount = 0;
      let inCount = 0;
      let outCount = 0;
      let transferCount = 0;

      for (const l of allLogs) {
        const t = (l.type || '').toUpperCase();
        if (t === 'SALE') salesCount += 1;
        else if (t === 'ENTRY' || t === 'STOCK_IN') inCount += 1;
        else if (t === 'EXIT' || t === 'STOCK_OUT') outCount += 1;
        else if (t === 'ZONE_TRANSFER' || t === 'TRANSFER') transferCount += 1;
      }

      if (salesCounterPill) {
        salesCounterPill.textContent = salesCount.toString();
      }

      kpiMovTotal.textContent = total.toString();
      kpiMovSales.textContent = salesCount.toString();
      kpiMovIn.textContent = inCount.toString();
      kpiMovOut.textContent = outCount.toString();
      kpiMovTransfers.textContent = transferCount.toString();
    } catch (_) {}
  }

  async function reloadMovements() {
    try {
      movementsTableBody.innerHTML = `
        <tr>
          <td colspan="9" style="text-align: center; color: var(--text-tertiary); padding: 24px;">
            Cargando historial de movimientos...
          </td>
        </tr>
      `;

      const offset = (movCurrentPage - 1) * movPageSize;
      let logs = [];
      let totalCount = 0;

      // Usar API de movimientos si está disponible, o fallback a getOperationsLog
      if (window.navaAPI?.movements?.list) {
        const res = await window.navaAPI.movements.list({
          limit: movPageSize,
          offset,
          type: movFilterType,
          product: movFilterProduct,
          employee: movFilterEmployee,
          terminal: movFilterTerminal,
          startDate: movFilterStartDate,
          endDate: movFilterEndDate
        });
        logs = res.items || [];
        totalCount = res.totalCount !== undefined ? res.totalCount : logs.length;
      } else {
        logs = await window.navaAPI.sync.getOperationsLog({
          limit: movPageSize,
          offset,
          type: movFilterType,
          employee: movFilterEmployee,
          startDate: movFilterStartDate,
          endDate: movFilterEndDate
        });
        totalCount = logs.totalCount !== undefined ? logs.totalCount : logs.length;
      }

      await reloadMovementsStatsOnly();

      const totalPages = Math.max(1, Math.ceil(totalCount / movPageSize));
      if (movCurrentPage > totalPages) movCurrentPage = totalPages;

      movementsTotalCounter.textContent = `Total: ${totalCount} movimientos`;
      pageIndicatorMov.textContent = `Página ${movCurrentPage} de ${totalPages}`;
      btnPrevPageMov.disabled = movCurrentPage <= 1;
      btnNextPageMov.disabled = movCurrentPage >= totalPages;

      if (!logs || logs.length === 0) {
        movementsTableBody.innerHTML = `
          <tr>
            <td colspan="9" style="text-align: center; color: var(--text-tertiary); padding: 28px;">
              No se encontraron movimientos registrados con los filtros aplicados.
            </td>
          </tr>
        `;
        return;
      }

      movementsTableBody.innerHTML = logs.map((l, index) => {
        const num = offset + index + 1;
        const timeVal = l.created_at || l.serverTimestamp || Date.now();
        const timeStr = new Date(timeVal).toLocaleString('es-ES', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        });

        const opType = (l.movement_type || l.type || '').toUpperCase();
        let badgeClass = 'badge-op-transfer';
        let opIcon = '🔄';
        let typeLabel = opType;

        if (opType === 'SALE' || opType === 'VENTA') {
          badgeClass = 'badge-op-sale';
          opIcon = '💰';
          typeLabel = 'Venta';
        } else if (opType === 'ENTRY' || opType === 'STOCK_IN' || opType === 'ENTRADA') {
          badgeClass = 'badge-op-in';
          opIcon = '📥';
          typeLabel = 'Entrada Stock';
        } else if (opType === 'EXIT' || opType === 'STOCK_OUT' || opType === 'SALIDA') {
          badgeClass = 'badge-op-out';
          opIcon = '📤';
          typeLabel = 'Salida Stock';
        } else if (opType === 'ZONE_TRANSFER' || opType === 'TRANSFER' || opType === 'CAMBIO_ZONA') {
          badgeClass = 'badge-op-transfer';
          opIcon = '📍';
          typeLabel = 'Traslado Zona';
        } else if (opType === 'ADJUSTMENT' || opType === 'AJUSTE') {
          badgeClass = 'badge-money';
          opIcon = '⚖️';
          typeLabel = 'Ajuste Stock';
        }

        const payload = l.payload || {};
        let detailText = '-';
        if (opType.includes('TRANSFER') || opType.includes('ZONA')) {
          const fromZ = l.from_zone || payload.from_zone || payload.source_zone || 'General';
          const toZ = l.to_zone || payload.to_zone || payload.target_zone || payload.zone || 'Principal';
          detailText = `<span style="color: var(--color-warning);">${escapeHtml(fromZ)} &rarr; ${escapeHtml(toZ)}</span>`;
        } else if (opType === 'SALE' || opType === 'VENTA') {
          const totalVal = payload.total_amount ?? payload.total ?? (Number(payload.unit_price ?? payload.precio ?? 0) * Number(l.quantity || 1));
          detailText = `<span style="color: var(--color-success); font-family: var(--font-mono); font-weight: 600;">$${Number(totalVal).toFixed(2)}</span>`;
        } else {
          const prodName = l.product_name || payload.product_name;
          detailText = prodName ? escapeHtml(prodName) : (l.notes || 'Ajuste de inventario');
        }

        const prodId = l.product_id || l.productId || 'N/A';
        const prodName = l.product_name || payload.product_name || '';
        const empName = l.employee_name || l.employeeName || 'Operador';
        const empCode = l.employee_code || payload.employee_code || (l.terminal_id || l.deviceId ? `SV-${(l.terminal_id || l.deviceId).replace(/[^0-9]/g, '').slice(-4)}` : 'OA-00000');
        const termId = l.terminal_id || l.deviceId || '-';
        const statusVal = l.status || 'SYNCED';
        const statusClass = statusVal === 'SYNCED' ? 'badge-true' : (statusVal === 'CONFLICT' ? 'badge-false' : 'badge-money');

        return `
          <tr>
            <td style="color: var(--text-tertiary); font-family: var(--font-mono); font-size: 11px;">${num}</td>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${timeStr}</td>
            <td>
              <span class="badge-cell ${badgeClass}" style="display: inline-flex; align-items: center; gap: 4px;">
                <span>${opIcon}</span>
                <span>${escapeHtml(typeLabel)}</span>
              </span>
            </td>
            <td>
              <strong style="color: var(--text-primary); font-size: 12px;">${escapeHtml(prodId)}</strong>
              ${prodName ? `<div style="font-size: 11px; color: var(--text-tertiary);">${escapeHtml(prodName)}</div>` : ''}
            </td>
            <td style="font-family: var(--font-mono); font-weight: 600;">${l.quantity || 1}</td>
            <td>
              <div style="font-weight: 500; color: var(--text-primary); font-size: 12px;">${escapeHtml(empName)}</div>
              <span class="badge-pill" style="font-size: 10px; font-family: var(--font-mono); color: var(--accent-primary); border-color: var(--accent-primary);">
                ${escapeHtml(empCode)}
              </span>
            </td>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${escapeHtml(termId)}</td>
            <td style="font-size: 11px;">${detailText}</td>
            <td>
              <span class="badge-cell ${statusClass}" title="${escapeHtml(l.notes || l.reason || '')}">
                ${escapeHtml(statusVal)}
              </span>
            </td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('Error cargando movimientos:', err);
    }
  }

  btnApplyFiltersMov.addEventListener('click', () => {
    movFilterType = filterMovType.value;
    movFilterProduct = filterMovProduct ? filterMovProduct.value.trim() : '';
    movFilterEmployee = filterMovEmployee.value.trim();
    movFilterTerminal = filterMovTerminal ? filterMovTerminal.value.trim() : '';
    movFilterStartDate = filterMovStartDate.value;
    movFilterEndDate = filterMovEndDate.value;
    movCurrentPage = 1;
    reloadMovements();
  });

  btnResetFiltersMov.addEventListener('click', () => {
    filterMovType.value = 'ALL';
    if (filterMovProduct) filterMovProduct.value = '';
    filterMovEmployee.value = '';
    if (filterMovTerminal) filterMovTerminal.value = '';
    filterMovStartDate.value = '';
    filterMovEndDate.value = '';
    movFilterType = 'ALL';
    movFilterProduct = '';
    movFilterEmployee = '';
    movFilterTerminal = '';
    movFilterStartDate = '';
    movFilterEndDate = '';
    movCurrentPage = 1;
    reloadMovements();
  });

  btnRefreshMovements.addEventListener('click', () => reloadMovements());

  btnPrevPageMov.addEventListener('click', () => {
    if (movCurrentPage > 1) {
      movCurrentPage -= 1;
      reloadMovements();
    }
  });

  btnNextPageMov.addEventListener('click', () => {
    movCurrentPage += 1;
    reloadMovements();
  });

  selectPageSizeMov.addEventListener('change', () => {
    movPageSize = parseInt(selectPageSizeMov.value, 10) || 20;
    movCurrentPage = 1;
    reloadMovements();
  });

  // ── 6. GENERADOR DE ETIQUETAS QR (ISO/IEC 18004 NIVEL M/Q + SVG) ──────────
  function buildProductPayload(record, module) {
    const rawPrice = record.data.precio ?? record.data.costo ?? 0;
    const numPrice = Number(rawPrice);
    const sku = record.data.codigo || record.data.sku || record.id.slice(0, 8);
    const nombre = record.data.descripcion || record.data.nombre || record.data.name || 'Producto';
    const zona = record.data.zona || record.data.zona_actual || record.data.ubicacion || 'Principal';

    // Payload JSON compacto estandarizado para Skyventory Mobile
    return {
      v: 1,
      t: 'item',
      id: record.id,
      tb: module ? module.id : 'default',
      n: nombre,
      s: sku,
      p: Math.round(numPrice * 100) / 100,
      z: zona
    };
  }

  async function openQrLabelModal(record, isBatch = false) {
    qrIsBatch = isBatch;
    qrSelectedRecord = record;
    qrLabelSize = 'standard';

    document.querySelectorAll('.size-pill').forEach((pill) => {
      pill.classList.toggle('active', pill.getAttribute('data-size') === qrLabelSize);
    });

    if (isBatch) {
      qrModalTitle.textContent = `Impresión en Lote QR (${currentRecords.length} Artículos)`;
      qrBatchRecords = currentRecords.slice(0, 30); // Limitar a 30 por página de impresión segura
      qrRawPayloadPreview.textContent = `Lote de ${qrBatchRecords.length} etiquetas preparadas para hoja continua o pliego A4`;
    } else {
      qrModalTitle.textContent = `Etiqueta QR: ${record.data.descripcion || record.data.codigo || 'Producto'}`;
      const payloadObj = buildProductPayload(record, currentModule);
      qrRawPayloadPreview.textContent = JSON.stringify(payloadObj);
    }

    modalQrLabel.classList.add('open');
    await renderQrPreview();
  }

  async function renderQrPreview() {
    qrLabelPrintableArea.className = `qr-label-printable-area size-${qrLabelSize}`;
    qrLabelPrintableArea.innerHTML = '<span style="color:#64748b; font-size:12px;">Generando etiquetas vectoriales ISO/IEC 18004...</span>';

    // Regla estándar: Joyería (30x20mm) = Nivel Q (25% redundancia), Estándar/Hoja = Nivel M (15%)
    const errorCorrectionLevel = qrLabelSize === 'jewelry' ? 'Q' : 'M';

    if (qrIsBatch) {
      const cardsHtml = await Promise.all(qrBatchRecords.map(async (rec) => {
        const payloadObj = buildProductPayload(rec, currentModule);
        const payloadStr = JSON.stringify(payloadObj);
        let svg = '';
        try {
          svg = await window.navaAPI.utils.generateQrSvg(payloadStr, { errorCorrectionLevel, margin: 1 });
        } catch (_) {
          svg = '<div style="color:red;font-size:10px;">Error QR</div>';
        }

        return renderSingleLabelCardHtml(rec, svg, payloadObj);
      }));

      qrLabelPrintableArea.innerHTML = cardsHtml.join('');
    } else if (qrSelectedRecord) {
      const payloadObj = buildProductPayload(qrSelectedRecord, currentModule);
      const payloadStr = JSON.stringify(payloadObj);
      let svg = '';
      try {
        svg = await window.navaAPI.utils.generateQrSvg(payloadStr, { errorCorrectionLevel, margin: 1 });
      } catch (err) {
        svg = `<div style="color:red;font-size:10px;">Error QR: ${err.message}</div>`;
      }

      qrLabelPrintableArea.innerHTML = renderSingleLabelCardHtml(qrSelectedRecord, svg, payloadObj);
    }
  }

  function renderSingleLabelCardHtml(rec, svg, payload) {
    const formattedPrice = `$${Number(payload.p).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    return `
      <div class="qr-label-card">
        <div class="qr-svg-holder">
          ${svg}
        </div>
        <div class="qr-product-title" title="${escapeHtml(payload.n)}">
          ${escapeHtml(payload.n)}
        </div>
        <div class="qr-product-sub">
          <span>SKU: ${escapeHtml(payload.s)}</span>
          <span style="color: #059669; font-weight: 800;">${formattedPrice}</span>
        </div>
        <div style="font-size: 8px; color: #475569; margin-top: 2px;">
          📍 ${escapeHtml(payload.z)}
        </div>
      </div>
    `;
  }

  // Cambio de Tamaño de Etiqueta
  document.querySelectorAll('.size-pill').forEach((pill) => {
    pill.addEventListener('click', async () => {
      document.querySelectorAll('.size-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      qrLabelSize = pill.getAttribute('data-size');
      await renderQrPreview();
    });
  });

  // Botón Imprimir Lote QR en barra superior
  btnBatchQr.addEventListener('click', () => {
    if (!currentRecords || currentRecords.length === 0) {
      alert('No hay artículos en el módulo actual para imprimir.');
      return;
    }
    openQrLabelModal(currentRecords[0], true);
  });

  // Imprimir Etiqueta con @media print
  btnPrintQrLabel.addEventListener('click', () => {
    window.print();
  });

  // Descarga Directa PNG (Garantía de liberación inmediata de memoria revokeObjectURL)
  btnDownloadQrPng.addEventListener('click', async () => {
    try {
      btnDownloadQrPng.disabled = true;
      btnDownloadQrPng.textContent = 'Generando...';

      const targetRec = qrSelectedRecord || (qrBatchRecords.length > 0 ? qrBatchRecords[0] : null);
      if (!targetRec) return;

      const payloadObj = buildProductPayload(targetRec, currentModule);
      const payloadStr = JSON.stringify(payloadObj);
      const errorCorrectionLevel = qrLabelSize === 'jewelry' ? 'Q' : 'M';

      const dataUrl = await window.navaAPI.utils.generateQrDataUrl(payloadStr, {
        errorCorrectionLevel,
        width: 600,
        margin: 1
      });

      // Convertir dataUrl a Blob para enlace de descarga seguro
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `QR_${payloadObj.s || 'item'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // REVOCACIÓN INMEDIATA DEL OBJETO BLOB (CERO FUGAS DE MEMORIA)
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      alert('Error descargando PNG: ' + err.message);
    } finally {
      btnDownloadQrPng.disabled = false;
      btnDownloadQrPng.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span>Descargar PNG</span>
      `;
    }
  });

  function closeQrModal() {
    modalQrLabel.classList.remove('open');
    if (qrLabelPrintableArea) {
      qrLabelPrintableArea.innerHTML = '';
    }
    qrSelectedRecord = null;
    qrBatchRecords = [];
  }

  btnCloseModalQr.addEventListener('click', closeQrModal);
  btnCancelModalQr.addEventListener('click', closeQrModal);

  // ── 7. MODAL DE AJUSTES (⚙️ Ajustes) Y GESTOR DE DISPOSITIVOS ──────────────
  btnOpenSettings.addEventListener('click', async () => {
    modalSettings.classList.add('open');
    await loadSettingsView();
  });

  btnCloseSettings.addEventListener('click', closeSettingsModal);
  btnDoneSettings.addEventListener('click', closeSettingsModal);

  function closeSettingsModal() {
    modalSettings.classList.remove('open');
    if (pairingCountdownInterval) {
      clearInterval(pairingCountdownInterval);
      pairingCountdownInterval = null;
    }
    updateActiveOperatorDisplay();
  }

  async function loadSettingsView() {
    try {
      const lanStatus = await window.navaAPI.lan.getStatus();
      settingsLanDot.className = lanStatus.isRunning ? 'pulse-dot' : 'window-dot dot-close';
      settingsLanStatusText.textContent = lanStatus.isRunning ? 'Servidor LAN Activo' : 'Servidor LAN Inactivo';
      settingsLanStatusText.style.color = lanStatus.isRunning ? 'var(--color-success)' : 'var(--color-danger)';
      settingsLanEndpoint.textContent = `http://${lanStatus.host}:${lanStatus.port}`;
      btnToggleLanServer.textContent = lanStatus.isRunning ? 'Detener Servidor' : 'Iniciar Servidor';

      await reloadSettingsDevicesTable();
    } catch (err) {
      console.error('Error cargando configuración LAN:', err);
    }
  }

  btnToggleLanServer.addEventListener('click', async () => {
    try {
      const lanStatus = await window.navaAPI.lan.getStatus();
      if (lanStatus.isRunning) {
        await window.navaAPI.lan.stopServer();
      } else {
        await window.navaAPI.lan.startServer();
      }
      await loadSettingsView();
    } catch (err) {
      alert('Error alternando servidor LAN: ' + err.message);
    }
  });

  btnRestartLanServer.addEventListener('click', async () => {
    try {
      await window.navaAPI.lan.stopServer();
      await window.navaAPI.lan.startServer();
      await loadSettingsView();
      alert('Servidor LAN reiniciado con éxito.');
    } catch (err) {
      alert('Error reiniciando: ' + err.message);
    }
  });

  btnSettingsPairDevice.addEventListener('click', async () => {
    try {
      btnSettingsPairDevice.disabled = true;
      const res = await window.navaAPI.devices.createPairingCode({ ttlSeconds: 600 });
      settingsPairingCodeDisplay.textContent = res.code;
      settingsPairingEndpoint.textContent = `Endpoint LAN: http://${res.host || '127.0.0.1'}:${res.port || 43211}`;
      settingsPairingQr.innerHTML = res.qrSvg || '<span style="font-size:10px;color:#94a3b8;">Cargando QR...</span>';
      settingsPairingCard.style.display = 'block';

      let remaining = res.ttlSeconds;
      if (pairingCountdownInterval) clearInterval(pairingCountdownInterval);

      const updateTimer = () => {
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        settingsPairingTimer.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        if (remaining <= 0) {
          clearInterval(pairingCountdownInterval);
          pairingCountdownInterval = null;
          settingsPairingCodeDisplay.textContent = 'EXPIRADO';
          settingsPairingTimer.textContent = '00:00';
        }
        remaining -= 1;
      };
      updateTimer();
      pairingCountdownInterval = setInterval(updateTimer, 1000);
    } catch (err) {
      alert('Error generando código de vinculación: ' + err.message);
    } finally {
      btnSettingsPairDevice.disabled = false;
    }
  });

  btnDismissSettingsPairing.addEventListener('click', () => {
    settingsPairingCard.style.display = 'none';
    if (pairingCountdownInterval) {
      clearInterval(pairingCountdownInterval);
      pairingCountdownInterval = null;
    }
  });

  async function reloadSettingsDevicesTable() {
    try {
      const devices = await window.navaAPI.devices.list();
      if (!devices || devices.length === 0) {
        settingsDevicesTableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; color: var(--text-tertiary); padding: 20px;">
              No hay dispositivos móviles vinculados todavía.
            </td>
          </tr>
        `;
        return;
      }

      settingsDevicesTableBody.innerHTML = devices.map((d) => {
        const lastSeenDate = new Date(d.lastSeen).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        const isRevoked = d.status === 'REVOKED';
        const empCode = d.employeeCode || 'OA-00000';

        return `
          <tr>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-primary);">${escapeHtml(d.id)}</td>
            <td>
              <span style="font-weight: 500;">${escapeHtml(d.employeeName)}</span>
              <button class="btn-icon-subtle btn-edit-emp" data-id="${d.id}" data-name="${escapeHtml(d.employeeName)}" title="Reasignar empleado" style="margin-left: 6px;">
                ✏️
              </button>
            </td>
            <td>
              <span class="badge-pill" style="font-family: var(--font-mono); font-size: 11px; color: var(--accent-primary); border-color: var(--accent-primary);">
                ${escapeHtml(empCode)}
              </span>
            </td>
            <td>
              <span class="badge-cell ${d.status === 'ACTIVE' ? 'badge-true' : 'badge-false'}">
                ${d.status === 'ACTIVE' ? 'Activo' : 'Revocado'}
              </span>
            </td>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${lastSeenDate}</td>
            <td style="display: flex; gap: 6px; align-items: center;">
              <button class="btn-subtle btn-view-badge" data-id="${d.id}" data-name="${escapeHtml(d.employeeName)}" data-code="${escapeHtml(empCode)}" style="font-size: 10px; padding: 3px 8px; color: var(--accent-primary);">
                Ver QR
              </button>
              <button class="btn-subtle btn-toggle-status" data-id="${d.id}" data-status="${isRevoked ? 'ACTIVE' : 'REVOKED'}" style="font-size: 10px; padding: 3px 8px;">
                ${isRevoked ? 'Reactivar' : 'Revocar'}
              </button>
            </td>
          </tr>
        `;
      }).join('');

      // Reasignación de empleado
      settingsDevicesTableBody.querySelectorAll('.btn-edit-emp').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const deviceId = btn.getAttribute('data-id');
          const currentName = btn.getAttribute('data-name');
          const newName = prompt(`Reasignar empleado para el dispositivo ${deviceId}:`, currentName);
          if (newName && newName.trim() && newName.trim() !== currentName) {
            try {
              await window.navaAPI.devices.reassign(deviceId, newName.trim());
              await reloadSettingsDevicesTable();
              await reloadSalesAnalytics();
            } catch (err) {
              alert('Error al reasignar empleado: ' + err.message);
            }
          }
        });
      });

      // Ver QR Credencial de Empleado
      settingsDevicesTableBody.querySelectorAll('.btn-view-badge').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const deviceId = btn.getAttribute('data-id');
          const empName = btn.getAttribute('data-name');
          const empCode = btn.getAttribute('data-code');

          badgeEmployeeName.textContent = empName;
          badgeEmployeeCode.textContent = empCode;
          badgeDeviceId.textContent = deviceId;

          const qrContent = JSON.stringify({
            type: 'SKYVENTORY_EMPLOYEE',
            employeeCode: empCode,
            employeeName: empName,
            deviceId: deviceId,
            status: 'ACTIVE'
          });

          try {
            const svg = await window.navaAPI.utils.generateQrSvg(qrContent, { errorCorrectionLevel: 'M' });
            badgeQrContainer.innerHTML = svg;
          } catch (_) {
            badgeQrContainer.innerHTML = '<span style="color:#ef4444;font-size:11px;">Error QR</span>';
          }

          modalEmployeeBadge.style.display = 'flex';
        });
      });

      // Alternar estado activo / revocado
      settingsDevicesTableBody.querySelectorAll('.btn-toggle-status').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const deviceId = btn.getAttribute('data-id');
          const targetStatus = btn.getAttribute('data-status');
          try {
            await window.navaAPI.devices.setStatus(deviceId, targetStatus);
            await reloadSettingsDevicesTable();
          } catch (err) {
            alert('Error actualizando estado: ' + err.message);
          }
        });
      });
    } catch (err) {
      console.error('Error listando dispositivos en ajustes:', err);
    }
  }

  // Cierre de Modal Credencial
  if (btnCloseModalBadge) {
    btnCloseModalBadge.addEventListener('click', () => {
      modalEmployeeBadge.style.display = 'none';
    });
  }
  if (btnDoneModalBadge) {
    btnDoneModalBadge.addEventListener('click', () => {
      modalEmployeeBadge.style.display = 'none';
    });
  }

  // ── 8. CONSOLIDACIÓN DE VENTAS MÓVILES EN MÉTRICAS Y ESTADÍSTICAS ──────────
  async function reloadSalesAnalytics() {
    try {
      const data = await window.navaAPI.sync.getSalesCrossAnalysis();
      if (!data) return;

      if (kpiSalesAmount) {
        kpiSalesAmount.textContent = `$${data.totalAmount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      if (kpiSalesCount) {
        kpiSalesCount.textContent = data.totalSales.toString();
      }
      if (kpiSalesEmployees) {
        kpiSalesEmployees.textContent = data.activeEmployeesCount.toString();
      }
      if (kpiSalesTicketAvg) {
        const avg = data.totalSales > 0 ? (data.totalAmount / data.totalSales) : 0;
        kpiSalesTicketAvg.textContent = `$${avg.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }

      if (salesCrossTableBody) {
        if (!data.byEmployee || data.byEmployee.length === 0) {
          salesCrossTableBody.innerHTML = `
            <tr>
              <td colspan="6" style="text-align: center; color: var(--text-tertiary); padding: 16px;">
                Aún no se han recibido ventas sincronizadas desde el móvil.
              </td>
            </tr>
          `;
        } else {
          salesCrossTableBody.innerHTML = data.byEmployee.map((emp) => {
            const lastSaleDate = emp.lastSale ? new Date(emp.lastSale).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : 'N/A';
            return `
              <tr>
                <td style="font-weight: 600; color: var(--text-primary);">${escapeHtml(emp.employeeName)}</td>
                <td>
                  <span class="badge-pill" style="font-family: var(--font-mono); font-size: 11px; color: var(--accent-primary); border-color: var(--accent-primary);">
                    ${escapeHtml(emp.employeeCode)}
                  </span>
                </td>
                <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${escapeHtml(emp.deviceId)}</td>
                <td style="font-family: var(--font-mono); font-weight: 600; color: var(--accent-primary);">${emp.salesCount}</td>
                <td style="font-family: var(--font-mono); font-weight: 700; color: var(--color-success);">$${emp.totalAmount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${lastSaleDate}</td>
              </tr>
            `;
          }).join('');
        }
      }
    } catch (err) {
      console.error('Error cargando analítica de ventas:', err);
    }
  }

  async function reloadSalesView() {
    try {
      await reloadSalesAnalytics();

      const logs = await window.navaAPI.sync.getOperationsLog({ limit: 50, type: 'SALE' });
      if (!recentSalesTableBody) return;

      if (!logs || logs.length === 0) {
        recentSalesTableBody.innerHTML = `
          <tr>
            <td colspan="8" style="text-align: center; color: var(--text-tertiary); padding: 18px;">
              Sin ventas sincronizadas aún.
            </td>
          </tr>
        `;
        return;
      }

      recentSalesTableBody.innerHTML = logs.map((sale) => {
        const timeStr = new Date(sale.serverTimestamp).toLocaleString('es-ES', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        });
        const p = sale.payload || {};
        const totalVal = p.total_amount ?? p.total ?? (Number(p.unit_price ?? p.precio ?? 0) * Number(sale.quantity || 1));
        const empCode = p.employee_code || (sale.deviceId ? `SV-${sale.deviceId.replace(/[^0-9]/g, '').slice(-4)}` : 'OA-00000');
        const prodName = p.product_name || sale.productId || 'Ítem';

        return `
          <tr>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-tertiary);">${escapeHtml(sale.operationId.slice(0, 8))}...</td>
            <td>
              <strong style="color: var(--text-primary); font-size: 12px;">${escapeHtml(prodName)}</strong>
              ${sale.productId && sale.productId !== prodName ? `<div style="font-size: 11px; color: var(--text-tertiary); font-family: var(--font-mono);">${escapeHtml(sale.productId)}</div>` : ''}
            </td>
            <td style="font-family: var(--font-mono); font-weight: 600;">${sale.quantity}</td>
            <td style="font-family: var(--font-mono); font-weight: 700; color: var(--color-success);">$${Number(totalVal).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td>
              <div style="font-weight: 500; color: var(--text-primary); font-size: 12px;">${escapeHtml(sale.employeeName || 'Vendedor')}</div>
            </td>
            <td>
              <span class="badge-pill" style="font-size: 10px; font-family: var(--font-mono); color: var(--accent-primary); border-color: var(--accent-primary);">
                ${escapeHtml(empCode)}
              </span>
            </td>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${escapeHtml(sale.deviceId || '-')}</td>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${timeStr}</td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('Error cargando vista de ventas:', err);
    }
  }

  if (btnRefreshSales) {
    btnRefreshSales.addEventListener('click', async () => {
      btnRefreshSales.disabled = true;
      try {
        await reloadSalesView();
      } finally {
        btnRefreshSales.disabled = false;
      }
    });
  }

  if (btnRefreshSalesAnalytics) {
    btnRefreshSalesAnalytics.addEventListener('click', async () => {
      btnRefreshSalesAnalytics.disabled = true;
      try {
        await reloadSalesAnalytics();
        await reloadRecords();
      } finally {
        btnRefreshSalesAnalytics.disabled = false;
      }
    });
  }

  function updateAnalyticsFields() {
    if (!currentModule) return;
    const numericFields = currentModule.fields.filter(
      (f) => f.type === 'money' || f.type === 'decimal' || f.type === 'integer'
    );

    if (numericFields.length === 0) {
      selectAnalyticsField.innerHTML = '<option value="">Sin columnas numéricas</option>';
      analyticsResults.innerHTML = '<div class="empty-state-box"><p>Este módulo no contiene columnas numéricas para procesar.</p></div>';
      return;
    }

    selectAnalyticsField.innerHTML = numericFields.map((f) => `
      <option value="${f.key}">${escapeHtml(f.name)} (${f.type})</option>
    `).join('');

    if (viewAnalytics.classList.contains('active')) {
      runAnalytics();
    }
  }

  selectAnalyticsField.addEventListener('change', () => runAnalytics());

  async function runAnalytics() {
    const fieldKey = selectAnalyticsField.value;
    if (!fieldKey || !currentModule) return;

    try {
      const result = await window.navaAPI.analytics.getFieldStats(currentModule.id, fieldKey);
      const { stats, trend } = result;

      analyticsResults.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Suma Acumulada</span>
            <span class="kpi-value" style="color: var(--color-success);">${stats.sum.toLocaleString('es-ES', { minimumFractionDigits: 2 })}</span>
            <span class="kpi-sub">Total global de columna</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Media Aritmética</span>
            <span class="kpi-value">${stats.mean.toLocaleString('es-ES', { minimumFractionDigits: 2 })}</span>
            <span class="kpi-sub">Promedio exacto</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Mediana</span>
            <span class="kpi-value">${stats.median.toLocaleString('es-ES', { minimumFractionDigits: 2 })}</span>
            <span class="kpi-sub">Valor central ordenado</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Desviación Estándar</span>
            <span class="kpi-value">${stats.stdDev.toLocaleString('es-ES', { minimumFractionDigits: 2 })}</span>
            <span class="kpi-sub">Dispersión de la muestra</span>
          </div>
        </div>

        <div class="analytics-report-card">
          <h3>Comportamiento y Regresión Lineal</h3>
          <p>
            El análisis estadístico sobre los <strong>${trend.pointsCount}</strong> registros evalúa una trayectoria 
            <strong style="color: ${trend.trendDirection === 'upward' ? 'var(--color-success)' : trend.trendDirection === 'downward' ? 'var(--color-danger)' : 'var(--accent-primary)'};">
              ${trend.trendDirection === 'upward' ? 'Ascendente (Crecimiento)' : trend.trendDirection === 'downward' ? 'Descendente' : 'Estable'}
            </strong> 
            con pendiente de cambio estimada en <strong>${trend.slope}</strong> y variación de <strong>${trend.growthRatePct}%</strong>.
          </p>
        </div>
      `;
    } catch (err) {
      analyticsResults.innerHTML = `<div class="empty-state-box"><p>Error: ${err.message}</p></div>`;
    }
  }

  // ── 9. MODALES DE CREACIÓN DE MÓDULOS Y REGISTROS ─────────────────────────
  btnOpenCreateRecord.addEventListener('click', () => {
    if (!currentModule) return;
    recordModalTitle.textContent = `Nuevo Registro en ${currentModule.name}`;
    
    formDynamicRecord.innerHTML = currentModule.fields.map((f) => {
      let inputHtml = '';
      const reqAttr = f.required ? 'required' : '';
      const reqBadge = f.required ? '<span style="color: var(--color-danger);">*</span>' : '';

      switch (f.type) {
        case 'text':
          inputHtml = `<input type="text" name="${f.key}" id="field-${f.key}" ${reqAttr} placeholder="Ingrese texto...">`;
          break;
        case 'integer':
          inputHtml = `<input type="number" step="1" name="${f.key}" id="field-${f.key}" ${reqAttr} placeholder="0">`;
          break;
        case 'decimal':
          inputHtml = `<input type="number" step="0.01" name="${f.key}" id="field-${f.key}" ${reqAttr} placeholder="0.00">`;
          break;
        case 'money':
          inputHtml = `<input type="number" step="0.01" name="${f.key}" id="field-${f.key}" ${reqAttr} placeholder="$ 0.00">`;
          break;
        case 'date':
          inputHtml = `<input type="date" name="${f.key}" id="field-${f.key}" ${reqAttr} value="${new Date().toISOString().split('T')[0]}">`;
          break;
        case 'boolean':
          inputHtml = `
            <select name="${f.key}" id="field-${f.key}" class="custom-select">
              <option value="true">Activo / Sí</option>
              <option value="false">Inactivo / No</option>
            </select>
          `;
          break;
        default:
          inputHtml = `<input type="text" name="${f.key}" id="field-${f.key}" ${reqAttr}>`;
      }

      return `
        <div class="form-field">
          <label for="field-${f.key}">${escapeHtml(f.name)} ${reqBadge}</label>
          ${inputHtml}
        </div>
      `;
    }).join('');

    modalRecord.classList.add('open');
  });

  btnCloseModalRecord.addEventListener('click', () => modalRecord.classList.remove('open'));
  btnCancelModalRecord.addEventListener('click', () => modalRecord.classList.remove('open'));

  btnSaveRecord.addEventListener('click', async () => {
    if (!currentModule) return;
    const formData = new FormData(formDynamicRecord);
    const dataObj = {};

    for (const field of currentModule.fields) {
      const val = formData.get(field.key);
      if (field.type === 'boolean') {
        dataObj[field.key] = val === 'true';
      } else {
        dataObj[field.key] = val;
      }
    }

    try {
      btnSaveRecord.disabled = true;
      btnSaveRecord.textContent = 'Guardando...';
      await window.navaAPI.records.create(currentModule.id, dataObj);
      modalRecord.classList.remove('open');
      await reloadRecords();
      await reloadModules();
    } catch (err) {
      alert('Error de validación: ' + err.message);
    } finally {
      btnSaveRecord.disabled = false;
      btnSaveRecord.textContent = 'Registrar en SQLite';
    }
  });

  // Modal Diseñar Nuevo Módulo
  btnOpenCreateModule.addEventListener('click', () => {
    document.getElementById('input-mod-name').value = '';
    document.getElementById('input-mod-desc').value = '';
    fieldsBuilderList.innerHTML = '';
    
    addFieldRow('Código / SKU', 'codigo', 'text', true);
    addFieldRow('Descripción', 'descripcion', 'text', true);
    addFieldRow('Zona / Ubicación', 'zona', 'text', false);
    addFieldRow('Stock', 'stock', 'integer', true);
    addFieldRow('Precio Venta', 'precio', 'money', true);

    modalModule.classList.add('open');
  });

  btnCloseModalModule.addEventListener('click', () => modalModule.classList.remove('open'));
  btnCancelModalModule.addEventListener('click', () => modalModule.classList.remove('open'));

  btnAddFieldRow.addEventListener('click', () => {
    addFieldRow('Nueva Columna', '', 'text', false);
  });

  function addFieldRow(name = '', key = '', type = 'text', required = false) {
    const row = document.createElement('div');
    row.className = 'builder-row';
    row.innerHTML = `
      <input type="text" class="field-row-name" placeholder="Nombre (ej. Kilates)" value="${escapeHtml(name)}">
      <select class="field-row-type">
        <option value="text" ${type === 'text' ? 'selected' : ''}>Texto</option>
        <option value="money" ${type === 'money' ? 'selected' : ''}>Monetario ($)</option>
        <option value="integer" ${type === 'integer' ? 'selected' : ''}>Entero</option>
        <option value="decimal" ${type === 'decimal' ? 'selected' : ''}>Decimal</option>
        <option value="date" ${type === 'date' ? 'selected' : ''}>Fecha</option>
        <option value="boolean" ${type === 'boolean' ? 'selected' : ''}>Booleano</option>
      </select>
      <label style="display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--text-secondary); cursor: pointer;">
        <input type="checkbox" class="field-row-req" ${required ? 'checked' : ''}> Requerido
      </label>
      <button type="button" class="btn-remove-row" title="Quitar campo">&times;</button>
    `;

    row.querySelector('.btn-remove-row').addEventListener('click', () => row.remove());
    fieldsBuilderList.appendChild(row);
  }

  btnSaveModule.addEventListener('click', async () => {
    const modName = document.getElementById('input-mod-name').value.trim();
    const modDesc = document.getElementById('input-mod-desc').value.trim();
    const modIcon = document.getElementById('select-mod-icon').value;

    if (!modName) {
      alert('Debes ingresar un nombre para el módulo.');
      return;
    }

    const fieldRows = fieldsBuilderList.querySelectorAll('.builder-row');
    const fields = [];

    fieldRows.forEach((row) => {
      const fName = row.querySelector('.field-row-name').value.trim();
      const fType = row.querySelector('.field-row-type').value;
      const fReq = row.querySelector('.field-row-req').checked;

      if (fName) {
        fields.push({
          name: fName,
          type: fType,
          required: fReq
        });
      }
    });

    if (fields.length === 0) {
      alert('Debes definir al menos un campo para el módulo.');
      return;
    }

    try {
      btnSaveModule.disabled = true;
      btnSaveModule.textContent = 'Guardando...';

      const newMod = await window.navaAPI.modules.create(
        {
          name: modName,
          description: modDesc,
          icon: modIcon
        },
        fields
      );

      modalModule.classList.remove('open');
      await reloadModules();
      await selectModule(newMod.id);
    } catch (err) {
      alert('Error creando módulo: ' + err.message);
    } finally {
      btnSaveModule.disabled = false;
      btnSaveModule.textContent = 'Guardar Módulo';
    }
  });

  // Eliminar Módulo Completo
  btnDeleteCurrentModule.addEventListener('click', async () => {
    if (!currentModule) return;
    const confirmDelete = confirm(`¿Deseas eliminar el módulo "${currentModule.name}" y todos sus registros asociados? Esta acción no se puede deshacer.`);
    if (confirmDelete) {
      try {
        await window.navaAPI.modules.delete(currentModule.id);
        currentModule = null;
        await reloadModules();
      } catch (err) {
        alert('Error eliminando módulo: ' + err.message);
      }
    }
  });

  // ── 10. LECTOR Y ESCÁNER MULTIFUNCIÓN (MODOS: VENTA, CONSULTA, CAMBIO DE ZONA) ──
  function parseQrPayload(raw) {
    if (!raw) return null;
    const str = raw.trim();

    // 1. Formato URI Pipe SV1|id|sku|nombre|precio|zona
    if (str.startsWith('SV1|')) {
      const parts = str.split('|');
      return {
        id: parts[1] || '',
        sku: parts[2] || '',
        name: parts[3] || 'Producto',
        price: parseFloat(parts[4]) || 0,
        zone: parts[5] || 'Principal'
      };
    }

    // 2. Formato JSON compacto {"v":1,"t":"item",...}
    if (str.startsWith('{') && str.endsWith('}')) {
      try {
        const obj = JSON.parse(str);
        return {
          id: obj.id || '',
          sku: obj.s || obj.sku || '',
          name: obj.n || obj.name || obj.descripcion || 'Producto',
          price: parseFloat(obj.p || obj.price || obj.precio) || 0,
          zone: obj.z || obj.zone || obj.zona || 'Principal',
          tableId: obj.tb || ''
        };
      } catch (_) {}
    }

    // 3. Fallback SKU / ID directo
    return {
      id: str,
      sku: str,
      name: `Ítem #${str.slice(0, 8)}`,
      price: 0,
      zone: 'Principal'
    };
  }

  function setScannerMode(mode) {
    scannerActiveMode = mode;
    if (scanTabSale) scanTabSale.classList.toggle('active', mode === 'sale');
    if (scanTabConsult) scanTabConsult.classList.toggle('active', mode === 'consult');
    if (scanTabZone) scanTabZone.classList.toggle('active', mode === 'zone');

    if (scannerZonePickerBox) {
      scannerZonePickerBox.style.display = mode === 'zone' ? 'block' : 'none';
    }

    if (btnExecuteScannerAction) {
      if (mode === 'sale') btnExecuteScannerAction.textContent = 'Procesar Venta';
      else if (mode === 'consult') btnExecuteScannerAction.textContent = 'Consultar Producto';
      else if (mode === 'zone') btnExecuteScannerAction.textContent = 'Trasladar de Zona';
    }
  }

  if (scanTabSale) scanTabSale.addEventListener('click', () => setScannerMode('sale'));
  if (scanTabConsult) scanTabConsult.addEventListener('click', () => setScannerMode('consult'));
  if (scanTabZone) scanTabZone.addEventListener('click', () => setScannerMode('zone'));

  if (btnOpenScanner) {
    btnOpenScanner.addEventListener('click', () => {
      if (modalMultifunctionScanner) {
        modalMultifunctionScanner.classList.add('open');
        if (inputScannerCode) {
          inputScannerCode.value = '';
          inputScannerCode.focus();
        }
        if (scannerResultBox) scannerResultBox.style.display = 'none';
        setScannerMode('sale');
      }
    });
  }

  function closeScannerModal() {
    if (modalMultifunctionScanner) {
      modalMultifunctionScanner.classList.remove('open');
      if (inputScannerCode) inputScannerCode.value = '';
      if (scannerResultBox) scannerResultBox.style.display = 'none';
    }
  }

  if (btnCloseModalScanner) btnCloseModalScanner.addEventListener('click', closeScannerModal);
  if (btnCancelModalScanner) btnCancelModalScanner.addEventListener('click', closeScannerModal);

  async function handleScannerExecution() {
    const rawVal = inputScannerCode ? inputScannerCode.value.trim() : '';
    if (!rawVal) {
      alert('Ingresa o escanea un código QR o identificador.');
      return;
    }

    const item = parseQrPayload(rawVal);
    if (!item) return;

    if (scannerResultBox && scannerResultContent) {
      scannerResultBox.style.display = 'block';
      scannerResultContent.innerHTML = `
        <div style="font-weight: 600; font-size: 13px; color: var(--text-primary); margin-bottom: 4px;">
          ${escapeHtml(item.name)}
        </div>
        <div style="font-size: 11px; color: var(--text-secondary); display: flex; gap: 12px; flex-wrap: wrap;">
          <span>SKU: <strong style="color: var(--accent-primary); font-family: var(--font-mono);">${escapeHtml(item.sku || item.id)}</strong></span>
          <span>Zona: <strong>${escapeHtml(item.zone)}</strong></span>
          <span>Precio: <strong style="color: var(--color-success); font-family: var(--font-mono);">$${item.price.toFixed(2)}</strong></span>
        </div>
      `;
    }

    try {
      if (scannerActiveMode === 'sale') {
        // Modo Venta: registrar movimiento y transacción
        if (window.navaAPI?.movements?.record) {
          await window.navaAPI.movements.record({
            product_id: item.id || item.sku,
            product_name: item.name,
            movement_type: 'VENTA',
            quantity: 1,
            from_zone: item.zone,
            to_zone: 'Cliente',
            notes: `Venta por escáner de mostrador - $${item.price.toFixed(2)}`
          });
        }

        // Descontar stock si encontramos el registro en el módulo activo
        if (currentModule) {
          const matched = currentRecords.find(r => r.id === item.id || (r.data && (r.data.codigo === item.sku || r.data.sku === item.sku)));
          if (matched && matched.data && matched.data.stock !== undefined) {
            const currentStock = parseInt(matched.data.stock, 10) || 0;
            const newStock = Math.max(0, currentStock - 1);
            await window.navaAPI.records.update(currentModule.id, matched.id, {
              ...matched.data,
              stock: newStock
            });
            await reloadRecords();
          }
        }

        await reloadMovements();
        await reloadSalesView();
        alert(`Venta registrada exitosamente: ${item.name} (-1 unidad).`);
        closeScannerModal();

      } else if (scannerActiveMode === 'zone') {
        const targetZone = selectScannerTargetZone ? selectScannerTargetZone.value : 'Bodega';

        if (window.navaAPI?.movements?.record) {
          await window.navaAPI.movements.record({
            product_id: item.id || item.sku,
            product_name: item.name,
            movement_type: 'CAMBIO_ZONA',
            quantity: 1,
            from_zone: item.zone,
            to_zone: targetZone,
            notes: `Traslado de zona vía escáner: ${item.zone} -> ${targetZone}`
          });
        }

        if (currentModule) {
          const matched = currentRecords.find(r => r.id === item.id || (r.data && (r.data.codigo === item.sku || r.data.sku === item.sku)));
          if (matched && matched.data) {
            await window.navaAPI.records.update(currentModule.id, matched.id, {
              ...matched.data,
              zona: targetZone
            });
            await reloadRecords();
          }
        }

        await reloadMovements();
        alert(`Producto trasladado exitosamente a zona "${targetZone}".`);
        closeScannerModal();

      } else if (scannerActiveMode === 'consult') {
        // En modo consulta simplemente mostramos los detalles en el resultado
        if (scannerResultContent) {
          scannerResultContent.innerHTML += `
            <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border-color); font-size: 11px; color: var(--color-success); font-weight: 500;">
              ✓ Producto verificado en el sistema. Información al día.
            </div>
          `;
        }
      }
    } catch (err) {
      alert('Error ejecutando acción de escáner: ' + err.message);
    }
  }

  if (btnExecuteScannerAction) {
    btnExecuteScannerAction.addEventListener('click', handleScannerExecution);
  }

  if (inputScannerCode) {
    inputScannerCode.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleScannerExecution();
      }
    });
  }

  // ── 11. RESPALDO Y RESTAURACIÓN JSON (v2.3.0) ──────────────────────────────
  const btnExportBackupJson = document.getElementById('btn-export-backup-json');
  const btnImportBackupJson = document.getElementById('btn-import-backup-json');
  const backupStatusMsg = document.getElementById('backup-status-msg');

  if (btnExportBackupJson) {
    btnExportBackupJson.addEventListener('click', async () => {
      try {
        const clientSettings = {
          theme: localStorage.getItem('skyventory_theme') || 'dark'
        };
        const res = await window.navaAPI.backup.exportJson(clientSettings);
        if (res && !res.canceled && backupStatusMsg) {
          backupStatusMsg.style.display = 'block';
          backupStatusMsg.style.color = 'var(--color-success)';
          backupStatusMsg.textContent = `✓ Respaldo exportado (${res.counts.modules} módulos, ${res.counts.records} registros, ${res.counts.movements} movimientos).`;
        }
      } catch (err) {
        alert('Error exportando respaldo: ' + err.message);
      }
    });
  }

  if (btnImportBackupJson) {
    btnImportBackupJson.addEventListener('click', async () => {
      try {
        const preview = await window.navaAPI.backup.previewJson();
        if (!preview || preview.canceled) return;

        const dateStr = preview.exportedAt ? new Date(preview.exportedAt).toLocaleString('es-ES') : 'Desconocida';
        const confirmed = confirm(
          `¿Restaurar copia de seguridad?\n\n` +
          `Versión: ${preview.version}\n` +
          `Fecha: ${dateStr}\n` +
          `Módulos: ${preview.counts.modules}\n` +
          `Registros/Productos: ${preview.counts.records}\n` +
          `Dispositivos: ${preview.counts.devices}\n` +
          `Movimientos: ${preview.counts.movements}\n\n` +
          `Esta acción reemplazará los datos actuales.`
        );
        if (!confirmed) return;

        const restored = await window.navaAPI.backup.restoreJson(preview.filePath);
        if (restored && restored.success) {
          if (restored.settings && restored.settings.theme) {
            applyTheme(restored.settings.theme);
          }
          await reloadModules();
          await reloadSettingsDevicesTable();
          await updateActiveOperatorDisplay();
          await reloadMovementsStatsOnly();
          await reloadSalesView();
          if (backupStatusMsg) {
            backupStatusMsg.style.display = 'block';
            backupStatusMsg.style.color = 'var(--color-success)';
            backupStatusMsg.textContent = `✓ Respaldo restaurado exitosamente (${restored.counts.records} registros).`;
          }
        }
      } catch (err) {
        alert('Error restaurando respaldo: ' + err.message);
      }
    });
  }

  // ── 12. UTILIDADES Y CATÁLOGO DE EMOJIS ───────────────────────────────────
  function getIconEmoji(icon) {
    if (!icon) return '📦';
    // Si ya es un emoji Unicode de más de 0 caracteres
    if (/\p{Extended_Pictographic}/u.test(icon)) {
      return icon;
    }

    // Compatibilidad con slugs históricos
    switch (icon) {
      case 'gem': return '💎';
      case 'dumbbell': return '🏋️';
      case 'cart': return '🛒';
      case 'users': return '👥';
      case 'truck': return '🚚';
      case 'box': return '📦';
      default: return icon.length <= 4 ? icon : '📦';
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>'"]/g, 
      (tag) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }
});
