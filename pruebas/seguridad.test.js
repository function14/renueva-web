import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-seg-'));
process.env.DB_FILE = path.join(carpeta, 'db.json');
process.env.SESSION_SECRET = 'secreto-de-prueba';
const { crearApp } = await import('../src/app.js');
const { reiniciar, db } = await import('../src/db.js');
reiniciar();

const servidor = crearApp().listen(0);
const base = `http://localhost:${servidor.address().port}/api`;
test.after(() => servidor.close());

// Cada «navegador» guarda su propia cookie.
function navegador() {
  let cookie = '';
  return async (ruta, { method = 'GET', body, headers = {} } = {}) => {
    const r = await fetch(base + ruta, { method, headers: { 'Content-Type': 'application/json', cookie, ...headers }, body: body && JSON.stringify(body) });
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { estado: r.status, json: await r.json().catch(() => null), cabeceras: r.headers };
  };
}
const ADMIN = { email: 'admin@renueva.com', clave: 'renueva2026' };

test('cabeceras de seguridad y rechazo de peticiones desde otro sitio', async () => {
  const a = navegador();
  const r = await a('/sitio');
  assert.equal(r.cabeceras.get('x-frame-options'), 'DENY');
  assert.match(r.cabeceras.get('content-security-policy'), /frame-ancestors 'none'/);
  const ajeno = await a('/sesion/ingresar', { method: 'POST', body: ADMIN, headers: { origin: 'https://sitio-malo.com' } });
  assert.equal(ajeno.estado, 403);
});

test('la sesión se guarda en el servidor: al salir la cookie ya no sirve', async () => {
  const a = navegador();
  assert.equal((await a('/sesion/ingresar', { method: 'POST', body: ADMIN })).estado, 200);
  assert.equal((await a('/crm/base')).estado, 200);
  assert.ok(db().sesiones.every((s) => /^[a-f0-9]{64}$/.test(s.huella) && !('token' in s)), 'solo se guarda la huella de la cookie');
  await a('/sesion/salir', { method: 'POST' });
  assert.equal((await a('/crm/base')).estado, 401);
});

test('el panel no se entrega sin sesión: lleva a la pantalla de ingreso', async () => {
  const raiz = base.slice(0, -4);
  const sinSesion = await fetch(raiz + '/admin', { redirect: 'manual' });
  assert.equal(sinSesion.status, 302);
  assert.equal(sinSesion.headers.get('location'), '/ingresar');
  assert.equal((await fetch(raiz + '/admin.html', { redirect: 'manual' })).status, 301, 'el archivo del panel no se abre por su nombre');
  assert.equal((await fetch(raiz + '/ingresar', { redirect: 'manual' })).status, 200);
  const r = await fetch(base + '/sesion/ingresar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const conSesion = await fetch(raiz + '/admin', { headers: { cookie }, redirect: 'manual' });
  assert.equal(conSesion.status, 200);
  assert.equal(conSesion.headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(raiz + '/ingresar', { headers: { cookie }, redirect: 'manual' })).status, 302, 'con sesión abierta va directo al panel');
});

test('un bloqueo guardado con más tiempo se recorta a 1 minuto', async () => {
  const ahora = Date.now();
  db().bloqueos.push({ clave: 'cuenta:viejo@renueva.com', fallos: 5, hasta: ahora + 5 * 60000, ultimo: ahora });
  const a = navegador();
  const r = await a('/sesion/ingresar', { method: 'POST', body: { email: 'viejo@renueva.com', clave: 'x' } });
  assert.equal(r.estado, 429);
  assert.match(r.json.error, /Espera 1 minuto /);
  db().bloqueos = db().bloqueos.filter((b) => b.clave !== 'cuenta:viejo@renueva.com');
});

