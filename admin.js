// App del administrador — La Barbería
const $ = (s) => document.querySelector(s);
const L = (es, en) => (B.lang === 'en' ? en : es);
const A = { clave: sessionStorage.getItem('barb_clave') || localStorage.getItem('barb_clave') || '', cfg: null, tab: 'agenda', fecha: B.hoyCol(), reloj: null, cache: {} };
const api = (r, o = {}) => B.api('admin/' + r, { ...o, clave: A.clave });
const ESTADOS = () => ({ pendiente: L('Pendiente', 'Pending'), en_servicio: L('En servicio', 'In service'), terminado: L('Atendido', 'Done'), cancelado: L('Cancelado', 'Cancelled'), no_vino: L('No asistió', 'No-show') });
const nomServ = (id) => { const s = A.cfg.servicios.find((x) => x.id === id); return s ? B.nombreServ(s) : id; };
const ERR = { clave_incorrecta: ['Clave incorrecta', 'Wrong password'], clave_corta: ['La clave debe tener mínimo 4 caracteres', 'Password must be at least 4 characters'], no_autorizado: ['Sesión vencida, entra de nuevo', 'Session expired'], hora_no_disponible: ['Esa hora está ocupada (marca "Forzar" para meterlo igual)', 'That time is taken (tick "Force" to book anyway)'], ya_tiene_turno_ese_dia: ['Ese cliente ya tiene turno ese día', 'Client already booked that day'], celular_invalido: ['Celular de 10 dígitos', '10-digit mobile'], nombre_invalido: ['Escribe el nombre', 'Type the name'], backup_invalido: ['Ese archivo no es un backup de esta app', 'Not a backup of this app'], red: ['Sin conexión', 'No connection'] };
const msgErr = (e) => { if (e.status === 401 && e.message === 'no_autorizado') salir(); const m = ERR[e.message]; return m ? L(m[0], m[1]) : e.message; };

/* ---------- Login ---------- */
async function pintarLogin() {
  $('#lgLang').textContent = L('English', 'Español');
  $('#lgVolver').textContent = L('Ir a la app de clientes', 'Go to client app');
  $('#lgLbl').textContent = L('Clave', 'Password'); $('#lgVer').textContent = L('Mostrar la clave', 'Show password');
  try {
    const { configurado } = await B.api('admin/estado');
    A.primeraVez = !configurado;
    $('#lgTit').textContent = configurado ? L('Administrador', 'Admin') : L('Crea tu clave', 'Create your password');
    $('#lgTxt').textContent = configurado ? L('Entra con tu clave de administrador.', 'Sign in with your admin password.') : L('Primera vez: escribe la clave que usarás para administrar la barbería.', 'First time: type the password you will use to manage the shop.');
    $('#entrar').textContent = configurado ? L('Entrar', 'Sign in') : L('Crear clave y entrar', 'Create and sign in');
  } catch (e) { B.toast(msgErr(e), 'err'); }
}
async function entrar() {
  const c = $('#clave').value.trim();
  try {
    const r = await B.api('admin/login', { method: 'POST', body: { clave: c } });
    A.clave = c; localStorage.setItem('barb_clave', c);
    if (r.creada) B.toast(L('Clave creada. Guárdala bien.', 'Password created. Keep it safe.'), 'ok');
    if (r.maestra) { A.tab = 'ajustes'; setTimeout(() => B.toast(L('Entraste con la clave maestra. Pon una clave nueva abajo.', 'Signed in with master key. Set a new password below.'), 'ok'), 600); }
    abrirApp();
  } catch (e) { B.toast(msgErr(e), 'err'); }
}
function salir() { localStorage.removeItem('barb_clave'); sessionStorage.removeItem('barb_clave'); A.clave = ''; $('#app').classList.add('oculto'); $('#login').classList.remove('oculto'); pintarLogin(); }

