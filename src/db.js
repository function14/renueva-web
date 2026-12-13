// Almacén de datos. Todas las consultas pasan por aquí, así que cambiarlo por Postgres es local a este módulo.
//
// - En el computador: un archivo JSON (datos/db.json).
// - En Vercel (hay BLOB_READ_WRITE_TOKEN): Vercel Blob. El disco de Vercel es de solo lectura y cada visita
//   puede caer en un servidor distinto, así que los datos viven en la nube:
//     · Cada guardado sube una versión nueva con fecha (nunca se lee una copia vieja de la CDN) y se
//       conservan las 5 últimas.
//     · El archivo va CIFRADO (AES-256-GCM, clave derivada de SESSION_SECRET) porque los blobs son
//       públicos y aquí hay teléfonos de clientes y contraseñas.
//     · Antes de cada petición a /api se sincroniza con la versión más reciente (sincronizar()) y antes de
//       responder se espera a que termine de subir lo guardado (esperarGuardado()).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { crearSemilla, VERSION_DATOS } from './semilla.js';

const ARCHIVO = path.resolve(process.env.DB_FILE || 'datos/db.json');
const COLECCIONES = ['usuarios', 'servicios', 'sedes', 'centros', 'escuelas', 'preguntas', 'solicitudes', 'fotos', 'conversaciones', 'clientes', 'cotizaciones', 'sesiones', 'actividad', 'bloqueos'];
export const EN_NUBE = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const PREFIJO = 'cda-auto-mas/db-';
const VERSIONES = 5;

let datos = null;
let versionCargada = null; // nombre del blob que está en memoria
let pendiente = Promise.resolve();

export function db() {
  if (!datos) {
    if (EN_NUBE) throw new Error('Datos no sincronizados: falta llamar a sincronizar() antes.');
    cargarArchivo();
  }
  return datos;
}

function completar(d) {
  for (const c of COLECCIONES) d[c] ??= [];
  d.config ??= {};
  return d;
}

// Datos de una versión vieja de la página (p. ej. los de CDA Auto Más, antes de renueva.com): se rehacen con la semilla nueva.
const vieja = (d) => (d.version || 1) < VERSION_DATOS;

function cargarArchivo() {
  if (!fs.existsSync(ARCHIVO)) return reiniciar();
  datos = completar(JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')));
  if (vieja(datos)) reiniciar();
}

export function reiniciar() {
  datos = completar(crearSemilla());
  guardar();
}

export function guardar() {
  if (EN_NUBE) {
    const copia = JSON.stringify(datos);
    pendiente = pendiente.then(() => subir(copia)).catch((err) => console.error('No se pudo guardar en Blob:', err));
    return;
  }
  fs.mkdirSync(path.dirname(ARCHIVO), { recursive: true });
  const temporal = `${ARCHIVO}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(datos, null, 1));
  fs.renameSync(temporal, ARCHIVO);
}

export const esperarGuardado = () => pendiente;

// ---------- Nube (Vercel Blob) ----------
let blobLib;
const blob = async () => (blobLib ||= await import('@vercel/blob'));

function clave() {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto) throw new Error('Falta SESSION_SECRET en Vercel (se usa para cifrar los datos).');
  return crypto.createHash('sha256').update(`${secreto}:datos`).digest();
}

function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', clave(), iv);
  const datosCifrados = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), datos: datosCifrados.toString('base64') });
}

function descifrar(cuerpo) {
  const { iv, tag, datos: d } = JSON.parse(cuerpo);
  const c = crypto.createDecipheriv('aes-256-gcm', clave(), Buffer.from(iv, 'base64'));
  c.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([c.update(Buffer.from(d, 'base64')), c.final()]).toString('utf8');
}

const masNuevoPrimero = (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt);

async function subir(texto) {
  const { put, list, del } = await blob();
  // Sufijo aleatorio: el nombre no se puede adivinar (además el contenido va cifrado).
  const r = await put(`${PREFIJO}${Date.now()}.json`, cifrar(texto), { access: 'public', contentType: 'application/json', addRandomSuffix: true });
  versionCargada = r.pathname;
  const { blobs } = await list({ prefix: PREFIJO, limit: 100 });
  const viejos = blobs.sort(masNuevoPrimero).slice(VERSIONES).map((b) => b.url);
  if (viejos.length) await del(viejos);
}

// Trae la versión más reciente si cambió desde la última vez (otro servidor pudo haber guardado).
export async function sincronizar() {
  if (!EN_NUBE) return;
  await pendiente;
  const { list } = await blob();
  const { blobs } = await list({ prefix: PREFIJO, limit: 100 });
  if (!blobs.length) {
    // Primera vez en la nube: se crean los datos de demostración.
    datos = completar(crearSemilla());
    guardar();
    await pendiente;
    return;
  }
  const ultimo = blobs.sort(masNuevoPrimero)[0];
  if (datos && ultimo.pathname === versionCargada) return;
  const r = await fetch(ultimo.url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`No se pudieron leer los datos (${r.status}).`);
  datos = completar(JSON.parse(descifrar(await r.text())));
  versionCargada = ultimo.pathname;
  if (vieja(datos)) {
    datos = completar(crearSemilla());
    guardar();
    await pendiente;
  }
}

export const nuevoId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 10);

// Código corto que el cliente puede dictar por teléfono (sin 0/O ni 1/I).
export function codigoSolicitud() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(6), (b) => letras[b % letras.length]).join('');
}
