// Página pública: carga los contenidos editables desde /api/sitio y arma cada sección.
import { TEXTOS, LISTAS, FOTOS, aplicarColores } from './textos-base.js';
import { distanciaKm, pareceMoto, proximaRevision } from './rtm.js';
import { t, fechaLarga, enIngles, iniciarIdioma, volverAlPunto } from './idioma.js';
import { iniciarHeroe } from './heroe.js';

// El idioma arranca primero: así todo lo que se pinte después ya sale traducido.
iniciarIdioma();

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const kms = (n) => (enIngles ? n.toFixed(1) : n.toFixed(1).replace('.', ','));
const NOMBRE_CAT = { moto: 'Moto', liviano: 'Carro', pesado: 'Pesado' };
const mapa = (lugar) => lugar.lat != null
  ? `https://www.google.com/maps/dir/?api=1&destination=${lugar.lat},${lugar.lng}`
  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar.direccion)}`;

let sitio;
let ubicacion = null;           // { lat, lng } del visitante, si la compartió
let filtroCat = '';
let verTodasSedes = false;

function pintarTodo() {
  const c = sitio.config;
  for (const el of $$('[data-c]')) if (c[el.dataset.c]) el.textContent = t(c[el.dataset.c]);
  document.title = `${c.nombre} · Tecnomecánica, examen médico y cursos de conducción`;
  const wa = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Hola ${c.nombre}, quiero agendar un servicio.`)}` : '#agendar';
  for (const id of ['#enlace-whatsapp', '#pie-whatsapp', '#wa-flotante']) $(id).href = wa;
  if (!c.whatsapp) $('#wa-flotante').removeAttribute('target');
  for (const id of ['#enlace-telefono', '#pie-telefono']) $(id).href = `tel:${c.telefono.replace(/\s/g, '')}`;
  $('#pie-correo').href = `mailto:${c.correo}`;
  $('#pie-correo').closest('li').hidden = !c.correo;
  const redes = [['Instagram', c.instagram], ['Facebook', c.facebook], ['TikTok', c.tiktok], ['YouTube', c.youtube]].filter(([, u]) => u);
  $('#pie-redes').insertAdjacentHTML('afterbegin', redes.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank">${n}</a></li>`).join(''));

  pintarServicios();
  pintarPrecio('liviano');
  pintarPagos();
  pintarSedes();
  pintarCrc();
  pintarEscuelas();
  pintarEditables();
  pintarPreguntas();
  prepararAgenda();
  calcular();
  // efectos.js arranca las animaciones cuando todo está pintado.
  iniciarHeroe(t(c.heroTexto));
  volverAlPunto();
  document.dispatchEvent(new CustomEvent('sitio-listo'));
}

// ---------- Servicios ----------
const CELULAR = matchMedia('(max-width: 600px)');
const ICONOS = {
  tecnomecanica: '<svg viewBox="0 0 24 24"><path d="M5 16l1.5-5.2A2 2 0 0 1 8.4 9.3h7.2a2 2 0 0 1 1.9 1.5L19 16"/><path d="M3.5 16h17v3a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-10v1a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1z"/><path d="M9 5.5l2 2 4-4"/></svg>',
  curso: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 14.2v6.3M9.8 12H3.6M14.2 12h6.2"/></svg>',
  soat: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-4.5"/></svg>',
  crc: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
};
// Textos (data-t), fotos (data-f) y colores que se cambian en el panel. Si no se cambiaron, quedan los de textos-base.js.
const textoDe = (k) => sitio.config.textos?.[k] ?? TEXTOS[k];
// Las fotos propias del sitio tienen versiones de 400 y 700 px: el navegador baja la que necesita.
const PROPIA = /^\/img\/fotos\/([a-z0-9-]+)\.webp$/;
const tamanos = (url, sizes = '(max-width: 700px) 92vw, 520px') => {
  const m = PROPIA.exec(url || '');
  return m ? ` srcset="/img/fotos/${m[1]}-400.webp 400w, /img/fotos/${m[1]}-700.webp 700w, ${url} 1100w" sizes="${sizes}"` : '';
};
const fotoDe = (k) => { const f = sitio.config.fotos?.[k]; return f === '-' ? '' : f || FOTOS[k] || ''; };
function pintarEditables() {
  aplicarColores(sitio.config.colores);
  for (const el of $$('[data-t]')) {
    const valor = textoDe(el.dataset.t);
    if (valor == null) continue;
    if (LISTAS.has(el.dataset.t)) el.innerHTML = valor.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('');
    else el.textContent = valor;
    el.hidden = !valor;
  }
  for (const img of $$('img[data-f]')) {
    const f = fotoDe(img.dataset.f);
    const caja = img.closest('figure, .paso-foto');
    if (f) {
      const m = PROPIA.exec(f);
      if (m) { img.srcset = `/img/fotos/${m[1]}-400.webp 400w, /img/fotos/${m[1]}-700.webp 700w, ${f} 1100w`; img.sizes = img.sizes || '(max-width: 700px) 92vw, 520px'; } else img.removeAttribute('srcset');
      img.src = f;
      if (caja) caja.hidden = false;
    } else if (caja) caja.hidden = true;
  }
  const crcFotos = $('.crc-fotos');
  if (crcFotos) crcFotos.hidden = !$$('figure:not([hidden])', crcFotos).length;
}

