import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';

const DURACION_SESION_MS = 12 * 60 * 60 * 1000;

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

let secretoCache;
function secreto() {
  if (secretoCache) return secretoCache;
  if (process.env.SESSION_SECRET) return (secretoCache = process.env.SESSION_SECRET);
  const archivo = path.resolve('datos/.secreto');
  if (!fs.existsSync(archivo)) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(archivo, crypto.randomBytes(32).toString('hex'));
  }
  return (secretoCache = fs.readFileSync(archivo, 'utf8').trim());
}

const firmar = (texto) => crypto.createHmac('sha256', secreto()).update(texto).digest('base64url');

function leerCookie(req, nombre) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function abrirSesion(res, usuario) {
  const cuerpo = Buffer.from(JSON.stringify({ uid: usuario.id, exp: Date.now() + DURACION_SESION_MS })).toString('base64url');
  res.cookie('sesion', `${cuerpo}.${firmar(cuerpo)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: DURACION_SESION_MS,
    path: '/',
  });
}

export function cerrarSesion(res) {
  res.clearCookie('sesion', { path: '/' });
}

// Adjunta req.usuario si la cookie es válida; no bloquea.
export function leerSesion(req, _res, next) {
  const valor = leerCookie(req, 'sesion');
  if (valor) {
    const [cuerpo, firma] = valor.split('.');
    const esperada = cuerpo && firmar(cuerpo);
    if (firma && esperada.length === firma.length && crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) {
      try {
        const { uid, exp } = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
        const usuario = exp > Date.now() && db().usuarios.find((u) => u.id === uid && u.activo);
        if (usuario) req.usuario = usuario;
      } catch { /* cookie corrupta: se ignora */ }
    }
  }
  next();
}

export const requiere = (...roles) => (req, res, next) => {
  if (!req.usuario) return res.status(401).json({ error: 'Inicia sesión para continuar.' });
  if (roles.length && !roles.includes(req.usuario.rol)) return res.status(403).json({ error: 'No tienes permiso para esta sección.' });
  next();
};

// Límite simple de intentos de inicio de sesión por IP.
const intentos = new Map();
export function limiteLogin(req, res, next) {
  const ahora = Date.now();
  const reg = intentos.get(req.ip) || { n: 0, desde: ahora };
  if (ahora - reg.desde > 15 * 60 * 1000) Object.assign(reg, { n: 0, desde: ahora });
  if (reg.n >= 10) return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos.' });
  reg.n += 1;
  intentos.set(req.ip, reg);
  next();
}
export const limpiarIntentos = (ip) => intentos.delete(ip);
