// Página pública: carga los contenidos editables desde /api/sitio y arma cada sección.
import { distanciaKm, fechaLarga, pareceMoto, proximaRevision } from './rtm.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const NOMBRE_CAT = { moto: 'Moto', liviano: 'Carro', pesado: 'Pesado' };
const PLURAL_CAT = { moto: 'motos', liviano: 'carros', pesado: 'pesados' };
const mapa = (lugar) => lugar.lat != null
  ? `https://www.google.com/maps/dir/?api=1&destination=${lugar.lat},${lugar.lng}`
  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar.direccion)}`;

let sitio;
let ubicacion = null;           // { lat, lng } del visitante, si la compartió
let filtroCat = '';

// ---------- Arranque ----------
requestAnimationFrame(() => document.body.classList.add('listo'));

function pintarTodo() {
  const c = sitio.config;
  for (const el of $$('[data-c]')) if (c[el.dataset.c]) el.textContent = c[el.dataset.c];
  document.title = `${c.nombre} · Revisión técnico-mecánica, peritajes y SOAT`;
  const wa = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Hola ${c.nombre}, quiero agendar una revisión.`)}` : '#agendar';
  for (const id of ['#enlace-whatsapp', '#pie-whatsapp']) $(id).href = wa;
  for (const id of ['#enlace-telefono', '#pie-telefono']) $(id).href = `tel:${c.telefono.replace(/\s/g, '')}`;
  $('#pie-correo').href = `mailto:${c.correo}`;
  const redes = [['Instagram', c.instagram], ['Facebook', c.facebook]].filter(([, u]) => u);
  $('#pie-redes').insertAdjacentHTML('afterbegin', redes.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank">${n}</a></li>`).join(''));

  pintarServicios();
  pintarPrecio('liviano');
  pintarPagos();
  pintarSedes();
  pintarCrc();
  pintarPreguntas();
  prepararAgenda();
  calcular();
  entradas();
}

// ---------- Servicios ----------
function pintarServicios() {
  $('#lista-servicios').innerHTML = sitio.servicios.map((s, i) => {
    const min = s.precios.length ? Math.min(...s.precios.map((p) => p.valor)) : null;
    const precio = min ? `Desde ${pesos(min)}`
      : s.id === 'crc' ? '<a href="#crc">Ver el centro más cercano</a>'
      : s.id === 'soat' && sitio.config.soat?.enlace ? `<a href="${esc(sitio.config.soat.enlace)}" target="_blank" rel="noopener">Cotizar mi SOAT</a>`
      : 'Valor según tarifa oficial';
    return `<article class="servicio entra" style="--i:${i}">
      <h3>${esc(s.nombre)}</h3>
      <p class="servicio-resumen">${esc(s.resumen)}</p>
      <ul>${s.incluye.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="servicio-precio">${precio}</p>
    </article>`;
  }).join('');
}

// ---------- Precio como frase ----------
const tecno = () => sitio.servicios.find((s) => s.id === 'tecnomecanica');
function pintarPrecio(cat) {
  const t = tecno();
  if (!t || !t.precios.length) { $('#precios').hidden = true; return; }
  const precio = t.precios.find((p) => p.categoria === cat) || t.precios[0];
  $('#precio-tabs').innerHTML = t.precios.map((p) => `<button type="button" role="tab" aria-selected="${p === precio}" data-cat="${p.categoria}">${esc(p.etiqueta)}</button>`).join('');
  $("#precio-frase").innerHTML = `Tecnomecánica <span class="precio-cifra">${pesos(precio.valor)}</span>`;
  const otros = sitio.servicios.filter((s) => s.id !== 'tecnomecanica' && s.precios.length)
    .flatMap((s) => s.precios.map((p) => `${s.corto} ${p.etiqueta.toLowerCase()}: ${pesos(p.valor)}`));
  $('#precio-otros').textContent = otros.join(' · ');
  $('#precio-boton').onclick = () => elegirEnAgenda({ servicio: 'tecnomecanica', categoria: precio.categoria });
  for (const b of $$('#precio-tabs button')) b.onclick = () => pintarPrecio(b.dataset.cat);
}

