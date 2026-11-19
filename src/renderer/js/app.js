/**
 * Project Core - Lógica del Entorno de Gestión de Inventarios y ERP
 * Estudio: Nava Lab
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Estado local de la interfaz
  let currentModule = null;
  let currentRecords = [];
  let currentModulesList = [];

  // Elementos DOM principales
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

  // Pestañas Segmentadas
  const tabRecords = document.getElementById('tab-records');
  const tabAnalytics = document.getElementById('tab-analytics');
  const tabDevices = document.getElementById('tab-devices');
  const tabAi = document.getElementById('tab-ai');
  const viewRecords = document.getElementById('view-records');
  const viewAnalytics = document.getElementById('view-analytics');
  const viewDevices = document.getElementById('view-devices');
  const viewAi = document.getElementById('view-ai');
  const selectAnalyticsField = document.getElementById('select-analytics-field');
  const analyticsResults = document.getElementById('analytics-results');

  // Elementos de la Vista de Dispositivos (V2.0.0)
  const lanServerBadge = document.getElementById('lan-server-badge');
  const btnGeneratePairingCode = document.getElementById('btn-generate-pairing-code');
  const activePairingCard = document.getElementById('active-pairing-card');
  const pairingCodeDisplay = document.getElementById('pairing-code-display');
  const pairingCodeTimer = document.getElementById('pairing-code-timer');
  const pairingQrContainer = document.getElementById('pairing-qr-container');
  const pairingEndpointInfo = document.getElementById('pairing-endpoint-info');
  const btnDismissPairingCode = document.getElementById('btn-dismiss-pairing-code');
  const devicesTableBody = document.getElementById('devices-table-body');
  const operationsLogBody = document.getElementById('operations-log-body');

  // Cruce de Datos de Ventas Móviles (LAN)
  const btnRefreshSalesCross = document.getElementById('btn-refresh-sales-cross');
  const kpiSalesAmount = document.getElementById('kpi-sales-amount');
  const kpiSalesCount = document.getElementById('kpi-sales-count');
  const kpiSalesEmployees = document.getElementById('kpi-sales-employees');
  const salesCrossTableBody = document.getElementById('sales-cross-table-body');

  // Modal Credencial y QR de Empleado
  const modalEmployeeBadge = document.getElementById('modal-employee-badge');
  const badgeQrContainer = document.getElementById('badge-qr-container');
  const badgeEmployeeName = document.getElementById('badge-employee-name');
  const badgeEmployeeCode = document.getElementById('badge-employee-code');
  const badgeDeviceId = document.getElementById('badge-device-id');
  const btnCloseModalBadge = document.getElementById('btn-close-modal-badge');
  const btnDoneModalBadge = document.getElementById('btn-done-modal-badge');

  // Edición / Plan del Sistema
  const selectPlanTier = document.getElementById('select-plan-tier');
  const aiActiveTierBadge = document.getElementById('ai-active-tier-badge');
  const btnDeleteCurrentModule = document.getElementById('btn-delete-current-module');

  // Modales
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

  // 1. Inicialización y Carga del Sistema
  try {
    const info = await window.navaAPI.getSystemInfo();
    sidebarVersion.textContent = `${info.appName} SKV${info.version}`;
    await reloadModules();
  } catch (err) {
    console.error('Error inicializando sistema:', err);
  }

  // 2. Cargar Módulos y sembrar inventario inicial si está vacío
  async function reloadModules() {
    try {
      currentModulesList = await window.navaAPI.modules.list();

      if (currentModulesList.length === 0) {
        await seedDefaultInventory();
        currentModulesList = await window.navaAPI.modules.list();
      }

      renderSidebarMenu(currentModulesList);

      if (currentModulesList.length > 0) {
        const targetId = currentModule ? currentModule.id : currentModulesList[0].id;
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
        icon: 'gem'
      },
      [
        { name: 'Código', key: 'codigo', type: 'text', required: true },
        { name: 'Descripción de Pieza', key: 'descripcion', type: 'text', required: true },
        { name: 'Aleación / Metal', key: 'metal', type: 'text', required: true },
        { name: 'Peso Bruto (g)', key: 'peso_bruto', type: 'decimal', required: true },
        { name: 'Unidades Stock', key: 'stock', type: 'integer', required: true, defaultValue: 1 },
        { name: 'Costo Base', key: 'costo', type: 'money', required: true },
        { name: 'Precio Venta', key: 'precio', type: 'money', required: true }
      ]
    );

    const sampleItems = [
      { codigo: 'JOY-001', descripcion: 'Anillo Solitario Oro Blanco 18k', metal: 'Oro Blanco 18k', peso_bruto: 4.8, stock: 12, costo: 420.00, precio: 890.00 },
      { codigo: 'JOY-002', descripcion: 'Cadena Eslabón Cubano Clásico', metal: 'Oro Amarillo 18k', peso_bruto: 18.5, stock: 5, costo: 1200.00, precio: 2450.00 },
      { codigo: 'JOY-003', descripcion: 'Pulsera Tennis Circonias Suizas', metal: 'Plata 925 Rodinada', peso_bruto: 9.2, stock: 24, costo: 85.00, precio: 210.00 },
      { codigo: 'JOY-004', descripcion: 'Dije Cruz Biselada', metal: 'Oro Rosa 14k', peso_bruto: 3.1, stock: 8, costo: 260.00, precio: 580.00 },
      { codigo: 'JOY-005', descripcion: 'Aretes Perla Cultivada', metal: 'Plata 925', peso_bruto: 2.4, stock: 15, costo: 45.00, precio: 120.00 }
    ];

    for (const item of sampleItems) {
      await window.navaAPI.records.create(joyeria.id, item);
    }
  }

  // 3. Renderizar Menú Lateral
  function renderSidebarMenu(modules) {
    sidebarList.innerHTML = modules.map((m) => {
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

  // 4. Seleccionar Módulo Activo
  async function selectModule(moduleId) {
    try {
      currentModule = await window.navaAPI.modules.get(moduleId);
      
      currentModIcon.textContent = getIconEmoji(currentModule.icon);
      currentModName.textContent = currentModule.name;
      currentModDesc.textContent = currentModule.description || 'Módulo configurable de Nava Lab';

      sidebarList.querySelectorAll('.menu-item').forEach((item) => {
        if (item.getAttribute('data-id') === moduleId) {
          item.classList.add('active');
        } else {
          item.classList.remove('active');
        }
      });

      await reloadRecords();
      updateAnalyticsFields();
    } catch (err) {
      console.error('Error seleccionando módulo:', err);
    }
  }

  // 5. Cargar Registros
  async function reloadRecords() {
    if (!currentModule) return;
    try {
      currentRecords = await window.navaAPI.records.list(currentModule.id, { limit: 1000 });
      renderKPICards(currentModule, currentRecords);
      renderTable(currentModule, currentRecords);
    } catch (err) {
      console.error('Error cargando registros:', err);
    }
  }

  // 6. Tarjetas de Resumen KPI
  function renderKPICards(mod, records) {
    const totalRecords = records.length;
    const moneyFields = mod.fields.filter((f) => f.type === 'money');

    let totalVal = 0;
    let mainMoneyField = moneyFields.length > 0 ? moneyFields[0] : null;

    if (mainMoneyField) {
      totalVal = records.reduce((acc, r) => acc + (Number(r.data[mainMoneyField.key]) || 0), 0);
    }

    let avgVal = totalRecords > 0 ? (totalVal / totalRecords) : 0;

    kpiContainer.innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">Artículos Registrados</span>
        <span class="kpi-value">${totalRecords}</span>
        <span class="kpi-sub">Total en este espacio</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Campos Tipados</span>
        <span class="kpi-value">${mod.fields.length}</span>
        <span class="kpi-sub">Definición de esquema</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Valorización Inventario</span>
        <span class="kpi-value" style="color: var(--color-success);">$${totalVal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
        <span class="kpi-sub">${mainMoneyField ? mainMoneyField.name : 'Sin columna de precio'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Costo Medio Unitario</span>
        <span class="kpi-value">$${avgVal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
        <span class="kpi-sub">Promedio exacto</span>
      </div>
    `;
  }

  // 7. Renderizado de la Tabla de Datos
  function renderTable(mod, records) {
    const query = searchInput.value.toLowerCase().trim();
    const filteredRecords = query
      ? records.filter((r) => Object.values(r.data).some((val) => String(val).toLowerCase().includes(query)))
      : records;

    tableHead.innerHTML = `
      <tr>
        <th style="width: 45px;">#</th>
        ${mod.fields.map((f) => `<th>${escapeHtml(f.name)}</th>`).join('')}
        <th style="width: 140px;">Registro</th>
        <th style="width: 45px; text-align: center;"></th>
      </tr>
    `;

    if (filteredRecords.length === 0) {
      tableBody.innerHTML = '';
      tableEmptyState.style.display = 'block';
      recordsCounter.textContent = 'Mostrando 0 registros';
      return;
    }

    tableEmptyState.style.display = 'none';
    recordsCounter.textContent = `Mostrando ${filteredRecords.length} de ${records.length} registros`;

    tableBody.innerHTML = filteredRecords.map((r, index) => {
      const dateStr = new Date(r.createdAt).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });

      const cols = mod.fields.map((field) => {
        const val = r.data[field.key];
        return formatCell(val, field.type);
      }).join('');

      return `
        <tr>
          <td style="color: var(--text-tertiary); font-family: var(--font-mono); font-size: 11px;">${index + 1}</td>
          ${cols}
          <td style="color: var(--text-secondary); font-size: 11px; font-family: var(--font-mono);">${dateStr}</td>
          <td style="text-align: center;">
            <button class="btn-delete-record" data-id="${r.id}" title="Eliminar este elemento">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </td>
        </tr>
      `;
    }).join('');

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

  function formatCell(val, type) {
    if (val === undefined || val === null || val === '') {
      return '<td style="color: var(--text-tertiary);">-</td>';
    }

    switch (type) {
      case 'money':
        return `<td><span class="badge-money">$${Number(val).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span></td>`;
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

  // 8. Búsqueda instantánea
  searchInput.addEventListener('input', () => {
    if (currentModule) {
      renderTable(currentModule, currentRecords);
    }
  });

  // 9. Conmutador de Pestañas Segmentadas
  tabRecords.addEventListener('click', () => switchView('records'));
  tabAnalytics.addEventListener('click', () => {
    switchView('analytics');
    runAnalytics();
  });
  tabDevices.addEventListener('click', () => {
    switchView('devices');
    loadDevicesView();
  });
  tabAi.addEventListener('click', () => switchView('ai'));

  function switchView(viewName) {
    tabRecords.classList.toggle('active', viewName === 'records');
    tabAnalytics.classList.toggle('active', viewName === 'analytics');
    tabDevices.classList.toggle('active', viewName === 'devices');
    tabAi.classList.toggle('active', viewName === 'ai');

    viewRecords.classList.toggle('active', viewName === 'records');
    viewAnalytics.classList.toggle('active', viewName === 'analytics');
    viewDevices.classList.toggle('active', viewName === 'devices');
    viewAi.classList.toggle('active', viewName === 'ai');
  }

  // Vista 3: Gestión de Dispositivos LAN (V2.0.0)
  let pairingCountdownInterval = null;

  async function loadDevicesView() {
    try {
      const lanStatus = await window.navaAPI.lan.getStatus();
      lanServerBadge.textContent = lanStatus.isRunning
        ? `Servidor LAN: ${lanStatus.host}:${lanStatus.port} (Activo)`
        : 'Servidor LAN: Inactivo';
      lanServerBadge.style.color = lanStatus.isRunning ? 'var(--color-success)' : 'var(--color-danger)';

      await reloadDevicesTable();
      await reloadOperationsLogTable();
      await reloadSalesCrossAnalysis();
    } catch (err) {
      console.error('Error cargando panel LAN:', err);
    }
  }

  async function reloadSalesCrossAnalysis() {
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

      if (!salesCrossTableBody) return;

      if (!data.byEmployee || data.byEmployee.length === 0) {
        salesCrossTableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; color: var(--text-tertiary); padding: 16px;">
              Aún no se han recibido ventas sincronizadas desde el móvil.
            </td>
          </tr>
        `;
        return;
      }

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
    } catch (err) {
      console.error('Error cargando cruce de ventas:', err);
    }
  }

  async function reloadDevicesTable() {
    try {
      const devices = await window.navaAPI.devices.list();
      if (!devices || devices.length === 0) {
        devicesTableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; color: var(--text-tertiary); padding: 20px;">
              No hay dispositivos móviles vinculados todavía.
            </td>
          </tr>
        `;
        return;
      }

      devicesTableBody.innerHTML = devices.map((d) => {
        const lastSeenDate = new Date(d.lastSeen).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        const isRevoked = d.status === 'REVOKED';
        const empCode = d.employeeCode || 'N/A';

        return `
          <tr>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-primary);">${escapeHtml(d.id)}</td>
            <td>
              <span id="emp-name-${d.id}" style="font-weight: 500;">${escapeHtml(d.employeeName)}</span>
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

      devicesTableBody.querySelectorAll('.btn-edit-emp').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const deviceId = btn.getAttribute('data-id');
          const currentName = btn.getAttribute('data-name');
          const newName = prompt(`Reasignar empleado para el dispositivo ${deviceId}:`, currentName);
          if (newName && newName.trim() && newName.trim() !== currentName) {
            try {
              await window.navaAPI.devices.reassign(deviceId, newName.trim());
              await reloadDevicesTable();
              await reloadSalesCrossAnalysis();
            } catch (err) {
              alert('Error al reasignar: ' + err.message);
            }
          }
        });
      });

      devicesTableBody.querySelectorAll('.btn-view-badge').forEach((btn) => {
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
            const svg = await window.navaAPI.utils.generateQrSvg(qrContent);
            badgeQrContainer.innerHTML = svg;
          } catch (_) {
            badgeQrContainer.innerHTML = '<span style="color:#ef4444;font-size:11px;">Error QR</span>';
          }

          modalEmployeeBadge.style.display = 'flex';
        });
      });

      devicesTableBody.querySelectorAll('.btn-toggle-status').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const deviceId = btn.getAttribute('data-id');
          const targetStatus = btn.getAttribute('data-status');
          try {
            await window.navaAPI.devices.setStatus(deviceId, targetStatus);
            await reloadDevicesTable();
          } catch (err) {
            alert('Error actualizando estado: ' + err.message);
          }
        });
      });
    } catch (err) {
      console.error('Error listando dispositivos:', err);
    }
  }

  async function reloadOperationsLogTable() {
    try {
      const logs = await window.navaAPI.sync.getOperationsLog({ limit: 15 });
      if (!logs || logs.length === 0) {
        operationsLogBody.innerHTML = `
          <tr>
            <td colspan="8" style="text-align: center; color: var(--text-tertiary); padding: 20px;">
              Sin operaciones sincronizadas registradas.
            </td>
          </tr>
        `;
        return;
      }

      operationsLogBody.innerHTML = logs.map((l) => {
        const timeStr = new Date(l.serverTimestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const badgeClass = l.status === 'SYNCED' ? 'badge-true' : (l.status === 'CONFLICT' ? 'badge-false' : 'badge-money');

        return `
          <tr>
            <td style="font-family: var(--font-mono); font-size: 11px;">${escapeHtml(l.operationId)}</td>
            <td style="font-family: var(--font-mono); font-size: 11px;">${escapeHtml(l.deviceId)}</td>
            <td>${escapeHtml(l.employeeName)}</td>
            <td><strong style="color: var(--accent-primary); font-size: 11px;">${escapeHtml(l.type)}</strong></td>
            <td>${escapeHtml(l.productId || '-')}</td>
            <td style="font-family: var(--font-mono);">${l.quantity}</td>
            <td>
              <span class="badge-cell ${badgeClass}" title="${escapeHtml(l.reason || '')}">
                ${escapeHtml(l.status)}
              </span>
            </td>
            <td style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${timeStr}</td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('Error listando auditoría:', err);
    }
  }

  btnGeneratePairingCode.addEventListener('click', async () => {
    try {
      btnGeneratePairingCode.disabled = true;
      const res = await window.navaAPI.devices.createPairingCode({ ttlSeconds: 600 });
      pairingCodeDisplay.textContent = res.code;
      if (pairingEndpointInfo) {
        pairingEndpointInfo.textContent = `Endpoint LAN: http://${res.host || '127.0.0.1'}:${res.port || 43211}`;
      }
      if (pairingQrContainer) {
        pairingQrContainer.innerHTML = res.qrSvg || '<span style="font-size:10px;color:#94a3b8;">Cargando QR...</span>';
      }
      activePairingCard.style.display = 'block';

      let remaining = res.ttlSeconds;
      if (pairingCountdownInterval) clearInterval(pairingCountdownInterval);

      const updateTimer = () => {
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        pairingCodeTimer.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        if (remaining <= 0) {
          clearInterval(pairingCountdownInterval);
          pairingCodeDisplay.textContent = 'EXPIRADO';
          pairingCodeTimer.textContent = '00:00';
        }
        remaining -= 1;
      };
      updateTimer();
      pairingCountdownInterval = setInterval(updateTimer, 1000);
    } catch (err) {
      alert('Error generando código: ' + err.message);
    } finally {
      btnGeneratePairingCode.disabled = false;
    }
  });

  btnDismissPairingCode.addEventListener('click', () => {
    activePairingCard.style.display = 'none';
    if (pairingCountdownInterval) clearInterval(pairingCountdownInterval);
  });

  if (btnRefreshSalesCross) {
    btnRefreshSalesCross.addEventListener('click', async () => {
      btnRefreshSalesCross.disabled = true;
      btnRefreshSalesCross.textContent = '↻ Cargando...';
      try {
        await reloadSalesCrossAnalysis();
        await reloadOperationsLogTable();
      } finally {
        btnRefreshSalesCross.disabled = false;
        btnRefreshSalesCross.textContent = '↻ Actualizar Cruce';
      }
    });
  }

  // Cerrar Modal Credencial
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

  // Selector de Edición / Licencia
  selectPlanTier.addEventListener('change', () => {
    const selectedText = selectPlanTier.selectedOptions[0].text;
    aiActiveTierBadge.textContent = `EDICIÓN SELECCIONADA: ${selectedText.toUpperCase()}`;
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

  // Vista 2: Métricas Deterministas
  function updateAnalyticsFields() {
    if (!currentModule) return;
    const numericFields = currentModule.fields.filter(
      (f) => f.type === 'money' || f.type === 'decimal' || f.type === 'integer'
    );

    if (numericFields.length === 0) {
      selectAnalyticsField.innerHTML = '<option value="">Sin columnas numéricas</option>';
      analyticsResults.innerHTML = '<div class="empty-state-box"><p>Este módulo no contiene columnas numéricas o de costo para procesar.</p></div>';
      return;
    }

    selectAnalyticsField.innerHTML = numericFields.map((f) => `
      <option value="${f.key}">${escapeHtml(f.name)} (${f.type})</option>
    `).join('');

    if (viewAnalytics.classList.contains('active')) {
      runAnalytics();
    }
  }

  selectAnalyticsField.addEventListener('change', () => {
    runAnalytics();
  });

  async function runAnalytics() {
    const fieldKey = selectAnalyticsField.value;
    if (!fieldKey || !currentModule) return;

    try {
      const result = await window.navaAPI.analytics.getFieldStats(currentModule.id, fieldKey);
      const { stats, trend } = result;

      analyticsResults.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Suma Total</span>
            <span class="kpi-value" style="color: var(--color-success);">${stats.sum.toLocaleString()}</span>
            <span class="kpi-sub">Acumulado global</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Media Aritmética</span>
            <span class="kpi-value">${stats.mean.toLocaleString()}</span>
            <span class="kpi-sub">Promedio exacto</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Mediana</span>
            <span class="kpi-value">${stats.median.toLocaleString()}</span>
            <span class="kpi-sub">Valor central ordenado</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Desviación Estándar</span>
            <span class="kpi-value">${stats.stdDev.toLocaleString()}</span>
            <span class="kpi-sub">Dispersión de la muestra</span>
          </div>
        </div>

        <div class="analytics-report-card">
          <h3>Comportamiento y Trayectoria Temporal</h3>
          <p>
            El análisis lineal sobre los <strong>${trend.pointsCount}</strong> registros muestra un patrón 
            <strong style="color: ${trend.trendDirection === 'upward' ? 'var(--color-success)' : trend.trendDirection === 'downward' ? 'var(--color-danger)' : 'var(--accent-primary)'};">
              ${trend.trendDirection === 'upward' ? 'Ascendente (Crecimiento)' : trend.trendDirection === 'downward' ? 'Descendente' : 'Estable'}
            </strong> 
            con una tasa de cambio estimada de <strong>${trend.growthRatePct}%</strong> entre los puntos analizados.
          </p>
        </div>
      `;
    } catch (err) {
      analyticsResults.innerHTML = `<div class="empty-state-box"><p>Error: ${err.message}</p></div>`;
    }
  }

  // 10. MODAL: Nuevo Registro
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

  // 11. MODAL: Crear Nuevo Módulo
  btnOpenCreateModule.addEventListener('click', () => {
    document.getElementById('input-mod-name').value = '';
    document.getElementById('input-mod-desc').value = '';
    fieldsBuilderList.innerHTML = '';
    
    addFieldRow('Código / Identificador', 'codigo', 'text', true);
    addFieldRow('Descripción', 'descripcion', 'text', true);
    addFieldRow('Precio / Costo', 'precio', 'money', true);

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

  // Utilidades
  function getIconEmoji(icon) {
    switch (icon) {
      case 'gem': return '💎';
      case 'dumbbell': return '🏋️';
      case 'cart': return '🛒';
      case 'users': return '👥';
      case 'truck': return '🚚';
      default: return '📦';
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>'"]/g, 
      (tag) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }
});
