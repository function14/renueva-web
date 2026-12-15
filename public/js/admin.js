// Panel: «Negocio» (inicio, citas, clientes, cotizaciones, chats) para administradores y asesores;
// «Página web» y «Configuración» solo para administradores.
import { iniciarBot } from './admin-bot.js';
import { vistaInicio, vistaCitas, vistaClientes, vistaCotizaciones, vistaUsuarios, vistaSeguridad } from './panel-crm.js';
import { SECCIONES, COLORES, aplicarColores } from './textos-base.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const CATS = { moto: 'Moto', liviano: 'Carro', pesado: 'Pesado' };
const PAGOS = { enLinea: 'Pago en línea', sistecredito: 'Sistecrédito', addi: 'Addi', enSede: 'En el centro' };
// Tipos de precio: vehículos (tecnomecánica) y examen médico (sencillo o combo).
const TIPOS_PRECIO = { ...CATS, sencillo: 'Sencillo', combo: 'Combo' };

let datos;          // contenido de la página (solo administradores)
let base;           // usuario conectado y nombres de servicios y sedes
let pestana = 'inicio';
let extra = null;   // detalle abierto dentro de una pestaña (un cliente, una cotización…)
const contenido = $('#contenido');

async function api(ruta, opciones = {}) {
  const r = await fetch(`/api${ruta}`, {
    ...opciones,
    headers: { 'Content-Type': 'application/json' },
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
  });
  if (r.status === 401) { location.replace('/ingresar?vencida=1'); throw new Error('Tu sesión venció.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'No se pudo guardar.'), { bloqueado: r.status === 423 });
  return j;
}

let temporizador;
function avisar(texto, mal = false) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.toggle('mal', mal);
  a.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { a.hidden = true; }, 3200);
}

// Envía un formulario con el botón bloqueado y avisa el resultado.
async function guardarCon(form, accion, mensaje = 'Cambios guardados. Ya se ven en la página.') {
  const boton = form.querySelector('button[type=submit]');
  if (boton) boton.disabled = true;
  try {
    await accion();
    avisar(mensaje);
    await recargar();
  } catch (err) {
    avisar(err.message, true);
  } finally {
    if (boton) boton.disabled = false;
  }
}

async function recargar() {
  base = await api('/crm/base');
  if (base.yo.rol === 'admin') datos = await api('/admin/todo');
  // El panel usa el mismo color principal que la página.
  if (datos) aplicarColores(datos.config.colores);
  document.body.dataset.rol = base.yo.rol;
  $('#yo').innerHTML = `<strong>${esc(base.yo.nombre)}</strong>${base.yo.rol === 'admin' ? 'Administrador' : 'Asesor'}`;
  await contadores();
  pintar();
}

// Pastilla «WhatsApp conectado / desconectado» del menú (como en CENFIA).
function pildoraWa(estado) {
  const p = $('#est-wa');
  p.hidden = estado === null;
  const ok = estado === 'conectado';
  p.className = `pildora-wa ${ok ? 'ok' : 'mal'}`;
  p.innerHTML = `<span class="punto-vivo"></span>WhatsApp ${ok ? 'conectado' : 'desconectado'}`;
}
addEventListener('wa-estado', (e) => pildoraWa(e.detail));

// Burbujas del menú: citas nuevas y mensajes sin leer.
async function contadores() {
  try {
    const r = await api('/crm/resumen');
    const poner = (id, n) => { $(id).textContent = n; $(id).hidden = !n; };
    poner('#cuenta-nuevas', r.citasNuevas);
    poner('#cuenta-chats', r.chatsSinLeer);
  } catch { /* se intenta de nuevo en el próximo ciclo */ }
  try {
    const w = await api('/admin/bot/whatsapp/resumen');
    pildoraWa(['qr', 'externo'].includes(w.modo) && w.estado ? w.estado : null);
  } catch { /* sin conexión */ }
}
setInterval(() => { if (!document.hidden) contadores(); }, 30000);
$('#est-wa')?.addEventListener('click', () => { if (base?.yo?.rol === 'admin') document.querySelector('[data-tab="bot"]')?.click(); });

// Cambia de pestaña (o abre un detalle dentro de ella).
function ir(tab, detalle = null) {
  if (pestana === 'usuarios' && tab !== 'usuarios') api('/sesion/bloquear', { method: 'POST' }).catch(() => {});
  pestana = tab;
  extra = detalle;
  for (const o of $$('[data-tab]')) { if (o.dataset.tab === tab) o.setAttribute('aria-current', 'page'); else o.removeAttribute('aria-current'); }
  pintar();
  contenido.focus({ preventScroll: true });
  scrollTo(0, 0);
}