// ---------- Pagos ----------
function pintarPagos() {
  const pagos = Object.entries(sitio.config.pagos);
  $('#lista-pagos').innerHTML = pagos.map(([k, p], i) => `<li class="pago entra" style="--i:${i}">
      <h3>${esc(p.nombre)}</h3>
      <div><p>${esc(p.texto)}</p>${p.enlace ? `<a href="${esc(p.enlace)}" target="_blank" rel="noopener">${k === 'enLinea' ? 'Pagar ahora' : `Ir a ${esc(p.nombre)}`}</a>` : ''}</div>
    </li>`).join('');
}

// ---------- Sedes ----------
function sedesOrdenadas(cat = filtroCat) {
  const lista = sitio.sedes.filter((s) => !cat || s.categorias.includes(cat));
  if (!ubicacion) return lista;
  return lista.map((s) => ({ ...s, km: s.lat != null ? distanciaKm(ubicacion, s) : Infinity })).sort((a, b) => a.km - b.km);
}

const NUMEROS = ['Cero', 'Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez', 'Once', 'Doce'];
function pintarSedes() {
  const n = sitio.sedes.length;
  $('#sedes-cuantas').textContent = NUMEROS[n] || n;
  const lista = sedesOrdenadas();
  $('#lista-sedes').innerHTML = lista.map((s, i) => `<li class="sede${ubicacion && i === 0 ? ' cercana' : ''}">
      <div class="sede-foto">${s.foto ? `<img src="${esc(s.foto)}" alt="Fachada de la sede ${esc(s.nombre)}" width="640" height="360" loading="lazy">` : ''}</div>
      <div class="sede-nombre"><h3>${esc(s.nombre)}</h3><p class="sede-zona">${esc(s.zona)}</p></div>
      <div class="sede-info"><p class="sede-dir">${esc(s.direccion)}</p><p class="sede-cats">${s.categorias.map((c) => NOMBRE_CAT[c]).join(' · ')}</p></div>
      <div class="sede-acciones">
        ${s.km != null && isFinite(s.km) ? `<span class="sede-km">${s.km.toFixed(1).replace('.', ',')} km${i === 0 ? ' · la más cercana' : ''}</span>` : ''}
        <a href="${mapa(s)}" target="_blank" rel="noopener">Cómo llegar</a>
        <a href="#agendar" data-sede="${s.id}">Agendar aquí</a>
      </div>
    </li>`).join('') || '<li class="crc-vacio">No hay sedes para ese tipo de vehículo.</li>';
  for (const a of $$('[data-sede]')) a.onclick = () => elegirEnAgenda({ sedeId: a.dataset.sede });
}

for (const b of $$('#filtro-sedes button')) {
  b.addEventListener('click', () => {
    filtroCat = b.dataset.cat;
    for (const o of $$('#filtro-sedes button')) o.setAttribute('aria-pressed', String(o === b));
    pintarSedes();
  });
}

