// Bot de WhatsApp de la página. Tres formas de conectarlo (se eligen en el panel, pestaña «Bot de WhatsApp»):
//
// 0. «qr» (como el bot de CENFIA): el celular del negocio se vincula escaneando un código QR. Lo hace un pequeño
//    programa, el «conector» (carpeta conector-whatsapp/), que corre en un computador encendido. El conector le
//    cuenta a la página su estado y el QR (/api/conector/estado), le pasa cada mensaje (/api/conector/mensaje) y
//    recoge los mensajes que hay que enviar (respuestas de asesores, avisos de citas).
//
// 1. «cloud»: WhatsApp oficial de Meta (Cloud API). Meta llama a /api/whatsapp/webhook con cada mensaje y
//    esta página contesta con un menú usando los mismos datos del panel (precios, sedes, CRC, pagos…).
//    No necesita un servidor encendido: funciona en Vercel.
// 2. «externo»: un bot propio (por ejemplo el bot de CENFIA en el servidor). La página le avisa por webhook de
//    cada cita nueva o cambio de estado, y el bot puede leer los datos en /api/bot/info y crear citas en
//    /api/bot/solicitudes, siempre con la clave compartida. Si además registra cada mensaje en /api/bot/mensajes,
//    los chats se ven en el panel y las respuestas del asesor le llegan al bot (evento «mensaje.enviar»).
import crypto from 'node:crypto';
import { db, guardar, nuevoId } from './db.js';
import { proximaRevision, pareceMoto, fechaLarga } from '../public/js/rtm.js';
import { asegurarCliente } from './clientes.js';

const GRAPH = 'https://graph.facebook.com/v21.0';
const MAX_CONVERSACIONES = 200;
const MAX_MENSAJES = 60;

export function configBot() {
  const c = db().config;
  c.bot ??= {};
  const b = c.bot;
  b.activo ??= false;
  b.modo ??= 'qr';
  b.qr ??= {};
  b.qr.secreto ||= crypto.randomBytes(24).toString('hex');
  b.qr.salida ??= [];
  b.cloud ??= {};
  b.cloud.verifyToken ||= crypto.randomBytes(12).toString('hex');
  b.externo ??= {};
  b.externo.secreto ||= crypto.randomBytes(24).toString('hex');
  // Una sola vez: si el bot nunca se configuró con Meta ni con un bot propio, queda elegida la conexión con QR (como CENFIA).
  if (!b.qrPorDefecto) { if (!b.activo && !b.cloud.token && !b.externo.url) b.modo = 'qr'; b.qrPorDefecto = true; }
  b.bienvenida ??= '¡Hola! Soy el asistente de {nombre}. Te ayudo con tu revisión técnico-mecánica.';
  b.avisarSolicitudes ??= true;
  b.confirmarCliente ??= true;
  return b;
}

const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const urlSitio = (req) => (req ? `${req.protocol}://${req.get('host')}` : '');

// ---------- Respuestas automáticas (modo «cloud») ----------
function menu() {
  return [
    'Escribe el número de lo que necesitas:',
    '1. Precios',
    '2. CDA aliados y direcciones',
    '3. ¿Cuándo me toca la revisión?',
    '4. Agendar una cita',
    '5. Examen médico para la licencia (CRC)',
    '6. Formas de pago y cuotas',
    '7. Horario',
    '8. Hablar con un asesor',
    '9. Escuelas de conducción',
  ].join('\n');
}

function textoPrecios(d) {
  const lineas = [];
  for (const s of d.servicios.filter((x) => x.visible !== false && x.precios?.length)) {
    lineas.push(`*${s.nombre}*`);
    for (const p of s.precios) lineas.push(`• ${p.etiqueta}: ${pesos(p.valor)}`);
  }
  return lineas.length ? `${lineas.join('\n')}\n\nEl SOAT tiene el valor que fija la ley según tu vehículo. El curso de conducción se cotiza según la categoría.` : 'Escríbenos y te damos el precio para tu vehículo.';
}

function textoSedes(d) {
  const nombres = { moto: 'motos', liviano: 'carros', pesado: 'pesados' };
  return d.sedes.filter((s) => s.visible !== false)
    .map((s) => `*${s.nombre}*\n${s.direccion}\nAtiende: ${s.categorias.map((c) => nombres[c]).join(', ')}`)
    .join('\n\n');
}

