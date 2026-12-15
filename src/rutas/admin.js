// Panel del administrador: todo lo que se ve en la página pública se edita aquí.
import { Router } from 'express';
import { db, guardar, nuevoId } from '../db.js';
import { hashClave, requiere, verificarClave, registrar, cerrarSesionesDe } from '../auth.js';
import { CATEGORIAS, ESTADOS, PAGOS, ErrorNegocio, exigir, numero, texto } from '../negocio.js';

export const admin = Router();
admin.use(requiere('admin'));

const lista = (v, max = 30) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x) => texto(x, 120)).filter(Boolean).slice(0, max);
const bool = (v) => v === true || v === 'true' || v === 'on';
const coordenada = (v, min, max) => { const n = numero(v); return n != null && n >= min && n <= max ? n : null; };
// Solo se aceptan enlaces web o rutas propias (evita enlaces javascript: en la página pública).
const enlace = (v) => { const t = texto(v, 500); return t === '' || /^(https?:\/\/|\/|mailto:|tel:)/i.test(t) ? t : ''; };

// Cómo se limpia cada colección editable. Cada función recibe lo enviado y devuelve el registro.
const LIMPIAR = {
  servicios: (b) => ({
    foto: b.foto === '-' ? '-' : enlace(b.foto),
    nombre: texto(b.nombre, 80), corto: texto(b.corto, 30), resumen: texto(b.resumen, 300), incluye: lista(b.incluye),
    precios: (Array.isArray(b.precios) ? b.precios : []).slice(0, 6).map((p) => ({
      categoria: texto(p.categoria, 20).replace(/[^\w-]/g, '') || 'liviano', etiqueta: texto(p.etiqueta, 40), valor: Math.max(0, Math.round(numero(p.valor) ?? 0)),
    })).filter((p) => p.etiqueta && p.valor),
    visible: bool(b.visible), orden: numero(b.orden) ?? 0,
  }),
  sedes: (b) => ({
    nombre: texto(b.nombre, 60), zona: texto(b.zona, 60), direccion: texto(b.direccion, 160), telefono: texto(b.telefono, 30),
    categorias: (Array.isArray(b.categorias) ? b.categorias : []).filter((c) => CATEGORIAS.includes(c)),
    lat: coordenada(b.lat, -5, 15), lng: coordenada(b.lng, -82, -66), foto: enlace(b.foto), visible: bool(b.visible),
  }),
  centros: (b) => ({
    nombre: texto(b.nombre, 80), direccion: texto(b.direccion, 160), telefono: texto(b.telefono, 30), nota: texto(b.nota, 200),
    sencillo: Math.max(0, Math.round(numero(b.sencillo) ?? 0)), combo: Math.max(0, Math.round(numero(b.combo) ?? 0)),
    lat: coordenada(b.lat, -5, 15), lng: coordenada(b.lng, -82, -66), visible: bool(b.visible),
  }),
  escuelas: (b) => ({
    nombre: texto(b.nombre, 80), ciudad: texto(b.ciudad, 60), direccion: texto(b.direccion, 160), telefono: texto(b.telefono, 30), foto: enlace(b.foto),
    categorias: (Array.isArray(b.categorias) ? b.categorias : String(b.categorias || '').split(/[\s,;]+/)).map((c) => texto(c, 4).toUpperCase()).filter((c) => /^[ABC][1-3]$/.test(c)).slice(0, 9),
    lat: coordenada(b.lat, -5, 15), lng: coordenada(b.lng, -82, -66), visible: bool(b.visible),
  }),
  preguntas: (b) => ({ pregunta: texto(b.pregunta, 160), respuesta: texto(b.respuesta, 800), visible: bool(b.visible), orden: numero(b.orden) ?? 0 }),
};
const OBLIGATORIO = { servicios: 'nombre', sedes: 'nombre', centros: 'nombre', escuelas: 'nombre', preguntas: 'pregunta' };

function coleccion(req) {
  const nombre = req.params.coleccion;
  if (!LIMPIAR[nombre]) throw new ErrorNegocio('Sección desconocida.', 404);
  return nombre;
}

admin.get('/todo', (_req, res) => {
  const { usuarios, fotos, conversaciones, sesiones, bloqueos, ...resto } = db();
  const { bot, ...config } = resto.config;
  resto.config = config;
  res.json(resto);
});

