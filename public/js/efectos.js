// Efectos de la página: tema claro/oscuro, menú del celular, cabecera, luz del cursor, botones con imán,
// tarjetas que se inclinan y animaciones con GSAP que se repiten al bajar y al subir.
// Nada depende de que una animación termine: si GSAP no carga, todo se ve y funciona igual.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mouse = matchMedia('(pointer: fine)').matches;
const hayGsap = Boolean(gsap && ScrollTrigger) && !reducido;

// ---------- Tema ----------
function tema() {
  const b = $('#tema-boton');
  const pintar = () => {
    const oscuro = document.documentElement.dataset.tema === 'oscuro';
    b.setAttribute('aria-label', oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    $('meta[name=theme-color]').content = oscuro ? '#0c0c0d' : '#f6f5f3';
  };
  b.addEventListener('click', () => {
    const nuevo = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
    document.documentElement.dataset.tema = nuevo;
    localStorage.setItem('tema', nuevo);
    pintar();
  });
  pintar();
}

// ---------- Menú del celular y cabecera que se esconde al bajar ----------
function cabecera() {
  const c = $('#cabecera');
  const menu = $('#menu');
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'menu-boton';
  boton.setAttribute('aria-expanded', 'false');
  boton.setAttribute('aria-controls', 'menu');
  boton.innerHTML = '<span class="oculto">Menú</span><span class="menu-rayas" aria-hidden="true"></span>';
  $('.cabecera-acciones').prepend(boton);
  const abrir = (si) => {
    c.classList.toggle('abierta', si);
    boton.setAttribute('aria-expanded', String(si));
  };
  boton.addEventListener('click', () => abrir(!c.classList.contains('abierta')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) abrir(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') abrir(false); });

  let ultimo = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    c.classList.toggle('solida', y > 20);
    c.classList.toggle('escondida', y > ultimo && y > 500 && !c.classList.contains('abierta'));
    ultimo = y;
  }, { passive: true });
}

// ---------- Luz suave que sigue al mouse ----------
function luzCursor() {
  const luz = $('#luz-cursor');
  if (!mouse || reducido || !gsap) return;
  const x = gsap.quickTo(luz, 'x', { duration: 0.6, ease: 'power3' });
  const y = gsap.quickTo(luz, 'y', { duration: 0.6, ease: 'power3' });
  addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    luz.classList.add('visible');
    x(ev.clientX); y(ev.clientY);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => luz.classList.remove('visible'));
}

// ---------- Botones con imán y onda al tocar ----------
function botones() {
  if (!reducido) {
    document.addEventListener('pointerdown', (ev) => {
      const b = ev.target.closest('.boton');
      if (!b || b.disabled) return;
      const r = b.getBoundingClientRect();
      const tam = Math.max(r.width, r.height) * 2;
      const onda = document.createElement('span');
      onda.className = 'onda';
      Object.assign(onda.style, { width: `${tam}px`, height: `${tam}px`, left: `${ev.clientX - r.left - tam / 2}px`, top: `${ev.clientY - r.top - tam / 2}px` });
      b.append(onda);
      setTimeout(() => onda.remove(), 650);
    });
  }
  if (!mouse || reducido || !gsap) return;
  // Delegado: sirve también para los botones que se pintan después (carrusel, resultados).
  let actual = null;
  const soltar = (b) => gsap.to(b, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.6)' });
  document.addEventListener('pointermove', (ev) => {
    const b = ev.target.closest?.('.iman');
    if (actual && actual !== b) { soltar(actual); actual = null; }
    if (!b) return;
    actual = b;
    const r = b.getBoundingClientRect();
    gsap.to(b, { x: (ev.clientX - r.left - r.width / 2) * 0.15, y: (ev.clientY - r.top - r.height / 2) * 0.25, duration: 0.35, ease: 'power3.out' });
  }, { passive: true });
}

