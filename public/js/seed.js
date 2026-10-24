/*
 * HeliosApp · datos de muestra (Datos de demostración).
 * Empresas ficticias; sin datos personales. Usado por servidor/servidor.js y por el modo sin servidor.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HeliosSeed = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function crearSemilla() {
    const hoy = (h) => '2026-10-24T' + h + ':00-05:00';
    const ayer = (h) => '2026-10-23T' + h + ':00-05:00';
    return {
      meta: {
        app: 'HeliosApp',
        rotulo: 'Datos de demostración',
        demo: true,
        version: 0,
        nota: 'Empresas, equipo y facturas ficticias para el Hackathon Barranquilla No Se Apaga.'
      },
      equipos: [
        { id: 'eq1', nombre: 'Equipo Costa Fresca', codigo: 'SOL-24', empresaId: 'emp-m1' }
      ],
      usuarios: [
        { id: 'u-admin', nombre: 'Administración Costa Fresca', rol: 'admin', equipoId: 'eq1', puntos: 0 },
        { id: 'u1', nombre: 'Mafe', rol: 'empleado', equipoId: 'eq1', puntos: 0 },
        { id: 'u2', nombre: 'Toño', rol: 'empleado', equipoId: 'eq1', puntos: 0 },
        { id: 'u3', nombre: 'Yuli', rol: 'empleado', equipoId: 'eq1', puntos: 0 },
        { id: 'u4', nombre: 'El Profe', rol: 'empleado', equipoId: 'eq1', puntos: 0 },
        { id: 'u5', nombre: 'Caro', rol: 'empleado', equipoId: 'eq1', puntos: 0 },
        { id: 'u6', nombre: 'Luis', rol: 'empleado', equipoId: 'eq1', puntos: 0 }
      ],
      empresas: [
        { id: 'emp-p1', nombre: 'Panadería El Trigal', tamano: 'pequena', consumoKwh: 1840, metaKwh: 2100, puntosEquipo: 40 },
        { id: 'emp-p2', nombre: 'Ferretería Las Flores', tamano: 'pequena', consumoKwh: 2950, metaKwh: 3100, puntosEquipo: 30 },
        { id: 'emp-p3', nombre: 'Papelería Arco Iris', tamano: 'pequena', consumoKwh: 3420, metaKwh: 3000, puntosEquipo: 10 },
        { id: 'emp-m1', nombre: 'Distribuidora Costa Fresca', tamano: 'mediana', consumoKwh: 15300, metaKwh: 18000, equipoId: 'eq1' },
        { id: 'emp-m2', nombre: 'Colegio Nuevo Horizonte', tamano: 'mediana', consumoKwh: 12750, metaKwh: 15000, puntosEquipo: 60 },
        { id: 'emp-m3', nombre: 'Clínica Santa Ana del Norte', tamano: 'mediana', consumoKwh: 21100, metaKwh: 20000, puntosEquipo: 45 },
        { id: 'emp-m4', nombre: 'Hotel Brisas del Río', tamano: 'mediana', consumoKwh: 26400, metaKwh: 22000, puntosEquipo: 20 },
        { id: 'emp-g1', nombre: 'Textiles del Atlántico', tamano: 'grande', consumoKwh: 168000, metaKwh: 200000, puntosEquipo: 90 },
        { id: 'emp-g2', nombre: 'Plásticos Barlovento', tamano: 'grande', consumoKwh: 247500, metaKwh: 250000, puntosEquipo: 50 },
        { id: 'emp-g3', nombre: 'Centro Logístico Malambo', tamano: 'grande', consumoKwh: 352000, metaKwh: 310000, puntosEquipo: 35 }
      ],
      retos: [
        { id: 'r1', titulo: 'Mantén el aire acondicionado entre 24 y 26 °C', puntos: 30, semanal: true, ayuda: 'Foto del termostato o del control mostrando la temperatura.', imagen: 'assets/muestras/termostato.svg' },
        { id: 'r2', titulo: 'Apaga luces y equipos al salir', puntos: 15, ayuda: 'Foto del interruptor o del área apagada.', imagen: 'assets/muestras/interruptor.svg' },
        { id: 'r3', titulo: 'Desconecta cargadores y equipos en espera', puntos: 10, ayuda: 'Foto de la regleta o el tomacorriente libre.', imagen: 'assets/muestras/regleta.svg' }
      ],
      evidencias: [
        { id: 'ev1', usuarioId: 'u1', equipoId: 'eq1', retoId: 'r1', puntos: 30, foto: 'assets/muestras/termostato.svg', nota: 'Recepción en 25 °C', tomadaEn: hoy('09:12'), recibidoEn: hoy('09:13'), reportes: [], estado: 'valida' },
        { id: 'ev2', usuarioId: 'u2', equipoId: 'eq1', retoId: 'r2', puntos: 15, foto: 'assets/muestras/interruptor.svg', nota: 'Oficina apagada', tomadaEn: hoy('06:58'), recibidoEn: hoy('09:40'), reportes: [
          { usuarioId: 'u3', motivo: 'hora_sospechosa', en: hoy('09:45') },
          { usuarioId: 'u5', motivo: 'foto_no_corresponde', en: hoy('09:51') }
        ], estado: 'en_revision' },
        { id: 'ev3', usuarioId: 'u3', equipoId: 'eq1', retoId: 'r3', puntos: 10, foto: 'assets/muestras/regleta.svg', nota: 'Cargadores del área de ventas', tomadaEn: ayer('17:40'), recibidoEn: ayer('17:41'), reportes: [], estado: 'valida' },
        { id: 'ev4', usuarioId: 'u4', equipoId: 'eq1', retoId: 'r2', puntos: 15, foto: 'assets/muestras/interruptor.svg', nota: 'Bodega apagada al salir a desayunar', tomadaEn: hoy('09:31'), recibidoEn: hoy('09:31'), reportes: [
          { usuarioId: 'u1', motivo: 'otro', en: hoy('09:35') }
        ], estado: 'valida' },
        { id: 'ev5', usuarioId: 'u5', equipoId: 'eq1', retoId: 'r1', puntos: 30, foto: 'assets/muestras/termostato.svg', nota: 'Termostato de la bodega en 25 °C', tomadaEn: hoy('08:52'), recibidoEn: hoy('08:52'), reportes: [], estado: 'valida' },
        { id: 'ev6', usuarioId: 'u1', equipoId: 'eq1', retoId: 'r3', puntos: 10, foto: 'assets/muestras/regleta.svg', nota: '', tomadaEn: ayer('14:15'), recibidoEn: ayer('14:15'), reportes: [], estado: 'valida' }
      ],
      monitorActual: null,
      historialMonitores: [],
      sorteoPendiente: null,
      estadisticas: {}
    };
  }

  return { crearSemilla };
});
