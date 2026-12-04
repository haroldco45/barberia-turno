// App del cliente — La Barbería
const $ = (s) => document.querySelector(s);
const st = { cfg: null, cli: JSON.parse(localStorage.getItem('barb_cliente') || 'null'), serv: null, fecha: null, hora: null, disp: null, paso: 1 };

function traducir() {
  document.querySelectorAll('[data-t]').forEach((e) => (e.textContent = B.t(e.dataset.t)));
}
function ir(v) {
  ['inicio', 'reservar', 'mis'].forEach((x) => $('#v-' + x).classList.toggle('oculto', x !== v));
  scrollTo({ top: 0, behavior: 'smooth' });
  if (v === 'reservar') paso(st.cli ? 2 : 1);
  if (v === 'mis') cargarMis();
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
}
function paso(n) {
  st.paso = n;
  for (let i = 1; i <= 5; i++) $('#p' + i).classList.toggle('oculto', i !== n);
  document.querySelectorAll('#pasos div').forEach((d, i) => d.classList.toggle('on', i < n));
  if (n === 1 && st.cli) { $('#cel').value = st.cli.celular; $('#nom').value = st.cli.nombre; $('#dir').value = st.cli.direccion || ''; $('#ciu').value = st.cli.ciudad || ''; }
  if (n === 2) pintarServicios();
  if (n === 3) pintarFechas();
  if (n === 4) pintarResumen();
}

/* ---------- Inicio ---------- */
function pintarInicio() {
  const c = st.cfg;
  $('#hNombre').textContent = c.nombre;
  $('#marca').innerHTML = B.esc(c.nombre).replace(/(\S+)$/, '<span>$1</span>');
  document.title = c.nombre + ' · ' + B.t('reservar');
  const act = c.servicios.filter((s) => s.activo !== false);
  $('#servsInicio').innerHTML = act.map((s) => tarjeta(s, null)).join('');
  $('#servsInicio').querySelectorAll('.serv').forEach((b) => (b.onclick = () => { st.serv = act.find((x) => x.id === b.dataset.id); ir('reservar'); if (st.cli) paso(3); }));
  const h = c.horario, dias = h.dias.map((d) => B.t('dias')[d]).join(' · ');
  const items = [...act.map((s) => `${B.esc(B.nombreServ(s))} <b>${B.plata(s.precio)}</b>`), `${dias} <b>${B.hora12(h.abre)} – ${B.hora12(h.cierra)}</b>`, `${B.esc(c.ciudad)} <b>${B.esc(c.eslogan || '')}</b>`];
  $('#ticker').innerHTML = [...items, ...items].map((x) => `<span>${x}</span>`).join('');
  $('#infoLocal').innerHTML = `<h3 class="oro" style="margin-bottom:8px">${B.esc(c.nombre)}</h3>
    <div class="fila"><span>${B.lang === 'en' ? 'Opening hours' : 'Horario'}</span><b>${dias}<br>${B.hora12(h.abre)} – ${B.hora12(h.cierra)}</b></div>
    ${c.direccion ? `<div class="fila"><span>${B.t('direccion')}</span><b>${B.esc(c.direccion)}, ${B.esc(c.ciudad)}</b></div>` : ''}
    ${c.whatsapp ? `<div class="fila"><span>WhatsApp</span><a href="https://wa.me/${waNum()}" target="_blank" rel="noopener">${B.esc(c.whatsapp)}</a></div>` : ''}`;
}
const waNum = () => { const n = String(st.cfg.whatsapp || '').replace(/\D/g, ''); return n.length === 10 ? '57' + n : n; };

function tarjeta(s, est) {
  const min = est ? est.minutos : s.minutos;
  return `<button class="serv${st.serv && st.serv.id === s.id ? ' sel' : ''}" data-id="${s.id}">
    <img src="${B.fotoServ(s.id)}" alt="${B.esc(B.nombreServ(s))}" loading="lazy">
    <div class="inf"><h3>${B.esc(B.nombreServ(s))}</h3>
    <div class="meta"><span>${min} ${B.t('minutos')}</span><span class="precio">${B.plata(s.precio)}</span></div>
    ${est && est.fuente === 'historial' ? `<span class="aprendido">${B.t('tiempoAprendido')}</span>` : ''}</div></button>`;
}

/* ---------- Paso 1: registro ---------- */
async function buscarPorCel() {
  const cel = $('#cel').value.replace(/\D/g, '');
  if (cel.length !== 10) return;
  try {
    const { cliente } = await B.api('cliente?cel=' + cel);
    if (cliente) { $('#nom').value = cliente.nombre; $('#dir').value = cliente.direccion || ''; $('#ciu').value = cliente.ciudad || ''; B.toast(B.t('hola') + ', ' + cliente.nombre, 'ok'); }
  } catch {}
}
async function guardarCliente() {
  const body = { celular: $('#cel').value, nombre: $('#nom').value, direccion: $('#dir').value, ciudad: $('#ciu').value || st.cfg.ciudad };
  $('#b1').disabled = true;
  try {
    const { cliente } = await B.api('cliente', { method: 'POST', body });
    st.cli = cliente; localStorage.setItem('barb_cliente', JSON.stringify(cliente));
    paso(st.serv ? 3 : 2);
  } catch (e) { B.toast(B.err(e), 'err'); }
  $('#b1').disabled = false;
}

