// API de la barbería — Netlify Functions + Netlify Blobs
// Vibras Positivas HM
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const config = { path: '/api/*' };

/* ---------------- Almacenamiento ---------------- */
// Importante: el store se abre de nuevo en cada petición (el token de Blobs vence).
async function abrirStore() {
  if (process.env.LOCAL_BLOBS) return storeLocal(process.env.LOCAL_BLOBS);
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name: 'barberia', consistency: 'strong' });
}
function storeLocal(dir) {
  const f = (k) => path.join(dir, encodeURIComponent(k) + '.json');
  return {
    async get(k) { try { return JSON.parse(await fs.readFile(f(k), 'utf8')); } catch { return null; } },
    async setJSON(k, v) { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(f(k), JSON.stringify(v)); },
    async delete(k) { try { await fs.unlink(f(k)); } catch {} },
    async list({ prefix = '' } = {}) {
      await fs.mkdir(dir, { recursive: true });
      const blobs = (await fs.readdir(dir)).map((n) => decodeURIComponent(n.replace(/\.json$/, '')))
        .filter((k) => k.startsWith(prefix)).map((key) => ({ key }));
      return { blobs };
    },
  };
}
const leer = (s, k) => s.get(k, { type: 'json' });

/* ---------------- Configuración por defecto ---------------- */
const CONFIG_BASE = {
  nombre: 'La Barbería',
  eslogan: 'Tu estilo, a tiempo',
  whatsapp: '',
  direccion: '',
  ciudad: 'Caucasia',
  horario: { dias: [1, 2, 3, 4, 5, 6], abre: '08:00', cierra: '19:00', descansoDesde: '12:00', descansoHasta: '13:00' },
  intervalo: 15,          // cada cuántos minutos se ofrece un turno
  sillas: 1,              // turnos al mismo tiempo (barberos/sillas)
  diasAnticipacion: 15,   // hasta cuántos días adelante se puede pedir
  visitasParaAprender: 2, // visitas medidas antes de usar el tiempo propio del cliente
  diasCerrados: [],       // fechas AAAA-MM-DD sin atención (festivos, vacaciones)
  servicios: [
    { id: 'corte', nombre: 'Corte de pelo', nombreEn: 'Haircut', precio: 20000, minutos: 30, activo: true },
    { id: 'barba', nombre: 'Arreglo de barba', nombreEn: 'Beard trim', precio: 12000, minutos: 20, activo: true },
    { id: 'mixto', nombre: 'Mixto: corte + barba', nombreEn: 'Combo: haircut + beard', precio: 28000, minutos: 45, activo: true, componentes: ['corte', 'barba'] },
  ],
};

async function cargarConfig(s) {
  const c = (await leer(s, 'config')) || {};
  return { ...CONFIG_BASE, ...c, horario: { ...CONFIG_BASE.horario, ...(c.horario || {}) }, servicios: c.servicios || CONFIG_BASE.servicios };
}
const configPublica = (c) => { const { claveHash, claveSal, ...r } = c; return r; };

/* ---------------- Utilidades de tiempo (Colombia, UTC-5 sin horario de verano) ---------------- */
function ahoraCol() {
  const d = new Date(Date.now() - 5 * 3600e3);
  return { fecha: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), iso: new Date().toISOString() };
}
const aMin = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + (b || 0); };
const aHora = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const diaSemana = (f) => new Date(f + 'T12:00:00Z').getUTCDay();
const sumarDias = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fechaOk = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f || '');
const limpiarCel = (c) => String(c || '').replace(/\D/g, '').slice(-10);