// ---------- Tarjetas que se inclinan con luz interior ----------
function inclinar() {
  if (!mouse || reducido || !gsap) return;
  let actual = null;
  const soltar = (t) => gsap.to(t, { rotateX: 0, rotateY: 0, duration: 0.9, ease: 'elastic.out(1, 0.5)' });
  document.addEventListener('pointermove', (ev) => {
    const t = ev.target.closest?.('[data-inclinar]');
    if (actual && actual !== t) { soltar(actual); actual = null; }
    if (!t) return;
    actual = t;
    const r = t.getBoundingClientRect();
    const px = (ev.clientX - r.left) / r.width;
    const py = (ev.clientY - r.top) / r.height;
    t.style.setProperty('--lx', `${px * 100}%`);
    t.style.setProperty('--ly', `${py * 100}%`);
    gsap.to(t, { rotateY: (px - 0.5) * 8, rotateX: (0.5 - py) * 8, transformPerspective: 900, duration: 0.5, ease: 'power3.out' });
  }, { passive: true });
}

// ---------- Animaciones con GSAP ----------
function partirPalabras(h) {
  if (h.dataset.partido) return;
  h.dataset.partido = '1';
  const texto = h.textContent.trim().replace(/\s+/g, ' ');
  h.setAttribute('aria-label', texto);
  // Conserva los <span> con id (ej. el número de sedes) como una palabra.
  const partes = [];
  for (const nodo of h.childNodes) {
    if (nodo.nodeType === 1) partes.push(nodo.outerHTML);
    else partes.push(...nodo.textContent.split(/\s+/).filter(Boolean));
  }
  h.innerHTML = partes.map((p) => `<span class="mascara" aria-hidden="true"><span class="palabra-sube">${p}</span></span>`).join(' ');
}

function animaciones() {
  if (!hayGsap) return;
  gsap.registerPlugin(ScrollTrigger);

  // La cinta se inclina con la velocidad del scroll
  const inclinarCinta = gsap.quickTo('.cinta-pista span', 'skewX', { duration: 0.5, ease: 'power3.out' });
  ScrollTrigger.create({ onUpdate: (s) => inclinarCinta(gsap.utils.clamp(-12, 12, s.getVelocity() / -150)) });

  // Títulos: cada palabra entra desde su máscara; al bajar suben desde abajo, al subir bajan desde arriba.
  for (const h of $$('.sec-titulo h2, .precio-izq h2, .crc-texto h2, .agendar-texto h2')) {
    partirPalabras(h);
    const palabras = h.querySelectorAll('.palabra-sube');
    gsap.set(palabras, { yPercent: 115 });
    ScrollTrigger.create({
      trigger: h, start: 'top 92%', end: 'bottom 6%',
      onEnter: () => gsap.fromTo(palabras, { yPercent: 115, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 0.9, ease: 'expo.out', stagger: 0.045, overwrite: true }),
      onEnterBack: () => gsap.fromTo(palabras, { yPercent: -115, rotate: -4 }, { yPercent: 0, rotate: 0, duration: 0.9, ease: 'expo.out', stagger: { each: 0.045, from: 'end' }, overwrite: true }),
      onLeave: () => gsap.to(palabras, { yPercent: -115, duration: 0.4, ease: 'power2.in', stagger: 0.02, overwrite: true }),
      onLeaveBack: () => gsap.to(palabras, { yPercent: 115, duration: 0.4, ease: 'power2.in', stagger: { each: 0.02, from: 'end' }, overwrite: true }),
    });
  }
  revelar('.sec-titulo p, .crc-texto > p, .agendar-texto > p', { y: 24, retraso: 0.12 });
  revelar('.consulta-caja, .precio-caja, .carrusel, .crc-mapa-caja, .agendar-caja, .pasos-caja', { y: 70, escala: 0.96 });
  revelar('.servicio', { y: 50, giro: 10, cascada: true });
  revelar('.paso, .llevar', { y: 50, giro: 10, cascada: true });
  revelar('.faq-lista details', { y: 30, cascada: true });
  revelar('.crc-incluye li, .precio-lista li', { y: 20, cascada: true });
  revelar('.pie-marca, .pie-fila', { y: 40 });
  cascadaSedes();

  // Cuando la página cambia de alto (filtros, resultados, fuentes), se recalculan las posiciones;
  // si no, lo de abajo se queda esperando y no aparece.
  let alto = 0;
  let espera;
  new ResizeObserver(() => {
    const h = document.documentElement.scrollHeight;
    if (Math.abs(h - alto) < 2) return;
    alto = h;
    clearTimeout(espera);
    espera = setTimeout(() => ScrollTrigger.refresh(), 150);
  }).observe(document.body);
}