// Foto de cada servicio (se puede cambiar el archivo en public/img/fotos).
const F = '/img/fotos/';
const FOTO_SERVICIO = { tecnomecanica: 'cda-frenos', crc: 'crc-optometria', curso: 'curso-volante', soat: 'soat-bogota' };
const ALT_SERVICIO = { tecnomecanica: 'Prueba de frenos en una línea de revisión técnico-mecánica', crc: 'Examen de visión para la licencia de conducción', curso: 'Manos al volante durante una clase de conducción', soat: 'Semáforos en una calle de Bogotá' };
// Foto del servicio: la subida en el panel; si no hay, la de referencia; «-» = sin foto.
const fotoServicio = (s) => (s.foto === '-' ? '' : s.foto || (FOTO_SERVICIO[s.id] ? `${F}${FOTO_SERVICIO[s.id]}.webp` : ''));
function pintarServicios() {
  $('#lista-servicios').innerHTML = sitio.servicios.map((s) => {
    const min = s.precios.length ? Math.min(...s.precios.map((p) => p.valor)) : null;
    const precio = min ? `${t('Desde {p}', { p: pesos(min) })}${s.id === 'crc' ? ' · <a href="#crc">Ver centros</a>' : ''}`
      : s.id === 'crc' ? '<a href="#crc">Ver centros médicos</a>'
      : s.id === 'curso' ? '<a href="#escuelas">Ver escuelas</a>'
      : s.id === 'soat' && sitio.config.soat?.enlace ? `<a href="${esc(sitio.config.soat.enlace)}" target="_blank" rel="noopener">Cotizar mi SOAT</a>`
      : 'Valor según tarifa oficial';
    return `<article class="servicio servicio-${esc(s.id)} tarjeta-luz" data-inclinar>
      ${fotoServicio(s) ? `<figure class="servicio-foto foto-rv"><img src="${esc(fotoServicio(s))}"${tamanos(fotoServicio(s))} alt="${esc(t(ALT_SERVICIO[s.id] || s.nombre))}" width="1100" height="688" loading="lazy" decoding="async"></figure>` : ''}
      <span class="servicio-icono" aria-hidden="true">${ICONOS[s.id] || ICONOS.tecnomecanica}</span>
      <h3>${esc(s.nombre)}</h3>
      <p class="servicio-resumen">${esc(s.resumen)}</p>
      <details class="servicio-incluye"${CELULAR.matches ? '' : ' open'}><summary>Qué incluye</summary><ul>${s.incluye.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>
      <p class="servicio-precio">${precio}</p>
    </article>`;
  }).join('');
}

// ---------- Precio como frase ----------
const tecno = () => sitio.servicios.find((s) => s.id === 'tecnomecanica');
function pintarPrecio(cat) {
  const tec = tecno();
  if (!tec || !tec.precios.length) { $('#precios').hidden = true; return; }
  const precio = tec.precios.find((p) => p.categoria === cat) || tec.precios[0];
  $("#precio-tabs").innerHTML = tec.precios.map((p) => `<button type="button" role="tab" aria-selected="${p === precio}" data-cat="${p.categoria}">${esc(p.etiqueta)}</button>`).join('');
  $("#precio-frase").innerHTML = `Tecnomecánica <span class="precio-cifra">${pesos(precio.valor)}</span>`;
  const otros = sitio.servicios.filter((s) => s.id !== 'tecnomecanica' && s.precios.length)
    .flatMap((s) => s.precios.map((p) => `${t(s.corto)} ${t(p.etiqueta).toLowerCase()}: ${pesos(p.valor)}`));
  $('#precio-otros').textContent = otros.join(' · ');
  $('#precio-boton').onclick = () => elegirEnAgenda({ servicio: 'tecnomecanica', categoria: precio.categoria });
  for (const b of $$('#precio-tabs button')) b.onclick = () => pintarPrecio(b.dataset.cat);
}