async function abrirApp() {
  try { A.cfg = (await B.api('config')).config; await api('resumen'); }
  catch (e) { if (e.status === 401) return salir(); }
  $('#login').classList.add('oculto'); $('#app').classList.remove('oculto');
  pintarMarco();
}
function pintarMarco() {
  $('#marca').innerHTML = B.esc(A.cfg.nombre).replace(/(\S+)$/, '<span>$1</span>') + ' <small class="mut" style="font:12px Inter;text-transform:none">Admin</small>';
  $('#bLang').textContent = L('English', 'Español'); $('#salir').textContent = L('Salir', 'Sign out');
  const tabs = [['agenda', L('Agenda', 'Schedule')], ['historico', L('Histórico', 'History')], ['clientes', L('Clientes', 'Clients')], ['informes', L('Informes', 'Reports')], ['ajustes', L('Ajustes', 'Settings')], ['backup', 'Backup']];
  $('#tabs').innerHTML = tabs.map(([k, n]) => `<button data-tab="${k}" class="${A.tab === k ? 'on' : ''}">${n}</button>`).join('');
  $('#tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { A.tab = b.dataset.tab; pintarMarco(); }));
  clearInterval(A.reloj);
  ({ agenda, historico, clientes, informes, ajustes, backup })[A.tab]();
}
function cabeceraImpresion(tit, sub) { $('#prTit').textContent = A.cfg.nombre + ' · ' + tit; $('#prSub').textContent = sub + ' · ' + L('Impreso', 'Printed') + ': ' + new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' }); }

/* ---------- AGENDA ---------- */
async function agenda() {
  const T = $('#tab');
  T.innerHTML = `<div class="filtros no-print">
    <div><label>${L('Día', 'Day')}</label><input type="date" id="agF" value="${A.fecha}"></div>
    <button class="btn sec peq" id="agHoy">${L('Hoy', 'Today')}</button>
    <button class="btn sec peq" id="agRef">${L('Actualizar', 'Refresh')}</button>
    <button class="btn sec peq" id="agImp">${L('Imprimir', 'Print')}</button>
    <button class="btn peq" id="agNuevo">${L('Nuevo turno', 'New booking')}</button></div>
    <div id="agForm"></div><div class="kpis" id="agK"></div><div id="agL"><div class="spin"></div></div>`;
  $('#agF').onchange = (e) => { A.fecha = e.target.value; agenda(); };
  $('#agHoy').onclick = () => { A.fecha = B.hoyCol(); agenda(); };
  $('#agRef').onclick = agenda;
  $('#agImp').onclick = () => { cabeceraImpresion(L('Agenda', 'Schedule'), B.fechaLarga(A.fecha)); print(); };
  $('#agNuevo').onclick = formNuevo;
  try {
    const { turnos } = await api('resumen?fecha=' + A.fecha);
    const at = turnos.filter((t) => t.estado === 'terminado');
    const pend = turnos.filter((t) => ['pendiente', 'en_servicio'].includes(t.estado));
    const ing = at.reduce((a, t) => a + (t.precio || 0), 0);
    const proy = pend.reduce((a, t) => a + (t.precio || 0), 0);
    $('#agK').innerHTML = [[turnos.filter((t) => !['cancelado'].includes(t.estado)).length, L('Turnos', 'Bookings')], [at.length, L('Atendidos', 'Done')], [pend.length, L('Por atender', 'Waiting')], [B.plata(ing), L('Ingresos', 'Revenue')], [B.plata(proy), L('Por cobrar', 'Expected')]]
      .map(([v, n], i) => `<div class="kpi" style="animation-delay:${i * 60}ms"><b>${v}</b><span>${n}</span></div>`).join('');
    if (!turnos.length) return ($('#agL').innerHTML = `<div class="panel centro mut">${L('No hay turnos este día.', 'No bookings this day.')}</div>`);
    const E = ESTADOS();
    $('#agL').innerHTML = turnos.map((t, i) => {
      const fin = B.hora12(minAHora(horaAMin(t.hora) + (t.minutosReales || t.minutos)));
      return `<div class="ag ${t.estado}" style="animation-delay:${i * 40}ms">
      <div class="h">${B.hora12(t.hora)}<small>${L('hasta', 'to')} ${fin}</small></div>
      <div><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b style="font-size:16px">${B.esc(t.nombre)}</b><span class="estado ${t.estado}">${E[t.estado]}</span></div>
      <div class="mut" style="font-size:13px">${B.esc(nomServ(t.servicio))} · ${B.plata(t.precio)} · <a href="tel:${t.celular}">${t.celular}</a> · ${B.esc([t.direccion, t.ciudad].filter(Boolean).join(', '))}</div>
      <div class="mut" style="font-size:13px">${L('Tiempo previsto', 'Planned')}: <b class="oro">${t.minutos} min</b> (${t.fuenteTiempo === 'historial' ? L('aprendido del cliente', 'learned from client') : L('estándar', 'standard')})${t.minutosReales ? ` · ${L('Real', 'Actual')}: <b>${t.minutosReales} min</b>` : ''}${t.origen === 'admin' ? ' · ' + L('puesto por admin', 'added by admin') : ''}</div>
      ${t.estado === 'en_servicio' ? `<div style="margin-top:8px"><span class="reloj" data-ini="${t.inicioReal}" data-prev="${t.minutos}">00:00</span><div class="barra"><i data-bar="${t.inicioReal}" data-prev="${t.minutos}"></i></div></div>` : ''}
      <div class="acciones no-print">${botones(t)}</div></div></div>`;
    }).join('');
    $('#agL').querySelectorAll('[data-acc]').forEach((b) => (b.onclick = () => accion(b.dataset.key, b.dataset.acc)));
    const tick = () => document.querySelectorAll('[data-ini]').forEach((r) => {
      const s = Math.max(0, Math.floor((Date.now() - new Date(r.dataset.ini)) / 1000));
      r.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
      const bar = r.parentElement.querySelector('i'); const p = Math.min(100, (s / 60 / r.dataset.prev) * 100);
      bar.style.width = p + '%'; bar.style.background = s / 60 > r.dataset.prev ? 'var(--rojo)' : '';
    });
    tick(); A.reloj = setInterval(tick, 1000);
  } catch (e) { $('#agL').innerHTML = `<p class="mut">${msgErr(e)}</p>`; }
}
const horaAMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const minAHora = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
function botones(t) {
  const b = (acc, txt, cls = 'sec') => `<button class="btn ${cls} peq" data-key="${t.key}" data-acc="${acc}">${txt}</button>`;
  const wa = `<a class="btn wa peq" target="_blank" rel="noopener" href="https://wa.me/57${t.celular}?text=${encodeURIComponent(`Hola ${t.nombre}, te recordamos tu turno en ${A.cfg.nombre}: ${nomServ(t.servicio)} el ${B.fechaLarga(t.fecha)} a las ${B.hora12(t.hora)}.`)}">WhatsApp</a>`;
  if (t.estado === 'pendiente') return b('iniciar', L('Iniciar servicio', 'Start'), '') + b('terminar', L('Terminar', 'Finish')) + b('no_vino', L('No vino', 'No-show')) + b('cancelar', L('Cancelar', 'Cancel'), 'rojo') + wa;
  if (t.estado === 'en_servicio') return b('terminar', L('Terminar servicio', 'Finish'), '') + b('reabrir', L('Deshacer', 'Undo')) + b('cancelar', L('Cancelar', 'Cancel'), 'rojo');
  if (t.estado === 'terminado') return b('ajustar', L('Corregir tiempo/valor', 'Fix time/price')) + b('reabrir', L('Deshacer', 'Undo'));
  return b('reabrir', L('Reactivar', 'Reopen'));
}
async function accion(key, acc) {
  const body = { key, accion: acc };
  if (acc === 'cancelar' && !confirm(L('¿Cancelar este turno?', 'Cancel this booking?'))) return;
  if (acc === 'terminar') {
    const t = (await api('resumen?fecha=' + key.split('/')[1])).turnos.find((x) => x.key === key);
    if (!t.inicioReal) { const m = prompt(L('No se marcó el inicio. ¿Cuántos minutos duró el servicio?', 'Start was not marked. How many minutes did it take?'), t.minutos); if (m === null) return; body.minutos = Number(m); }
  }
  if (acc === 'ajustar') {
    const m = prompt(L('Minutos reales del servicio:', 'Actual minutes:')); if (m === null) return; body.minutos = Number(m);
    const p = prompt(L('Valor cobrado (deja vacío para no cambiar):', 'Price charged (blank = keep):'), ''); if (p) body.precio = Number(p.replace(/\D/g, ''));
  }
  try { await api('turno-accion', { method: 'POST', body }); B.toast(L('Listo', 'Done'), 'ok'); agenda(); } catch (e) { B.toast(msgErr(e), 'err'); }
}
function formNuevo() {
  const f = $('#agForm');
  if (f.innerHTML) return (f.innerHTML = '');
  f.innerHTML = `<div class="panel vista"><h3 style="margin-bottom:6px">${L('Nuevo turno (cliente en el local o por llamada)', 'New booking (walk-in or phone)')}</h3>
  <div class="grid2"><div><label>${L('Celular', 'Mobile')}</label><input id="nCel" inputmode="numeric" maxlength="10"></div><div><label>${L('Nombre', 'Name')}</label><input id="nNom"></div>
  <div><label>${L('Dirección', 'Address')}</label><input id="nDir"></div><div><label>${L('Ciudad', 'City')}</label><input id="nCiu" value="${B.esc(A.cfg.ciudad)}"></div>
  <div><label>${L('Servicio', 'Service')}</label><select id="nSer">${A.cfg.servicios.filter((s) => s.activo !== false).map((s) => `<option value="${s.id}">${B.esc(B.nombreServ(s))}</option>`).join('')}</select></div>
  <div><label>${L('Fecha', 'Date')}</label><input type="date" id="nFec" value="${A.fecha}"></div></div>
  <label>${L('Hora libre', 'Free time')} <span id="nInfo" class="oro"></span></label><select id="nHor"></select>
  <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="nFor" style="width:auto"> ${L('Forzar (meterlo aunque la hora esté ocupada o fuera del horario)', 'Force (book even if busy or outside hours)')}</label>
  <div id="nHorLibre" class="oculto"><label>${L('Hora manual', 'Manual time')}</label><input type="time" id="nHorM"></div>
  <button class="btn" id="nGuardar" style="margin-top:14px">${L('Guardar turno', 'Save booking')}</button></div>`;
  const cargarHoras = async () => {
    const cel = $('#nCel').value.replace(/\D/g, '');
    try {
      const d = await B.api(`disponibilidad?fecha=${$('#nFec').value}&servicio=${$('#nSer').value}&cel=${cel}`);
      $('#nInfo').textContent = `· ${d.minutos} min ${d.fuente === 'historial' ? L('(aprendido)', '(learned)') : ''}`;
      $('#nHor').innerHTML = d.slots.length ? d.slots.map((h) => `<option value="${h}">${B.hora12(h)}</option>`).join('') : `<option value="">${L('Sin horas libres', 'No free times')}</option>`;
    } catch (e) { B.toast(msgErr(e), 'err'); }
  };
  $('#nCel').oninput = async (e) => {
    e.target.value = e.target.value.replace(/\D/g, '');
    if (e.target.value.length === 10) { const { cliente } = await B.api('cliente?cel=' + e.target.value); if (cliente) { $('#nNom').value = cliente.nombre; $('#nDir').value = cliente.direccion || ''; $('#nCiu').value = cliente.ciudad || ''; } cargarHoras(); }
  };
  $('#nSer').onchange = cargarHoras; $('#nFec').onchange = cargarHoras;
  $('#nFor').onchange = (e) => $('#nHorLibre').classList.toggle('oculto', !e.target.checked);
  $('#nGuardar').onclick = async () => {
    const forzar = $('#nFor').checked;
    const body = { celular: $('#nCel').value, nombre: $('#nNom').value, direccion: $('#nDir').value, ciudad: $('#nCiu').value, servicio: $('#nSer').value, fecha: $('#nFec').value, hora: forzar && $('#nHorM').value ? $('#nHorM').value : $('#nHor').value, forzar };
    if (!body.hora) return B.toast(L('Elige una hora', 'Pick a time'), 'err');
    try { await api('turno-nuevo', { method: 'POST', body }); B.toast(L('Turno guardado', 'Booking saved'), 'ok'); A.fecha = body.fecha; agenda(); } catch (e) { B.toast(msgErr(e), 'err'); }
  };
  cargarHoras();
}

/* ---------- HISTÓRICO ---------- */
async function traerTurnos(desde, hasta) { return (await api(`turnos?desde=${desde}&hasta=${hasta}`)).turnos; }
async function historico() {
  const hoy = B.hoyCol();
  A.hDesde = A.hDesde || B.sumarDias(hoy, -30); A.hHasta = A.hHasta || B.sumarDias(hoy, 15);
  const E = ESTADOS();
  $('#tab').innerHTML = `<div class="filtros">
    <div><label>${L('Desde', 'From')}</label><input type="date" id="hD" value="${A.hDesde}"></div>
    <div><label>${L('Hasta', 'To')}</label><input type="date" id="hH" value="${A.hHasta}"></div>
    <div><label>${L('Estado', 'Status')}</label><select id="hE"><option value="">${L('Todos', 'All')}</option>${Object.entries(E).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
    <div><label>${L('Servicio', 'Service')}</label><select id="hS"><option value="">${L('Todos', 'All')}</option>${A.cfg.servicios.map((s) => `<option value="${s.id}">${B.esc(B.nombreServ(s))}</option>`).join('')}</select></div>
    <div><label>${L('Buscar cliente', 'Search client')}</label><input id="hB" placeholder="${L('nombre o celular', 'name or mobile')}"></div></div>
    <div class="no-print" style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap"><button class="btn sec peq" id="hImp">${L('Imprimir', 'Print')}</button><button class="btn sec peq" id="hCsv">${L('Descargar Excel (CSV)', 'Download CSV')}</button><span class="mut" id="hCuenta" style="align-self:center"></span></div>
    <div class="panel tabla" id="hT"><div class="spin"></div></div>`;
  let datos = [];
  const filtrar = () => {
    const e = $('#hE').value, s = $('#hS').value, b = $('#hB').value.toLowerCase();
    return datos.filter((t) => (!e || t.estado === e) && (!s || t.servicio === s) && (!b || t.nombre.toLowerCase().includes(b) || t.celular.includes(b)));
  };
  const pintar = () => {
    const f = filtrar();
    $('#hCuenta').textContent = `${f.length} ${L('turnos', 'bookings')} · ${B.plata(f.filter((t) => t.estado === 'terminado').reduce((a, t) => a + t.precio, 0))} ${L('cobrados', 'charged')}`;
    $('#hT').innerHTML = f.length ? `<table><thead><tr><th>${L('Fecha', 'Date')}</th><th>${L('Hora', 'Time')}</th><th>${L('Cliente', 'Client')}</th><th>${L('Celular', 'Mobile')}</th><th>${L('Servicio', 'Service')}</th><th>${L('Previsto', 'Planned')}</th><th>${L('Real', 'Actual')}</th><th>${L('Valor', 'Price')}</th><th>${L('Estado', 'Status')}</th></tr></thead><tbody>
      ${f.map((t) => `<tr><td>${t.fecha}</td><td>${B.hora12(t.hora)}</td><td>${B.esc(t.nombre)}</td><td>${t.celular}</td><td>${B.esc(nomServ(t.servicio))}</td><td>${t.minutos} min</td><td>${t.minutosReales ? t.minutosReales + ' min' : '—'}</td><td>${B.plata(t.precio)}</td><td><span class="estado ${t.estado}">${E[t.estado]}</span></td></tr>`).join('')}</tbody></table>` : `<p class="mut centro">${L('Sin resultados', 'No results')}</p>`;
  };
  const cargar = async () => { A.hDesde = $('#hD').value; A.hHasta = $('#hH').value; $('#hT').innerHTML = '<div class="spin"></div>'; try { datos = (await traerTurnos(A.hDesde, A.hHasta)).reverse(); pintar(); } catch (e) { $('#hT').innerHTML = msgErr(e); } };
  $('#hD').onchange = cargar; $('#hH').onchange = cargar; $('#hE').onchange = pintar; $('#hS').onchange = pintar; $('#hB').oninput = pintar;
  $('#hImp').onclick = () => { cabeceraImpresion(L('Histórico de turnos', 'Booking history'), `${A.hDesde} – ${A.hHasta}`); print(); };
  $('#hCsv').onclick = () => csv(filtrar(), `historico-${A.hDesde}-a-${A.hHasta}.csv`);
  cargar();
}
function csv(arr, nombre) {
  const E = ESTADOS();
  const filas = [['Fecha', 'Hora', 'Cliente', 'Celular', 'Dirección', 'Ciudad', 'Servicio', 'Min previstos', 'Min reales', 'Valor', 'Estado', 'Origen']]
    .concat(arr.map((t) => [t.fecha, t.hora, t.nombre, t.celular, t.direccion || '', t.ciudad || '', nomServ(t.servicio), t.minutos, t.minutosReales || '', t.precio, E[t.estado], t.origen]));
  const txt = '﻿' + filas.map((f) => f.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  descargar(new Blob([txt], { type: 'text/csv;charset=utf-8' }), nombre);
}
function descargar(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

/* ---------- CLIENTES ---------- */
async function clientes() {
  $('#tab').innerHTML = `<div class="filtros"><div><label>${L('Buscar', 'Search')}</label><input id="cB" placeholder="${L('nombre, celular o ciudad', 'name, mobile or city')}"></div>
  <div><label>${L('Ordenar', 'Sort')}</label><select id="cO"><option value="visitas">${L('Más visitas', 'Most visits')}</option><option value="nombre">${L('Nombre', 'Name')}</option><option value="ultima">${L('Última visita', 'Last visit')}</option></select></div>
  <button class="btn sec peq no-print" id="cImp">${L('Imprimir', 'Print')}</button></div>
  <p class="mut no-print" style="margin-bottom:10px">${L(`El tiempo aprendido se usa cuando el cliente tiene ${A.cfg.visitasParaAprender} o más servicios medidos (Iniciar → Terminar). Es el promedio de sus últimas 5 visitas.`, `Learned time is used once the client has ${A.cfg.visitasParaAprender}+ measured services (Start → Finish). It is the average of the last 5.`)}</p>
  <div class="panel tabla" id="cT"><div class="spin"></div></div>`;
  let lista = [];
  const pintar = () => {
    const b = $('#cB').value.toLowerCase(), o = $('#cO').value;
    const f = lista.filter((c) => !b || c.nombre.toLowerCase().includes(b) || c.celular.includes(b) || (c.ciudad || '').toLowerCase().includes(b))
      .sort((a, z) => o === 'nombre' ? a.nombre.localeCompare(z.nombre) : o === 'ultima' ? String(z.ultimaVisita).localeCompare(String(a.ultimaVisita)) : z.visitas - a.visitas);
    $('#cT').innerHTML = `<table><thead><tr><th>${L('Cliente', 'Client')}</th><th>${L('Celular', 'Mobile')}</th><th>${L('Ciudad', 'City')}</th><th>${L('Visitas', 'Visits')}</th><th>${L('Faltas', 'No-shows')}</th>${A.cfg.servicios.map((s) => `<th>${B.esc(B.nombreServ(s))}</th>`).join('')}<th>${L('Última', 'Last')}</th><th class="no-print"></th></tr></thead><tbody>
    ${f.map((c) => `<tr><td><b>${B.esc(c.nombre)}</b>${c.regular ? ` <span class="estado terminado">${L('Regular', 'Regular')}</span>` : ''}<div class="mut" style="font-size:12px">${B.esc(c.direccion || '')}</div></td><td>${c.celular}</td><td>${B.esc(c.ciudad || '')}</td><td>${c.visitas}</td><td>${c.faltas}</td>
    ${A.cfg.servicios.map((s) => { const e = c.estimados[s.id]; const n = (c.tiempos[s.id] || []).length; return `<td>${e.fuente === 'historial' ? `<b class="oro">${e.minutos} min</b>` : `<span class="mut">${e.minutos} min</span>`}<div class="mut" style="font-size:11px">${n} ${L('medidas', 'measured')}</div></td>`; }).join('')}
    <td>${c.ultimaVisita || '—'}</td><td class="no-print"><button class="btn sec peq" data-ed="${c.celular}">${L('Editar', 'Edit')}</button></td></tr>`).join('')}</tbody></table>`;
    $('#cT').querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => editarCliente(lista.find((c) => c.celular === b.dataset.ed))));
    if (!f.length) $('#cT').innerHTML = `<p class="mut centro">${L('Sin clientes todavía', 'No clients yet')}</p>`;
  };
  $('#cB').oninput = pintar; $('#cO').onchange = pintar;
  $('#cImp').onclick = () => { cabeceraImpresion(L('Clientes', 'Clients'), `${lista.length} ${L('clientes', 'clients')}`); print(); };
  try { lista = (await api('clientes')).clientes; pintar(); } catch (e) { $('#cT').innerHTML = msgErr(e); }
}
async function editarCliente(c) {
  const nombre = prompt(L('Nombre:', 'Name:'), c.nombre); if (nombre === null) return;
  const direccion = prompt(L('Dirección:', 'Address:'), c.direccion || ''); if (direccion === null) return;
  const ciudad = prompt(L('Ciudad:', 'City:'), c.ciudad || ''); if (ciudad === null) return;
  const borrarTiempos = confirm(L('¿Borrar los tiempos aprendidos de este cliente? (Aceptar = borrar, Cancelar = dejarlos)', 'Erase learned times for this client? (OK = erase)'));
  try { await api('cliente', { method: 'POST', body: { celular: c.celular, nombre, direccion, ciudad, borrarTiempos } }); B.toast(L('Cliente actualizado', 'Client updated'), 'ok'); clientes(); } catch (e) { B.toast(msgErr(e), 'err'); }
}

/* ---------- INFORMES ---------- */
async function informes() {
  const hoy = B.hoyCol();
  A.iDesde = A.iDesde || hoy.slice(0, 8) + '01'; A.iHasta = A.iHasta || hoy;
  $('#tab').innerHTML = `<div class="filtros"><div><label>${L('Desde', 'From')}</label><input type="date" id="iD" value="${A.iDesde}"></div><div><label>${L('Hasta', 'To')}</label><input type="date" id="iH" value="${A.iHasta}"></div>
  <button class="btn sec peq" data-r="hoy">${L('Hoy', 'Today')}</button><button class="btn sec peq" data-r="sem">${L('7 días', '7 days')}</button><button class="btn sec peq" data-r="mes">${L('Este mes', 'This month')}</button><button class="btn sec peq" data-r="ano">${L('Este año', 'This year')}</button>
  <button class="btn peq" id="iImp">${L('Imprimir informe', 'Print report')}</button></div><div id="iC"><div class="spin"></div></div>`;
  const cargar = async () => {
    A.iDesde = $('#iD').value; A.iHasta = $('#iH').value;
    $('#iC').innerHTML = '<div class="spin"></div>';
    try { pintarInforme(await traerTurnos(A.iDesde, A.iHasta)); } catch (e) { $('#iC').innerHTML = msgErr(e); }
  };
  $('#iD').onchange = cargar; $('#iH').onchange = cargar;
  document.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => {
    const r = b.dataset.r; $('#iH').value = hoy;
    $('#iD').value = r === 'hoy' ? hoy : r === 'sem' ? B.sumarDias(hoy, -6) : r === 'mes' ? hoy.slice(0, 8) + '01' : hoy.slice(0, 5) + '01-01';
    cargar();
  }));
  $('#iImp').onclick = () => { cabeceraImpresion(L('Informe', 'Report'), `${A.iDesde} – ${A.iHasta}`); print(); };
  cargar();
}
function pintarInforme(ts) {
  const at = ts.filter((t) => t.estado === 'terminado');
  const ing = at.reduce((a, t) => a + (t.precio || 0), 0);
  const faltas = ts.filter((t) => t.estado === 'no_vino').length, canc = ts.filter((t) => t.estado === 'cancelado').length;
  const base = at.length + faltas;
  const minTot = at.reduce((a, t) => a + (t.minutosReales || 0), 0);
  const porServ = A.cfg.servicios.map((s) => {
    const x = at.filter((t) => t.servicio === s.id);
    const prom = x.length ? Math.round(x.reduce((a, t) => a + (t.minutosReales || 0), 0) / x.length) : 0;
    return { s, n: x.length, ing: x.reduce((a, t) => a + t.precio, 0), prom };
  });
  const dias = {}; at.forEach((t) => (dias[t.fecha] = (dias[t.fecha] || 0) + t.precio));
  const lDias = Object.entries(dias).sort().slice(-31), maxD = Math.max(1, ...lDias.map((d) => d[1]));
  const horas = {}; ts.filter((t) => t.estado !== 'cancelado').forEach((t) => { const h = t.hora.slice(0, 2); horas[h] = (horas[h] || 0) + 1; });
  const lHoras = Object.entries(horas).sort(), maxH = Math.max(1, ...lHoras.map((h) => h[1]));
  const cli = {}; at.forEach((t) => { const c = (cli[t.celular] = cli[t.celular] || { nombre: t.nombre, n: 0, ing: 0 }); c.n++; c.ing += t.precio; });
  const top = Object.values(cli).sort((a, b) => b.n - a.n || b.ing - a.ing).slice(0, 10);
  const maxS = Math.max(1, ...porServ.map((p) => p.n));
  $('#iC').innerHTML = `<div class="kpis">${[[B.plata(ing), L('Ingresos', 'Revenue')], [at.length, L('Servicios atendidos', 'Services done')], [at.length ? B.plata(Math.round(ing / at.length)) : '$0', L('Ticket promedio', 'Avg ticket')], [Math.round(minTot / 60) + ' h', L('Horas de silla', 'Chair hours')], [base ? Math.round((at.length / base) * 100) + '%' : '—', L('Asistencia', 'Attendance')], [faltas, L('No asistieron', 'No-shows')], [canc, L('Cancelados', 'Cancelled')], [Object.keys(cli).length, L('Clientes atendidos', 'Clients served')]]
    .map(([v, n], i) => `<div class="kpi" style="animation-delay:${i * 50}ms"><b>${v}</b><span>${n}</span></div>`).join('')}</div>
  <div class="panel"><h3 style="margin-bottom:10px">${L('Por servicio', 'By service')}</h3><table><thead><tr><th>${L('Servicio', 'Service')}</th><th>${L('Cantidad', 'Count')}</th><th>${L('Ingresos', 'Revenue')}</th><th>${L('Tiempo estándar', 'Standard time')}</th><th>${L('Tiempo real promedio', 'Avg actual time')}</th></tr></thead><tbody>
  ${porServ.map((p) => `<tr><td><b>${B.esc(B.nombreServ(p.s))}</b><div class="barra"><i style="width:${(p.n / maxS) * 100}%"></i></div></td><td>${p.n}</td><td>${B.plata(p.ing)}</td><td>${p.s.minutos} min</td><td>${p.prom ? `<b class="${p.prom > p.s.minutos ? '' : 'oro'}">${p.prom} min</b>${p.prom > p.s.minutos + 4 ? ` <span class="mut" style="font-size:12px">${L('(más que el estándar: considera subirlo)', '(above standard)')}</span>` : ''}` : '—'}</td></tr>`).join('')}</tbody></table></div>
  <div class="panel"><h3>${L('Ingresos por día', 'Revenue per day')}</h3>${lDias.length ? `<div class="barras" style="margin-bottom:22px">${lDias.map(([f, v], i) => `<div title="${f}: ${B.plata(v)}" style="height:${(v / maxD) * 100}%;animation-delay:${i * 30}ms"><span>${f.slice(8)}</span></div>`).join('')}</div>` : `<p class="mut">${L('Sin datos', 'No data')}</p>`}</div>
  <div class="panel"><h3>${L('Horas más pedidas', 'Busiest hours')}</h3>${lHoras.length ? `<div class="barras" style="margin-bottom:22px">${lHoras.map(([h, v], i) => `<div title="${h}:00 → ${v}" style="height:${(v / maxH) * 100}%;animation-delay:${i * 40}ms"><span>${B.hora12(h + ':00').replace(':00', '')}</span></div>`).join('')}</div>` : `<p class="mut">${L('Sin datos', 'No data')}</p>`}</div>
  <div class="panel"><h3 style="margin-bottom:10px">${L('Mejores clientes', 'Top clients')}</h3>${top.length ? `<table><thead><tr><th>#</th><th>${L('Cliente', 'Client')}</th><th>${L('Servicios', 'Services')}</th><th>${L('Total', 'Total')}</th></tr></thead><tbody>${top.map((c, i) => `<tr><td>${i + 1}</td><td>${B.esc(c.nombre)}</td><td>${c.n}</td><td>${B.plata(c.ing)}</td></tr>`).join('')}</tbody></table>` : `<p class="mut">${L('Sin datos', 'No data')}</p>`}</div>`;
}