function textoCrc(d, sitio) {
  const centros = d.centros.filter((c) => c.visible !== false).slice(0, 6);
  if (!centros.length) return 'Pronto tendremos la lista de centros médicos.';
  const valores = (c) => [c.sencillo ? `sencillo ${pesos(c.sencillo)}` : '', c.combo ? `combo ${pesos(c.combo)}` : ''].filter(Boolean).join(' · ');
  const lista = centros.map((c) => `*${c.nombre}*\n${c.direccion}${valores(c) ? `\n${valores(c)}` : ''}`).join('\n\n');
  return `El examen médico para sacar o renovar la licencia se hace en un CRC (Centro de Reconocimiento de Conductores). Nuestros aliados:\n\n${lista}${sitio ? `\n\nVe el más cercano a ti en el mapa: ${sitio}/#crc` : ''}`;
}

function textoEscuelas(d, sitio) {
  const escuelas = d.escuelas.filter((e) => e.visible !== false);
  if (!escuelas.length) return 'Pronto tendremos la lista de escuelas de conducción.';
  const lista = escuelas.map((e) => `*${e.nombre}*\n${e.direccion}\nCategorías: ${e.categorias.join(', ')}`).join('\n\n');
  return `Escuelas de conducción aliadas:\n\n${lista}${sitio ? `\n\nAgenda tu curso: ${sitio}/#agendar` : ''}`;
}

function textoPagos(d) {
  const pagos = Object.values(d.config.pagos || {}).filter((p) => p.activo);
  return pagos.map((p) => `*${p.nombre}*: ${p.texto}`).join('\n\n') || 'Puedes pagar en la sede.';
}

