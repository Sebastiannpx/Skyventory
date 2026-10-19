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

## 5. Estado Actual: Fase 1 (Completada)
- [x] Repositorio Git inicializado con `.gitignore` exhaustivo.
- [x] Estructura modular de carpetas creada.
- [x] Ventana de Electron funcional con aislamiento estricto y sandbox.
- [x] Puente seguro IPC implementado vía `navaAPI` en preload.
- [x] Interfaz inicial con Content Security Policy (CSP) y diagnóstico en tiempo real.
- [x] Pruebas automatizadas de arquitectura y seguridad pasando con éxito.
