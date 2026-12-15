// Seguridad del panel (igual que el panel de CENFIA):
// - Sesiones guardadas en el servidor: la cookie solo lleva un código al azar; en los datos se guarda su huella
//   (SHA-256), así que se pueden cerrar en cualquier momento y una copia de los datos no sirve para entrar.
// - La sesión vence tras 8 horas sin actividad y al cerrar el navegador (cookie sin fecha). Al cerrar la
//   pestaña o salir del panel, la página avisa y la sesión muere en 20 segundos; solo revive si se vuelve a abrir
//   el panel (recargar). Visitar la página pública no la mantiene viva.
// - 5 contraseñas equivocadas desde la misma IP o para la misma cuenta → bloqueo de 1 minuto.
// - Roles: «admin» (todo) y «asesor» (citas, clientes, cotizaciones y chats; no toca la página ni la configuración).
// - Las secciones delicadas (usuarios, bot) piden otra vez la clave y quedan abiertas 10 minutos.
// - Cada acción importante queda en el registro de actividad.
import crypto from 'node:crypto';
import { db, guardar, nuevoId } from './db.js';

export const ROLES = ['admin', 'asesor'];
const INACTIVIDAD_MS = 8 * 60 * 60 * 1000;
const CIERRE_PESTANA_MS = 20 * 1000;
const RECARGA_MS = 8 * 1000;
const MAX_FALLOS = 5;
const BLOQUEO_MS = 60 * 1000;
export const DESBLOQUEO_MS = 10 * 60 * 1000;
const MAX_ACTIVIDAD = 1000;
const COOKIE = 'cda_sesion';

export function hashClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `${sal}:${crypto.scryptSync(clave, sal, 32).toString('hex')}`;
}

export function verificarClave(clave, guardada) {
  const [sal, hash] = String(guardada).split(':');
  if (!sal || !hash) return false;
  const calculado = crypto.scryptSync(String(clave), sal, 32);
  const esperado = Buffer.from(hash, 'hex');
  return esperado.length === calculado.length && crypto.timingSafeEqual(calculado, esperado);
}

const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const ipDe = (req) => String(req.ip || '').replace(/^::ffff:/, '');
const dispositivo = (req) => {
  const a = req.get('user-agent') || '';
  const tipo = /Mobi|Android|iPhone/i.test(a) ? 'Celular' : 'Computador';
  const nav = /Edg\//.test(a) ? 'Edge' : /Chrome\//.test(a) ? 'Chrome' : /Firefox\//.test(a) ? 'Firefox' : /Safari\//.test(a) ? 'Safari' : 'Navegador';
  return `${tipo} · ${nav}`;
};

function leerCookie(req, nombre) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return decodeURIComponent(v.join('='));
  }
  return null;
}

// ---------- Registro de actividad ----------
export function registrar(req, accion, detalle = '') {
  const d = db();
  d.actividad.unshift({
    id: nuevoId(), fecha: new Date().toISOString(), accion, detalle: String(detalle).slice(0, 300),
    usuario: req?.usuario?.nombre || req?.usuarioIntento || '—', ip: req ? ipDe(req) : '',
  });
  if (d.actividad.length > MAX_ACTIVIDAD) d.actividad.length = MAX_ACTIVIDAD;
}

// ---------- Bloqueo por intentos fallidos (se guarda en los datos: sirve aunque haya varios servidores) ----------
function registroIntentos(clave) {
  const d = db();
  const ahora = Date.now();
  d.bloqueos = d.bloqueos.filter((b) => b.hasta > ahora || b.ultimo > ahora - BLOQUEO_MS * 3);
  const r = d.bloqueos.find((b) => b.clave === clave);
  // Un bloqueo nunca dura más que BLOQUEO_MS desde el último intento (también los que se guardaron cuando duraba más).
  if (r && r.hasta > r.ultimo + BLOQUEO_MS) r.hasta = r.ultimo + BLOQUEO_MS;
  return r;
}

export function minutosBloqueo(claves) {
  const ahora = Date.now();
  let hasta = 0;
  for (const c of claves) { const r = registroIntentos(c); if (r?.hasta > ahora) hasta = Math.max(hasta, r.hasta); }
  return hasta ? Math.ceil((hasta - ahora) / 60000) : 0;
}

