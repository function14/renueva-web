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
  assert.equal(json.config.nombre, 'renueva.com');
  assert.equal(json.sedes.length, 4, 'los 4 CDA aliados');
  assert.equal(json.centros.length, 5, 'los 5 centros médicos');
  assert.equal(json.escuelas.length, 3, 'las 3 escuelas');
  assert.equal(json.centros.find((c) => c.nombre === 'Fontisalud').sencillo, 140000);
  assert.ok(json.servicios.find((s) => s.id === 'tecnomecanica').precios.length);
  assert.ok(!('usuarios' in json));
});

test('cada servicio se agenda en su lugar: tecnomecánica en un CDA, examen en un CRC, curso en una escuela', async () => {
  const { json: sitio } = await pedir('/sitio');
  const cda = sitio.sedes.find((s) => s.nombre === 'CDA 37');
  const crc = sitio.centros.find((c) => c.nombre === 'Fontisalud');
  const escuela = sitio.escuelas.find((e) => e.nombre === 'Ruta 72');
  const ok = await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Ana Pérez', telefono: '3001234567', placa: 'abc 123', categoria: 'liviano', servicio: 'tecnomecanica', sedeId: cda.id, pago: 'addi' } });
  assert.equal(ok.estado, 201);
  assert.match(ok.json.codigo, /^[A-Z0-9]{6}$/);
  // El examen médico no se puede agendar en un CDA
  const mal = await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Ana Pérez', telefono: '3001234567', servicio: 'crc', sedeId: cda.id } });
  assert.equal(mal.estado, 400);
  assert.match(mal.json.error, /centro médico/);
  assert.equal((await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Ana Pérez', telefono: '3001234567', servicio: 'crc', sedeId: crc.id } })).estado, 201);
  assert.equal((await pedir('/solicitudes', { method: 'POST', body: { nombre: 'Ana Pérez', telefono: '3001234567', servicio: 'curso', sedeId: escuela.id, licencia: 'A2' } })).estado, 201);
});

test('el panel exige iniciar sesión', async () => {
  assert.equal((await pedir('/admin/todo')).estado, 401);
  assert.equal((await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@renueva.com', clave: 'mala' } })).estado, 401);
});

test('el administrador edita textos, precios y ve las solicitudes', async () => {
  assert.equal((await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@renueva.com', clave: 'renueva2026' } })).estado, 200);
  const { json: todo } = await pedir('/admin/todo');
  assert.equal(todo.solicitudes.length, 3);
  assert.ok(todo.solicitudes.some((s) => s.placa === 'ABC123'));
  assert.equal(todo.solicitudes.find((s) => s.servicio === 'curso').licencia, 'A2');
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

test('desde el panel se cambian textos, fotos, colores y se agregan o quitan servicios', async () => {
  const r = await pedir('/admin/config', { method: 'PUT', body: { textos: { servTitulo: 'Todo en un lugar', 'mal clave': 'x' }, fotos: { crcFoto1: '-', paso1Foto: 'javascript:alert(1)' }, colores: { principal: '#FF0000', verde: 'rojo' } } });
  assert.equal(r.estado, 200);
  const { json: sitio } = await pedir('/sitio');
  assert.equal(sitio.config.textos.servTitulo, 'Todo en un lugar');
  assert.ok(!('mal clave' in sitio.config.textos));
  assert.equal(sitio.config.fotos.crcFoto1, '-', 'quitar foto');
  assert.equal(sitio.config.fotos.paso1Foto, '', 'no acepta enlaces javascript:');
  assert.deepEqual(sitio.config.colores, { principal: '#ff0000' });
  const nuevo = await pedir('/admin/servicios', { method: 'POST', body: { nombre: 'Peritaje', resumen: 'Revisión para compra', incluye: ['Chasis', 'Pintura'], precios: [], foto: '-', visible: true } });
  assert.equal(nuevo.estado, 201);
  assert.equal(nuevo.json.foto, '-');
  assert.ok((await pedir('/sitio')).json.servicios.some((x) => x.nombre === 'Peritaje'));
  assert.equal((await pedir(`/admin/servicios/${nuevo.json.id}`, { method: 'DELETE' })).estado, 200);
  assert.ok(!(await pedir('/sitio')).json.servicios.some((x) => x.nombre === 'Peritaje'));
});

test('cambiar la contraseña', async () => {
  assert.equal((await pedir('/admin/clave', { method: 'PUT', body: { actual: 'mala', nueva: 'otraclave123' } })).estado, 400);
  assert.equal((await pedir('/admin/clave', { method: 'PUT', body: { actual: 'renueva2026', nueva: 'otraclave123' } })).estado, 200);
  await pedir('/sesion/salir', { method: 'POST' });
  assert.equal((await pedir('/sesion/ingresar', { method: 'POST', body: { email: 'admin@renueva.com', clave: 'otraclave123' } })).estado, 200);
});
