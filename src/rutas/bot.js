// Rutas del bot de WhatsApp: el webhook de Meta, la API para un bot externo y la pestaña del panel.
import crypto from 'node:crypto';
import { Router } from 'express';
import { db, guardar } from '../db.js';
import QRCode from 'qrcode';
import { requiere, registrar, claveMaestraCorrecta, minutosBloqueo, anotarFallo, limpiarFallos, ipDe } from '../auth.js';
import { exigir, texto } from '../negocio.js';
import { configBot, configParaPanel, procesarWebhookMeta, verificarFirmaMeta, enviarWhatsApp, conversacionDe, anotar, menu, estadoQr, recibirEstadoConector, marcarEnviados, mensajeConector, mensajeExterno, estadoExterno } from '../bot.js';
import { crearSolicitud, lugarPorId } from './publico.js';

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

// ---------- Conector de WhatsApp con QR (programa en el computador del negocio) ----------
export const conector = Router();

conector.use((req, res, next) => {
  const b = configBot();
  const clave = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const esperada = b.qr.secreto;
  const ok = b.modo === 'qr' && clave.length === esperada.length && crypto.timingSafeEqual(Buffer.from(clave), Buffer.from(esperada));
  if (!ok) return res.status(401).json({ error: 'Clave del conector inválida, o en el panel no está elegida la conexión con código QR.' });
  next();
});

conector.post('/estado', (req, res) => res.json(recibirEstadoConector(req.body)));
conector.post('/enviados', (req, res) => {
  marcarEnviados(Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 50) : [], Array.isArray(req.body?.errores) ? req.body.errores.slice(0, 50) : []);
  res.json({ ok: true });
});
conector.post('/mensaje', async (req, res) => res.json({ respuesta: await mensajeConector(req.body || {}, req) }));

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

// ---------- Citas del cliente que escribe ----------
// El bot solo ve y cambia citas del mismo número que le escribe (en WhatsApp lo pone el canal, no el
// cliente). Se comparan los últimos 10 dígitos: «573001112233» y «300 111 2233» son el mismo celular.
const ultimos10 = (t) => String(t || '').replace(/\D/g, '').slice(-10);
const citaParaBot = (s) => {
  const servicio = db().servicios.find((x) => x.id === s.servicio);
  const lugar = lugarPorId(s.sedeId);
  return {
    codigo: s.codigo, servicio: servicio?.nombre || s.servicio, lugar: lugar?.nombre || '', direccion: lugar?.direccion || '',
    fecha: s.fecha || '', estado: s.estado, pago: s.pago, placa: s.placa || '', licencia: s.licencia || '', creada: s.creada,
  };
};
function citaDelCliente(codigo, telefono) {
  const tel = ultimos10(telefono);
  exigir(tel.length >= 7, 'Falta el celular del cliente.');
  const s = db().solicitudes.find((x) => x.codigo === String(codigo || '').trim().toUpperCase());
  exigir(s && ultimos10(s.telefono) === tel, 'No encontré una cita con ese código para este número.');
  return s;
}
const anotarBot = (s, texto) => { s.nota = `${s.nota ? `${s.nota}\n` : ''}[Bot ${new Date().toISOString().slice(0, 16).replace('T', ' ')}] ${texto}`; };

botApi.get('/citas', (req, res) => {
  const tel = ultimos10(req.query.telefono);
  exigir(tel.length >= 7, 'Falta el celular del cliente.');
  res.json(db().solicitudes.filter((s) => ultimos10(s.telefono) === tel).slice(-5).reverse().map(citaParaBot));
});

botApi.post('/citas/:codigo/cancelar', (req, res) => {
  const s = citaDelCliente(req.params.codigo, req.body?.telefono);
  exigir(['nueva', 'confirmada'].includes(s.estado), `Esa cita ya está ${s.estado}.`);
  s.estado = 'cancelada';
  anotarBot(s, `El cliente la canceló por el chat.${req.body?.motivo ? ` Motivo: ${texto(req.body.motivo, 200)}` : ''}`);
  guardar();
  res.json(citaParaBot(s));
});

// Cambio de día: vuelve a «nueva» para que un asesor confirme la hora otra vez.
botApi.post('/citas/:codigo/fecha', (req, res) => {
  const s = citaDelCliente(req.params.codigo, req.body?.telefono);
  const fecha = String(req.body?.fecha || '');
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(fecha), 'La fecha debe ser AAAA-MM-DD.');
  exigir(['nueva', 'confirmada'].includes(s.estado), `Esa cita ya está ${s.estado}.`);
  anotarBot(s, `El cliente cambió el día de ${s.fecha || 'sin fecha'} a ${fecha}.`);
  s.fecha = fecha;
  s.estado = 'nueva';
  guardar();
  res.json(citaParaBot(s));
});

