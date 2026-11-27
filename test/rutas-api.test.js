import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import app from '../src/app.js';

let server;
let baseUrl;
let nodeEnvAnterior;
let accesoAnterior;

before(async () => {
  nodeEnvAnterior = process.env.NODE_ENV;
  accesoAnterior = process.env.RUTAS_SIN_PROTECCION;
  process.env.NODE_ENV = 'test';
  process.env.RUTAS_SIN_PROTECCION = 'false';

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  try {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  } finally {
    if (nodeEnvAnterior === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnvAnterior;
    if (accesoAnterior === undefined) delete process.env.RUTAS_SIN_PROTECCION;
    else process.env.RUTAS_SIN_PROTECCION = accesoAnterior;
  }
});

test('la lectura rechaza identificadores de ruta que no son UUID', async () => {
  const response = await fetch(`${baseUrl}/api/v1/rutas/no-es-uuid`);

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false,
    mensaje: 'Datos inválidos.',
    errores: {
      id: ['El identificador de ruta debe ser un UUID válido.'],
    },
  });
});

test('la lectura rechaza filtros de rutas no válidos', async () => {
  const response = await fetch(`${baseUrl}/api/v1/rutas?activo=maybe`);

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false,
    mensaje: 'Datos inválidos.',
    errores: {
      activo: ["Invalid option: expected one of \"true\"|\"false\""],
    },
  });
});

test('las mutaciones de rutas requieren autenticación', async () => {
  const crear = await fetch(`${baseUrl}/api/v1/rutas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'Ruta sin autenticar' }),
  });
  assert.equal(crear.status, 401);

  const desvio = await fetch(`${baseUrl}/api/v1/rutas/8e2c99e4-1cb7-481e-b387-a8b8da60e2c4/desvios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(desvio.status, 401);

  const actualizar = await fetch(`${baseUrl}/api/v1/rutas/8e2c99e4-1cb7-481e-b387-a8b8da60e2c4`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'Ruta sin autenticar' }),
  });
  assert.equal(actualizar.status, 401);

  const eliminar = await fetch(`${baseUrl}/api/v1/rutas/8e2c99e4-1cb7-481e-b387-a8b8da60e2c4`, {
    method: 'DELETE',
  });
  assert.equal(eliminar.status, 401);
});

test('el acceso temporal de desarrollo omite autenticación, pero no validación ni protección en producción', async () => {
  const nodeEnvAnterior = process.env.NODE_ENV;
  const accesoAnterior = process.env.RUTAS_SIN_PROTECCION;

  try {
    process.env.NODE_ENV = 'development';
    process.env.RUTAS_SIN_PROTECCION = 'true';

    const responseDesarrollo = await fetch(`${baseUrl}/api/v1/rutas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(responseDesarrollo.status, 400);

    const responseDesvio = await fetch(`${baseUrl}/api/v1/rutas/8e2c99e4-1cb7-481e-b387-a8b8da60e2c4/desvios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        motivo: 'Obras',
        geometria_nueva: { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] },
        fecha_inicio: '2026-11-26T14:00:00Z',
        fecha_fin: '2026-11-26T12:00:00Z',
      }),
    });
    assert.equal(responseDesvio.status, 400);
    assert.deepEqual((await responseDesvio.json()).errores.fecha_fin, [
      'La fecha de fin debe ser posterior a la fecha de inicio.',
    ]);

    process.env.NODE_ENV = 'production';
    const responseProduccion = await fetch(`${baseUrl}/api/v1/rutas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(responseProduccion.status, 401);
  } finally {
    if (nodeEnvAnterior === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnvAnterior;
    if (accesoAnterior === undefined) delete process.env.RUTAS_SIN_PROTECCION;
    else process.env.RUTAS_SIN_PROTECCION = accesoAnterior;
  }
});
