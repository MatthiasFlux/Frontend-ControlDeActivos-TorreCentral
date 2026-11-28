// Adaptador del frontend: el navegador recibe una cookie de sesión y Spring recibe el JWT.
import { randomBytes } from 'node:crypto';

const rutas = [
  [/^\/auth\/(login|registrar)$/, ['POST']],
  [/^\/usuarios\/me$/, ['GET']],
  [/^\/recursos$/, ['GET', 'POST']],
  [/^\/recursos\/\d+$/, ['GET', 'PUT', 'DELETE']],
  [/^\/solicitudes$/, ['GET', 'POST']],
  [/^\/solicitudes\/\d+$/, ['GET']],
  [/^\/solicitudes\/\d+\/(asignar|resolver)$/, ['PATCH']],
];

export function sessionProxy(base, secure = false) {
  const sesiones = new Map();
  const prefijo = '/torre-api';
  const cookie = (id, segundos) => 'tc_sesion=' + id + '; Path=' + prefijo + '; HttpOnly; SameSite=Strict; Max-Age=' + segundos + (secure ? '; Secure' : '');
  const limpiar = setInterval(() => {
    for (const [id, sesion] of sesiones) if (sesion.fin <= Date.now()) sesiones.delete(id);
  }, 60000);
  limpiar.unref();

  return async (req, res, next) => {
    const ruta = req.url.split('?')[0];
    if (!ruta.startsWith(prefijo + '/')) return next();
    const path = ruta.slice(prefijo.length);
    const id = /(?:^|;\s*)tc_sesion=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    const sesion = sesiones.get(id);
    const enviar = (status, datos) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(datos === undefined ? undefined : JSON.stringify(datos));
    };
    const cerrar = () => {
      sesiones.delete(id);
      res.setHeader('Set-Cookie', cookie('', 0));
    };
    try {
      if (req.method !== 'GET') {
        // Un formulario externo no puede enviar esta cabecera. El adaptador no habilita CORS.
        const origen = req.headers.origin;
        if (req.headers['x-torre-central'] !== '1' || (origen && new URL(origen).host !== req.headers.host))
          return enviar(403, { error: 'Origen de solicitud no permitido.' });
      }
      if (path === '/sesion/salir' && req.method === 'POST') {
        cerrar();
        return enviar(204);
      }
      if (!rutas.some(([patron, metodos]) => patron.test(path) && metodos.includes(req.method)))
        return enviar(404, { error: 'Ruta no disponible.' });
      const publica = path.startsWith('/auth/');
      if (!publica && (!sesion || sesion.fin <= Date.now())) {
        cerrar();
        return enviar(401, { error: 'La sesión terminó. Vuelve a ingresar.' });
      }
      const headers = { Accept: 'application/json' };
      if (!publica) headers.Authorization = 'Bearer ' + sesion.token;
      let body;
      if (['POST','PATCH','PUT'].includes(req.method)) {
        const partes = [];
        let total = 0;
        for await (const parte of req) {
          total += parte.length;
          if (total > 65536) return enviar(413, { error: 'Solicitud demasiado grande.' });
          partes.push(parte);
        }
        body = Buffer.concat(partes).toString();
        headers['Content-Type'] = 'application/json';
        if (path === '/auth/registrar') {
          let registro;
          try { registro = JSON.parse(body); } catch { return enviar(400, { error: 'Registro inválido.' }); }
          if (registro?.rol !== 'ARRENDATARIO') return enviar(403, { error: 'El alta pública es para arrendatarios.' });
        }
      }
      const upstream = await fetch(base.replace(/\/$/,'') + path, { method: req.method, headers, body,
        redirect: 'error', signal: AbortSignal.timeout(12000) });
      if (upstream.status === 204) return enviar(204);
      const datos = await upstream.json().catch(() => null);
      if (!upstream.ok) {
        if (upstream.status === 401 && !publica) cerrar();
        return enviar(upstream.status, { error: datos?.error || datos?.message || 'Error HTTP ' + upstream.status });
      }
      if (publica) {
        if (!datos?.token) return enviar(502, { error: 'Auth devolvió una respuesta incompleta.' });
        const { token, ...perfil } = datos;
        if (path === '/auth/login') {
          const exp = JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).exp;
          const segundos = Math.floor(Math.min(86400, exp - Date.now()/1000));
          if (!Number.isFinite(segundos) || segundos < 1) return enviar(502, { error: 'Auth devolvió un token sin vigencia.' });
          const nuevoId = randomBytes(32).toString('hex');
          sesiones.delete(id);
          sesiones.set(nuevoId, { token, fin: Date.now() + segundos * 1000 });
          res.setHeader('Set-Cookie', cookie(nuevoId, segundos));
        }
        return enviar(upstream.status, perfil);
      }
      if (datos === null) return enviar(502, { error: 'Respuesta inválida del Gateway.' });
      enviar(upstream.status, datos);
    } catch {
      enviar(502, { error: 'No se pudo completar la petición al Gateway. Comprueba que esté iniciado.' });
    }
  };
}