test('al salir del panel la sesión se cierra: la página pública no la mantiene y «Ingresar» pide la clave', async () => {
  const a = navegador();
  const raiz = base.slice(0, -4);
  const r = await fetch(base + '/sesion/ingresar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const pedir = (ruta, extra = {}) => fetch(raiz + ruta, { redirect: 'manual', ...extra, headers: { cookie, ...(extra.headers || {}) } });
  assert.equal((await pedir('/admin')).status, 200);
  await pedir('/api/sesion/pestana-cerrada', { method: 'POST' });   // sale del panel
  assert.equal((await pedir('/api/sitio')).status, 200);             // ve la página pública
  const s = db().sesiones.find((x) => x.cerrando);
  assert.ok(s && s.expira - Date.now() <= 20000, 'la página pública no alarga la sesión');
  assert.equal((await pedir('/ingresar')).status, 200, 'Ingresar muestra el formulario, no entra directo');
  assert.equal((await pedir('/api/crm/base')).status, 401, 'la sesión ya quedó cerrada');
  void a;
});

test('volver al panel después de ir a otra página pide la clave', async () => {
  const raiz = base.slice(0, -4);
  const r = await fetch(base + '/sesion/ingresar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const pedir = (ruta, extra = {}) => fetch(raiz + ruta, { redirect: 'manual', ...extra, headers: { cookie } });
  await pedir('/api/sesion/pestana-cerrada', { method: 'POST' });
  const s = db().sesiones.find((x) => x.cerrando);
  s.cerrandoDesde -= 10000; // pasaron 10 segundos fuera del panel
  const vuelta = await pedir('/admin');
  assert.equal(vuelta.status, 302);
  assert.equal(vuelta.headers.get('location'), '/ingresar');
});

test('recargar el panel no cierra la sesión', async () => {
  const raiz = base.slice(0, -4);
  const r = await fetch(base + '/sesion/ingresar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const pedir = (ruta, extra = {}) => fetch(raiz + ruta, { redirect: 'manual', ...extra, headers: { cookie } });
  await pedir('/api/sesion/pestana-cerrada', { method: 'POST' });
  assert.equal((await pedir('/admin')).status, 200);
  assert.equal((await pedir('/api/crm/base')).status, 200);
  assert.ok(!db().sesiones.some((x) => x.cerrando && x.expira - Date.now() > 60000));
});

test('5 contraseñas equivocadas bloquean el ingreso', async () => {
  const a = navegador();
  for (let i = 0; i < 4; i++) assert.equal((await a('/sesion/ingresar', { method: 'POST', body: { email: 'admin@renueva.com', clave: 'mala' } })).estado, 401);
  assert.equal((await a('/sesion/ingresar', { method: 'POST', body: { email: 'admin@renueva.com', clave: 'mala' } })).estado, 429);
  const r = await a('/sesion/ingresar', { method: 'POST', body: ADMIN });
  assert.equal(r.estado, 429, 'ni con la clave buena mientras dure el bloqueo');
  assert.ok(db().actividad.some((x) => x.accion === 'Bloqueo por intentos fallidos'));
  db().bloqueos = []; // para las demás pruebas
});

test('usuarios: piden la clave otra vez; un asesor no puede editar la página', async () => {
  const a = navegador();
  await a('/sesion/ingresar', { method: 'POST', body: ADMIN });
  assert.equal((await a('/usuarios')).estado, 423);
  assert.equal((await a('/sesion/desbloquear', { method: 'POST', body: { clave: 'mala' } })).estado, 401);
  assert.equal((await a('/sesion/desbloquear', { method: 'POST', body: { clave: ADMIN.clave } })).estado, 200);
  const nuevo = await a('/usuarios', { method: 'POST', body: { nombre: 'Laura Asesora', email: 'laura@renueva.com', clave: 'claveLaura1', rol: 'asesor' } });
  assert.equal(nuevo.estado, 201);
  const yo = db().usuarios.find((u) => u.email === ADMIN.email);
  assert.equal((await a(`/usuarios/${yo.id}`, { method: 'PUT', body: { rol: 'asesor' } })).estado, 400, 'no puede quitarse el rol');

  const l = navegador();
  assert.equal((await l('/sesion/ingresar', { method: 'POST', body: { email: 'laura@renueva.com', clave: 'claveLaura1' } })).estado, 200);
  assert.equal((await l('/crm/citas')).estado, 200);
  assert.equal((await l('/admin/config', { method: 'PUT', body: { nombre: 'Hackeado' } })).estado, 403);
  assert.equal((await l('/admin/bot')).estado, 403);
  assert.equal((await l('/admin/bot/conversaciones')).estado, 200);
  assert.equal((await l('/seguridad/actividad')).estado, 403);

  // Desactivarla cierra su sesión al instante
  await a(`/usuarios/${nuevo.json.id}`, { method: 'PUT', body: { activo: false } });
  assert.equal((await l('/crm/citas')).estado, 401);
});

test('clientes y cotizaciones: la cita crea la ficha y la cotización suma bien', async () => {
  const a = navegador();
  await a('/sesion/ingresar', { method: 'POST', body: ADMIN });
  const { json: sitio } = await a('/sitio');
  const sede = sitio.sedes.find((s) => s.nombre === 'CDA Tecnosabana');
  await a('/solicitudes', { method: 'POST', body: { nombre: 'Pedro Pérez', telefono: '3015557788', placa: 'JKL345', categoria: 'liviano', servicio: 'tecnomecanica', sedeId: sede.id } });
  const { json: clientes } = await a('/crm/clientes');
  const pedro = clientes.find((c) => c.telefono === '573015557788');
  assert.ok(pedro && pedro.placas.includes('JKL345') && pedro.citas === 1);

  const q = await a('/crm/cotizaciones', { method: 'POST', body: { clienteId: pedro.id, items: [{ descripcion: 'Tecnomecánica carro', cantidad: 1, valor: 390000 }, { descripcion: 'Peritaje', cantidad: 2, valor: 250000 }], descuento: 40000 } });
  assert.equal(q.estado, 201);
  assert.equal(q.json.numero, 'COT-0001');
  assert.equal(q.json.total, 850000);
  const ficha = await a(`/crm/clientes/${pedro.id}`);
  assert.equal(ficha.json.cotizaciones.length, 1);
  assert.equal(ficha.json.citas.length, 1);
  const { json: resumen } = await a('/crm/resumen');
  assert.equal(resumen.cotizacionesAbiertas, 1);
  assert.ok(db().actividad.some((x) => x.accion === 'Creó una cotización'));
});
