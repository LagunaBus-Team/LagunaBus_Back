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

test('consultar alertas requiere autenticación', async () => {
  const response = await fetch(`${baseUrl}/api/v1/alertas`);

  assert.equal(response.status, 401);
  assert.equal((await response.json()).mensaje, 'Token requerido.');
});

test('cambiar estado de alerta requiere autenticación', async () => {
  const response = await fetch(`${baseUrl}/api/v1/alertas/b06ebcec-3722-44e1-9af7-30e2a9925bb8/estado`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estado: 'confirmada' }),
  });

  assert.equal(response.status, 401);
  assert.equal((await response.json()).mensaje, 'Token requerido.');
});