// Panel de administración: cada pestaña edita una parte de la página pública.
import { iniciarBot } from './admin-bot.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const CATS = { moto: 'Moto', liviano: 'Carro', pesado: 'Pesado' };
const ESTADOS = { nueva: 'Nueva', confirmada: 'Confirmada', atendida: 'Atendida', cancelada: 'Cancelada' };
const PAGOS = { enLinea: 'Pago en línea', sistecredito: 'Sistecrédito', addi: 'Addi', enSede: 'En la sede' };

let datos;
let pestana = 'solicitudes';
let filtroEstado = 'nueva';
const contenido = $('#contenido');

async function api(ruta, opciones = {}) {
  const r = await fetch(`/api${ruta}`, {
    ...opciones,
    headers: { 'Content-Type': 'application/json' },
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
  });
  if (r.status === 401) { location.replace('/ingresar'); throw new Error('Sesión cerrada.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'No se pudo guardar.');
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
  datos = await api('/admin/todo');
  const nuevas = datos.solicitudes.filter((s) => s.estado === 'nueva').length;
  $('#cuenta-nuevas').textContent = nuevas;
  $('#cuenta-nuevas').hidden = !nuevas;
  pintar();
}

for (const b of $$('[data-tab]')) {
  b.addEventListener('click', () => {
    pestana = b.dataset.tab;
    for (const o of $$('[data-tab]')) { if (o === b) o.setAttribute('aria-current', 'page'); else o.removeAttribute('aria-current'); }
    pintar();
    contenido.focus();
    scrollTo(0, 0);
  });
}

$('#btn-salir').addEventListener('click', async () => {
  await fetch('/api/sesion/salir', { method: 'POST' });
  location.replace('/ingresar');
});

function pintar() {
  const vistas = { solicitudes, textos, servicios, sedes, centros, pagos, preguntas, cuenta, bot: () => '<p class="cargando">Cargando el bot…</p>' };
  // Los <details> abiertos se conservan al volver a pintar después de guardar.
  const abiertos = $$('details[open]', contenido).map((d) => d.dataset.id);
  contenido.innerHTML = vistas[pestana]();
  for (const id of abiertos) { const d = $(`details[data-id="${id}"]`, contenido); if (d) d.open = true; }
  conectar[pestana]?.();
}

const cabeza = (titulo, texto, extra = '') => `<div class="cabeza"><div><h1>${titulo}</h1>${texto ? `<p>${texto}</p>` : ''}</div>${extra}</div>`;
const v = (x) => esc(x ?? '');
const checked = (b) => (b ? ' checked' : '');
const nombreSede = (id) => datos.sedes.find((s) => s.id === id)?.nombre || '—';
const nombreServicio = (id) => datos.servicios.find((s) => s.id === id)?.corto || id;
const fecha = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// ---------- Solicitudes ----------
function solicitudes() {
  const todas = [...datos.solicitudes].sort((a, b) => b.creada.localeCompare(a.creada));
  const cuenta = (e) => todas.filter((s) => s.estado === e).length;
  const lista = filtroEstado ? todas.filter((s) => s.estado === filtroEstado) : todas;
  return `${cabeza('Solicitudes de cita', 'Lo que la gente pide desde la página. Llama o escribe por WhatsApp para confirmar y cambia el estado.')}
    <div class="resumen">${Object.entries(ESTADOS).map(([k, n]) => `<div><strong>${cuenta(k)}</strong><span>${n}s</span></div>`).join('')}</div>
    <div class="filtros" role="group" aria-label="Filtrar por estado">
      ${[['', 'Todas'], ...Object.entries(ESTADOS)].map(([k, n]) => `<button type="button" data-estado="${k}" aria-pressed="${filtroEstado === k}">${n}</button>`).join('')}
    </div>
    ${lista.length ? `<div class="tabla-envoltura"><table>
      <thead><tr><th>Recibida</th><th>Cliente</th><th>Vehículo</th><th>Servicio y sede</th><th>Pago</th><th>Estado</th><th></th></tr></thead>
      <tbody>${lista.map((s) => `<tr>
        <td>${fecha(s.creada)}<small>Código ${esc(s.codigo)}</small></td>
        <td><strong>${esc(s.nombre)}</strong><small><a href="https://wa.me/${esc(s.telefono.replace(/\D/g, '').replace(/^(?!57)(\d{10})$/, '57$1'))}" target="_blank" rel="noopener">${esc(s.telefono)}</a></small></td>
        <td>${s.placa ? `<span class="placa-mini">${esc(s.placa)}</span>` : '—'}<small>${CATS[s.categoria] || ''}</small></td>
        <td>${esc(nombreServicio(s.servicio))}<small>${esc(nombreSede(s.sedeId))}${s.fecha ? ` · ${esc(s.fecha)}` : ''}</small></td>
        <td>${PAGOS[s.pago] || s.pago}</td>
        <td><select class="estado-sel${s.estado === 'nueva' ? ' estado-nueva' : ''}" data-sol="${s.id}" aria-label="Estado de ${esc(s.nombre)}">
          ${Object.entries(ESTADOS).map(([k, n]) => `<option value="${k}"${s.estado === k ? ' selected' : ''}>${n}</option>`).join('')}
        </select></td>
        <td><button type="button" class="boton boton-peligro" data-borrar-sol="${s.id}">Borrar</button></td>
      </tr>`).join('')}</tbody></table></div>`
      : `<p class="vacio">${datos.solicitudes.length ? 'No hay solicitudes en este estado.' : 'Todavía no han llegado solicitudes. Aparecen aquí apenas alguien agenda desde la página.'}</p>`}`;
}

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

// ---------- Servicios ----------
function precioFila(p = {}) {
  return `<div class="precios-fila">
    <label class="campo">Tipo<select name="p-categoria">${Object.entries(CATS).map(([k, n]) => `<option value="${k}"${p.categoria === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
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
        <form data-coleccion="servicios" data-registro="${s.id}">
          <div class="rejilla">
            <label class="campo">Nombre<input name="nombre" value="${v(s.nombre)}" required></label>
            <label class="campo">Nombre corto<input name="corto" value="${v(s.corto)}"></label>
            <label class="campo ancho">Descripción<textarea name="resumen">${v(s.resumen)}</textarea></label>
            <label class="campo ancho">Qué incluye <small>(uno por línea)</small><textarea name="incluye" rows="6">${v(s.incluye.join('\n'))}</textarea></label>
          </div>
          <div class="campo">Precios</div>
          <div class="precios" data-precios>${s.precios.map(precioFila).join('')}</div>
          <div class="acciones"><button type="button" class="boton boton-claro" data-agregar-precio>Agregar precio</button></div>
          <div class="acciones">
            <label class="casilla"><input type="checkbox" name="visible"${checked(s.visible)}> Mostrar en la página</label>
            <label class="campo" style="width:110px">Orden<input name="orden" type="number" value="${v(s.orden)}"></label>
          </div>
          <div class="acciones"><button class="boton" type="submit">Guardar servicio</button></div>
        </form>
      </details>`).join('')}</div>`;
}

// ---------- Sedes ----------
function formSede(s = { categorias: ['moto', 'liviano'], visible: true }) {
  return `<form data-coleccion="sedes" data-registro="${s.id || ''}">
    <div class="foto-campo">
      <img src="${v(s.foto) || '/favicon.svg'}" alt="" data-vista-foto>
      <div class="campo">Foto de la fachada
        <input type="file" accept="image/*" data-subir-foto>
        <input type="hidden" name="foto" value="${v(s.foto)}">
        <small>Se reduce sola antes de subirla. Mejor horizontal.</small>
      </div>
    </div>
    <div class="rejilla">
      <label class="campo">Nombre de la sede<input name="nombre" value="${v(s.nombre)}" required></label>
      <label class="campo">Zona <small>(ej. Bogotá norte)</small><input name="zona" value="${v(s.zona)}"></label>
      <label class="campo ancho">Dirección<input name="direccion" value="${v(s.direccion)}"></label>
      <label class="campo">Teléfono de la sede<input name="telefono" value="${v(s.telefono)}"></label>
      <div class="campo">Vehículos que atiende
        <div class="acciones">${Object.entries(CATS).map(([k, n]) => `<label class="casilla"><input type="checkbox" name="categorias" value="${k}"${checked(s.categorias?.includes(k))}> ${n}</label>`).join('')}</div>
      </div>
      <label class="campo">Latitud<input name="lat" value="${v(s.lat)}" inputmode="decimal" placeholder="4.6560"></label>
      <label class="campo">Longitud<input name="lng" value="${v(s.lng)}" inputmode="decimal" placeholder="-74.0745"></label>
      <p class="nota-ayuda ancho">Para la ubicación: abre Google Maps, haz clic derecho sobre la sede y copia los dos números que aparecen arriba (el primero es la latitud y el segundo la longitud). Con eso la página calcula la sede más cercana.</p>
    </div>
    <div class="acciones">
      <label class="casilla"><input type="checkbox" name="visible"${checked(s.visible)}> Mostrar en la página</label>
    </div>
    <div class="acciones">
      <button class="boton" type="submit">${s.id ? 'Guardar sede' : 'Crear sede'}</button>
      ${s.id ? `<button type="button" class="boton boton-peligro" data-borrar="sedes" data-nombre="${v(s.nombre)}">Eliminar sede</button>` : ''}
    </div>
  </form>`;
}

function sedes() {
  return `${cabeza('Sedes', 'Las sedes salen en la lista con su foto, en el formulario para agendar y en el cálculo de la sede más cercana.')}
    <div class="items">${datos.sedes.map((s) => `
      <details class="item" data-id="${s.id}">
        <summary><img class="item-miniatura" src="${v(s.foto) || '/favicon.svg'}" alt=""><span><span class="item-titulo">${esc(s.nombre)}</span><br><span class="item-sub">${esc(s.direccion)}</span></span>
          <span class="item-estado${s.visible ? '' : ' oculta'}">${s.visible ? s.categorias.map((c) => CATS[c]).join(' · ') : 'Oculta'}</span></summary>
        ${formSede(s)}
      </details>`).join('')}
      <details class="item" data-id="nueva-sede"><summary><span></span><span class="item-titulo">+ Agregar una sede</span><span></span></summary>${formSede()}</details>
    </div>`;
}

// ---------- Centros médicos ----------
function formCentro(c = { visible: true }) {
  return `<form data-coleccion="centros" data-registro="${c.id || ''}">
    <div class="rejilla">
      <label class="campo">Nombre del centro<input name="nombre" value="${v(c.nombre)}" required></label>
      <label class="campo">Teléfono<input name="telefono" value="${v(c.telefono)}"></label>
      <label class="campo ancho">Dirección<input name="direccion" value="${v(c.direccion)}"></label>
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
  return `${cabeza('CRC cercanos', 'Los Centros de Reconocimiento de Conductores (CRC) que se muestran en el mapa. La página muestra los tres más cercanos a la persona o a la sede que elija.')}
    ${ejemplos ? '<p class="ejemplo">Los centros que dicen «(ejemplo)» son de muestra: cámbialos por los centros aliados reales o elimínalos.</p>' : ''}
    <div class="items" style="margin-top:16px">${datos.centros.map((c) => `
      <details class="item" data-id="${c.id}">
        <summary><span></span><span><span class="item-titulo">${esc(c.nombre)}</span><br><span class="item-sub">${esc(c.direccion)}</span></span>
          <span class="item-estado${c.visible ? '' : ' oculta'}">${c.visible ? 'Visible' : 'Oculto'}</span></summary>
        ${formCentro(c)}
      </details>`).join('')}
      <details class="item" data-id="nuevo-centro"><summary><span></span><span class="item-titulo">+ Agregar un CRC</span><span></span></summary>${formCentro()}</details>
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
  if (form.dataset.coleccion === 'sedes') o.categorias = f.getAll('categorias');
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

// Filas de precios (un solo escuchador para todo el panel).
contenido.addEventListener('click', (e) => {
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
    form.querySelector('[name=foto]').value = url;
    form.querySelector('[data-vista-foto]').src = url;
    avisar('Foto lista. Ahora pulsa «Guardar» para dejarla en la sede.');
  } catch (err) {
    avisar(err.message || 'No se pudo leer la foto.', true);
  }
}

const conectar = {
  solicitudes() {
    for (const b of $$('[data-estado]', contenido)) b.addEventListener('click', () => { filtroEstado = b.dataset.estado; pintar(); });
    for (const s of $$('[data-sol]', contenido)) {
      s.addEventListener('change', async () => {
        try { await api(`/admin/solicitudes/${s.dataset.sol}`, { method: 'PUT', body: { estado: s.value } }); avisar('Estado actualizado.'); await recargar(); }
        catch (err) { avisar(err.message, true); }
      });
    }
    for (const b of $$('[data-borrar-sol]', contenido)) {
      b.addEventListener('click', async () => {
        if (!confirm('¿Borrar esta solicitud?')) return;
        try { await api(`/admin/solicitudes/${b.dataset.borrarSol}`, { method: 'DELETE' }); avisar('Solicitud borrada.'); await recargar(); }
        catch (err) { avisar(err.message, true); }
      });
    }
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
  bot() { iniciarBot(contenido, { api, avisar, esc }).catch((err) => { contenido.innerHTML = `<p class="vacio">${esc(err.message)}</p>`; }); },
  servicios: conectarColecciones,
  sedes: conectarColecciones,
  centros: conectarColecciones,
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
