// Conector de WhatsApp de renueva.com (vinculado con código QR, igual que el bot de CENFIA).
//
// Corre en un computador que quede encendido. Vincula el WhatsApp del negocio (Dispositivos vinculados) y:
// - cada 5 segundos le cuenta a la página su estado y el código QR (el panel lo muestra en «Bot de WhatsApp»);
// - le pasa a la página cada mensaje que llega y envía la respuesta del bot;
// - envía lo que se responde desde el panel (Chats) y los avisos de citas;
// - obedece los botones del panel «Reconectar» y «Vincular de nuevo».
//
// Configuración en el archivo .env de esta carpeta (ver .env.ejemplo).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import wweb from 'whatsapp-web.js';
import qrTerminal from 'qrcode-terminal';

const { Client, LocalAuth } = wweb;
const CARPETA = path.dirname(fileURLToPath(import.meta.url));

// ---------- Configuración (.env sencillo, sin librerías) ----------
const archivoEnv = path.join(CARPETA, '.env');
if (fs.existsSync(archivoEnv)) {
  for (const linea of fs.readFileSync(archivoEnv, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const WEB = (process.env.WEB_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.CONECTOR_CLAVE || '';
const NUMERO = (process.env.NUMERO_WHATSAPP || '').replace(/\D/g, ''); // opcional: vincular con código de 8 letras en vez de QR
if (!WEB || !CLAVE) {
  console.error('\n  Falta configurar el archivo .env (WEB_URL y CONECTOR_CLAVE). Cópialos del panel: Bot de WhatsApp → Preparar el computador.\n');
  process.exit(1);
}

const log = (...a) => console.log(new Date().toLocaleTimeString('es-CO'), ...a);

async function pedir(ruta, cuerpo) {
  const r = await fetch(`${WEB}/api/conector${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CLAVE}` },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `La página respondió ${r.status}`);
  return j;
}

// ---------- WhatsApp ----------
let estado = { estado: 'conectando', numero: '', qr: '', codigo: '', detalle: '' };
let cliente = null;
let reiniciando = false;

function crearCliente() {
  const c = new Client({
    authStrategy: new LocalAuth({ dataPath: path.join(CARPETA, '.sesion') }),
    puppeteer: { args: ['--no-sandbox'], ...(process.env.CHROME_RUTA && { executablePath: process.env.CHROME_RUTA }) },
    ...(NUMERO && { pairWithPhoneNumber: { phoneNumber: NUMERO, showNotification: true } }),
  });
  c.on('qr', (qr) => {
    estado = { ...estado, estado: 'esperando', qr, detalle: '' };
    log('Esperando vinculación. Escanea el código en el panel o aquí:');
    qrTerminal.generate(qr, { small: true });
    informar();
  });
  c.on('code', (codigo) => {
    estado = { ...estado, estado: 'esperando', codigo, detalle: '' };
    log(`Código para vincular: ${codigo.slice(0, 4)}-${codigo.slice(4)}`);
    informar();
  });
  c.on('authenticated', () => { estado = { ...estado, estado: 'conectando', qr: '', codigo: '', detalle: 'Vinculado, cargando chats…' }; informar(); });
  c.on('auth_failure', (m) => { estado = { ...estado, estado: 'desconectado', detalle: `Falló la vinculación: ${m}` }; informar(); });
  c.on('ready', () => {
    estado = { estado: 'conectado', numero: c.info?.wid?.user || '', qr: '', codigo: '', detalle: '' };
    log(`Conectado como +${estado.numero}`);
    informar();
  });
  c.on('disconnected', (motivo) => {
    log('WhatsApp se desconectó:', motivo);
    estado = { ...estado, estado: 'desconectado', detalle: motivo === 'LOGOUT' ? 'El celular desvinculó este dispositivo.' : String(motivo) };
    informar();
    reiniciar(motivo === 'LOGOUT');
  });
  c.on('message', (m) => alRecibir(m).catch((e) => log('No se pudo procesar un mensaje:', e.message)));
  return c;
}

// WhatsApp identifica a muchos contactos con un id privado (@lid): se busca su número real.
const numeros = new Map();
async function numeroDe(chatId) {
  if (!chatId.endsWith('@lid')) return chatId.split('@')[0];
  if (numeros.has(chatId)) return numeros.get(chatId);
  try {
    const [r] = await cliente.getContactLidAndPhone([chatId]);
    const n = r?.pn?.split('@')[0] || null;
    if (n) numeros.set(chatId, n);
    return n;
  } catch { return null; }
}

async function alRecibir(m) {
  if (m.fromMe || !(m.from.endsWith('@c.us') || m.from.endsWith('@lid'))) return; // ni grupos ni estados
  const telefono = await numeroDe(m.from);
  if (!telefono) return;
  let nombre = '';
  try { const contacto = await m.getContact(); nombre = contacto.pushname || contacto.name || ''; } catch { /* sin nombre */ }
  const tipo = m.type === 'chat' ? 'text' : m.type;
  const { respuesta } = await pedir('/mensaje', { telefono, nombre, texto: m.body || '', tipo, id: m.id?.id });
  if (respuesta) await enviar(m.from, telefono, respuesta);
}

async function enviar(chatId, telefono, texto) {
  try { await cliente.sendMessage(chatId, texto); }
  catch { await cliente.sendMessage(`${telefono}@c.us`, texto); } // a veces falla con @lid: se reintenta con el número
}

// ---------- Latido: estado, órdenes del panel y mensajes por enviar ----------
let informando = false;
async function informar() {
  if (informando) return;
  informando = true;
  try {
    const { orden, salida = [] } = await pedir('/estado', estado);
    if (orden === 'reconectar') { log('El panel pidió reconectar.'); return reiniciar(false); }
    if (orden === 'desvincular') { log('El panel pidió vincular de nuevo.'); return reiniciar(true); }
    if (estado.estado === 'conectado' && salida.length) {
      const ids = []; const errores = [];
      for (const s of salida) {
        try { await cliente.sendMessage(`${s.telefono}@c.us`, s.texto); ids.push(s.id); }
        catch (e) { errores.push({ id: s.id, mensaje: e.message }); }
      }
      await pedir('/enviados', { ids, errores });
      log(`Enviados ${ids.length} mensaje(s) del panel${errores.length ? `, ${errores.length} con error` : ''}.`);
    }
  } catch (e) {
    log('Sin comunicación con la página:', e.message);
  } finally {
    informando = false;
  }
}

async function reiniciar(borrarSesion) {
  if (reiniciando) return;
  reiniciando = true;
  estado = { estado: 'conectando', numero: borrarSesion ? '' : estado.numero, qr: '', codigo: '', detalle: borrarSesion ? 'Cerrando la sesión para vincular de nuevo…' : 'Reiniciando la conexión…' };
  informar();
  try {
    if (borrarSesion) await cliente.logout().catch(() => {});
    await cliente.destroy().catch(() => {});
  } catch { /* ya estaba cerrado */ }
  if (borrarSesion) fs.rmSync(path.join(CARPETA, '.sesion'), { recursive: true, force: true });
  setTimeout(() => {
    cliente = crearCliente();
    cliente.initialize().catch((e) => { estado = { ...estado, estado: 'desconectado', detalle: e.message }; informar(); });
    reiniciando = false;
  }, 3000);
}

log(`Conector de WhatsApp para ${WEB}`);
cliente = crearCliente();
cliente.initialize().catch((e) => { estado = { ...estado, estado: 'desconectado', detalle: e.message }; informar(); });
setInterval(informar, 5000);
informar();
