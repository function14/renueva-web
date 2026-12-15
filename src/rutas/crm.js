// Gestión del negocio (administradores y asesores): resumen, citas, clientes y cotizaciones.
// Y solo administradores: usuarios del panel, sesiones abiertas y registro de actividad.
import { Router } from 'express';
import { db, guardar, nuevoId } from '../db.js';
import { requiere, requiereDesbloqueo, registrar, hashClave, ROLES, sesionesDe, cerrarSesionesDe } from '../auth.js';
import { CATEGORIAS, ESTADOS, PAGOS, exigir, numero, texto, limpiarPlaca } from '../negocio.js';
import { asegurarCliente, completarClientes, historialDe, normalizarTelefono } from '../clientes.js';
import { crearSolicitud, lugarPorId } from './publico.js';
import { avisarCambioEstado, enviarWhatsApp, configBot } from '../bot.js';

export const crm = Router();
crm.use(requiere('admin', 'asesor'));

const hoy = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10); // fecha de Colombia (UTC-5)

// Lo que el panel necesita para pintar nombres de servicios y sedes, y quién está conectado.
crm.get('/base', (req, res) => {
  const d = db();
  if (!d.clientes.length && (d.solicitudes.length || d.conversaciones.length)) { completarClientes(); guardar(); }
  const { nombre, email, rol, id } = req.usuario;
  res.json({
    yo: { id, nombre, email, rol, desbloqueado: req.sesion.desbloqueoHasta > Date.now() },
    negocio: d.config.nombre, whatsappNegocio: d.config.whatsapp,
    servicios: d.servicios.map(({ id: i, nombre: n, corto, precios }) => ({ id: i, nombre: n, corto, precios })),
    // Todos los lugares donde se agenda: CDA (tecnomecánica y SOAT), CRC (examen médico) y escuelas (cursos).
    sedes: [
      ...d.sedes.map(({ id: i, nombre: n, categorias, direccion }) => ({ id: i, nombre: n, categorias, direccion, tipo: 'sedes' })),
      ...d.centros.map(({ id: i, nombre: n, direccion }) => ({ id: i, nombre: n, categorias: [], direccion, tipo: 'centros' })),
      ...d.escuelas.map(({ id: i, nombre: n, direccion }) => ({ id: i, nombre: n, categorias: [], direccion, tipo: 'escuelas' })),
    ],
    pagos: Object.fromEntries(Object.entries(d.config.pagos || {}).map(([k, p]) => [k, { nombre: p.nombre, activo: p.activo }])),
    // Se puede escribir por WhatsApp desde el panel (Meta, conector QR o el bot propio con su URL).
    botCloud: Boolean(configBot().activo && (['cloud', 'qr'].includes(configBot().modo) || (configBot().modo === 'externo' && configBot().externo.url))),
  });
});

crm.get('/resumen', (_req, res) => {
  const d = db();
  const h = hoy();
  const abiertas = d.solicitudes.filter((s) => ['nueva', 'confirmada'].includes(s.estado));
  res.json({
    citasHoy: abiertas.filter((s) => s.fecha === h).length,
    citasNuevas: d.solicitudes.filter((s) => s.estado === 'nueva').length,
    citasProximas: abiertas.filter((s) => s.fecha && s.fecha >= h).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || ''))).slice(0, 6),
    chatsSinLeer: d.conversaciones.reduce((n, c) => n + (c.noLeidos || 0), 0),
    chatsConAsesor: d.conversaciones.filter((c) => c.estado === 'asesor').length,
    cotizacionesAbiertas: d.cotizaciones.filter((q) => ['borrador', 'enviada'].includes(q.estado)).length,
    valorCotizado: d.cotizaciones.filter((q) => q.estado === 'enviada').reduce((n, q) => n + q.total, 0),
    clientes: d.clientes.length,
    clientesMes: d.clientes.filter((c) => c.creado >= h.slice(0, 8) + '01').length,
  });
});

// ---------- Citas ----------
crm.get('/citas', (_req, res) => res.json(db().solicitudes));

crm.post('/citas', (req, res) => {
  const s = crearSolicitud(req.body, 'panel');
  const hora = texto(req.body?.hora, 5);
  if (/^\d{2}:\d{2}$/.test(hora)) s.hora = hora;
  if (req.body?.nota) s.nota = texto(req.body.nota, 300);
  registrar(req, 'Creó una cita', `${s.codigo} · ${s.nombre}`);
  guardar();
  res.status(201).json(s);
});