// ---------- Pagos ----------
// Pasos por defecto si en el panel no se escribieron.
const PASOS = {
  enLinea: ['Agenda tu servicio en esta página', 'Elige «Pago en línea» y paga con tarjeta o PSE', 'Llega al centro con tu código: ya quedó pago'],
  sistecredito: ['Elige Sistecrédito al agendar', 'Te validan solo con tu cédula, en minutos', 'Pagas en cuotas, sin tarjeta de crédito'],
  addi: ['Elige Addi al momento de pagar', 'Regístrate con tu cédula y tu WhatsApp', 'Te aprueban al instante y pagas a cuotas'],
  enSede: ['Llega al centro con tus documentos', 'Paga en efectivo, tarjeta o transferencia', 'Sales con tu trámite cargado al RUNT'],
};

// Dibujos de cada forma de pago (planos, en los colores de cada marca).
// Imagen de cada forma de pago: logos oficiales (en public/img/pagos) y, para el pago en el centro, un dibujo.
const DIBUJOS = {
  enLinea: `<div class="logos-pago"><span class="logo-ficha grande"><img loading="lazy" decoding="async" src="/img/pagos/pse.webp" alt="PSE" width="240" height="240"></span><span class="logo-ficha"><img loading="lazy" decoding="async" src="/img/pagos/visa.svg" alt="Visa" width="120" height="39"></span><span class="logo-ficha"><img loading="lazy" decoding="async" src="/img/pagos/mastercard.svg" alt="Mastercard" width="120" height="93"></span></div>`,
  sistecredito: `<div class="logo-marca"><img loading="lazy" decoding="async" class="logo-icono" src="/img/pagos/sistecredito.webp" alt="Sistecrédito" width="512" height="512"><span class="logo-palabra">sistecrédito</span></div>`,
  addi: `<div class="logo-marca"><span class="logo-ficha ancha"><img loading="lazy" decoding="async" src="/img/pagos/addi.png" alt="Addi" width="522" height="210"></span><span class="logo-burbuja">A cuotas</span></div>`,
  get enSede() { return `<figure class="pago-foto"><img loading="lazy" decoding="async" src="${esc(fotoDe('pagoCentroFoto') || '/img/fotos/cda-sala.webp')}"${tamanos(fotoDe('pagoCentroFoto') || '/img/fotos/cda-sala.webp', '(max-width: 700px) 92vw, 600px')} alt="Sala de atención de un centro de revisión" width="1100" height="688" loading="lazy"><figcaption>Paga en el CDA, el centro médico o la escuela</figcaption></figure>`; },
};

