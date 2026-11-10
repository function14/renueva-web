// Rutas del bot de WhatsApp: el webhook de Meta, la API para un bot externo y la pestaña del panel.
import crypto from 'node:crypto';
import { Router } from 'express';
import { db, guardar } from '../db.js';
import { requiere, registrar } from '../auth.js';
import { exigir, texto } from '../negocio.js';
import { configBot, configParaPanel, procesarWebhookMeta, verificarFirmaMeta, enviarWhatsApp, conversacionDe, anotar, menu } from '../bot.js';
import { crearSolicitud } from './publico.js';

// ---------- Webhook de Meta (WhatsApp Cloud API) ----------
export const whatsapp = Router();

// Meta comprueba la dirección una sola vez al configurarla: hay que devolver el «challenge».
whatsapp.get('/webhook', (req, res) => {
  const b = configBot();
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === b.cloud.verifyToken) {
    b.verificadoMeta = new Date().toISOString();
    guardar();
    return res.type('text/plain').send(String(req.query['hub.challenge'] ?? ''));
  }
  res.sendStatus(403);
});

whatsapp.post('/webhook', async (req, res) => {
  const b = configBot();
  if (!verificarFirmaMeta(req.cuerpoCrudo, req.get('x-hub-signature-256'), b.cloud.appSecret)) return res.sendStatus(401);
  // En Vercel la función se congela al responder: primero se contesta al cliente y luego se responde a Meta.
  await procesarWebhookMeta(req.body, req);
  res.json({ ok: true });
});

// ---------- API para un bot externo (por ejemplo el bot de CENFIA) ----------
export const botApi = Router();

botApi.use((req, res, next) => {
  const b = configBot();
  const clave = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const esperada = b.externo.secreto;
  const ok = b.activo && b.modo === 'externo' && clave.length === esperada.length && crypto.timingSafeEqual(Buffer.from(clave), Buffer.from(esperada));
  if (!ok) return res.status(401).json({ error: 'Clave del bot inválida o bot apagado en el panel.' });
  next();
});

// Todo lo que un bot necesita para contestar: precios, sedes, CRC, pagos, horario y preguntas frecuentes.
botApi.get('/info', (_req, res) => {
  const d = db();
  const visibles = (l) => l.filter((x) => x.visible !== false);
  const { bot, ...config } = d.config;
  res.json({
    negocio: config.nombre, telefono: config.telefono, whatsapp: config.whatsapp, correo: config.correo, horario: config.horario,
    servicios: visibles(d.servicios).map(({ id, nombre, resumen, incluye, precios }) => ({ id, nombre, resumen, incluye, precios })),
    sedes: visibles(d.sedes).map(({ id, nombre, zona, direccion, categorias, lat, lng }) => ({ id, nombre, zona, direccion, categorias, lat, lng })),
    crc: visibles(d.centros).map(({ nombre, direccion, telefono, lat, lng }) => ({ nombre, direccion, telefono, lat, lng })),
    pagos: Object.entries(config.pagos || {}).filter(([, p]) => p.activo).map(([id, p]) => ({ id, nombre: p.nombre, texto: p.texto, enlace: p.enlace })),
    preguntas: visibles(d.preguntas).map(({ pregunta, respuesta }) => ({ pregunta, respuesta })),
  });
});

// El bot puede agendar una cita con los mismos datos y validaciones del formulario de la página.
botApi.post('/solicitudes', (req, res) => {
  const s = crearSolicitud(req.body, 'bot');
  res.status(201).json({ codigo: s.codigo, id: s.id });
});

// ---------- Pestaña «Bot de WhatsApp» del panel ----------
export const adminBot = Router();
adminBot.use(requiere('admin', 'asesor'));
const soloAdmin = requiere('admin');

const resumenConversacion = (c) => ({
  id: c.id, telefono: c.telefono, nombre: c.nombre, estado: c.estado, actualizada: c.actualizada, noLeidos: c.noLeidos || 0,
  ultimo: c.mensajes.at(-1)?.texto?.slice(0, 120) || '',
});

adminBot.get('/conversaciones', (_req, res) => res.json(db().conversaciones.map(resumenConversacion)));

adminBot.get('/', soloAdmin, (req, res) => {
  res.json({ config: configParaPanel(req), conversaciones: db().conversaciones.map(resumenConversacion), menu: menu() });
});

