// Panel: Inicio, Citas, Clientes, Cotizaciones, Usuarios y Seguridad.
// Cada vista recibe { contenido, api, avisar, esc, base, ir } y se pinta sola (pide sus datos al servidor).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pesos = (n) => '$' + Math.round(n || 0).toLocaleString('es-CO');
const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const dia = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Sin fecha');
const hoyCol = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
const masDias = (n) => new Date(Date.now() - 5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const CATS = { moto: 'Moto', liviano: 'Carro', pesado: 'Pesado' };
const ESTADOS_CITA = { nueva: 'Nueva', confirmada: 'Confirmada', atendida: 'Atendida', cancelada: 'Cancelada' };
const ESTADOS_COT = { borrador: 'Borrador', enviada: 'Enviada', aceptada: 'Aceptada', rechazada: 'Rechazada' };
const wa = (tel, texto = '') => `https://wa.me/${String(tel).replace(/\D/g, '').replace(/^(3\d{9})$/, '57$1')}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
const telVisible = (t) => { const n = String(t || '').replace(/\D/g, ''); return n.startsWith('57') && n.length === 12 ? `${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}` : n; };

// Ventana emergente reutilizable (<dialog>). Devuelve el elemento ya abierto.
function ventana(titulo, html) {
  $('#ventana')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<dialog class="ventana" id="ventana" aria-labelledby="ventana-t">
    <div class="ventana-cabeza"><h2 id="ventana-t">${titulo}</h2><button type="button" class="ventana-cerrar" aria-label="Cerrar">×</button></div>
    <div class="ventana-cuerpo">${html}</div></dialog>`);
  const d = $('#ventana');
  d.querySelector('.ventana-cerrar').onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}

const cabeza = (titulo, texto, extra = '') => `<div class="cabeza"><div><h1>${titulo}</h1>${texto ? `<p>${texto}</p>` : ''}</div>${extra ? `<div class="acciones">${extra}</div>` : ''}</div>`;