// Al cerrar o recargar la pestaña, la sesión queda a 20 segundos de vencer (si se recargó, revive al instante).
addEventListener('pagehide', () => navigator.sendBeacon?.('/api/sesion/pestana-cerrada'));

for (const b of $$('[data-tab]')) b.addEventListener('click', () => ir(b.dataset.tab));

$('#btn-salir').addEventListener('click', async () => {
  await fetch('/api/sesion/salir', { method: 'POST' });
  location.replace('/ingresar');
});

function pintar() {
  contenido.dataset.vista = pestana;
  // Vistas que piden sus propios datos al servidor
  const ASINCRONAS = { inicio: vistaInicio, citas: vistaCitas, clientes: vistaClientes, cotizaciones: vistaCotizaciones, usuarios: vistaUsuarios, seguridad: vistaSeguridad };
  if (ASINCRONAS[pestana] || pestana === 'chats' || pestana === 'bot') {
    contenido.innerHTML = '<p class="cargando">Cargando…</p>';
    const ctx = { contenido, api, avisar, esc, base, ir, extra, alCambiar: contadores };
    const vista = pestana === 'chats' ? () => iniciarBot(contenido, { api, avisar, esc }, { soloChats: true, botCloud: base.botCloud, abrir: extra?.abrir, alLeer: contadores, irA: ir })
      : pestana === 'bot' ? () => iniciarBot(contenido, { api, avisar, esc }, { irA: ir })
      : () => ASINCRONAS[pestana](ctx);
    vista().catch((err) => { contenido.innerHTML = `<p class="vacio">${esc(err.message)}</p>`; });
    return;
  }
  const vistas = { textos, secciones, colores, servicios, sedes, centros, escuelas, pagos, preguntas, cuenta };
  // Los <details> abiertos se conservan al volver a pintar después de guardar.
  const abiertos = $$('details[open]', contenido).map((d) => d.dataset.id);
  contenido.innerHTML = vistas[pestana]();
  for (const id of abiertos) { const d = $(`details[data-id="${id}"]`, contenido); if (d) d.open = true; }
  conectar[pestana]?.();
}

const ANCLA = { textos: '#inicio', secciones: '', colores: '', servicios: '#servicios', sedes: '#sedes', centros: '#crc', escuelas: '#escuelas', pagos: '#pagos', preguntas: '#preguntas' };
const verEnPagina = (ancla = '') => `<a class="boton boton-claro ver-en-pagina" href="/${ancla}">Ver en la página ↗</a>`;
const cabeza = (titulo, texto, extra = '') => `<div class="cabeza"><div><h1>${titulo}</h1>${texto ? `<p>${texto}</p>` : ''}</div>${extra || (pestana in ANCLA ? verEnPagina(ANCLA[pestana]) : '')}</div>`;
// Campo de foto reutilizable: vista previa, subir, quitar. «sin» es el valor que significa «sin foto».
const campoFoto = (nombre, valor, etiqueta, { porDefecto = '', sin = '' } = {}) => `<div class="foto-campo" data-sin="${sin}">
      <img src="${valor === '-' ? '/favicon.svg' : v(valor || porDefecto) || '/favicon.svg'}" alt="" data-vista-foto data-por-defecto="${v(porDefecto)}">
      <div class="campo">${etiqueta}
        <input type="file" accept="image/*" data-subir-foto>
        <input type="hidden" name="${nombre}" value="${v(valor)}">
        <small>Se reduce sola antes de subirla. Mejor horizontal.</small>
        <span class="acciones"><button type="button" class="boton boton-claro" data-quitar-foto>Quitar foto</button>${porDefecto ? '<button type="button" class="boton boton-claro" data-foto-original>Volver a la original</button>' : ''}</span>
      </div>
    </div>`;
const v = (x) => esc(x ?? '');
const checked = (b) => (b ? ' checked' : '');

