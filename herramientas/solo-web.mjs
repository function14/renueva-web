// Arma "solo la web" de renueva.com: página estática, sin panel ni servidor.
// Uso: node herramientas/solo-web.mjs . ../renueva-solo-web   (desde la carpeta cda-web)
// Los datos van en datos.js y la cita se envía por WhatsApp.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [proyecto, destino] = process.argv.slice(2);
const pub = path.join(proyecto, 'public');
fs.rmSync(destino, { recursive: true, force: true });

// 1. Copiar la parte pública (sin panel)
const fuera = new Set(['admin.html', 'ingresar.html', 'cotizacion.html', 'css/admin.css', 'js/admin.js', 'js/admin-bot.js', 'js/panel-crm.js']);
function copiar(rel = '') {
  for (const e of fs.readdirSync(path.join(pub, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (fuera.has(r)) continue;
    if (e.isDirectory()) copiar(r);
    else { fs.mkdirSync(path.join(destino, rel), { recursive: true }); fs.copyFileSync(path.join(pub, r), path.join(destino, r)); }
  }
}
copiar();

// 2. Datos públicos (lo mismo que entrega /api/sitio), sin usuarios ni configuración del bot
const { crearSemilla } = await import(pathToFileURL(path.join(proyecto, 'src/semilla.js')).href);
const d = crearSemilla();
const visibles = (l = []) => l.filter((x) => x.visible !== false).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
const pagos = Object.fromEntries(Object.entries(d.config.pagos || {}).filter(([, p]) => p.activo));
const { bot, ...config } = d.config;
const sitio = { config: { ...config, pagos }, servicios: visibles(d.servicios), sedes: visibles(d.sedes), centros: visibles(d.centros), escuelas: visibles(d.escuelas), preguntas: visibles(d.preguntas) };
fs.writeFileSync(path.join(destino, 'js/datos.js'), `// Contenido de la página. Para cambiar textos, precios, CDA, centros médicos o escuelas, edita este archivo.\nexport default ${JSON.stringify(sitio, null, 2)};\n`);

// 3. sitio.js: leer datos.js y enviar la cita por WhatsApp
const fsit = path.join(destino, 'js/sitio.js');
let s = fs.readFileSync(fsit, 'utf8');
const r = (a, b) => { if (!s.includes(a)) throw new Error('sitio.js: ' + a.slice(0, 60)); s = s.split(a).join(b); };
r("// Página pública: carga los contenidos editables desde /api/sitio y arma cada sección.", "// Página pública (versión sin servidor): los contenidos vienen de js/datos.js y la cita se envía por WhatsApp.\nimport DATOS from './datos.js';");
r("    const r = await fetch('/api/solicitudes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });\n    const j = await r.json();\n    if (!r.ok) throw new Error(j.error || 'No se pudo enviar.');",
  "    // Sin servidor: se arma un código y la solicitud sale por WhatsApp.\n    if (!datos.nombre || !datos.telefono) throw new Error('Escribe tu nombre y tu celular.');\n    const j = { codigo: Math.random().toString(36).slice(2, 8).toUpperCase(), enlacePago: '' };");
r("    const sede = sitio.sedes.find((s) => s.id === datos.sedeId);\n    const mensaje = `Hola ${c.nombre}, acabo de pedir una cita. Código ${j.codigo}${datos.placa ? `, placa ${datos.placa.toUpperCase()}` : ''}, sede ${sede?.nombre}.`;",
  "    const sede = [...sitio.sedes, ...sitio.centros, ...(sitio.escuelas || [])].find((s) => s.id === datos.sedeId);\n    const servicio = sitio.servicios.find((x) => x.id === datos.servicio);\n    const mensaje = [`Hola ${c.nombre}, quiero agendar.`, `Código: ${j.codigo}`, `Nombre: ${datos.nombre}`, `Celular: ${datos.telefono}`, `Servicio: ${servicio?.nombre || datos.servicio}`, datos.placa ? `Placa: ${datos.placa.toUpperCase()}` : '', datos.licencia && datos.servicio === 'curso' ? `Licencia: ${datos.licencia}` : '', `Lugar: ${sede?.nombre || ''}`, datos.fecha ? `Fecha: ${datos.fecha}` : '', datos.pago ? `Pago: ${c.pagos?.[datos.pago]?.nombre || datos.pago}` : ''].filter(Boolean).join('\\n');\n    if (c.whatsapp) open(`https://wa.me/${c.whatsapp}?text=${encodeURIComponent(mensaje)}`, '_blank', 'noopener');");
r("  const r = await fetch('/api/sitio');\n  if (!r.ok) throw new Error();\n  sitio = await r.json();", "  sitio = structuredClone(DATOS);");
fs.writeFileSync(fsit, s);

// 4. index.html: quitar el enlace al panel
const fidx = path.join(destino, 'index.html');
let h = fs.readFileSync(fidx, 'utf8');
if (!h.includes('<li><a href="/ingresar">Ingresar al panel</a></li>')) throw new Error('index: enlace panel');
h = h.replace('          <li><a href="/ingresar">Ingresar al panel</a></li>\n', '');
fs.writeFileSync(fidx, h);

// 5. Instrucciones
fs.writeFileSync(path.join(destino, 'LEEME.md'), `# renueva.com · solo la página web

Página pública de **renueva.com** (tecnomecánica en CDA aliados, examen médico para la licencia y cursos de conducción en Bogotá y la Sabana), **sin panel de administración y sin servidor**.

## Cómo verla
La página usa módulos de JavaScript, así que no abre con doble clic sobre \`index.html\` (el navegador lo bloquea). Ábrela con un servidor sencillo:

- Con Node: \`npx serve .\` dentro de esta carpeta y entra a la dirección que muestra.
- Con Python: \`python -m http.server 8080\` y entra a http://localhost:8080
- O súbela tal cual a cualquier hosting de páginas estáticas (Vercel, Netlify, GitHub Pages, cPanel).

## Qué cambia frente a la versión con panel
- **Contenido:** textos, precios, CDA, centros médicos, escuelas, pagos y preguntas están en \`js/datos.js\`. Se cambian editando ese archivo (no hay panel).
- **Agendar:** el formulario arma un código y abre WhatsApp (316 832 6535) con todos los datos de la cita, listo para enviar.
- Todo lo demás es igual: portada con el carro, consulta de placa, mapa de centros médicos, escuelas, carrusel de pagos, modo claro/oscuro y español/inglés.

## Carpetas
- \`index.html\`: la página.
- \`css/sitio.css\`: estilos (colores del logo).
- \`js/\`: \`sitio.js\` (arma la página), \`datos.js\` (contenido), \`heroe.js\` (portada), \`efectos.js\` (animaciones), \`idioma.js\` (inglés), \`rtm.js\` (cálculo de la revisión).
- \`img/\`: logo, foto del carro, logos de pago y \`fotos/\` (fotos de referencia; créditos en el pie de la página).
- \`vendor/\`: librerías (mapa Leaflet y animaciones GSAP).

Hecho por CENFIA.
`);
console.log('listo', destino);
