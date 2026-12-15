// Ingreso al panel, cierre de sesión y datos del usuario conectado.
import { Router } from 'express';
import { db, guardar } from '../db.js';
import {
  abrirSesion, cerrarSesion, cierrePestana, requiere, verificarClave, registrar, ipDe,
  minutosBloqueo, anotarFallo, limpiarFallos, claveMaestraCorrecta, DESBLOQUEO_MS,
} from '../auth.js';

export const sesion = Router();

sesion.post('/ingresar', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const claves = [`ip:${ipDe(req)}`, `cuenta:${email}`];
  const espera = minutosBloqueo(claves);
  if (espera) return res.status(429).json({ error: `Demasiados intentos fallidos. Espera ${espera} ${espera === 1 ? 'minuto' : 'minutos'} y vuelve a intentarlo.` });

  const usuario = db().usuarios.find((u) => u.email === email);
  if (!usuario || !usuario.activo || !verificarClave(req.body?.clave || '', usuario.clave)) {
    const bloqueado = anotarFallo(claves);
    req.usuarioIntento = email || '(vacío)';
    registrar(req, bloqueado ? 'Bloqueo por intentos fallidos' : 'Ingreso fallido', email);
    guardar();
    // Pequeña espera en cada intento fallido: hace muy lento probar contraseñas al azar.
    await new Promise((r) => setTimeout(r, 600));
    return res.status(bloqueado ? 429 : 401).json({ error: bloqueado ? 'Demasiados intentos fallidos. Espera 1 minuto y vuelve a intentarlo.' : 'Correo o contraseña incorrectos.' });
  }
  limpiarFallos(claves);
  abrirSesion(req, res, usuario);
  req.usuario = usuario;
  registrar(req, 'Ingreso al panel');
  guardar();
  res.json({ ok: true, rol: usuario.rol });
});

sesion.post('/salir', (req, res) => {
  if (req.usuario) registrar(req, 'Cierre de sesión');
  cerrarSesion(req, res);
  guardar();
  res.json({ ok: true });
});

// La página avisa con sendBeacon al cerrar o recargar la pestaña.
sesion.post('/pestana-cerrada', (req, res) => {
  cierrePestana(req);
  guardar();
  res.status(204).end();
});

sesion.get('/yo', requiere(), (req, res) => {
  const { nombre, email, rol, id } = req.usuario;
  res.json({ id, nombre, email, rol, desbloqueado: req.sesion.desbloqueoHasta > Date.now() });
});

// Abre las secciones delicadas por 10 minutos (pide la contraseña otra vez).
sesion.post('/desbloquear', requiere('admin'), (req, res) => {
  const claves = [`desbloqueo:${ipDe(req)}`];
  const espera = minutosBloqueo(claves);
  if (espera) return res.status(429).json({ error: `Demasiados intentos. Espera ${espera} ${espera === 1 ? 'minuto' : 'minutos'}.` });
  if (!claveMaestraCorrecta(req, req.body?.clave || '')) {
    anotarFallo(claves);
    registrar(req, 'Clave incorrecta al abrir sección protegida');
    guardar();
    return res.status(401).json({ error: 'Contraseña incorrecta.' });
  }
  limpiarFallos(claves);
  req.sesion.desbloqueoHasta = Date.now() + DESBLOQUEO_MS;
  registrar(req, 'Abrió una sección protegida');
  guardar();
  res.json({ ok: true, minutos: DESBLOQUEO_MS / 60000 });
});

sesion.post('/bloquear', requiere(), (req, res) => {
  req.sesion.desbloqueoHasta = 0;
  guardar();
  res.json({ ok: true });
});
