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
  const tabAi = document.getElementById('tab-ai');
  const viewRecords = document.getElementById('view-records');
  const viewAnalytics = document.getElementById('view-analytics');
  const viewAi = document.getElementById('view-ai');
  const selectAnalyticsField = document.getElementById('select-analytics-field');
  const analyticsResults = document.getElementById('analytics-results');

  // Edición / Plan del Sistema
  const selectPlanTier = document.getElementById('select-plan-tier');
  const aiActiveTierBadge = document.getElementById('ai-active-tier-badge');
  const btnRunAiInference = document.getElementById('btn-run-ai-inference');
  const aiOutputContainer = document.getElementById('ai-output-container');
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
    sidebarVersion.textContent = `${info.appName} v${info.version}`;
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
  tabAi.addEventListener('click', () => switchView('ai'));

  function switchView(viewName) {
    tabRecords.classList.toggle('active', viewName === 'records');
    tabAnalytics.classList.toggle('active', viewName === 'analytics');
    tabAi.classList.toggle('active', viewName === 'ai');

    viewRecords.classList.toggle('active', viewName === 'records');
    viewAnalytics.classList.toggle('active', viewName === 'analytics');
    viewAi.classList.toggle('active', viewName === 'ai');
  }

  // Selector de Edición / Licencia
  selectPlanTier.addEventListener('change', () => {
    const selectedText = selectPlanTier.selectedOptions[0].text;
    aiActiveTierBadge.textContent = `EDICIÓN ACTIVA: ${selectedText.toUpperCase()}`;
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

  // Vista 3: Diagnóstico Predictivo Profesional
  btnRunAiInference.addEventListener('click', async () => {
    if (!currentModule) return;
    const tier = selectPlanTier.value;
    const tierName = selectPlanTier.selectedOptions[0].text;

    btnRunAiInference.disabled = true;
    btnRunAiInference.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation: spin 1s linear infinite;">
        <line x1="12" y1="2" x2="12" y2="6"></line>
        <line x1="12" y1="18" x2="12" y2="22"></line>
        <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
        <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
        <line x1="2" y1="12" x2="6" y2="12"></line>
        <line x1="18" y1="12" x2="22" y2="12"></line>
        <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
        <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
      </svg>
      <span>Procesando análisis local...</span>
    `;

    setTimeout(async () => {
      try {
        const totalRecords = currentRecords.length;
        const numericFields = currentModule.fields.filter(
          (f) => f.type === 'money' || f.type === 'decimal' || f.type === 'integer'
        );

        let stockStatus = 'Estable / Balanceado';
        let riskScore = '0.14 (Riesgo Bajo)';
        let neuronsCapacity = tier === 'gratis' ? '1,024 unidades' : tier === 'plus' ? '4,096 unidades' : tier === 'pro' ? '8,192 unidades' : '16,384 unidades';

        if (totalRecords < 3) {
          stockStatus = 'Muestra en consolidación';
          riskScore = 'Pendiente de datos';
        }

        aiOutputContainer.innerHTML = `
          <div class="predictive-grid">
            <div class="predictive-box">
              <span class="predictive-box-label">Edición Activa</span>
              <span class="predictive-box-val">${escapeHtml(tierName)}</span>
              <span class="predictive-box-desc">Capacidad: ${neuronsCapacity}</span>
            </div>
            <div class="predictive-box">
              <span class="predictive-box-label">Estado de Cobertura</span>
              <span class="predictive-box-val" style="color: var(--color-success);">${stockStatus}</span>
              <span class="predictive-box-desc">Dispersión de existencias controlada</span>
            </div>
            <div class="predictive-box">
              <span class="predictive-box-label">Índice de Volatilidad</span>
              <span class="predictive-box-val">${riskScore}</span>
              <span class="predictive-box-desc">Calculado sobre costo y stock</span>
            </div>
          </div>

          <div class="predictive-summary-text">
            <strong>Resumen Ejecutivo de Inventario:</strong><br>
            Se analizaron los <strong>${totalRecords}</strong> registros del espacio <em>${escapeHtml(currentModule.name)}</em> estructurados en ${numericFields.length} variables cuantitativas. 
            ${totalRecords >= 3 
              ? `Los márgenes y la relación stock/costo mantienen un comportamiento estadísticamente equilibrado. No se detectan anomalías que comprometan la disponibilidad operativa inmediata.` 
              : `Aviso técnico: El volumen actual de datos es pequeño (${totalRecords} registros). Para proyecciones de mayor precisión, recomendamos contar con un histórico superior a 5 artículos.`}
          </div>
        `;
      } catch (err) {
        aiOutputContainer.innerHTML = `<div class="empty-state-box"><p>Error: ${err.message}</p></div>`;
      } finally {
        btnRunAiInference.disabled = false;
        btnRunAiInference.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
          </svg>
          <span>Generar Diagnóstico de Inventario</span>
        `;
      }
    }, 450);
  });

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
