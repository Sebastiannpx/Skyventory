# Project Core

> Plataforma de escritorio multipropósito, modular, local-first y preparada para analítica e inteligencia artificial local.
> Desarrollado por **Nava Lab**.

---

## 1. Visión y Principios
- **Local-first**: Todos los datos se procesan y almacenan de forma local. No hay dependencia obligatoria de internet ni de APIs de pago.
- **Modularidad Real**: El usuario define módulos, campos, relaciones y reglas mediante configuración y metadatos (no código ad-hoc por industria).
- **Rendimiento**: Diseñado para funcionar eficientemente en PCs estándar con Windows sin requerir GPU dedicada.
- **Seguridad**: Proceso de renderizado aislado (`contextIsolation: true`), comunicación IPC controlada con `contextBridge`, y Content Security Policy (CSP) activa.

---

## 2. Estructura del Proyecto

```text
Project ND/
├── .gitignore               # Archivos ignorados por Git
├── package.json             # Configuración del proyecto y scripts
├── src/
│   ├── main/                # Proceso principal de Electron (ciclo de vida, ventanas)
│   │   └── index.js
│   ├── preload/             # Puente seguro (contextBridge)
│   │   └── index.js
│   ├── renderer/            # Interfaz de usuario (HTML/CSS/JS desacoplado de Node)
│   │   ├── index.html
│   │   ├── css/main.css
│   │   └── js/app.js
│   ├── core/                # Servicios centrales y lógica de validación (Fase 2+)
│   ├── modules/             # Motor genérico de módulos y relaciones (Fase 2+)
│   ├── database/            # Migraciones y repositorios SQLite (Fase 2+)
│   └── analytics/           # Cálculos estadísticos deterministas (Fase 3+)
├── ai/                      # Entorno Python e inferencia de IA local (Fase 4+)
├── tests/                   # Pruebas unitarias e integración
│   └── architecture.test.js
├── assets/                  # Recursos gráficos
└── docs/                    # Documentación de arquitectura y decisiones
```

---

## 3. Requisitos y Configuración

### Requisitos Previos:
- **Node.js** (v20 o superior recomendado; probado en v24.19.0).
- **Git**.

### Instalación de Dependencias:
```bash
npm install
```
*(Nota en Windows PowerShell: si `npm` presenta problemas de directivas de ejecución, ejecutar como `npm.cmd install`)*.

---

## 4. Comandos Disponibles

### Iniciar la aplicación en modo desarrollo:
```bash
npm start
```
*(o `npm.cmd start`)*

### Ejecutar las pruebas automatizadas:
```bash
npm test
```
*(o `npm.cmd test`)*

---

## 5. Matriz de Planes e Inferencia Neuronal Local
La plataforma está diseñada para admitir inferencia local escalonada según el plan seleccionado:

| Plan | Capacidad Neuronal Base | Inferencia Local |
| :--- | :--- | :--- |
| **Gratis** | **1k neuronas** (~1,024 unidades) | Detección básica de anomalías y tendencias en cualquier CPU. |
| **Plus** | **4k neuronas** (~4,096 unidades) | Correlaciones multivariable y análisis de patrones. |
| **Pro** | **8k neuronas** (~8,192 unidades) | Modelado no lineal avanzado y proyecciones de demanda. |
| **Ultra** | **16k neuronas** (~16,384 unidades) | Red neuronal profunda de alta capacidad analítica. |

---

## 6. Estado Actual de Desarrollo

### Fase 1: Arquitectura Base y Entorno Seguro (Completada)
- [x] Repositorio Git inicializado con `.gitignore` exhaustivo.
- [x] Estructura modular de carpetas creada.
- [x] Ventana de Electron funcional con aislamiento estricto y sandbox.
- [x] Puente seguro IPC implementado vía `navaAPI` en preload.
- [x] Content Security Policy (CSP) activa en la interfaz.

### Fase 2: Motor de Módulos Dinámicos y Persistencia SQLite (Completada)
- [x] Integración de SQLite nativo (`node:sqlite DatabaseSync`) con WAL mode y claves foráneas.
- [x] Sistema de migraciones versionado (`_migrations`, `_modules`, `_fields`, `_records`, `_relationships`).
- [x] Validación estricta y coerción de tipos (`text`, `integer`, `decimal`, `date`, `boolean`, `money`, `relation`).
- [x] Relaciones indexadas entre registros de distintos módulos (1:N, N:M).
- [x] Canales IPC seguros para creación y consulta de módulos y registros.
- [x] Interfaz con visualización de módulos dinámicos y generación de casos de prueba.

### Fase 3: Motor Estadístico Determinista y Feature Engineering (Completada)
- [x] Servicio analítico exacto en `src/analytics/index.js` (media, mediana, varianza, desviación estándar, rango).
- [x] Regresión lineal por mínimos cuadrados para cálculo de pendiente y dirección de tendencia (`upward`, `downward`, `stable`).
- [x] Extractor y normalizador de matrices de características numéricas (`extractFeatureMatrix`) listo para alimentar a Python.
- [x] Canales IPC seguros (`analytics:field-stats`, `analytics:extract-matrix`) expuestos en `preload`.
- [x] Panel interactivo de estadísticas en la interfaz de usuario.
- [x] Suite de 17 pruebas automatizadas pasando al 100%.
