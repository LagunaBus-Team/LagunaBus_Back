import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearAlertasService } from '../src/services/alertasService.js';

const profileId = 'c8fdb880-1697-4c65-99ef-38250f14f14a';
const otroProfileId = 'ea355dc4-b4b2-4574-b970-925ed20c5410';
const rutaId = '8e2c99e4-1cb7-481e-b387-a8b8da60e2c4';
const otraRutaId = 'f06ebcec-3722-44e1-9af7-30e2a9925bb8';
const alertaId = 'b06ebcec-3722-44e1-9af7-30e2a9925bb8';
const fechaActual = new Date('2026-11-24T12:00:00.000Z');

function crearClienteDb(tablas = {}) {
  let siguienteId = 1;

  class Consulta {
    constructor(tabla) {
      this.tabla = tabla;
      this.operacion = 'select';
      this.filtros = [];
    }

    select() { return this; }
    eq(campo, valor) { this.filtros.push((fila) => fila[campo] === valor); return this; }
    in(campo, valores) { this.filtros.push((fila) => valores.includes(fila[campo])); return this; }
    is(campo, valor) { this.filtros.push((fila) => fila[campo] === valor); return this; }
    gte(campo, valor) { this.filtros.push((fila) => fila[campo] >= valor); return this; }
    lte(campo, valor) { this.filtros.push((fila) => fila[campo] <= valor); return this; }
    order(campo, { ascending = true } = {}) {
      this.orden = (a, b) => (a[campo] > b[campo] ? 1 : -1) * (ascending ? 1 : -1);
      return this;
    }
    insert(datos) { this.operacion = 'insert'; this.datos = datos; return this; }
    update(datos) { this.operacion = 'update'; this.datos = datos; return this; }
    single() { return this.ejecutar(true); }
    maybeSingle() { return this.ejecutar(false, true); }
    then(resolve, reject) { return this.ejecutar(false).then(resolve, reject); }

    async ejecutar(exigirUno, permitirNinguno = false) {
      const filas = tablas[this.tabla] ?? (tablas[this.tabla] = []);
      if (this.operacion === 'insert') {
        const fila = { id: `alerta-${siguienteId++}`, ...this.datos };
        filas.push(fila);
        return { data: { ...fila }, error: null };
      }

      const coincidencias = filas.filter((fila) => this.filtros.every((filtro) => filtro(fila)));
      if (this.operacion === 'update') {
        for (const fila of coincidencias) Object.assign(fila, this.datos);
      }
      if (this.orden) coincidencias.sort(this.orden);

      if (exigirUno && !coincidencias[0]) {
        return { data: null, error: { code: 'PGRST116' } };
      }
      if (permitirNinguno) {
        return { data: coincidencias[0] ? { ...coincidencias[0] } : null, error: null };
      }
      return {
        data: exigirUno ? { ...coincidencias[0] } : coincidencias.map((fila) => ({ ...fila })),
        error: null,
      };
    }
  }

  return {
    tablas,
    from(tabla) { return new Consulta(tabla); },
  };
}

function reporte(usuarioId, minutosAtras = 1, archivadoEn = null) {
  return {
    usuario_id: usuarioId,
    ruta_id: rutaId,
    tipo: 'bloqueo',
    fecha_creacion: new Date(fechaActual.getTime() - minutosAtras * 60_000).toISOString(),
    archivado_en: archivadoEn,
  };
}

function clienteConRolesYRuta(alertas = []) {
  return crearClienteDb({
    profile_roles: [{ profile_id: profileId, role: 'route_admin' }],
    routes: [{ id: rutaId, numero: '12', nombre: 'Ruta Centro', route_admin_profile_id: profileId }],
    admin_alerts: alertas,
  });
}

test('genera alerta al llegar a cuatro usuarios distintos en 60 minutos', async () => {
  const clienteDb = clienteConRolesYRuta();
  clienteDb.tablas.incident_reports = [
    reporte('usuario-1', 50),
    reporte('usuario-2', 40),
    reporte('usuario-3', 30),
    reporte('usuario-4', 20),
  ];
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  const resultado = await service.evaluarAcumulacion({ rutaId, tipo: 'bloqueo' });

  assert.equal(resultado.generada, true);
  assert.equal(resultado.cantidadReportes, 4);
  assert.equal(resultado.alerta.estado, 'pendiente');
  assert.equal(resultado.alerta.ventana_inicio, reporte('usuario-1', 50).fecha_creacion);
});

test('no genera alerta por reportes repetidos, archivados o fuera de ventana', async () => {
  const clienteDb = clienteConRolesYRuta();
  clienteDb.tablas.incident_reports = [
    reporte('usuario-1', 10),
    reporte('usuario-1', 20),
    reporte('usuario-2', 15),
    reporte('usuario-3', 5),
    reporte('usuario-4', 61),
    reporte('usuario-5', 1, fechaActual.toISOString()),
  ];
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  const resultado = await service.evaluarAcumulacion({ rutaId, tipo: 'bloqueo' });

  assert.equal(resultado.generada, false);
  assert.equal(resultado.cantidadReportes, 3);
  assert.equal(clienteDb.tablas.admin_alerts.length, 0);
});

