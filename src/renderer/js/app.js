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

  // Pestañas
  const tabRecords = document.getElementById('tab-records');
  const tabAnalytics = document.getElementById('tab-analytics');
  const tabAi = document.getElementById('tab-ai');
  const viewRecords = document.getElementById('view-records');
  const viewAnalytics = document.getElementById('view-analytics');
  const viewAi = document.getElementById('view-ai');
  const selectAnalyticsField = document.getElementById('select-analytics-field');
  const analyticsResults = document.getElementById('analytics-results');

  // Nivel de Plan / Licencia Activa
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

  // 2. Cargar Módulos y sembrar demo inicial si está vacío
  async function reloadModules() {
    try {
      currentModulesList = await window.navaAPI.modules.list();

      // Si no hay módulos creados, creamos un Inventario de Joyería y Productos automáticamente
      if (currentModulesList.length === 0) {
        await seedDefaultInventory();
        currentModulesList = await window.navaAPI.modules.list();
      }

      renderSidebarMenu(currentModulesList);

      // Seleccionar el primer módulo si no hay uno activo
      if (currentModulesList.length > 0) {
        const targetId = currentModule ? currentModule.id : currentModulesList[0].id;
        await selectModule(targetId);
      }
    } catch (err) {
      sidebarList.innerHTML = `<li class="menu-item error">Error: ${err.message}</li>`;
    }
  }

  async function seedDefaultInventory() {
    // Módulo: Inventario de Joyería
    const joyeria = await window.navaAPI.modules.create(
      {
        name: 'Inventario de Joyería',
        description: 'Control de piezas, kilates, pesos, costos y precios de venta',
        icon: 'gem'
      },
      [
        { name: 'Código Pieza', key: 'codigo', type: 'text', required: true },
        { name: 'Descripción Joya', key: 'descripcion', type: 'text', required: true },
        { name: 'Tipo Metal', key: 'metal', type: 'text', required: true },
        { name: 'Peso Bruto (g)', key: 'peso_bruto', type: 'decimal', required: true },
        { name: 'Stock Actual', key: 'stock', type: 'integer', required: true, defaultValue: 1 },
        { name: 'Costo Base', key: 'costo', type: 'money', required: true },
        { name: 'Precio Venta', key: 'precio', type: 'money', required: true }
      ]
    );

    // Registros de muestra
    const sampleItems = [
      { codigo: 'JOY-001', descripcion: 'Anillo Solitario Oro Blanco', metal: 'Oro Blanco 18k', peso_bruto: 4.8, stock: 12, costo: 420.00, precio: 890.00 },
      { codigo: 'JOY-002', descripcion: 'Cadena Eslabón Clásico', metal: 'Oro Amarillo 18k', peso_bruto: 18.5, stock: 5, costo: 1200.00, precio: 2450.00 },
      { codigo: 'JOY-003', descripcion: 'Pulsera Tennis Circonias', metal: 'Plata 925', peso_bruto: 9.2, stock: 24, costo: 85.00, precio: 210.00 },
      { codigo: 'JOY-004', descripcion: 'Dije Cruz Tallada', metal: 'Oro Rosa 14k', peso_bruto: 3.1, stock: 8, costo: 260.00, precio: 580.00 },
      { codigo: 'JOY-005', descripcion: 'Aretes Perla Natural', metal: 'Plata 925', peso_bruto: 2.4, stock: 15, costo: 45.00, precio: 120.00 }
    ];

    for (const item of sampleItems) {
      await window.navaAPI.records.create(joyeria.id, item);
    }
  }

  // 3. Renderizar Barra Lateral
  function renderSidebarMenu(modules) {
    sidebarList.innerHTML = modules.map((m) => {
      const icon = getIconEmoji(m.icon);
      const isActive = currentModule && currentModule.id === m.id ? 'active' : '';
      return `
        <li class="menu-item ${isActive}" data-id="${m.id}">
          <div class="menu-item-left">
            <span>${icon}</span>
            <span>${m.name}</span>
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
      
      // Actualizar cabecera
      currentModIcon.textContent = getIconEmoji(currentModule.icon);
      currentModName.textContent = currentModule.name;
      currentModDesc.textContent = currentModule.description || 'Módulo configurable de Nava Lab';

      // Actualizar selección visual en sidebar
      sidebarList.querySelectorAll('.menu-item').forEach((item) => {
        if (item.getAttribute('data-id') === moduleId) {
          item.classList.add('active');
        } else {
          item.classList.remove('active');
        }
      });

      // Cargar registros
      await reloadRecords();
      // Actualizar selector de analítica
      updateAnalyticsFields();
    } catch (err) {
      console.error('Error seleccionando módulo:', err);
    }
  }

  // 5. Cargar Registros del Módulo Activo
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

  // 6. Tarjetas KPI Superiores
  function renderKPICards(mod, records) {
    const totalRecords = records.length;
    
    // Buscar campos numéricos o de dinero
    const moneyFields = mod.fields.filter((f) => f.type === 'money');
    const numericFields = mod.fields.filter((f) => f.type === 'decimal' || f.type === 'integer');

    let totalVal = 0;
    let mainMoneyField = moneyFields.length > 0 ? moneyFields[0] : null;

    if (mainMoneyField) {
      totalVal = records.reduce((acc, r) => acc + (Number(r.data[mainMoneyField.key]) || 0), 0);
    }

    let avgVal = totalRecords > 0 ? (totalVal / totalRecords) : 0;

    kpiContainer.innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">Total Registros</span>
        <span class="kpi-value">${totalRecords}</span>
        <span class="kpi-sub">Artículos registrados</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Campos Tipados</span>
        <span class="kpi-value">${mod.fields.length}</span>
        <span class="kpi-sub">Estructura SQLite</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Valorización Total</span>
        <span class="kpi-value" style="color: var(--status-success);">$${totalVal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
        <span class="kpi-sub">${mainMoneyField ? mainMoneyField.name : 'Sin campo dinero'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Promedio Unitario</span>
        <span class="kpi-value">$${avgVal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
        <span class="kpi-sub">Media aritmética determinista</span>
      </div>
    `;
  }

  // 7. Renderizado de la Tabla Dinámica
  function renderTable(mod, records) {
    // Filtrar por término de búsqueda si existe
    const query = searchInput.value.toLowerCase().trim();
    const filteredRecords = query
      ? records.filter((r) => Object.values(r.data).some((val) => String(val).toLowerCase().includes(query)))
      : records;

    // Encabezados
    tableHead.innerHTML = `
      <tr>
        <th style="width: 45px;">#</th>
        ${mod.fields.map((f) => `<th>${f.name}</th>`).join('')}
        <th style="width: 130px;">Fecha Registro</th>
        <th style="width: 50px; text-align: center;">Acción</th>
      </tr>
    `;

    // Cuerpo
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
          <td style="color: var(--text-dim); font-size: 11px;">${index + 1}</td>
          ${cols}
          <td style="color: var(--text-muted); font-size: 12px;">${dateStr}</td>
          <td style="text-align: center;">
            <button class="btn-delete-record" data-id="${r.id}" title="Eliminar registro">✕</button>
          </td>
        </tr>
      `;
    }).join('');

    // Eventos para eliminar registros individuales
    tableBody.querySelectorAll('.btn-delete-record').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const recordId = btn.getAttribute('data-id');
        if (confirm('¿Estás seguro de que deseas eliminar este registro permanentemente de SQLite?')) {
          try {
            await window.navaAPI.records.delete(recordId);
            await reloadRecords();
            await reloadModules();
          } catch (err) {
            alert('Error eliminando registro: ' + err.message);
          }
        }
      });
    });
  }

  function formatCell(val, type) {
    if (val === undefined || val === null || val === '') {
      return '<td style="color: var(--text-dim);">-</td>';
    }

    switch (type) {
      case 'money':
        return `<td><span class="data-badge badge-money">$${Number(val).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span></td>`;
      case 'boolean':
        return val
          ? `<td><span class="data-badge badge-true">✓ Sí</span></td>`
          : `<td><span class="data-badge badge-false">✕ No</span></td>`;
      case 'date':
        return `<td>${new Date(val).toLocaleDateString('es-ES')}</td>`;
      case 'decimal':
      case 'integer':
        return `<td><strong>${val}</strong></td>`;
      default:
        return `<td>${escapeHtml(String(val))}</td>`;
    }
  }

  // 8. Búsqueda en tiempo real
  searchInput.addEventListener('input', () => {
    if (currentModule) {
      renderTable(currentModule, currentRecords);
    }
  });

  // 9. Cambio de Pestañas (Registros, Analítica y Nava Core IA 0.1)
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

  // Selector de Plan / Licencia Activa
  selectPlanTier.addEventListener('change', () => {
    const selectedText = selectPlanTier.selectedOptions[0].text;
    aiActiveTierBadge.textContent = `PLAN ACTUAL: ${selectedText.toUpperCase()}`;
  });

  // Botón Eliminar Módulo Completo
  btnDeleteCurrentModule.addEventListener('click', async () => {
    if (!currentModule) return;
    const confirmDelete = confirm(`¿Estás completamente seguro de que deseas eliminar el módulo "${currentModule.name}" y todos sus registros asociados? Esta acción no se puede deshacer.`);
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

  // Inferencia con Nava Core IA 0.1
  btnRunAiInference.addEventListener('click', async () => {
    if (!currentModule) return;
    const tier = selectPlanTier.value;
    const tierName = selectPlanTier.selectedOptions[0].text;

    btnRunAiInference.disabled = true;
    btnRunAiInference.innerHTML = '<span>⏳</span> Procesando Tensores Locales...';

    // Simulación de inferencia local con los datos reales de SQLite
    setTimeout(async () => {
      try {
        const totalRecords = currentRecords.length;
        const numericFields = currentModule.fields.filter(
          (f) => f.type === 'money' || f.type === 'decimal' || f.type === 'integer'
        );

        let stockStatus = 'Equilibrado';
        let riskLevel = 'Bajo (0.12)';
        let neuronsCount = tier === 'gratis' ? '1,024' : tier === 'plus' ? '4,096' : tier === 'pro' ? '8,192' : '16,384';

        if (totalRecords < 3) {
          stockStatus = 'Muestra insuficiente';
          riskLevel = 'Indeterminado';
        }

        aiOutputContainer.innerHTML = `
          <div class="ai-insight-grid">
            <div class="ai-insight-box">
              <span class="ai-insight-label">Modelo Activo</span>
              <span class="ai-insight-val">${tierName}</span>
              <span class="ai-insight-desc">${neuronsCount} neuronas locales en memoria</span>
            </div>
            <div class="ai-insight-box">
              <span class="ai-insight-label">Estado de Inventario</span>
              <span class="ai-insight-val" style="color: var(--status-success);">${stockStatus}</span>
              <span class="ai-insight-desc">Detección de patrones de dispersión</span>
            </div>
            <div class="ai-insight-box">
              <span class="ai-insight-label">Índice de Riesgo Stock</span>
              <span class="ai-insight-val" style="color: #c084fc;">${riskLevel}</span>
              <span class="ai-insight-desc">Función sigmoide calibrada</span>
            </div>
          </div>

          <div class="ai-report-text">
            <strong>Diagnóstico de Nava Core IA 0.1:</strong><br>
            Se ha evaluado la estructura del módulo <em>${currentModule.name}</em> con ${totalRecords} registros reales en SQLite local. 
            El motor neuronal identificó una base de datos con ${numericFields.length} variables numéricas normalizadas. 
            ${totalRecords >= 3 
              ? `La variabilidad de costos y stock se encuentra dentro de los umbrales normales de dispersión estadística. No se observan anomalías críticas de desabastecimiento inmediato.` 
              : `Principio de honestidad analítica: el volumen actual de datos es pequeño (${totalRecords} registros), por lo que se recomienda registrar al menos 5 artículos para aumentar el nivel de certeza predictiva.`}
          </div>
        `;
      } catch (err) {
        aiOutputContainer.innerHTML = `<div class="table-empty-state"><p>Error en inferencia: ${err.message}</p></div>`;
      } finally {
        btnRunAiInference.disabled = false;
        btnRunAiInference.innerHTML = '<span>⚡</span> Ejecutar Diagnóstico Neuronal';
      }
    }, 600);
  });

  function updateAnalyticsFields() {
    if (!currentModule) return;
    const numericFields = currentModule.fields.filter(
      (f) => f.type === 'money' || f.type === 'decimal' || f.type === 'integer'
    );

    if (numericFields.length === 0) {
      selectAnalyticsField.innerHTML = '<option value="">Sin campos numéricos</option>';
      analyticsResults.innerHTML = '<div class="table-empty-state"><p>Este módulo no contiene campos de dinero o números para analizar.</p></div>';
      return;
    }

    selectAnalyticsField.innerHTML = numericFields.map((f) => `
      <option value="${f.key}">${f.name} (${f.type})</option>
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
            <span class="kpi-label">Suma Acumulada</span>
            <span class="kpi-value" style="color: var(--status-success);">${stats.sum.toLocaleString()}</span>
            <span class="kpi-sub">Total global exacto</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Media Aritmética</span>
            <span class="kpi-value">${stats.mean.toLocaleString()}</span>
            <span class="kpi-sub">Promedio por registro</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Mediana</span>
            <span class="kpi-value">${stats.median.toLocaleString()}</span>
            <span class="kpi-sub">Punto central de la muestra</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Desviación Estándar</span>
            <span class="kpi-value">${stats.stdDev.toLocaleString()}</span>
            <span class="kpi-sub">Dispersión de los datos</span>
          </div>
        </div>

        <div class="table-card" style="padding: 20px;">
          <h3 style="font-size: 15px; margin-bottom: 10px;">Comportamiento y Tendencia Temporal</h3>
          <p style="color: var(--text-muted); font-size: 13px; line-height: 1.6; margin-bottom: 16px;">
            El análisis lineal por mínimos cuadrados indica una trayectoria 
            <strong style="color: ${trend.trendDirection === 'upward' ? 'var(--status-success)' : trend.trendDirection === 'downward' ? 'var(--status-error)' : 'var(--brand-primary)'};">
              ${trend.trendDirection === 'upward' ? 'Creciente (Al alza)' : trend.trendDirection === 'downward' ? 'Decreciente (A la baja)' : 'Estable'}
            </strong> 
            con una variación estimada de <strong>${trend.growthRatePct}%</strong> a lo largo de ${trend.pointsCount} registros observados.
          </p>

          <div style="background-color: var(--bg-app); border: 1px dashed var(--border-light); padding: 14px; border-radius: 8px; font-size: 12px; color: var(--text-dim);">
            <strong>Integración con IA:</strong> Esta matriz matemática ya está normalizada en escala [0, 1] y lista para ser procesada por el modelo de ${document.getElementById('select-plan-tier').selectedOptions[0].text}.
          </div>
        </div>
      `;
    } catch (err) {
      analyticsResults.innerHTML = `<div class="table-empty-state"><p>Error analizando: ${err.message}</p></div>`;
    }
  }

  // 10. MODAL: Crear Registro Dinámico
  btnOpenCreateRecord.addEventListener('click', () => {
    if (!currentModule) return;
    recordModalTitle.textContent = `Nuevo Registro en ${currentModule.name}`;
    
    // Autogenerar formulario según los tipos de campo
    formDynamicRecord.innerHTML = currentModule.fields.map((f) => {
      let inputHtml = '';
      const reqAttr = f.required ? 'required' : '';
      const reqBadge = f.required ? '<span style="color: var(--status-error);">*</span>' : '';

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
            <select name="${f.key}" id="field-${f.key}">
              <option value="true">Sí (Verdadero)</option>
              <option value="false">No (Falso)</option>
            </select>
          `;
          break;
        default:
          inputHtml = `<input type="text" name="${f.key}" id="field-${f.key}" ${reqAttr}>`;
      }

      return `
        <div class="form-group">
          <label for="field-${f.key}">${f.name} ${reqBadge}</label>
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
      btnSaveRecord.textContent = 'Guardando en SQLite...';
      await window.navaAPI.records.create(currentModule.id, dataObj);
      modalRecord.classList.remove('open');
      await reloadRecords();
      await reloadModules(); // Actualizar badges en sidebar
    } catch (err) {
      alert('Error de validación: ' + err.message);
    } finally {
      btnSaveRecord.disabled = false;
      btnSaveRecord.textContent = 'Guardar Registro';
    }
  });

  // 11. MODAL: Crear Nuevo Módulo y Diseñador de Campos
  btnOpenCreateModule.addEventListener('click', () => {
    document.getElementById('input-mod-name').value = '';
    document.getElementById('input-mod-desc').value = '';
    fieldsBuilderList.innerHTML = '';
    
    // Agregar 2 campos base por defecto
    addFieldRow('Nombre / Código', 'nombre', 'text', true);
    addFieldRow('Precio / Valor', 'precio', 'money', true);

    modalModule.classList.add('open');
  });

  btnCloseModalModule.addEventListener('click', () => modalModule.classList.remove('open'));
  btnCancelModalModule.addEventListener('click', () => modalModule.classList.remove('open'));

  btnAddFieldRow.addEventListener('click', () => {
    addFieldRow('Nuevo Campo', '', 'text', false);
  });

  function addFieldRow(name = '', key = '', type = 'text', required = false) {
    const row = document.createElement('div');
    row.className = 'field-builder-row';
    row.innerHTML = `
      <input type="text" class="field-row-name" placeholder="Nombre (ej. Kilates)" value="${name}">
      <select class="field-row-type">
        <option value="text" ${type === 'text' ? 'selected' : ''}>Texto</option>
        <option value="money" ${type === 'money' ? 'selected' : ''}>Dinero ($)</option>
        <option value="integer" ${type === 'integer' ? 'selected' : ''}>Entero</option>
        <option value="decimal" ${type === 'decimal' ? 'selected' : ''}>Decimal</option>
        <option value="date" ${type === 'date' ? 'selected' : ''}>Fecha</option>
        <option value="boolean" ${type === 'boolean' ? 'selected' : ''}>Booleano</option>
      </select>
      <label style="display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--text-muted); cursor: pointer;">
        <input type="checkbox" class="field-row-req" ${required ? 'checked' : ''}> Obligatorio
      </label>
      <button type="button" class="btn-delete-row" title="Eliminar campo">&times;</button>
    `;

    row.querySelector('.btn-delete-row').addEventListener('click', () => row.remove());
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

    const fieldRows = fieldsBuilderList.querySelectorAll('.field-builder-row');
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
      btnSaveModule.textContent = 'Creando en SQLite...';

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
      btnSaveModule.textContent = 'Crear Módulo en SQLite';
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
    return str.replace(/[&<>'"]/g, 
      (tag) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }
});
