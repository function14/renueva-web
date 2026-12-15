import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { leerSesion, renovarSesion, cerrarSesion } from './auth.js';
import { esperarGuardado, sincronizar } from './db.js';
import { ErrorNegocio } from './negocio.js';
import { publico } from './rutas/publico.js';
import { sesion } from './rutas/sesion.js';
import { admin } from './rutas/admin.js';
import { whatsapp, botApi, adminBot, conector } from './rutas/bot.js';
import { crm, usuarios, seguridad } from './rutas/crm.js';
import { guardar } from './db.js';

// Lo que la página puede cargar: sus propios archivos, las letras de Google y los mapas.
export const CABECERAS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org https://server.arcgisonline.com",
    "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
  ].join('; '),
};

// Las páginas del panel viven fuera de public/ para que nunca se entreguen sin pasar por la revisión de sesión
// (en Vercel, lo que está en public/ lo sirve directamente la CDN).
const PAGINA_ADMIN = fs.readFileSync(new URL('./paginas/admin.html', import.meta.url), 'utf8');
const PAGINA_INGRESAR = fs.readFileSync(new URL('./paginas/ingresar.html', import.meta.url), 'utf8');
const enviarHtml = (html) => (_req, res) => res.type('html').send(html);
const PUBLICO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function crearApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Cabeceras de seguridad (en Vercel los archivos estáticos las reciben de vercel.json).
  app.use((_req, res, next) => {
    for (const [k, v] of Object.entries(CABECERAS)) res.setHeader(k, v);
    next();
  });
  // Las fotos subidas desde el panel llegan como imagen comprimida dentro del JSON.
  app.use(express.json({ limit: '3mb', verify: (req, _res, buf) => { if (req.url.startsWith('/api/whatsapp')) req.cuerpoCrudo = buf; } }));

  // En Vercel los datos viven en la nube: se trae la versión más reciente antes de atender
  // y no se responde hasta que lo guardado haya subido.
  app.use('/api', async (_req, res, next) => {
    await sincronizar();
    const json = res.json.bind(res);
    res.json = (cuerpo) => {
      esperarGuardado().then(() => json(cuerpo));
      return res;
    };
    next();
  });
  app.use('/api', leerSesion, (req, _res, next) => { if (req.renovar) guardar(); next(); });

  // Contra peticiones falsas desde otros sitios (CSRF): las que cambian datos deben venir de esta misma página.
  // El webhook de Meta y la API del bot externo llegan de servidores (sin Origin) y tienen su propia firma o clave.
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path.startsWith('/whatsapp') || req.path.startsWith('/bot/')) return next();
    const origen = req.get('origin');
    if (origen && new URL(origen).host !== req.get('host')) return res.status(403).json({ error: 'Petición rechazada.' });
    if (Number(req.get('content-length') || 0) > 0 && !req.is('application/json') && req.path !== '/sesion/pestana-cerrada') return res.status(415).json({ error: 'Formato no válido.' });
    next();
  });

  app.use('/api', publico);
  app.use('/api/sesion', sesion);
  app.use('/api/whatsapp', whatsapp);
  app.use('/api/conector', conector);
  app.use('/api/bot', botApi);
  app.use('/api/admin/bot', adminBot);
  app.use('/api/crm', crm);
  app.use('/api/usuarios', usuarios);
  app.use('/api/seguridad', seguridad);
  app.use('/api/admin', admin);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

  const pagina = (archivo) => (_req, res) => res.sendFile(path.join(PUBLICO, archivo));
  app.get('/', pagina('index.html'));
  // El panel solo se entrega con una sesión válida; sin ella, a la pantalla de ingreso.
  const sinCache = (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };
  app.get('/ingresar', sinCache, leerSesion, (req, res, next) => {
    // Si salió del panel (la sesión se está cerrando), se cierra ya y pide la clave otra vez.
    if (req.sesion?.cerrando) { cerrarSesion(req, res); guardar(); return next(); }
    return req.usuario ? res.redirect(302, '/admin') : next();
  }, enviarHtml(PAGINA_INGRESAR));
  app.get('/admin', sinCache, leerSesion, (req, res, next) => {
    if (req.renovar) guardar();
    if (!req.usuario) return res.redirect(302, '/ingresar');
    renovarSesion(req);
    return next();
  }, enviarHtml(PAGINA_ADMIN));
  // Los archivos del panel no se abren por su nombre (siempre por /admin y /ingresar).
  app.get(['/admin.html', '/ingresar.html'], (_req, res) => res.redirect(301, '/admin'));
  app.use(express.static(PUBLICO, { index: false }));

  app.use((err, _req, res, _next) => {
    if (err instanceof ErrorNegocio) return res.status(err.estado).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos mal formados.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo es demasiado grande.' });
    console.error(err);
    res.status(500).json({ error: 'Algo salió mal. Intenta de nuevo.' });
  });
  return app;
}

// Vercel detecta Express y usa la exportación por defecto de este archivo como función.
export default crearApp();
