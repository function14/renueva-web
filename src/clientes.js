// Fichas de clientes: se crean solas con cada cita o chat de WhatsApp, y también a mano desde el panel.
// Un cliente se identifica por su celular (con 57 adelante).
import { db, nuevoId } from './db.js';

export function normalizarTelefono(t) {
  let n = String(t || '').replace(/\D/g, '');
  if (/^3\d{9}$/.test(n)) n = `57${n}`;
  return n;
}

export function asegurarCliente({ nombre = '', telefono, placa = '', correo = '', origen = 'web' }) {
  const tel = normalizarTelefono(telefono);
  if (tel.length < 7) return null;
  const d = db();
  const ahora = new Date().toISOString();
  let c = d.clientes.find((x) => x.telefono === tel);
  if (!c) {
    c = { id: nuevoId(), nombre: nombre || '', telefono: tel, correo: correo || '', documento: '', placas: [], notas: '', origen, creado: ahora, actualizado: ahora };
    d.clientes.unshift(c);
  }
  if (nombre && !c.nombre) c.nombre = nombre;
  if (correo && !c.correo) c.correo = correo;
  const p = String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (p && !c.placas.includes(p)) c.placas.push(p);
  c.actualizado = ahora;
  return c;
}

// Las citas y chats anteriores a las fichas también generan cliente (se corre una vez con datos viejos).
export function completarClientes() {
  const d = db();
  for (const s of [...d.solicitudes].reverse()) {
    const c = asegurarCliente({ nombre: s.nombre, telefono: s.telefono, placa: s.placa, origen: s.origen || 'web' });
    if (c && s.creada < c.creado) c.creado = s.creada;
  }
  for (const conv of d.conversaciones) asegurarCliente({ nombre: conv.nombre, telefono: conv.telefono, origen: 'whatsapp' });
}

export function historialDe(cliente) {
  const d = db();
  const tel = cliente.telefono;
  return {
    citas: d.solicitudes.filter((s) => normalizarTelefono(s.telefono) === tel).sort((a, b) => b.creada.localeCompare(a.creada)),
    cotizaciones: d.cotizaciones.filter((q) => q.clienteId === cliente.id).sort((a, b) => b.creada.localeCompare(a.creada)),
    conversacion: d.conversaciones.find((c) => c.telefono === tel)?.id || null,
  };
}
