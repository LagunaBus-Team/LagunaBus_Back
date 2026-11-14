import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import app from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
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

test('las mutaciones de rutas requieren autenticación', async () => {
  const crear = await fetch(`${baseUrl}/api/v1/rutas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'Ruta sin autenticar' }),
  });
  assert.equal(crear.status, 401);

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