const bool = (v) => v === true || v === 'true' || v === 'on';
adminBot.put('/', soloAdmin, (req, res) => {
  const b = configBot();
  const c = req.body || {};
  if ('activo' in c) b.activo = bool(c.activo);
  if (['cloud', 'externo'].includes(c.modo)) b.modo = c.modo;
  if ('bienvenida' in c) b.bienvenida = texto(c.bienvenida, 400) || b.bienvenida;
  if ('avisarSolicitudes' in c) b.avisarSolicitudes = bool(c.avisarSolicitudes);
  if ('confirmarCliente' in c) b.confirmarCliente = bool(c.confirmarCliente);
  if (c.cloud) {
    b.cloud.telefonoId = texto(c.cloud.telefonoId, 40).replace(/\D/g, '');
    b.cloud.numeroAviso = texto(c.cloud.numeroAviso, 20).replace(/\D/g, '');
    b.cloud.plantilla = texto(c.cloud.plantilla, 80).replace(/[^a-z0-9_]/gi, '').toLowerCase();
    b.cloud.idiomaPlantilla = texto(c.cloud.idiomaPlantilla, 10) || 'es';
    // Los secretos solo se cambian si se escribe uno nuevo (el panel nunca los recibe completos).
    if (c.cloud.token && !c.cloud.token.startsWith('••••')) b.cloud.token = texto(c.cloud.token, 600);
    if (c.cloud.appSecret && !c.cloud.appSecret.startsWith('••••')) b.cloud.appSecret = texto(c.cloud.appSecret, 100);
    if (c.cloud.nuevoVerifyToken) b.cloud.verifyToken = crypto.randomBytes(12).toString('hex');
  }
  if (c.externo) {
    const url = texto(c.externo.url, 400);
    exigir(url === '' || /^https?:\/\//i.test(url), 'La dirección del bot debe empezar con https://');
    b.externo.url = url;
    if (c.externo.nuevoSecreto) b.externo.secreto = crypto.randomBytes(24).toString('hex');
  }
  if (b.activo && b.modo === 'cloud') exigir(b.cloud.telefonoId && b.cloud.token, 'Para activar el bot oficial falta el ID del número y el token de Meta.');
  if (b.activo && b.modo === 'externo') exigir(b.externo.url, 'Para activar tu propio bot falta su dirección (URL).');
  b.ultimoError = null;
  registrar(req, 'Cambió la configuración del bot', `${b.activo ? 'encendido' : 'apagado'} · ${b.modo}`);
  guardar();
  res.json(configParaPanel(req));
});

// Mensaje de prueba: al número de avisos (oficial) o un evento de prueba al bot propio.
adminBot.post('/prueba', soloAdmin, async (req, res) => {
  const b = configBot();
  if (b.modo === 'cloud') {
    exigir(b.cloud.numeroAviso, 'Escribe primero el número que recibe los avisos.');
    await enviarWhatsApp(b.cloud.numeroAviso, `Prueba del bot de ${db().config.nombre}: ¡la conexión con WhatsApp funciona!`);
    guardar();
    return res.json({ ok: true, mensaje: 'Mensaje de prueba enviado. Revisa el WhatsApp del número de avisos.' });
  }
  exigir(b.externo.url, 'Escribe primero la dirección de tu bot.');
  const cuerpo = JSON.stringify({ evento: 'prueba', negocio: db().config.nombre, fecha: new Date().toISOString() });
  const firma = crypto.createHmac('sha256', b.externo.secreto).update(cuerpo).digest('hex');
  const r = await fetch(b.externo.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CDA-Firma': `sha256=${firma}` }, body: cuerpo, signal: AbortSignal.timeout(8000) }).catch((e) => ({ ok: false, status: e.message }));
  exigir(r.ok, `Tu bot no respondió bien (${r.status}). Revisa la dirección.`);
  res.json({ ok: true, mensaje: 'Tu bot recibió el evento de prueba.' });
});

// ---------- Conversaciones (modo oficial) ----------
adminBot.get('/conversaciones/:id', (req, res) => {
  const c = db().conversaciones.find((x) => x.id === req.params.id);
  exigir(c, 'Esa conversación ya no existe.');
  c.noLeidos = 0;
  guardar();
  res.json({ ...resumenConversacion(c), mensajes: c.mensajes });
});

adminBot.post('/conversaciones/:id/responder', async (req, res) => {
  const c = db().conversaciones.find((x) => x.id === req.params.id);
  exigir(c, 'Esa conversación ya no existe.');
  const t = texto(req.body?.texto, 2000);
  exigir(t, 'Escribe el mensaje.');
  await enviarWhatsApp(c.telefono, t);
  anotar(c, 'asesor', `${t}`);
  c.mensajes.at(-1).por = req.usuario.nombre;
  c.estado = 'asesor';
  guardar();
  res.json({ ok: true });
});

adminBot.put('/conversaciones/:id', (req, res) => {
  const c = db().conversaciones.find((x) => x.id === req.params.id);
  exigir(c, 'Esa conversación ya no existe.');
  if (['bot', 'asesor'].includes(req.body?.estado)) { c.estado = req.body.estado; c.avisado = false; c.pidioAsesor = null; }
  guardar();
  res.json(resumenConversacion(c));
});

adminBot.delete('/conversaciones/:id', (req, res) => {
  const d = db();
  d.conversaciones = d.conversaciones.filter((x) => x.id !== req.params.id);
  guardar();
  res.json({ ok: true });
});

export { conversacionDe };