crm.put('/citas/:id', async (req, res) => {
  const s = db().solicitudes.find((x) => x.id === req.params.id);
  exigir(s, 'Esa cita ya no existe.');
  const b = req.body || {};
  const antes = s.estado;
  if (ESTADOS.includes(b.estado)) s.estado = b.estado;
  if ('nota' in b) s.nota = texto(b.nota, 300);
  if ('fecha' in b) s.fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : '';
  if ('hora' in b) s.hora = /^\d{2}:\d{2}$/.test(b.hora || '') ? b.hora : '';
  if ('sedeId' in b && lugarPorId(b.sedeId)) s.sedeId = b.sedeId;
  if (s.estado !== antes) { await avisarCambioEstado(s); registrar(req, 'Cambió el estado de una cita', `${s.codigo}: ${antes} → ${s.estado}`); }
  else registrar(req, 'Editó una cita', s.codigo);
  guardar();
  res.json(s);
});

crm.delete('/citas/:id', (req, res) => {
  const d = db();
  const s = d.solicitudes.find((x) => x.id === req.params.id);
  d.solicitudes = d.solicitudes.filter((x) => x.id !== req.params.id);
  if (s) registrar(req, 'Borró una cita', `${s.codigo} · ${s.nombre}`);
  guardar();
  res.json({ ok: true });
});

// ---------- Clientes ----------
const limpiarCliente = (b) => ({
  nombre: texto(b.nombre, 80), correo: texto(b.correo, 120), documento: texto(b.documento, 20).replace(/[^\dA-Za-z]/g, ''),
  notas: texto(b.notas, 1000),
  placas: (Array.isArray(b.placas) ? b.placas : String(b.placas || '').split(/[\s,;]+/)).map(limpiarPlaca).filter((p) => p.length >= 5).slice(0, 10),
});

crm.get('/clientes', (_req, res) => {
  const d = db();
  const citas = {};
  for (const s of d.solicitudes) { const t = normalizarTelefono(s.telefono); citas[t] = (citas[t] || 0) + 1; }
  res.json(d.clientes.map((c) => ({ ...c, citas: citas[c.telefono] || 0 })));
});

crm.get('/clientes/:id', (req, res) => {
  const c = db().clientes.find((x) => x.id === req.params.id);
  exigir(c, 'Ese cliente ya no existe.');
  res.json({ ...c, ...historialDe(c) });
});

crm.post('/clientes', (req, res) => {
  const tel = normalizarTelefono(req.body?.telefono);
  exigir(tel.length >= 10, 'Escribe un celular válido.');
  exigir(!db().clientes.some((c) => c.telefono === tel), 'Ya hay un cliente con ese celular.');
  const datos = limpiarCliente(req.body || {});
  exigir(datos.nombre, 'Escribe el nombre del cliente.');
  const c = asegurarCliente({ nombre: datos.nombre, telefono: tel, origen: 'manual' });
  Object.assign(c, datos);
  registrar(req, 'Creó un cliente', c.nombre);
  guardar();
  res.status(201).json(c);
});

crm.put('/clientes/:id', (req, res) => {
  const c = db().clientes.find((x) => x.id === req.params.id);
  exigir(c, 'Ese cliente ya no existe.');
  const datos = limpiarCliente(req.body || {});
  exigir(datos.nombre, 'El nombre no puede quedar vacío.');
  Object.assign(c, datos, { actualizado: new Date().toISOString() });
  registrar(req, 'Editó un cliente', c.nombre);
  guardar();
  res.json(c);
});

crm.delete('/clientes/:id', requiere('admin'), (req, res) => {
  const d = db();
  const c = d.clientes.find((x) => x.id === req.params.id);
  d.clientes = d.clientes.filter((x) => x.id !== req.params.id);
  if (c) registrar(req, 'Borró un cliente', c.nombre);
  guardar();
  res.json({ ok: true });
});

// ---------- Cotizaciones ----------
export const ESTADOS_COTIZACION = ['borrador', 'enviada', 'aceptada', 'rechazada'];

function limpiarCotizacion(b) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 30).map((i) => ({
    descripcion: texto(i.descripcion, 160),
    cantidad: Math.max(1, Math.min(999, Math.round(numero(i.cantidad) ?? 1))),
    valor: Math.max(0, Math.round(numero(i.valor) ?? 0)),
  })).filter((i) => i.descripcion);
  const subtotal = items.reduce((n, i) => n + i.cantidad * i.valor, 0);
  const descuento = Math.min(subtotal, Math.max(0, Math.round(numero(b.descuento) ?? 0)));
  return {
    items, subtotal, descuento, total: subtotal - descuento,
    notas: texto(b.notas, 1000),
    validaHasta: /^\d{4}-\d{2}-\d{2}$/.test(b.validaHasta || '') ? b.validaHasta : '',
    placa: limpiarPlaca(b.placa), categoria: CATEGORIAS.includes(b.categoria) ? b.categoria : '',
    pago: PAGOS.includes(b.pago) ? b.pago : '',
  };
}

