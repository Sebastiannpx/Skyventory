document.addEventListener('DOMContentLoaded', async () => {
  const isolationEl = document.getElementById('isolation-status');
  const databaseEl = document.getElementById('database-status');
  const databaseDetailEl = document.getElementById('database-detail');
  const modulesContainer = document.getElementById('modules-container');
  const btnSeedDemo = document.getElementById('btn-seed-demo');
  const footerVersionEl = document.getElementById('footer-version');

  // 1. Verificación de Aislamiento de Contexto
  const isIsolated = (typeof window.require === 'undefined') && (typeof window.process === 'undefined');
  if (isIsolated) {
    isolationEl.textContent = 'Activo y Seguro';
    isolationEl.classList.add('active');
  } else {
    isolationEl.textContent = 'ADVERTENCIA: No aislado';
    isolationEl.style.color = 'var(--status-error)';
  }

  // 2. Información del Sistema y SQLite
  if (window.navaAPI) {
    try {
      const info = await window.navaAPI.getSystemInfo();
      databaseEl.textContent = 'Conectado (Local)';
      databaseEl.classList.add('active');
      databaseDetailEl.textContent = 'project_core_data.sqlite';
      footerVersionEl.textContent = `${info.appName} v${info.version}`;

      await loadModules();
    } catch (err) {
      databaseEl.textContent = 'Error de conexión';
      databaseEl.style.color = 'var(--status-error)';
      console.error(err);
    }
  }

  async function loadModules() {
    try {
      const list = await window.navaAPI.modules.list();
      renderModules(list);
    } catch (err) {
      modulesContainer.innerHTML = `<div class="empty-state">Error cargando módulos: ${err.message}</div>`;
    }
  }

  function renderModules(modules) {
    if (!modules || modules.length === 0) {
      modulesContainer.innerHTML = `
        <div class="empty-state">
          No hay módulos creados aún. Haz clic en <strong>+ Crear Módulos de Prueba</strong> para generar estructuras de ejemplo.
        </div>
      `;
      return;
    }

    modulesContainer.innerHTML = modules.map((m) => `
      <div class="module-card" data-module-id="${m.id}" data-module-name="${m.name}">
        <div class="module-card-left">
          <div class="module-icon-badge">${m.icon === 'gem' ? '💎' : m.icon === 'dumbbell' ? '🏋️' : '📦'}</div>
          <div>
            <div class="module-title">${m.name}</div>
            <div class="module-desc">${m.description || 'Sin descripción'}</div>
          </div>
        </div>
        <div class="module-stats">
          <span class="module-stat-pill"><strong>${m.fieldCount}</strong> campos</span>
          <span class="module-stat-pill"><strong>${m.recordCount}</strong> registros</span>
          <button class="btn-analyze" data-id="${m.id}">Analizar 📊</button>
        </div>
      </div>
      <div id="stats-panel-${m.id}" class="stats-panel" style="display: none;"></div>
    `).join('');

    // Eventos para analizar métricas
    document.querySelectorAll('.btn-analyze').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const modId = btn.getAttribute('data-id');
        const panel = document.getElementById(`stats-panel-${modId}`);

        if (panel.style.display === 'block') {
          panel.style.display = 'none';
          btn.textContent = 'Analizar 📊';
          return;
        }

        btn.textContent = 'Calculando...';
        panel.style.display = 'block';
        panel.innerHTML = '<div class="loading-stats">Calculando estadísticas deterministas...</div>';

        try {
          const modDetail = await window.navaAPI.modules.get(modId);
          const numericFields = modDetail.fields.filter(
            (f) => f.type === 'money' || f.type === 'decimal' || f.type === 'integer'
          );

          if (numericFields.length === 0) {
            panel.innerHTML = '<div class="stats-empty">Este módulo no tiene campos numéricos para analizar.</div>';
            btn.textContent = 'Ocultar ▲';
            return;
          }

          // Tomar el primer campo numérico relevante
          const targetField = numericFields[0];
          const result = await window.navaAPI.analytics.getFieldStats(modId, targetField.key);
          const { stats, trend } = result;

          panel.innerHTML = `
            <div class="stats-grid">
              <div class="stat-box">
                <span class="stat-label">Campo Analizado</span>
                <span class="stat-val">${targetField.name}</span>
              </div>
              <div class="stat-box">
                <span class="stat-label">Total Suma</span>
                <span class="stat-val">${stats.sum}</span>
              </div>
              <div class="stat-box">
                <span class="stat-label">Promedio (Media)</span>
                <span class="stat-val">${stats.mean}</span>
              </div>
              <div class="stat-box">
                <span class="stat-label">Mediana</span>
                <span class="stat-val">${stats.median}</span>
              </div>
              <div class="stat-box">
                <span class="stat-label">Desv. Estándar</span>
                <span class="stat-val">${stats.stdDev}</span>
              </div>
              <div class="stat-box">
                <span class="stat-label">Tendencia Lineal</span>
                <span class="stat-val ${trend.trendDirection === 'upward' ? 'trend-up' : trend.trendDirection === 'downward' ? 'trend-down' : ''}">
                  ${trend.trendDirection === 'upward' ? '↗ Creciente' : trend.trendDirection === 'downward' ? '↘ Decreciente' : '→ Estable'} (${trend.growthRatePct}%)
                </span>
              </div>
            </div>
          `;
          btn.textContent = 'Ocultar ▲';
        } catch (err) {
          panel.innerHTML = `<div class="stats-error">Error al calcular: ${err.message}</div>`;
          btn.textContent = 'Analizar 📊';
        }
      });
    });
  }

  // Botón para crear módulos de demostración (Joyería y Gimnasio)
  if (btnSeedDemo) {
    btnSeedDemo.addEventListener('click', async () => {
      btnSeedDemo.disabled = true;
      btnSeedDemo.textContent = 'Creando...';

      try {
        // Crear módulo 1: Joyería
        const joyeria = await window.navaAPI.modules.create(
          {
            name: 'Encargos de Joyería',
            description: 'Metales, pesos brutos, mermas calculadas y costos',
            icon: 'gem'
          },
          [
            { name: 'Cliente', key: 'cliente', type: 'text', required: true },
            { name: 'Metal', key: 'metal', type: 'text', required: true },
            { name: 'Peso Bruto (g)', key: 'peso_bruto', type: 'decimal', required: true },
            { name: 'Merma (%)', key: 'merma_porc', type: 'decimal', defaultValue: 3.5 },
            { name: 'Costo Final', key: 'costo', type: 'money', required: true }
          ]
        );

        // Insertar un registro de muestra
        await window.navaAPI.records.create(joyeria.id, {
          cliente: 'Elena Gómez',
          metal: 'Oro 18k',
          peso_bruto: 14.2,
          merma_porc: 4.0,
          costo: 1850.5
        });

        // Crear módulo 2: Gimnasio
        const gym = await window.navaAPI.modules.create(
          {
            name: 'Socios de Gimnasio',
            description: 'Membresías activas, cuotas y renovaciones',
            icon: 'dumbbell'
          },
          [
            { name: 'Nombre Socio', key: 'socio', type: 'text', required: true },
            { name: 'Membresía', key: 'membresia', type: 'text', required: true },
            { name: 'Cuota Mensual', key: 'cuota', type: 'money', required: true }
          ]
        );

        await window.navaAPI.records.create(gym.id, {
          socio: 'Marcos Ruiz',
          membresia: 'Plan VIP Anual',
          cuota: 65.0
        });

        await loadModules();
      } catch (err) {
        alert('Aviso: ' + (err.message || 'Error al crear'));
      } finally {
        btnSeedDemo.disabled = false;
        btnSeedDemo.textContent = '+ Crear Módulos de Prueba';
      }
    });
  }
});