// ---------- Textos y contacto ----------
function textos() {
  const c = datos.config;
  return `${cabeza('Textos y contacto', 'Lo que se ve en la portada, el pie de página y los botones de contacto.')}
    <form class="tarjeta" id="f-textos">
      <h2>Portada</h2>
      <div class="rejilla">
        <label class="campo">Nombre del negocio<input name="nombre" value="${v(c.nombre)}" required></label>
        <label class="campo">Zona que atienden<input name="region" value="${v(c.region)}"></label>
        <label class="campo ancho">Frase de la portada<textarea name="heroTexto" maxlength="300">${v(c.heroTexto)}</textarea></label>
      </div>
      <h2>Contacto</h2>
      <div class="rejilla">
        <label class="campo">Teléfono<input name="telefono" value="${v(c.telefono)}"></label>
        <label class="campo">WhatsApp <small>(con 57 adelante, sin espacios)</small><input name="whatsapp" value="${v(c.whatsapp)}" inputmode="numeric"></label>
        <label class="campo">Correo<input name="correo" type="email" value="${v(c.correo)}"></label>
        <label class="campo">Horario<input name="horario" value="${v(c.horario)}"></label>
        <label class="campo">Instagram <small>(enlace completo)</small><input name="instagram" value="${v(c.instagram)}" placeholder="https://instagram.com/…"></label>
        <label class="campo">Facebook <small>(enlace completo)</small><input name="facebook" value="${v(c.facebook)}" placeholder="https://facebook.com/…"></label>
        <label class="campo">TikTok <small>(enlace completo)</small><input name="tiktok" value="${v(c.tiktok)}" placeholder="https://www.tiktok.com/@…"></label>
        <label class="campo">YouTube <small>(enlace completo)</small><input name="youtube" value="${v(c.youtube)}" placeholder="https://www.youtube.com/…"></label>
      </div>
      <div class="acciones"><button class="boton" type="submit">Guardar cambios</button></div>
    </form>`;
}

// ---------- Textos y fotos de cada sección ----------
function secciones() {
  const t = datos.config.textos || {};
  const f = datos.config.fotos || {};
  return `${cabeza('Textos y fotos de la página', 'Cambia los títulos, textos, listas y fotos de cada parte de la página. Si borras un texto, esa línea no se muestra. «Volver al original» deja el texto con que se entregó la página.', verEnPagina())}
    <form id="f-secciones" class="items">${SECCIONES.map((sec, i) => `
      <details class="item" data-id="sec-${i}">
        <summary><span></span><span><span class="item-titulo">${esc(sec.titulo)}</span><br><span class="item-sub">${sec.textos.length} texto${sec.textos.length === 1 ? '' : 's'}${sec.fotos ? ` · ${sec.fotos.length} foto${sec.fotos.length === 1 ? '' : 's'}` : ''}</span></span>
          <a class="item-estado" href="/${sec.ancla}" target="_blank" rel="noopener">Ver ↗</a></summary>
        <div class="tarjeta-interna">
          ${(sec.fotos || []).map((x) => campoFoto(`f.${x.clave}`, f[x.clave], esc(x.etiqueta), { porDefecto: x.foto, sin: '-' })).join('')}
          <div class="rejilla">${sec.textos.map((x) => {
            const valor = t[x.clave] ?? x.texto;
            const campo = x.lista || x.largo ? `<textarea name="t.${x.clave}" rows="${x.lista ? 5 : 3}" data-original="${v(x.texto)}">${v(valor)}</textarea>` : `<input name="t.${x.clave}" value="${v(valor)}" data-original="${v(x.texto)}">`;
            return `<label class="campo${x.lista || x.largo ? ' ancho' : ''}">${esc(x.etiqueta)} <button type="button" class="enlace-mini" data-original-texto>Volver al original</button>${campo}</label>`;
          }).join('')}</div>
        </div>
      </details>`).join('')}
      <div class="acciones guardar-fijo"><button class="boton" type="submit">Guardar textos y fotos</button></div>
    </form>`;
}

// ---------- Colores ----------
function colores() {
  const c = datos.config.colores || {};
  return `${cabeza('Colores', 'Los colores de la página y del panel. Vienen del logo de renueva.com; puedes cambiarlos y ver el resultado antes de guardar.', verEnPagina())}
    <form class="tarjeta" id="f-colores">
      <div class="colores-rejilla">${COLORES.map((x) => `
        <label class="color-campo"><input type="color" name="${x.clave}" value="${v(c[x.clave] || x.valor)}" data-original="${x.valor}"><span><b>${esc(x.etiqueta)}</b><small data-hex>${esc(c[x.clave] || x.valor)}</small></span></label>`).join('')}
      </div>
      <div class="muestra-colores" aria-hidden="true">
        <span class="muestra-boton">Botón principal</span>
        <span class="muestra-degradado"></span>
        <span class="muestra-chip m-turquesa">Examen médico</span><span class="muestra-chip m-verde">SOAT</span><span class="muestra-chip m-naranja">Escuelas</span>
      </div>
      <div class="acciones">
        <button class="boton" type="submit">Guardar colores</button>
        <button class="boton boton-claro" type="button" id="colores-logo">Volver a los colores del logo</button>
      </div>
    </form>`;
}