const siguienteNumero = () => {
  const d = db();
  const n = d.cotizaciones.reduce((m, q) => Math.max(m, Number(String(q.numero).replace(/\D/g, '')) || 0), 0) + 1;
  return `COT-${String(n).padStart(4, '0')}`;
};

crm.get('/cotizaciones', (_req, res) => res.json(db().cotizaciones));

crm.get('/cotizaciones/:id', (req, res) => {
  const d = db();
  const q = d.cotizaciones.find((x) => x.id === req.params.id);
  exigir(q, 'Esa cotización ya no existe.');
  const { nombre, telefono, correo, direccion, horario, whatsapp } = d.config;
  res.json({ ...q, cliente: d.clientes.find((c) => c.id === q.clienteId) || null, negocio: { nombre, telefono, correo, direccion, horario, whatsapp } });
});

crm.post('/cotizaciones', (req, res) => {
  const d = db();
  const cliente = d.clientes.find((c) => c.id === req.body?.clienteId);
  exigir(cliente, 'Elige el cliente de la cotización.');
  const datos = limpiarCotizacion(req.body || {});
  exigir(datos.items.length, 'Agrega al menos un servicio o producto.');
  const ahora = new Date().toISOString();
  const q = { id: nuevoId(), numero: siguienteNumero(), clienteId: cliente.id, estado: 'borrador', ...datos, creada: ahora, actualizada: ahora, creadaPor: req.usuario.nombre };
  d.cotizaciones.unshift(q);
  if (datos.placa) asegurarCliente({ telefono: cliente.telefono, placa: datos.placa });
  registrar(req, 'Creó una cotización', `${q.numero} · ${cliente.nombre} · $${q.total.toLocaleString('es-CO')}`);
  guardar();
  res.status(201).json(q);
});

crm.put('/cotizaciones/:id', (req, res) => {
  const q = db().cotizaciones.find((x) => x.id === req.params.id);
  exigir(q, 'Esa cotización ya no existe.');
  const b = req.body || {};
  if (b.items) { const datos = limpiarCotizacion(b); exigir(datos.items.length, 'Agrega al menos un servicio o producto.'); Object.assign(q, datos); }
  if (ESTADOS_COTIZACION.includes(b.estado) && b.estado !== q.estado) { registrar(req, 'Cambió el estado de una cotización', `${q.numero}: ${q.estado} → ${b.estado}`); q.estado = b.estado; }
  else registrar(req, 'Editó una cotización', q.numero);
  q.actualizada = new Date().toISOString();
  guardar();
  res.json(q);
});

crm.delete('/cotizaciones/:id', (req, res) => {
  const d = db();
  const q = d.cotizaciones.find((x) => x.id === req.params.id);
  d.cotizaciones = d.cotizaciones.filter((x) => x.id !== req.params.id);
  if (q) registrar(req, 'Borró una cotización', q.numero);
  guardar();
  res.json({ ok: true });
});

// Envía la cotización por el WhatsApp oficial conectado (si no, el panel abre wa.me con el texto).
crm.post('/cotizaciones/:id/enviar', async (req, res) => {
  const d = db();
  const q = d.cotizaciones.find((x) => x.id === req.params.id);
  exigir(q, 'Esa cotización ya no existe.');
  const c = d.clientes.find((x) => x.id === q.clienteId);
  exigir(c, 'La cotización no tiene cliente.');
  const b = configBot();
  exigir(b.activo && ['cloud', 'qr'].includes(b.modo), 'El WhatsApp no está conectado en «Bot de WhatsApp».');
  await enviarWhatsApp(c.telefono, texto(req.body?.texto, 3500));
  if (q.estado === 'borrador') q.estado = 'enviada';
  registrar(req, 'Envió una cotización por WhatsApp', `${q.numero} · ${c.nombre}`);
  guardar();
  res.json(q);
});

// ---------- Usuarios del panel (solo admin, con la clave escrita otra vez) ----------
export const usuarios = Router();
usuarios.use(requiere('admin'), requiereDesbloqueo);

const publicoUsuario = (u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, activo: u.activo, ultimoAcceso: u.ultimoAcceso || null, sesiones: sesionesDe(u.id).length });

usuarios.get('/', (_req, res) => res.json(db().usuarios.map(publicoUsuario)));