test('actualiza la alerta activa en vez de duplicarla', async () => {
  const alerta = {
    id: alertaId,
    ruta_id: rutaId,
    tipo_incidente: 'bloqueo',
    estado: 'pendiente',
    cantidad_reportes: 4,
    ventana_inicio: reporte('usuario-1', 55).fecha_creacion,
    ventana_fin: fechaActual.toISOString(),
  };
  const clienteDb = clienteConRolesYRuta([alerta]);
  clienteDb.tablas.incident_reports = [
    reporte('usuario-1', 50),
    reporte('usuario-2', 40),
    reporte('usuario-3', 30),
    reporte('usuario-4', 20),
    reporte('usuario-5', 10),
  ];
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  const resultado = await service.evaluarAcumulacion({ rutaId, tipo: 'bloqueo' });

  assert.equal(resultado.actualizada, true);
  assert.equal(resultado.alerta.cantidad_reportes, 5);
  assert.equal(clienteDb.tablas.admin_alerts.length, 1);
});

test('no vuelve a alertar con los reportes que ya se descartaron o resolvieron', async () => {
  const clienteDb = clienteConRolesYRuta([{
    id: alertaId,
    ruta_id: rutaId,
    tipo_incidente: 'bloqueo',
    estado: 'descartada',
    ventana_fin: new Date(fechaActual.getTime() - 5 * 60_000).toISOString(),
  }]);
  clienteDb.tablas.incident_reports = [
    reporte('usuario-1', 50),
    reporte('usuario-2', 40),
    reporte('usuario-3', 30),
    reporte('usuario-4', 20),
  ];
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  const resultado = await service.evaluarAcumulacion({ rutaId, tipo: 'bloqueo' });

  assert.equal(resultado.generada, false);
  assert.equal(resultado.suprimida, true);
  assert.equal(resultado.cantidadReportesNuevos, 0);
  assert.equal(clienteDb.tablas.admin_alerts.length, 1);
});

test('permite una nueva alerta cuando cuatro usuarios reportan después del cierre anterior', async () => {
  const cierreAnterior = new Date(fechaActual.getTime() - 5 * 60_000);
  const clienteDb = clienteConRolesYRuta([{
    id: alertaId,
    ruta_id: rutaId,
    tipo_incidente: 'bloqueo',
    estado: 'resuelta',
    ventana_fin: cierreAnterior.toISOString(),
  }]);
  clienteDb.tablas.incident_reports = [
    reporte('usuario-anterior-1', 50),
    reporte('usuario-anterior-2', 40),
    reporte('usuario-nuevo-1', 4),
    reporte('usuario-nuevo-2', 3),
    reporte('usuario-nuevo-3', 2),
    reporte('usuario-nuevo-4', 1),
  ];
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  const resultado = await service.evaluarAcumulacion({ rutaId, tipo: 'bloqueo' });

  assert.equal(resultado.generada, true);
  assert.equal(resultado.cantidadReportes, 6);
  assert.equal(resultado.alerta.ventana_inicio, reporte('usuario-nuevo-1', 4).fecha_creacion);
  assert.equal(clienteDb.tablas.admin_alerts.length, 2);
});

test('el route_admin solo lista y revisa alertas de sus rutas asignadas', async () => {
  const alertas = [
    { id: alertaId, ruta_id: rutaId, estado: 'pendiente' },
    { id: 'otra-alerta', ruta_id: otraRutaId, estado: 'pendiente' },
  ];
  const clienteDb = clienteConRolesYRuta(alertas);
  clienteDb.tablas.admin_alerts[1] = { ...clienteDb.tablas.admin_alerts[1], ruta_id: otraRutaId };
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  const lista = await service.listar({ profileId });
  assert.deepEqual(lista.map((alerta) => alerta.id), [alertaId]);
  assert.deepEqual(lista[0].ruta, { id: rutaId, numero: '12', nombre: 'Ruta Centro', route_admin_profile_id: profileId });

  await assert.rejects(
    service.actualizarEstado({ alertaId, estado: 'en_revision', profileId: otroProfileId }),
    { status: 403 }
  );
  const revisada = await service.actualizarEstado({ alertaId, estado: 'en_revision', profileId });
  assert.equal(revisada.estado, 'en_revision');
  assert.equal(revisada.admin_revisor_id, profileId);
});

test('no permite saltar transiciones ni cambiar una alerta terminal', async () => {
  const clienteDb = clienteConRolesYRuta([
    { id: alertaId, ruta_id: rutaId, estado: 'pendiente' },
  ]);
  const service = crearAlertasService(clienteDb, { ahora: () => fechaActual });

  await assert.rejects(
    service.actualizarEstado({ alertaId, estado: 'resuelta', profileId }),
    { status: 409 }
  );
});