export function anotarFallo(claves) {
  const ahora = Date.now();
  let bloqueado = false;
  for (const c of claves) {
    let r = registroIntentos(c);
    if (!r) { r = { clave: c, fallos: 0, hasta: 0, ultimo: ahora }; db().bloqueos.push(r); }
    if (r.hasta && r.hasta <= ahora) { r.fallos = 0; r.hasta = 0; } // ya pasó un bloqueo: se cuenta de nuevo
    r.fallos += 1;
    r.ultimo = ahora;
    if (r.fallos >= MAX_FALLOS) { r.hasta = ahora + BLOQUEO_MS; bloqueado = true; }
  }
  return bloqueado;
}

export function limpiarFallos(claves) {
  const d = db();
  d.bloqueos = d.bloqueos.filter((b) => !claves.includes(b.clave));
}

// ---------- Sesiones ----------
export function abrirSesion(req, res, usuario) {
  const d = db();
  const token = crypto.randomBytes(32).toString('hex');
  const ahora = Date.now();
  d.sesiones = d.sesiones.filter((s) => s.expira > ahora);
  d.sesiones.push({ id: nuevoId(), huella: huella(token), uid: usuario.id, creada: new Date(ahora).toISOString(), expira: ahora + INACTIVIDAD_MS, ip: ipDe(req), dispositivo: dispositivo(req), desbloqueoHasta: 0 });
  usuario.ultimoAcceso = new Date(ahora).toISOString();
  // Sin maxAge: el navegador borra la cookie al cerrarse.
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL), path: '/' });
}

function sesionDe(req) {
  const token = leerCookie(req, COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const h = huella(token);
  return db().sesiones.find((s) => s.huella === h) || null;
}

export function cerrarSesion(req, res) {
  const s = sesionDe(req);
  if (s) db().sesiones = db().sesiones.filter((x) => x !== s);
  res.clearCookie(COOKIE, { path: '/' });
}

// La pestaña se está cerrando (o recargando): la sesión vence en 20 s si no vuelve a usarse.
export function cierrePestana(req) {
  const s = sesionDe(req);
  if (s) { s.expira = Math.min(s.expira, Date.now() + CIERRE_PESTANA_MS); s.cerrando = true; s.cerrandoDesde = Date.now(); }
}

// Adjunta req.usuario y req.sesion si la sesión es válida; no bloquea.
export function leerSesion(req, _res, next) {
  const s = sesionDe(req);
  const ahora = Date.now();
  if (s) {
    // Salió del panel: solo una recarga inmediata (unos segundos) conserva la sesión; volver más tarde pide la clave.
    const salio = s.cerrando && ahora - (s.cerrandoDesde || 0) > RECARGA_MS;
    const usuario = !salio && s.expira > ahora && db().usuarios.find((u) => u.id === s.uid && u.activo);
    if (usuario) {
      req.usuario = usuario;
      req.sesion = s;
    } else {
      db().sesiones = db().sesiones.filter((x) => x !== s);
      req.renovar = true;
    }
  }
  next();
}

// Solo el uso del panel mantiene viva la sesión (la página pública no). Se guarda como mucho cada 5 minutos.
export function renovarSesion(req) {
  const s = req.sesion;
  if (!s) return;
  const ahora = Date.now();
  if (s.cerrando || s.expira - ahora < INACTIVIDAD_MS - 5 * 60 * 1000) {
    s.cerrando = false;
    s.cerrandoDesde = 0;
    s.expira = ahora + INACTIVIDAD_MS;
    guardar();
  }
}

export const requiere = (...roles) => (req, res, next) => {
  if (!req.usuario) return res.status(401).json({ error: 'Tu sesión venció. Vuelve a ingresar.' });
  if (roles.length && !roles.includes(req.usuario.rol)) return res.status(403).json({ error: 'Tu usuario no tiene permiso para esta sección.' });
  renovarSesion(req);
  next();
};

// Secciones delicadas: hay que volver a escribir la clave (la propia, o la clave maestra PANEL_CLAVE si está definida).
export const requiereDesbloqueo = (req, res, next) => {
  if (req.sesion?.desbloqueoHasta > Date.now()) return next();
  res.status(423).json({ error: 'Escribe tu contraseña para abrir esta sección.', bloqueado: true });
};

export function claveMaestraCorrecta(req, clave) {
  const maestra = process.env.PANEL_CLAVE;
  if (maestra) {
    const a = Buffer.from(String(clave)); const b = Buffer.from(maestra);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verificarClave(clave, req.usuario.clave);
}

export const sesionesDe = (uid) => db().sesiones.filter((s) => s.uid === uid && s.expira > Date.now());

export function cerrarSesionesDe(uid, salvo = null) {
  db().sesiones = db().sesiones.filter((s) => s.uid !== uid || s === salvo);
}

export { guardar };
