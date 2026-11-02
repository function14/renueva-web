import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Datos en una carpeta temporal para no tocar los del computador.
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-'));
process.env.DB_FILE = path.join(carpeta, 'db.json');
process.env.SESSION_SECRET = 'secreto-de-prueba';
const { crearApp } = await import('../src/app.js');
const { reiniciar } = await import('../src/db.js');
reiniciar();

const servidor = crearApp().listen(0);
const base = `http://localhost:${servidor.address().port}/api`;
test.after(() => servidor.close());

let cookie = '';
async function pedir(ruta, { method = 'GET', body } = {}) {
  const r = await fetch(base + ruta, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  const c = r.headers.get('set-cookie');
  if (c) cookie = c.split(';')[0];
  return { estado: r.status, json: await r.json().catch(() => null) };
}

test('la página pública recibe los contenidos', async () => {
  const { estado, json } = await pedir('/sitio');
  assert.equal(estado, 200);
  assert.equal(json.config.nombre, 'CDA Auto Más');
  assert.equal(json.sedes.length, 9);
  assert.ok(json.servicios.find((s) => s.id === 'tecnomecanica').precios.length);
  assert.ok(!('usuarios' in json));
});

test('una solicitud válida se guarda; una sede que no atiende pesados se rechaza', async () => {
  const { json: sitio } = await pedir('/sitio');
  const morato = sitio.sedes.find((s) => s.nombre === 'Morato');
  const ok = await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Ana Pérez', telefono: '3001234567', placa: 'abc 123', categoria: 'liviano', servicio: 'tecnomecanica', sedeId: morato.id, pago: 'addi' } });
  assert.equal(ok.estado, 201);
  assert.match(ok.json.codigo, /^[A-Z0-9]{6}$/);
  const mal = await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Ana Pérez', telefono: '3001234567', placa: 'TTT999', categoria: 'pesado', servicio: 'tecnomecanica', sedeId: morato.id } });
  assert.equal(mal.estado, 400);
  assert.match(mal.json.error, /no atiende/);
});

test('el panel exige iniciar sesión', async () => {
  assert.equal((await pedir('/admin/todo')).estado, 401);
  assert.equal((await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@cdaautomas.com', clave: 'mala' } })).estado, 401);
});

test('el administrador edita textos, precios y ve las solicitudes', async () => {
  assert.equal((await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@cdaautomas.com', clave: 'automas2026' } })).estado, 200);
  const { json: todo } = await pedir('/admin/todo');
  assert.equal(todo.solicitudes.length, 1);
  assert.equal(todo.solicitudes[0].placa, 'ABC123');
  assert.ok(!('usuarios' in todo));

  await pedir('/admin/config', { method: 'PUT', body: { heroTexto: 'Texto nuevo', instagram: 'javascript:alert(1)' } });
  const t = todo.servicios.find((s) => s.id === 'tecnomecanica');
  await pedir(`/admin/servicios/${t.id}`, { method: 'PUT', body: { ...t, precios: [{ categoria: 'moto', etiqueta: 'Moto', valor: '250000' }] } });

  const { json: sitio } = await pedir('/sitio');
  assert.equal(sitio.config.heroTexto, 'Texto nuevo');
  assert.equal(sitio.config.instagram, '', 'no acepta enlaces javascript:');
  assert.deepEqual(sitio.servicios.find((s) => s.id === 'tecnomecanica').precios, [{ categoria: 'moto', etiqueta: 'Moto', valor: 250000 }]);
});

test('crear, ocultar y borrar una sede; subir foto', async () => {
  const foto = await pedir('/admin/fotos', { method: 'POST', body: { datos: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' } });
  assert.equal(foto.estado, 201);
  const nueva = await pedir('/admin/sedes', { method: 'POST', body: { nombre: 'Soacha', direccion: 'Calle 1', categorias: ['moto'], lat: '4.58', lng: '-74.21', foto: foto.json.url, visible: true } });
  assert.equal(nueva.estado, 201);
  assert.equal(nueva.json.lat, 4.58);
  await pedir(`/admin/sedes/${nueva.json.id}`, { method: 'PUT', body: { ...nueva.json, visible: false } });
  assert.ok(!(await pedir('/sitio')).json.sedes.some((s) => s.nombre === 'Soacha'));
  assert.equal((await pedir(`/admin/sedes/${nueva.json.id}`, { method: 'DELETE' })).estado, 200);
  assert.equal((await pedir('/admin/fotos', { method: 'POST', body: { datos: 'no es imagen' } })).estado, 400);
});

test('cambiar la contraseña', async () => {
  assert.equal((await pedir('/admin/clave', { method: 'PUT', body: { actual: 'mala', nueva: 'otraclave123' } })).estado, 400);
  assert.equal((await pedir('/admin/clave', { method: 'PUT', body: { actual: 'automas2026', nueva: 'otraclave123' } })).estado, 200);
  await pedir('/sesion/salir', { method: 'POST' });
  assert.equal((await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@cdaautomas.com', clave: 'otraclave123' } })).estado, 200);
});