const MINI = { enLinea: '/img/pagos/pse.webp', sistecredito: '/img/pagos/sistecredito.webp', addi: '/img/pagos/addi.png' };
function pintarPagos() {
  const pagos = Object.entries(sitio.config.pagos);
  if (!pagos.length) { $('#pagos').hidden = true; return; }
  $('#carrusel-pagos').style.setProperty('--n', pagos.length);
  $('#lista-pagos').innerHTML = pagos.map(([k, p], i) => {
    const pasos = p.pasos?.length ? p.pasos : PASOS[k] || [];
    const accion = p.enlace
      ? `<a class="boton boton-pildora boton-naranja iman" href="${esc(p.enlace)}" target="_blank" rel="noopener"><span>${k === 'enLinea' ? 'Pagar ahora' : esc(t('Ir a {n}', { n: p.nombre }))}</span></a>`
      : `<a class="boton boton-pildora boton-naranja iman" href="#agendar" data-pago="${k}"><span>Agendar y pagar así</span></a>`;
    return `<div class="pago pago-${k}${i === 0 ? ' activo' : ''}" id="pago-${k}" role="tabpanel" aria-roledescription="opción" aria-label="${esc(p.nombre)}">
      <div class="pago-info">
        <div class="pago-cabeza">
          <h3 class="pago-marca">${esc(p.nombre)}</h3>
          ${k === 'sistecredito' || k === 'addi' ? '<span class="pago-cuotas">Paga a cuotas</span>' : ''}
        </div>
        <p class="pago-texto">${esc(p.texto)}</p>
        ${pasos.length ? `<ol class="pago-pasos">${pasos.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
        ${accion}
      </div>
      <div class="pago-visual" aria-hidden="true">${DIBUJOS[k] || DIBUJOS.enLinea}</div>
    </div>`;
  }).join('');
  $('#pagos-puntos').innerHTML = pagos.map(([k, p], i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-controls="pago-${k}">${MINI[k] ? `<img class="pestana-logo${k === 'addi' ? ' ancho' : ''}" src="${MINI[k]}" alt="">` : ''}<span>${esc(p.nombre)}</span><i aria-hidden="true"></i></button>`).join('');
  for (const a of $$('[data-pago]')) {
    a.addEventListener('click', () => { const r = $(`#ag-pagos input[value="${a.dataset.pago}"]`); if (r) r.checked = true; });
  }
  carruselPagos();
}

// Carrusel: una opción a la vez, a todo el ancho. Desliza con el dedo (scroll nativo), pestañas con barra
// de tiempo, flechas, teclado y avance solo cada 7 s. Se pausa con el mouse encima, al tocarlo,
// al enfocar algo adentro o cuando no está en pantalla.
function carruselPagos() {
  const caja = $('#carrusel-pagos');
  const pista = $('#lista-pagos');
  const tarjetas = $$('.pago', pista);
  const pestanas = $$('#pagos-puntos button');
  const ESPERA = 7000;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actual = 0;
  let reloj;
  let visible = false;
  const pausas = new Set();

  const ir = (i) => {
    actual = (i + tarjetas.length) % tarjetas.length;
    pista.scrollTo({ left: actual * pista.clientWidth, behavior: reducido ? 'auto' : 'smooth' });
    marcar(actual);
    programar();
  };
  const marcar = (i) => {
    tarjetas.forEach((tj, k) => { tj.classList.toggle('activo', k === i); tj.inert = k !== i; });
    pestanas.forEach((p, k) => {
      p.setAttribute('aria-selected', String(k === i));
      // Reinicia la barra de tiempo de la pestaña activa.
      const barra = p.querySelector('i');
      barra.style.animation = 'none'; void barra.offsetWidth; barra.style.animation = '';
    });
  };
  const programar = () => {
    clearTimeout(reloj);
    const quieto = pausas.size > 0 || !visible || reducido;
    caja.classList.toggle('pausado', quieto);
    if (!quieto) reloj = setTimeout(() => ir(actual + 1), ESPERA);
  };
  const pausar = (motivo, si) => { if (si) pausas.add(motivo); else pausas.delete(motivo); programar(); };

  caja.style.setProperty('--espera', `${ESPERA}ms`);
  $('#pagos-ant').onclick = () => ir(actual - 1);
  $('#pagos-sig').onclick = () => ir(actual + 1);
  pestanas.forEach((p, i) => { p.onclick = () => ir(i); });
  caja.addEventListener('mouseenter', () => pausar('mouse', true));
  caja.addEventListener('mouseleave', () => pausar('mouse', false));
  caja.addEventListener('focusin', () => pausar('foco', true));
  caja.addEventListener('focusout', () => pausar('foco', false));
  pista.addEventListener('touchstart', () => pausar('dedo', true), { passive: true });
  pista.addEventListener('touchend', () => setTimeout(() => pausar('dedo', false), 3000), { passive: true });
  caja.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') ir(actual + 1);
    if (e.key === 'ArrowLeft') ir(actual - 1);
  });
  // Si la persona desliza a mano, la pestaña activa sigue a la tarjeta que quedó al frente.
  let espera;
  pista.addEventListener('scroll', () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const i = Math.round(pista.scrollLeft / pista.clientWidth);
      if (i !== actual && tarjetas[i]) { actual = i; marcar(i); programar(); }
    }, 120);
  }, { passive: true });
  // Al cambiar el ancho de la ventana, la tarjeta actual se queda en su lugar.
  new ResizeObserver(() => { pista.scrollTo({ left: actual * pista.clientWidth, behavior: 'auto' }); }).observe(pista);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; caja.classList.toggle('en-vista-pagos', visible); programar(); }, { threshold: 0.35 }).observe(caja);
  marcar(0);
}

// ---------- Sedes ----------
function sedesOrdenadas(cat = filtroCat) {
  const lista = sitio.sedes.filter((s) => !cat || s.categorias.includes(cat));
  if (!ubicacion) return lista;
  return lista.map((s) => ({ ...s, km: s.lat != null ? distanciaKm(ubicacion, s) : Infinity })).sort((a, b) => a.km - b.km);
}