/* ---------- Paso 2: servicio ---------- */
async function pintarServicios() {
  $('#saludo').textContent = st.cli.nombre.split(' ')[0];
  try { const { cliente } = await B.api('cliente?cel=' + st.cli.celular); if (cliente) { st.cli = cliente; localStorage.setItem('barb_cliente', JSON.stringify(cliente)); } else { st.cli = null; localStorage.removeItem('barb_cliente'); return paso(1); } } catch {}
  $('#regular').textContent = st.cli.visitas ? `· ${st.cli.regular ? B.t('cliente_regular') + ' · ' : ''}${st.cli.visitas} ${B.t('visitas')}` : '';
  const act = st.cfg.servicios.filter((s) => s.activo !== false);
  $('#servs').innerHTML = act.map((s) => tarjeta(s, st.cli.estimados && st.cli.estimados[s.id])).join('');
  $('#servs').querySelectorAll('.serv').forEach((b) => (b.onclick = () => { st.serv = act.find((x) => x.id === b.dataset.id); st.hora = null; paso(3); }));
}

/* ---------- Paso 3: fecha y hora ---------- */
function pintarFechas() {
  $('#servElegido').textContent = B.nombreServ(st.serv);
  const hoy = B.hoyCol(), c = st.cfg, out = [];
  for (let i = 0; i <= (c.diasAnticipacion || 15); i++) {
    const f = B.sumarDias(hoy, i), d = new Date(f + 'T12:00:00Z');
    const off = !c.horario.dias.includes(d.getUTCDay()) || (c.diasCerrados || []).includes(f);
    const etq = i === 0 ? B.t('hoy') : i === 1 ? B.t('manana') : B.t('dias')[d.getUTCDay()];
    out.push(`<button class="fch${off ? ' off' : ''}${f === st.fecha ? ' sel' : ''}" data-f="${f}" ${off ? 'disabled' : ''}><small>${etq}</small><b>${d.getUTCDate()}</b><small>${B.t('meses')[d.getUTCMonth()]}</small></button>`);
  }
  $('#fechas').innerHTML = out.join('');
  $('#fechas').querySelectorAll('.fch').forEach((b) => (b.onclick = () => elegirFecha(b.dataset.f)));
  const prim = st.fecha && !$(`.fch[data-f="${st.fecha}"]`)?.disabled ? st.fecha : $('#fechas .fch:not([disabled])')?.dataset.f;
  if (prim) elegirFecha(prim, true);
}
async function elegirFecha(f, auto) {
  st.fecha = f; st.hora = null; $('#b3').disabled = true;
  document.querySelectorAll('.fch').forEach((b) => b.classList.toggle('sel', b.dataset.f === f));
  $(`.fch[data-f="${f}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  $('#horas').innerHTML = '<div class="spin"></div>';
  try {
    const d = await B.api(`disponibilidad?fecha=${f}&servicio=${st.serv.id}&cel=${st.cli.celular}`);
    st.disp = d;
    $('#tMin').textContent = d.minutos + ' ' + B.t('minutos');
    $('#tFuente').textContent = d.fuente === 'historial' ? B.t('tiempoAprendido') : B.t('tiempoEstandar');
    if (d.cerrado) return ($('#horas').innerHTML = `<p class="mut">${B.t('cerrado')}</p>`);
    if (!d.slots.length) {
      const sig = auto && [...document.querySelectorAll('.fch:not([disabled])')].find((b) => b.dataset.f > f);
      if (sig) return elegirFecha(sig.dataset.f, true);
      return ($('#horas').innerHTML = `<p class="mut">${B.t('sinHoras')}</p>`);
    }
    $('#horas').innerHTML = `<div class="horas">${d.slots.map((h, i) => `<button class="hr" style="animation-delay:${Math.min(i * 25, 600)}ms" data-h="${h}">${B.hora12(h)}</button>`).join('')}</div>`;
    $('#horas').querySelectorAll('.hr').forEach((b) => (b.onclick = () => { st.hora = b.dataset.h; document.querySelectorAll('.hr').forEach((x) => x.classList.toggle('sel', x === b)); $('#b3').disabled = false; }));
  } catch (e) { $('#horas').innerHTML = `<p class="mut">${B.err(e)}</p>`; }
}

/* ---------- Paso 4 y 5 ---------- */
function filas() {
  return `<div class="fila"><span>${B.t('servicio')}</span><b>${B.esc(B.nombreServ(st.serv))}</b></div>
  <div class="fila"><span>${B.t('fecha')}</span><b>${B.fechaLarga(st.fecha)}</b></div>
  <div class="fila"><span>${B.t('hora')}</span><b>${B.hora12(st.hora)}</b></div>
  <div class="fila"><span>${B.t('duracion')}</span><b>${st.disp.minutos} ${B.t('minutos')}</b></div>
  <div class="fila"><span>${B.t('valor')}</span><b class="oro">${B.plata(st.serv.precio)}</b></div>
  <div class="fila"><span>${B.t('nombre')}</span><b>${B.esc(st.cli.nombre)}</b></div>`;
}
function pintarResumen() { $('#resumen').innerHTML = filas(); }
async function confirmar() {
  $('#b4').disabled = true;
  try {
    await B.api('turno', { method: 'POST', body: { celular: st.cli.celular, servicio: st.serv.id, fecha: st.fecha, hora: st.hora } });
    $('#tkFoto').style.backgroundImage = `url(${B.fotoServ(st.serv.id)})`;
    $('#tkDatos').innerHTML = filas();
    const msg = `Hola ${st.cfg.nombre}, reservé un turno por la app:\n${st.serv.nombre}\n${B.fechaLarga(st.fecha)} a las ${B.hora12(st.hora)}\nNombre: ${st.cli.nombre}\nCelular: ${st.cli.celular}`;
    const wa = waNum();
    $('#tkWa').classList.toggle('oculto', !wa);
    $('#tkWa').href = `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`;
    paso(5);
  } catch (e) {
    B.toast(B.err(e), 'err');
    if (e.message === 'hora_no_disponible') { paso(3); }
  }
  $('#b4').disabled = false;
}

/* ---------- Mis turnos ---------- */
async function cargarMis() {
  const box = $('#listaMis');
  if (!st.cli) return (box.innerHTML = `<p class="mut">${B.t('sinTurnos')}</p>`);
  box.innerHTML = '<div class="spin"></div>';
  try {
    const { turnos } = await B.api('mis-turnos?cel=' + st.cli.celular);
    if (!turnos.length) return (box.innerHTML = `<p class="mut">${B.t('sinTurnos')}</p>`);
    box.innerHTML = turnos.map((t, i) => `<div class="turno" style="animation-delay:${i * 50}ms">
      <div class="h">${B.hora12(t.hora).replace(' ', '<small>')}</small></div>
      <div><b>${B.esc(B.nombreServ(st.cfg.servicios.find((s) => s.id === t.servicio) || { nombre: t.servicioNombre }))}</b><div class="mut" style="font-size:13px">${B.fechaLarga(t.fecha)} · ${t.minutosReales || t.minutos} ${B.t('minutos')}</div></div>
      <div style="text-align:right"><span class="estado ${t.estado}">${B.t(t.estado)}</span>
      ${t.estado === 'pendiente' ? `<br><button class="btn rojo peq" style="margin-top:8px" data-k="${t.key}">${B.t('cancelar')}</button>` : ''}</div></div>`).join('');
    box.querySelectorAll('[data-k]').forEach((b) => (b.onclick = async () => {
      if (!confirm(B.t('cancelarSeguro'))) return;
      try { await B.api('cancelar', { method: 'POST', body: { celular: st.cli.celular, key: b.dataset.k } }); cargarMis(); } catch (e) { B.toast(B.err(e), 'err'); }
    }));
  } catch (e) { box.innerHTML = `<p class="mut">${B.err(e)}</p>`; }
}

/* ---------- Arranque ---------- */
async function iniciar() {
  traducir();
  try { st.cfg = (await B.api('config')).config; } catch (e) { B.toast(B.err(e), 'err'); return; }
  pintarInicio();
  const v = location.hash.replace('#', '');
  ir(['reservar', 'mis'].includes(v) ? v : 'inicio');
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-ir]'); if (a) { e.preventDefault(); ir(a.dataset.ir); }
  const at = e.target.closest('[data-atras]'); if (at) paso(Number(at.dataset.atras));
});
$('#marca').onclick = (e) => { e.preventDefault(); ir('inicio'); };
$('#btnLang').onclick = () => { B.setLang(B.lang === 'es' ? 'en' : 'es'); traducir(); pintarInicio(); if (!$('#v-reservar').classList.contains('oculto')) paso(st.paso); if (!$('#v-mis').classList.contains('oculto')) cargarMis(); };
$('#cel').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); if (e.target.value.length === 10) buscarPorCel(); });
$('#b1').onclick = guardarCliente;
$('#b3').onclick = () => paso(4);
$('#b4').onclick = confirmar;
$('#refMis').onclick = cargarMis;
$('#cambiar').onclick = (e) => { e.preventDefault(); st.cli = null; localStorage.removeItem('barb_cliente'); ['#cel', '#nom', '#dir', '#ciu'].forEach((s) => ($(s).value = '')); paso(1); };
iniciar();