// ---------- Servicios ----------
function precioFila(p = {}) {
  return `<div class="precios-fila">
    <label class="campo">Tipo<select name="p-categoria">${Object.entries(TIPOS_PRECIO).map(([k, n]) => `<option value="${k}"${p.categoria === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="campo">Nombre que se muestra<input name="p-etiqueta" value="${v(p.etiqueta)}" placeholder="Carro particular"></label>
    <label class="campo">Precio (pesos)<input name="p-valor" type="number" min="0" step="1000" value="${v(p.valor)}"></label>
    <button type="button" class="boton boton-peligro" data-quitar-precio>Quitar</button>
  </div>`;
}

function servicios() {
  return `${cabeza('Servicios y precios', 'Cada servicio aparece en «Lo que hacemos». Los precios de la tecnomecánica también salen en la frase grande de precios y en la consulta por placa.')}
    <div class="items">${[...datos.servicios].sort((a, b) => a.orden - b.orden).map((s) => `
      <details class="item" data-id="${s.id}">
        <summary><span></span><span><span class="item-titulo">${esc(s.nombre)}</span><br><span class="item-sub">${s.precios.length ? s.precios.map((p) => `${esc(p.etiqueta)} ${pesos(p.valor)}`).join(' · ') : 'Sin precio fijo'}</span></span>
          <span class="item-estado${s.visible ? '' : ' oculta'}">${s.visible ? 'Visible' : 'Oculto'}</span></summary>
        ${formServicio(s)}
      </details>`).join('')}
      <details class="item" data-id="nuevo-servicio"><summary><span></span><span class="item-titulo">+ Agregar un servicio</span><span></span></summary>${formServicio({ visible: true, orden: datos.servicios.length + 1, incluye: [], precios: [] })}</details>
    </div>`;
}

const FOTO_SERVICIO = { tecnomecanica: 'cda-frenos', crc: 'crc-optometria', curso: 'curso-volante', soat: 'soat-bogota' };
function formServicio(s) {
  return `<form data-coleccion="servicios" data-registro="${s.id || ''}">
          ${campoFoto('foto', s.foto, 'Foto del servicio <small>(opcional)</small>', { porDefecto: FOTO_SERVICIO[s.id] ? `/img/fotos/${FOTO_SERVICIO[s.id]}.webp` : '', sin: '-' })}
          <div class="rejilla">
            <label class="campo">Nombre<input name="nombre" value="${v(s.nombre)}" required></label>
            <label class="campo">Nombre corto<input name="corto" value="${v(s.corto)}"></label>
            <label class="campo ancho">Descripción<textarea name="resumen">${v(s.resumen)}</textarea></label>
            <label class="campo ancho">Qué incluye <small>(uno por línea)</small><textarea name="incluye" rows="6">${v((s.incluye || []).join('\n'))}</textarea></label>
          </div>
          <div class="campo">Precios</div>
          <div class="precios" data-precios>${(s.precios || []).map(precioFila).join('')}</div>
          <div class="acciones"><button type="button" class="boton boton-claro" data-agregar-precio>Agregar precio</button></div>
          <div class="acciones">
            <label class="casilla"><input type="checkbox" name="visible"${checked(s.visible)}> Mostrar en la página</label>
            <label class="campo" style="width:110px">Orden<input name="orden" type="number" value="${v(s.orden)}"></label>
          </div>
          <div class="acciones"><button class="boton" type="submit">${s.id ? 'Guardar servicio' : 'Crear servicio'}</button>${s.id ? `<button type="button" class="boton boton-peligro" data-borrar="servicios" data-nombre="${v(s.nombre)}">Eliminar servicio</button>` : ''}</div>
        </form>`;
}

// ---------- CDA aliados (en los datos se llaman «sedes») ----------
function formSede(s = { categorias: ['moto', 'liviano'], visible: true }) {
  return `<form data-coleccion="sedes" data-registro="${s.id || ''}">
    ${campoFoto('foto', s.foto, 'Foto del CDA <small>(opcional; sin foto sale una ficha de color)</small>')}
    <div class="rejilla">
      <label class="campo">Nombre del CDA<input name="nombre" value="${v(s.nombre)}" required></label>
      <label class="campo">Zona <small>(ej. Fontibón)</small><input name="zona" value="${v(s.zona)}"></label>
      <label class="campo ancho">Dirección<input name="direccion" value="${v(s.direccion)}"></label>
      <label class="campo">Teléfono<input name="telefono" value="${v(s.telefono)}"></label>
      <div class="campo">Vehículos que atiende
        <div class="acciones">${Object.entries(CATS).map(([k, n]) => `<label class="casilla"><input type="checkbox" name="categorias" value="${k}"${checked(s.categorias?.includes(k))}> ${n}</label>`).join('')}</div>
      </div>
      <label class="campo">Latitud<input name="lat" value="${v(s.lat)}" inputmode="decimal" placeholder="4.6560"></label>
      <label class="campo">Longitud<input name="lng" value="${v(s.lng)}" inputmode="decimal" placeholder="-74.0745"></label>
      <p class="nota-ayuda ancho">Para la ubicación: abre Google Maps, haz clic derecho sobre el lugar y copia los dos números que aparecen arriba (el primero es la latitud y el segundo la longitud). Con eso la página calcula el más cercano.</p>
    </div>
    <div class="acciones">
      <label class="casilla"><input type="checkbox" name="visible"${checked(s.visible)}> Mostrar en la página</label>
    </div>
    <div class="acciones">
      <button class="boton" type="submit">${s.id ? 'Guardar CDA' : 'Crear CDA'}</button>
      ${s.id ? `<button type="button" class="boton boton-peligro" data-borrar="sedes" data-nombre="${v(s.nombre)}">Eliminar CDA</button>` : ''}
    </div>
  </form>`;
}

function sedes() {
  return `${cabeza('CDA aliados', 'Los centros de diagnóstico donde se hace la tecnomecánica: salen en la lista, en el mapa, en el formulario para agendar y en el cálculo del más cercano.')}
    <div class="items">${datos.sedes.map((s) => `
      <details class="item" data-id="${s.id}">
        <summary><img class="item-miniatura" src="${v(s.foto) || '/favicon.svg'}" alt=""><span><span class="item-titulo">${esc(s.nombre)}</span><br><span class="item-sub">${esc(s.direccion)}</span></span>
          <span class="item-estado${s.visible ? '' : ' oculta'}">${s.visible ? s.categorias.map((c) => CATS[c]).join(' · ') : 'Oculta'}</span></summary>
        ${formSede(s)}
      </details>`).join('')}
      <details class="item" data-id="nueva-sede"><summary><span></span><span class="item-titulo">+ Agregar un CDA</span><span></span></summary>${formSede()}</details>
    </div>`;
}

// ---------- Centros médicos ----------
function formCentro(c = { visible: true }) {
  return `<form data-coleccion="centros" data-registro="${c.id || ''}">
    <div class="rejilla">
      <label class="campo">Nombre del centro<input name="nombre" value="${v(c.nombre)}" required></label>
      <label class="campo">Teléfono<input name="telefono" value="${v(c.telefono)}"></label>
      <label class="campo ancho">Dirección<input name="direccion" value="${v(c.direccion)}"></label>
      <label class="campo">Valor examen sencillo<input name="sencillo" type="number" min="0" step="1000" value="${v(c.sencillo)}"></label>
      <label class="campo">Valor combo<input name="combo" type="number" min="0" step="1000" value="${v(c.combo)}"></label>
      <label class="campo ancho">Nota para el cliente <small>(ej. qué llevar, horario)</small><input name="nota" value="${v(c.nota)}"></label>
      <label class="campo">Latitud<input name="lat" value="${v(c.lat)}" inputmode="decimal"></label>
      <label class="campo">Longitud<input name="lng" value="${v(c.lng)}" inputmode="decimal"></label>
    </div>
    <div class="acciones"><label class="casilla"><input type="checkbox" name="visible"${checked(c.visible)}> Mostrar en la página</label></div>
    <div class="acciones">
      <button class="boton" type="submit">${c.id ? 'Guardar centro' : 'Crear centro'}</button>
      ${c.id ? `<button type="button" class="boton boton-peligro" data-borrar="centros" data-nombre="${v(c.nombre)}">Eliminar</button>` : ''}
    </div>
  </form>`;
}

function centros() {
  const ejemplos = datos.centros.some((c) => /ejemplo/i.test(c.nombre));
  return `${cabeza('Centros médicos (CRC)', 'Los centros de reconocimiento de conductores aliados, donde se hace el examen médico para la licencia. Salen en el mapa con su valor; la página muestra los tres más cercanos.')}
    ${ejemplos ? '<p class="ejemplo">Los centros que dicen «(ejemplo)» son de muestra: cámbialos por los centros aliados reales o elimínalos.</p>' : ''}
    <div class="items" style="margin-top:16px">${datos.centros.map((c) => `
      <details class="item" data-id="${c.id}">
        <summary><span></span><span><span class="item-titulo">${esc(c.nombre)}</span><br><span class="item-sub">${esc(c.direccion)}</span></span>
          <span class="item-estado${c.visible ? '' : ' oculta'}">${c.visible ? [c.sencillo ? pesos(c.sencillo) : '', c.combo ? `combo ${pesos(c.combo)}` : ''].filter(Boolean).join(' · ') || 'Visible' : 'Oculto'}</span></summary>
        ${formCentro(c)}
      </details>`).join('')}
      <details class="item" data-id="nuevo-centro"><summary><span></span><span class="item-titulo">+ Agregar un centro médico</span><span></span></summary>${formCentro()}</details>
    </div>`;
}

// ---------- Escuelas de conducción ----------
function formEscuela(e = { categorias: ['A2', 'B1', 'C1'], visible: true }) {
  return `<form data-coleccion="escuelas" data-registro="${e.id || ''}">
    ${campoFoto('foto', e.foto, 'Foto <small>(opcional)</small>')}
    <div class="rejilla">
      <label class="campo">Nombre de la escuela<input name="nombre" value="${v(e.nombre)}" required></label>
      <label class="campo">Ciudad<input name="ciudad" value="${v(e.ciudad)}"></label>
      <label class="campo ancho">Dirección<input name="direccion" value="${v(e.direccion)}"></label>
      <label class="campo">Teléfono<input name="telefono" value="${v(e.telefono)}"></label>
      <div class="campo">Categorías que enseña
        <div class="acciones">${['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((k) => `<label class="casilla"><input type="checkbox" name="categorias" value="${k}"${checked(e.categorias?.includes(k))}> ${k}</label>`).join('')}</div>
      </div>
      <label class="campo">Latitud<input name="lat" value="${v(e.lat)}" inputmode="decimal"></label>
      <label class="campo">Longitud<input name="lng" value="${v(e.lng)}" inputmode="decimal"></label>
    </div>
    <div class="acciones"><label class="casilla"><input type="checkbox" name="visible"${checked(e.visible)}> Mostrar en la página</label></div>
    <div class="acciones">
      <button class="boton" type="submit">${e.id ? 'Guardar escuela' : 'Crear escuela'}</button>
      ${e.id ? `<button type="button" class="boton boton-peligro" data-borrar="escuelas" data-nombre="${v(e.nombre)}">Eliminar</button>` : ''}
    </div>
  </form>`;
}

function escuelas() {
  return `${cabeza('Escuelas de conducción', 'Las escuelas aliadas para cursos de conducción. Salen en su sección de la página, en el mapa y en el formulario para agendar un curso.')}
    <div class="items">${datos.escuelas.map((e) => `
      <details class="item" data-id="${e.id}">
        <summary><span></span><span><span class="item-titulo">${esc(e.nombre)}</span><br><span class="item-sub">${esc(e.direccion)}</span></span>
          <span class="item-estado${e.visible ? '' : ' oculta'}">${e.visible ? e.categorias.join(' · ') : 'Oculta'}</span></summary>
        ${formEscuela(e)}
      </details>`).join('')}
      <details class="item" data-id="nueva-escuela"><summary><span></span><span class="item-titulo">+ Agregar una escuela</span><span></span></summary>${formEscuela()}</details>
    </div>`;
}

// ---------- Pagos y SOAT ----------
function pagos() {
  const p = datos.config.pagos || {};
  return `${cabeza('Pagos y SOAT', 'Activa o apaga cada forma de pago. Si pones un enlace (por ejemplo, el link de pago de Wompi, Bold o Mercado Pago, o el de Addi), la página muestra el botón para pagar.')}
    <form id="f-pagos">
      ${Object.entries(PAGOS).map(([k, n]) => `<div class="tarjeta">
        <div class="tarjeta-cabeza"><h2>${n}</h2><label class="casilla"><input type="checkbox" name="${k}.activo"${checked(p[k]?.activo)}> Activo</label></div>
        <div class="rejilla">
          <label class="campo">Nombre que se muestra<input name="${k}.nombre" value="${v(p[k]?.nombre || n)}"></label>
          <label class="campo">Enlace de pago <small>(opcional)</small><input name="${k}.enlace" value="${v(p[k]?.enlace)}" placeholder="https://…"></label>
          <label class="campo ancho">Texto<textarea name="${k}.texto">${v(p[k]?.texto)}</textarea></label>
          <label class="campo ancho">Pasos que se muestran en el carrusel <small>(uno por línea, máximo 5)</small><textarea name="${k}.pasos" rows="4">${v((p[k]?.pasos || []).join('\n'))}</textarea></label>
        </div>
      </div>`).join('')}
      <div class="tarjeta">
        <h2>SOAT</h2>
        <div class="rejilla">
          <label class="campo ancho">Texto<textarea name="soat.texto">${v(datos.config.soat?.texto)}</textarea></label>
          <label class="campo ancho">Enlace para cotizar o comprar <small>(opcional)</small><input name="soat.enlace" value="${v(datos.config.soat?.enlace)}" placeholder="https://…"></label>
        </div>
      </div>
      <div class="acciones" style="margin-top:16px"><button class="boton" type="submit">Guardar pagos y SOAT</button></div>
    </form>`;
}

// ---------- Preguntas ----------
function formPregunta(p = { visible: true, orden: datos.preguntas.length + 1 }) {
  return `<form data-coleccion="preguntas" data-registro="${p.id || ''}">
    <label class="campo">Pregunta<input name="pregunta" value="${v(p.pregunta)}" required></label>
    <label class="campo">Respuesta<textarea name="respuesta" rows="4">${v(p.respuesta)}</textarea></label>
    <div class="acciones">
      <label class="casilla"><input type="checkbox" name="visible"${checked(p.visible)}> Mostrar</label>
      <label class="campo" style="width:110px">Orden<input name="orden" type="number" value="${v(p.orden)}"></label>
    </div>
    <div class="acciones">
      <button class="boton" type="submit">${p.id ? 'Guardar' : 'Crear pregunta'}</button>
      ${p.id ? `<button type="button" class="boton boton-peligro" data-borrar="preguntas" data-nombre="esta pregunta">Eliminar</button>` : ''}
    </div>
  </form>`;
}

function preguntas() {
  return `${cabeza('Preguntas frecuentes', 'Se muestran en orden, de menor a mayor número.')}
    <div class="items">${[...datos.preguntas].sort((a, b) => a.orden - b.orden).map((p) => `
      <details class="item" data-id="${p.id}">
        <summary><span></span><span class="item-titulo">${esc(p.pregunta)}</span><span class="item-estado${p.visible ? '' : ' oculta'}">${p.visible ? 'Visible' : 'Oculta'}</span></summary>
        ${formPregunta(p)}
      </details>`).join('')}
      <details class="item" data-id="nueva-pregunta"><summary><span></span><span class="item-titulo">+ Agregar una pregunta</span><span></span></summary>${formPregunta()}</details>
    </div>`;
}

// ---------- Cuenta ----------
function cuenta() {
  return `${cabeza('Mi cuenta', 'Cambia la contraseña del panel. Usa una de al menos 8 caracteres.')}
    <form class="tarjeta" id="f-clave" style="max-width:520px">
      <label class="campo">Contraseña actual<input type="password" name="actual" autocomplete="current-password" required></label>
      <label class="campo">Nueva contraseña<input type="password" name="nueva" autocomplete="new-password" minlength="8" required></label>
      <div class="acciones"><button class="boton" type="submit">Cambiar contraseña</button></div>
    </form>`;
}

// ---------- Eventos de cada pestaña ----------
// Convierte un formulario de colección en el objeto que espera el servidor.
function leerFormulario(form) {
  const f = new FormData(form);
  const o = Object.fromEntries([...f.entries()].filter(([k, val]) => !k.startsWith('p-') && typeof val === 'string'));
  o.visible = f.get('visible') === 'on';
  if (['sedes', 'escuelas'].includes(form.dataset.coleccion)) o.categorias = f.getAll('categorias');
  if (form.dataset.coleccion === 'servicios') {
    o.precios = $$('.precios-fila', form).map((fila) => ({
      categoria: $('[name=p-categoria]', fila).value, etiqueta: $('[name=p-etiqueta]', fila).value, valor: $('[name=p-valor]', fila).value,
    }));
  }
  return o;
}

function conectarColecciones() {
  for (const form of $$('form[data-coleccion]', contenido)) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const { coleccion, registro } = form.dataset;
      const cuerpo = leerFormulario(form);
      guardarCon(form, () => (registro
        ? api(`/admin/${coleccion}/${registro}`, { method: 'PUT', body: cuerpo })
        : api(`/admin/${coleccion}`, { method: 'POST', body: cuerpo })));
    });
  }
  for (const b of $$('[data-borrar]', contenido)) {
    b.addEventListener('click', () => {
      const form = b.closest('form');
      if (!confirm(`¿Eliminar ${b.dataset.nombre}? No se puede deshacer.`)) return;
      guardarCon(form, () => api(`/admin/${b.dataset.borrar}/${form.dataset.registro}`, { method: 'DELETE' }), 'Eliminado.');
    });
  }
  for (const input of $$('[data-subir-foto]', contenido)) input.addEventListener('change', () => subirFoto(input));
}

// Filas de precios y botones de foto (un solo escuchador para todo el panel).
contenido.addEventListener('click', (e) => {
  const bloque = e.target.closest('.foto-campo');
  if (bloque && e.target.matches('[data-quitar-foto]')) {
    bloque.querySelector('input[type=hidden]').value = bloque.dataset.sin || '';
    bloque.querySelector('[data-vista-foto]').src = '/favicon.svg';
    avisar('Foto quitada. Pulsa «Guardar» para que se aplique en la página.');
  }
  if (bloque && e.target.matches('[data-foto-original]')) {
    bloque.querySelector('input[type=hidden]').value = '';
    bloque.querySelector('[data-vista-foto]').src = bloque.querySelector('[data-vista-foto]').dataset.porDefecto;
    avisar('Vuelve la foto original. Pulsa «Guardar» para aplicarlo.');
  }
  if (e.target.matches('[data-agregar-precio]')) e.target.closest('form').querySelector('[data-precios]').insertAdjacentHTML('beforeend', precioFila());
  if (e.target.matches('[data-quitar-precio]')) e.target.closest('.precios-fila').remove();
});

// Reduce la foto en el navegador (máx. 1400 px, JPEG) y la sube; el enlace queda en el campo oculto.
async function subirFoto(input) {
  const archivo = input.files[0];
  if (!archivo) return;
  const form = input.closest('form');
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, 1400 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const { url } = await api('/admin/fotos', { method: 'POST', body: { datos: lienzo.toDataURL('image/jpeg', 0.82) } });
    const bloque = input.closest('.foto-campo') || form;
    bloque.querySelector('input[type=hidden]').value = url;
    bloque.querySelector('[data-vista-foto]').src = url;
    avisar('Foto lista. Ahora pulsa «Guardar» para dejarla.');
  } catch (err) {
    avisar(err.message || 'No se pudo leer la foto.', true);
  }
}

const conectar = {
  secciones() {
    const form = $('#f-secciones');
    form.addEventListener('click', (e) => {
      if (!e.target.matches('[data-original-texto]')) return;
      e.preventDefault();
      const campo = e.target.parentElement.querySelector('input, textarea');
      campo.value = campo.dataset.original;
      campo.focus();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const cuerpo = { textos: {}, fotos: {} };
      for (const [k, val] of new FormData(form)) {
        if (typeof val !== 'string') continue;
        if (k.startsWith('t.')) cuerpo.textos[k.slice(2)] = val;
        if (k.startsWith('f.')) cuerpo.fotos[k.slice(2)] = val;
      }
      guardarCon(form, () => api('/admin/config', { method: 'PUT', body: cuerpo }), 'Textos y fotos guardados. Ya se ven en la página.');
    });
    for (const input of $$('[data-subir-foto]', contenido)) input.addEventListener('change', () => subirFoto(input));
  },
  colores() {
    const form = $('#f-colores');
    const vistaPrevia = () => {
      const valores = Object.fromEntries(new FormData(form));
      aplicarColores(valores);
      for (const i of $$('input[type=color]', form)) i.closest('label').querySelector('[data-hex]').textContent = i.value;
    };
    form.addEventListener('input', vistaPrevia);
    $('#colores-logo').addEventListener('click', () => { for (const i of $$('input[type=color]', form)) i.value = i.dataset.original; vistaPrevia(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      guardarCon(form, () => api('/admin/config', { method: 'PUT', body: { colores: Object.fromEntries(new FormData(form)) } }), 'Colores guardados en la página y el panel.');
    });
  },
  textos() {
    const form = $('#f-textos');
    form.addEventListener('submit', (e) => { e.preventDefault(); guardarCon(form, () => api('/admin/config', { method: 'PUT', body: Object.fromEntries(new FormData(form)) })); });
  },
  pagos() {
    const form = $('#f-pagos');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const cuerpo = { pagos: {}, soat: { texto: f.get('soat.texto'), enlace: f.get('soat.enlace') } };
      for (const k of Object.keys(PAGOS)) cuerpo.pagos[k] = { activo: f.get(`${k}.activo`) === 'on', nombre: f.get(`${k}.nombre`), texto: f.get(`${k}.texto`), enlace: f.get(`${k}.enlace`), pasos: f.get(`${k}.pasos`) };
      guardarCon(form, () => api('/admin/config', { method: 'PUT', body: cuerpo }));
    });
  },
  servicios: conectarColecciones,
  sedes: conectarColecciones,
  centros: conectarColecciones,
  escuelas: conectarColecciones,
  preguntas: conectarColecciones,
  cuenta() {
    const form = $('#f-clave');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      guardarCon(form, async () => { await api('/admin/clave', { method: 'PUT', body: Object.fromEntries(new FormData(form)) }); form.reset(); }, 'Contraseña cambiada.');
    });
  },
};

recargar().catch((err) => { contenido.innerHTML = `<p class="vacio">${esc(err.message)}</p>`; });

// Ir a la página pública es salir del panel: se cierra la sesión antes de irse (por seguridad, como pide el negocio).
// Al volver al panel hay que ingresar otra vez.
const salirALaPagina = async (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button > 1) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname !== '/') return;
  e.preventDefault();
  try { await fetch('/api/sesion/salir', { method: 'POST' }); } catch { /* igual se va */ }
  location.replace(url.href);
};
document.addEventListener('click', salirALaPagina, true);
document.addEventListener('auxclick', salirALaPagina, true); // clic con la rueda: tampoco abre otra pestaña con la sesión viva
