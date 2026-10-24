/* HeliosApp · interfaz (sin framework). Usa HeliosLogic (js/logic.js) y HeliosSeed (js/seed.js). */
(function () {
  'use strict';

  const L = window.HeliosLogic;
  const K = { sesion: 'helios.sesion', demo: 'helios.demoDb', visto: 'helios.monitorVisto' };
  const SONDEO_MS = 3000;

  const st = {
    db: null,
    modo: 'cargando',   // servidor | demo | cargando | error
    conexion: 'ok',     // ok | perdida
    etag: null,
    uid: null,
    tab: 'retos',
    tamano: 'mediana',
    entrada: 'registro',
    camara: null,         // MediaStream activo
    resultadoEmpresa: null,
    borrador: null,     // evidencia en preparación { retoId, foto, tomadaEn }
    sorteo: null,       // { fase, nombres, elegido }
    pendiente: false
  };

  const app = document.getElementById('app');
  const capa = document.getElementById('capa');
  const toastEl = document.getElementById('toast');
  const fotoInput = document.getElementById('foto-input');
  // La hoja solo entra con animación al abrirse, no cuando se repinta su contenido.
  let capaAbierta = false;
  new MutationObserver(() => {
    const h = !!capa.firstElementChild;
    capa.classList.toggle('quieta', h && capaAbierta);
    capaAbierta = h;
  }).observe(capa, { childList: true });

  // ---------- almacenamiento local seguro ----------
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } }
  };
  try { st.uid = (JSON.parse(ls.get(K.sesion) || 'null') || {}).usuarioId || null; } catch (e) { st.uid = null; }

  // ---------- utilidades ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtNum = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 });
  const fmtPct = (x) => fmtNum(Math.round(x * 1000) / 10) + ' %';
  const reducirMov = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fmtHora(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    const h = d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
    const hoy = new Date();
    const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
    if (d.toDateString() === hoy.toDateString()) return 'hoy ' + h;
    if (d.toDateString() === ayer.toDateString()) return 'ayer ' + h;
    return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) + ' ' + h;
  }

  const svg = (inner, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + inner + '</svg>';
  const I = {
    ahorro: svg('<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>'),
    zona_segura: svg('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>'),
    recargo: svg('<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    flag: svg('<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>'),
    x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    camara: svg('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'),
    retos: svg('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'),
    equipo: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    empresas: svg('<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>'),
    monitor: svg('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'),
    admin: svg('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    salir: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>'),
    reloj: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
    alerta: svg('<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>'),
    ojoNo: svg('<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>'),
    dados: svg('<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>'),
    corona: svg('<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>', ' class="corona"'),
    sinRed: svg('<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>'),
    sol: '<svg viewBox="0 0 64 64" aria-hidden="true" class="sol-grande"><circle cx="30" cy="34" r="16" fill="#EBC925"/><path d="M48 4 L51.5 14.5 L62 18 L51.5 21.5 L48 32 L44.5 21.5 L34 18 L44.5 14.5 Z" fill="#9FD1E0"/></svg>'
  };

  const ZONA = {
    ahorro: { label: 'Ahorro', detalle: 'Recibe un bono en la factura.' },
    zona_segura: { label: 'Zona segura', detalle: 'No paga extra.' },
    recargo: { label: 'Recargo', detalle: 'Paga extra por lo que se pasó.' }
  };
  const ESTADO = {
    valida: { label: 'Válida', icono: 'check' },
    en_revision: { label: 'En revisión', icono: 'flag' },
    rechazada: { label: 'Rechazada', icono: 'x' }
  };
  const ROL = { admin: 'Administrador', empleado: 'Empleado', monitor: 'Monitor' };
  const TAM = { pequena: 'Pequeña', mediana: 'Mediana', grande: 'Grande' };
  const TAM_PL = { pequena: 'Pequeñas', mediana: 'Medianas', grande: 'Grandes' };
  const MOTIVO = {
    foto_no_corresponde: ['La foto no corresponde', 'No muestra lo que pide el reto'],
    hora_sospechosa: ['Hora sospechosa', 'La hora no cuadra con la jornada'],
    otro: ['Otro motivo', 'Algo más no cuadra']
  };

  const chipZona = (z, grande) => '<span class="chip chip-' + z + (grande ? ' chip-grande' : '') + '">' + I[z] + ZONA[z].label + '</span>';
  const chipEstado = (e) => '<span class="chip chip-' + e + '">' + I[ESTADO[e].icono] + ESTADO[e].label + '</span>';
  const DEMO = '<span class="chip chip-demo">Datos de demostración</span>';
  const FX = window.HeliosFx;

  // Avatar: foto del usuario o iniciales sobre un degradado de la paleta (determinado por el nombre).
  const DEGRADADOS = [
    ['#F6E07A', '#EBC925'], ['#C7E6EF', '#9FD1E0'], ['#C9DDB3', '#91B472'],
    ['#F6E8C9', '#F1DCB2'], ['#B8E0EA', '#7EC4D6'], ['#F3E3A0', '#F1DCB2']
  ];
  function hashNombre(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; }
  function iniciales(nombre) {
    const p = String(nombre || '?').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function avatar(usuario, tam, clase) {
    const t = tam || 40;
    const n = usuario ? usuario.nombre : '?';
    const cl = 'av' + (clase ? ' ' + clase : '');
    if (usuario && usuario.avatar && /^data:image\/jpeg;base64,/.test(usuario.avatar)) {
      return '<span class="' + cl + '" style="--s:' + t + 'px" aria-hidden="true"><img src="' + usuario.avatar + '" alt=""></span>';
    }
    const g = DEGRADADOS[hashNombre(n) % DEGRADADOS.length];
    return '<span class="' + cl + '" style="--s:' + t + 'px;background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')" aria-hidden="true">' + esc(iniciales(n)) + '</span>';
  }
  const usuarioPorId = (id) => (st.db ? st.db.usuarios.find((x) => x.id === id) : null);

  // Una sola ilustración para vacío, carga y error: sol sobre el horizonte con destello.
  const ILU_ESTADO = '<svg class="ilu-estado" viewBox="0 0 96 72" aria-hidden="true">' +
    '<circle cx="44" cy="44" r="22" fill="#EBC925"/><rect x="0" y="44" width="96" height="28" fill="#FBF6EA"/>' +
    '<path d="M8 44h80" stroke="#91B472" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M18 56h24M54 56h24" stroke="#F1DCB2" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M72 8l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#7EC4D6"/></svg>';
  function estadoVacio(titulo, texto, boton) {
    return '<div class="estado">' + ILU_ESTADO + '<h2>' + titulo + '</h2>' + (texto ? '<p class="sub">' + texto + '</p>' : '') + (boton || '') + '</div>';
  }

  // Medidor circular del % de la meta (escala hasta 130 %).
  function medidor(pct, zona) {
    const r = 52;
    const c = 2 * Math.PI * r;
    const frac = Math.max(0, Math.min(1, pct / 1.3));
    const color = { ahorro: '#91B472', zona_segura: '#7EC4D6', recargo: '#C94C43' }[zona];
    const marca = (v) => { const a = (v / 1.3) * 2 * Math.PI - Math.PI / 2; return '<line x1="' + (60 + 44 * Math.cos(a)).toFixed(1) + '" y1="' + (60 + 44 * Math.sin(a)).toFixed(1) + '" x2="' + (60 + 60 * Math.cos(a)).toFixed(1) + '" y2="' + (60 + 60 * Math.sin(a)).toFixed(1) + '" stroke="#5C5A4A" stroke-width="2"/>'; };
    return '<div class="medidor" role="img" aria-label="' + fmtPct(pct) + ' de la meta">' +
      '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="' + r + '" fill="none" stroke="#EFE6D2" stroke-width="12"/>' +
      '<circle class="medidor-arco" cx="60" cy="60" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="12" stroke-linecap="round" transform="rotate(-90 60 60)" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + (c * (1 - frac)).toFixed(2) + '" data-c="' + c.toFixed(2) + '"/>' +
      marca(0.9) + marca(1.1) + '</svg>' +
      '<div class="medidor-centro"><b class="num" data-count="medidor" data-val="' + (Math.round(pct * 1000) / 10) + '" data-dec="1">' + fmtNum(Math.round(pct * 1000) / 10) + '</b><span>% de la meta</span></div></div>';
  }

  function toast(msg, tipo) {
    toastEl.textContent = msg;
    toastEl.className = 'toast visible' + (tipo === 'error' ? ' error' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.className = 'toast'; }, 3200);
  }

  // ---------- datos: servidor o modo demostración ----------
  function ctxLocal() {
    return {
      ahora: new Date().toISOString(),
      randomInt: (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; },
      nuevoId: (p) => p + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
      semilla: window.HeliosSeed.crearSemilla
    };
  }
  function guardarDemo() {
    if (!ls.set(K.demo, JSON.stringify(st.db))) toast('No se pudo guardar en este celular (almacenamiento lleno).', 'error');
  }
  function activarDemo() {
    st.modo = 'demo';
    let d = null;
    try { d = JSON.parse(ls.get(K.demo) || 'null'); } catch (e) { d = null; }
    if (!d) { d = L.recalcular(window.HeliosSeed.crearSemilla(), new Date().toISOString()); st.db = d; guardarDemo(); }
    st.db = d;
  }

  async function sincronizar() {
    if (st.modo === 'demo') return false;
    try {
      const r = await fetch('api/db', { cache: 'no-store', headers: st.etag ? { 'If-None-Match': st.etag } : {} });
      if (r.status === 304) { ponerConexion('ok'); return false; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      st.db = d;
      st.etag = r.headers.get('ETag');
      st.modo = 'servidor';
      ponerConexion('ok');
      return true;
    } catch (e) {
      if (st.modo === 'servidor') { ponerConexion('perdida'); return false; }
      try { activarDemo(); return true; } catch (e2) { st.modo = 'error'; return true; }
    }
  }
  function ponerConexion(c) {
    if (st.conexion === c) return;
    st.conexion = c;
    const b = document.getElementById('banner');
    if (b) b.outerHTML = banner();
  }

  async function accion(tipo, payload) {
    if (st.modo === 'servidor') {
      let r;
      try {
        r = await fetch('api/accion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, payload }) });
      } catch (e) {
        ponerConexion('perdida');
        throw new Error('No hay conexión con el servidor. Intenta de nuevo.');
      }
      let j = null;
      try { j = await r.json(); } catch (e) { j = null; }
      if (!j || !j.ok) throw new Error((j && j.error) || 'No se pudo completar la acción.');
      await sincronizar();
      return j.resultado;
    }
    const out = L.aplicarAccion(st.db, tipo, payload, ctxLocal());
    st.db = out.db;
    guardarDemo();
    return out.resultado;
  }

  // ---------- sesión ----------
  const yo = () => (st.db && st.uid ? st.db.usuarios.find((u) => u.id === st.uid) || null : null);
  function iniciarSesion(u) {
    st.uid = u.id;
    ls.set(K.sesion, JSON.stringify({ usuarioId: u.id }));
    st.tab = u.rol === 'admin' ? 'empresas' : 'retos';
    render();
  }
  function cerrarSesion() {
    st.uid = null;
    ls.del(K.sesion);
    detenerCamara();
    capa.innerHTML = '';
    st.entrada = 'registro';
    render();
  }

  function tabsDe(u) {
    const t = [['retos', 'Retos'], ['equipo', 'Equipo'], ['empresas', 'Empresas']];
    if (u.rol === 'monitor') t.push(['monitor', 'Monitor']);
    if (u.rol === 'admin') t.push(['admin', 'Admin']);
    return t;
  }

  // ---------- render ----------
  function puedeRedibujar() {
    const a = document.activeElement;
    return !(a && app.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function renderSuave() { if (puedeRedibujar()) render(); else st.pendiente = true; }
  document.addEventListener('focusout', () => setTimeout(() => { if (st.pendiente && puedeRedibujar()) render(); }, 0));

  function render() {
    st.pendiente = false;
    if (st.modo === 'error' || (!st.db && st.modo !== 'cargando')) {
      app.innerHTML = '<div class="cargando" role="alert">' + estadoVacio('No pudimos cargar los datos', 'Revisa la conexión e inténtalo otra vez.', '<button class="btn btn-primario" data-act="recargar">Reintentar</button>') + '</div>';
      return;
    }
    if (!st.db) return;
    const u = yo();
    if (st.uid && !u) { st.uid = null; ls.del(K.sesion); }
    if (!u) {
      app.innerHTML = vistaEntrada();
      if (st.quieto) { const e = app.querySelector('.entrada'); if (e) e.classList.add('quieto'); }
      st.quieto = false;
      FX.deslizar(app.querySelector('.seg-ind'), st.segEntrada, Number((app.querySelector('.segmentado') || { dataset: {} }).dataset.i));
      st.segEntrada = null;
      capa.innerHTML = '';
      return;
    }

    const tabs = tabsDe(u);
    if (!tabs.some((t) => t[0] === st.tab)) st.tab = 'retos';
    const prev = document.getElementById('vista');
    const mismaVista = !!(prev && prev.dataset.tab === st.tab);
    const scroll = mismaVista ? prev.scrollTop : 0;
    const antes = mismaVista ? FX.posiciones(prev) : null;
    const navAntes = st.navIdx;
    const segAntes = {};
    app.querySelectorAll('.segmentado[data-seg] > .seg-ind').forEach((s) => { segAntes[s.parentElement.dataset.seg] = Number(s.style.getPropertyValue('--i')); });
    const idx = tabs.findIndex((t) => t[0] === st.tab);

    app.innerHTML = cabecera(u) + banner() +
      '<main id="vista" class="vista' + (mismaVista ? '' : ' entra') + '" data-tab="' + st.tab + '" tabindex="-1">' + vistaActual(u) + '</main>' +
      '<nav class="nav" aria-label="Secciones" style="--n:' + tabs.length + '"><span class="nav-ind" aria-hidden="true" style="--i:' + idx + '"><span></span></span>' + tabs.map((t) =>
        '<button type="button" data-act="tab" data-tab="' + t[0] + '"' + (t[0] === st.tab ? ' aria-current="page"' : '') + (t[0] === st.tab && !mismaVista ? ' class="rebota"' : '') + '><span class="ind">' + I[t[0]] + '</span>' + t[1] + '</button>'
      ).join('') + '</nav>';
    const v = document.getElementById('vista');
    if (v) {
      v.scrollTop = scroll;
      if (!mismaVista) FX.escalonar(v);
      else FX.flip(v, antes);
    }
    FX.deslizar(app.querySelector('.nav-ind'), navAntes, idx);
    st.navIdx = idx;
    app.querySelectorAll('.segmentado[data-seg] > .seg-ind').forEach((ind) => {
      const previo = segAntes[ind.parentElement.dataset.seg];
      FX.deslizar(ind, previo != null && !isNaN(previo) ? previo : null, Number(ind.parentElement.dataset.i));
    });
    trasRender(u, !mismaVista);
    revisarAvisoMonitor(u);
  }

  // Conteos, medidor y celebraciones después de pintar.
  function trasRender(u, entrando) {
    st.prevCounts = st.prevCounts || {};
    if (st.animarMedidor) {
      st.prevCounts.medidor = 0;
      const pop = app.querySelector('.resultado-medidor .pop');
      if (pop) pop.classList.add('pop-on');
    }
    if (st.cambioLista) {
      const l = app.querySelector('[data-lista]');
      if (l) l.classList.add('aparece');
      st.cambioLista = false;
    }
    app.querySelectorAll('[data-count]').forEach((el) => {
      const clave = el.dataset.count;
      const val = Number(el.dataset.val);
      const previo = st.prevCounts[clave];
      const desde = entrando ? 0 : (previo == null ? val : previo);
      if (desde !== val) FX.contar(el, desde, val, 400, Number(el.dataset.dec) || 0);
      st.prevCounts[clave] = val;
    });
    const arco = app.querySelector('.medidor-arco');
    if (arco && arco.animate && !FX.reducir() && st.animarMedidor) {
      const c = Number(arco.dataset.c);
      arco.animate([{ strokeDashoffset: c }, { strokeDashoffset: arco.getAttribute('stroke-dashoffset') }], { duration: 400, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    }
    st.animarMedidor = false;
    if (st.celebrar) {
      const c = st.celebrar;
      st.celebrar = null;
      const marca = app.querySelector('[data-reto-estado="' + c.retoId + '"]');
      if (marca) marca.classList.add('recien');
      FX.flotar(app.querySelector('[data-count="mis-pts"]'), '+' + c.puntos + ' pts');
    }
    // Confeti cuando el usuario llega al puesto 1 de su equipo.
    if (u.rol !== 'admin' && u.equipoId) {
      const t = L.tablaEquipo(st.db, u.equipoId);
      const puesto = t.miembros.findIndex((m) => m.id === u.id) + 1;
      if (st.puestoYo && st.puestoYo > 1 && puesto === 1) FX.confeti();
      st.puestoYo = puesto;
    }
  }

  function cabecera(u) {
    return '<header class="barra">' +
      '<span class="barra-logo">' + logo(true, 32) + '</span>' +
      '<div class="barra-usuario"><div class="barra-nombre"><b>' + esc(u.nombre) + '</b><span>' + ROL[u.rol] + '</span></div>' +
      '<button type="button" class="av-btn" data-act="perfil" aria-label="Tu foto de perfil">' + avatar(u, 36) + '</button>' +
      '<button type="button" class="icon-btn" data-act="salir" aria-label="Salir">' + I.salir + '</button></div></header>';
  }
  function banner() {
    if (st.modo === 'demo') return '<p id="banner" class="banner banner-demo">' + I.info + 'Modo demostración sin servidor: los cambios quedan solo en este celular.</p>';
    if (st.conexion === 'perdida') return '<p id="banner" class="banner banner-error" role="alert">' + I.sinRed + 'Sin conexión con el servidor. Reintentando…</p>';
    return '<span id="banner" hidden></span>';
  }

  function vistaActual(u) {
    switch (st.tab) {
      case 'equipo': return vistaEquipo(u);
      case 'empresas': return vistaEmpresas(u);
      case 'monitor': return vistaMonitor(u);
      case 'admin': return vistaAdmin(u);
      default: return vistaRetos(u);
    }
  }

  // ---------- Entrada ----------
  // Ilustración de marca: el sol de Helios sobre una ciudad con río. Animaciones solo con transform y opacity.
  function ilustracion(viewBox, clase, titulo) {
    const est = (x, y, r, color, d) => '<path class="il-destello" style="--d:' + d + '" d="M' + x + ' ' + (y - r) + 'l' + (r * .3) + ' ' + (r * .7) + ' ' + (r * .7) + ' ' + (r * .3) + '-' + (r * .7) + ' ' + (r * .3) + '-' + (r * .3) + ' ' + (r * .7) + '-' + (r * .3) + '-' + (r * .7) + '-' + (r * .7) + '-' + (r * .3) + ' ' + (r * .7) + '-' + (r * .3) + 'z" fill="' + color + '"/>';
    const edificios = [[14, 160, 40], [60, 126, 52], [222, 138, 48], [276, 156, 42], [322, 176, 32]];
    let n = 0;
    const ventanas = (x, y, w) => {
      let out = '';
      const cols = w >= 48 ? 3 : 2;
      const paso = (w - 8) / cols;
      for (let fy = y + 12; fy < 230; fy += 22) {
        for (let c = 0; c < cols; c++) out += '<rect class="il-ventana" style="--d:' + (n++ % 14) + '" x="' + (x + 6 + c * paso).toFixed(1) + '" y="' + fy + '" width="' + (paso - 6).toFixed(1) + '" height="12" rx="2" fill="#F7E58A"/>';
      }
      return out;
    };
    const persona = (x, y, k) => '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')"><circle cx="0" cy="0" r="8" fill="#2F4710"/><path d="M-11 28c0-11 5-18 11-18s11 7 11 18z" fill="#2F4710"/></g>';
    let ondas = '';
    for (let x = -40; x < 440; x += 40) ondas += 'M' + x + ' 0q10 -5 20 0t20 0';
    let rayos = '';
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; rayos += '<line x1="' + (180 + Math.cos(a) * 82).toFixed(1) + '" y1="' + (98 + Math.sin(a) * 82).toFixed(1) + '" x2="' + (180 + Math.cos(a) * 94).toFixed(1) + '" y2="' + (98 + Math.sin(a) * 94).toFixed(1) + '"/>'; }
    return '<svg class="ilustracion ' + (clase || '') + '" viewBox="' + viewBox + '" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + esc(titulo) + '">' +
      '<rect x="-40" y="-40" width="440" height="380" fill="#F1DCB2"/>' +
      '<circle class="il-aureola" cx="180" cy="98" r="74" fill="#F6DC5C" opacity=".55"/>' +
      '<g stroke="#EBC925" stroke-width="5" stroke-linecap="round">' + rayos + '</g>' +
      '<circle cx="180" cy="98" r="58" fill="#EBC925"/>' +
      est(268, 40, 14, '#7EC4D6', 0) + est(304, 82, 8, '#9FD1E0', 2) + est(40, 112, 8, '#9FD1E0', 4) + est(336, 124, 6, '#7EC4D6', 6) +
      '<path d="M-40 200c50-16 100-18 150-6s90 12 130-2 90-16 160-4v120H-40z" fill="#91B472"/>' +
      edificios.map((e) => '<rect x="' + e[0] + '" y="' + e[1] + '" width="' + e[2] + '" height="' + (250 - e[1]) + '" rx="6" fill="#6A951F"/>' + ventanas(e[0], e[1], e[2])).join('') +
      '<rect x="146" y="106" width="68" height="144" rx="8" fill="#4A6E14"/>' +
      '<rect x="156" y="118" width="48" height="26" rx="6" fill="#FBF6EA"/>' +
      '<text x="180" y="136" text-anchor="middle" font-family="Nunito, system-ui, sans-serif" font-size="14" font-weight="900" fill="#3F5F10">24 °C</text>' +
      '<rect x="156" y="152" width="48" height="10" rx="5" fill="#2F4710"/><rect class="il-termo" x="156" y="152" width="34" height="10" rx="5" fill="#EBC925"/>' +
      '<g fill="#FBF6EA"><rect x="158" y="176" width="12" height="16" rx="2"/><rect x="190" y="176" width="12" height="16" rx="2"/><rect x="158" y="202" width="12" height="16" rx="2"/><rect x="190" y="202" width="12" height="16" rx="2"/></g>' +
      persona(48, 222, 1) + persona(76, 228, .85) + persona(300, 222, 1) +
      '<path d="M-40 248c60-10 110 8 170 0s120-14 170-2 60 6 100 4v80H-40z" fill="#9FD1E0"/>' +
      '<g class="il-ondas" fill="none" stroke="#FBF6EA" stroke-width="3" stroke-linecap="round" opacity=".85"><path transform="translate(0 266)" d="' + ondas + '"/><path transform="translate(-20 284)" d="' + ondas + '"/></g>' +
      est(120, 274, 6, '#FBF6EA', 3) + est(250, 280, 7, '#FBF6EA', 5) +
    '</svg>';
  }

  // Logo en línea para animar la palabra y el destello.
  function logo(claro, alto) {
    return '<svg class="logo-anim" viewBox="0 0 300 96" height="' + alto + '" role="img" aria-label="Helios">' +
      '<text class="logo-palabra" x="6" y="74" font-family="Nunito, \'Arial Rounded MT Bold\', system-ui, sans-serif" font-size="72" font-weight="900" fill="#EBC925" letter-spacing="-1"' +
      (claro ? ' stroke="#4A6E14" stroke-width="3" paint-order="stroke"' : '') + '>Helios</text>' +
      '<g class="logo-destello"><path d="M268 8 L273 24 L289 29 L273 34 L268 50 L263 34 L247 29 L263 24 Z" fill="#7EC4D6"/></g>' +
      '<g class="logo-destello d2"><path d="M287 48 L289.5 55 L296 57.5 L289.5 60 L287 67 L284.5 60 L278 57.5 L284.5 55 Z" fill="#9FD1E0"/></g></svg>';
  }

  // Control segmentado con indicador deslizante.
  function segmentado(id, rol, etiqueta, opciones, actual, act, clave) {
    const i = Math.max(0, opciones.findIndex((o) => o[0] === actual));
    const tab = rol === 'tablist';
    return '<div class="segmentado" data-seg="' + id + '" data-i="' + i + '" role="' + rol + '" aria-label="' + etiqueta + '" style="--n:' + opciones.length + '">' +
      '<span class="seg-ind" aria-hidden="true" style="--i:' + i + '"></span>' +
      opciones.map((o, k) => '<button type="button" role="' + (tab ? 'tab' : 'radio') + '" data-act="' + act + '" data-' + clave + '="' + o[0] + '" data-k="' + k + '" ' +
        (tab ? 'aria-selected' : 'aria-checked') + '="' + (k === i) + '">' + o[1] + '</button>').join('') + '</div>';
  }

  // Campo con etiqueta flotante y ayuda/error debajo.
  function campo(nombre, etiqueta, attrs, ayuda, sufijo) {
    const id = 'f-' + nombre;
    return '<div class="campo-flot' + (sufijo ? ' con-sufijo' : '') + '"><input class="input" id="' + id + '" name="' + nombre + '" placeholder=" " aria-describedby="' + id + '-ayuda" ' + attrs + '>' +
      '<label for="' + id + '">' + etiqueta + '</label>' + (sufijo ? '<span class="sufijo-txt" aria-hidden="true">' + sufijo + '</span>' : '') +
      '<small class="ayuda" id="' + id + '-ayuda" data-base="' + esc(ayuda || '') + '">' + esc(ayuda || '') + '</small></div>';
  }

  function vistaEntrada() {
    const reg = st.entrada === 'registro';
    return '<div class="entrada">' +
      '<div class="entrada-arte">' + ilustracion('0 0 360 300', 'il-animada', 'El sol de Helios ilumina una ciudad junto al río; el edificio central marca 24 °C') +
        '<span class="entrada-logo">' + logo(true, 40) + '</span></div>' +
      '<div class="entrada-hoja">' +
      '<div class="entrada-cab"><h1>Entra para unirte a tu equipo</h1>' + DEMO + '</div>' +
      segmentado('entrada', 'tablist', 'Tipo de entrada', [['registro', 'Registrarme'], ['admin', 'Administrador']], st.entrada, 'entrada-modo', 'modo') +
      (reg
        ? '<form class="form-entrada" data-form="registro" novalidate>' +
            campo('nombre', 'Tu nombre', 'autocomplete="nickname" maxlength="30" required', 'Así te verá tu equipo.') +
            campo('codigo', 'Código de tu equipo', 'autocapitalize="characters" maxlength="20" required style="text-transform:uppercase;letter-spacing:.06em"', 'Código de demostración: SOL-24') +
            '<p class="error" id="error-entrada" hidden></p>' +
            '<button class="btn btn-primario btn-bloque" type="submit">Registrarme</button>' +
            '<p class="nota-pie">Tu nombre se guarda en el servidor del equipo y la sesión en este celular. Sin contraseñas.</p>' +
          '</form>'
        : '<form class="form-entrada" data-form="admin" novalidate>' +
            campo('pin', 'PIN de administrador', 'type="password" inputmode="numeric" autocomplete="off" maxlength="8" required', 'PIN de demostración: 1234') +
            '<p class="error" id="error-entrada" hidden></p>' +
            '<button class="btn btn-primario btn-bloque" type="submit">Entrar como administrador</button>' +
          '</form>') +
      '<a class="btn btn-texto ver-intro" href="intro.html">' + svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>') + 'Ver introducción</a>' +
      '</div></div>';
  }

  // ---------- Retos ----------
  function vistaRetos(u) {
    const retos = st.db.retos;
    const semanal = retos.find((r) => r.semanal) || retos[0];
    const otros = retos.filter((r) => r !== semanal);
    const esAdmin = u.rol === 'admin';
    const mia = (r) => st.db.evidencias.find((e) => e.usuarioId === u.id && e.retoId === r.id && e.estado !== 'rechazada');
    const accionReto = (r, primario) => {
      if (esAdmin) return '';
      const ev = mia(r);
      if (ev) return '<span class="fila-meta reto-hecho" data-reto-estado="' + esc(r.id) + '">' + chipEstado(ev.estado) + '<span>Enviada ' + esc(fmtHora(ev.recibidoEn)) + '</span></span>';
      return '<button type="button" class="btn ' + (primario ? 'btn-primario btn-bloque' : 'btn-tonal') + '" data-act="cumplir" data-reto="' + esc(r.id) + '">' + I.camara + 'Marcar cumplido</button>';
    };
    const tabla = L.tablaEquipo(st.db, u.equipoId);
    const misPts = (tabla.miembros.find((m) => m.id === u.id) || {}).puntos || 0;

    return '<div class="titulo-vista"><h1>Retos</h1>' + DEMO + '</div>' +
      (esAdmin
        ? '<p class="aviso aviso-info">' + I.info + 'Los retos los cumplen los empleados. Tú ves el avance en Equipo.</p>'
        : '<p class="fila-meta">Tus puntos esta semana <span class="chip chip-puntos num"><span data-count="mis-pts" data-val="' + misPts + '">' + misPts + '</span> pts</span></p>') +
      '<section aria-labelledby="h-semana" class="tarjeta reto-destacado">' +
        '<img src="' + esc(semanal.imagen || 'assets/muestras/termostato.svg') + '" alt="" width="358" height="150">' +
        '<div class="cuerpo"><h2 id="h-semana">' + esc(semanal.titulo) + '</h2>' +
        '<p class="fila-meta"><span class="chip chip-puntos num">+' + semanal.puntos + ' puntos</span>Reto de la semana · hasta el domingo</p>' +
        '<p class="sub">' + esc(semanal.ayuda || '') + '</p></div>' +
        '<div class="acciones">' + accionReto(semanal, true) + '</div>' +
      '</section>' +
      '<section aria-labelledby="h-mas"><h2 id="h-mas" style="margin-bottom:10px">Más retos</h2>' +
        '<ul class="lista lista-tarjeta">' + otros.map((r) =>
          '<li class="fila"><div class="fila-cuerpo"><b>' + esc(r.titulo) + '</b><span class="num">+' + r.puntos + ' puntos</span></div>' + accionReto(r, false) + '</li>'
        ).join('') + '</ul></section>' +
      '<p class="nota-pie">Los puntos miden participación, no kWh ahorrados.</p>';
  }

  // Reduce cualquier fuente (imagen o video) a máx. 640 px y JPEG 0,6.
  function aJpeg(fuente, ancho, alto) {
    const k = Math.min(1, 640 / Math.max(ancho, alto));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(ancho * k));
    c.height = Math.max(1, Math.round(alto * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(fuente, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  }

  // ---------- cámara en vivo (getUserMedia); si no se puede, selector nativo ----------
  const camaraDisponible = () => !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  function detenerCamara() {
    if (st.camara) { st.camara.getTracks().forEach((t) => t.stop()); st.camara = null; }
  }
  function cerrarCapa() {
    detenerCamara();
    capa.innerHTML = '';
  }
  function elegirArchivo() {
    detenerCamara();
    fotoInput.value = '';
    fotoInput.click();
  }
  function hojaCamara(cuerpo) {
    capa.innerHTML = '<div class="velo" data-act="cerrar-capa"></div>' +
      '<section class="hoja hoja-camara" role="dialog" aria-modal="true" aria-labelledby="h-cam">' +
        '<h2 id="h-cam">Tomar foto</h2>' + cuerpo +
        '<button type="button" class="btn btn-secundario btn-bloque" data-act="elegir-archivo">Usar una foto guardada</button>' +
        '<button type="button" class="btn btn-texto btn-bloque" data-act="cerrar-capa">Cancelar</button>' +
      '</section>';
  }
  async function abrirCamara() {
    if (!camaraDisponible()) { elegirArchivo(); return; }
    detenerCamara();
    hojaCamara('<div class="visor"><p class="visor-espera" role="status">Abriendo la cámara…</p></div>');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      if (!capa.querySelector('.hoja-camara')) { stream.getTracks().forEach((t) => t.stop()); return; }
      st.camara = stream;
      hojaCamara(
        '<div class="visor"><video id="video-camara" autoplay playsinline muted></video></div>' +
        '<p class="aviso aviso-revision">' + I.ojoNo + 'Evita mostrar rostros en la foto.</p>' +
        '<button type="button" class="btn btn-primario btn-bloque" data-act="capturar">' + I.camara + 'Tomar foto</button>'
      );
      const v = document.getElementById('video-camara');
      v.srcObject = stream;
      await v.play().catch(() => {});
    } catch (e) {
      const msg = e && e.name === 'NotAllowedError'
        ? 'No diste permiso para usar la cámara. Actívalo en el navegador o usa una foto guardada.'
        : 'No encontramos una cámara disponible. Puedes usar una foto guardada.';
      hojaCamara('<p class="aviso aviso-error" role="alert">' + I.alerta + esc(msg) + '</p>');
    }
  }
  function capturar() {
    const v = document.getElementById('video-camara');
    if (!v || !v.videoWidth) { toast('La cámara todavía no está lista.', 'error'); return; }
    const foto = aJpeg(v, v.videoWidth, v.videoHeight);
    detenerCamara();
    st.borrador = { ...st.borrador, foto, tomadaEn: new Date().toISOString() };
    abrirHojaEvidencia();
  }

  function reducirFoto(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const dato = aJpeg(img, img.naturalWidth, img.naturalHeight);
        URL.revokeObjectURL(url);
        resolve(dato);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No pudimos leer la foto. Intenta con otra.')); };
      img.src = url;
    });
  }

  fotoInput.addEventListener('change', async () => {
    const file = fotoInput.files && fotoInput.files[0];
    if (file && st.perfilFoto) { recortarAvatar(file).then(guardarAvatar, (e) => toast(e.message, 'error')); return; }
    if (!file || !st.borrador) return;
    try {
      const foto = await reducirFoto(file);
      const lm = file.lastModified;
      const ahora = Date.now();
      const tomadaEn = new Date(lm && lm <= ahora + 60000 && ahora - lm < 864e5 ? lm : ahora).toISOString();
      st.borrador = { ...st.borrador, foto, tomadaEn };
      abrirHojaEvidencia();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  function abrirHojaEvidencia(error) {
    const b = st.borrador;
    const reto = st.db.retos.find((r) => r.id === b.retoId);
    const notaPrev = (document.getElementById('ev-nota') || {}).value || '';
    capa.innerHTML = '<div class="velo" data-act="cerrar-capa"></div>' +
      '<section class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-ev">' +
        '<h2 id="h-ev">Enviar evidencia</h2>' +
        '<p class="fila-meta">' + esc(reto ? reto.titulo : '') + '<span class="chip chip-puntos num">+' + (reto ? reto.puntos : 0) + ' pts</span></p>' +
        '<figure class="foto-prev"><img src="' + b.foto + '" alt="Tu foto para el reto"><figcaption>' + I.reloj + 'Tomada ' + esc(fmtHora(b.tomadaEn)) + '</figcaption></figure>' +
        '<p class="aviso aviso-revision">' + I.ojoNo + 'Evita mostrar rostros en la foto.</p>' +
        '<label class="campo">Nota <small>(opcional)</small><textarea class="input" id="ev-nota" maxlength="200" placeholder="Ej.: termostato de la bodega en 25 °C">' + esc(notaPrev) + '</textarea></label>' +
        '<p class="nota-pie">Guardamos la hora de la foto y la hora en que llega al servidor. Tu equipo podrá verla.</p>' +
        (error ? '<p class="aviso aviso-error" role="alert">' + I.alerta + esc(error) + ' Tu foto sigue aquí.</p>' : '') +
        '<button type="button" class="btn btn-primario btn-bloque" data-act="enviar-evidencia">Enviar evidencia</button>' +
        '<button type="button" class="btn btn-secundario btn-bloque" data-act="otra-foto">' + I.camara + 'Tomar otra foto</button>' +
        '<button type="button" class="btn btn-texto btn-bloque" data-act="cerrar-capa">Descartar</button>' +
      '</section>';
    const t = document.getElementById('ev-nota');
    if (t && !error) t.focus({ preventScroll: true });
  }

  // ---------- Perfil: foto de avatar (cuadrada, 128 px, JPEG 0,6) ----------
  function avatarDesde(fuente, ancho, alto) {
    const lado = Math.min(ancho, alto);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 128, 128);
    g.drawImage(fuente, (ancho - lado) / 2, (alto - lado) / 2, lado, lado, 0, 0, 128, 128);
    return c.toDataURL('image/jpeg', 0.6);
  }
  function recortarAvatar(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(avatarDesde(img, img.naturalWidth, img.naturalHeight)); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No pudimos leer la foto. Intenta con otra.')); };
      img.src = url;
    });
  }
  function hojaPerfil(cuerpo) {
    const u = yo();
    capa.innerHTML = '<div class="velo" data-act="cerrar-capa"></div>' +
      '<section class="hoja hoja-perfil" role="dialog" aria-modal="true" aria-labelledby="h-perfil">' +
        '<h2 id="h-perfil">Tu foto de perfil</h2>' + cuerpo +
        (u && u.avatar ? '<button type="button" class="btn btn-texto btn-bloque" data-act="avatar-quitar">Quitar foto</button>' : '') +
        '<button type="button" class="btn btn-texto btn-bloque" data-act="cerrar-capa">Cancelar</button>' +
      '</section>';
  }
  function abrirPerfil() {
    const u = yo();
    if (!u) return;
    hojaPerfil('<div class="perfil-cab">' + avatar(u, 96) + '<div class="fila-cuerpo"><b>' + esc(u.nombre) + '</b><span>Tu equipo verá esta foto en la tabla de puntos.</span></div></div>' +
      (camaraDisponible() ? '<button type="button" class="btn btn-primario btn-bloque" data-act="avatar-camara">' + I.camara + 'Tomar foto</button>' : '') +
      '<button type="button" class="btn btn-secundario btn-bloque" data-act="avatar-archivo">Elegir una foto</button>');
  }
  async function abrirCamaraAvatar() {
    if (!camaraDisponible()) { fotoInput.value = ''; fotoInput.click(); return; }
    detenerCamara();
    hojaPerfil('<div class="visor visor-cuadrado"><p class="visor-espera" role="status">Abriendo la cámara…</p></div>');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
      if (!capa.querySelector('.hoja-perfil')) { stream.getTracks().forEach((t) => t.stop()); return; }
      st.camara = stream;
      hojaPerfil('<div class="visor visor-cuadrado"><video id="video-camara" autoplay playsinline muted></video></div>' +
        '<button type="button" class="btn btn-primario btn-bloque" data-act="avatar-capturar">' + I.camara + 'Tomar foto</button>' +
        '<button type="button" class="btn btn-secundario btn-bloque" data-act="avatar-archivo">Elegir una foto</button>');
      const v = document.getElementById('video-camara');
      v.srcObject = stream;
      await v.play().catch(() => {});
    } catch (e) {
      hojaPerfil('<p class="aviso aviso-error" role="alert">' + I.alerta + 'No pudimos abrir la cámara. Elige una foto guardada.</p>' +
        '<button type="button" class="btn btn-secundario btn-bloque" data-act="avatar-archivo">Elegir una foto</button>');
    }
  }
  function capturarAvatar() {
    const v = document.getElementById('video-camara');
    if (!v || !v.videoWidth) { toast('La cámara todavía no está lista.', 'error'); return; }
    const foto = avatarDesde(v, v.videoWidth, v.videoHeight);
    detenerCamara();
    guardarAvatar(foto);
  }
  async function guardarAvatar(foto) {
    const u = yo();
    if (!u) return;
    try {
      await accion('actualizarAvatar', { usuarioId: u.id, avatar: foto });
      st.perfilFoto = false;
      cerrarCapa();
      render();
      toast(foto ? 'Foto de perfil actualizada.' : 'Foto de perfil quitada.');
    } catch (e) { toast(e.message, 'error'); }
  }

  // ---------- Equipo ----------
  function vistaEquipo(u) {
    const eq = st.db.equipos.find((e) => e.id === u.equipoId);
    if (!eq) return estadoVacio('No perteneces a un equipo', 'Los equipos son para empleados. Revisa el avance en Empresas.');
    const tabla = L.tablaEquipo(st.db, eq.id);
    const max = Math.max(1, ...tabla.miembros.map((m) => m.puntos));
    const mon = st.db.monitorActual;
    const monUser = mon ? st.db.usuarios.find((x) => x.id === mon.usuarioId) : null;
    let estadoMon;
    if (u.rol === 'admin') estadoMon = mon && monUser ? 'Monitor actual: <b>' + esc(monUser.nombre) + '</b>' : 'Sin monitor. Asígnalo en Admin.';
    else if (u.rol === 'monitor') estadoMon = 'Tú eres el monitor del equipo';
    else estadoMon = mon ? 'Hay un monitor activo' : 'Aún no hay monitor';

    const evs = st.db.evidencias.filter((e) => e.equipoId === eq.id).slice().sort((a, b) => String(b.recibidoEn).localeCompare(String(a.recibidoEn)));
    const enRev = evs.filter((e) => e.estado === 'en_revision').length;

    return '<div class="titulo-vista"><h1>Equipo</h1>' + DEMO + '</div>' +
      '<section class="tarjeta" aria-label="Resumen">' +
        '<p class="sub">' + esc(eq.nombre) + ' · código ' + esc(eq.codigo) + '</p>' +
        '<p class="resumen"><span class="cifra" data-count="eq-total" data-val="' + tabla.total + '">' + tabla.total + '</span><span class="cifra-unidad">puntos del equipo</span></p>' +
        '<p class="sub">' + tabla.miembros.length + ' miembros · ' + evs.filter((e) => e.estado === 'valida').length + ' evidencias válidas · ' + enRev + ' en revisión</p>' +
        '<p class="monitor-estado">' + I.monitor + '<span>' + estadoMon + '</span></p>' +
      '</section>' +
      '<section aria-labelledby="h-tabla"><h2 id="h-tabla" style="margin-bottom:10px">Tabla de puntos</h2>' +
        (tabla.miembros.length
          ? '<ol class="lista lista-tarjeta tabla-pts">' + tabla.miembros.map((m, i) => {
              const esYo = m.id === u.id;
              const top = i < 3 ? ' top-' + (i + 1) : '';
              const ancho = m.puntos > 0 ? Math.max(4, Math.round(m.puntos / max * 100)) : 0;
              return '<li class="fila stag' + top + (esYo ? ' fila-yo' : '') + '" data-flip="' + esc(m.id) + '"' + (esYo ? ' aria-current="true"' : '') + ' style="--d:' + i + '">' +
                '<span class="podio">' + (i === 0 ? I.corona : '') + avatar(usuarioPorId(m.id) || m, 40) +
                  '<span class="puesto' + top + '"><span class="num">' + (i + 1) + '</span></span></span>' +
                '<div class="fila-cuerpo"><b>' + esc(m.nombre) + (esYo ? ' <span class="chip chip-tu">Tú</span>' : '') + '</b>' +
                '<div class="barra-pts' + (ancho ? '' : ' cero') + '" aria-hidden="true">' + (ancho ? '<span style="width:' + ancho + '%"></span>' : '') + '</div></div>' +
                '<span class="lado"><b class="num" data-count="pts-' + esc(m.id) + '" data-val="' + m.puntos + '">' + m.puntos + '</b><span>pts</span></span></li>';
            }).join('') + '</ol>'
          : '<p class="sub">Aún no hay miembros. Comparte el código ' + esc(eq.codigo) + '.</p>') +
        '<p class="nota-pie" style="margin-top:8px">Solo suman las evidencias válidas. Con ' + L.UMBRAL_REPORTES + ' reportes de compañeros distintos, una evidencia pasa a revisión y deja de sumar.</p>' +
      '</section>' +
      '<section aria-labelledby="h-feed"><h2 id="h-feed" style="margin-bottom:10px">Evidencias</h2>' +
        (evs.length
          ? '<div style="display:flex;flex-direction:column;gap:12px">' + evs.map((e) => tarjetaEvidencia(e, u, false)).join('') + '</div>'
          : estadoVacio('Nadie ha subido evidencias', 'Cumple un reto y tu foto aparecerá aquí.', '<button class="btn btn-primario" data-act="tab" data-tab="retos">Ir a retos</button>')) +
      '</section>';
  }

  function tarjetaEvidencia(e, u, modoMonitor) {
    const autor = st.db.usuarios.find((x) => x.id === e.usuarioId);
    const reto = st.db.retos.find((r) => r.id === e.retoId);
    const propia = e.usuarioId === u.id;
    const yaReporte = (e.reportes || []).some((r) => r.usuarioId === u.id);
    const n = (e.reportes || []).length;
    let pie;
    if (modoMonitor) {
      pie = propia
        ? '<span>Es tuya: la resolverá el próximo monitor.</span>'
        : '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;padding-top:8px">' +
            '<button class="btn btn-peligro" data-act="resolver" data-ev="' + esc(e.id) + '" data-decision="rechazar">' + I.x + 'Rechazar</button>' +
            '<button class="btn btn-tonal" data-act="resolver" data-ev="' + esc(e.id) + '" data-decision="aprobar" style="background:var(--verde);color:#fff">' + I.check + 'Aprobar</button></div>';
    } else {
      let texto;
      if (e.estado === 'en_revision') texto = (st.db.monitorActual ? 'El monitor la está revisando' : 'Esperando monitor') + ' · no suma puntos';
      else if (e.estado === 'rechazada') texto = 'Rechazada por el monitor · no suma';
      else if (e.revisada) texto = 'Aprobada por el monitor';
      else texto = n === 0 ? 'Sin reportes' : n === 1 ? '1 reporte' : n + ' reportes';
      const puede = u.rol !== 'admin' && !propia && !yaReporte && e.estado === 'valida' && !e.revisada;
      const boton = puede
        ? '<button class="btn btn-texto" data-act="reportar" data-ev="' + esc(e.id) + '" aria-label="Reportar evidencia de ' + esc(autor ? autor.nombre : '') + '">' + I.flag + 'Reportar</button>'
        : (propia ? '<span>Tu evidencia</span>' : (yaReporte ? '<span>Ya la reportaste</span>' : ''));
      pie = '<span>' + texto + '</span>' + boton;
    }
    const motivos = modoMonitor && n
      ? '<ul class="lista" style="display:flex;flex-direction:column;gap:4px">' + e.reportes.map((r) => '<li class="evidencia-meta">' + I.flag + esc(MOTIVO[r.motivo] ? MOTIVO[r.motivo][0] : r.motivo) + '</li>').join('') + '</ul>'
      : '';
    return '<article class="evidencia">' +
      '<div class="evidencia-cab">' + avatar(autor, 40) +
        '<div class="fila-cuerpo"><b>' + esc(autor ? autor.nombre : 'Usuario') + (propia ? ' (tú)' : '') + '</b><span>' + esc(reto ? reto.titulo : '') + ' · +' + e.puntos + ' pts</span></div>' + chipEstado(e.estado) + '</div>' +
      '<img class="evidencia-foto" src="' + esc(e.foto) + '" alt="Foto de ' + esc(autor ? autor.nombre : '') + ' para el reto" loading="lazy">' +
      (e.nota ? '<p>' + esc(e.nota) + '</p>' : '') +
      '<p class="evidencia-meta">' + I.reloj + 'Tomada ' + esc(fmtHora(e.tomadaEn)) + ' · recibida ' + esc(fmtHora(e.recibidoEn)) + '</p>' +
      motivos +
      '<div class="evidencia-pie">' + pie + '</div></article>';
  }

  function abrirHojaReporte(evId, error) {
    const e = st.db.evidencias.find((x) => x.id === evId);
    if (!e) return;
    const autor = st.db.usuarios.find((x) => x.id === e.usuarioId);
    const n = (e.reportes || []).length;
    const sel = (document.querySelector('input[name="motivo"]:checked') || {}).value || '';
    capa.innerHTML = '<div class="velo" data-act="cerrar-capa"></div>' +
      '<section class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-rep">' +
        '<h2 id="h-rep">Reportar evidencia de ' + esc(autor ? autor.nombre : '') + '</h2>' +
        '<fieldset style="border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:8px"><legend class="campo" style="margin-bottom:8px">¿Qué no cuadra?</legend>' +
        L.MOTIVOS.map((m) => '<label class="opcion"><input type="radio" name="motivo" value="' + m + '"' + (sel === m ? ' checked' : '') + '><span><b>' + MOTIVO[m][0] + '</b><small>' + MOTIVO[m][1] + '</small></span></label>').join('') +
        '</fieldset>' +
        '<p class="aviso aviso-revision">' + I.flag + (n + 1 >= L.UMBRAL_REPORTES
          ? 'Ya tiene ' + n + ' reporte. Con el tuyo pasa a revisión y deja de sumar sus ' + e.puntos + ' puntos.'
          : 'Con ' + L.UMBRAL_REPORTES + ' reportes de compañeros distintos pasa a revisión.') + '</p>' +
        (error ? '<p class="aviso aviso-error" role="alert">' + I.alerta + esc(error) + '</p>' : '') +
        '<button type="button" class="btn btn-primario btn-bloque" data-act="enviar-reporte" data-ev="' + esc(e.id) + '">Enviar reporte</button>' +
        '<button type="button" class="btn btn-texto btn-bloque" data-act="cerrar-capa">Cancelar</button>' +
      '</section>';
  }

  // ---------- Empresas ----------
  function escala(pct) {
    const pos = Math.max(0, Math.min(130, pct * 100)) / 130 * 100;
    return '<div class="escala" role="img" aria-label="Escala de zonas: ' + fmtPct(pct) + ' de la meta">' +
      '<div class="escala-barra"><span></span><span></span><span></span><i class="escala-marca" style="left:' + pos.toFixed(2) + '%"></i></div>' +
      '<div class="escala-rotulos"><span style="left:0;translate:0 0">0 %</span><span style="left:' + (90 / 130 * 100).toFixed(2) + '%">90 %</span><span style="left:' + (110 / 130 * 100).toFixed(2) + '%">110 %</span></div></div>';
  }

  function vistaEmpresas(u) {
    const r = st.resultadoEmpresa;
    const est = st.db.estadisticas || L.estadisticas(st.db.empresas);
    const pz = est.porZona || { ahorro: 0, zona_segura: 0, recargo: 0 };
    const filas = L.ranking(st.db, st.tamano);

    let resultado = '';
    if (r) {
      const ah = r.ahorroPct;
      resultado = '<section class="tarjeta tarjeta-sol" aria-live="polite" aria-labelledby="h-res">' +
        '<h2 id="h-res">' + esc(r.empresa.nombre) + '</h2><p class="sub">' + TAM[r.empresa.tamano] + ' · ' + fmtNum(r.empresa.consumoKwh) + ' de ' + fmtNum(r.empresa.metaKwh) + ' kWh</p>' +
        '<div class="resultado-medidor">' + medidor(r.pct, r.zona) + '<span class="pop">' + chipZona(r.zona, true) + '</span></div>' +
        escala(r.pct) +
        '<p><b>' + (ah >= 0 ? 'Ahorra ' + fmtPct(ah) : 'Se pasó ' + fmtPct(-ah)) + '</b> frente a la meta. ' + ZONA[r.zona].detalle + '</p>' +
        '</section>';
    }

    return '<div class="titulo-vista"><h1>Empresas</h1>' + DEMO + '</div>' +
      '<form class="tarjeta" data-form="empresa" novalidate aria-labelledby="h-reg">' +
        '<h2 id="h-reg">Registrar empresa</h2>' +
        '<p class="sub">Copia de la factura el consumo y la meta del ciclo.</p>' +
        campo('nombre', 'Nombre de la empresa', 'maxlength="60" required autocomplete="organization"', 'Como aparece en la factura.') +
        '<fieldset style="border:0;margin:0;padding:0" class="campo"><legend style="margin-bottom:6px">Tamaño</legend>' +
          segmentado('form-tamano', 'radiogroup', 'Tamaño', L.TAMANOS.map((t) => [t, TAM[t]]), st.formTamano || 'mediana', 'form-tamano', 'tamano') +
          '</fieldset>' +
        '<div class="dos-col">' +
          campo('consumo', 'Consumo', 'type="number" inputmode="decimal" min="0" step="any" required', '', 'kWh') +
          campo('meta', 'Meta', 'type="number" inputmode="decimal" min="0" step="any" required', '', 'kWh') +
        '</div>' +
        '<p id="previa-zona" aria-live="polite" class="nota-pie">Meta = mediana del consumo de los 12 meses anteriores (Res. CREG 101 120 de 2026).</p>' +
        '<p class="error" id="error-empresa" hidden></p>' +
        '<button class="btn btn-primario btn-bloque" type="submit">Calcular zona y registrar</button>' +
      '</form>' +
      resultado +
      '<section class="tarjeta" aria-labelledby="h-est"><h2 id="h-est">Estadísticas</h2>' +
        '<div class="stats">' +
          '<div class="stat chip-ahorro"><b data-count="z-a" data-val="' + pz.ahorro + '">' + pz.ahorro + '</b><span>' + I.ahorro + 'Ahorro</span></div>' +
          '<div class="stat chip-zona_segura"><b data-count="z-s" data-val="' + pz.zona_segura + '">' + pz.zona_segura + '</b><span>' + I.zona_segura + 'Segura</span></div>' +
          '<div class="stat chip-recargo"><b data-count="z-r" data-val="' + pz.recargo + '">' + pz.recargo + '</b><span>' + I.recargo + 'Recargo</span></div>' +
        '</div>' +
        '<p class="sub">' + (est.totalEmpresas || 0) + ' empresas · ahorro promedio <b class="num">' + fmtPct(est.ahorroPromedio || 0) + '</b></p>' +
      '</section>' +
      '<section aria-labelledby="h-rank" style="display:flex;flex-direction:column;gap:10px"><h2 id="h-rank">Ranking por tamaño</h2>' +
        segmentado('ranking', 'tablist', 'Tamaño', L.TAMANOS.map((t) => [t, TAM_PL[t]]), st.tamano, 'tamano', 'tamano') +
        '<p class="nota-pie">Primero quien más ahorra frente a su meta. Si empatan, gana el equipo con más puntos.</p>' +
        (filas.length
          ? '<ol class="lista lista-tarjeta" data-lista="' + st.tamano + '">' + filas.map((f, i) => {
              const mia = (st.db.empresas.find((e) => e.id === f.id) || {}).equipoId === u.equipoId && u.equipoId;
              const nueva = r && r.empresa.id === f.id;
              return '<li class="fila stag' + (mia || nueva ? ' fila-yo' : '') + '" data-flip="' + esc(f.id) + '" style="--d:' + i + '">' +
                '<span class="puesto' + (f.puesto <= 3 ? ' top-' + f.puesto : '') + '"><span class="num">' + f.puesto + '</span></span>' +
                '<div class="fila-cuerpo"><b>' + esc(f.nombre) + (mia ? ' <span class="chip chip-tu">Tu empresa</span>' : nueva ? ' <span class="chip chip-tu">Nueva</span>' : '') + '</b>' +
                '<span class="fila-meta" style="font-size:14px">' + chipZona(f.zona) + '<span class="num">' + fmtPct(f.pct) + ' de la meta</span></span>' +
                (f.empate ? '<span style="font-size:13px;font-weight:700">Empate en ahorro · desempata por puntos</span>' : '') + '</div>' +
                '<span class="lado"><b class="' + (f.ahorroPct < 0 ? 'negativo' : '') + '">' + (f.ahorroPct > 0 ? '+' : f.ahorroPct < 0 ? '−' : '') + fmtPct(Math.abs(f.ahorroPct)) + '</b><span>' + f.puntos + ' pts</span></span></li>';
            }).join('') + '</ol>'
          : estadoVacio('Aún no hay empresas ' + TAM_PL[st.tamano].toLowerCase(), 'Registra la primera con el formulario.')) +
        '<p class="nota-pie">Los puntos miden participación del equipo, no kWh ahorrados.</p>' +
      '</section>';
  }

  // ---------- Monitor ----------
  function vistaMonitor(u) {
    const pend = st.db.evidencias.filter((e) => e.estado === 'en_revision' && e.equipoId === u.equipoId);
    return '<div class="titulo-vista"><h1>Monitor</h1>' + DEMO + '</div>' +
      '<p class="aviso aviso-info">' + I.monitor + 'Revisa lo que tus compañeros reportaron. Aprobar devuelve los puntos; rechazar los quita. Tu nombre no se muestra al equipo.</p>' +
      (pend.length
        ? '<div style="display:flex;flex-direction:column;gap:12px">' + pend.map((e) => tarjetaEvidencia(e, u, true)).join('') + '</div>'
        : estadoVacio('No hay evidencias en revisión', 'Cuando una evidencia reciba ' + L.UMBRAL_REPORTES + ' reportes, aparecerá aquí.'));
  }

  // ---------- Admin ----------
  function vistaAdmin() {
    const mon = st.db.monitorActual;
    const monUser = mon ? st.db.usuarios.find((x) => x.id === mon.usuarioId) : null;
    const hist = (st.db.historialMonitores || []).slice().reverse();
    const cuenta = { admin: 0, empleado: 0, monitor: 0 };
    st.db.usuarios.forEach((x) => { cuenta[x.rol] = (cuenta[x.rol] || 0) + 1; });
    return '<div class="admin-banner">' + ilustracion('60 70 240 72', 'il-animada', 'El sol de Helios sobre el edificio central') + '</div>' +
      '<div class="titulo-vista"><h1>Panel del administrador</h1>' + DEMO + '</div>' +
      '<button type="button" class="btn btn-primario btn-bloque" data-act="abrir-sorteo">' + I.dados + 'Agregar nuevo monitor</button>' +
      '<section class="tarjeta" aria-labelledby="h-mon"><h2 id="h-mon">Monitor del equipo</h2>' +
        (monUser
          ? '<p class="monitor-estado">' + I.monitor + '<span>Monitor actual: <b>' + esc(monUser.nombre) + '</b> desde ' + esc(fmtHora(mon.desde)) + '</span></p>'
          : '<p class="monitor-estado">' + I.monitor + '<span>Aún no hay monitor. Las evidencias en revisión esperan.</span></p>') +
        '<p class="nota-pie">El sorteo se hace en el servidor entre los empleados. Los empleados solo ven que hay un monitor activo, no su nombre.</p>' +
      '</section>' +
      '<section class="tarjeta" aria-labelledby="h-hist"><h2 id="h-hist">Historial de monitores</h2>' +
        (hist.length
          ? '<ul class="lista">' + hist.map((h) => '<li class="fila" style="min-height:56px;padding:6px 0"><div class="fila-cuerpo"><b>' + esc(h.nombre) + '</b><span>Desde ' + esc(fmtHora(h.desde)) + (h.hasta ? ' hasta ' + esc(fmtHora(h.hasta)) : ' · actual') + '</span></div></li>').join('') + '</ul>'
          : '<p class="sub">Todavía no se ha asignado ningún monitor.</p>') +
      '</section>' +
      '<section class="tarjeta" aria-labelledby="h-us"><h2 id="h-us">Usuarios registrados</h2>' +
        '<p class="sub num">' + cuenta.empleado + ' empleados · ' + cuenta.monitor + ' monitor · ' + cuenta.admin + ' administrador</p></section>' +
      '<section class="tarjeta tarjeta-calida" aria-labelledby="h-datos"><h2 id="h-datos">Datos de demostración</h2>' +
        '<p class="sub">' + (st.modo === 'servidor' ? 'Guardados en data/db.json del servidor.' : 'Guardados solo en este celular.') + '</p>' +
        '<button type="button" class="btn btn-peligro btn-bloque" data-act="pedir-reinicio">Reiniciar datos de muestra</button></section>';
  }

  function abrirSorteo() {
    st.sorteo = { fase: 'lista' };
    pintarSorteo();
  }
  function pintarSorteo(error) {
    const s = st.sorteo;
    if (!s) { capa.innerHTML = ''; return; }
    const usuarios = st.db.usuarios;
    let cuerpo;
    if (s.fase === 'lista') {
      cuerpo = '<p class="sub">Usuarios registrados (' + usuarios.length + ')</p>' +
        '<ul class="lista usuarios-lista">' + usuarios.map((x) => '<li><b>' + esc(x.nombre) + '</b><span class="chip chip-rol">' + ROL[x.rol] + '</span></li>').join('') + '</ul>' +
        (error ? '<p class="aviso aviso-error" role="alert">' + I.alerta + esc(error) + '</p>' : '') +
        '<button type="button" class="btn btn-primario btn-bloque" data-act="elegir-azar">' + I.dados + 'Elegir al azar</button>';
    } else if (s.fase === 'girando') {
      cuerpo = '<div class="ruleta ruleta-ventana" aria-hidden="true"><div class="ruleta-tira" id="ruleta"></div></div><p class="sub" role="status">Eligiendo al azar…</p>';
    } else {
      cuerpo = '<div class="ruleta final" role="status"><span class="ruleta-nombre">' + esc(s.elegido.nombre) + '</span></div>' +
        '<p>Resultado del sorteo: <b>' + esc(s.elegido.nombre) + '</b> será el nuevo monitor.</p>' +
        (error ? '<p class="aviso aviso-error" role="alert">' + I.alerta + esc(error) + '</p>' : '') +
        '<button type="button" class="btn btn-primario btn-bloque" data-act="confirmar-monitor">' + I.check + 'Confirmar</button>' +
        '<button type="button" class="btn btn-secundario btn-bloque" data-act="elegir-azar">' + I.dados + 'Volver a sortear</button>';
    }
    capa.innerHTML = '<div class="velo" data-act="cerrar-sorteo"></div>' +
      '<section class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-sorteo"><h2 id="h-sorteo">Agregar nuevo monitor</h2>' + cuerpo +
      (s.fase !== 'girando' ? '<button type="button" class="btn btn-texto btn-bloque" data-act="cerrar-sorteo">Cancelar</button>' : '') + '</section>';
  }
  // Tragamonedas: una tira de nombres que gira, desacelera y se detiene en el elegido.
  function animarRuleta(nombres, final) {
    const tira = document.getElementById('ruleta');
    if (!tira) return Promise.resolve();
    const lista = nombres.length ? nombres : [final];
    const vueltas = lista.length < 4 ? 8 : 4;
    const items = [];
    for (let v = 0; v < vueltas; v++) lista.forEach((n) => items.push(n));
    items.push(final);
    tira.innerHTML = items.map((n) => '<span>' + esc(n) + '</span>').join('');
    const alto = tira.firstElementChild ? tira.firstElementChild.getBoundingClientRect().height || 96 : 96;
    return FX.tragamonedas(tira, alto, items.length - 1);
  }

  function revisarAvisoMonitor(u) {
    const m = st.db.monitorActual;
    if (u.rol !== 'monitor' || !m || m.usuarioId !== u.id || capa.innerHTML) return;
    const clave = u.id + '|' + m.desde;
    if (ls.get(K.visto) === clave) return;
    capa.innerHTML = '<section class="pantalla-monitor" role="dialog" aria-modal="true" aria-labelledby="h-tm">' +
      '<div class="monitor-sol" aria-hidden="true"><svg viewBox="0 0 160 160"><g class="rayos" stroke="#EBC925" stroke-width="6" stroke-linecap="round">' +
        Array.from({ length: 12 }, (_, k) => '<line x1="80" y1="26" x2="80" y2="10" transform="rotate(' + (k * 30) + ' 80 80)"/>').join('') +
      '</g><circle class="nucleo" cx="80" cy="80" r="40" fill="#EBC925"/><path class="chispa" d="M124 14l5 15 15 5-15 5-5 15-5-15-15-5 15-5z" fill="#9FD1E0"/></svg></div>' +
      '<h1 id="h-tm">Tú eres el monitor</h1>' +
      '<p>Te tocó revisar las evidencias que tus compañeros reportaron. Aprueba las que están bien y rechaza las que no.</p>' +
      '<p>Tu nombre no se muestra al equipo: solo saben que hay un monitor activo.</p>' +
      '<button type="button" class="btn btn-sol btn-bloque" data-act="monitor-visto" data-clave="' + esc(clave) + '">Entendido</button></section>';
    const b = capa.querySelector('button');
    if (b) b.focus();
  }

  // ---------- eventos (delegados) ----------
  async function conBoton(btn, textoOcupado, fn) {
    const original = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = textoOcupado; }
    try { await fn(); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
  }

  document.addEventListener('pointerdown', FX.ripple, { passive: true });
  document.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const u = yo();
    switch (act) {
      case 'recargar': location.reload(); break;
      case 'tab':
        st.tab = el.dataset.tab;
        render();
        { const v = document.getElementById('vista'); if (v) { v.scrollTop = 0; v.focus({ preventScroll: true }); } }
        break;
      case 'salir': cerrarSesion(); break;
      case 'entrada-modo':
        if (st.entrada === el.dataset.modo) break;
        st.segEntrada = Number(el.parentElement.dataset.i);
        st.entrada = el.dataset.modo; st.quieto = true; render();
        { const b = app.querySelector('[data-act="entrada-modo"][aria-selected="true"]'); if (b) b.focus({ preventScroll: true }); }
        break;
      case 'tamano': st.tamano = el.dataset.tamano; st.cambioLista = true; render(); break;
      case 'form-tamano': {
        st.formTamano = el.dataset.tamano;
        const seg = el.parentElement;
        const ind = seg.querySelector('.seg-ind');
        const desde = Number(seg.dataset.i);
        seg.dataset.i = el.dataset.k;
        seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === el)));
        FX.deslizar(ind, desde, Number(el.dataset.k));
        actualizarPrevia();
        break;
      }
      case 'perfil': abrirPerfil(); break;
      case 'avatar-camara': st.perfilFoto = true; abrirCamaraAvatar(); break;
      case 'avatar-archivo': st.perfilFoto = true; detenerCamara(); fotoInput.value = ''; fotoInput.click(); break;
      case 'avatar-capturar': capturarAvatar(); break;
      case 'avatar-quitar': guardarAvatar(null); break;
      case 'cumplir':
        st.borrador = { retoId: el.dataset.reto };
        abrirCamara();
        break;
      case 'otra-foto': abrirCamara(); break;
      case 'capturar': capturar(); break;
      case 'elegir-archivo': elegirArchivo(); break;
      case 'cerrar-capa': cerrarCapa(); st.borrador = null; st.perfilFoto = false; if (st.pendiente) render(); break;
      case 'enviar-evidencia': {
        const b = st.borrador;
        const nota = (document.getElementById('ev-nota') || {}).value || '';
        await conBoton(el, 'Enviando…', async () => {
          try {
            const r = await accion('cumplirReto', { usuarioId: u.id, retoId: b.retoId, foto: b.foto, nota, tomadaEn: b.tomadaEn });
            capa.innerHTML = '';
            st.borrador = null;
            toast('Evidencia enviada: +' + r.puntos + ' puntos para tu equipo.');
            st.celebrar = { retoId: b.retoId, puntos: r.puntos };
            render();
          } catch (e) { abrirHojaEvidencia(e.message); }
        });
        break;
      }
      case 'reportar': abrirHojaReporte(el.dataset.ev); break;
      case 'enviar-reporte': {
        const motivo = (document.querySelector('input[name="motivo"]:checked') || {}).value;
        if (!motivo) { abrirHojaReporte(el.dataset.ev, 'Elige un motivo.'); return; }
        await conBoton(el, 'Enviando…', async () => {
          try {
            const r = await accion('reportarEvidencia', { usuarioId: u.id, evidenciaId: el.dataset.ev, motivo });
            capa.innerHTML = '';
            toast(r.estado === 'en_revision' ? 'Reporte enviado. La evidencia pasó a revisión y ya no suma.' : 'Reporte enviado. Gracias por cuidar el juego limpio.');
            render();
          } catch (e) { abrirHojaReporte(el.dataset.ev, e.message); }
        });
        break;
      }
      case 'resolver':
        await conBoton(el, 'Guardando…', async () => {
          try {
            const r = await accion('resolverEvidencia', { usuarioId: u.id, evidenciaId: el.dataset.ev, decision: el.dataset.decision });
            toast(r.estado === 'valida' ? 'Aprobada: vuelve a sumar puntos.' : 'Rechazada: no suma puntos.');
            render();
          } catch (e) { toast(e.message, 'error'); }
        });
        break;
      case 'abrir-sorteo': abrirSorteo(); break;
      case 'cerrar-sorteo': if (st.sorteo && st.sorteo.fase === 'girando') return; st.sorteo = null; capa.innerHTML = ''; break;
      case 'elegir-azar':
        await conBoton(el, 'Sorteando…', async () => {
          try {
            const r = await accion('sortearMonitor', { usuarioId: u.id });
            st.sorteo = { fase: 'girando', nombres: r.nombres, elegido: r.elegido };
            pintarSorteo();
            await animarRuleta(r.nombres, r.elegido.nombre);
            if (st.sorteo) { st.sorteo.fase = 'resultado'; pintarSorteo(); }
          } catch (e) { st.sorteo = { fase: 'lista' }; pintarSorteo(e.message); }
        });
        break;
      case 'confirmar-monitor':
        await conBoton(el, 'Confirmando…', async () => {
          try {
            const r = await accion('confirmarMonitor', { usuarioId: u.id, elegidoId: st.sorteo.elegido.id });
            st.sorteo = null;
            capa.innerHTML = '';
            toast('Nuevo monitor: ' + r.monitor.nombre + '. Le aparecerá el aviso en su celular.');
            render();
          } catch (e) { pintarSorteo(e.message); }
        });
        break;
      case 'monitor-visto':
        ls.set(K.visto, el.dataset.clave);
        capa.innerHTML = '';
        st.tab = 'monitor';
        render();
        break;
      case 'pedir-reinicio':
        capa.innerHTML = '<div class="velo" data-act="cerrar-capa"></div><section class="hoja" role="alertdialog" aria-modal="true" aria-labelledby="h-rei">' +
          '<h2 id="h-rei">¿Reiniciar los datos de muestra?</h2><p class="sub">Se borran las empresas, usuarios y evidencias nuevas, y se quita el monitor. Los demás celulares tendrán que volver a registrarse.</p>' +
          '<button type="button" class="btn btn-peligro btn-bloque" data-act="reiniciar">Sí, reiniciar</button>' +
          '<button type="button" class="btn btn-texto btn-bloque" data-act="cerrar-capa">Cancelar</button></section>';
        break;
      case 'reiniciar':
        await conBoton(el, 'Reiniciando…', async () => {
          try {
            await accion('reiniciarDatos', { usuarioId: u.id });
            capa.innerHTML = '';
            st.resultadoEmpresa = null;
            ls.del(K.visto);
            toast('Datos de muestra restaurados.');
            render();
          } catch (e) { toast(e.message, 'error'); }
        });
        break;
      default: break;
    }
  });

  document.addEventListener('submit', async (ev) => {
    const form = ev.target.closest('form[data-form]');
    if (!form) return;
    ev.preventDefault();
    const tipo = form.dataset.form;
    const btn = form.querySelector('button[type="submit"]');
    const datos = Object.fromEntries(new FormData(form).entries());
    form.querySelectorAll('[aria-invalid]').forEach((x) => { x.removeAttribute('aria-invalid'); const a = document.getElementById(x.id + '-ayuda'); if (a) { a.textContent = a.dataset.base; a.classList.remove('mal'); } });
    const mostrarError = (id, msg) => {
      const p = document.getElementById(id);
      // Señala el campo relacionado con el mensaje, si se puede deducir.
      const m = msg.toLowerCase();
      const campoMal = ['nombre', 'codigo', 'pin', 'consumo', 'meta'].map((n) => form.elements[n]).filter(Boolean).find((x) =>
        (x.name === 'codigo' && /c[oó]digo/.test(m)) || (x.name === 'pin' && /pin/.test(m)) || (x.name === 'consumo' && /consumo/.test(m)) ||
        (x.name === 'meta' && /meta/.test(m)) || (x.name === 'nombre' && /nombre/.test(m)) || (!x.value.trim() && x.required));
      if (campoMal) {
        campoMal.setAttribute('aria-invalid', 'true');
        const a = document.getElementById(campoMal.id + '-ayuda');
        if (a) { a.textContent = msg; a.classList.add('mal'); }
        campoMal.focus({ preventScroll: false });
        if (p) p.hidden = true;
        return;
      }
      if (p) { p.innerHTML = I.alerta + '<span>' + esc(msg) + '</span>'; p.hidden = false; }
    };
    if (tipo === 'registro' || tipo === 'admin') {
      await conBoton(btn, 'Entrando…', async () => {
        try {
          const r = tipo === 'registro'
            ? await accion('registrar', { nombre: datos.nombre, codigo: datos.codigo })
            : await accion('entrarAdmin', { pin: datos.pin });
          iniciarSesion(r.usuario);
        } catch (e) { mostrarError('error-entrada', e.message); }
      });
    } else if (tipo === 'empresa') {
      await conBoton(btn, 'Calculando…', async () => {
        try {
          const u = yo();
          const r = await accion('crearEmpresa', { usuarioId: u && u.id, nombre: datos.nombre, tamano: st.formTamano || 'mediana', consumoKwh: datos.consumo, metaKwh: datos.meta });
          st.resultadoEmpresa = r;
          st.animarMedidor = true;
          st.tamano = r.empresa.tamano;
          form.reset();
          render();
          toast('Empresa registrada: ' + ZONA[r.zona].label + '.');
        } catch (e) { mostrarError('error-empresa', e.message); }
      });
    }
  });

  function actualizarPrevia() {
    const form = document.querySelector('form[data-form="empresa"]');
    const p = document.getElementById('previa-zona');
    if (!form || !p) return;
    const c = form.elements.consumo.value;
    const m = form.elements.meta.value;
    const z = c !== '' && m !== '' ? L.calcularZona(c, m) : null;
    p.className = z ? 'fila-meta' : 'nota-pie';
    p.innerHTML = z
      ? 'Va en <b class="num">' + fmtPct(z.pct) + '</b> de la meta ' + chipZona(z.zona)
      : 'Meta = mediana del consumo de los 12 meses anteriores (Res. CREG 101 120 de 2026).';
  }
  document.addEventListener('input', (ev) => {
    if (ev.target.getAttribute('aria-invalid')) {
      ev.target.removeAttribute('aria-invalid');
      const a = document.getElementById(ev.target.id + '-ayuda');
      if (a) { a.textContent = a.dataset.base; a.classList.remove('mal'); }
    }
    if (ev.target.closest('form[data-form="empresa"]')) actualizarPrevia();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && capa.innerHTML && !(st.sorteo && st.sorteo.fase === 'girando') && !capa.querySelector('.pantalla-monitor')) {
      cerrarCapa();
      st.sorteo = null;
      st.borrador = null;
    }
  });

  // ---------- arranque y sondeo cada 3 s ----------
  (async function iniciar() {
    await sincronizar();
    render();
    setInterval(async () => {
      if (document.hidden || st.modo !== 'servidor') return;
      if (await sincronizar()) renderSuave();
    }, SONDEO_MS);
    document.addEventListener('visibilitychange', async () => {
      if (!document.hidden && st.modo === 'servidor' && await sincronizar()) renderSuave();
    });
  })();
})();