/* ---------------- Tiempo aprendido por cliente ---------------- */
function estimar(cliente, sid, cfg) {
  const serv = cfg.servicios.find((x) => x.id === sid);
  if (!serv) return null;
  const minVis = Math.max(1, Number(cfg.visitasParaAprender) || 2);
  const prom = (arr) => {
    const u = arr.slice(-5);
    return Math.max(10, Math.ceil(u.reduce((a, b) => a + b, 0) / u.length / 5) * 5);
  };
  const t = (cliente && cliente.tiempos) || {};
  const propio = t[sid] || [];
  if (propio.length >= minVis) return { minutos: prom(propio), fuente: 'historial', medidas: propio.length, estandar: serv.minutos };
  if (serv.componentes && serv.componentes.every((c) => (t[c] || []).length >= minVis)) {
    const m = serv.componentes.reduce((a, c) => a + prom(t[c]), 0);
    return { minutos: m, fuente: 'historial', medidas: 0, estandar: serv.minutos };
  }
  return { minutos: Number(serv.minutos) || 30, fuente: 'estandar', medidas: propio.length, estandar: serv.minutos };
}

/* ---------------- Turnos ---------------- */
const ACTIVOS = ['pendiente', 'en_servicio', 'terminado'];
async function turnosDe(s, fecha) {
  const { blobs } = await s.list({ prefix: `turnos/${fecha}/` });
  const arr = await Promise.all(blobs.map((b) => leer(s, b.key)));
  return arr.filter(Boolean).sort((a, b) => a.hora.localeCompare(b.hora));
}
async function turnosRango(s, desde, hasta) {
  const { blobs } = await s.list({ prefix: 'turnos/' });
  const claves = blobs.map((b) => b.key).filter((k) => { const f = k.split('/')[1]; return f >= desde && f <= hasta; });
  const arr = await Promise.all(claves.map((k) => leer(s, k)));
  return arr.filter(Boolean).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
}
const ocupa = (t) => Number(t.minutosReales || t.minutos || 30);

function libres(cfg, fecha, minutos, turnos, ignorarKey) {
  const h = cfg.horario;
  if (!h.dias.includes(diaSemana(fecha))) return { cerrado: true, slots: [] };
  if ((cfg.diasCerrados || []).includes(fecha)) return { cerrado: true, slots: [] };
  const ahora = ahoraCol();
  if (fecha < ahora.fecha) return { cerrado: false, slots: [] };
  const abre = aMin(h.abre), cierra = aMin(h.cierra);
  const dDesde = h.descansoDesde ? aMin(h.descansoDesde) : null, dHasta = h.descansoHasta ? aMin(h.descansoHasta) : null;
  const paso = Math.max(5, Number(cfg.intervalo) || 15);
  const sillas = Math.max(1, Number(cfg.sillas) || 1);
  const ocupados = turnos.filter((t) => ACTIVOS.includes(t.estado) && t.key !== ignorarKey)
    .map((t) => [aMin(t.hora), aMin(t.hora) + ocupa(t)]);
  const slots = [];
  for (let m = abre; m + minutos <= cierra; m += paso) {
    if (fecha === ahora.fecha && m < ahora.min + 10) continue;
    if (dDesde != null && dHasta != null && m < dHasta && m + minutos > dDesde) continue;
    const choques = ocupados.filter(([a, b]) => m < b && m + minutos > a).length;
    if (choques < sillas) slots.push(aHora(m));
  }
  return { cerrado: false, slots };
}

/* ---------------- Clientes ---------------- */
function resumenCliente(c, cfg) {
  if (!c) return null;
  const est = {};
  for (const sv of cfg.servicios) est[sv.id] = estimar(c, sv.id, cfg);
  return { nombre: c.nombre, celular: c.celular, direccion: c.direccion, ciudad: c.ciudad, visitas: c.visitas || 0, regular: (c.visitas || 0) >= 3, estimados: est };
}