usuarios.post('/', (req, res) => {
  const d = db();
  const b = req.body || {};
  const email = texto(b.email, 120).toLowerCase();
  exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Escribe un correo válido.');
  exigir(!d.usuarios.some((u) => u.email === email), 'Ya hay un usuario con ese correo.');
  exigir(texto(b.nombre, 80), 'Escribe el nombre.');
  exigir(String(b.clave || '').length >= 8, 'La contraseña debe tener al menos 8 caracteres.');
  const u = { id: nuevoId(), nombre: texto(b.nombre, 80), email, clave: hashClave(String(b.clave)), rol: ROLES.includes(b.rol) ? b.rol : 'asesor', activo: true, creado: new Date().toISOString() };
  d.usuarios.push(u);
  registrar(req, 'Creó un usuario', `${u.nombre} (${u.rol})`);
  guardar();
  res.status(201).json(publicoUsuario(u));
});

usuarios.put('/:id', (req, res) => {
  const u = db().usuarios.find((x) => x.id === req.params.id);
  exigir(u, 'Ese usuario ya no existe.');
  const b = req.body || {};
  const yo = u.id === req.usuario.id;
  // Un administrador no puede quitarse el rol ni desactivarse (no se queda sin acceso).
  exigir(!(yo && (b.rol === 'asesor' || b.activo === false)), 'No puedes quitarte el rol de administrador ni desactivarte a ti mismo.');
  if ('nombre' in b) u.nombre = texto(b.nombre, 80) || u.nombre;
  if (ROLES.includes(b.rol)) u.rol = b.rol;
  if (typeof b.activo === 'boolean') { u.activo = b.activo; if (!b.activo) cerrarSesionesDe(u.id); }
  if (b.clave) {
    exigir(String(b.clave).length >= 8, 'La contraseña debe tener al menos 8 caracteres.');
    u.clave = hashClave(String(b.clave));
    cerrarSesionesDe(u.id, yo ? req.sesion : null);
  }
  registrar(req, 'Editó un usuario', `${u.nombre}${b.clave ? ' (contraseña nueva)' : ''}${typeof b.activo === 'boolean' ? (b.activo ? ' (activado)' : ' (desactivado)') : ''}`);
  guardar();
  res.json(publicoUsuario(u));
});

usuarios.delete('/:id', (req, res) => {
  const d = db();
  exigir(req.params.id !== req.usuario.id, 'No puedes borrar tu propio usuario.');
  const u = d.usuarios.find((x) => x.id === req.params.id);
  exigir(u, 'Ese usuario ya no existe.');
  d.usuarios = d.usuarios.filter((x) => x !== u);
  cerrarSesionesDe(u.id);
  registrar(req, 'Borró un usuario', u.nombre);
  guardar();
  res.json({ ok: true });
});

usuarios.post('/:id/cerrar-sesiones', (req, res) => {
  const u = db().usuarios.find((x) => x.id === req.params.id);
  exigir(u, 'Ese usuario ya no existe.');
  cerrarSesionesDe(u.id, u.id === req.usuario.id ? req.sesion : null);
  registrar(req, 'Cerró las sesiones de un usuario', u.nombre);
  guardar();
  res.json({ ok: true });
});

// ---------- Seguridad: actividad y sesiones ----------
export const seguridad = Router();
seguridad.use(requiere('admin'));

seguridad.get('/actividad', (req, res) => {
  const q = texto(req.query.q, 60).toLowerCase();
  const lista = db().actividad.filter((a) => !q || `${a.accion} ${a.detalle} ${a.usuario} ${a.ip}`.toLowerCase().includes(q));
  res.json(lista.slice(0, 300));
});

seguridad.get('/sesiones', (req, res) => {
  const d = db();
  const nombre = (uid) => d.usuarios.find((u) => u.id === uid)?.nombre || '—';
  res.json(d.sesiones.filter((s) => s.expira > Date.now()).map((s) => ({ id: s.id, usuario: nombre(s.uid), creada: s.creada, ip: s.ip, dispositivo: s.dispositivo, esta: s === req.sesion })));
});

seguridad.delete('/sesiones/:id', (req, res) => {
  const d = db();
  const s = d.sesiones.find((x) => x.id === req.params.id);
  exigir(s && s !== req.sesion, 'No puedes cerrar la sesión que estás usando aquí (usa «Cerrar sesión»).');
  d.sesiones = d.sesiones.filter((x) => x !== s);
  registrar(req, 'Cerró una sesión abierta', `${s.dispositivo} · ${s.ip}`);
  guardar();
  res.json({ ok: true });
});
