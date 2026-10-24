/*
 * HeliosApp · lógica pura (zonas CREG, ranking, reportes, puntos, sorteo y acciones).
 * Sin dependencias. Funciona en Node (require) y en el navegador (window.HeliosLogic).
 * El tiempo, el azar y los ids se inyectan por `ctx`, así todo es determinista y probable.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HeliosLogic = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Límites de zona (Resolución CREG 101 120 de 2026). Únicas constantes de negocio.
  const LIMITE_AHORRO = 0.90;
  const LIMITE_RECARGO = 1.10;
  const UMBRAL_REPORTES = 2;
  const PIN_ADMIN_DEMO = '1234';
  const TAMANOS = ['pequena', 'mediana', 'grande'];
  const MOTIVOS = ['foto_no_corresponde', 'hora_sospechosa', 'otro'];
  const MAX_FOTO_CHARS = 2000000; // ~1,5 MB en base64

  const redondear = (x, d) => { const f = Math.pow(10, d); return Math.round(x * f) / f; };

  /** pct = consumo/meta · ahorroPct = (meta − consumo)/meta · zona según límites. */
  function calcularZona(consumoKwh, metaKwh) {
    const c = Number(consumoKwh);
    const m = Number(metaKwh);
    if (!isFinite(c) || !isFinite(m) || !(m > 0) || c < 0) return null;
    const pct = redondear(c / m, 9);
    const ahorroPct = redondear((m - c) / m, 9);
    let zona;
    if (pct < LIMITE_AHORRO) zona = 'ahorro';
    else if (pct <= LIMITE_RECARGO) zona = 'zona_segura';
    else zona = 'recargo';
    return { pct, ahorroPct, zona };
  }

  /** Mayor ahorroPct primero; empate → más puntos del equipo; luego nombre. */
  function ordenarRanking(filas) {
    return filas
      .slice()
      .sort((a, b) => (b.ahorroPct - a.ahorroPct) || (b.puntos - a.puntos) || String(a.nombre).localeCompare(String(b.nombre), 'es'))
      .map((f, i, arr) => ({
        ...f,
        puesto: i + 1,
        empate: arr.some((o) => o !== f && o.ahorroPct === f.ahorroPct)
      }));
  }

  /** Solo las evidencias en estado "valida" suman. */
  function puntosPorUsuario(evidencias) {
    const mapa = {};
    for (const e of evidencias || []) {
      if (e.estado === 'valida') mapa[e.usuarioId] = (mapa[e.usuarioId] || 0) + (Number(e.puntos) || 0);
    }
    return mapa;
  }

  function tablaEquipo(db, equipoId) {
    const pts = puntosPorUsuario(db.evidencias);
    const miembros = db.usuarios
      .filter((u) => u.equipoId === equipoId && u.rol !== 'admin')
      .map((u) => ({ id: u.id, nombre: u.nombre, puntos: pts[u.id] || 0 }))
      .sort((a, b) => (b.puntos - a.puntos) || a.nombre.localeCompare(b.nombre, 'es'));
    return { total: miembros.reduce((s, m) => s + m.puntos, 0), miembros };
  }

  function puntosEmpresa(db, empresa) {
    if (empresa.equipoId) return tablaEquipo(db, empresa.equipoId).total;
    return Number(empresa.puntosEquipo) || 0;
  }

  function ranking(db, tamano) {
    const filas = db.empresas
      .filter((e) => e.tamano === tamano)
      .map((e) => {
        const z = calcularZona(e.consumoKwh, e.metaKwh);
        return z ? { id: e.id, nombre: e.nombre, tamano: e.tamano, consumoKwh: e.consumoKwh, metaKwh: e.metaKwh, ...z, puntos: puntosEmpresa(db, e) } : null;
      })
      .filter(Boolean);
    return ordenarRanking(filas);
  }

  function estadisticas(empresas) {
    const porZona = { ahorro: 0, zona_segura: 0, recargo: 0 };
    let suma = 0;
    let n = 0;
    for (const e of empresas || []) {
      const z = calcularZona(e.consumoKwh, e.metaKwh);
      if (!z) continue;
      porZona[z.zona] += 1;
      suma += z.ahorroPct;
      n += 1;
    }
    return { totalEmpresas: n, porZona, ahorroPromedio: n ? redondear(suma / n, 4) : 0 };
  }

  /** Agrega un reporte. Devuelve { evidencia } o { error }. No muta la entrada. */
  function reportar(evidencia, usuarioId, motivo, ahora) {
    if (!MOTIVOS.includes(motivo)) return { error: 'Elige un motivo válido.' };
    if (evidencia.usuarioId === usuarioId) return { error: 'No puedes reportar tu propia evidencia.' };
    const previos = evidencia.reportes || [];
    if (previos.some((r) => r.usuarioId === usuarioId)) return { error: 'Ya reportaste esta evidencia.' };
    const reportes = previos.concat([{ usuarioId, motivo, en: ahora }]);
    const distintos = new Set(reportes.map((r) => r.usuarioId)).size;
    let estado = evidencia.estado;
    if (estado === 'valida' && !evidencia.revisada && distintos >= UMBRAL_REPORTES) estado = 'en_revision';
    return { evidencia: { ...evidencia, reportes, estado } };
  }

  /** Empleados (y el monitor) son candidatos; se excluye al monitor actual si hay más de uno. */
  function candidatosMonitor(usuarios, monitorActualId) {
    const pool = (usuarios || []).filter((u) => u.rol === 'empleado' || u.rol === 'monitor');
    if (pool.length > 1 && monitorActualId) return pool.filter((u) => u.id !== monitorActualId);
    return pool;
  }

  function elegirAlAzar(lista, randomInt) {
    if (!lista || !lista.length) return null;
    const i = randomInt(lista.length);
    if (!(i >= 0 && i < lista.length)) throw new Error('randomInt fuera de rango');
    return lista[i];
  }

  /** Recalcula puntos de usuarios y estadísticas. Devuelve copia. */
  function recalcular(db, ahora) {
    const out = { ...db };
    const pts = puntosPorUsuario(out.evidencias);
    out.usuarios = out.usuarios.map((u) => ({ ...u, puntos: u.rol === 'admin' ? 0 : (pts[u.id] || 0) }));
    const porEstado = { valida: 0, en_revision: 0, rechazada: 0 };
    for (const e of out.evidencias) porEstado[e.estado] = (porEstado[e.estado] || 0) + 1;
    out.estadisticas = {
      ...estadisticas(out.empresas),
      evidenciasPorEstado: porEstado,
      puntosPorEquipo: Object.fromEntries((out.equipos || []).map((eq) => [eq.id, tablaEquipo(out, eq.id).total])),
      actualizadoEn: ahora
    };
    out.meta = { ...(out.meta || {}), version: ((out.meta && out.meta.version) || 0) + 1, actualizadoEn: ahora };
    return out;
  }

  function clonar(x) { return JSON.parse(JSON.stringify(x)); }
  function falla(msg) { const e = new Error(msg); e.esValidacion = true; return e; }
  function texto(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
  function buscarUsuario(db, id) { return db.usuarios.find((u) => u.id === id) || null; }
  function exigirRol(db, id, roles) {
    const u = buscarUsuario(db, id);
    if (!u) throw falla('Tu sesión ya no existe. Vuelve a entrar.');
    if (!roles.includes(u.rol)) throw falla('No tienes permiso para esta acción.');
    return u;
  }

  /**
   * Aplica una acción sobre una copia del db.
   * ctx = { ahora: ISO, randomInt(n), nuevoId(prefijo), semilla() }
   * Devuelve { db, resultado } o lanza Error (esValidacion = true → 400).
   */
  function aplicarAccion(dbEntrada, tipo, payload, ctx) {
    const p = payload || {};
    const ahora = ctx.ahora;
    let db = clonar(dbEntrada);
    let resultado = null;

    switch (tipo) {
      case 'registrar': {
        const nombre = texto(p.nombre, 30);
        const codigo = texto(p.codigo, 20).toUpperCase();
        if (nombre.length < 2) throw falla('Escribe tu nombre (mínimo 2 letras).');
        const equipo = db.equipos.find((e) => e.codigo.toUpperCase() === codigo);
        if (!equipo) throw falla('No encontramos ese código de equipo.');
        let u = db.usuarios.find((x) => x.equipoId === equipo.id && x.rol !== 'admin' && x.nombre.toLowerCase() === nombre.toLowerCase());
        if (!u) {
          u = { id: ctx.nuevoId('u'), nombre, rol: 'empleado', equipoId: equipo.id, puntos: 0, creadoEn: ahora };
          db.usuarios.push(u);
        }
        resultado = { usuario: { id: u.id, nombre: u.nombre, rol: u.rol } };
        break;
      }
      case 'entrarAdmin': {
        if (String(p.pin || '') !== PIN_ADMIN_DEMO) throw falla('PIN incorrecto.');
        const admin = db.usuarios.find((u) => u.rol === 'admin');
        if (!admin) throw falla('No hay administrador en los datos.');
        resultado = { usuario: { id: admin.id, nombre: admin.nombre, rol: admin.rol } };
        break;
      }
      case 'crearEmpresa': {
        const nombre = texto(p.nombre, 60);
        const tamano = String(p.tamano || '');
        const consumoKwh = Number(p.consumoKwh);
        const metaKwh = Number(p.metaKwh);
        if (nombre.length < 2) throw falla('Escribe el nombre de la empresa.');
        if (!TAMANOS.includes(tamano)) throw falla('Elige el tamaño de la empresa.');
        if (!(isFinite(consumoKwh) && consumoKwh >= 0)) throw falla('El consumo debe ser un número en kWh.');
        if (!(isFinite(metaKwh) && metaKwh > 0)) throw falla('La meta debe ser mayor que 0 kWh.');
        const empresa = { id: ctx.nuevoId('emp'), nombre, tamano, consumoKwh, metaKwh, puntosEquipo: 0, creadaEn: ahora, creadaPor: p.usuarioId || null };
        db.empresas.push(empresa);
        resultado = { empresa, ...calcularZona(consumoKwh, metaKwh) };
        break;
      }
      case 'cumplirReto': {
        const u = exigirRol(db, p.usuarioId, ['empleado', 'monitor']);
        const reto = db.retos.find((r) => r.id === p.retoId);
        if (!reto) throw falla('Ese reto no existe.');
        const foto = String(p.foto || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(foto)) throw falla('La foto no es válida.');
        if (foto.length > MAX_FOTO_CHARS) throw falla('La foto es muy pesada.');
        const repetida = db.evidencias.some((e) => e.usuarioId === u.id && e.retoId === reto.id && e.estado !== 'rechazada');
        if (repetida) throw falla('Ya enviaste evidencia de este reto esta semana.');
        const t = new Date(p.tomadaEn);
        const ev = {
          id: ctx.nuevoId('ev'),
          usuarioId: u.id,
          equipoId: u.equipoId,
          retoId: reto.id,
          puntos: reto.puntos,
          foto,
          nota: texto(p.nota, 200),
          tomadaEn: isNaN(t.getTime()) ? ahora : t.toISOString(),
          recibidoEn: ahora,
          reportes: [],
          estado: 'valida'
        };
        db.evidencias.unshift(ev);
        resultado = { evidenciaId: ev.id, puntos: reto.puntos };
        break;
      }
      case 'reportarEvidencia': {
        const u = exigirRol(db, p.usuarioId, ['empleado', 'monitor']);
        const i = db.evidencias.findIndex((e) => e.id === p.evidenciaId);
        if (i < 0) throw falla('Esa evidencia ya no existe.');
        if (db.evidencias[i].equipoId !== u.equipoId) throw falla('Solo puedes reportar evidencias de tu equipo.');
        const r = reportar(db.evidencias[i], u.id, p.motivo, ahora);
        if (r.error) throw falla(r.error);
        db.evidencias[i] = r.evidencia;
        resultado = { reportes: r.evidencia.reportes.length, estado: r.evidencia.estado };
        break;
      }
      case 'sortearMonitor': {
        const admin = exigirRol(db, p.usuarioId, ['admin']);
        const actual = db.monitorActual ? db.monitorActual.usuarioId : null;
        const pool = candidatosMonitor(db.usuarios.filter((u) => !admin.equipoId || u.equipoId === admin.equipoId), actual);
        const elegido = elegirAlAzar(pool, ctx.randomInt);
        if (!elegido) throw falla('No hay empleados registrados para sortear.');
        db.sorteoPendiente = { elegidoId: elegido.id, en: ahora };
        resultado = { elegido: { id: elegido.id, nombre: elegido.nombre }, nombres: pool.map((u) => u.nombre) };
        break;
      }
      case 'confirmarMonitor': {
        const admin = exigirRol(db, p.usuarioId, ['admin']);
        if (!db.sorteoPendiente || db.sorteoPendiente.elegidoId !== p.elegidoId) throw falla('Primero haz el sorteo.');
        const elegido = buscarUsuario(db, p.elegidoId);
        if (!elegido || elegido.rol === 'admin') throw falla('El usuario elegido ya no existe.');
        const anterior = db.monitorActual ? buscarUsuario(db, db.monitorActual.usuarioId) : null;
        if (anterior && anterior.id !== elegido.id) anterior.rol = 'empleado';
        db.historialMonitores = (db.historialMonitores || []).map((h) => (h.hasta ? h : { ...h, hasta: ahora }));
        elegido.rol = 'monitor';
        db.monitorActual = { usuarioId: elegido.id, desde: ahora, asignadoPor: admin.id };
        db.historialMonitores.push({ usuarioId: elegido.id, nombre: elegido.nombre, desde: ahora, hasta: null, asignadoPor: admin.id });
        db.sorteoPendiente = null;
        resultado = { monitor: { id: elegido.id, nombre: elegido.nombre } };
        break;
      }
      case 'resolverEvidencia': {
        const u = exigirRol(db, p.usuarioId, ['monitor']);
        if (!db.monitorActual || db.monitorActual.usuarioId !== u.id) throw falla('Ya no eres el monitor.');
        const i = db.evidencias.findIndex((e) => e.id === p.evidenciaId);
        if (i < 0) throw falla('Esa evidencia ya no existe.');
        const ev = db.evidencias[i];
        if (ev.estado !== 'en_revision') throw falla('Esa evidencia ya fue resuelta.');
        if (ev.usuarioId === u.id) throw falla('No puedes resolver tu propia evidencia.');
        if (p.decision !== 'aprobar' && p.decision !== 'rechazar') throw falla('Decisión no válida.');
        db.evidencias[i] = { ...ev, estado: p.decision === 'aprobar' ? 'valida' : 'rechazada', revisada: true, resolucion: { decision: p.decision, en: ahora } };
        resultado = { estado: db.evidencias[i].estado };
        break;
      }
      case 'actualizarAvatar': {
        const u = exigirRol(db, p.usuarioId, ['admin', 'empleado', 'monitor']);
        const av = p.avatar == null || p.avatar === '' ? null : String(p.avatar);
        if (av !== null && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(av) || av.length > 60000)) throw falla('La foto de perfil no es válida.');
        u.avatar = av;
        resultado = { avatar: av };
        break;
      }
      case 'reiniciarDatos': {
        exigirRol(db, p.usuarioId, ['admin']);
        db = ctx.semilla();
        resultado = { reiniciado: true };
        break;
      }
      default:
        throw falla('Acción desconocida: ' + tipo);
    }

    return { db: recalcular(db, ahora), resultado };
  }

  return {
    LIMITE_AHORRO, LIMITE_RECARGO, UMBRAL_REPORTES, PIN_ADMIN_DEMO, TAMANOS, MOTIVOS,
    calcularZona, ordenarRanking, puntosPorUsuario, tablaEquipo, puntosEmpresa, ranking,
    estadisticas, reportar, candidatosMonitor, elegirAlAzar, recalcular, aplicarAccion
  };
});