admin.put('/config', (req, res) => {
  const c = db().config;
  const b = req.body || {};
  for (const k of ['nombre', 'heroLinea1', 'heroLinea2', 'region', 'telefono', 'correo']) if (k in b) c[k] = texto(b[k], 80);
  for (const k of ['heroTitulo', 'heroTexto', 'horario']) if (k in b) c[k] = texto(b[k], 300);
  if ('whatsapp' in b) c.whatsapp = texto(b.whatsapp, 20).replace(/\D/g, '');
  for (const k of ['instagram', 'facebook', 'tiktok', 'youtube']) if (k in b) c[k] = enlace(b[k]);
  if (b.pagos) {
    c.pagos ??= {};
    for (const k of PAGOS) {
      const p = b.pagos[k];
      if (!p) continue;
      c.pagos[k] = { activo: bool(p.activo), nombre: texto(p.nombre, 40), texto: texto(p.texto, 300), enlace: enlace(p.enlace), pasos: lista(p.pasos, 5) };
    }
  }
  if (b.soat) c.soat = { texto: texto(b.soat.texto, 300), enlace: enlace(b.soat.enlace) };
  // Textos de las secciones, fotos sueltas y colores (claves de public/js/textos-base.js)
  const clave = (k) => /^[a-zA-Z0-9]{1,30}$/.test(k);
  if (b.textos && typeof b.textos === 'object') {
    c.textos ??= {};
    for (const [k, val] of Object.entries(b.textos).slice(0, 80)) if (clave(k)) c.textos[k] = String(val ?? '').replace(/\r/g, '').trim().slice(0, 800);
  }
  if (b.fotos && typeof b.fotos === 'object') {
    c.fotos ??= {};
    for (const [k, val] of Object.entries(b.fotos).slice(0, 40)) if (clave(k)) c.fotos[k] = val === '-' ? '-' : enlace(val);
  }
  if (b.colores && typeof b.colores === 'object') {
    c.colores = {};
    for (const k of ['principal', 'turquesa', 'verde', 'naranja']) if (/^#[0-9a-f]{6}$/i.test(b.colores[k] || '')) c.colores[k] = b.colores[k].toLowerCase();
  }
  exigir(c.nombre, 'El nombre del negocio no puede quedar vacío.');
  guardar();
  registrar(req, 'Editó textos, fotos, colores, contacto o pagos de la página');
  const { bot, ...sinBot } = c;
  res.json(sinBot);
});

// Foto ya comprimida en el navegador (JPEG o WebP, máx. ~1 MB). Devuelve la dirección para usarla en una sede.
admin.post('/fotos', (req, res) => {
  const datos = String(req.body?.datos || '');
  exigir(/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(datos), 'Ese archivo no es una imagen válida.');
  exigir(datos.length < 1_400_000, 'La foto es muy pesada; usa una más pequeña.');
  const foto = { id: nuevoId(), datos, subida: new Date().toISOString() };
  db().fotos.push(foto);
  guardar();
  res.status(201).json({ url: `/api/fotos/${foto.id}` });
});

admin.post('/:coleccion', (req, res) => {
  const nombre = coleccion(req);
  const registro = { id: nuevoId(), ...LIMPIAR[nombre](req.body || {}) };
  exigir(registro[OBLIGATORIO[nombre]], 'Completa el nombre antes de guardar.');
  db()[nombre].push(registro);
  registrar(req, `Creó en ${nombre}`, registro[OBLIGATORIO[nombre]]);
  guardar();
  res.status(201).json(registro);
});

admin.put('/:coleccion/:id', (req, res) => {
  const nombre = coleccion(req);
  const registro = db()[nombre].find((x) => x.id === req.params.id);
  exigir(registro, 'Ese elemento ya no existe.');
  const nuevo = LIMPIAR[nombre](req.body || {});
  exigir(nuevo[OBLIGATORIO[nombre]], 'El nombre no puede quedar vacío.');
  Object.assign(registro, nuevo);
  registrar(req, `Editó en ${nombre}`, registro[OBLIGATORIO[nombre]]);
  guardar();
  res.json(registro);
});

admin.delete('/:coleccion/:id', (req, res) => {
  const nombre = coleccion(req);
  const d = db();
  const borrado = d[nombre].find((x) => x.id === req.params.id);
  if (borrado) registrar(req, `Borró en ${nombre}`, borrado[OBLIGATORIO[nombre]]);
  d[nombre] = d[nombre].filter((x) => x.id !== req.params.id);
  guardar();
  res.json({ ok: true });
});

admin.put('/clave', (req, res) => {
  const { actual, nueva } = req.body || {};
  exigir(verificarClave(actual || '', req.usuario.clave), 'La contraseña actual no es correcta.');
  exigir(String(nueva || '').length >= 8, 'La nueva contraseña debe tener al menos 8 caracteres.');
  req.usuario.clave = hashClave(String(nueva));
  // Las demás sesiones abiertas con la contraseña vieja se cierran.
  cerrarSesionesDe(req.usuario.id, req.sesion);
  registrar(req, 'Cambió su contraseña');
  guardar();
  res.json({ ok: true });
});
