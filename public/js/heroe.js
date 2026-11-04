// Portada: carrusel «Qué revisamos» sobre una foto real del carro.
// En cada diapositiva la «cámara» se acerca a la parte que se revisa (zoom con transform, sin costo de pintura),
// aparece su punto con la etiqueta y pasa una línea de escaneo.
// Avanza solo cada 5 s; se pausa con el mouse encima, al enfocar algo, fuera de pantalla o con la pestaña oculta.
import { t } from './idioma.js';

const DIAPOS = [
  { parte: 'intro', et: 'Revisión técnico-mecánica', titulo: 'Tu tecnomecánica sin filas', sub: null, corto: 'Todo' },
  { parte: 'frenos', et: 'Qué revisamos', titulo: 'Frenos', sub: 'Medimos la eficacia y el equilibrio del frenado en cada eje.' },
  { parte: 'suspension', et: 'Qué revisamos', titulo: 'Suspensión', sub: 'Comprobamos que los amortiguadores mantengan estable tu vehículo.' },
  { parte: 'llantas', et: 'Qué revisamos', titulo: 'Llantas', sub: 'Revisamos el labrado y el estado de cada llanta.' },
  { parte: 'luces', et: 'Qué revisamos', titulo: 'Luces', sub: 'Verificamos la intensidad y la alineación de las luces.' },
  { parte: 'direccion', et: 'Qué revisamos', titulo: 'Dirección', sub: 'Detectamos holguras en la dirección y revisamos la alineación.' },
  { parte: 'emisiones', et: 'Qué revisamos', titulo: 'Emisiones', sub: 'Medimos los gases del escape con el analizador.' },
];
const ESPERA = 5000;
const ZOOM = 2.1;

export function iniciarHeroe(textoIntro) {
  const heroe = document.getElementById('inicio');
  const escena = document.getElementById('escena');
  const zoom = document.getElementById('foto-zoom');
  const et = document.getElementById('heroe-et');
  const titulo = document.getElementById('heroe-titulo');
  const sub = document.getElementById('heroe-sub');
  const partes = document.getElementById('heroe-partes');
  const puntos = [...escena.querySelectorAll('.punto-parte')];
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actual = 0;
  let reloj;
  let visible = true;
  const pausas = new Set();

  partes.innerHTML = DIAPOS.map((d, i) => `<button type="button" role="tab" aria-selected="${i === 0}">${t(d.corto || d.titulo)}<i aria-hidden="true"></i></button>`).join('');
  const pestanas = [...partes.children];
  heroe.style.setProperty('--espera', `${ESPERA}ms`);

  // Acerca la foto al punto de la parte, sin dejar ver los bordes.
  const enfocar = (parte) => {
    const p = puntos.find((x) => x.dataset.parte === parte);
    if (!p) { zoom.style.setProperty('--s', 1); zoom.style.setProperty('--tx', '0%'); zoom.style.setProperty('--ty', '0%'); return; }
    // Punto de enfoque: el propio (data-fx/data-fy) si la parte es larga, si no el del punto.
    const x = parseFloat(p.dataset.fx ?? p.style.getPropertyValue('--x'));
    const y = parseFloat(p.dataset.fy ?? p.style.getPropertyValue('--y'));
    const z = parseFloat(p.dataset.zoom) || ZOOM;
    const limite = 50 - 50 / z;
    const lim = (v) => Math.max(-limite, Math.min(limite, v));
    zoom.style.setProperty('--s', z);
    zoom.style.setProperty('--tx', `${lim(50 - x)}%`);
    zoom.style.setProperty('--ty', `${lim(50 - y)}%`);
  };

  const pintar = (i) => {
    const d = DIAPOS[i];
    escena.dataset.parte = d.parte;
    for (const p of puntos) p.classList.toggle('activa', p.dataset.parte === d.parte);
    enfocar(d.parte);
    et.textContent = t(d.et);
    titulo.textContent = t(d.titulo);
    sub.textContent = d.sub ? t(d.sub) : textoIntro;
    pestanas.forEach((b, k) => {
      b.setAttribute('aria-selected', String(k === i));
      const barra = b.querySelector('i');
      barra.style.animation = 'none'; void barra.offsetWidth; barra.style.animation = '';
    });
    // La pestaña activa siempre a la vista (en el celular la fila se desliza).
    const b = pestanas[i];
    partes.scrollTo({ left: b.offsetLeft - partes.clientWidth / 2 + b.clientWidth / 2, behavior: reducido ? 'auto' : 'smooth' });
    // Escaneo al llegar a una parte
    escena.classList.remove('escaneando');
    if (d.parte !== 'intro') { void escena.offsetWidth; escena.classList.add('escaneando'); }
  };
  const ir = (i) => {
    actual = (i + DIAPOS.length) % DIAPOS.length;
    if (reducido) pintar(actual);
    else {
      heroe.classList.add('cambiando');
      setTimeout(() => { pintar(actual); heroe.classList.remove('cambiando'); }, 240);
    }
    programar();
  };
  const programar = () => {
    clearTimeout(reloj);
    const quieto = pausas.size > 0 || !visible || document.hidden || reducido;
    heroe.classList.toggle('pausado', quieto);
    if (!quieto) reloj = setTimeout(() => ir(actual + 1), ESPERA);
  };
  const pausar = (motivo, si) => { if (si) pausas.add(motivo); else pausas.delete(motivo); programar(); };

  document.getElementById('heroe-ant').onclick = () => ir(actual - 1);
  document.getElementById('heroe-sig').onclick = () => ir(actual + 1);
  pestanas.forEach((b, i) => { b.onclick = () => ir(i); });
  // Tocar un punto del carro lleva a esa parte.
  for (const p of puntos) p.addEventListener('click', () => ir(DIAPOS.findIndex((d) => d.parte === p.dataset.parte)));
  escena.addEventListener('mouseenter', () => pausar('mouse', true));
  escena.addEventListener('mouseleave', () => pausar('mouse', false));
  heroe.addEventListener('focusin', (e) => { if (e.target.closest('.heroe-nav, .escena')) pausar('foco', true); });
  heroe.addEventListener('focusout', () => pausar('foco', false));
  heroe.addEventListener('keydown', (e) => {
    if (!e.target.closest('.heroe-nav')) return;
    if (e.key === 'ArrowRight') ir(actual + 1);
    if (e.key === 'ArrowLeft') ir(actual - 1);
  });
  // Deslizar con el dedo sobre la foto
  let x0 = null;
  escena.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; pausar('dedo', true); }, { passive: true });
  escena.addEventListener('touchend', (e) => {
    if (x0 != null) {
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) ir(actual + (dx < 0 ? 1 : -1));
    }
    x0 = null;
    setTimeout(() => pausar('dedo', false), 2500);
  }, { passive: true });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    heroe.classList.toggle('en-vista', visible);
    programar();
  }, { threshold: 0.2 }).observe(heroe);
  document.addEventListener('visibilitychange', programar);

  pintar(0);
  programar();
}