/* ---------- AJUSTES ---------- */
function ajustes() {
  const c = A.cfg, h = c.horario;
  $('#tab').innerHTML = `<div class="panel"><h3>${L('Negocio', 'Business')}</h3><div class="grid2">
    <div><label>${L('Nombre de la barbería', 'Shop name')}</label><input id="aNom" value="${B.esc(c.nombre)}"></div>
    <div><label>${L('Frase', 'Tagline')}</label><input id="aEsl" value="${B.esc(c.eslogan || '')}"></div>
    <div><label>WhatsApp</label><input id="aWa" inputmode="numeric" value="${B.esc(c.whatsapp || '')}" placeholder="3001234567"></div>
    <div><label>${L('Dirección', 'Address')}</label><input id="aDir" value="${B.esc(c.direccion || '')}"></div>
    <div><label>${L('Ciudad', 'City')}</label><input id="aCiu" value="${B.esc(c.ciudad || '')}"></div></div></div>
  <div class="panel"><h3>${L('Servicios: valor y tiempo estándar', 'Services: price and standard time')}</h3>
    <p class="mut" style="font-size:13px;margin:4px 0 10px">${L('El tiempo estándar se usa con clientes nuevos. Con los regulares, la app usa el tiempo que aprendió de ellos.', 'Standard time is used for new clients. For regulars, the app uses their learned time.')}</p>
    <div id="aServs">${c.servicios.map((s, i) => `<div class="serv-ed" data-i="${i}">
      <div><label>${L('Nombre', 'Name')}</label><input data-k="nombre" value="${B.esc(s.nombre)}"></div><div><label>${L('Nombre en inglés', 'English name')}</label><input data-k="nombreEn" value="${B.esc(s.nombreEn || '')}"></div>
      <div><label>${L('Valor $', 'Price $')}</label><input data-k="precio" inputmode="numeric" value="${s.precio}"></div><div><label>${L('Minutos', 'Minutes')}</label><input data-k="minutos" inputmode="numeric" value="${s.minutos}"></div>
      <label style="display:flex;gap:6px;align-items:center;margin-bottom:12px"><input type="checkbox" data-k="activo" style="width:auto" ${s.activo !== false ? 'checked' : ''}> ${L('Activo', 'Active')}</label></div>`).join('')}</div></div>
  <div class="panel"><h3>${L('Horario y turnos', 'Hours and booking')}</h3>
    <label>${L('Días de atención', 'Open days')}</label><div class="dias">${B.t('dias').map((d, i) => `<label><input type="checkbox" class="aDia" value="${i}" ${h.dias.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
    <div class="grid2"><div><label>${L('Abre', 'Opens')}</label><input type="time" id="aAbre" value="${h.abre}"></div><div><label>${L('Cierra', 'Closes')}</label><input type="time" id="aCierra" value="${h.cierra}"></div>
    <div><label>${L('Descanso desde (vacío = sin descanso)', 'Break from (blank = none)')}</label><input type="time" id="aDd" value="${h.descansoDesde || ''}"></div><div><label>${L('Descanso hasta', 'Break to')}</label><input type="time" id="aDh" value="${h.descansoHasta || ''}"></div>
    <div><label>${L('Ofrecer turnos cada (min)', 'Offer slots every (min)')}</label><input id="aInt" inputmode="numeric" value="${c.intervalo}"></div><div><label>${L('Sillas / barberos al tiempo', 'Chairs / barbers at once')}</label><input id="aSil" inputmode="numeric" value="${c.sillas}"></div>
    <div><label>${L('Días hacia adelante para reservar', 'Days ahead for booking')}</label><input id="aAnt" inputmode="numeric" value="${c.diasAnticipacion}"></div><div><label>${L('Visitas medidas para aprender el tiempo', 'Measured visits to learn time')}</label><input id="aApr" inputmode="numeric" value="${c.visitasParaAprender}"></div></div>
    <label>${L('Días cerrados (festivos, vacaciones) — uno por línea AAAA-MM-DD', 'Closed dates — one per line YYYY-MM-DD')}</label><textarea id="aCer" rows="3">${(c.diasCerrados || []).join('\n')}</textarea></div>
  <button class="btn" id="aGuardar" style="width:100%">${L('Guardar ajustes', 'Save settings')}</button>
  <div class="panel" style="margin-top:16px"><h3>${L('Cambiar clave de administrador', 'Change admin password')}</h3><label>${L('Nueva clave', 'New password')}</label><input id="aClave" type="password"><button class="btn sec" id="aCambiar" style="margin-top:12px">${L('Cambiar clave', 'Change password')}</button></div>`;
  $('#aGuardar').onclick = async () => {
    const servicios = [...document.querySelectorAll('.serv-ed')].map((r) => {
      const s = { ...c.servicios[r.dataset.i] };
      r.querySelectorAll('[data-k]').forEach((i) => (s[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.dataset.k === 'precio' || i.dataset.k === 'minutos' ? Number(i.value.replace(/\D/g, '')) : i.value.trim()));
      return s;
    });
    const config = {
      nombre: $('#aNom').value.trim() || 'La Barbería', eslogan: $('#aEsl').value.trim(), whatsapp: $('#aWa').value, direccion: $('#aDir').value.trim(), ciudad: $('#aCiu').value.trim(),
      horario: { dias: [...document.querySelectorAll('.aDia:checked')].map((x) => Number(x.value)), abre: $('#aAbre').value, cierra: $('#aCierra').value, descansoDesde: $('#aDd').value, descansoHasta: $('#aDh').value },
      intervalo: Number($('#aInt').value), sillas: Number($('#aSil').value), diasAnticipacion: Number($('#aAnt').value), visitasParaAprender: Number($('#aApr').value),
      diasCerrados: $('#aCer').value.split(/\s+/).filter(Boolean), servicios,
    };
    try { A.cfg = (await api('config', { method: 'POST', body: { config } })).config; B.toast(L('Ajustes guardados', 'Settings saved'), 'ok'); pintarMarco(); } catch (e) { B.toast(msgErr(e), 'err'); }
  };
  $('#aCambiar').onclick = async () => {
    const n = $('#aClave').value.trim();
    try { await api('clave', { method: 'POST', body: { nueva: n } }); A.clave = n; localStorage.setItem('barb_clave', n); $('#aClave').value = ''; B.toast(L('Clave cambiada', 'Password changed'), 'ok'); } catch (e) { B.toast(msgErr(e), 'err'); }
  };
}

/* ---------- BACKUP ---------- */
function backup() {
  $('#tab').innerHTML = `<div class="panel"><h3>${L('Copia de seguridad', 'Backup')}</h3><p class="mut" style="margin:6px 0 14px">${L('Descarga todo (ajustes, clientes, tiempos aprendidos y turnos) en un archivo. Guárdalo en el celular, el correo o Drive. Recomendado: una vez por semana.', 'Download everything (settings, clients, learned times, bookings) in one file. Recommended weekly.')}</p>
  <button class="btn" id="bDesc">${L('Descargar backup completo', 'Download full backup')}</button> <button class="btn sec" id="bCsv">${L('Descargar todos los turnos (Excel CSV)', 'Download all bookings (CSV)')}</button></div>
  <div class="panel"><h3>${L('Restaurar', 'Restore')}</h3><p class="mut" style="margin:6px 0 14px">${L('Reemplaza los datos actuales por los del archivo. Tu clave actual se conserva.', 'Replaces current data with the file. Your current password is kept.')}</p>
  <input type="file" id="bArch" accept=".json,application/json"><button class="btn rojo" id="bRest" style="margin-top:12px">${L('Restaurar desde archivo', 'Restore from file')}</button></div>`;
  $('#bDesc').onclick = async () => {
    try { const d = await api('backup'); descargar(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), `backup-barberia-${B.hoyCol()}.json`); B.toast(L('Backup descargado', 'Backup downloaded'), 'ok'); } catch (e) { B.toast(msgErr(e), 'err'); }
  };
  $('#bCsv').onclick = async () => { try { csv(await traerTurnos('2000-01-01', '2100-12-31'), `turnos-barberia-${B.hoyCol()}.csv`); } catch (e) { B.toast(msgErr(e), 'err'); } };
  $('#bRest').onclick = async () => {
    const f = $('#bArch').files[0]; if (!f) return B.toast(L('Elige el archivo', 'Choose the file'), 'err');
    if (!confirm(L('Esto reemplaza TODOS los datos actuales. ¿Seguir?', 'This replaces ALL current data. Continue?'))) return;
    try { const backup = JSON.parse(await f.text()); const r = await api('restaurar', { method: 'POST', body: { backup } }); A.cfg = (await B.api('config')).config; B.toast(L(`Restaurado: ${r.registros} registros`, `Restored: ${r.registros} records`), 'ok'); }
    catch (e) { B.toast(e instanceof SyntaxError ? L('Archivo dañado', 'Corrupt file') : msgErr(e), 'err'); }
  };
}

/* ---------- Arranque ---------- */
$('#entrar').onclick = entrar;
$('#verClave').onchange = (e) => ($('#clave').type = e.target.checked ? 'text' : 'password');
$('#clave').addEventListener('keydown', (e) => { if (e.key === 'Enter') entrar(); });
$('#salir').onclick = salir;
const cambiarIdioma = (e) => { e && e.preventDefault(); B.setLang(B.lang === 'es' ? 'en' : 'es'); if (A.cfg && A.clave) pintarMarco(); else pintarLogin(); };
$('#bLang').onclick = cambiarIdioma; $('#lgLang').onclick = cambiarIdioma;
if (A.clave) abrirApp(); else pintarLogin();