function pedirUbicacion(aviso) {
  return new Promise((resolve) => {
    if (ubicacion) return resolve(ubicacion);
    if (!navigator.geolocation) { aviso('Tu navegador no permite compartir la ubicación.'); return resolve(null); }
    aviso('Buscando tu ubicación…');
    navigator.geolocation.getCurrentPosition(
      (p) => { ubicacion = { lat: p.coords.latitude, lng: p.coords.longitude }; aviso(''); resolve(ubicacion); },
      () => { aviso('No pudimos ver tu ubicación. Revisa el permiso del navegador o elige una sede.'); resolve(null); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  });
}

$('#btn-ubicacion').addEventListener('click', async () => {
  const aviso = (t) => { $('#aviso-ubicacion').textContent = t; };
  if (await pedirUbicacion(aviso)) {
    pintarSedes();
    aviso('Ordenadas de la más cercana a la más lejana.');
    calcular();
  }
});

// ---------- CRC: centro médico más cercano ----------
function pintarCrc() {
  const crc = sitio.servicios.find((s) => s.id === 'crc');
  if (crc) $('#crc-incluye').innerHTML = crc.incluye.map((x) => `<li>${esc(x)}</li>`).join('');
  $('#crc-origen').insertAdjacentHTML('beforeend', sitio.sedes.map((s) => `<option value="${s.id}">Sede ${esc(s.nombre)}</option>`).join(''));
  if (!sitio.centros.length) $('#crc').hidden = true;
}

function mostrarCentros(origen, etiqueta) {
  const lista = sitio.centros.filter((c) => c.lat != null)
    .map((c) => ({ ...c, km: distanciaKm(origen, c) })).sort((a, b) => a.km - b.km).slice(0, 3);
  $('#crc-resultado').innerHTML = lista.map((c, i) => `<article class="centro${i === 0 ? ' primero' : ''}">
      <h3>${esc(c.nombre)}</h3>
      <span class="centro-km">${c.km.toFixed(1).replace('.', ',')} km</span>
      <p>${esc(c.direccion)}${c.telefono ? ` · <a href="tel:${esc(c.telefono.replace(/\s/g, ''))}">${esc(c.telefono)}</a>` : ''}</p>
      ${c.nota ? `<p class="nota">${esc(c.nota)}</p>` : ''}
      <p><a href="${mapa(c)}" target="_blank" rel="noopener">Cómo llegar</a></p>
    </article>`).join('') || '<p class="crc-vacio">Aún no hay centros médicos registrados.</p>';
  $('#crc-resultado').insertAdjacentHTML('afterbegin', `<p class="oculto">Centros más cercanos a ${esc(etiqueta)}</p>`);
}

$('#btn-crc').addEventListener('click', async () => {
  const sedeId = $('#crc-origen').value;
  const caja = $('#crc-resultado');
  if (sedeId) {
    const s = sitio.sedes.find((x) => x.id === sedeId);
    return mostrarCentros(s, `la sede ${s.nombre}`);
  }
  const u = await pedirUbicacion((t) => { if (t) caja.innerHTML = `<p class="crc-vacio">${esc(t)}</p>`; });
  if (u) mostrarCentros(u, 'tu ubicación');
});

// Mientras no se busque, se muestran los centros cercanos a la primera sede para que la sección no esté vacía.
function centrosIniciales() {
  if (sitio.sedes[0] && sitio.centros.length) mostrarCentros(sitio.sedes[0], `la sede ${sitio.sedes[0].nombre}`);
}

// ---------- Preguntas ----------
function pintarPreguntas() {
  $('#lista-preguntas').innerHTML = sitio.preguntas.map((p) => `<details>
      <summary>${esc(p.pregunta)}</summary>
      <p>${esc(p.respuesta)}</p>
    </details>`).join('');
  if (!sitio.preguntas.length) $('#preguntas').hidden = true;
  centrosIniciales();
}

// ---------- Consulta por placa (lo vivo de la página) ----------
const formPlaca = $('#form-placa');
const inputPlaca = $('#placa-input');

inputPlaca.addEventListener('input', () => {
  // Formato de placa: tres letras y luego el resto (ABC 123 / ABC 12D).
  const limpio = inputPlaca.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  inputPlaca.value = limpio.length > 3 ? `${limpio.slice(0, 3)} ${limpio.slice(3)}` : limpio;
  if (pareceMoto(limpio)) $('input[name=categoria][value=moto]').checked = true;
  calcular();
});
formPlaca.addEventListener('input', (e) => { if (e.target !== inputPlaca) calcular(); });
formPlaca.addEventListener('submit', (e) => e.preventDefault());

function calcular() {
  if (!sitio) return;
  const f = new FormData(formPlaca);
  const placa = String(f.get('placa') || '').replace(/\s/g, '');
  const categoria = f.get('categoria');
  const r = proximaRevision({ categoria, publico: f.get('publico') === 'on', matricula: f.get('matricula'), ultima: f.get('ultima') });
  const caja = $('#resultado');
  if (!r) {
    caja.innerHTML = `<p class="resultado-vacio">${placa.length >= 5 ? 'Ahora pon la fecha de matrícula: está en la licencia de tránsito.' : 'Completa la placa y la fecha de matrícula para ver tu resultado.'}</p>`;
    return;
  }
  const precio = tecno()?.precios.find((p) => p.categoria === categoria);
  const sede = sedesOrdenadas(categoria)[0];
  const quien = placa.length >= 5 ? `${placa.slice(0, 3)} ${placa.slice(3)}` : 'Tu vehículo';
  const dias = Math.abs(r.dias);
  const plural = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
  const textos = {
    'no-aplica': [`${fechaLarga(r.fecha)}`, `${quien} aún no necesita revisión. La primera le toca ese día, en ${plural(dias)}.`],
    pronto: [`${fechaLarga(r.fecha)}`, `${quien} debe hacer la revisión en los próximos ${plural(dias)}. Agenda ya y evita la multa.`],
    'al-dia': [`${fechaLarga(r.fecha)}`, `${quien} está al día. La próxima revisión vence en ${plural(dias)}.`],
    vencida: [`Vencida hace ${plural(dias)}`, `La revisión de ${quien === 'Tu vehículo' ? 'tu vehículo' : quien} venció el ${fechaLarga(r.fecha)}. Circular así tiene multa e inmovilización: ven hoy mismo.`],
    'falta-ultima': ['Te toca cada año', `${quien} ya pasó su primera revisión (${fechaLarga(r.fecha)}). Pon la fecha de la última para saber cuándo vence.`],
  }[r.estado];
  caja.innerHTML = `
    <p class="resultado-fecha${r.estado === 'vencida' ? ' vencida' : ''}">${esc(textos[0])}</p>
    <p class="resultado-estado">${esc(textos[1])}</p>
    <p class="resultado-datos">
      ${precio ? `<span>Valor: <strong>${pesos(precio.valor)}</strong></span>` : ''}
      ${sede ? `<span>${ubicacion ? 'Sede más cercana' : 'Sede sugerida'}: <strong>${esc(sede.nombre)}</strong>${sede.km != null && isFinite(sede.km) ? ` (${sede.km.toFixed(1).replace('.', ',')} km)` : ''}</span>` : ''}
    </p>
    <button type="button" class="boton boton-naranja" id="btn-agendar-placa">Agendar ${placa.length >= 5 ? `para ${esc(quien)}` : 'mi revisión'}</button>`;
  $('#btn-agendar-placa').onclick = () => {
    elegirEnAgenda({ servicio: 'tecnomecanica', categoria, placa, sedeId: sede?.id });
    $('#agendar').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
}

// ---------- Agenda ----------
const formAg = $('#form-agendar');
function prepararAgenda() {
  $('#ag-servicio').innerHTML = sitio.servicios.map((s) => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('');
  const pagos = Object.entries(sitio.config.pagos);
  $('#ag-pagos').insertAdjacentHTML('beforeend', pagos.map(([k, p], i) => `<label><input type="radio" name="pago" value="${k}"${i === 0 ? ' checked' : ''}> <span>${esc(p.nombre)}</span></label>`).join(''));
  const manana = new Date(Date.now() + 864e5);
  $('#ag-fecha').min = new Date(manana - manana.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  $('#ag-servicio').addEventListener('change', ajustarAgenda);
  $('#ag-categoria').addEventListener('change', ajustarAgenda);
  ajustarAgenda();
}

function ajustarAgenda() {
  const esCrc = $('#ag-servicio').value === 'crc';
  $('#ag-vehiculo').hidden = esCrc;
  const cat = $('#ag-categoria').value;
  const actual = $('#ag-sede').value;
  const sedes = esCrc ? sedesOrdenadas('') : sedesOrdenadas(cat);
  $('#ag-sede').innerHTML = sedes.map((s) => `<option value="${s.id}">${esc(s.nombre)} · ${esc(s.direccion)}</option>`).join('');
  if (sedes.some((s) => s.id === actual)) $('#ag-sede').value = actual;
}

function elegirEnAgenda({ servicio, categoria, placa, sedeId }) {
  if (servicio) $('#ag-servicio').value = servicio;
  if (categoria) $('#ag-categoria').value = categoria;
  if (placa) $('#ag-placa').value = placa;
  ajustarAgenda();
  if (sedeId) {
    const s = sitio.sedes.find((x) => x.id === sedeId);
    if (s && !s.categorias.includes($('#ag-categoria').value)) { $('#ag-categoria').value = s.categorias[0]; ajustarAgenda(); }
    $('#ag-sede').value = sedeId;
  }
}

formAg.addEventListener('submit', async (e) => {
  e.preventDefault();
  const boton = formAg.querySelector('button[type=submit]');
  const datos = Object.fromEntries(new FormData(formAg));
  $('#ag-error').textContent = '';
  boton.disabled = true;
  boton.textContent = 'Enviando…';
  try {
    const r = await fetch('/api/solicitudes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'No se pudo enviar.');
    const c = sitio.config;
    const sede = sitio.sedes.find((s) => s.id === datos.sedeId);
    const mensaje = `Hola ${c.nombre}, acabo de pedir una cita. Código ${j.codigo}${datos.placa ? `, placa ${datos.placa.toUpperCase()}` : ''}, sede ${sede?.nombre}.`;
    const ok = $('#ag-ok');
    ok.innerHTML = `<p>Recibimos tu solicitud. Tu código es</p><strong>${esc(j.codigo)}</strong>
      <p>Te escribimos por WhatsApp para confirmar la hora.${j.enlacePago ? ' Ya puedes pagar con el botón de abajo.' : ''}</p>
      ${j.enlacePago ? `<a class="boton boton-negro" href="${esc(j.enlacePago)}" target="_blank" rel="noopener">Pagar ahora</a>` : ''}
      ${c.whatsapp ? `<a href="https://wa.me/${c.whatsapp}?text=${encodeURIComponent(mensaje)}" target="_blank" rel="noopener">Avisar por WhatsApp</a>` : ''}`;
    ok.hidden = false;
    ok.focus();
    formAg.reset();
    ajustarAgenda();
  } catch (err) {
    $('#ag-error').textContent = err.message;
  } finally {
    boton.disabled = false;
    boton.textContent = 'Enviar solicitud';
  }
});

// ---------- Entradas de cada sección ----------
function entradas() {
  for (const sec of $$('.seccion')) {
    const partes = $$(':scope > *:not(.entra), .titulo, .titulo-ancho, .sede, details, .centro', sec);
    partes.forEach((el, i) => { el.classList.add('entra'); if (!el.style.getPropertyValue('--i')) el.style.setProperty('--i', String(i % 6)); });
  }
  // Se revela todo lo que ya entró o quedó arriba de la pantalla (también si se salta con un enlace).
  let pendiente = false;
  const revisar = () => {
    pendiente = false;
    for (const el of $$('.entra:not(.visto)')) if (el.getBoundingClientRect().top < innerHeight * 0.94) el.classList.add('visto');
  };
  addEventListener('scroll', () => { if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); } }, { passive: true });
  addEventListener('resize', revisar);
  revisar();
}

// ---------- Arranque (al final: las funciones de arriba ya existen) ----------
try {
  const r = await fetch('/api/sitio');
  if (!r.ok) throw new Error();
  sitio = await r.json();
  pintarTodo();
} catch (e) {
  console.error(e);
  $('#resultado').innerHTML = '<p class="resultado-vacio">No pudimos cargar la información. Recarga la página.</p>';
}
