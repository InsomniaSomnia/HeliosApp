'use strict';
/*
 * HeliosApp · servidor sin dependencias (solo módulos nativos de Node).
 *   node servidor/servidor.js             → http://0.0.0.0:3000
 *   node servidor/servidor.js --reiniciar → vuelve a los datos de muestra y arranca
 * Solo para uso local o en red: en Vercel la carpeta public/ se sirve como sitio estático
 * y la app pasa sola a modo demostración (localStorage) porque /api no existe.
 * GET  /api/db       → todo el JSON (ETag por versión; 304 si no cambió)
 * POST /api/accion   → { tipo, payload } aplicado en cola y guardado con escritura atómica
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const L = require('../public/js/logic.js');
const { crearSemilla } = require('../public/js/seed.js');

// Solo se sirve public/: data/ y servidor/ no quedan expuestos como archivos estáticos.
const RAIZ = path.join(__dirname, '..', 'public');
const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');
const PUERTO = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 4 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const ahoraISO = () => new Date().toISOString();
const semillaFresca = () => L.recalcular(crearSemilla(), ahoraISO());

function escribirDb(db) {
  const tmp = DB_PATH + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_PATH); // rename es atómico en el mismo sistema de archivos
}

function cargarDb() {
  if (process.argv.includes('--reiniciar') || !fs.existsSync(DB_PATH)) {
    const s = semillaFresca();
    escribirDb(s);
    return s;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch (e) {
    const respaldo = DB_PATH + '.danado-' + Date.now();
    fs.copyFileSync(DB_PATH, respaldo);
    console.warn('data/db.json estaba dañado; se guardó copia en ' + respaldo + ' y se cargaron los datos de muestra.');
    const s = semillaFresca();
    escribirDb(s);
    return s;
  }
}

let db = cargarDb();

// Cola: una acción a la vez, para que dos celulares no se pisen.
let cola = Promise.resolve();
function enCola(fn) {
  const p = cola.then(fn, fn);
  cola = p.catch(() => {});
  return p;
}

const ctx = () => ({
  ahora: ahoraISO(),
  randomInt: (n) => crypto.randomInt(n),
  nuevoId: (prefijo) => prefijo + '-' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
  semilla: crearSemilla
});

function enviarJson(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store', ...(extra || {}) });
  res.end(body);
}

function leerCuerpo(req) {
  return new Promise((resolve, reject) => {
    let tam = 0;
    const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > MAX_BODY) { reject(Object.assign(new Error('La solicitud es muy grande.'), { status: 413 })); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    req.on('error', reject);
  });
}

async function manejarAccion(req, res) {
  let cuerpo;
  try {
    cuerpo = JSON.parse(await leerCuerpo(req) || '{}');
  } catch (e) {
    return enviarJson(res, e.status || 400, { ok: false, error: e.status ? e.message : 'JSON no válido.' });
  }
  const { tipo, payload } = cuerpo || {};
  try {
    const resultado = await enCola(() => {
      const r = L.aplicarAccion(db, String(tipo || ''), payload, ctx());
      escribirDb(r.db);
      db = r.db;
      return r.resultado;
    });
    enviarJson(res, 200, { ok: true, resultado, version: db.meta.version });
  } catch (e) {
    if (e.esValidacion) return enviarJson(res, 400, { ok: false, error: e.message });
    console.error(e);
    enviarJson(res, 500, { ok: false, error: 'Error interno del servidor.' });
  }
}

function servirEstatico(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (rel === '/' || rel === '') rel = '/index.html';
  const destino = path.normalize(path.join(RAIZ, rel));
  const base = path.basename(destino);
  const prohibido = !destino.startsWith(RAIZ + path.sep) || base.startsWith('.') || destino.endsWith('.tmp') || destino.includes('.danado-') || destino.includes(path.sep + 'node_modules' + path.sep);
  if (prohibido) { res.writeHead(404); return res.end('No encontrado'); }
  fs.stat(destino, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': MIME['.txt'] }); return res.end('No encontrado'); }
    const tipo = MIME[path.extname(destino).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(destino).pipe(res);
  });
}

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/db' && req.method === 'GET') {
    const etag = '"v' + db.meta.version + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' }); return res.end(); }
    return enviarJson(res, 200, db, { ETag: etag, 'Cache-Control': 'no-cache' });
  }
  if (url.pathname === '/api/accion' && req.method === 'POST') return manejarAccion(req, res);
  if (url.pathname === '/api/health') return enviarJson(res, 200, { ok: true, version: db.meta.version });
  if (url.pathname.startsWith('/api/')) return enviarJson(res, 404, { ok: false, error: 'Ruta no encontrada.' });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  servirEstatico(req, res, url.pathname);
});

servidor.listen(PUERTO, HOST, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('HeliosApp lista · Datos de demostración');
  console.log('  En este equipo:  http://localhost:' + PUERTO);
  for (const ip of ips) console.log('  Otros celulares: http://' + ip + ':' + PUERTO);
  console.log('  Reiniciar datos: npm run reiniciar  (o el botón en el panel Admin)');
});