// Fechas escritas como 15/03/2021, 15-03-2021 o 2021-03-15.
function leerFechas(texto) {
  const fechas = [];
  for (const m of texto.matchAll(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})|(\d{4})-(\d{1,2})-(\d{1,2})/g)) {
    const [a, mes, d] = m[4] ? [m[4], m[5], m[6]] : [m[3], m[2], m[1]];
    fechas.push(`${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return fechas;
}

function textoVencimiento(texto, d) {
  const placa = (texto.toUpperCase().match(/\b[A-Z]{3}\s?\d{2}[A-Z0-9]\b/) || [''])[0].replace(/\s/g, '');
  const [matricula, ultima] = leerFechas(texto);
  if (!matricula) return null;
  const moto = placa && pareceMoto(placa);
  const publico = /taxi|publico|bus|carga/.test(sinTildes(texto));
  const r = proximaRevision({ categoria: moto ? 'moto' : 'liviano', publico, matricula, ultima });
  if (!r) return 'No pude leer esa fecha. Escríbela así: 15/03/2021';
  const quien = placa ? `La placa ${placa}` : 'Tu vehículo';
  const dias = Math.abs(r.dias);
  const nDias = `${dias} ${dias === 1 ? 'día' : 'días'}`;
  const precio = d.servicios.find((s) => s.id === 'tecnomecanica')?.precios.find((p) => p.categoria === (moto ? 'moto' : 'liviano'));
  const textos = {
    'no-aplica': `${quien} aún no necesita revisión. La primera le toca el ${fechaLarga(r.fecha)} (en ${nDias}).`,
    pronto: `${quien} debe hacer la revisión antes del ${fechaLarga(r.fecha)}: faltan ${nDias}. ¡Agenda ya y evita la multa!`,
    'al-dia': `${quien} está al día. La próxima revisión vence el ${fechaLarga(r.fecha)} (en ${nDias}).`,
    vencida: `La revisión de ${placa || 'tu vehículo'} venció el ${fechaLarga(r.fecha)}, hace ${nDias}. Circular así tiene multa e inmovilización: ven hoy mismo.`,
    'falta-ultima': `${quien} ya pasó su primera revisión (${fechaLarga(r.fecha)}). Escríbeme también la fecha de la última revisión para decirte cuándo vence.`,
  };
  return `${textos[r.estado]}${precio ? `\nValor: ${pesos(precio.valor)} (${moto ? 'moto' : 'carro particular'}).` : ''}`;
}

// Devuelve el texto de respuesta para un mensaje del cliente, o null si debe contestar un asesor.
export function responder(texto, conversacion, { sitio = '' } = {}) {
  const d = db();
  const b = configBot();
  const t = sinTildes(texto);
  const nombre = d.config.nombre;
  const saludo = b.bienvenida.replaceAll('{nombre}', nombre);
  const enlaceAgenda = sitio ? `${sitio}/#agendar` : '';

  if (conversacion.estado === 'asesor') {
    if (/^(menu|bot|inicio)$/.test(t)) { conversacion.estado = 'bot'; return `${saludo}\n\n${menu()}`; }
    return null;
  }
  const vencimiento = textoVencimiento(texto, d);
  if (vencimiento) return `${vencimiento}\n\nEscribe 4 para agendar o 0 para ver el menú.`;

  const es = (n, ...palabras) => t === String(n) || palabras.some((p) => t.includes(p));
  if (es(1, 'precio', 'tarifa', 'cuanto', 'valor', 'costo')) return `${textoPrecios(d)}\n\nEscribe 4 para agendar o 0 para ver el menú.`;
  if (es(2, 'sede', 'cda', 'direccion', 'donde', 'ubicacion', 'queda')) return `Tenemos ${d.sedes.filter((s) => s.visible !== false).length} CDA aliados para la tecnomecánica:\n\n${textoSedes(d)}\n\nEscribe 4 para agendar o 0 para ver el menú.`;
  if (es(3, 'placa', 'vence', 'cuando me toca', 'toca la revision')) return 'Escríbeme tu placa y la fecha de matrícula (está en la licencia de tránsito). Si ya hiciste alguna revisión, agrega la fecha de la última.\n\nEjemplo: ABC123 15/03/2021 10/04/2025';
  if (es(4, 'agendar', 'cita', 'reservar', 'turno')) return `Agenda tu revisión en un minuto${enlaceAgenda ? ` aquí: ${enlaceAgenda}` : ' en nuestra página'}.\nEliges el servicio, el centro, el día y cómo pagar; te confirmamos la hora por este chat.`;
  if (es(9, 'escuela', 'curso', 'clases', 'aprender', 'categoria')) return `${textoEscuelas(d, sitio)}\n\nEscribe 0 para ver el menú.`;
  if (es(5, 'crc', 'licencia', 'examen', 'medico')) return textoCrc(d, sitio);
  if (es(6, 'pago', 'pagar', 'cuota', 'addi', 'sistecredito', 'pse', 'tarjeta')) return `${textoPagos(d)}\n\nEscribe 0 para ver el menú.`;
  if (es(7, 'horario', 'hora', 'abren', 'cierran', 'atienden')) return `${d.config.horario}\n\nEscribe 0 para ver el menú.`;
  if (es(8, 'asesor', 'humano', 'persona', 'hablar con')) {
    conversacion.estado = 'asesor';
    conversacion.pidioAsesor = new Date().toISOString();
    return 'Listo, un asesor te escribe por aquí en breve. Si quieres volver al menú automático, escribe *menu*.';
  }
  if (t === '0' || /^(hola|buenas|buenos|menu|inicio|info)/.test(t) || conversacion.mensajes.length <= 1) return `${saludo}\n\n${menu()}`;
  return `No te entendí bien.\n\n${menu()}`;
}

// ---------- Conversaciones ----------
function conversacionDe(telefono, nombre) {
  const d = db();
  let c = d.conversaciones.find((x) => x.telefono === telefono);
  if (!c) {
    c = { id: nuevoId(), telefono, nombre: nombre || '', estado: 'bot', mensajes: [], actualizada: new Date().toISOString(), noLeidos: 0 };
    d.conversaciones.unshift(c);
    if (d.conversaciones.length > MAX_CONVERSACIONES) d.conversaciones.length = MAX_CONVERSACIONES;
  }
  if (nombre) c.nombre = nombre;
  asegurarCliente({ nombre, telefono, origen: 'whatsapp' });
  return c;
}

function anotar(c, de, texto) {
  c.mensajes.push({ de, texto, fecha: new Date().toISOString() });
  if (c.mensajes.length > MAX_MENSAJES) c.mensajes.splice(0, c.mensajes.length - MAX_MENSAJES);
  c.actualizada = new Date().toISOString();
  if (de === 'cliente') c.noLeidos = (c.noLeidos || 0) + 1;
}

// ---------- Meta Cloud API ----------
export function verificarFirmaMeta(cuerpoCrudo, firma, appSecret) {
  if (!appSecret) return true; // sin clave secreta configurada no se puede comprobar (el panel lo advierte)
  if (!firma || !cuerpoCrudo) return false;
  const esperada = 'sha256=' + crypto.createHmac('sha256', appSecret).update(cuerpoCrudo).digest('hex');
  return esperada.length === firma.length && crypto.timingSafeEqual(Buffer.from(esperada), Buffer.from(firma));
}

export async function enviarWhatsApp(telefono, contenido) {
  const b = configBot();
  if (b.modo === 'qr') return ponerEnSalida(telefono, typeof contenido === 'string' ? contenido : '');
  if (b.modo === 'externo') return enviarPorBotExterno(telefono, typeof contenido === 'string' ? contenido : '');
  const { telefonoId, token } = b.cloud;
  if (!telefonoId || !token) throw new Error('Falta el ID del número o el token de Meta.');
  const cuerpo = typeof contenido === 'string'
    ? { messaging_product: 'whatsapp', to: telefono, type: 'text', text: { body: contenido.slice(0, 4000), preview_url: true } }
    : { messaging_product: 'whatsapp', to: telefono, ...contenido };
  const r = await fetch(`${GRAPH}/${encodeURIComponent(telefonoId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j.error || {};
    // 131047: pasaron más de 24 h desde el último mensaje del cliente; Meta exige una plantilla.
    const msg = e.code === 131047 || e.error_data?.details?.includes('24 hours')
      ? 'Meta no deja escribir primero a este número sin una plantilla aprobada (pasaron más de 24 horas desde su último mensaje).'
      : e.message || `Meta respondió ${r.status}.`;
    b.ultimoError = { fecha: new Date().toISOString(), mensaje: msg };
    throw new Error(msg);
  }
  return j;
}

// Mensaje que inicia el negocio (aviso al admin o confirmación al cliente): plantilla si hay una configurada.
async function enviarAviso(telefono, texto, parametros) {
  const { plantilla, idiomaPlantilla } = configBot().cloud;
  if (plantilla && configBot().modo === 'cloud') {
    return enviarWhatsApp(telefono, {
      type: 'template',
      template: { name: plantilla, language: { code: idiomaPlantilla || 'es' }, components: [{ type: 'body', parameters: parametros.map((p) => ({ type: 'text', text: String(p).slice(0, 200) })) }] },
    });
  }
  return enviarWhatsApp(telefono, texto);
}

// Procesa el JSON que manda Meta. Devuelve cuántos mensajes contestó.
export async function procesarWebhookMeta(cuerpo, req) {
  const b = configBot();
  b.ultimaActividad = new Date().toISOString();
  if (!b.activo || b.modo !== 'cloud') { guardar(); return 0; }
  let contestados = 0;
  for (const entrada of cuerpo?.entry || []) {
    for (const cambio of entrada.changes || []) {
      const v = cambio.value || {};
      const nombres = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of v.messages || []) {
        const telefono = String(m.from || '').replace(/\D/g, '');
        if (!telefono) continue;
        const c = conversacionDe(telefono, nombres[m.from]);
        if (c.vistos?.includes(m.id)) continue; // Meta puede reenviar el mismo mensaje
        c.vistos = [...(c.vistos || []).slice(-30), m.id];
        const texto = m.type === 'text' ? m.text?.body || ''
          : m.type === 'interactive' ? (m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '')
          : m.type === 'button' ? m.button?.text || ''
          : `[${m.type}]`;
        anotar(c, 'cliente', texto);
        const respuesta = m.type === 'text' || m.type === 'interactive' || m.type === 'button'
          ? responder(texto, c, { sitio: urlSitio(req) })
          : (c.estado === 'asesor' ? null : `Por ahora solo leo mensajes de texto.\n\n${menu()}`);
        if (respuesta) {
          try { await enviarWhatsApp(telefono, respuesta); anotar(c, 'bot', respuesta); contestados += 1; }
          catch (err) { anotar(c, 'error', err.message); }
        }
        if (c.estado === 'asesor' && c.pidioAsesor && !c.avisado && b.cloud.numeroAviso) {
          c.avisado = true;
          await enviarAviso(b.cloud.numeroAviso, `${c.nombre || telefono} pidió hablar con un asesor. Respóndele desde el panel.`, [c.nombre || telefono, 'pidió hablar con un asesor']).catch(() => {});
        }
      }
    }
  }
  guardar();
  return contestados;
}

// ---------- Modo «qr» (conector con WhatsApp vinculado por QR) ----------
const LATIDO_MS = 45 * 1000; // si el conector no da señales en 45 s, el panel lo muestra desconectado

function ponerEnSalida(telefono, texto) {
  const b = configBot();
  const tel = String(telefono).replace(/\D/g, '');
  if (!tel || !texto) throw new Error('Falta el número o el mensaje.');
  if (!b.activo) throw new Error('El bot está apagado en el panel.');
  if (estadoQr().estado !== 'conectado') b.ultimoError = { fecha: new Date().toISOString(), mensaje: 'WhatsApp no está conectado: el mensaje se enviará cuando se vuelva a conectar.' };
  b.qr.salida.push({ id: nuevoId(), telefono: tel, texto: texto.slice(0, 4000), fecha: new Date().toISOString() });
  if (b.qr.salida.length > 100) b.qr.salida.splice(0, b.qr.salida.length - 100);
  return { enCola: true };
}

// Estado visto por el panel: el último que informó el conector, o «desconectado» si dejó de dar señales.
export function estadoQr() {
  const q = configBot().qr;
  const e = q.estado || {};
  const vivo = q.latido && Date.now() - q.latido < LATIDO_MS;
  if (!q.latido) return { estado: 'sin-conector', detalle: 'El conector todavía no se ha encendido en ningún computador.' };
  if (!vivo) return { estado: 'desconectado', numero: e.numero || '', desde: new Date(q.latido).toISOString(), detalle: 'El computador del bot no responde (apagado, sin internet o el conector cerrado).' };
  return { estado: e.estado || 'conectando', numero: e.numero || '', desde: e.desde || null, detalle: e.detalle || '', qr: e.qr || '', codigo: e.codigo || '' };
}

// El conector informa su estado cada pocos segundos; se le devuelven las órdenes del panel y los mensajes por enviar.
export function recibirEstadoConector(cuerpo) {
  const q = configBot().qr;
  const antes = q.estado?.estado;
  const estado = ['conectado', 'esperando', 'conectando', 'desconectado'].includes(cuerpo?.estado) ? cuerpo.estado : 'conectando';
  q.estado = {
    estado,
    numero: String(cuerpo?.numero || '').replace(/\D/g, '').slice(0, 20),
    qr: estado === 'esperando' ? String(cuerpo?.qr || '').slice(0, 1000) : '',
    codigo: estado === 'esperando' ? String(cuerpo?.codigo || '').replace(/[^A-Z0-9]/gi, '').slice(0, 8) : '',
    detalle: String(cuerpo?.detalle || '').slice(0, 200),
    desde: antes === estado && q.estado?.desde ? q.estado.desde : new Date().toISOString(),
  };
  const guardarAhora = antes !== estado || !q.latido || Date.now() - q.latido > 60 * 1000 || q.orden || q.salida.length;
  q.latido = Date.now();
  const orden = q.orden || null;
  q.orden = null;
  if (guardarAhora) guardar();
  return { orden, salida: q.salida.slice(0, 20) };
}

export function marcarEnviados(ids = [], errores = []) {
  const b = configBot();
  const listos = new Set([...ids, ...errores.map((e) => e.id)].map(String));
  for (const e of errores) b.ultimoError = { fecha: new Date().toISOString(), mensaje: `No se pudo enviar un mensaje: ${String(e.mensaje || '').slice(0, 150)}` };
  b.qr.salida = b.qr.salida.filter((m) => !listos.has(m.id));
  guardar();
}

// Un mensaje que llegó al WhatsApp vinculado: se guarda en Chats y se devuelve la respuesta del bot (o null).
export async function mensajeConector({ telefono, nombre, texto, tipo = 'text', id }, req) {
  const b = configBot();
  b.ultimaActividad = new Date().toISOString();
  const tel = String(telefono || '').replace(/\D/g, '').slice(0, 20);
  if (!tel) return null;
  const c = conversacionDe(tel, String(nombre || '').slice(0, 80));
  if (id && c.vistos?.includes(id)) return null;
  if (id) c.vistos = [...(c.vistos || []).slice(-30), String(id)];
  const t = String(texto || '').slice(0, 4000);
  anotar(c, 'cliente', tipo === 'text' ? t : `[${tipo}]`);
  let respuesta = null;
  if (b.activo) {
    respuesta = tipo === 'text' ? responder(t, c, { sitio: urlSitio(req) }) : (c.estado === 'asesor' ? null : `Por ahora solo leo mensajes de texto.\n\n${menu()}`);
    if (respuesta) anotar(c, 'bot', respuesta);
    if (c.estado === 'asesor' && c.pidioAsesor && !c.avisado && b.cloud.numeroAviso) {
      c.avisado = true;
      try { ponerEnSalida(b.cloud.numeroAviso, `${c.nombre || tel} pidió hablar con un asesor. Respóndele desde el panel (Chats).`); } catch { /* sin conexión */ }
    }
  }
  guardar();
  return respuesta;
}

// ---------- Bot propio (modo «externo») ----------
// POST firmado a la URL del bot: X-CDA-Firma = sha256=HMAC(cuerpo, clave compartida).
async function postBotExterno(datos, espera = 10000) {
  const { url, secreto } = configBot().externo;
  if (!url) throw new Error('Falta la dirección (URL) de tu bot.');
  const cuerpo = JSON.stringify({ ...datos, negocio: db().config.nombre, fecha: new Date().toISOString() });
  const firma = crypto.createHmac('sha256', secreto).update(cuerpo).digest('hex');
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CDA-Firma': `sha256=${firma}` }, body: cuerpo, signal: AbortSignal.timeout(espera) });
  if (!r.ok) throw new Error(`El bot respondió ${r.status}.`);
  return r;
}

// Estado del WhatsApp del bot propio, preguntado en vivo (evento firmado «estado»).
// No se guarda en los datos: así no suma escrituras en Vercel Blob. Se recuerda 20 s.
let ultimoEstadoExterno = { hasta: 0, valor: null };
export async function estadoExterno() {
  const b = configBot();
  if (!b.externo.url) return { estado: 'sin-conector', detalle: 'Falta la dirección de tu bot.' };
  if (ultimoEstadoExterno.valor && Date.now() < ultimoEstadoExterno.hasta) return ultimoEstadoExterno.valor;
  let valor;
  try {
    const j = await (await postBotExterno({ evento: 'estado' }, 5000)).json();
    const estado = ['conectado', 'esperando', 'conectando', 'desconectado'].includes(j?.estado) ? j.estado : 'desconectado';
    valor = { estado, numero: String(j?.numero || '').replace(/\D/g, '').slice(0, 20), detalle: String(j?.detalle || '').slice(0, 200) };
  } catch (err) {
    valor = { estado: 'desconectado', detalle: `Tu bot no responde: ${err.message}` };
  }
  ultimoEstadoExterno = { hasta: Date.now() + 20000, valor };
  return valor;
}

// Respuesta de un asesor desde el panel: la envía el bot propio por su WhatsApp.
async function enviarPorBotExterno(telefono, texto) {
  const tel = String(telefono).replace(/\D/g, '');
  if (!tel || !texto) throw new Error('Falta el número o el mensaje.');
  if (!configBot().activo) throw new Error('El bot está apagado en el panel.');
  try { await postBotExterno({ evento: 'mensaje.enviar', telefono: tel, texto: texto.slice(0, 4000) }); }
  catch (err) {
    const mensaje = `No se pudo enviar por tu bot: ${err.message}`;
    configBot().ultimoError = { fecha: new Date().toISOString(), mensaje };
    throw new Error(mensaje);
  }
  return { enviado: true };
}

// El bot propio registra cada mensaje (del cliente o suyo) para que se vea en Chats.
// Devuelve el estado del chat: si es «asesor», el bot no debe contestar.
export function mensajeExterno({ telefono, nombre, de, texto, id, escalado }) {
  const b = configBot();
  b.ultimaActividad = new Date().toISOString();
  const tel = String(telefono || '').replace(/\D/g, '').slice(0, 20);
  if (!tel || !['cliente', 'bot'].includes(de)) return null;
  const c = conversacionDe(tel, String(nombre || '').slice(0, 80));
  const duplicado = id && c.vistos?.includes(String(id));
  if (id && !duplicado) c.vistos = [...(c.vistos || []).slice(-30), String(id)];
  if (!duplicado) anotar(c, de, String(texto || '').slice(0, 4000) || '[sin texto]');
  if (de === 'bot' && escalado && c.estado !== 'asesor') {
    c.estado = 'asesor';
    c.pidioAsesor = new Date().toISOString();
  }
  guardar();
  return { conversacion: c.id, estado: c.estado };
}

// ---------- Avisos de citas (los tres modos) ----------
async function avisarExterno(evento, solicitud) {
  if (!configBot().externo.url) return;
  try {
    await postBotExterno({ evento, solicitud });
  } catch (err) {
    configBot().ultimoError = { fecha: new Date().toISOString(), mensaje: `No se pudo avisar al bot: ${err.message}` };
  }
}

const describir = (s) => {
  const d = db();
  const sede = [...d.sedes, ...d.centros, ...d.escuelas].find((x) => x.id === s.sedeId)?.nombre || '';
  const servicio = d.servicios.find((x) => x.id === s.servicio)?.nombre || s.servicio;
  return { sede, servicio };
};

export async function avisarNuevaSolicitud(s) {
  const b = configBot();
  if (!b.activo) return;
  const { sede, servicio } = describir(s);
  if (b.modo === 'externo') return avisarExterno('solicitud.nueva', { ...s, sede, servicioNombre: servicio });
  if (b.avisarSolicitudes && b.cloud.numeroAviso) {
    const texto = `Nueva cita ${s.codigo}: ${s.nombre} (${s.telefono}), ${servicio}${s.placa ? `, placa ${s.placa}` : ''}, en ${sede}${s.fecha ? `, día ${s.fecha}` : ''}.`;
    await enviarAviso(b.cloud.numeroAviso, texto, [s.codigo, `${s.nombre} · ${servicio} · ${sede}`]).catch(() => {});
  }
}

export async function avisarCambioEstado(s) {
  const b = configBot();
  if (!b.activo) return;
  const { sede, servicio } = describir(s);
  if (b.modo === 'externo') return avisarExterno('solicitud.estado', { ...s, sede, servicioNombre: servicio });
  if (s.estado === 'confirmada' && b.confirmarCliente) {
    const tel = s.telefono.replace(/\D/g, '').replace(/^(3\d{9})$/, '57$1');
    const texto = `Hola ${s.nombre}, tu cita en ${db().config.nombre} quedó confirmada. Código ${s.codigo}, ${servicio}${s.placa ? ` para la placa ${s.placa}` : ''}, en ${sede}${s.fecha ? ` el ${s.fecha}` : ''}. ${s.servicio === 'crc' ? 'Lleva tu cédula y gafas o lentes si los usas.' : s.servicio === 'curso' ? 'Lleva tu cédula.' : 'Lleva la licencia de tránsito y el SOAT vigente.'}`;
    try {
      await enviarAviso(tel, texto, [s.nombre, `${s.codigo} · ${servicio} · ${sede}${s.fecha ? ` · ${s.fecha}` : ''}`]);
      anotar(conversacionDe(tel, s.nombre), 'bot', texto);
    } catch { /* el error queda en bot.ultimoError y se ve en el panel */ }
  }
}

// ---------- Para el panel ----------
const ocultar = (v) => (v ? `••••${String(v).slice(-4)}` : '');

export function configParaPanel(req) {
  const b = configBot();
  return {
    activo: b.activo, modo: b.modo, bienvenida: b.bienvenida,
    avisarSolicitudes: b.avisarSolicitudes, confirmarCliente: b.confirmarCliente,
    cloud: {
      telefonoId: b.cloud.telefonoId || '', numeroAviso: b.cloud.numeroAviso || '',
      plantilla: b.cloud.plantilla || '', idiomaPlantilla: b.cloud.idiomaPlantilla || 'es',
      verifyToken: b.cloud.verifyToken, token: ocultar(b.cloud.token), appSecret: ocultar(b.cloud.appSecret),
      webhook: `${urlSitio(req)}/api/whatsapp/webhook`,
    },
    externo: { url: b.externo.url || '', secreto: b.externo.secreto, info: `${urlSitio(req)}/api/bot/info`, solicitudes: `${urlSitio(req)}/api/bot/solicitudes` },
    qr: { secreto: b.qr.secreto, web: urlSitio(req), pendientes: b.qr.salida.length },
    numeroAviso: b.cloud.numeroAviso || '',
    ultimaActividad: b.ultimaActividad || null,
    ultimoError: b.ultimoError || null,
    listo: b.modo === 'qr' ? estadoQr().estado === 'conectado' : b.modo === 'cloud' ? Boolean(b.cloud.telefonoId && b.cloud.token) : Boolean(b.externo.url),
  };
}

export { menu, conversacionDe, anotar };
