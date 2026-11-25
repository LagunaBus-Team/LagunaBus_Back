import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearReporteSchema } from '../src/validations/reportesValidation.js';
import { crearReportesService } from '../src/services/reportesService.js';

const usuarioId = 'c8fdb880-1697-4c65-99ef-38250f14f14a';
const rutaId = '8e2c99e4-1cb7-481e-b387-a8b8da60e2c4';
const paradaId = 'f06ebcec-3722-44e1-9af7-30e2a9925bb8';

function crearClienteDb({ reportes = [] } = {}) {
  class Consulta {
    constructor(tabla) {
      this.tabla = tabla;
      this.operacion = 'select';
      this.filtros = [];
    }

    select(_columnas, opciones) {
      this.opciones = opciones;
      return this;
    }

    eq(campo, valor) { this.filtros.push((fila) => fila[campo] === valor); return this; }
    gte(campo, valor) { this.filtros.push((fila) => fila[campo] >= valor); return this; }
    insert(datos) { this.operacion = 'insert'; this.datos = datos; return this; }
    single() { return this.ejecutar(true); }
    then(resolve, reject) { return this.ejecutar(false).then(resolve, reject); }

    async ejecutar(exigirUno) {
      if (this.operacion === 'insert') {
        const reporte = {
          id: `reporte-${reportes.length + 1}`,
          fecha_creacion: new Date().toISOString(),
          ...this.datos,
        };
        reportes.push(reporte);
        return { data: exigirUno ? reporte : null, error: null };
      }

      const coincidencias = reportes.filter((reporte) =>
        this.filtros.every((filtro) => filtro(reporte))
      );

      if (this.opciones?.head) {
        return { data: null, count: coincidencias.length, error: null };
      }
      return { data: coincidencias, count: coincidencias.length, error: null };
    }
  }

  return {
    reportes,
    from(tabla) { return new Consulta(tabla); },
  };
}

test('el request acepta tipos reales y al menos una referencia', () => {
  assert.equal(crearReporteSchema.safeParse({ tipo: 'bloqueo', ruta_id: rutaId }).success, true);
  assert.equal(crearReporteSchema.safeParse({ tipo: 'lentitud', parada_id: paradaId }).success, true);
  assert.equal(crearReporteSchema.safeParse({ tipo: 'choque', ruta_id: rutaId, latitud: 25, longitud: -103 }).success, true);
  assert.equal(crearReporteSchema.safeParse({ tipo: 'otro', ruta_id: rutaId }).success, false);
  assert.equal(crearReporteSchema.safeParse({ tipo: 'bloqueo' }).success, false);
  assert.equal(crearReporteSchema.safeParse({ tipo: 'desvio', ruta_id: rutaId, latitud: 25 }).success, false);
});

test('el quinto reporte se acepta y el sexto queda limitado por día UTC', async () => {
  const hoy = new Date('2026-11-24T18:00:00.000Z');
  const reportes = Array.from({ length: 5 }, (_, index) => ({
    id: `existente-${index + 1}`,
    usuario_id: usuarioId,
    ruta_id: rutaId,
    tipo: 'bloqueo',
    fecha_creacion: new Date(hoy.getTime() - index * 60_000).toISOString(),
  }));
  const clienteDb = crearClienteDb({ reportes });
  const evaluador = { evaluarAcumulacion: async () => ({ generada: false }) };
  const service = crearReportesService(clienteDb, evaluador, { ahora: () => hoy });

  await assert.rejects(
    service.crear({ tipo: 'bloqueo', ruta_id: rutaId }, usuarioId),
    { status: 429 }
  );
});

test('crea el reporte pendiente y evalúa alertas solo cuando hay ruta', async () => {
  const hoy = new Date('2026-11-24T18:00:00.000Z');
  const clienteDb = crearClienteDb({ reportes: [] });
  let evaluacionRecibida = null;
  const evaluador = {
    evaluarAcumulacion: async (datos) => {
      evaluacionRecibida = datos;
      return { generada: true };
    },
  };
  const service = crearReportesService(clienteDb, evaluador, { ahora: () => hoy });

  const resultado = await service.crear({
    tipo: 'choque',
    ruta_id: rutaId,
    latitud: 25.54,
    longitud: -103.42,
    descripcion: '  Camión detenido  ',
  }, usuarioId);

  assert.equal(resultado.reporte.estado, 'pendiente');
  assert.equal(resultado.reporte.descripcion, 'Camión detenido');
  assert.deepEqual(evaluacionRecibida, { rutaId, tipo: 'choque' });

  const soloParada = await service.crear({ tipo: 'lentitud', parada_id: paradaId }, usuarioId);
  assert.equal(soloParada.reporte.estado, 'pendiente');
  assert.equal(soloParada.evaluacion, null);
});
