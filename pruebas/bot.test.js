import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Datos en una carpeta temporal y sin llamadas reales a Meta: se intercepta fetch hacia graph.facebook.com.
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-bot-'));
process.env.DB_FILE = path.join(carpeta, 'db.json');
process.env.SESSION_SECRET = 'secreto-de-prueba';
const { crearApp } = await import('../src/app.js');
const { reiniciar, db } = await import('../src/db.js');
reiniciar();

const enviados = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, opciones) => {
  if (String(url).startsWith('https://graph.facebook.com/')) {
    enviados.push(JSON.parse(opciones.body));
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.x' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return fetchReal(url, opciones);
};

const servidor = crearApp().listen(0);
const base = `http://localhost:${servidor.address().port}/api`;
test.after(() => servidor.close());

let cookie = '';
async function pedir(ruta, { method = 'GET', body, headers = {}, crudo } = {}) {
  const r = await fetchReal(base + ruta, { method, headers: { 'Content-Type': 'application/json', cookie, ...headers }, body: crudo ?? (body && JSON.stringify(body)) });
  const c = r.headers.get('set-cookie');
  if (c) cookie = c.split(';')[0];
  const txt = await r.text();
  let json = null; try { json = JSON.parse(txt); } catch { /* texto */ }
  return { estado: r.status, json, txt };
}

const mensajeMeta = (texto, id) => ({ entry: [{ changes: [{ value: { contacts: [{ wa_id: '573001112233', profile: { name: 'Ana' } }], messages: [{ id, from: '573001112233', type: 'text', text: { body: texto } }] } }] }] });

test('el panel configura el bot oficial y los secretos no salen completos ni a la página pública', async () => {
  assert.equal((await pedir('/admin/bot')).estado, 401);
  await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@renueva.com', clave: 'renueva2026' } });
  const sin = await pedir('/admin/bot', { method: 'PUT', body: { activo: true, modo: 'cloud', cloud: {} } });
  assert.equal(sin.estado, 400, 'no deja activar sin token');
  const r = await pedir('/admin/bot', { method: 'PUT', body: { activo: true, modo: 'cloud', cloud: { telefonoId: '1234567890', token: 'EAAGtokenSuperSecreto9876', appSecret: 'claveapp1234', numeroAviso: '573009998877' } } });
  assert.equal(r.estado, 200);
  assert.equal(r.json.cloud.token, '••••9876');
  assert.ok(r.json.cloud.webhook.endsWith('/api/whatsapp/webhook'));
  const sitio = await pedir('/sitio');
  assert.ok(!sitio.txt.includes('EAAGtoken') && !sitio.txt.includes('claveapp') && !('bot' in sitio.json.config));
  const todo = await pedir('/admin/todo');
  assert.ok(!todo.txt.includes('EAAGtoken'));
});

test('Meta verifica el webhook solo con el token correcto', async () => {
  const token = db().config.bot.cloud.verifyToken;
  assert.equal((await pedir(`/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=malo&hub.challenge=123`)).estado, 403);
  const ok = await pedir(`/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=123`);
  assert.equal(ok.estado, 200);
  assert.equal(ok.txt, '123');
});

test('el bot contesta el menú, precios y la fecha de la revisión; rechaza firmas falsas', async () => {
  const firmar = (cuerpo) => 'sha256=' + crypto.createHmac('sha256', 'claveapp1234').update(cuerpo).digest('hex');
  const enviar = (texto, id) => { const c = JSON.stringify(mensajeMeta(texto, id)); return pedir('/whatsapp/webhook', { method: 'POST', crudo: c, headers: { 'x-hub-signature-256': firmar(c) } }); };
  const falso = JSON.stringify(mensajeMeta('hola', 'w0'));
  assert.equal((await pedir('/whatsapp/webhook', { method: 'POST', crudo: falso, headers: { 'x-hub-signature-256': 'sha256=000' } })).estado, 401);

  await enviar('hola', 'w1');
  assert.match(enviados.at(-1).text.body, /1\. Precios/);
  await enviar('1', 'w2');
  assert.match(enviados.at(-1).text.body, /\$340.090/);
  await enviar('ABC123 10/01/2015 20/12/2026', 'w3');
  assert.match(enviados.at(-1).text.body, /ABC123/);
  const antes = enviados.length;
  await enviar('1', 'w2'); // Meta reenvía el mismo mensaje: no se contesta dos veces
  assert.equal(enviados.length, antes);
  await enviar('8', 'w4');
  assert.match(enviados.at(-2)?.text?.body || enviados.at(-1).text.body, /asesor/);
  const n = enviados.length;
  await enviar('necesito ayuda', 'w5'); // con asesor, el bot ya no contesta
  assert.equal(enviados.length, n);

  const { json } = await pedir('/admin/bot');
  assert.equal(json.conversaciones[0].estado, 'asesor');
  const conv = await pedir(`/admin/bot/conversaciones/${json.conversaciones[0].id}`);
  assert.ok(conv.json.mensajes.some((m) => m.de === 'cliente' && m.texto === 'necesito ayuda'));
  await pedir(`/admin/bot/conversaciones/${json.conversaciones[0].id}/responder`, { method: 'POST', body: { texto: 'Hola Ana, te ayudo' } });
  assert.equal(enviados.at(-1).text.body, 'Hola Ana, te ayudo');
});

test('al confirmar una cita el bot le escribe al cliente', async () => {
  const { json: sitio } = await pedir('/sitio');
  const sede = sitio.sedes.find((s) => s.nombre === 'CDA Unimilenio');
  await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Luis Gómez', telefono: '3004445566', placa: 'XYZ987', categoria: 'liviano', servicio: 'tecnomecanica', sedeId: sede.id } });
  assert.match(enviados.at(-1).text.body, /Nueva cita/); // aviso al número del negocio
  const { json: todo } = await pedir('/admin/todo');
  const s = todo.solicitudes.find((x) => x.placa === 'XYZ987');
  await pedir(`/crm/citas/${s.id}`, { method: 'PUT', body: { estado: 'confirmada' } });
  assert.equal(enviados.at(-1).to, '573004445566');
  assert.match(enviados.at(-1).text.body, /confirmada/);
});

test('un bot externo lee los datos y agenda con su clave', async () => {
  await pedir('/admin/bot', { method: 'PUT', body: { activo: true, modo: 'externo', externo: { url: 'https://bot.ejemplo.com/cda' } } });
  const { json } = await pedir('/admin/bot');
  const clave = json.config.externo.secreto;
  globalThis.fetch = async (url, op) => (String(url).startsWith('https://bot.ejemplo.com') ? new Response('{}', { status: 200 }) : fetchReal(url, op));
  assert.equal((await pedir('/bot/info', { headers: { authorization: 'Bearer mala' } })).estado, 401);
  const info = await pedir('/bot/info', { headers: { authorization: `Bearer ${clave}` } });
  assert.equal(info.estado, 200);
  assert.equal(info.json.sedes.length, 4);
  assert.ok(!info.txt.includes('EAAGtoken'));
  const sede = info.json.sedes.find((x) => x.categorias.includes('moto'));
  const cita = await pedir('/bot/solicitudes', { method: 'POST', headers: { authorization: `Bearer ${clave}` }, body: { nombre: 'Bot Prueba', telefono: '3001234567', placa: 'ABC12D', categoria: 'moto', servicio: 'tecnomecanica', sedeId: sede.id } });
  assert.equal(cita.estado, 201);
  assert.ok(db().solicitudes.some((s) => s.origen === 'bot'));

  // El bot consulta, cambia de día y cancela solo citas del mismo número (con o sin 57 adelante)
  const auth = { authorization: `Bearer ${clave}` };
  const codigo = cita.json.codigo;
  const mias = await pedir('/bot/citas?telefono=573001234567', { headers: auth });
  assert.equal(mias.estado, 200);
  assert.ok(mias.json.some((c) => c.codigo === codigo && c.lugar === sede.nombre && c.estado === 'nueva'));
  assert.deepEqual((await pedir('/bot/citas?telefono=3109998877', { headers: auth })).json, []);
  const ajena = await pedir(`/bot/citas/${codigo}/cancelar`, { method: 'POST', headers: auth, body: { telefono: '3109998877' } });
  assert.equal(ajena.estado, 400);
  const otroDia = await pedir(`/bot/citas/${codigo}/fecha`, { method: 'POST', headers: auth, body: { telefono: '573001234567', fecha: '2099-03-10' } });
  assert.equal(otroDia.json.fecha, '2099-03-10');
  const cancelada = await pedir(`/bot/citas/${codigo.toLowerCase()}/cancelar`, { method: 'POST', headers: auth, body: { telefono: '3001234567', motivo: 'viaje' } });
  assert.equal(cancelada.json.estado, 'cancelada');
  assert.match(db().solicitudes.find((s) => s.codigo === codigo).nota, /canceló por el chat\. Motivo: viaje/);
  assert.equal((await pedir(`/bot/citas/${codigo}/cancelar`, { method: 'POST', headers: auth, body: { telefono: '3001234567' } })).estado, 400);
});

test('un bot externo registra sus chats en el panel y recibe las respuestas del asesor firmadas', async () => {
  await pedir('/admin/bot', { method: 'PUT', body: { activo: true, modo: 'externo', externo: { url: 'https://bot.ejemplo.com/cda' } } });
  const clave = (await pedir('/admin/bot')).json.config.externo.secreto;
  const recibidos = [];
  globalThis.fetch = async (url, op) => {
    if (!String(url).startsWith('https://bot.ejemplo.com')) return fetchReal(url, op);
    recibidos.push({ cuerpo: op.body, firma: op.headers['X-CDA-Firma'] });
    return new Response('{}', { status: 200 });
  };
  const auth = { authorization: `Bearer ${clave}` };
  assert.equal((await pedir('/bot/mensajes', { method: 'POST', body: { telefono: '573004443322', de: 'cliente', texto: 'hola' } })).estado, 401);
  assert.equal((await pedir('/bot/mensajes', { method: 'POST', headers: auth, body: { telefono: '573004443322', de: 'otro', texto: 'x' } })).estado, 400);
  const r1 = await pedir('/bot/mensajes', { method: 'POST', headers: auth, body: { telefono: '573004443322', nombre: 'Luis', de: 'cliente', texto: 'hola', id: 'ext-1' } });
  assert.equal(r1.json.estado, 'bot');
  await pedir('/bot/mensajes', { method: 'POST', headers: auth, body: { telefono: '573004443322', de: 'cliente', texto: 'hola', id: 'ext-1' } }); // repetido
  const r2 = await pedir('/bot/mensajes', { method: 'POST', headers: auth, body: { telefono: '573004443322', de: 'bot', texto: 'Te paso con un asesor', escalado: true } });
  assert.equal(r2.json.estado, 'asesor');
  const c = db().conversaciones.find((x) => x.telefono === '573004443322');
  assert.deepEqual(c.mensajes.map((m) => [m.de, m.texto]), [['cliente', 'hola'], ['bot', 'Te paso con un asesor']]);
  assert.equal(c.nombre, 'Luis');

  // El asesor responde desde el panel: el bot propio recibe el evento firmado
  assert.equal((await pedir(`/admin/bot/conversaciones/${c.id}/responder`, { method: 'POST', body: { texto: 'Hola Luis, soy Camila' } })).estado, 200);
  const ultimo = recibidos.at(-1);
  const evento = JSON.parse(ultimo.cuerpo);
  assert.equal(evento.evento, 'mensaje.enviar');
  assert.equal(evento.telefono, '573004443322');
  assert.equal(ultimo.firma, `sha256=${crypto.createHmac('sha256', clave).update(ultimo.cuerpo).digest('hex')}`);

  // La pastilla «WhatsApp conectado» le pregunta al bot propio por su estado (evento firmado)
  globalThis.fetch = async (url, op) => {
    if (!String(url).startsWith('https://bot.ejemplo.com')) return fetchReal(url, op);
    const ev = JSON.parse(op.body);
    return new Response(JSON.stringify(ev.evento === 'estado' ? { estado: 'conectado', numero: '573001115805' } : {}), { status: 200 });
  };
  const res = (await pedir('/admin/bot/whatsapp/resumen')).json;
  assert.deepEqual([res.modo, res.estado, res.numero], ['externo', 'conectado', '573001115805']);

  // Devolver al bot: el siguiente mensaje del cliente vuelve a estado «bot»
  await pedir(`/admin/bot/conversaciones/${c.id}`, { method: 'PUT', body: { estado: 'bot' } });
  const r3 = await pedir('/bot/mensajes', { method: 'POST', headers: auth, body: { telefono: '573004443322', de: 'cliente', texto: 'gracias' } });
  assert.equal(r3.json.estado, 'bot');
});

test('WhatsApp con código QR (como CENFIA): el conector informa el QR, contesta mensajes y envía lo del panel', async () => {
  // Elegir la conexión con QR y encender el bot
  const conf = await pedir('/admin/bot', { method: 'PUT', body: { activo: true, modo: 'qr', numeroAviso: '573009998877' } });
  assert.equal(conf.estado, 200);
  const secreto = conf.json.qr.secreto;
  const con = (ruta, body, clave = secreto) => pedir('/conector' + ruta, { method: 'POST', body, headers: { authorization: `Bearer ${clave}` } });
  assert.equal((await con('/estado', { estado: 'esperando' }, 'clave-mala')).estado, 401);

  assert.equal((await pedir('/admin/bot/whatsapp')).json.estado, 'sin-conector');
  assert.equal((await con('/estado', { estado: 'esperando', qr: '2@abc,def,ghi' })).estado, 200);
  const esperando = (await pedir('/admin/bot/whatsapp')).json;
  assert.equal(esperando.estado, 'esperando');
  assert.match(esperando.qr, /^data:image\/png;base64,/, 'el panel recibe el QR como imagen');

  await con('/estado', { estado: 'conectado', numero: '573168326535' });
  const conectado = (await pedir('/admin/bot/whatsapp')).json;
  assert.equal(conectado.estado, 'conectado');
  assert.equal(conectado.numero, '573168326535');
  assert.equal(conectado.qr, null);

  // Mensaje de un cliente → respuesta del bot y chat guardado
  const r = await con('/mensaje', { telefono: '573005556677', nombre: 'Luis', texto: 'hola', id: 'm1' });
  assert.match(r.json.respuesta, /1/);
  assert.equal((await con('/mensaje', { telefono: '573005556677', texto: 'hola', id: 'm1' })).json.respuesta, null, 'no contesta dos veces el mismo mensaje');
  const chat = db().conversaciones.find((c) => c.telefono === '573005556677');
  assert.ok(chat && chat.mensajes.length === 2);

  // Un asesor responde desde el panel → queda en cola y el conector lo recoge y lo marca enviado
  assert.equal((await pedir(`/admin/bot/conversaciones/${chat.id}/responder`, { method: 'POST', body: { texto: 'Hola Luis, te ayudo' } })).estado, 200);
  const latido = (await con('/estado', { estado: 'conectado', numero: '573168326535' })).json;
  const m = latido.salida.find((x) => x.texto === 'Hola Luis, te ayudo');
  assert.ok(m && m.telefono === '573005556677');
  await con('/enviados', { ids: [m.id] });
  assert.ok(!(await con('/estado', { estado: 'conectado' })).json.salida.some((x) => x.id === m.id));

  // Reconectar y vincular de nuevo (este pide la contraseña)
  assert.equal((await pedir('/admin/bot/whatsapp/reconectar', { method: 'POST' })).estado, 200);
  assert.equal((await con('/estado', { estado: 'conectado' })).json.orden, 'reconectar');
  assert.equal((await pedir('/admin/bot/whatsapp/desvincular', { method: 'POST', body: { clave: 'mala' } })).estado, 400);
  assert.equal((await pedir('/admin/bot/whatsapp/desvincular', { method: 'POST', body: { clave: 'renueva2026' } })).estado, 200);
  assert.equal((await con('/estado', { estado: 'conectado' })).json.orden, 'desvincular');

  // El secreto del conector nunca sale a la página pública
  assert.ok(!JSON.stringify((await pedir('/sitio')).json).includes(secreto));
});
