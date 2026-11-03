// Portada: carrusel «Qué revisamos». El carro dibujado resalta una parte por diapositiva.
// Avanza solo cada 5 s; se pausa con el mouse encima, al enfocar algo adentro, fuera de pantalla
// o con la pestaña oculta. Las animaciones del dibujo solo corren mientras la portada se ve (.en-vista).
import { t } from './idioma.js';

const DIAPOS = [
  { parte: 'intro', et: 'Revisión técnico-mecánica', titulo: 'Tu tecnomecánica sin filas', sub: null },
  { parte: 'frenos', et: 'Qué revisamos', titulo: 'Frenos', sub: 'Medimos la eficacia y el equilibrio del frenado en cada eje.' },
  { parte: 'suspension', et: 'Qué revisamos', titulo: 'Suspensión', sub: 'Comprobamos que los amortiguadores mantengan estable tu vehículo.' },
  { parte: 'llantas', et: 'Qué revisamos', titulo: 'Llantas', sub: 'Revisamos el labrado y el estado de cada llanta.' },
  { parte: 'luces', et: 'Qué revisamos', titulo: 'Luces', sub: 'Verificamos la intensidad y la alineación de las luces.' },
  { parte: 'direccion', et: 'Qué revisamos', titulo: 'Dirección', sub: 'Detectamos holguras en la dirección y revisamos la alineación.' },
  { parte: 'emisiones', et: 'Qué revisamos', titulo: 'Emisiones', sub: 'Medimos los gases del escape con el analizador.' },
];
const ESPERA = 5000;

export function iniciarHeroe(textoIntro) {
  const heroe = document.getElementById('inicio');
  const escena = document.getElementById('escena');
  const cabeza = heroe.querySelector('.heroe-cabeza');
  const et = document.getElementById('heroe-et');
  const titulo = document.getElementById('heroe-titulo');
  const sub = document.getElementById('heroe-sub');
  const puntos = document.getElementById('heroe-puntos');
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actual = 0;
  let reloj;
  let visible = true;
  const pausas = new Set();

  puntos.innerHTML = DIAPOS.map((d, i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-label="${t(d.titulo)}"><i aria-hidden="true"></i></button>`).join('');
  const botones = [...puntos.children];
  heroe.style.setProperty('--espera', `${ESPERA}ms`);

  const pintar = (i) => {
    const d = DIAPOS[i];
    escena.dataset.parte = d.parte;
    for (const p of escena.querySelectorAll('.p')) p.classList.toggle('activa', p.classList.contains(`p-${d.parte}`));
    et.textContent = t(d.et);
    titulo.textContent = t(d.titulo);
    sub.textContent = d.sub ? t(d.sub) : textoIntro;
    botones.forEach((b, k) => {
      b.setAttribute('aria-selected', String(k === i));
      const barra = b.firstElementChild;
      barra.style.animation = 'none'; void barra.offsetWidth; barra.style.animation = '';
    });
  };
  const ir = (i) => {
    actual = (i + DIAPOS.length) % DIAPOS.length;
    if (reducido) pintar(actual);
    else {
      // El texto se desvanece, cambia y vuelve; el dibujo cambia con sus propias transiciones.
      cabeza.classList.add('cambiando');
      setTimeout(() => { pintar(actual); cabeza.classList.remove('cambiando'); }, 260);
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
  botones.forEach((b, i) => { b.onclick = () => ir(i); });
  escena.addEventListener('mouseenter', () => pausar('mouse', true));
  escena.addEventListener('mouseleave', () => pausar('mouse', false));
  heroe.addEventListener('focusin', (e) => { if (e.target.closest('.heroe-nav')) pausar('foco', true); });
  heroe.addEventListener('focusout', () => pausar('foco', false));
  heroe.addEventListener('keydown', (e) => {
    if (!e.target.closest('.heroe-nav')) return;
    if (e.key === 'ArrowRight') ir(actual + 1);
    if (e.key === 'ArrowLeft') ir(actual - 1);
  });
  // Deslizar con el dedo sobre el carro
  let x0 = null;
  escena.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  escena.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) ir(actual + (dx < 0 ? 1 : -1));
    x0 = null;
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