const NUMEROS = ['Cero', 'Un', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez', 'Once', 'Doce'];
function pintarSedes() {
  const n = sitio.sedes.length;
  $('#sedes-cuantas').textContent = t(NUMEROS[n] || String(n));
  const lista = sedesOrdenadas();
  $('#lista-sedes').innerHTML = lista.map((s, i) => `<li class="sede tarjeta-luz${ubicacion && i === 0 ? ' cercana' : ''}" data-inclinar>
      <div class="sede-foto foto-rv">
        ${s.foto ? `<img src="${esc(s.foto)}" alt="${esc(t('Fachada de {n}', { n: s.nombre }))}" width="640" height="400" loading="lazy">` : `<span class="sede-ficha" aria-hidden="true"><b>CDA</b>${esc(s.zona || '')}</span>`}
        ${s.km != null && isFinite(s.km) ? `<span class="sede-km">${i === 0 ? t('{k} km · la más cercana', { k: kms(s.km) }) : `${kms(s.km)} km`}</span>` : ''}
      </div>
      <div class="sede-cuerpo">
        <h3>${esc(s.nombre)}</h3>
        <p class="sede-zona">${esc(s.zona)}</p>
        <p class="sede-dir">${esc(s.direccion)}</p>
        <p class="sede-cats">${s.categorias.map((c) => `<span>${NOMBRE_CAT[c]}</span>`).join('')}</p>
        <div class="sede-acciones">
          <a href="${mapa(s)}" target="_blank" rel="noopener">Cómo llegar</a>
          <a href="#agendar" data-sede="${s.id}">Agendar aquí</a>
        </div>
      </div>
    </li>`).join('') || '<li class="sin-sedes">No hay CDA para ese tipo de vehículo.</li>';
  for (const a of $$('[data-sede]')) a.onclick = () => elegirEnAgenda({ sedeId: a.dataset.sede });
  const ver = $('#ver-sedes');
  const ocultas = Math.max(0, lista.length - 4);
  $('#lista-sedes').classList.toggle('recortada', ocultas > 0 && !verTodasSedes);
  ver.hidden = ocultas === 0;
  ver.querySelector('span').textContent = verTodasSedes ? t('Ver menos CDA') : t('Ver los {n} CDA', { n: lista.length });
  ver.setAttribute('aria-expanded', String(verTodasSedes));
  document.dispatchEvent(new CustomEvent('sedes-pintadas'));
}

$('#ver-sedes').addEventListener('click', () => {
  verTodasSedes = !verTodasSedes;
  pintarSedes();
  if (!verTodasSedes) $('#sedes').scrollIntoView({ block: 'start' });
});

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
      () => { aviso('No pudimos ver tu ubicación. Revisa el permiso del navegador o elige un CDA.'); resolve(null); },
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

// ---------- Examen médico: CRC cercanos (Centros de Reconocimiento de Conductores), con mapa ----------
const valoresCentro = (c) => [c.sencillo ? t('Sencillo {p}', { p: pesos(c.sencillo) }) : '', c.combo ? t('Combo {p}', { p: pesos(c.combo) }) : ''].filter(Boolean).join(' · ');

// ---------- Escuelas de conducción ----------
const LICENCIAS = { A1: 'Motos hasta 125 cc', A2: 'Motos', B1: 'Carros y camionetas', B2: 'Camiones y buses', B3: 'Vehículos articulados', C1: 'Servicio público', C2: 'Servicio público de carga', C3: 'Servicio público articulado' };
function pintarEscuelas() {
  const lista = sitio.escuelas || [];
  $('#escuelas').hidden = !lista.length;
  $('#lista-escuelas').innerHTML = lista.map((e) => `<li class="escuela tarjeta-luz" data-inclinar>
      ${e.foto ? `<figure class="escuela-foto foto-rv"><img src="${esc(e.foto)}"${tamanos(e.foto)} alt="${esc(t('Escuela {n}', { n: e.nombre }))}" width="1100" height="688" loading="lazy" decoding="async"></figure>` : ''}
      <div class="escuela-cuerpo">
      <h3>${esc(e.nombre)}</h3>
      <p class="sede-dir">${esc(e.direccion)}</p>
      <ul class="escuela-cats">${e.categorias.map((c) => `<li><b>${esc(c)}</b> ${esc(t(LICENCIAS[c] || ''))}</li>`).join('')}</ul>
      <div class="sede-acciones">
        <a href="${mapa(e)}" target="_blank" rel="noopener">Cómo llegar</a>
        <a href="#agendar" data-escuela="${e.id}">Agendar curso</a>
      </div>
      </div>
    </li>`).join('');
  document.dispatchEvent(new Event('escuelas-pintadas'));
  for (const a of $$('[data-escuela]')) a.onclick = () => elegirEnAgenda({ servicio: 'curso', sedeId: a.dataset.escuela });
}
function pintarCrc() {
  const crc = sitio.servicios.find((s) => s.id === 'crc');
  if (crc) $('#crc-incluye').innerHTML = crc.incluye.map((x) => `<li>${esc(x)}</li>`).join('');
  $('#crc-origen').insertAdjacentHTML('beforeend', sitio.sedes.map((s) => `<option value="${s.id}">${esc(s.nombre)} · ${esc(s.zona || '')}</option>`).join(''));
  if (!sitio.centros.length) { $('#crc').hidden = true; return; }
  mapaAlAcercarse();
}

// Leaflet (JS, CSS y mosaicos) solo se descarga cuando el mapa está por entrar en pantalla:
// así no frena la carga inicial de la página.
let ultimosCentros = null;
function cargarLeaflet() {
  if (window.L) return Promise.resolve();
  // El mapa se crea cuando ya están el JS y el CSS (sin el CSS, Leaflet calcula mal el tamaño y el zoom).
  const cargar = (el) => new Promise((ok, mal) => { el.onload = ok; el.onerror = mal; document.head.append(el); });
  const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/vendor/leaflet/leaflet.css' });
  const js = Object.assign(document.createElement('script'), { src: '/vendor/leaflet/leaflet.js' });
  return Promise.all([cargar(css), cargar(js)]);
}
function mapaAlAcercarse() {
  const caja = $('#crc-mapa');
  const abrir = () => cargarLeaflet().then(() => {
    if (mapaCrc) return;
    crearMapa();
    if (ultimosCentros) mostrarCentros(...ultimosCentros);
  }).catch(() => {});
  if (!('IntersectionObserver' in window)) return abrir();
  const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); abrir(); } }, { rootMargin: '600px 0px' });
  o.observe(caja);
}

