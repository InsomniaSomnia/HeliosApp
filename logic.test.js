'use strict';
// Pruebas: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./public/js/logic.js');
const { crearSemilla } = require('./public/js/seed.js');

const ctx = (extra) => ({
  ahora: '2026-10-24T10:00:00-05:00',
  randomInt: () => 0,
  nuevoId: (p) => p + '-test',
  semilla: crearSemilla,
  ...extra
});

test('zonas en los límites CREG', () => {
  assert.equal(L.calcularZona(89.9, 100).zona, 'ahorro');
  assert.equal(L.calcularZona(90, 100).zona, 'zona_segura');
  assert.equal(L.calcularZona(110, 100).zona, 'zona_segura');
  assert.equal(L.calcularZona(110.1, 100).zona, 'recargo');
  assert.equal(L.calcularZona(899, 1000).zona, 'ahorro');
  assert.equal(L.calcularZona(1101, 1000).zona, 'recargo');
  assert.equal(L.calcularZona(15300, 18000).ahorroPct, 0.15);
  assert.equal(L.calcularZona(10, 0), null);
});

test('ranking: mayor ahorro primero y desempate por puntos', () => {
  const r = L.ordenarRanking([
    { nombre: 'B', ahorroPct: 0.15, puntos: 60 },
    { nombre: 'C', ahorroPct: -0.2, puntos: 99 },
    { nombre: 'A', ahorroPct: 0.15, puntos: 95 }
  ]);
  assert.deepEqual(r.map((f) => f.nombre), ['A', 'B', 'C']);
  assert.equal(r[0].empate, true);
  assert.equal(r[2].empate, false);
});

test('ranking de la semilla: Costa Fresca gana el empate de medianas', () => {
  const db = L.recalcular(crearSemilla(), 'x');
  const med = L.ranking(db, 'mediana');
  assert.equal(med[0].nombre, 'Distribuidora Costa Fresca');
  assert.equal(med[1].nombre, 'Colegio Nuevo Horizonte');
  for (const t of L.TAMANOS) {
    const zonas = new Set(L.ranking(db, t).map((f) => f.zona));
    assert.equal(zonas.size, 3, 'cada tamaño tiene las tres zonas');
  }
});

test('reportes: umbral de 2 usuarios distintos, sin auto-reporte ni duplicados', () => {
  const ev = { id: 'e', usuarioId: 'a', estado: 'valida', puntos: 10, reportes: [] };
  assert.match(L.reportar(ev, 'a', 'otro', 't').error, /propia/);
  const r1 = L.reportar(ev, 'b', 'otro', 't').evidencia;
  assert.equal(r1.estado, 'valida');
  assert.match(L.reportar(r1, 'b', 'otro', 't').error, /Ya reportaste/);
  const r2 = L.reportar(r1, 'c', 'hora_sospechosa', 't').evidencia;
  assert.equal(r2.reportes.length, L.UMBRAL_REPORTES);
  assert.equal(r2.estado, 'en_revision');
  assert.equal(L.puntosPorUsuario([r2]).a, undefined, 'en revisión no suma');
});

test('puntos de la semilla: solo evidencias válidas', () => {
  const db = L.recalcular(crearSemilla(), 'x');
  const t = L.tablaEquipo(db, 'eq1');
  assert.equal(t.total, 95);
  assert.equal(t.miembros.find((m) => m.nombre === 'Toño').puntos, 0);
  assert.equal(db.evidencias.filter((e) => e.estado === 'en_revision').length, 1);
});

test('sorteo: excluye al monitor actual si hay más de uno y nunca al admin', () => {
  const us = [{ id: 'adm', rol: 'admin' }, { id: 'a', rol: 'monitor' }, { id: 'b', rol: 'empleado' }];
  assert.deepEqual(L.candidatosMonitor(us, 'a').map((u) => u.id), ['b']);
  assert.deepEqual(L.candidatosMonitor([{ id: 'a', rol: 'monitor' }], 'a').map((u) => u.id), ['a']);
  assert.equal(L.elegirAlAzar([], () => 0), null);
});

test('flujo de monitor: sortear, confirmar, aprobar devuelve puntos', () => {
  let db = L.recalcular(crearSemilla(), 'x');
  let r = L.aplicarAccion(db, 'sortearMonitor', { usuarioId: 'u-admin' }, ctx({ randomInt: () => 3 }));
  const elegido = r.resultado.elegido;
  db = L.aplicarAccion(r.db, 'confirmarMonitor', { usuarioId: 'u-admin', elegidoId: elegido.id }, ctx()).db;
  assert.equal(db.monitorActual.usuarioId, elegido.id);
  assert.equal(db.usuarios.find((u) => u.id === elegido.id).rol, 'monitor');
  assert.equal(db.historialMonitores.length, 1);

  db = L.aplicarAccion(db, 'resolverEvidencia', { usuarioId: elegido.id, evidenciaId: 'ev2', decision: 'aprobar' }, ctx()).db;
  assert.equal(L.tablaEquipo(db, 'eq1').total, 110);

  // Segundo sorteo: el anterior vuelve a empleado y queda en el historial.
  r = L.aplicarAccion(db, 'sortearMonitor', { usuarioId: 'u-admin' }, ctx({ randomInt: () => 0 }));
  assert.notEqual(r.resultado.elegido.id, elegido.id);
  db = L.aplicarAccion(r.db, 'confirmarMonitor', { usuarioId: 'u-admin', elegidoId: r.resultado.elegido.id }, ctx()).db;
  assert.equal(db.usuarios.find((u) => u.id === elegido.id).rol, 'empleado');
  assert.equal(db.historialMonitores.length, 2);
  assert.ok(db.historialMonitores[0].hasta);
});

test('acciones validan permisos y datos', () => {
  const db = L.recalcular(crearSemilla(), 'x');
  assert.throws(() => L.aplicarAccion(db, 'entrarAdmin', { pin: '0000' }, ctx()), /PIN/);
  assert.throws(() => L.aplicarAccion(db, 'sortearMonitor', { usuarioId: 'u1' }, ctx()), /permiso/);
  assert.throws(() => L.aplicarAccion(db, 'crearEmpresa', { nombre: 'Xyz', tamano: 'mediana', consumoKwh: 10, metaKwh: 0 }, ctx()), /meta/);
  const r = L.aplicarAccion(db, 'registrar', { nombre: 'Ana', codigo: 'sol-24' }, ctx());
  assert.equal(r.resultado.usuario.rol, 'empleado');
  assert.equal(r.db.usuarios.length, db.usuarios.length + 1);
});

test('actualizarAvatar guarda una foto JPEG válida y permite quitarla', () => {
  const db = L.recalcular(crearSemilla(), 'x');
  const foto = 'data:image/jpeg;base64,' + 'A'.repeat(200);
  let r = L.aplicarAccion(db, 'actualizarAvatar', { usuarioId: 'u1', avatar: foto }, ctx());
  assert.equal(r.db.usuarios.find((u) => u.id === 'u1').avatar, foto);
  assert.throws(() => L.aplicarAccion(r.db, 'actualizarAvatar', { usuarioId: 'u1', avatar: 'data:image/png;base64,AAAA' }, ctx()), /foto/);
  r = L.aplicarAccion(r.db, 'actualizarAvatar', { usuarioId: 'u1', avatar: null }, ctx());
  assert.equal(r.db.usuarios.find((u) => u.id === 'u1').avatar, null);
});
