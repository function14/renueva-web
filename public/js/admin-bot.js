// Pestañas «Bot de WhatsApp» (conexión y mensajes, solo admin) y «Chats» (conversaciones, admin y asesores).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let estado = null;          // { config, conversaciones, menu }
let abierta = null;         // conversación abierta { id, mensajes, ... }
let refresco = null;
let sondeoWa = null;

export async function iniciarBot(contenido, { api, avisar, esc }, opciones = {}) {
  const { soloChats = false, botCloud = false, abrir: abrirAl, alLeer, irA } = opciones;
  // Marca de esta vista: si se cambia de pestaña, las respuestas que lleguen tarde no pintan encima.
  const marca = `bot-${Math.random().toString(36).slice(2)}`;
  contenido.dataset.vista = marca;
  const v = (x) => esc(x ?? '');
  const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
  const copiar = (texto) => navigator.clipboard?.writeText(texto).then(() => avisar('Copiado.'), () => avisar('No se pudo copiar; selecciónalo y cópialo a mano.', true));

  async function cargar() {
    estado = soloChats
      ? { config: { modo: botCloud ? 'cloud' : 'otro' }, conversaciones: await api('/admin/bot/conversaciones'), menu: '' }
      : await api('/admin/bot');
    pintar();
  }

  function campoCopiar(etiqueta, valor, ayuda = '') {
    return `<div class="campo">${etiqueta}${ayuda ? ` <small>${ayuda}</small>` : ''}
      <div class="copiar"><input value="${v(valor)}" readonly><button type="button" class="boton boton-claro" data-copiar="${v(valor)}">Copiar</button></div></div>`;
  }

  function vistaEstado(c) {
    const listo = c.activo && c.listo;
    const texto = !c.activo ? 'Apagado: el bot no contesta ni envía avisos.'
      : !c.listo ? (c.modo === 'qr' ? 'Bot encendido, pero WhatsApp no está conectado.' : 'Encendido, pero falta completar la conexión.')
      : c.modo === 'qr' ? 'Bot encendido y WhatsApp conectado.' : c.modo === 'cloud' ? 'Conectado a WhatsApp oficial (Meta).' : 'Conectado a tu propio bot.';
    return `<div class="bot-estado ${listo ? 'ok' : c.activo ? 'medio' : 'apagado'}">
      <span class="bot-luz" aria-hidden="true"></span>
      <div><strong>${texto}</strong>
        <small>Última actividad: ${fecha(c.ultimaActividad)}${c.ultimoError ? ` · <span class="bot-error">Último problema (${fecha(c.ultimoError.fecha)}): ${v(c.ultimoError.mensaje)}</span>` : ''}</small></div>
    </div>`;
  }

  // ---------- Conexión con QR: mismo formato que el panel de CENFIA ----------
  function vistaConexionWa() {
    return `<section class="conexion-wa">
      <div class="tarjeta-wa" id="tarjeta-wa">${tarjetaWa({ estado: 'cargando' })}</div>
      <div class="acciones acciones-wa">
        <button type="button" class="boton boton-claro" id="wa-reconectar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>Reconectar</button>
        <button type="button" class="boton boton-peligro-claro" id="wa-desvincular"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>Vincular de nuevo</button>
      </div>
      <p class="nota-ayuda wa-ayuda">
        <b>Reconectar</b>: reinicia la conexión con la misma sesión. Úsalo si WhatsApp se trabó o dice «desconectado». El estado se actualiza solo en unos 20 segundos.<br>
        <b>Vincular de nuevo</b>: cierra la sesión actual y muestra un código nuevo para vincular el celular. Úsalo si el celular se desvinculó o quieres cambiar de celular. Pide tu contraseña.<br>
        Si el celular desvincula el bot, este se reinicia solo y el código para vincular aparece aquí automáticamente.
      </p>
      <dialog class="dialogo" id="wa-dialogo">
        <form method="dialog" id="wa-dialogo-form">
          <h2 id="wa-dialogo-titulo"></h2>
          <p id="wa-dialogo-texto"></p>
          <label class="campo" id="wa-dialogo-clave" hidden>Escribe tu contraseña para confirmar<input type="password" name="clave" autocomplete="current-password"></label>
          <p class="error" id="wa-dialogo-error" role="alert"></p>
          <div class="acciones"><button class="boton boton-claro" value="cancelar" formnovalidate>Cancelar</button><button class="boton" value="ok" id="wa-dialogo-ok">Confirmar</button></div>
        </form>
      </dialog>
    </section>`;
  }

  const fotoEstado = (tipo) => `<div class="foto-estado"><img src="/img/foto-whatsapp.webp" alt="" width="216" height="216"><span class="punto-e ${tipo}"></span></div>`;
  function tarjetaWa(e) {
    const desde = e.desde ? fecha(e.desde) : '';
    if (e.estado === 'cargando') return `${fotoEstado('espera')}<div class="datos"><div class="estado-grande espera">Consultando…</div></div>`;
    if (e.estado === 'reiniciando') return `${fotoEstado('espera')}<div class="datos"><div class="estado-grande espera">Reiniciando la conexión…</div><div>El estado vuelve solo en unos segundos. No cierres esta página.</div></div>`;
    if (e.estado === 'conectado') return `${fotoEstado('ok')}<div class="datos"><div class="estado-grande ok">Conectado</div>
      <div>Número: <b>+${v(e.numero)}</b></div><div class="suave">Conectado desde: ${desde}</div>${e.pendientes ? `<div class="suave">${e.pendientes} mensaje(s) enviándose…</div>` : ''}</div>`;
    if (e.estado === 'esperando' && (e.qr || e.codigo)) return `${fotoEstado('espera')}<div class="datos"><div class="estado-grande espera">Esperando vinculación</div>
      ${e.codigo ? `<div>En el celular del negocio: WhatsApp → ⋮ → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b> → <b>Vincular con el número de teléfono</b> y escribe:</div>
        <div class="codigo">${v(e.codigo.slice(0, 4))}-${v(e.codigo.slice(4))}</div>`
        : '<div>En el celular del negocio: WhatsApp → ⋮ → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b> y escanea este código:</div>'}
      </div>${e.qr ? `<img class="qr" src="${e.qr}" width="220" height="220" alt="Código QR para vincular WhatsApp">` : ''}`;
    if (e.estado === 'sin-conector') return `${fotoEstado('apagado')}<div class="datos"><div class="estado-grande mal">Sin conectar</div>
      <div>${v(e.detalle)}</div><div class="suave">Sigue los pasos de «Preparar el computador del bot», más abajo. Cuando el conector se encienda, aquí aparece el código QR.</div></div>`;
    const mal = e.estado === 'desconectado';
    return `${fotoEstado(mal ? 'mal' : 'espera')}<div class="datos"><div class="estado-grande ${mal ? 'mal' : 'espera'}">${mal ? 'Desconectado' : 'Conectando…'}</div>
      ${e.detalle ? `<div>${v(e.detalle)}</div>` : ''}${desde ? `<div class="suave">Desde: ${desde}</div>` : ''}
      <div style="margin-top:6px">Si tarda más de 3 minutos, toca <b>Reconectar</b>. Si el computador está apagado, enciéndelo y abre el conector.</div></div>`;
  }

  let reiniciandoWa = 0;
  async function actualizarWa() {
    const t = $('#tarjeta-wa', contenido);
    if (!t || contenido.dataset.vista !== marca) return false;
    try {
      const e = await api('/admin/bot/whatsapp');
      if (reiniciandoWa > Date.now() && e.estado === 'conectado') return true; // aún no informa el reinicio
      reiniciandoWa = 0;
      dispatchEvent(new CustomEvent('wa-estado', { detail: e.estado }));
      const nuevo = tarjetaWa(e);
      if (t.dataset.firma !== nuevo) { t.innerHTML = nuevo; t.dataset.firma = nuevo; t.classList.remove('entra'); void t.offsetWidth; t.classList.add('entra'); }
    } catch { /* sin conexión: se intenta otra vez */ }
    return true;
  }

  function preguntarWa({ titulo, texto, conClave }) {
    const d = $('#wa-dialogo', contenido);
    $('#wa-dialogo-titulo', d).textContent = titulo;
    $('#wa-dialogo-texto', d).textContent = texto;
    $('#wa-dialogo-clave', d).hidden = !conClave;
    $('#wa-dialogo-error', d).textContent = '';
    d.querySelector('[name=clave]').value = '';
    d.showModal();
    if (conClave) d.querySelector('[name=clave]').focus();
    return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'ok' ? (d.querySelector('[name=clave]').value || true) : null), { once: true }));
  }

  function conectarWa() {
    if (!$('#tarjeta-wa', contenido)) return;
    $('#wa-reconectar', contenido).addEventListener('click', async () => {
      if (!(await preguntarWa({ titulo: '¿Reconectar WhatsApp?', texto: 'La conexión se reinicia (unos 20 segundos). Durante ese tiempo el bot no responderá mensajes.' }))) return;
      try { const r = await api('/admin/bot/whatsapp/reconectar', { method: 'POST' }); avisar(r.mensaje); reiniciandoWa = Date.now() + 15000; $('#tarjeta-wa', contenido).innerHTML = tarjetaWa({ estado: 'reiniciando' }); }
      catch (err) { avisar(err.message, true); }
    });
    $('#wa-desvincular', contenido).addEventListener('click', async () => {
      const clave = await preguntarWa({ titulo: '¿Vincular WhatsApp de nuevo?', texto: 'Se CIERRA la sesión actual: el bot dejará de responder hasta que vincules el celular con el código nuevo que aparecerá aquí. Úsalo solo si el celular se desvinculó o quieres cambiar de celular.', conClave: true });
      if (!clave || clave === true) return clave === true && avisar('Escribe tu contraseña para confirmar.', true);
      try { const r = await api('/admin/bot/whatsapp/desvincular', { method: 'POST', body: { clave } }); avisar(r.mensaje); reiniciandoWa = Date.now() + 15000; $('#tarjeta-wa', contenido).innerHTML = tarjetaWa({ estado: 'reiniciando' }); }
      catch (err) { avisar(err.message, true); }
    });
    clearInterval(sondeoWa);
    actualizarWa();
    sondeoWa = setInterval(async () => { if (document.hidden) return; if (!(await actualizarWa())) clearInterval(sondeoWa); }, 4000);
  }

  function vistaQr(c) {
    return `<div class="tarjeta" data-modo-panel="qr">
      <h2>Preparar el computador del bot</h2>
      <p class="nota-ayuda">El WhatsApp vinculado con QR necesita un computador que quede encendido (como el bot de CENFIA). Ahí corre el <b>conector</b>, que está en la carpeta <code>conector-whatsapp</code> del proyecto.</p>
      <ol class="pasos-guia">
        <li>Elige <b>WhatsApp con código QR</b>, enciende el bot y pulsa <b>Guardar</b>.</li>
        <li><b>En el computador:</b> copia <code>.env.ejemplo</code> como <code>.env</code> y pega la dirección y la clave de abajo.</li>
        <li><b>En el computador:</b> doble clic en <code>INICIAR-CONECTOR.bat</code> y deja abierta la ventana negra.</li>
        <li><b>En el celular del negocio:</b> WhatsApp → ⋮ → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b> y escanea el código que aparece arriba.</li>
      </ol>
      <div class="rejilla">
        ${campoCopiar('WEB_URL (dirección de la página)', c.qr.web)}
        ${campoCopiar('CONECTOR_CLAVE (clave del conector)', c.qr.secreto, '(no la compartas)')}
        <div class="campo">Clave nueva<label class="casilla"><input type="checkbox" name="qr.nuevoSecreto"> Generar una clave nueva al guardar (el conector deja de funcionar hasta poner la nueva)</label></div>
      </div>
    </div>`;
  }

  function vistaCloud(c) {
    return `<div class="tarjeta" data-modo-panel="cloud">
      <h2>Datos de Meta</h2>
      <ol class="pasos-guia">
        <li>Entra a <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com</a>, crea una app de tipo <b>Empresa</b> y agrégale el producto <b>WhatsApp</b>.</li>
        <li>En <b>WhatsApp › Configuración de la API</b> copia el <b>Identificador del número de teléfono</b> y un <b>token de acceso permanente</b> (del usuario del sistema del Business Manager).</li>
        <li>En <b>WhatsApp › Configuración › Webhook</b> pega la <b>URL del webhook</b> y el <b>token de verificación</b> de abajo, y suscríbete al campo <b>messages</b>.</li>
        <li>En <b>Configuración de la app › Básica</b> copia la <b>clave secreta de la app</b> (sirve para comprobar que los mensajes vienen de Meta).</li>
      </ol>
      <div class="rejilla">
        ${campoCopiar('URL del webhook', c.cloud.webhook, '(pégala en Meta)')}
        ${campoCopiar('Token de verificación', c.cloud.verifyToken, '(pégalo en Meta)')}
        <label class="campo">Identificador del número de teléfono<input name="cloud.telefonoId" value="${v(c.cloud.telefonoId)}" inputmode="numeric" placeholder="Ej. 123456789012345"></label>
        <label class="campo">Token de acceso <small>(se guarda oculto)</small><input name="cloud.token" type="password" autocomplete="off" value="${v(c.cloud.token)}" placeholder="EAAG…"></label>
        <label class="campo">Clave secreta de la app <small>(recomendada)</small><input name="cloud.appSecret" type="password" autocomplete="off" value="${v(c.cloud.appSecret)}"></label>
        <label class="campo">Plantilla para escribir primero <small>(opcional)</small><input name="cloud.plantilla" value="${v(c.cloud.plantilla)}" placeholder="aviso_cita"></label>
        <label class="campo">Idioma de la plantilla<input name="cloud.idiomaPlantilla" value="${v(c.cloud.idiomaPlantilla)}" placeholder="es"></label>
      </div>
      <p class="nota-ayuda">Meta solo deja escribir libremente a un cliente durante las 24 horas siguientes a su último mensaje. Para avisos fuera de ese plazo (confirmar una cita, avisarte de una nueva) crea en Meta una plantilla con dos variables, por ejemplo: «Hola {{1}}, {{2}}», y escribe aquí su nombre.</p>
      ${!c.cloud.appSecret ? '<p class="ejemplo">Sin la clave secreta de la app no se puede comprobar que los mensajes vienen de Meta. Agrégala cuando puedas.</p>' : ''}
    </div>`;
  }

  function vistaExterno(c) {
    return `<div class="tarjeta" data-modo-panel="externo">
      <h2>Tu propio bot</h2>
      <p class="nota-ayuda">Úsalo si ya tienes un bot de WhatsApp funcionando (por ejemplo el bot de CENFIA en el servidor). La página le avisa de cada cita nueva o cambio de estado, y el bot puede leer precios, sedes y CRC, y agendar citas. Si el bot registra sus mensajes, sus chats se ven en «Chats» y desde ahí se le responde al cliente.</p>
      <div class="rejilla">
        <label class="campo ancho">Dirección (URL) de tu bot que recibe los avisos<input name="externo.url" value="${v(c.externo.url)}" placeholder="https://mi-bot.com/webhook/cda"></label>
        ${campoCopiar('Clave compartida', c.externo.secreto, '(el bot la usa en cada consulta)')}
        <div class="campo">Clave nueva<label class="casilla"><input type="checkbox" name="externo.nuevoSecreto"> Generar una clave nueva al guardar</label></div>
        ${campoCopiar('El bot lee los datos en (GET)', c.externo.info)}
        ${campoCopiar('El bot agenda citas en (POST)', c.externo.solicitudes)}
      </div>
      <details class="detalle-tecnico"><summary>Detalles para el programador del bot</summary>
        <ul>
          <li>Consultas del bot: cabecera <code>Authorization: Bearer &lt;clave compartida&gt;</code>.</li>
          <li><code>GET /api/bot/info</code> devuelve negocio, horario, servicios con precios, sedes, CRC, pagos y preguntas frecuentes.</li>
          <li><code>POST /api/bot/solicitudes</code> con <code>{ nombre, telefono, servicio, sedeId, placa, categoria (moto|liviano|pesado), fecha (AAAA-MM-DD), pago }</code> crea la cita y devuelve su código.</li>
          <li>Avisos a tu URL: <code>POST</code> con <code>{ evento: "solicitud.nueva" | "solicitud.estado" | "prueba", negocio, solicitud, fecha }</code> y la firma <code>X-CDA-Firma: sha256=HMAC(cuerpo, clave)</code>.</li>
          <li>Chats: <code>POST /api/bot/mensajes</code> con <code>{ telefono, nombre, de: "cliente" | "bot", texto, id, escalado }</code> registra cada mensaje y devuelve <code>{ estado: "bot" | "asesor" }</code>; con «asesor» el bot no contesta.</li>
          <li>Respuestas del asesor: llegan a tu URL como <code>{ evento: "mensaje.enviar", telefono, texto }</code>, con la misma firma; el bot las envía por WhatsApp.</li>
          <li>Estado: el panel envía <code>{ evento: "estado" }</code> y el bot responde <code>{ estado: "conectado" | "esperando" | "desconectado", numero }</code> para la pastilla «WhatsApp conectado».</li>
        </ul>
      </details>
    </div>`;
  }

  function vistaConversaciones() {
    const lista = estado.conversaciones;
    return `<div class="tarjeta">
      <div class="tarjeta-cabeza"><h2>Conversaciones</h2><button type="button" class="boton boton-claro" id="bot-refrescar">Actualizar</button></div>
      ${lista.length ? `<div class="chats">
        <ul class="chats-lista">${lista.map((c) => `<li><button type="button" class="chat-item${abierta?.id === c.id ? ' activo' : ''}" data-chat="${c.id}">
          <span class="chat-nombre">${v(c.nombre || `+${c.telefono}`)}${c.noLeidos ? ` <span class="burbuja">${c.noLeidos}</span>` : ''}</span>
          <span class="chat-estado ${c.estado}">${c.estado === 'asesor' ? 'Asesor' : 'Bot'}</span>
          <span class="chat-ultimo">${v(c.ultimo)}</span>
          <span class="chat-fecha">${fecha(c.actualizada)}</span>
        </button></li>`).join('')}</ul>
        <div class="chat-panel">${abierta ? vistaChat() : '<p class="vacio">Elige una conversación para verla y responder.</p>'}</div>
      </div>` : `<p class="vacio">Todavía no hay conversaciones. ${['cloud', 'qr', 'externo'].includes(estado.config.modo) ? 'Aparecen aquí cuando alguien le escribe al número de WhatsApp conectado.' : 'Aparecen aquí cuando se conecta WhatsApp en «Bot de WhatsApp».'}</p>`}
    </div>`;
  }

  function vistaChat() {
    const c = abierta;
    const quien = { cliente: 'Cliente', bot: 'Bot', asesor: 'Tú', error: 'Error' };
    return `<div class="chat-cabeza">
        <div><strong>${v(c.nombre || `+${c.telefono}`)}</strong><small><a href="https://wa.me/${v(c.telefono)}" target="_blank" rel="noopener">+${v(c.telefono)}</a></small></div>
        <div class="acciones">
          ${c.estado === 'asesor'
            ? '<button type="button" class="boton boton-claro" data-chat-estado="bot">Devolver al bot</button>'
            : '<button type="button" class="boton boton-claro" data-chat-estado="asesor">Atender yo</button>'}
          <button type="button" class="boton boton-peligro" data-chat-borrar>Borrar</button>
        </div>
      </div>
      <ol class="chat-mensajes">${c.mensajes.map((m) => `<li class="msg ${m.de}"><span class="msg-de">${quien[m.de] || m.de}</span><p>${v(m.texto).replace(/\n/g, '<br>')}</p><time>${fecha(m.fecha)}</time></li>`).join('')}</ol>
      ${['cloud', 'qr', 'externo'].includes(estado.config.modo) ? `<form class="chat-responder" id="f-responder">
        <textarea name="texto" rows="2" placeholder="Escribe tu respuesta…" required></textarea>
        <button class="boton" type="submit">Enviar</button>
      </form>
      <p class="nota-ayuda">Al responder tú, el bot deja de contestar en este chat hasta que pulses «Devolver al bot» o el cliente escriba «menu».</p>` : ''}`;
  }

  function pintar() {
    if (contenido.dataset.vista !== marca) return; // se cambió de pestaña
    if (soloChats) {
      contenido.innerHTML = `<div class="cabeza"><div><h1>Chats</h1><p>Lo que tus clientes escriben al WhatsApp conectado. Responde tú o deja que conteste el bot.</p></div></div>
        ${botCloud ? '' : '<p class="ejemplo">WhatsApp no está conectado: puedes leer los chats guardados, pero no responder desde aquí. Un administrador lo conecta en «Bot de WhatsApp».</p>'}
        ${vistaConversaciones()}`;
      conectarEventos();
      return;
    }
    const c = estado.config;
    contenido.innerHTML = `
      <div class="cabeza"><div><h1>${c.modo === 'qr' ? 'Conexión de WhatsApp' : 'Bot de WhatsApp'}</h1><p>Conecta un número de WhatsApp para que conteste solo las preguntas de tus clientes y te avise de las citas nuevas.</p></div></div>
      ${c.modo === 'qr' ? vistaConexionWa() : vistaEstado(c)}
      <form id="f-bot">
        <div class="tarjeta">
          <div class="tarjeta-cabeza"><h2>Conexión</h2><label class="interruptor"><input type="checkbox" name="activo"${c.activo ? ' checked' : ''}><span></span> Bot encendido</label></div>
          <div class="modos" role="radiogroup" aria-label="Forma de conectar">
            <label class="modo"><input type="radio" name="modo" value="qr"${c.modo === 'qr' ? ' checked' : ''}>
              <span><b>WhatsApp con código QR</b>Como el bot de CENFIA: vinculas el WhatsApp del negocio escaneando un código QR con el celular. El bot contesta solo y los chats se ven y responden desde el panel. Necesita un computador encendido con el conector.</span></label>
            <label class="modo"><input type="radio" name="modo" value="cloud"${c.modo === 'cloud' ? ' checked' : ''}>
              <span><b>WhatsApp oficial (Meta)</b>La página contesta sola con un menú: precios, sedes, cuándo te toca la revisión, citas, CRC, pagos y horario. No necesita un servidor encendido.</span></label>
            <label class="modo"><input type="radio" name="modo" value="externo"${c.modo === 'externo' ? ' checked' : ''}>
              <span><b>Mi propio bot</b>Conecta un bot que ya tengas (por ejemplo el bot con inteligencia artificial de CENFIA). La página le avisa de las citas y el bot puede agendar.</span></label>
          </div>
        </div>
        ${vistaQr(c)}
        ${vistaCloud(c)}
        ${vistaExterno(c)}
        <div class="tarjeta">
          <h2>Mensajes</h2>
          <label class="campo">Saludo del bot <small>({nombre} se cambia por el nombre del negocio)</small><textarea name="bienvenida" rows="2">${v(c.bienvenida)}</textarea></label>
          <label class="campo">Número que recibe los avisos <small>(con 57, sin espacios; ahí llegan las citas nuevas y cuando alguien pide un asesor)</small><input name="numeroAviso" value="${v(c.numeroAviso)}" inputmode="numeric" placeholder="573001234567"></label>
          <div class="acciones">
            <label class="casilla"><input type="checkbox" name="avisarSolicitudes"${c.avisarSolicitudes ? ' checked' : ''}> Avisarme por WhatsApp cada cita nueva</label>
            <label class="casilla"><input type="checkbox" name="confirmarCliente"${c.confirmarCliente ? ' checked' : ''}> Escribirle al cliente cuando confirme su cita</label>
          </div>
          <details class="detalle-tecnico"><summary>Ver el menú que contesta el bot</summary><pre>${v(estado.menu)}</pre></details>
        </div>
        <div class="acciones barra-guardar">
          <button class="boton" type="submit">Guardar</button>
          <button class="boton boton-claro" type="button" id="bot-prueba">Enviar mensaje de prueba</button>
        </div>
      </form>
      <div class="tarjeta"><div class="tarjeta-cabeza"><h2>Conversaciones</h2><button type="button" class="boton boton-claro" id="ir-chats">Abrir Chats</button></div><p class="nota-ayuda">Las conversaciones con tus clientes están en la pestaña «Chats», donde también las ven los asesores.</p></div>`;
    mostrarModo();
    conectarEventos();
    conectarWa();
  }

  function mostrarModo() {
    const modo = $('#f-bot [name=modo]:checked')?.value;
    for (const p of $$('[data-modo-panel]', contenido)) p.hidden = p.dataset.modoPanel !== modo;
  }

  function leer() {
    const f = new FormData($('#f-bot'));
    return {
      activo: f.get('activo') === 'on', modo: f.get('modo'), bienvenida: f.get('bienvenida'),
      avisarSolicitudes: f.get('avisarSolicitudes') === 'on', confirmarCliente: f.get('confirmarCliente') === 'on',
      numeroAviso: f.get('numeroAviso'),
      qr: { nuevoSecreto: f.get('qr.nuevoSecreto') === 'on' },
      cloud: { telefonoId: f.get('cloud.telefonoId'), token: f.get('cloud.token'), appSecret: f.get('cloud.appSecret'), plantilla: f.get('cloud.plantilla'), idiomaPlantilla: f.get('cloud.idiomaPlantilla') },
      externo: { url: f.get('externo.url'), nuevoSecreto: f.get('externo.nuevoSecreto') === 'on' },
    };
  }

  async function abrir(id) {
    abierta = await api(`/admin/bot/conversaciones/${id}`);
    alLeer?.();
    const resumen = estado.conversaciones.find((x) => x.id === id);
    if (resumen) resumen.noLeidos = 0;
    pintar();
    const lista = $('.chat-mensajes', contenido);
    if (lista) lista.scrollTop = lista.scrollHeight;
  }

  function conectarEventos() {
    for (const b of $$('[data-copiar]', contenido)) b.addEventListener('click', () => copiar(b.dataset.copiar));
    $('#ir-chats', contenido)?.addEventListener('click', () => irA?.('chats'));
    const form = $('#f-bot');
    if (!form) return conectarChats();
    for (const r of $$('[name=modo]', form)) r.addEventListener('change', mostrarModo);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const boton = form.querySelector('[type=submit]');
      boton.disabled = true;
      try { estado.config = await api('/admin/bot', { method: 'PUT', body: leer() }); avisar('Bot guardado.'); pintar(); }
      catch (err) { avisar(err.message, true); }
      finally { boton.disabled = false; }
    });
    $('#bot-prueba').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const r = await api('/admin/bot/prueba', { method: 'POST' }); avisar(r.mensaje); }
      catch (err) { avisar(err.message, true); await cargar(); }
      finally { e.target.disabled = false; }
    });
  }

  function conectarChats() {
    $('#bot-refrescar')?.addEventListener('click', () => cargar().then(() => abierta && abrir(abierta.id)));
    for (const b of $$('[data-chat]', contenido)) b.addEventListener('click', () => abrir(b.dataset.chat).catch((err) => avisar(err.message, true)));
    for (const b of $$('[data-chat-estado]', contenido)) {
      b.addEventListener('click', async () => {
        await api(`/admin/bot/conversaciones/${abierta.id}`, { method: 'PUT', body: { estado: b.dataset.chatEstado } });
        await cargar(); await abrir(abierta.id);
      });
    }
    $('[data-chat-borrar]', contenido)?.addEventListener('click', async () => {
      if (!confirm('¿Borrar esta conversación del panel? (No se borra del WhatsApp del cliente.)')) return;
      await api(`/admin/bot/conversaciones/${abierta.id}`, { method: 'DELETE' });
      abierta = null; await cargar();
    });
    const resp = $('#f-responder', contenido);
    resp?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const texto = new FormData(resp).get('texto');
      const boton = resp.querySelector('button');
      boton.disabled = true;
      try { await api(`/admin/bot/conversaciones/${abierta.id}/responder`, { method: 'POST', body: { texto } }); await cargar(); await abrir(abierta.id); }
      catch (err) { avisar(err.message, true); boton.disabled = false; }
    });
  }

  // Mientras la pestaña está abierta, los chats se actualizan cada 20 s (sin perder lo que se está escribiendo).
  clearInterval(refresco);
  refresco = setInterval(async () => {
    if (contenido.dataset.vista !== marca) return clearInterval(refresco);
    if (!soloChats || document.activeElement?.closest('form') || document.hidden) return;
    try { await cargar(); if (abierta) { abierta = await api(`/admin/bot/conversaciones/${abierta.id}`); pintar(); } } catch { /* sin conexión: se intenta de nuevo */ }
  }, 20000);

  abierta = null;
  await cargar();
  if (soloChats && abrirAl) await abrir(abrirAl);
}