// Aparición según la dirección del scroll: al bajar los elementos suben desde abajo; al volver a subir,
// los que estaban arriba bajan desde arriba. Al salir de la pantalla se desvanecen hacia el lado por donde salen.
// Solo transform y opacidad (no recalcula la página). En lotes, las tarjetas entran en cascada.
function revelar(selector, { y = 40, escala = 1, giro = 0, retraso = 0, cascada = false } = {}) {
  ScrollTrigger.getAll().filter((t) => t.vars.id === selector).forEach((t) => t.kill());
  const items = $$(selector);
  if (!items.length) return;
  const fuera = (dir) => ({ opacity: 0, y: y * dir, scale: escala, rotateX: giro * dir, transformPerspective: 900 });
  gsap.set(items, fuera(1));
  const entrar = (lote, dir) => gsap.fromTo(lote, fuera(dir), {
    opacity: 1, y: 0, scale: 1, rotateX: 0, duration: 0.95, ease: 'expo.out', delay: retraso,
    stagger: cascada ? { each: 0.08, from: dir > 0 ? 'start' : 'end' } : 0, overwrite: true,
  });
  const salir = (lote, dir) => gsap.to(lote, { ...fuera(dir), duration: 0.45, ease: 'power2.in', overwrite: true });
  ScrollTrigger.batch(items, {
    id: selector, start: 'top 94%', end: 'bottom 4%',
    onEnter: (l) => entrar(l, 1), onEnterBack: (l) => entrar(l, -1),
    onLeave: (l) => salir(l, -1), onLeaveBack: (l) => salir(l, 1),
  });
}
function cascadaSedes() {
  revelar('.sede', { y: 50, giro: 10, cascada: true });
  ScrollTrigger.refresh();
}

// Barra de progreso de lectura arriba de la página.
function progreso() {
  const barra = document.createElement('div');
  barra.className = 'progreso';
  barra.setAttribute('aria-hidden', 'true');
  document.body.append(barra);
  let pendiente = false;
  addEventListener('scroll', () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - innerHeight;
      barra.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
      pendiente = false;
    });
  }, { passive: true });
}

// Los botones principales llevan una flecha que avanza al pasar el mouse.
function flechas() {
  for (const b of $$('.boton-naranja.boton-grande, .heroe-acciones .boton, .boton-negro')) {
    if (b.querySelector('.boton-flecha')) continue;
    b.insertAdjacentHTML('beforeend', '<svg class="boton-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>');
  }
}

// ---------- Arranque ----------
tema();
progreso();
flechas();
cabecera();
luzCursor();
botones();
inclinar();
// La portada: el nombre sube línea por línea (CSS, una sola vez).
requestAnimationFrame(() => document.body.classList.add('listo'));
// Las animaciones esperan a que sitio.js haya pintado servicios, sedes, etc.
const arrancar = () => { animaciones(); };
if (document.querySelector('#lista-servicios .servicio')) arrancar();
else document.addEventListener('sitio-listo', arrancar, { once: true });
document.addEventListener('sedes-pintadas', () => { if (hayGsap && ScrollTrigger.getAll().length) cascadaSedes(); });
