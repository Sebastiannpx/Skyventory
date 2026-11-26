const http = require('node:http');
const dgram = require('node:dgram');
const os = require('node:os');

/**
 * Skyventory Desktop V2.0.0 - Servidor LAN Local (HTTP + UDP Discovery)
 * Estudio: Nava Lab
 */

const DEFAULT_HTTP_PORT = 43211;
const DEFAULT_UDP_PORT = 43210;

class LanServer {
  constructor({ deviceService, syncService, port = DEFAULT_HTTP_PORT, udpPort = DEFAULT_UDP_PORT }) {
    this.deviceService = deviceService;
    this.syncService = syncService;
    this.port = port;
    this.udpPort = udpPort;
    this.httpServer = null;
    this.udpSocket = null;
    this.isRunning = false;
  }

  /**
   * Obtiene la dirección IPv4 local activa de la máquina en la red Wi-Fi / Ethernet
   */
  getLocalIpAddress() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        // Filtrar IPv4 internas (127.0.0.1) y buscar adaptadores LAN reales
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
    return '127.0.0.1';
  }

  /**
   * Inicia el servidor HTTP y el beacon de descubrimiento UDP
   */
  start() {
    return new Promise((resolve, reject) => {
      if (this.isRunning) {
        return resolve({ host: this.getLocalIpAddress(), port: this.port, status: 'ALREADY_RUNNING' });
      }

      this.httpServer = http.createServer((req, res) => this._handleHttpRequest(req, res));

      this.httpServer.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          // Intentar en el siguiente puerto si está ocupado
          this.port += 1;
          this.httpServer.listen(this.port, '0.0.0.0');
        } else {
          reject(err);
        }
      });

      this.httpServer.listen(this.port, '0.0.0.0', () => {
        this.isRunning = true;
        this._startUdpDiscovery();
        resolve({
          host: this.getLocalIpAddress(),
          port: this.port,
          status: 'RUNNING'
        });
      });
    });
  }

  /**
   * Detiene los servicios de red
   */
  stop() {
    return new Promise((resolve) => {
      if (this.udpSocket) {
        try {
          this.udpSocket.close();
        } catch (_) {}
        this.udpSocket = null;
      }

      if (this.httpServer) {
        this.httpServer.close(() => {
          this.isRunning = false;
          resolve({ status: 'STOPPED' });
        });
        this.httpServer = null;
      } else {
        this.isRunning = false;
        resolve({ status: 'STOPPED' });
      }
    });
  }

  /**
   * Descubrimiento UDP: Responde a paquetes broadcast de Skyventory Mobile
   */
  _startUdpDiscovery() {
    try {
      this.udpSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

      this.udpSocket.on('message', (msg, rinfo) => {
        try {
          const payload = JSON.parse(msg.toString('utf-8'));
          if (payload && payload.cmd === 'DISCOVER_SKYVENTORY') {
            const response = Buffer.from(JSON.stringify({
              service: 'SKYVENTORY_DESKTOP',
              version: '2.3.0',
              serverName: 'Skyventory Desktop Server',
              host: this.getLocalIpAddress(),
              port: this.port
            }));

            this.udpSocket.send(response, rinfo.port, rinfo.address, (err) => {
              if (err) console.error('[LAN UDP] Error respondiendo discovery:', err.message);
            });
          }
        } catch (_) {
          // Ignorar paquetes que no sean JSON válido
        }
      });

      this.udpSocket.on('error', (err) => {
        console.warn('[LAN UDP Warning]', err.message);
      });

      this.udpSocket.bind(this.udpPort, '0.0.0.0');
    } catch (e) {
      console.warn('[LAN UDP Discovery disabled]', e.message);
    }
  }

  /**
   * Enrutador y despachador de peticiones HTTP
   */
  async _handleHttpRequest(req, res) {
    // Configurar cabeceras CORS para permitir llamadas seguras desde Mobile
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Device-Id, X-Pairing-Token');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    try {
      // 1. Health & Discovery check
      if (req.method === 'GET' && pathname === '/api/v1/health') {
        return this._sendJson(res, 200, {
          status: 'ONLINE',
          app: 'Skyventory Desktop',
          version: '2.3.0',
          serverTime: new Date().toISOString()
        });
      }

      // 2. Pairing: Handshake inicial con código de 24 caracteres
      if (req.method === 'POST' && pathname === '/api/v1/pairing/request') {
        const body = await this._readJsonBody(req);
        const result = this.deviceService.pairDevice({
          rawCode: body.code || body.pairing_code,
          deviceId: body.device_id || body.deviceId,
          employeeName: body.employee_name || body.employeeName
        });
        return this._sendJson(res, 200, {
          success: true,
          message: 'Dispositivo vinculado exitosamente.',
          data: result
        });
      }

      // 3. Autenticación de dispositivo para rutas protegidas
      const deviceId = req.headers['x-device-id'];
      const token = req.headers['x-pairing-token'];
      const device = this.deviceService.authenticateDevice(deviceId, token);

      if (!device) {
        return this._sendJson(res, 401, {
          success: false,
          error: 'UNAUTHORIZED_DEVICE',
          message: 'Dispositivo no autorizado o credenciales de vinculación inválidas.'
        });
      }

      // 4. Catálogo de productos para cache offline en Mobile
      if (req.method === 'GET' && pathname === '/api/v1/products') {
        const catalog = this.syncService.getProductsCatalog();
        return this._sendJson(res, 200, {
          success: true,
          products: catalog,
          count: catalog.length
        });
      }

      // 5. Sincronización de Operaciones Offline (Lote e Idempotencia)
      if (req.method === 'POST' && pathname === '/api/v1/sync') {
        const body = await this._readJsonBody(req);
        const operations = Array.isArray(body) ? body : (body.operations || []);
        const results = this.syncService.processOperationsBatch(device, operations);

        if (typeof this.onSyncCallback === 'function') {
          try {
            this.onSyncCallback({ device, results });
          } catch (_) {}
        }

        return this._sendJson(res, 200, {
          success: true,
          deviceId: device.id,
          employeeName: device.employeeName,
          processedCount: results.length,
          results
        });
      }

      // Endpoint no encontrado
      return this._sendJson(res, 404, {
        success: false,
        error: 'NOT_FOUND',
        message: `Ruta "${pathname}" no encontrada.`
      });
    } catch (err) {
      console.error(`[LAN Server Error] ${pathname}:`, err.message);
      return this._sendJson(res, 400, {
        success: false,
        error: 'BAD_REQUEST',
        message: err.message
      });
    }
  }

  _readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 5 * 1024 * 1024) { // Límite de 5 MB por lote
          reject(new Error('Cuerpo de la petición demasiado grande'));
        }
      });
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch (e) {
          reject(new Error('JSON malformado en la petición'));
        }
      });
      req.on('error', reject);
    });
  }

  _sendJson(res, statusCode, data) {
    const json = JSON.stringify(data);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(json)
    });
    res.end(json);
  }
}

module.exports = {
  LanServer,
  DEFAULT_HTTP_PORT,
  DEFAULT_UDP_PORT
};

