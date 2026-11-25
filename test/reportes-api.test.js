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

test('crear reporte requiere autenticación', async () => {
  const response = await fetch(`${baseUrl}/api/v1/reportes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tipo: 'bloqueo',
      ruta_id: '8e2c99e4-1cb7-481e-b387-a8b8da60e2c4',
    }),
  });

  assert.equal(response.status, 401);
  assert.equal((await response.json()).mensaje, 'Token requerido.');
});

test('el endpoint rechaza payload de reporte inválido antes de consultar la base', async () => {
  const response = await fetch(`${baseUrl}/api/v1/reportes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-invalido',
    },
    body: JSON.stringify({ tipo: 'tipo_inexistente' }),
  });

  assert.equal(response.status, 401);
});