// Mapa de OpenStreetMap (Leaflet): CRC numerados por cercanía, las sedes y la ubicación del visitante.
let mapaCrc;
let capaCentros;
let marcaOrigen;
const marcasCentro = new Map();
const km = (n) => `${kms(n)} km`;
const popup = (titulo, direccion, extra, lugar) => `<strong>${esc(titulo)}</strong>${esc(direccion)}${extra ? `<br>${extra}` : ''}<br><a href="${mapa(lugar)}" target="_blank" rel="noopener">Cómo llegar</a>`;
const icono = (clase, texto, tam) => window.L.divIcon({ className: '', html: `<div class="marca ${clase}">${texto ? `<b>${texto}</b>` : ''}</div>`, iconSize: [tam, tam], iconAnchor: [tam / 2, tam], popupAnchor: [0, -tam + 2] });

function crearMapa() {
  const L = window.L;
  if (!L) return;
  mapaCrc = L.map('crc-mapa', { scrollWheelZoom: false }).setView([4.70, -74.08], 11);
  // Mosaicos sin clave: OpenStreetMap en modo claro; en modo oscuro el gris oscuro de Esri con los nombres
  // de calles encima (mosaicos oscuros de verdad: un filtro CSS sobre el mapa hacía lento el scroll).
  const ATRIB_OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const ATRIB_ESRI = 'Mapa © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>, HERE, Garmin, © OpenStreetMap';
  const esri = (capa) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${capa}/MapServer/tile/{z}/{y}/{x}`;
  const claro = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: ATRIB_OSM });
  const oscuro = L.layerGroup([
    L.tileLayer(esri('World_Dark_Gray_Base'), { maxZoom: 16, attribution: ATRIB_ESRI }),
    L.tileLayer(esri('World_Dark_Gray_Reference'), { maxZoom: 16 }),
  ]);
  const ponerMosaicos = () => {
    const esOscuro = document.documentElement.dataset.tema === 'oscuro';
    mapaCrc.removeLayer(esOscuro ? claro : oscuro);
    mapaCrc.addLayer(esOscuro ? oscuro : claro);
  };
  ponerMosaicos();
  // Al cambiar entre modo claro y oscuro, el mapa cambia de mosaicos.
  new MutationObserver(ponerMosaicos).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  // La rueda del mouse solo hace zoom después de hacer clic en el mapa (si no, atrapa el scroll de la página).
  mapaCrc.on('click', () => mapaCrc.scrollWheelZoom.enable());
  mapaCrc.on('mouseout', () => mapaCrc.scrollWheelZoom.disable());
  for (const s of sitio.sedes.filter((x) => x.lat != null)) {
    L.marker([s.lat, s.lng], { icon: icono('marca-sede', 'CDA', 30), zIndexOffset: -100, title: s.nombre, alt: s.nombre })
      .addTo(mapaCrc).bindPopup(popup(s.nombre, s.direccion, s.categorias.map((c) => NOMBRE_CAT[c]).join(' · '), s));
  }
  for (const e of (sitio.escuelas || []).filter((x) => x.lat != null)) {
    L.marker([e.lat, e.lng], { icon: icono('marca-escuela', '', 22), zIndexOffset: -200, title: e.nombre, alt: e.nombre })
      .addTo(mapaCrc).bindPopup(popup(t('Escuela {n}', { n: e.nombre }), e.direccion, `${t('Categorías')}: ${e.categorias.join(', ')}`, e));
  }
  capaCentros = L.layerGroup().addTo(mapaCrc);
  // Si el tamaño de la caja cambia (al girar el celular, al cargar), Leaflet debe recalcular.
  new ResizeObserver(() => mapaCrc.invalidateSize()).observe($('#crc-mapa'));
}

function mostrarCentros(origen, etiqueta, esPersona = false) {
  ultimosCentros = [origen, etiqueta, esPersona];
  const lista = sitio.centros.filter((c) => c.lat != null)
    .map((c) => ({ ...c, km: distanciaKm(origen, c) })).sort((a, b) => a.km - b.km);
  const cercanos = lista.slice(0, 3);
  $('#crc-resultado').innerHTML = cercanos.length
    ? `<p class="crc-titulo-lista">${esc(etiqueta)}</p>` + cercanos.map((c, i) => `<button type="button" class="centro${i === 0 ? ' primero' : ''}" data-centro="${c.id}">
        <span class="centro-num">${i + 1}</span>
        <h3>${esc(c.nombre)}</h3>
        <span class="centro-km">${km(c.km)}</span>
        <p>${esc(c.direccion)}${c.telefono ? ` · ${esc(c.telefono)}` : ''}</p>
        ${valoresCentro(c) ? `<p class="centro-valor">${esc(valoresCentro(c))}</p>` : ''}
      </button>`).join('')
    : '<p class="crc-vacio">Aún no hay centros médicos registrados.</p>';

  if (!mapaCrc) return;
  const L = window.L;
  capaCentros.clearLayers();
  marcasCentro.clear();
  lista.forEach((c, i) => {
    const cerca = i < 3;
    const m = L.marker([c.lat, c.lng], { icon: icono(`marca-centro${cerca ? '' : ' lejos'}`, cerca ? i + 1 : '', cerca ? 34 : 26), zIndexOffset: cerca ? 500 - i : 0, title: c.nombre, alt: c.nombre })
      .bindPopup(popup(c.nombre, c.direccion, [km(c.km), valoresCentro(c), c.telefono, c.nota].filter(Boolean).map(esc).join(' · '), c));
    capaCentros.addLayer(m);
    marcasCentro.set(c.id, m);
  });
  marcaOrigen?.remove();
  marcaOrigen = L.marker([origen.lat, origen.lng], {
    icon: esPersona
      ? L.divIcon({ className: '', html: '<div class="marca marca-tu"></div>', iconSize: [22, 22], iconAnchor: [11, 11] })
      : icono('marca-sede marca-origen', 'CDA', 34),
    zIndexOffset: 1000,
    title: esPersona ? t('Estás aquí') : origen.nombre || '',
  }).addTo(mapaCrc).bindPopup(`<strong>${esPersona ? t('Estás aquí') : esc(origen.nombre || '')}</strong>`);
  // Encuadra el punto de partida y los tres centros más cercanos.
  mapaCrc.fitBounds([[origen.lat, origen.lng], ...cercanos.map((c) => [c.lat, c.lng])], { padding: [60, 60], maxZoom: 14 });
  for (const b of $$('[data-centro]')) {
    b.addEventListener('click', () => {
      const m = marcasCentro.get(b.dataset.centro);
      for (const o of $$('[data-centro]')) o.classList.toggle('activo', o === b);
      mapaCrc.flyTo(m.getLatLng(), 15, { duration: 0.8 });
      m.openPopup();
    });
  }
}

async function buscarCentros() {
  const sedeId = $('#crc-origen').value;
  if (sedeId) {
    const s = sitio.sedes.find((x) => x.id === sedeId);
    return mostrarCentros(s, t('Los más cercanos a {n}', { n: s.nombre }));
  }
  const u = await pedirUbicacion((t) => { if (t) $('#crc-resultado').innerHTML = `<p class="crc-vacio">${esc(t)}</p>`; });
  if (u) mostrarCentros(u, t('Los más cercanos a ti'), true);
}
$('#btn-crc').addEventListener('click', buscarCentros);
$('#crc-origen').addEventListener('change', () => {
  $('#btn-crc span').textContent = t($('#crc-origen').value ? 'Ver centros cercanos' : 'Usar mi ubicación');
  if ($('#crc-origen').value) buscarCentros();
});

// Mientras no se busque, se muestran los centros cercanos a la primera sede para que la sección no quede vacía.
function centrosIniciales() {
  if (!sitio.centros.length) return;
  // Punto de partida: el centro de Bogotá (no un CDA en particular).
  mostrarCentros({ lat: 4.6486, lng: -74.0950, nombre: 'Bogotá' }, t('Centros médicos aliados en Bogotá'));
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
  const quien = placa.length >= 5 ? `${placa.slice(0, 3)} ${placa.slice(3)}` : t('Tu vehículo');
  const dias = Math.abs(r.dias);
  const plural = (n) => t(n === 1 ? '{n} día' : '{n} días', { n });
  const textos = {
    'no-aplica': [fechaLarga(r.fecha), t('{q} aún no necesita revisión. La primera le toca ese día, en {d}.', { q: quien, d: plural(dias) })],
    pronto: [fechaLarga(r.fecha), t('{q} debe hacer la revisión en los próximos {d}. Agenda ya y evita la multa.', { q: quien, d: plural(dias) })],
    'al-dia': [fechaLarga(r.fecha), t('{q} está al día. La próxima revisión vence en {d}.', { q: quien, d: plural(dias) })],
    vencida: [t('Vencida hace {d}', { d: plural(dias) }), t('La revisión de {q} venció el {f}. Circular así tiene multa e inmovilización: ven hoy mismo.', { q: placa.length >= 5 ? quien : t('tu vehículo'), f: fechaLarga(r.fecha) })],
    'falta-ultima': [t('Te toca cada año'), t('{q} ya pasó su primera revisión ({f}). Pon la fecha de la última para saber cuándo vence.', { q: quien, f: fechaLarga(r.fecha) })],
  }[r.estado];
  caja.innerHTML = `
    <p class="resultado-fecha${r.estado === 'vencida' ? ' vencida' : ''}">${esc(textos[0])}</p>
    <p class="resultado-estado">${esc(textos[1])}</p>
    <p class="resultado-datos">
      ${precio ? `<span>${t('Valor')}: <strong>${pesos(precio.valor)}</strong></span>` : ''}
      ${sede ? `<span>${t(ubicacion ? 'CDA más cercano' : 'CDA sugerido')}: <strong>${esc(sede.nombre)}</strong>${sede.km != null && isFinite(sede.km) ? ` (${kms(sede.km)} km)` : ''}</span>` : ''}
    </p>
    <button type="button" class="boton boton-naranja" id="btn-agendar-placa"><span>${esc(placa.length >= 5 ? t('Agendar para {q}', { q: quien }) : t('Agendar mi revisión'))}</span></button>`;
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

// Cada servicio se agenda en su tipo de lugar: examen médico → centro médico, curso → escuela, lo demás → CDA.
const conCercania = (lista) => (ubicacion ? lista.map((x) => ({ ...x, km: distanciaKm(ubicacion, x) })).sort((a, b) => a.km - b.km) : lista);
function ajustarAgenda() {
  const servicio = $('#ag-servicio').value;
  const tipo = servicio === 'crc' ? 'centros' : servicio === 'curso' ? 'escuelas' : 'sedes';
  $('#ag-vehiculo').hidden = tipo !== 'sedes';
  $('#ag-licencia-caja').hidden = tipo !== 'escuelas';
  $('#ag-sede-titulo').textContent = t({ sedes: 'CDA', centros: 'Centro médico', escuelas: 'Escuela' }[tipo]);
  const actual = $('#ag-sede').value;
  const lugares = tipo === 'sedes' ? sedesOrdenadas($('#ag-categoria').value) : conCercania(sitio[tipo] || []);
  const extra = (l) => (tipo === 'sedes' ? l.zona : tipo === 'centros' ? valoresCentro(l) : l.categorias?.join(', '));
  $('#ag-sede').innerHTML = lugares.map((l) => `<option value="${l.id}">${esc(l.nombre)}${extra(l) ? ` · ${esc(t(extra(l)))}` : ''}</option>`).join('');
  if (lugares.some((l) => l.id === actual)) $('#ag-sede').value = actual;
}

function elegirEnAgenda({ servicio, categoria, placa, sedeId }) {
  if (servicio) $('#ag-servicio').value = servicio;
  if (categoria) $('#ag-categoria').value = categoria;
  if (placa) $('#ag-placa').value = placa;
  ajustarAgenda();
  if (sedeId) {
    const s = sitio.sedes.find((x) => x.id === sedeId);
    if (s && !['tecnomecanica', 'soat'].includes($('#ag-servicio').value)) { $('#ag-servicio').value = 'tecnomecanica'; ajustarAgenda(); }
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
  boton.firstElementChild.textContent = t('Enviando…');
  try {
    const r = await fetch('/api/solicitudes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'No se pudo enviar.');
    const c = sitio.config;
    const sede = sitio.sedes.find((s) => s.id === datos.sedeId);
    const mensaje = `Hola ${c.nombre}, acabo de pedir una cita. Código ${j.codigo}${datos.placa ? `, placa ${datos.placa.toUpperCase()}` : ''}, sede ${sede?.nombre}.`;
    const ok = $('#ag-ok');
    ok.innerHTML = `<p>Recibimos tu solicitud. Tu código es</p><strong>${esc(j.codigo)}</strong>
      <p>${t('Te escribimos por WhatsApp para confirmar la hora.')}</p>${j.enlacePago ? `<p>${t('Ya puedes pagar con el botón de abajo.')}</p>` : ''}
      ${j.enlacePago ? `<a class="boton boton-negro" href="${esc(j.enlacePago)}" target="_blank" rel="noopener">Pagar ahora</a>` : ''}
      ${c.whatsapp ? `<a href="https://wa.me/${c.whatsapp}?text=${encodeURIComponent(mensaje)}" target="_blank" rel="noopener">Avisar por WhatsApp</a>` : ''}`;
    ok.hidden = false;
    ok.focus();
    formAg.reset();
    ajustarAgenda();
  } catch (err) {
    $('#ag-error').textContent = t(err.message);
  } finally {
    boton.disabled = false;
    boton.firstElementChild.textContent = t('Enviar solicitud');
  }
});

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
