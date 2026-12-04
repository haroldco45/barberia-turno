// Utilidades compartidas — La Barbería (Vibras Positivas HM)
const ES = {
  inicio: 'Inicio', reservar: 'Reservar turno', misTurnos: 'Mis turnos', idioma: 'English',
  heroTitulo: 'Tu estilo, a tiempo', heroTexto: 'Pide tu turno en segundos. La app aprende cuánto dura tu servicio y te da la hora exacta.',
  empezar: 'Pedir mi turno', paso1: 'Tus datos', paso2: 'Servicio', paso3: 'Fecha y hora', paso4: 'Confirmar',
  nombre: 'Nombre completo', celular: 'Celular', direccion: 'Dirección', ciudad: 'Ciudad', continuar: 'Continuar', atras: 'Atrás',
  hola: 'Hola', noEresTu: '¿No eres tú? Cambiar', eligeServicio: 'Elige tu servicio', minutos: 'min', tuTiempo: 'Tu tiempo',
  tiempoAprendido: 'Calculado con tus visitas anteriores', tiempoEstandar: 'Tiempo estándar del servicio',
  eligeFecha: 'Elige el día', eligeHora: 'Elige la hora', sinHoras: 'No hay horas libres este día. Prueba otro.', cerrado: 'Ese día no atendemos.',
  confirmar: 'Confirmar turno', resumen: 'Resumen', servicio: 'Servicio', fecha: 'Fecha', hora: 'Hora', duracion: 'Duración', valor: 'Valor',
  listo: '¡Turno reservado!', listoTexto: 'Te esperamos. Llega 5 minutos antes.', avisarWa: 'Avisar por WhatsApp', otroTurno: 'Pedir otro turno',
  cancelar: 'Cancelar', cancelarSeguro: '¿Seguro que quieres cancelar este turno?', sinTurnos: 'Aún no tienes turnos.', cargando: 'Cargando…',
  pendiente: 'Pendiente', en_servicio: 'En servicio', terminado: 'Atendido', cancelado: 'Cancelado', no_vino: 'No asistió',
  cliente_regular: 'Cliente regular', visitas: 'visitas', hoy: 'Hoy', manana: 'Mañana', registrate: 'Regístrate una sola vez',
  hecho: 'Hecho por Vibras Positivas HM', actualizar: 'Actualizar',
  e_celular_invalido: 'El celular debe tener 10 dígitos.', e_nombre_invalido: 'Escribe tu nombre completo.',
  e_hora_no_disponible: 'Esa hora acaba de ocuparse. Elige otra.', e_ya_tiene_turno_ese_dia: 'Ya tienes un turno pendiente ese día.',
  e_fecha_fuera_de_rango: 'Esa fecha no está disponible.', e_red: 'Sin conexión. Intenta de nuevo.',
  dias: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], meses: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
};
const EN = {
  inicio: 'Home', reservar: 'Book', misTurnos: 'My bookings', idioma: 'Español',
  heroTitulo: 'Your style, on time', heroTexto: 'Book in seconds. The app learns how long your service takes and gives you the exact time.',
  empezar: 'Book now', paso1: 'Your details', paso2: 'Service', paso3: 'Date & time', paso4: 'Confirm',
  nombre: 'Full name', celular: 'Mobile', direccion: 'Address', ciudad: 'City', continuar: 'Continue', atras: 'Back',
  hola: 'Hi', noEresTu: 'Not you? Change', eligeServicio: 'Choose your service', minutos: 'min', tuTiempo: 'Your time',
  tiempoAprendido: 'Based on your previous visits', tiempoEstandar: 'Standard service time',
  eligeFecha: 'Pick a day', eligeHora: 'Pick a time', sinHoras: 'No free times this day. Try another.', cerrado: 'We are closed that day.',
  confirmar: 'Confirm booking', resumen: 'Summary', servicio: 'Service', fecha: 'Date', hora: 'Time', duracion: 'Duration', valor: 'Price',
  listo: 'Booked!', listoTexto: 'See you soon. Please arrive 5 minutes early.', avisarWa: 'Notify on WhatsApp', otroTurno: 'Book another',
  cancelar: 'Cancel', cancelarSeguro: 'Cancel this booking?', sinTurnos: 'No bookings yet.', cargando: 'Loading…',
  pendiente: 'Pending', en_servicio: 'In service', terminado: 'Done', cancelado: 'Cancelled', no_vino: 'No-show',
  cliente_regular: 'Regular client', visitas: 'visits', hoy: 'Today', manana: 'Tomorrow', registrate: 'Sign up just once',
  hecho: 'Made by Vibras Positivas HM', actualizar: 'Refresh',
  e_celular_invalido: 'Mobile number must have 10 digits.', e_nombre_invalido: 'Please type your full name.',
  e_hora_no_disponible: 'That time was just taken. Pick another.', e_ya_tiene_turno_ese_dia: 'You already have a pending booking that day.',
  e_fecha_fuera_de_rango: 'That date is not available.', e_red: 'No connection. Try again.',
  dias: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], meses: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const B = {
  lang: localStorage.getItem('barb_lang') || 'es',
  t(k) { return (this.lang === 'en' ? EN : ES)[k] ?? ES[k] ?? k; },
  setLang(l) { this.lang = l; localStorage.setItem('barb_lang', l); document.documentElement.lang = l; },
  async api(ruta, { method = 'GET', body, clave } = {}) {
    const h = { 'content-type': 'application/json' };
    if (clave) h['x-clave'] = clave;
    let r;
    try { r = await fetch('/api/' + ruta, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw new Error('red'); }
    const d = await r.json().catch(() => ({ error: 'red' }));
    if (!r.ok) { const e = new Error(d.error || 'error'); e.status = r.status; throw e; }
    return d;
  },
  err(e) { const k = 'e_' + e.message; const v = B.t(k); return v === k ? e.message : v; },
  plata: (n) => '$' + Number(n || 0).toLocaleString('es-CO'),
  // Hora real de Colombia (UTC-5)
  hoyCol() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); },
  sumarDias(f, n) { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); },
  fechaLarga(f) { const d = new Date(f + 'T12:00:00Z'); return `${B.t('dias')[d.getUTCDay()]} ${d.getUTCDate()} ${B.t('meses')[d.getUTCMonth()]} ${d.getUTCFullYear()}`; },
  hora12(h) { const [a, m] = h.split(':').map(Number); return `${((a + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${a < 12 ? 'a. m.' : 'p. m.'}`; },
  nombreServ(s) { return B.lang === 'en' && s.nombreEn ? s.nombreEn : s.nombre; },
  esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  toast(msg, tipo = '') {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.className = 'toast on ' + tipo; clearTimeout(t._h); t._h = setTimeout(() => (t.className = 'toast'), 3200);
  },
  fotoServ: (id) => ({ corte: 'img/corte.jpg', barba: 'img/barba.jpg', mixto: 'img/mixto.jpg' }[id] || 'img/hero2.jpg'),
};
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
document.documentElement.lang = B.lang;
