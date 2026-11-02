import { Router } from 'express';
import { db } from '../db.js';
import { abrirSesion, cerrarSesion, limiteLogin, limpiarIntentos, requiere, verificarClave } from '../auth.js';

export const sesion = Router();

sesion.post('/ingresar', limiteLogin, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const usuario = db().usuarios.find((u) => u.email === email && u.activo);
  if (!usuario || !verificarClave(req.body?.clave || '', usuario.clave)) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }
  limpiarIntentos(req.ip);
  abrirSesion(res, usuario);
  res.json({ ok: true });
});

sesion.post('/salir', (_req, res) => {
  cerrarSesion(res);
  res.json({ ok: true });
});

sesion.get('/yo', requiere(), (req, res) => {
  res.json({ nombre: req.usuario.nombre, email: req.usuario.email });
});
