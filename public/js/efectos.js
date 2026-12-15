// Efectos de la página: tema claro/oscuro, menú del celular, cabecera, luz del cursor, botones con imán,
// tarjetas que se inclinan y apariciones al hacer scroll (CSS) que se repiten al bajar y al subir.
// GSAP solo se usa para el imán de los botones y la inclinación de tarjetas (con el mouse).
// Nada depende de que una animación termine: si algo no carga, todo se ve y funciona igual.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// GSAP solo se descarga en equipos con mouse (en celulares no hace falta y ocupa el procesador).
let gsap = window.gsap;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mouse = matchMedia('(pointer: fine)').matches;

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
}

// Botones con imán (solo con mouse).
function iman() {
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

// ---------- Apariciones al hacer scroll (transiciones CSS + IntersectionObserver) ----------
// Más livianas que animar con GSAP en cada cuadro: el navegador mueve las capas por su cuenta.
// Al bajar los elementos suben desde abajo; al volver a subir, los que salieron por arriba bajan desde arriba.
function partirPalabras(h) {
  if (h.dataset.partido) return;
  h.dataset.partido = '1';
  h.setAttribute('aria-label', h.textContent.trim().replace(/\s+/g, ' '));
  // Conserva los <span> con id (ej. el número de sedes) como una palabra.
  const partes = [];
  for (const nodo of h.childNodes) {
    if (nodo.nodeType === 1) partes.push(nodo.outerHTML);
    else partes.push(...nodo.textContent.split(/\s+/).filter(Boolean));
  }
  h.innerHTML = partes.map((p, i) => `<span class="mascara" aria-hidden="true"><span class="palabra-sube" style="--i:${i}">${p}</span></span>`).join(' ');
}

let observador;
function vigilar(elementos) {
  for (const el of elementos) {
    if (el.classList.contains('rv')) continue;
    el.classList.add('rv');
    observador.observe(el);
  }
}

// selector → { y: distancia en px, cascada: retraso escalonado entre hermanos }
function revelar(selector, { y = 40, cascada = false } = {}) {
  const items = $$(selector);
  items.forEach((el, i) => {
    el.style.setProperty('--rv-y', `${y}px`);
    if (cascada) el.style.setProperty('--rv-d', `${(i % 6) * 70}ms`);
  });
  vigilar(items);
}

function animaciones() {
  if (reducido || !('IntersectionObserver' in window)) return;
  observador = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (e.isIntersecting) {
        e.target.classList.remove('desde-arriba');
        e.target.classList.add('visto');
      } else {
        // Salió por arriba (se bajó la página) o por abajo (se subió).
        e.target.classList.toggle('desde-arriba', e.boundingClientRect.top < 0);
        e.target.classList.remove('visto');
      }
    }
  }, { rootMargin: '0px 0px -6% 0px' });

  for (const h of $$('.sec-titulo h2, .precio-izq h2, .crc-texto h2, .agendar-texto h2')) {
    partirPalabras(h);
    h.classList.add('rv-titulo');
  }
  vigilar($$('.rv-titulo'));
  revelar('.sec-titulo p, .crc-texto > p, .agendar-texto > p', { y: 24 });
  revelar('.consulta-caja, .precio-caja, .carrusel, .crc-mapa-caja, .agendar-caja, .pasos-caja', { y: 60 });
  revelar('.servicio', { y: 50, cascada: true });
  revelar('.paso, .llevar', { y: 50, cascada: true });
  revelar('.faq-lista details', { y: 30, cascada: true });
  revelar('.crc-incluye li, .precio-lista li', { y: 20, cascada: true });
  revelar('.pie-marca, .pie-fila', { y: 40 });
  revelar('.sede', { y: 50, cascada: true });
  revelar('.escuela', { y: 50, cascada: true });
  revelar('.crc-fotos figure', { y: 30, cascada: true });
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

// Isla de WhatsApp: aparece al bajar un poco, con un pequeño saludo la primera vez; se esconde en el pie de página.
function isla() {
  const el = document.getElementById('wa-flotante');
  if (!el) return;
  const pie = document.querySelector('.pie');
  let saludo = false, pendiente = false;
  const revisar = () => {
    pendiente = false;
    const enPie = pie && pie.getBoundingClientRect().top < innerHeight - 40;
    const mostrar = scrollY > 320 && !enPie;
    el.classList.toggle('visible', mostrar);
    if (mostrar && !saludo) { saludo = true; setTimeout(() => el.classList.add('saludo'), 700); }
  };
  addEventListener('scroll', () => { if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); } }, { passive: true });
  revisar();
}

// La cinta de servicios se detiene cuando no está en pantalla (no gasta procesador ni batería).
function cintaQuieta() {
  const c = document.querySelector('.cinta');
  if (!c || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([e]) => c.classList.toggle('quieta', !e.isIntersecting)).observe(c);
}

// ---------- Arranque ----------
tema();
progreso();
cintaQuieta();
flechas();
isla();
cabecera();
botones();
if (mouse && !reducido) {
  const cargar = () => {
    const s = document.createElement('script');
    s.src = '/vendor/gsap/gsap.min.js';
    s.onload = () => { gsap = window.gsap; iman(); inclinar(); };
    document.head.append(s);
  };
  // Después de pintar la página, cuando el navegador esté libre.
  if ('requestIdleCallback' in window) requestIdleCallback(cargar, { timeout: 2500 });
  else setTimeout(cargar, 1200);
}
// La portada: el nombre sube línea por línea (CSS, una sola vez).
requestAnimationFrame(() => document.body.classList.add('listo'));
// Las animaciones esperan a que sitio.js haya pintado servicios, sedes, etc.
const arrancar = () => { animaciones(); };
if (document.querySelector('#lista-servicios .servicio')) arrancar();
else document.addEventListener('sitio-listo', arrancar, { once: true });
// Las sedes se vuelven a pintar al filtrar u ordenar: las nuevas tarjetas también aparecen.
document.addEventListener('sedes-pintadas', () => { if (observador) revelar('.sede', { y: 50, cascada: true }); });
document.addEventListener('escuelas-pintadas', () => { if (observador) revelar('.escuela', { y: 50, cascada: true }); });