/* ---------------- Seguridad admin ---------------- */
const hash = (clave, sal) => crypto.createHash('sha256').update(sal + '|' + clave).digest('hex');
// Clave maestra de rescate: variable de entorno CLAVE_MAESTRA en Netlify
function esMaestra(clave) {
  const m = (process.env.CLAVE_MAESTRA || '').trim();
  if (!m || !clave || m.length < 4) return false;
  const a = Buffer.from(hash(clave, 'm')), b = Buffer.from(hash(m, 'm'));
  return crypto.timingSafeEqual(a, b);
}
function claveValida(cfg, clave) {
  if (esMaestra(clave)) return true;
  if (!cfg.claveHash || !clave) return false;
  const a = Buffer.from(hash(clave, cfg.claveSal)), b = Buffer.from(cfg.claveHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------------- Respuestas ---------------- */
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const error = (msg, status = 400) => json({ error: msg }, status);
const nuevoId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

/* ---------------- Crear turno (cliente o admin) ---------------- */
async function crearTurno(s, cfg, { cel, servicio, fecha, hora, forzar, origen }) {
  const cliente = await leer(s, `clientes/${cel}`);
  if (!cliente) return { error: 'cliente_no_existe' };
  const sv = cfg.servicios.find((x) => x.id === servicio && x.activo !== false);
  if (!sv) return { error: 'servicio_invalido' };
  if (!fechaOk(fecha) || !/^\d{2}:\d{2}$/.test(hora || '')) return { error: 'fecha_invalida' };
  const hoy = ahoraCol().fecha;
  if (!forzar && (fecha < hoy || fecha > sumarDias(hoy, Number(cfg.diasAnticipacion) || 15))) return { error: 'fecha_fuera_de_rango' };
  const est = estimar(cliente, servicio, cfg);
  const delDia = await turnosDe(s, fecha);
  if (!forzar) {
    if (delDia.some((t) => t.celular === cel && t.estado === 'pendiente')) return { error: 'ya_tiene_turno_ese_dia' };
    const { slots } = libres(cfg, fecha, est.minutos, delDia);
    if (!slots.includes(hora)) return { error: 'hora_no_disponible' };
  }
  const id = nuevoId();
  const key = `turnos/${fecha}/${id}`;
  const turno = {
    key, id, fecha, hora, celular: cel, nombre: cliente.nombre, direccion: cliente.direccion, ciudad: cliente.ciudad,
    servicio, servicioNombre: sv.nombre, precio: Number(sv.precio) || 0,
    minutos: est.minutos, fuenteTiempo: est.fuente, estado: 'pendiente', origen: origen || 'cliente', creado: new Date().toISOString(),
  };
  await s.setJSON(key, turno);
  cliente.turnos = [...(cliente.turnos || []), key].slice(-60);
  await s.setJSON(`clientes/${cel}`, cliente);
  return { turno };
}

/* ---------------- Rutas ---------------- */
export default async (req) => {
  try {
    const url = new URL(req.url);
    const ruta = url.pathname.replace(/^\/(\.netlify\/functions\/)?api\/?/, '').replace(/\/$/, '');
    const q = url.searchParams;
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const s = await abrirStore();
    const cfg = await cargarConfig(s);

    /* ----- Público ----- */
    if (ruta === 'config') return json({ config: configPublica(cfg), ahora: ahoraCol() });

    if (ruta === 'cliente' && req.method === 'GET') {
      const cel = limpiarCel(q.get('cel'));
      const c = cel.length === 10 ? await leer(s, `clientes/${cel}`) : null;
      return json({ cliente: resumenCliente(c, cfg) });
    }
    if (ruta === 'cliente' && req.method === 'POST') {
      const cel = limpiarCel(body.celular);
      const nombre = String(body.nombre || '').trim().slice(0, 80);
      if (cel.length !== 10) return error('celular_invalido');
      if (nombre.length < 3) return error('nombre_invalido');
      const prev = (await leer(s, `clientes/${cel}`)) || { creado: new Date().toISOString(), visitas: 0, tiempos: {}, turnos: [] };
      const c = { ...prev, celular: cel, nombre, direccion: String(body.direccion || '').trim().slice(0, 120), ciudad: String(body.ciudad || '').trim().slice(0, 60), actualizado: new Date().toISOString() };
      await s.setJSON(`clientes/${cel}`, c);
      return json({ cliente: resumenCliente(c, cfg) });
    }

    if (ruta === 'disponibilidad') {
      const fecha = q.get('fecha'), sid = q.get('servicio'), cel = limpiarCel(q.get('cel'));
      if (!fechaOk(fecha)) return error('fecha_invalida');
      const c = cel ? await leer(s, `clientes/${cel}`) : null;
      const est = estimar(c, sid, cfg);
      if (!est) return error('servicio_invalido');
      const r = libres(cfg, fecha, est.minutos, await turnosDe(s, fecha));
      return json({ ...est, ...r });
    }

    if (ruta === 'turno' && req.method === 'POST') {
      const r = await crearTurno(s, cfg, { cel: limpiarCel(body.celular), servicio: body.servicio, fecha: body.fecha, hora: body.hora });
      return r.error ? error(r.error, 409) : json(r);
    }

    if (ruta === 'mis-turnos') {
      const cel = limpiarCel(q.get('cel'));
      const c = await leer(s, `clientes/${cel}`);
      if (!c) return json({ turnos: [] });
      const arr = (await Promise.all((c.turnos || []).slice(-20).map((k) => leer(s, k)))).filter(Boolean);
      arr.sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
      return json({ turnos: arr.map(({ direccion, ...t }) => t) });
    }

    if (ruta === 'cancelar' && req.method === 'POST') {
      const cel = limpiarCel(body.celular);
      const t = String(body.key || '').startsWith('turnos/') ? await leer(s, body.key) : null;
      if (!t || t.celular !== cel) return error('no_encontrado', 404);
      if (t.estado !== 'pendiente') return error('no_se_puede_cancelar', 409);
      t.estado = 'cancelado'; t.canceladoPor = 'cliente'; t.cancelado = new Date().toISOString();
      await s.setJSON(t.key, t);
      return json({ turno: t });
    }

    /* ----- Administrador ----- */
    if (ruta.startsWith('admin')) {
      const sub = ruta.slice(6);
      if (sub === 'estado') return json({ configurado: !!cfg.claveHash });
      if (sub === 'login') {
        const clave = String(body.clave || '').trim();
        if (esMaestra(clave)) return json({ ok: true, maestra: true });
        if (!cfg.claveHash) {
          if (clave.length < 4) return error('clave_corta');
          const sal = crypto.randomBytes(8).toString('hex');
          await s.setJSON('config', { ...(await leer(s, 'config') || {}), claveSal: sal, claveHash: hash(clave, sal) });
          return json({ ok: true, creada: true });
        }
        return claveValida(cfg, clave) ? json({ ok: true }) : error('clave_incorrecta', 401);
      }
      if (!claveValida(cfg, (req.headers.get('x-clave') || '').trim())) return error('no_autorizado', 401);

      if (sub === 'resumen') {
        const fecha = fechaOk(q.get('fecha')) ? q.get('fecha') : ahoraCol().fecha;
        return json({ fecha, turnos: await turnosDe(s, fecha), ahora: ahoraCol() });
      }
      if (sub === 'turnos') {
        const hoy = ahoraCol().fecha;
        const desde = fechaOk(q.get('desde')) ? q.get('desde') : sumarDias(hoy, -30);
        const hasta = fechaOk(q.get('hasta')) ? q.get('hasta') : sumarDias(hoy, 30);
        return json({ desde, hasta, turnos: await turnosRango(s, desde, hasta) });
      }
      if (sub === 'turno-accion' && req.method === 'POST') {
        const t = String(body.key || '').startsWith('turnos/') ? await leer(s, body.key) : null;
        if (!t) return error('no_encontrado', 404);
        const ahora = new Date().toISOString();
        const a = body.accion;
        const c = await leer(s, `clientes/${t.celular}`);
        const registrarTiempo = (min, sumarVisita) => {
          if (!c) return;
          c.tiempos = c.tiempos || {};
          c.tiempos[t.servicio] = [...(c.tiempos[t.servicio] || []), min].slice(-10);
          if (sumarVisita) { c.visitas = (c.visitas || 0) + 1; c.ultimaVisita = t.fecha; }
        };
        if (a === 'iniciar') { if (t.estado !== 'pendiente') return error('estado_invalido', 409); t.estado = 'en_servicio'; t.inicioReal = ahora; }
        else if (a === 'terminar') {
          if (t.estado !== 'en_servicio' && t.estado !== 'pendiente') return error('estado_invalido', 409);
          const ini = t.inicioReal ? new Date(t.inicioReal) : null;
          let min = Number(body.minutos) || (ini ? Math.round((Date.now() - ini) / 60000) : t.minutos);
          min = Math.min(240, Math.max(1, min));
          t.estado = 'terminado'; t.finReal = ahora; t.minutosReales = min;
          if (body.precio != null && body.precio !== '') t.precio = Number(body.precio) || 0;
          registrarTiempo(min, true);
        } else if (a === 'ajustar') {
          if (t.estado !== 'terminado') return error('estado_invalido', 409);
          const min = Math.min(240, Math.max(1, Number(body.minutos) || 0));
          if (c && c.tiempos && c.tiempos[t.servicio]) {
            const arr = c.tiempos[t.servicio]; const i = arr.lastIndexOf(t.minutosReales);
            if (i >= 0) arr[i] = min;
          }
          t.minutosReales = min;
          if (body.precio != null && body.precio !== '') t.precio = Number(body.precio) || 0;
        } else if (a === 'no_vino') { if (t.estado !== 'pendiente') return error('estado_invalido', 409); t.estado = 'no_vino'; if (c) c.faltas = (c.faltas || 0) + 1; }
        else if (a === 'cancelar') { if (!['pendiente', 'en_servicio'].includes(t.estado)) return error('estado_invalido', 409); t.estado = 'cancelado'; t.canceladoPor = 'admin'; t.cancelado = ahora; }
        else if (a === 'reabrir') {
          if (t.estado === 'no_vino' && c) c.faltas = Math.max(0, (c.faltas || 0) - 1);
          if (t.estado === 'terminado' && c) {
            const arr = (c.tiempos || {})[t.servicio] || []; const i = arr.lastIndexOf(t.minutosReales);
            if (i >= 0) arr.splice(i, 1);
            c.visitas = Math.max(0, (c.visitas || 0) - 1);
          }
          t.estado = 'pendiente'; delete t.inicioReal; delete t.finReal; delete t.minutosReales;
        } else return error('accion_invalida');
        await s.setJSON(t.key, t);
        if (c) await s.setJSON(`clientes/${t.celular}`, c);
        return json({ turno: t });
      }
      if (sub === 'turno-nuevo' && req.method === 'POST') {
        const cel = limpiarCel(body.celular);
        if (cel.length !== 10) return error('celular_invalido');
        if (!(await leer(s, `clientes/${cel}`))) {
          if (String(body.nombre || '').trim().length < 3) return error('nombre_invalido');
          await s.setJSON(`clientes/${cel}`, { celular: cel, nombre: String(body.nombre).trim(), direccion: body.direccion || '', ciudad: body.ciudad || '', creado: new Date().toISOString(), visitas: 0, tiempos: {}, turnos: [] });
        }
        const r = await crearTurno(s, cfg, { cel, servicio: body.servicio, fecha: body.fecha, hora: body.hora, forzar: !!body.forzar, origen: 'admin' });
        return r.error ? error(r.error, 409) : json(r);
      }
      if (sub === 'clientes') {
        const { blobs } = await s.list({ prefix: 'clientes/' });
        const arr = (await Promise.all(blobs.map((b) => leer(s, b.key)))).filter(Boolean);
        return json({ clientes: arr.map((c) => ({ ...resumenCliente(c, cfg), faltas: c.faltas || 0, ultimaVisita: c.ultimaVisita || null, creado: c.creado, tiempos: c.tiempos || {} })) });
      }
      if (sub === 'cliente' && req.method === 'POST') {
        const cel = limpiarCel(body.celular);
        const c = await leer(s, `clientes/${cel}`);
        if (!c) return error('no_encontrado', 404);
        for (const k of ['nombre', 'direccion', 'ciudad']) if (body[k] != null) c[k] = String(body[k]).trim();
        if (body.borrarTiempos) c.tiempos = {};
        await s.setJSON(`clientes/${cel}`, c);
        return json({ ok: true });
      }
      if (sub === 'config' && req.method === 'POST') {
        const prev = (await leer(s, 'config')) || {};
        const n = body.config || {};
        const limpio = {
          nombre: String(n.nombre ?? cfg.nombre).slice(0, 60), eslogan: String(n.eslogan ?? cfg.eslogan).slice(0, 80),
          whatsapp: String(n.whatsapp ?? cfg.whatsapp).replace(/\D/g, '').slice(0, 13),
          direccion: String(n.direccion ?? cfg.direccion).slice(0, 120), ciudad: String(n.ciudad ?? cfg.ciudad).slice(0, 60),
          horario: { ...cfg.horario, ...(n.horario || {}) },
          intervalo: Number(n.intervalo ?? cfg.intervalo), sillas: Number(n.sillas ?? cfg.sillas),
          diasAnticipacion: Number(n.diasAnticipacion ?? cfg.diasAnticipacion), visitasParaAprender: Number(n.visitasParaAprender ?? cfg.visitasParaAprender),
          diasCerrados: (n.diasCerrados ?? cfg.diasCerrados).filter(fechaOk),
          servicios: (n.servicios || cfg.servicios).map((x) => ({ ...x, precio: Number(x.precio) || 0, minutos: Math.max(5, Number(x.minutos) || 30) })),
        };
        await s.setJSON('config', { ...prev, ...limpio });
        return json({ config: configPublica(await cargarConfig(s)) });
      }
      if (sub === 'clave' && req.method === 'POST') {
        const nueva = String(body.nueva || '').trim();
        if (nueva.length < 4) return error('clave_corta');
        const sal = crypto.randomBytes(8).toString('hex');
        await s.setJSON('config', { ...((await leer(s, 'config')) || {}), claveSal: sal, claveHash: hash(nueva, sal) });
        return json({ ok: true });
      }
      if (sub === 'backup') {
        const { blobs } = await s.list();
        const datos = {};
        await Promise.all(blobs.map(async (b) => { datos[b.key] = await leer(s, b.key); }));
        return json({ app: 'barberia-vibras', version: 1, generado: new Date().toISOString(), datos });
      }
      if (sub === 'restaurar' && req.method === 'POST') {
        const b = body.backup;
        if (!b || b.app !== 'barberia-vibras' || typeof b.datos !== 'object') return error('backup_invalido');
        const { blobs } = await s.list();
        const actualCfg = await leer(s, 'config');
        await Promise.all(blobs.map((x) => s.delete(x.key)));
        await Promise.all(Object.entries(b.datos).filter(([k]) => k === 'config' || k.startsWith('clientes/') || k.startsWith('turnos/')).map(([k, v]) => s.setJSON(k, v)));
        // La clave actual se conserva para no quedar por fuera
        const nc = (await leer(s, 'config')) || {};
        if (actualCfg && actualCfg.claveHash) await s.setJSON('config', { ...nc, claveHash: actualCfg.claveHash, claveSal: actualCfg.claveSal });
        return json({ ok: true, registros: Object.keys(b.datos).length });
      }
      return error('ruta_admin_no_existe', 404);
    }
    return error('ruta_no_existe', 404);
  } catch (e) {
    console.error(e);
    return error('error_servidor: ' + e.message, 500);
  }
};