// El bot registra cada mensaje para que se vea en «Chats». Responde el estado del chat: con «asesor» el bot calla.
botApi.post('/mensajes', (req, res) => {
  const m = req.body || {};
  exigir(['cliente', 'bot'].includes(m.de), 'El campo «de» debe ser «cliente» o «bot».');
  exigir(String(m.telefono || '').replace(/\D/g, '').length >= 6, 'Falta el teléfono del cliente.');
  exigir(texto(m.texto, 4000), 'Falta el texto del mensaje.');
  const r = mensajeExterno({ telefono: m.telefono, nombre: texto(m.nombre, 80), de: m.de, texto: texto(m.texto, 4000), id: texto(m.id, 120), escalado: m.escalado === true });
  res.json(r);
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
  if (['qr', 'cloud', 'externo'].includes(c.modo)) b.modo = c.modo;
  if ('numeroAviso' in c) b.cloud.numeroAviso = texto(c.numeroAviso, 20).replace(/\D/g, '');
  if (c.qr?.nuevoSecreto) b.qr.secreto = crypto.randomBytes(24).toString('hex');
  if ('bienvenida' in c) b.bienvenida = texto(c.bienvenida, 400) || b.bienvenida;
  if ('avisarSolicitudes' in c) b.avisarSolicitudes = bool(c.avisarSolicitudes);
  if ('confirmarCliente' in c) b.confirmarCliente = bool(c.confirmarCliente);
  if (c.cloud) {
    b.cloud.telefonoId = texto(c.cloud.telefonoId, 40).replace(/\D/g, '');
    if ('numeroAviso' in c.cloud) b.cloud.numeroAviso = texto(c.cloud.numeroAviso, 20).replace(/\D/g, '');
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

// ---------- Conexión de WhatsApp con QR, vista desde el panel (igual que en CENFIA) ----------
adminBot.get('/whatsapp/resumen', async (_req, res) => {
  const b = configBot();
  // Con «Tu propio bot» se le pregunta a él si su WhatsApp está conectado.
  const externo = b.modo === 'externo' && b.activo ? await estadoExterno() : null;
  res.json({ modo: b.modo, activo: b.activo, estado: b.modo === 'qr' ? estadoQr().estado : externo?.estado ?? null, numero: externo?.numero || undefined });
});

adminBot.get('/whatsapp', soloAdmin, async (_req, res) => {
  const e = estadoQr();
  res.json({ ...e, qr: e.qr ? await QRCode.toDataURL(e.qr, { margin: 1, width: 260 }) : null, pendientes: configBot().qr.salida.length });
});

adminBot.post('/whatsapp/reconectar', soloAdmin, (req, res) => {
  const q = configBot().qr;
  exigir(estadoQr().estado !== 'sin-conector', 'El conector todavía no está encendido en el computador del bot.');
  q.orden = 'reconectar';
  registrar(req, 'Pidió reconectar WhatsApp');
  guardar();
  res.json({ ok: true, mensaje: 'Reconectando. En unos 20 segundos se actualiza el estado.' });
});

// Vincular de nuevo cierra la sesión del celular: pide otra vez la contraseña (como en CENFIA).
adminBot.post('/whatsapp/desvincular', soloAdmin, (req, res) => {
  const claves = [`desvincular:${ipDe(req)}`];
  const espera = minutosBloqueo(claves);
  if (espera) return res.status(429).json({ error: `Demasiados intentos. Espera ${espera} ${espera === 1 ? 'minuto' : 'minutos'}.` });
  if (!claveMaestraCorrecta(req, String(req.body?.clave || ''))) {
    anotarFallo(claves);
    registrar(req, 'Contraseña incorrecta al vincular WhatsApp de nuevo');
    guardar();
    return res.status(400).json({ error: 'La contraseña no es correcta.' });
  }
  limpiarFallos(claves);
  exigir(estadoQr().estado !== 'sin-conector', 'El conector todavía no está encendido en el computador del bot.');
  configBot().qr.orden = 'desvincular';
  registrar(req, 'Desvinculó WhatsApp para vincular de nuevo');
  guardar();
  res.json({ ok: true, mensaje: 'Sesión cerrada. En unos 20 segundos aparecerá el código QR para vincular.' });
});

// Mensaje de prueba: al número de avisos (oficial o QR) o un evento de prueba al bot propio.
adminBot.post('/prueba', soloAdmin, async (req, res) => {
  const b = configBot();
  if (b.modo === 'qr') {
    exigir(b.cloud.numeroAviso, 'Escribe primero el número que recibe los avisos.');
    exigir(b.activo, 'Enciende el bot y guarda antes de probar.');
    await enviarWhatsApp(b.cloud.numeroAviso, `Prueba del bot de ${db().config.nombre}: ¡la conexión con WhatsApp funciona!`);
    guardar();
    return res.json({ ok: true, mensaje: estadoQr().estado === 'conectado' ? 'Mensaje de prueba enviado. Llega en unos segundos al número de avisos.' : 'WhatsApp no está conectado: el mensaje se enviará cuando se vuelva a vincular.' });
  }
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