// ==================== INICIO ====================
export async function vistaInicio(ctx) {
  const { contenido, api, esc, base, ir } = ctx;
  const r = await api('/crm/resumen');
  const nombreSede = (id) => base.sedes.find((s) => s.id === id)?.nombre || '—';
  const nombreServ = (id) => base.servicios.find((s) => s.id === id)?.corto || id;
  const tarjeta = (num, etiqueta, sub, tab) => `<button type="button" class="indicador" data-ir="${tab}"><strong>${num}</strong><span>${etiqueta}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
  contenido.innerHTML = `${cabeza(`Hola, ${esc(base.yo.nombre.split(' ')[0])}`, `Así va ${esc(base.negocio)} hoy.`, `
      <button type="button" class="boton" data-accion="cita">Nueva cita</button>
      <button type="button" class="boton boton-claro" data-accion="cliente">Nuevo cliente</button>
      <button type="button" class="boton boton-claro" data-accion="cotizacion">Nueva cotización</button>`)}
    <div class="indicadores">
      ${tarjeta(r.citasHoy, 'Citas para hoy', `${r.citasNuevas} sin confirmar`, 'citas')}
      ${tarjeta(r.chatsSinLeer, 'Mensajes sin leer', `${r.chatsConAsesor} chats esperando asesor`, 'chats')}
      ${tarjeta(r.cotizacionesAbiertas, 'Cotizaciones abiertas', `${pesos(r.valorCotizado)} enviadas`, 'cotizaciones')}
      ${tarjeta(r.clientes, 'Clientes', `${r.clientesMes} nuevos este mes`, 'clientes')}
    </div>
    <div class="tarjeta">
      <div class="tarjeta-cabeza"><h2>Próximas citas</h2><button type="button" class="boton boton-claro" data-ir="citas">Ver todas</button></div>
      ${r.citasProximas.length ? `<ul class="agenda">${r.citasProximas.map((s) => `<li>
          <span class="agenda-dia">${dia(s.fecha)}${s.hora ? ` · ${s.hora}` : ''}</span>
          <span><strong>${esc(s.nombre)}</strong> ${s.placa ? `<span class="placa-mini">${esc(s.placa)}</span>` : ''}<small>${esc(nombreServ(s.servicio))} · ${esc(nombreSede(s.sedeId))}</small></span>
          <span class="estado-pastilla ${s.estado}">${ESTADOS_CITA[s.estado]}</span>
        </li>`).join('')}</ul>` : '<p class="vacio">No hay citas próximas con fecha.</p>'}
    </div>`;
  for (const b of $$('[data-ir]', contenido)) b.onclick = () => ir(b.dataset.ir);
  for (const b of $$('[data-accion]', contenido)) {
    b.onclick = () => ({ cita: () => formularioCita(ctx), cliente: () => formularioCliente(ctx), cotizacion: () => ir('cotizaciones', { nueva: true }) })[b.dataset.accion]();
  }
}

// ==================== CITAS ====================
let filtroCitas = { estado: 'activas', cuando: 'todas', q: '' };

function formularioCita(ctx, cita = null, despues) {
  const { api, avisar, esc, base } = ctx;
  const v = (x) => esc(x ?? '');
  // Lugares según el servicio: examen médico → centros médicos, curso → escuelas, lo demás → CDA (que atiendan el vehículo).
  const TIPO = { crc: 'centros', curso: 'escuelas' };
  const opcionesSede = (cat, sel, servicio = '') => base.sedes.filter((s) => (servicio ? s.tipo === (TIPO[servicio] || 'sedes') : true) && (s.tipo !== 'sedes' || !cat || s.categorias.includes(cat))).map((s) => `<option value="${s.id}"${s.id === sel ? ' selected' : ''}>${esc(s.nombre)}</option>`).join('');
  const d = ventana(cita ? `Cita ${esc(cita.codigo)}` : 'Nueva cita', `<form id="f-cita" class="formulario">
    ${cita ? `<p class="nota-ayuda"><strong>${esc(cita.nombre)}</strong> · <a href="${wa(cita.telefono)}" target="_blank" rel="noopener">${esc(cita.telefono)}</a>${cita.placa ? ` · <span class="placa-mini">${esc(cita.placa)}</span>` : ''}</p>` : `
    <div class="rejilla">
      <label class="campo">Nombre<input name="nombre" required value="${v(ctx.prellenar?.nombre)}"></label>
      <label class="campo">Celular<input name="telefono" required inputmode="tel" value="${v(ctx.prellenar?.telefono)}"></label>
      <label class="campo">Servicio<select name="servicio">${base.servicios.map((s) => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('')}</select></label>
      <label class="campo">Placa<input name="placa" value="${v(ctx.prellenar?.placa)}" placeholder="ABC123"></label>
      <label class="campo">Tipo de vehículo<select name="categoria">${Object.entries(CATS).map(([k, n]) => `<option value="${k}"${k === 'liviano' ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="campo">Forma de pago<select name="pago">${Object.entries(base.pagos).filter(([, p]) => p.activo).map(([k, p]) => `<option value="${k}">${esc(p.nombre)}</option>`).join('')}</select></label>
    </div>`}
    <div class="rejilla">
      <label class="campo">Lugar<select name="sedeId">${opcionesSede(cita ? '' : 'liviano', cita?.sedeId, cita ? '' : 'tecnomecanica')}</select></label>
      <label class="campo">Estado<select name="estado">${Object.entries(ESTADOS_CITA).map(([k, n]) => `<option value="${k}"${(cita?.estado || 'confirmada') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="campo">Día<input type="date" name="fecha" value="${v(cita?.fecha)}"></label>
      <label class="campo">Hora<input type="time" name="hora" value="${v(cita?.hora)}" step="900"></label>
      <label class="campo ancho">Nota interna<textarea name="nota" rows="2">${v(cita?.nota)}</textarea></label>
    </div>
    <p class="error" role="alert"></p>
    <div class="acciones"><button class="boton" type="submit">${cita ? 'Guardar cambios' : 'Crear cita'}</button>
      ${cita ? `<a class="boton boton-claro" target="_blank" rel="noopener" href="${wa(cita.telefono, `Hola ${cita.nombre}, te escribimos de ${base.negocio} por tu cita ${cita.codigo}.`)}">Escribirle por WhatsApp</a>` : ''}</div>
  </form>`);
  const f = $('#f-cita', d);
  // Al cambiar el tipo de vehículo, solo se ofrecen las sedes que lo atienden.
  f.categoria?.addEventListener('change', () => { f.sedeId.innerHTML = opcionesSede(f.categoria.value, '', f.servicio.value); });
  f.servicio?.addEventListener('change', () => { const sinVehiculo = ['crc', 'curso'].includes(f.servicio.value); f.placa.closest('.campo').hidden = sinVehiculo; f.categoria.closest('.campo').hidden = sinVehiculo; f.sedeId.innerHTML = opcionesSede(sinVehiculo ? '' : f.categoria.value, '', f.servicio.value); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(f));
    const b = f.querySelector('[type=submit]');
    b.disabled = true;
    try {
      if (cita) await api(`/crm/citas/${cita.id}`, { method: 'PUT', body: datos });
      else { const nueva = await api('/crm/citas', { method: 'POST', body: datos }); if (datos.estado !== 'nueva') await api(`/crm/citas/${nueva.id}`, { method: 'PUT', body: { estado: datos.estado } }); }
      d.close();
      avisar(cita ? 'Cita actualizada.' : 'Cita creada.');
      despues?.();
    } catch (err) { f.querySelector('.error').textContent = err.message; b.disabled = false; }
  });
}

export async function vistaCitas(ctx) {
  const { contenido, api, avisar, esc, base } = ctx;
  const citas = (await api('/crm/citas')).sort((a, b) => ((b.fecha || '0') + (b.hora || '')).localeCompare((a.fecha || '0') + (a.hora || '')) || b.creada.localeCompare(a.creada));
  const nombreSede = (id) => base.sedes.find((s) => s.id === id)?.nombre || '—';
  const nombreServ = (id) => base.servicios.find((s) => s.id === id)?.corto || id;
  const h = hoyCol();
  const pasa = (s) => {
    const f = filtroCitas;
    if (f.estado === 'activas' && !['nueva', 'confirmada'].includes(s.estado)) return false;
    if (!['activas', 'todas'].includes(f.estado) && s.estado !== f.estado) return false;
    if (f.cuando === 'hoy' && s.fecha !== h) return false;
    if (f.cuando === 'proximas' && !(s.fecha >= h)) return false;
    if (f.cuando === 'sinfecha' && s.fecha) return false;
    if (f.q && !`${s.nombre} ${s.telefono} ${s.placa} ${s.codigo}`.toLowerCase().includes(f.q.toLowerCase())) return false;
    return true;
  };
  const lista = citas.filter(pasa);
  const boton = (grupo, k, n) => `<button type="button" data-f="${grupo}" data-v="${k}" aria-pressed="${filtroCitas[grupo] === k}">${n}</button>`;
  contenido.innerHTML = `${cabeza('Citas', 'Las que piden por la página, el bot o las que creas aquí. Confírmalas y ponles día y hora.', '<button type="button" class="boton" id="nueva-cita">Nueva cita</button>')}
    <div class="barra-filtros">
      <div class="filtros" role="group" aria-label="Estado">${boton('estado', 'activas', 'Pendientes')}${Object.entries(ESTADOS_CITA).map(([k, n]) => boton('estado', k, n)).join('')}${boton('estado', 'todas', 'Todas')}</div>
      <div class="filtros" role="group" aria-label="Fecha">${boton('cuando', 'todas', 'Cualquier día')}${boton('cuando', 'hoy', 'Hoy')}${boton('cuando', 'proximas', 'Próximas')}${boton('cuando', 'sinfecha', 'Sin fecha')}</div>
      <input class="buscar" type="search" id="buscar-citas" placeholder="Buscar nombre, placa, celular o código" value="${esc(filtroCitas.q)}">
    </div>
    ${lista.length ? `<div class="tabla-envoltura"><table>
      <thead><tr><th>Día y hora</th><th>Cliente</th><th>Vehículo</th><th>Servicio y lugar</th><th>Pago</th><th>Estado</th><th></th></tr></thead>
      <tbody>${lista.map((s) => `<tr>
        <td><strong>${dia(s.fecha)}</strong><small>${s.hora || 'Sin hora'} · ${esc(s.codigo)}</small></td>
        <td><strong>${esc(s.nombre)}</strong><small><a href="${wa(s.telefono)}" target="_blank" rel="noopener">${esc(s.telefono)}</a> · ${{ web: 'Página', bot: 'Bot', panel: 'Panel' }[s.origen] || 'Página'}</small></td>
        <td>${s.placa ? `<span class="placa-mini">${esc(s.placa)}</span>` : '—'}<small>${CATS[s.categoria] || ''}</small></td>
        <td>${esc(nombreServ(s.servicio))}<small>${esc(nombreSede(s.sedeId))}</small></td>
        <td>${esc(base.pagos[s.pago]?.nombre || s.pago || '—')}</td>
        <td><select class="estado-sel ${s.estado}" data-estado-cita="${s.id}" aria-label="Estado de la cita de ${esc(s.nombre)}">${Object.entries(ESTADOS_CITA).map(([k, n]) => `<option value="${k}"${s.estado === k ? ' selected' : ''}>${n}</option>`).join('')}</select></td>
        <td class="acciones-fila"><button type="button" class="boton boton-claro" data-editar-cita="${s.id}">Abrir</button>${base.yo.rol === 'admin' ? `<button type="button" class="boton boton-peligro" data-borrar-cita="${s.id}" aria-label="Borrar">Borrar</button>` : ''}</td>
      </tr>`).join('')}</tbody></table></div>` : `<p class="vacio">${citas.length ? 'No hay citas con esos filtros.' : 'Todavía no hay citas. Llegan aquí cuando alguien agenda desde la página o el bot.'}</p>`}`;
  const repintar = () => vistaCitas(ctx);
  for (const b of $$('[data-f]', contenido)) b.onclick = () => { filtroCitas[b.dataset.f] = b.dataset.v; repintar(); };
  let espera;
  $('#buscar-citas').oninput = (e) => { clearTimeout(espera); espera = setTimeout(() => { filtroCitas.q = e.target.value; repintar().then(() => { const i = $('#buscar-citas'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 250); };
  $('#nueva-cita').onclick = () => formularioCita(ctx, null, repintar);
  for (const b of $$('[data-editar-cita]', contenido)) b.onclick = () => formularioCita(ctx, citas.find((s) => s.id === b.dataset.editarCita), repintar);
  for (const s of $$('[data-estado-cita]', contenido)) {
    s.onchange = async () => {
      try { await api(`/crm/citas/${s.dataset.estadoCita}`, { method: 'PUT', body: { estado: s.value } }); avisar(s.value === 'confirmada' ? 'Cita confirmada. Si el bot está conectado, el cliente recibe un WhatsApp.' : 'Estado actualizado.'); ctx.alCambiar?.(); repintar(); }
      catch (err) { avisar(err.message, true); }
    };
  }
  for (const b of $$('[data-borrar-cita]', contenido)) {
    b.onclick = async () => { if (!confirm('¿Borrar esta cita? No se puede deshacer.')) return; try { await api(`/crm/citas/${b.dataset.borrarCita}`, { method: 'DELETE' }); avisar('Cita borrada.'); repintar(); } catch (err) { avisar(err.message, true); } };
  }
}

// ==================== CLIENTES ====================
let buscarClientes = '';

function formularioCliente(ctx, cliente = null, despues) {
  const { api, avisar, esc } = ctx;
  const v = (x) => esc(x ?? '');
  const d = ventana(cliente ? 'Editar cliente' : 'Nuevo cliente', `<form id="f-cliente" class="formulario"><div class="rejilla">
    <label class="campo">Nombre<input name="nombre" required value="${v(cliente?.nombre)}"></label>
    <label class="campo">Celular${cliente ? ' <small>(no se puede cambiar)</small>' : ''}<input name="telefono" inputmode="tel" ${cliente ? `value="${v(telVisible(cliente.telefono))}" disabled` : 'required'}></label>
    <label class="campo">Correo<input name="correo" type="email" value="${v(cliente?.correo)}"></label>
    <label class="campo">Cédula o NIT<input name="documento" value="${v(cliente?.documento)}"></label>
    <label class="campo ancho">Placas <small>(separadas por coma)</small><input name="placas" value="${v(cliente?.placas?.join(', '))}" placeholder="ABC123, XYZ12D"></label>
    <label class="campo ancho">Notas<textarea name="notas" rows="3">${v(cliente?.notas)}</textarea></label>
  </div><p class="error" role="alert"></p><div class="acciones"><button class="boton" type="submit">${cliente ? 'Guardar' : 'Crear cliente'}</button></div></form>`);
  const f = $('#f-cliente', d);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(f));
    try {
      const r = cliente ? await api(`/crm/clientes/${cliente.id}`, { method: 'PUT', body: datos }) : await api('/crm/clientes', { method: 'POST', body: datos });
      d.close(); avisar(cliente ? 'Cliente actualizado.' : 'Cliente creado.'); despues?.(r);
    } catch (err) { f.querySelector('.error').textContent = err.message; }
  });
}

export async function vistaClientes(ctx) {
  const { contenido, api, esc, ir } = ctx;
  if (ctx.extra?.id) return fichaCliente(ctx, ctx.extra.id);
  const clientes = (await api('/crm/clientes')).sort((a, b) => b.actualizado.localeCompare(a.actualizado));
  const q = buscarClientes.toLowerCase();
  const lista = clientes.filter((c) => !q || `${c.nombre} ${c.telefono} ${c.placas.join(' ')} ${c.correo} ${c.documento}`.toLowerCase().includes(q));
  const ORIGEN = { web: 'Página', whatsapp: 'WhatsApp', manual: 'Panel', bot: 'Bot', panel: 'Panel' };
  contenido.innerHTML = `${cabeza('Clientes', 'Cada persona que agenda o escribe por WhatsApp queda aquí, con sus placas, citas, cotizaciones y chat.', '<button type="button" class="boton" id="nuevo-cliente">Nuevo cliente</button>')}
    <div class="barra-filtros"><input class="buscar" type="search" id="buscar-clientes" placeholder="Buscar por nombre, celular, placa, correo o cédula" value="${esc(buscarClientes)}"><span class="nota-ayuda">${lista.length} de ${clientes.length}</span></div>
    ${lista.length ? `<div class="tabla-envoltura"><table>
      <thead><tr><th>Cliente</th><th>Celular</th><th>Placas</th><th>Citas</th><th>Llegó por</th><th>Última actividad</th></tr></thead>
      <tbody>${lista.map((c) => `<tr class="fila-click" data-cliente="${c.id}" tabindex="0">
        <td><strong>${esc(c.nombre || 'Sin nombre')}</strong>${c.correo ? `<small>${esc(c.correo)}</small>` : ''}</td>
        <td>${esc(telVisible(c.telefono))}</td>
        <td>${c.placas.map((p) => `<span class="placa-mini">${esc(p)}</span>`).join(' ') || '—'}</td>
        <td>${c.citas}</td>
        <td>${ORIGEN[c.origen] || c.origen}</td>
        <td>${fecha(c.actualizado)}</td>
      </tr>`).join('')}</tbody></table></div>` : `<p class="vacio">${clientes.length ? 'Ningún cliente coincide con la búsqueda.' : 'Aún no hay clientes. Se crean solos con cada cita o chat, o agrégalos con «Nuevo cliente».'}</p>`}`;
  let espera;
  $('#buscar-clientes').oninput = (e) => { clearTimeout(espera); espera = setTimeout(() => { buscarClientes = e.target.value; vistaClientes(ctx).then(() => { const i = $('#buscar-clientes'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 250); };
  $('#nuevo-cliente').onclick = () => formularioCliente(ctx, null, (c) => ir('clientes', { id: c.id }));
  for (const fila of $$('[data-cliente]', contenido)) {
    const abrir = () => ir('clientes', { id: fila.dataset.cliente });
    fila.onclick = abrir;
    fila.onkeydown = (e) => { if (e.key === 'Enter') abrir(); };
  }
}

async function fichaCliente(ctx, id) {
  const { contenido, api, avisar, esc, base, ir } = ctx;
  const c = await api(`/crm/clientes/${id}`);
  const nombreSede = (i) => base.sedes.find((s) => s.id === i)?.nombre || '—';
  const nombreServ = (i) => base.servicios.find((s) => s.id === i)?.corto || i;
  contenido.innerHTML = `<p><button type="button" class="volver-btn" id="volver">← Todos los clientes</button></p>
    ${cabeza(esc(c.nombre || 'Sin nombre'), `+${esc(c.telefono)}${c.correo ? ` · ${esc(c.correo)}` : ''}${c.documento ? ` · CC/NIT ${esc(c.documento)}` : ''}`, `
      <a class="boton" href="${wa(c.telefono)}" target="_blank" rel="noopener">WhatsApp</a>
      <button type="button" class="boton boton-claro" id="c-editar">Editar</button>
      <button type="button" class="boton boton-claro" id="c-cita">Agendar cita</button>
      <button type="button" class="boton boton-claro" id="c-cot">Nueva cotización</button>
      ${c.conversacion ? '<button type="button" class="boton boton-claro" id="c-chat">Ver chat</button>' : ''}
      ${base.yo.rol === 'admin' ? '<button type="button" class="boton boton-peligro" id="c-borrar">Borrar</button>' : ''}`)}
    <div class="rejilla-ficha">
      <div class="tarjeta"><h2>Datos</h2>
        <dl class="datos">
          <dt>Placas</dt><dd>${c.placas.map((p) => `<span class="placa-mini">${esc(p)}</span>`).join(' ') || '—'}</dd>
          <dt>Cliente desde</dt><dd>${fecha(c.creado)}</dd>
          <dt>Notas</dt><dd>${esc(c.notas || '—').replace(/\n/g, '<br>')}</dd>
        </dl>
      </div>
      <div class="tarjeta"><h2>Citas (${c.citas.length})</h2>
        ${c.citas.length ? `<ul class="agenda">${c.citas.map((s) => `<li><span class="agenda-dia">${dia(s.fecha)}${s.hora ? ` · ${s.hora}` : ''}</span><span>${esc(nombreServ(s.servicio))}${s.placa ? ` <span class="placa-mini">${esc(s.placa)}</span>` : ''}<small>${esc(nombreSede(s.sedeId))} · ${esc(s.codigo)}</small></span><span class="estado-pastilla ${s.estado}">${ESTADOS_CITA[s.estado]}</span></li>`).join('')}</ul>` : '<p class="vacio">Sin citas.</p>'}
      </div>
      <div class="tarjeta"><h2>Cotizaciones (${c.cotizaciones.length})</h2>
        ${c.cotizaciones.length ? `<ul class="agenda">${c.cotizaciones.map((q) => `<li class="fila-click" data-cot="${q.id}" tabindex="0"><span class="agenda-dia">${esc(q.numero)}</span><span>${pesos(q.total)}<small>${fecha(q.creada)}</small></span><span class="estado-pastilla ${q.estado}">${ESTADOS_COT[q.estado]}</span></li>`).join('')}</ul>` : '<p class="vacio">Sin cotizaciones.</p>'}
      </div>
    </div>`;
  $('#volver').onclick = () => ir('clientes');
  $('#c-editar').onclick = () => formularioCliente(ctx, c, () => fichaCliente(ctx, id));
  $('#c-cita').onclick = () => formularioCita({ ...ctx, prellenar: { nombre: c.nombre, telefono: c.telefono, placa: c.placas[0] } }, null, () => fichaCliente(ctx, id));
  $('#c-cot').onclick = () => ir('cotizaciones', { nueva: true, clienteId: c.id });
  $('#c-chat')?.addEventListener('click', () => ir('chats', { abrir: c.conversacion }));
  $('#c-borrar')?.addEventListener('click', async () => {
    if (!confirm('¿Borrar este cliente? Sus citas y cotizaciones se conservan.')) return;
    try { await api(`/crm/clientes/${id}`, { method: 'DELETE' }); avisar('Cliente borrado.'); ir('clientes'); } catch (err) { avisar(err.message, true); }
  });
  for (const li of $$('[data-cot]', contenido)) li.onclick = () => ir('cotizaciones', { id: li.dataset.cot });
}

// ==================== COTIZACIONES ====================
let filtroCot = 'todas';

function textoCotizacion(q, cliente, negocio) {
  const lineas = q.items.map((i) => `• ${i.descripcion}${i.cantidad > 1 ? ` ×${i.cantidad}` : ''}: ${pesos(i.cantidad * i.valor)}`);
  return [`Hola ${cliente?.nombre || ''}, te compartimos la cotización ${q.numero} de ${negocio}:`, '', ...lineas,
    q.descuento ? `Descuento: -${pesos(q.descuento)}` : '', `*Total: ${pesos(q.total)}*`,
    q.validaHasta ? `Válida hasta el ${dia(q.validaHasta)}.` : '', q.notas ? `\n${q.notas}` : '', '', '¿Te agendamos la cita?']
    .filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
}

export async function vistaCotizaciones(ctx) {
  const { contenido, api, avisar, esc, base, ir } = ctx;
  if (ctx.extra?.nueva || ctx.extra?.id) return editorCotizacion(ctx);
  const [cots, clientes] = await Promise.all([api('/crm/cotizaciones'), api('/crm/clientes')]);
  const cliente = (id) => clientes.find((c) => c.id === id);
  const lista = cots.filter((q) => filtroCot === 'todas' || q.estado === filtroCot);
  contenido.innerHTML = `${cabeza('Cotizaciones', 'Arma el precio para un cliente, imprímelo o mándalo por WhatsApp.', '<button type="button" class="boton" id="nueva-cot">Nueva cotización</button>')}
    <div class="barra-filtros"><div class="filtros" role="group" aria-label="Estado">
      ${[['todas', 'Todas'], ...Object.entries(ESTADOS_COT)].map(([k, n]) => `<button type="button" data-fc="${k}" aria-pressed="${filtroCot === k}">${n}</button>`).join('')}
    </div></div>
    ${lista.length ? `<div class="tabla-envoltura"><table>
      <thead><tr><th>Número</th><th>Cliente</th><th>Total</th><th>Válida hasta</th><th>Estado</th><th>Creada</th></tr></thead>
      <tbody>${lista.map((q) => `<tr class="fila-click" data-abrir-cot="${q.id}" tabindex="0">
        <td><strong>${esc(q.numero)}</strong></td>
        <td>${esc(cliente(q.clienteId)?.nombre || '—')}${q.placa ? ` <span class="placa-mini">${esc(q.placa)}</span>` : ''}</td>
        <td><strong>${pesos(q.total)}</strong></td>
        <td>${q.validaHasta ? dia(q.validaHasta) : '—'}</td>
        <td><span class="estado-pastilla ${q.estado}">${ESTADOS_COT[q.estado]}</span></td>
        <td>${fecha(q.creada)}<small>${esc(q.creadaPor || '')}</small></td>
      </tr>`).join('')}</tbody></table></div>` : `<p class="vacio">${cots.length ? 'No hay cotizaciones en ese estado.' : 'Todavía no hay cotizaciones.'}</p>`}`;
  for (const b of $$('[data-fc]', contenido)) b.onclick = () => { filtroCot = b.dataset.fc; vistaCotizaciones(ctx); };
  $('#nueva-cot').onclick = () => ir('cotizaciones', { nueva: true });
  for (const f of $$('[data-abrir-cot]', contenido)) {
    const abrir = () => ir('cotizaciones', { id: f.dataset.abrirCot });
    f.onclick = abrir; f.onkeydown = (e) => { if (e.key === 'Enter') abrir(); };
  }
  void avisar; void base;
}

async function editorCotizacion(ctx) {
  const { contenido, api, avisar, esc, base, ir } = ctx;
  const v = (x) => esc(x ?? '');
  const clientes = (await api('/crm/clientes')).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
  const q = ctx.extra.id ? await api(`/crm/cotizaciones/${ctx.extra.id}`) : { items: [], descuento: 0, notas: 'Incluye el certificado cargado al RUNT el mismo día y la segunda revisión sin costo si algo no aprueba (15 días).', validaHasta: masDias(15), clienteId: ctx.extra.clienteId || '', estado: 'borrador' };
  const nueva = !q.id;
  // Atajos: cada precio del catálogo se agrega con un clic.
  const atajos = base.servicios.flatMap((s) => (s.precios || []).map((p) => ({ descripcion: `${s.nombre} · ${p.etiqueta}`, valor: p.valor })));
  const filaItem = (i = { descripcion: '', cantidad: 1, valor: 0 }) => `<div class="item-fila">
    <input name="descripcion" value="${v(i.descripcion)}" placeholder="Servicio o producto" aria-label="Descripción">
    <input name="cantidad" type="number" min="1" value="${v(i.cantidad)}" aria-label="Cantidad">
    <input name="valor" type="number" min="0" step="1000" value="${v(i.valor)}" aria-label="Valor unitario">
    <span class="item-total">${pesos(i.cantidad * i.valor)}</span>
    <button type="button" class="boton boton-peligro" data-quitar-item aria-label="Quitar">×</button>
  </div>`;
  contenido.innerHTML = `<p><button type="button" class="volver-btn" id="volver">← Todas las cotizaciones</button></p>
    ${cabeza(nueva ? 'Nueva cotización' : `Cotización ${esc(q.numero)}`, nueva ? 'Elige el cliente y agrega los servicios.' : `Creada por ${esc(q.creadaPor || '—')} · ${fecha(q.creada)}`, nueva ? '' : `
      <a class="boton boton-claro" href="/cotizacion.html?id=${q.id}" target="_blank" rel="noopener">Ver e imprimir</a>
      <button type="button" class="boton" id="enviar-cot">Enviar por WhatsApp</button>
      <button type="button" class="boton boton-peligro" id="borrar-cot">Borrar</button>`)}
    <form id="f-cot" class="tarjeta formulario">
      <div class="rejilla">
        <label class="campo">Cliente<select name="clienteId" required><option value="">Elige un cliente…</option>${clientes.map((c) => `<option value="${c.id}"${c.id === q.clienteId ? ' selected' : ''}>${esc(c.nombre || 'Sin nombre')} · ${esc(telVisible(c.telefono))}</option>`).join('')}</select>
          <small><button type="button" class="enlace-btn" id="cot-nuevo-cliente">+ Crear cliente nuevo</button></small></label>
        <label class="campo">Estado<select name="estado">${Object.entries(ESTADOS_COT).map(([k, n]) => `<option value="${k}"${q.estado === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="campo">Placa <small>(opcional)</small><input name="placa" value="${v(q.placa)}" placeholder="ABC123"></label>
        <label class="campo">Válida hasta<input type="date" name="validaHasta" value="${v(q.validaHasta)}"></label>
      </div>
      <div class="campo">Servicios y productos</div>
      <div class="atajos">${atajos.map((a, i) => `<button type="button" class="atajo" data-atajo="${i}">+ ${esc(a.descripcion)} <b>${pesos(a.valor)}</b></button>`).join('')}</div>
      <div class="item-encabezado"><span>Descripción</span><span>Cant.</span><span>Valor unitario</span><span>Total</span><span></span></div>
      <div id="items">${(q.items.length ? q.items : [undefined]).map((i) => filaItem(i)).join('')}</div>
      <div class="acciones"><button type="button" class="boton boton-claro" id="agregar-item">+ Agregar línea</button></div>
      <div class="totales">
        <span>Subtotal</span><strong id="t-sub">$0</strong>
        <label for="descuento">Descuento</label><input id="descuento" name="descuento" type="number" min="0" step="1000" value="${v(q.descuento)}">
        <span class="t-final">Total</span><strong class="t-final" id="t-total">$0</strong>
      </div>
      <label class="campo">Notas para el cliente<textarea name="notas" rows="3">${v(q.notas)}</textarea></label>
      <p class="error" role="alert"></p>
      <div class="acciones"><button class="boton" type="submit">${nueva ? 'Crear cotización' : 'Guardar cambios'}</button></div>
    </form>`;
  const f = $('#f-cot');
  const leerItems = () => $$('.item-fila', f).map((r) => ({ descripcion: r.querySelector('[name=descripcion]').value.trim(), cantidad: Number(r.querySelector('[name=cantidad]').value) || 1, valor: Number(r.querySelector('[name=valor]').value) || 0 })).filter((i) => i.descripcion);
  const recalcular = () => {
    for (const r of $$('.item-fila', f)) r.querySelector('.item-total').textContent = pesos((Number(r.querySelector('[name=cantidad]').value) || 0) * (Number(r.querySelector('[name=valor]').value) || 0));
    const sub = leerItems().reduce((n, i) => n + i.cantidad * i.valor, 0);
    $('#t-sub').textContent = pesos(sub);
    $('#t-total').textContent = pesos(Math.max(0, sub - (Number(f.descuento.value) || 0)));
  };
  f.addEventListener('input', recalcular);
  f.addEventListener('click', (e) => {
    if (e.target.closest('[data-quitar-item]')) { e.target.closest('.item-fila').remove(); if (!$$('.item-fila', f).length) $('#items').insertAdjacentHTML('beforeend', filaItem()); recalcular(); }
    const at = e.target.closest('[data-atajo]');
    if (at) {
      const a = atajos[at.dataset.atajo];
      const vacia = $$('.item-fila', f).find((r) => !r.querySelector('[name=descripcion]').value.trim());
      if (vacia) vacia.outerHTML = filaItem({ ...a, cantidad: 1 }); else $('#items').insertAdjacentHTML('beforeend', filaItem({ ...a, cantidad: 1 }));
      recalcular();
    }
  });
  $('#agregar-item').onclick = () => { $('#items').insertAdjacentHTML('beforeend', filaItem()); recalcular(); };
  $('#cot-nuevo-cliente').onclick = () => formularioCliente(ctx, null, (c) => { f.clienteId.insertAdjacentHTML('beforeend', `<option value="${c.id}">${esc(c.nombre)} · ${esc(telVisible(c.telefono))}</option>`); f.clienteId.value = c.id; });
  $('#volver').onclick = () => ir('cotizaciones');
  recalcular();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(f));
    datos.items = leerItems();
    const b = f.querySelector('[type=submit]');
    b.disabled = true;
    try {
      const r = nueva ? await api('/crm/cotizaciones', { method: 'POST', body: datos }) : await api(`/crm/cotizaciones/${q.id}`, { method: 'PUT', body: datos });
      if (nueva && datos.estado !== 'borrador') await api(`/crm/cotizaciones/${r.id}`, { method: 'PUT', body: { estado: datos.estado } });
      avisar(nueva ? `Cotización ${r.numero} creada.` : 'Cotización guardada.');
      ir('cotizaciones', { id: r.id });
    } catch (err) { f.querySelector('.error').textContent = err.message; b.disabled = false; }
  });
  $('#borrar-cot')?.addEventListener('click', async () => {
    if (!confirm('¿Borrar esta cotización?')) return;
    try { await api(`/crm/cotizaciones/${q.id}`, { method: 'DELETE' }); avisar('Cotización borrada.'); ir('cotizaciones'); } catch (err) { avisar(err.message, true); }
  });
  $('#enviar-cot')?.addEventListener('click', async () => {
    const texto = textoCotizacion(q, q.cliente, base.negocio);
    if (base.botCloud) {
      try { await api(`/crm/cotizaciones/${q.id}/enviar`, { method: 'POST', body: { texto } }); avisar('Cotización enviada por WhatsApp.'); ir('cotizaciones', { id: q.id }); return; }
      catch (err) { avisar(`${err.message} Se abre WhatsApp para enviarla a mano.`, true); }
    }
    window.open(wa(q.cliente?.telefono || '', texto), '_blank', 'noopener');
    if (q.estado === 'borrador') { await api(`/crm/cotizaciones/${q.id}`, { method: 'PUT', body: { estado: 'enviada' } }).catch(() => {}); }
  });
}

// ==================== USUARIOS (admin, con la clave otra vez) ====================
export async function vistaUsuarios(ctx) {
  const { contenido, api, avisar, esc, base } = ctx;
  let lista;
  try { lista = await api('/usuarios', { sinRedirigir: true }); }
  catch (err) {
    if (!err.bloqueado) throw err;
    contenido.innerHTML = `${cabeza('Usuarios', 'Quiénes pueden entrar al panel y qué pueden hacer.')}
      <form class="tarjeta formulario desbloqueo" id="f-desbloqueo">
        <h2>Sección protegida</h2>
        <p class="nota-ayuda">Por seguridad, escribe otra vez tu contraseña. La sección queda abierta 10 minutos.</p>
        <label class="campo">Contraseña<input type="password" name="clave" autocomplete="current-password" required></label>
        <p class="error" role="alert"></p>
        <div class="acciones"><button class="boton" type="submit">Abrir</button></div>
      </form>`;
    const f = $('#f-desbloqueo');
    f.clave.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { await api('/sesion/desbloquear', { method: 'POST', body: { clave: f.clave.value } }); vistaUsuarios(ctx); }
      catch (er) { f.querySelector('.error').textContent = er.message; f.clave.select(); }
    };
    return;
  }
  const ROL = { admin: 'Administrador', asesor: 'Asesor' };
  contenido.innerHTML = `${cabeza('Usuarios', 'Administrador: todo. Asesor: inicio, citas, clientes, cotizaciones y chats (no cambia la página ni la configuración).', '<button type="button" class="boton" id="nuevo-usuario">Nuevo usuario</button>')}
    <p class="ejemplo">Sección abierta por 10 minutos. Se vuelve a cerrar sola o al salir de aquí.</p>
    <div class="tabla-envoltura"><table>
      <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Último ingreso</th><th>Sesiones</th><th></th></tr></thead>
      <tbody>${lista.map((u) => { const yo = u.id === base.yo.id; return `<tr>
        <td><strong>${esc(u.nombre)}</strong>${yo ? '<small>Tú</small>' : ''}</td>
        <td>${esc(u.email)}</td>
        <td><select data-rol-u="${u.id}"${yo ? ' disabled' : ''} aria-label="Rol de ${esc(u.nombre)}">${Object.entries(ROL).map(([k, n]) => `<option value="${k}"${u.rol === k ? ' selected' : ''}>${n}</option>`).join('')}</select></td>
        <td><label class="casilla"><input type="checkbox" data-activo-u="${u.id}"${u.activo ? ' checked' : ''}${yo ? ' disabled' : ''}> Activo</label></td>
        <td>${fecha(u.ultimoAcceso)}</td>
        <td>${u.sesiones}</td>
        <td class="acciones-fila">
          <button type="button" class="boton boton-claro" data-clave-u="${u.id}">Nueva contraseña</button>
          ${u.sesiones ? `<button type="button" class="boton boton-claro" data-salir-u="${u.id}">Cerrar sesiones</button>` : ''}
          ${yo ? '' : `<button type="button" class="boton boton-peligro" data-borrar-u="${u.id}">Borrar</button>`}
        </td></tr>`; }).join('')}</tbody></table></div>`;
  const recargar = () => vistaUsuarios(ctx);
  const accion = async (fn, ok) => { try { await fn(); avisar(ok); recargar(); } catch (err) { avisar(err.message, true); if (err.bloqueado) recargar(); } };
  $('#nuevo-usuario').onclick = () => {
    const d = ventana('Nuevo usuario', `<form id="f-usuario" class="formulario"><div class="rejilla">
      <label class="campo">Nombre<input name="nombre" required></label>
      <label class="campo">Correo<input name="email" type="email" required></label>
      <label class="campo">Contraseña <small>(mínimo 8)</small><input name="clave" type="password" minlength="8" autocomplete="new-password" required></label>
      <label class="campo">Rol<select name="rol"><option value="asesor">Asesor</option><option value="admin">Administrador</option></select></label>
    </div><p class="error" role="alert"></p><div class="acciones"><button class="boton" type="submit">Crear usuario</button></div></form>`);
    const f = $('#f-usuario', d);
    f.onsubmit = async (e) => { e.preventDefault(); try { await api('/usuarios', { method: 'POST', body: Object.fromEntries(new FormData(f)) }); d.close(); avisar('Usuario creado.'); recargar(); } catch (err) { f.querySelector('.error').textContent = err.message; } };
  };
  for (const s of $$('[data-rol-u]', contenido)) s.onchange = () => accion(() => api(`/usuarios/${s.dataset.rolU}`, { method: 'PUT', body: { rol: s.value } }), 'Rol cambiado.');
  for (const c of $$('[data-activo-u]', contenido)) c.onchange = () => accion(() => api(`/usuarios/${c.dataset.activoU}`, { method: 'PUT', body: { activo: c.checked } }), c.checked ? 'Usuario activado.' : 'Usuario desactivado y sus sesiones cerradas.');
  for (const b of $$('[data-salir-u]', contenido)) b.onclick = () => accion(() => api(`/usuarios/${b.dataset.salirU}/cerrar-sesiones`, { method: 'POST' }), 'Sesiones cerradas.');
  for (const b of $$('[data-borrar-u]', contenido)) b.onclick = () => { if (confirm('¿Borrar este usuario?')) accion(() => api(`/usuarios/${b.dataset.borrarU}`, { method: 'DELETE' }), 'Usuario borrado.'); };
  for (const b of $$('[data-clave-u]', contenido)) {
    b.onclick = () => {
      const d = ventana('Nueva contraseña', `<form id="f-cl" class="formulario"><label class="campo">Contraseña nueva <small>(mínimo 8; se cierran sus sesiones abiertas)</small><input name="clave" type="password" minlength="8" autocomplete="new-password" required></label><p class="error" role="alert"></p><div class="acciones"><button class="boton" type="submit">Cambiar</button></div></form>`);
      const f = $('#f-cl', d);
      f.onsubmit = async (e) => { e.preventDefault(); try { await api(`/usuarios/${b.dataset.claveU}`, { method: 'PUT', body: { clave: f.clave.value } }); d.close(); avisar('Contraseña cambiada.'); recargar(); } catch (err) { f.querySelector('.error').textContent = err.message; } };
    };
  }
}

// ==================== SEGURIDAD ====================
let buscarActividad = '';
export async function vistaSeguridad(ctx) {
  const { contenido, api, avisar, esc } = ctx;
  const [sesiones, actividad] = await Promise.all([api('/seguridad/sesiones'), api(`/seguridad/actividad?q=${encodeURIComponent(buscarActividad)}`)]);
  const alerta = (a) => /fallido|Bloqueo|incorrecta/.test(a.accion);
  contenido.innerHTML = `${cabeza('Seguridad', 'Quién está conectado y todo lo que se ha hecho en el panel.')}
    <div class="tarjeta">
      <h2>Protecciones activas</h2>
      <ul class="lista-check">
        <li>La sesión se cierra tras 8 horas sin usar el panel, al cerrar el navegador y 20 segundos después de cerrar la pestaña.</li>
        <li>5 contraseñas equivocadas bloquean el ingreso por 5 minutos (por equipo y por cuenta).</li>
        <li>Contraseñas guardadas cifradas (scrypt); los datos y los tokens del bot se guardan cifrados.</li>
        <li>Usuarios y roles: los asesores no pueden cambiar la página ni la configuración.</li>
        <li>La sección Usuarios pide la contraseña otra vez y se cierra a los 10 minutos.</li>
        <li>El panel rechaza peticiones que vengan de otros sitios y no se puede mostrar dentro de otra página.</li>
        <li>Cambiar una contraseña o desactivar un usuario cierra sus sesiones abiertas.</li>
      </ul>
    </div>
    <div class="tarjeta">
      <h2>Sesiones abiertas (${sesiones.length})</h2>
      <div class="tabla-envoltura"><table><thead><tr><th>Usuario</th><th>Dispositivo</th><th>IP</th><th>Desde</th><th></th></tr></thead>
      <tbody>${sesiones.map((s) => `<tr><td><strong>${esc(s.usuario)}</strong>${s.esta ? '<small>Esta sesión</small>' : ''}</td><td>${esc(s.dispositivo)}</td><td>${esc(s.ip)}</td><td>${fecha(s.creada)}</td>
        <td>${s.esta ? '' : `<button type="button" class="boton boton-peligro" data-cerrar-s="${s.id}">Cerrar</button>`}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="tarjeta">
      <div class="tarjeta-cabeza"><h2>Registro de actividad</h2><input class="buscar" type="search" id="buscar-act" placeholder="Buscar en el registro" value="${esc(buscarActividad)}"></div>
      ${actividad.length ? `<div class="tabla-envoltura"><table><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué hizo</th><th>IP</th></tr></thead>
      <tbody>${actividad.map((a) => `<tr${alerta(a) ? ' class="fila-alerta"' : ''}><td>${fecha(a.fecha)}</td><td>${esc(a.usuario)}</td><td><strong>${esc(a.accion)}</strong>${a.detalle ? `<small>${esc(a.detalle)}</small>` : ''}</td><td>${esc(a.ip)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vacio">Nada todavía.</p>'}
    </div>`;
  for (const b of $$('[data-cerrar-s]', contenido)) b.onclick = async () => { try { await api(`/seguridad/sesiones/${b.dataset.cerrarS}`, { method: 'DELETE' }); avisar('Sesión cerrada.'); vistaSeguridad(ctx); } catch (err) { avisar(err.message, true); } };
  let espera;
  $('#buscar-act').oninput = (e) => { clearTimeout(espera); espera = setTimeout(() => { buscarActividad = e.target.value; vistaSeguridad(ctx).then(() => { const i = $('#buscar-act'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 300); };
}
