import { Router } from 'express';
import { db, guardar, nuevoId, codigoSolicitud } from '../db.js';
import { CATEGORIAS, PAGOS, exigir, limpiarPlaca, placaValida, texto } from '../negocio.js';
import { avisarNuevaSolicitud } from '../bot.js';
import { asegurarCliente } from '../clientes.js';

export const publico = Router();

const visibles = (lista) => lista.filter((x) => x.visible !== false).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));

// Todo lo que la página pública necesita, en una sola llamada.
publico.get('/sitio', (_req, res) => {
  const d = db();
  const pagos = Object.fromEntries(Object.entries(d.config.pagos || {}).filter(([, p]) => p.activo));
  res.set('Cache-Control', 'no-store');
  res.json({
    // Sin la configuración del bot: tiene tokens y claves que nunca deben salir al público.
    config: (({ bot, ...resto }) => ({ ...resto, pagos }))(d.config),
    servicios: visibles(d.servicios),
    sedes: visibles(d.sedes),
    centros: visibles(d.centros),
    preguntas: visibles(d.preguntas),
  });
});

// Crea una cita con validaciones (la usan la página y el bot externo en /api/bot/solicitudes).
export function crearSolicitud(b = {}, origen = 'web') {
  const d = db();
  const nombre = texto(b.nombre, 80);
  const telefono = texto(b.telefono, 20).replace(/[^\d+ ]/g, '');
  const placa = limpiarPlaca(b.placa);
  const servicio = d.servicios.find((s) => s.id === b.servicio && s.visible !== false);
  const sede = d.sedes.find((s) => s.id === b.sedeId && s.visible !== false);
  const categoria = CATEGORIAS.includes(b.categoria) ? b.categoria : null;
  const pago = PAGOS.includes(b.pago) && d.config.pagos?.[b.pago]?.activo ? b.pago : 'enSede';
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : '';
  const conVehiculo = servicio?.id !== 'crc';

  exigir(nombre.length >= 3, 'Escribe tu nombre.');
  exigir(telefono.replace(/\D/g, '').length >= 7, 'Escribe un teléfono o celular válido.');
  exigir(servicio, 'Elige el servicio.');
  exigir(!conVehiculo || placaValida(placa), 'Escribe la placa sin espacios, por ejemplo ABC123.');
  exigir(!conVehiculo || categoria, 'Elige si es moto, carro o pesado.');
  exigir(sede, 'Elige la sede.');
  exigir(!conVehiculo || sede.categorias.includes(categoria), `La sede ${sede.nombre} no atiende ese tipo de vehículo.`);

  const solicitud = {
    id: nuevoId(), codigo: codigoSolicitud(), creada: new Date().toISOString(),
    nombre, telefono, placa: conVehiculo ? placa : '', categoria: conVehiculo ? categoria : null,
    servicio: servicio.id, sedeId: sede.id, fecha, pago, estado: 'nueva', nota: '', origen,
  };
  d.solicitudes.push(solicitud);
  asegurarCliente({ nombre, telefono, placa: solicitud.placa, origen });
  guardar();
  return solicitud;
}

publico.post('/solicitudes', async (req, res) => {
  const solicitud = crearSolicitud(req.body);
  await avisarNuevaSolicitud(solicitud);
  guardar();
  res.status(201).json({ codigo: solicitud.codigo, enlacePago: db().config.pagos?.[solicitud.pago]?.enlace || '' });
});

// Fotos subidas desde el panel (se guardan comprimidas junto con los datos).
publico.get('/fotos/:id', (req, res) => {
  const foto = db().fotos.find((f) => f.id === req.params.id);
  if (!foto) return res.status(404).end();
  const [cabecera, base64] = foto.datos.split(',');
  res.set('Content-Type', cabecera.match(/data:(.*?);/)?.[1] || 'image/jpeg');
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(base64, 'base64'));
});
