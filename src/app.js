import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerSesion } from './auth.js';
import { esperarGuardado, sincronizar } from './db.js';
import { ErrorNegocio } from './negocio.js';
import { publico } from './rutas/publico.js';
import { sesion } from './rutas/sesion.js';
import { admin } from './rutas/admin.js';
import { whatsapp, botApi, adminBot } from './rutas/bot.js';

const PUBLICO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function crearApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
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
  app.use('/api', leerSesion);

  app.use('/api', publico);
  app.use('/api/sesion', sesion);
  app.use('/api/whatsapp', whatsapp);
  app.use('/api/bot', botApi);
  app.use('/api/admin/bot', adminBot);
  app.use('/api/admin', admin);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

  const pagina = (archivo) => (_req, res) => res.sendFile(path.join(PUBLICO, archivo));
  app.get('/', pagina('index.html'));
  app.get('/ingresar', pagina('ingresar.html'));
  app.get('/admin', pagina('admin.html'));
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
