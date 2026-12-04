import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { autenticacionController } from '../src/controllers/autenticacionController.js';
import { db, supabase } from '../src/config/database.js';
import { UsuarioModel } from '../src/models/Usuario.js';
import { authService } from '../src/services/authService.js';
import { eliminarFoto } from '../src/middlewares/subirfoto.js';
import { actualizarPerfilSchema, registroSchema } from '../src/validations/authValidation.js';

const perfilId = '8e2c99e4-1cb7-481e-b387-a8b8da60e2c4';
const otroPerfilId = 'f06ebcec-3722-44e1-9af7-30e2a9925bb8';
const authUser = {
  id: perfilId,
  email: 'usuario@example.com',
  user_metadata: {
    nombre: 'Raul Alvarez',
    usuario: 'raulalv',
    foto: '/uploads/avatares/anterior.png',
  },
};

function crearRespuesta() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('la actualización de perfil valida y recorta el nombre de usuario', () => {
  assert.equal(actualizarPerfilSchema.parse({ usuario: '  raulalv  ' }).usuario, 'raulalv');
  assert.equal(actualizarPerfilSchema.safeParse({ usuario: 'ab' }).success, false);
  assert.equal(actualizarPerfilSchema.safeParse({ usuario: 'a'.repeat(51) }).success, false);
  assert.equal(actualizarPerfilSchema.safeParse({ nombre: 'Raul Alvarez' }).success, false);

  const registro = {
    nombre: 'Raul Alvarez',
    correo: 'usuario@example.com',
    contrasena: 'Abcdef1!',
  };
  assert.equal(registroSchema.safeParse({ ...registro, usuario: 'a'.repeat(50) }).success, true);
  assert.equal(registroSchema.safeParse({ ...registro, usuario: 'a'.repeat(51) }).success, false);
});

test('el controlador actualiza usuario y conserva el nombre completo', async (t) => {
  t.mock.method(UsuarioModel, 'buscarPorUsuario', async (nombreUsuario) => {
    assert.equal(nombreUsuario, 'raulalv');
    return null;
  });
  t.mock.method(UsuarioModel, 'actualizarPerfil', async (id, datos) => {
    assert.equal(id, perfilId);
    assert.deepEqual(datos, { usuario: 'raulalv' });
    return { id, nombre: 'Raul Alvarez', usuario: 'raulalv' };
  });

  const req = {
    body: { usuario: 'raulalv' },
    usuario: { id: perfilId, correo: authUser.email, nombre: 'Raul Alvarez', rol: 'usuario' },
  };
  const res = crearRespuesta();

  await autenticacionController.actualizarPerfil(req, res, (err) => { throw err; });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    ok: true,
    data: {
      usuario: { ...req.usuario, nombre: 'Raul Alvarez', nombreUsuario: 'raulalv' },
    },
  });
});

test('el controlador rechaza un nombre de usuario ocupado', async (t) => {
  t.mock.method(UsuarioModel, 'buscarPorUsuario', async () => ({ id: otroPerfilId, usuario: 'raulalv' }));
  let actualizacionEjecutada = false;
  t.mock.method(UsuarioModel, 'actualizarPerfil', async () => {
    actualizacionEjecutada = true;
  });

  const req = {
    body: { usuario: 'raulalv' },
    usuario: { id: perfilId, correo: authUser.email, nombre: 'Raul Alvarez', rol: 'usuario' },
  };
  const res = crearRespuesta();

  await autenticacionController.actualizarPerfil(req, res, (err) => { throw err; });

  assert.equal(actualizacionEjecutada, false);
  assert.equal(res.statusCode, 409);
  assert.deepEqual(res.body, { ok: false, mensaje: 'El nombre de usuario ya está en uso.' });
});

test('el controlador transforma un conflicto de unicidad en 409', async (t) => {
  t.mock.method(UsuarioModel, 'buscarPorUsuario', async () => null);
  t.mock.method(UsuarioModel, 'actualizarPerfil', async () => {
    throw Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
  });

  const req = {
    body: { usuario: 'raulalv' },
    usuario: { id: perfilId, correo: authUser.email, nombre: 'Raul Alvarez', rol: 'usuario' },
  };
  const res = crearRespuesta();

  await autenticacionController.actualizarPerfil(req, res, (err) => { throw err; });

  assert.equal(res.statusCode, 409);
  assert.deepEqual(res.body, { ok: false, mensaje: 'El nombre de usuario ya está en uso.' });
});

test('un perfil inexistente devuelve 404 en lugar de un error 500', async (t) => {
  t.mock.method(db, 'from', () => ({
    update() { return this; },
    eq() { return this; },
    select() { return this; },
    maybeSingle: async () => ({ data: null, error: null }),
  }));

  await assert.rejects(
    UsuarioModel.actualizarPerfil(perfilId, { usuario: 'raulalv' }),
    { status: 404, message: 'Perfil no encontrado.' },
  );
});

test('login devuelve el nombre de usuario guardado en el perfil', async (t) => {
  t.mock.method(supabase.auth, 'signInWithPassword', async () => ({
    data: { user: authUser, session: { access_token: 'token-de-prueba' } },
    error: null,
  }));
  t.mock.method(UsuarioModel, 'buscarPorId', async () => ({
    id: perfilId,
    nombre: 'Raul Alvarez',
    usuario: 'raulalv',
    estado_cuenta: 'active',
  }));
  t.mock.method(UsuarioModel, 'obtenerRolPrincipal', async () => 'usuario');

  const resultado = await authService.login({ correo: authUser.email, contrasena: 'Abcdef1!' });

  assert.deepEqual(resultado.usuario, {
    id: perfilId,
    correo: authUser.email,
    nombre: 'Raul Alvarez',
    nombreUsuario: 'raulalv',
    foto: '/uploads/avatares/anterior.png',
    roles: [],
    rol: 'usuario',
  });
});

test('verificarToken devuelve el nombre de usuario vigente del perfil', async (t) => {
  t.mock.method(supabase.auth, 'getUser', async () => ({ data: { user: authUser }, error: null }));
  t.mock.method(UsuarioModel, 'buscarPorId', async () => ({
    id: perfilId,
    nombre: 'Raul Alvarez',
    usuario: 'raulalv',
    estado_cuenta: 'active',
  }));
  t.mock.method(UsuarioModel, 'obtenerRolPrincipal', async () => 'usuario');

  const usuario = await authService.verificarToken('token-de-prueba');

  assert.deepEqual(usuario, {
    id: perfilId,
    correo: authUser.email,
    nombre: 'Raul Alvarez',
    nombreUsuario: 'raulalv',
    foto: '/uploads/avatares/anterior.png',
    roles: [],
    rol: 'usuario',
  });
});

test('verificarToken expone los roles exactos para autorización por módulo', async (t) => {
  t.mock.method(supabase.auth, 'getUser', async () => ({ data: { user: authUser }, error: null }));
  t.mock.method(UsuarioModel, 'buscarPorId', async () => ({
    id: perfilId,
    nombre: 'Raul Alvarez',
    usuario: 'raulalv',
    estado_cuenta: 'active',
    roles: ['user', 'application_admin'],
  }));
  t.mock.method(UsuarioModel, 'obtenerRolPrincipal', async () => 'admin');

  const usuario = await authService.verificarToken('token-de-prueba');

  assert.deepEqual(usuario.roles, ['user', 'application_admin']);
  assert.equal(usuario.rol, 'admin');
});

test('verificarToken rechaza perfiles desactivados', async (t) => {
  t.mock.method(supabase.auth, 'getUser', async () => ({ data: { user: authUser }, error: null }));
  t.mock.method(UsuarioModel, 'buscarPorId', async () => ({
    id: perfilId,
    nombre: 'Raul Alvarez',
    usuario: 'raulalv',
    estado_cuenta: 'deactivated',
  }));

  await assert.rejects(authService.verificarToken('token-de-prueba'), { status: 403 });
});

test('actualizarFoto conserva los metadatos existentes al guardar el avatar', async (t) => {
  const ruta = '/uploads/avatares/nuevo.png';
  t.mock.method(supabase.auth.admin, 'getUserById', async (id) => {
    assert.equal(id, perfilId);
    return { data: { user: authUser }, error: null };
  });
  t.mock.method(supabase.auth.admin, 'updateUserById', async (id, datos) => {
    assert.equal(id, perfilId);
    assert.deepEqual(datos.user_metadata, { ...authUser.user_metadata, foto: ruta });
    return { data: { user: authUser }, error: null };
  });

  await authService.actualizarFoto(perfilId, ruta);
});

test('PATCH /auth/perfil actualiza el usuario autenticado y recorta el valor', async (t) => {
  t.mock.method(authService, 'verificarToken', async () => ({
    id: perfilId,
    correo: authUser.email,
    nombre: 'Raul Alvarez',
    rol: 'usuario',
  }));
  t.mock.method(UsuarioModel, 'buscarPorUsuario', async () => null);
  t.mock.method(UsuarioModel, 'actualizarPerfil', async (_id, datos) => ({
    id: perfilId,
    nombre: 'Raul Alvarez',
    usuario: datos.usuario,
  }));

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/perfil`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-de-prueba',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ usuario: '  raulalv  ' }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.usuario.nombre, 'Raul Alvarez');
    assert.equal(body.data.usuario.nombreUsuario, 'raulalv');
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('POST /auth/perfil/foto guarda el avatar y lo sirve como archivo estático', async (t) => {
  t.mock.method(authService, 'verificarToken', async () => ({
    id: perfilId,
    correo: authUser.email,
    nombre: 'Raul Alvarez',
    nombreUsuario: 'raulalv',
    foto: null,
    rol: 'usuario',
  }));
  t.mock.method(authService, 'actualizarFoto', async (id, ruta) => {
    assert.equal(id, perfilId);
    assert.ok(ruta.startsWith(`/uploads/avatares/${perfilId}-`));
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let rutaFoto = '';

  try {
    const sinArchivo = await fetch(`${base}/api/v1/auth/perfil/foto`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-de-prueba' },
      body: new FormData(),
    });
    assert.equal(sinArchivo.status, 400);

    const formulario = new FormData();
    formulario.append('foto', new Blob(['imagen-de-prueba'], { type: 'image/png' }), 'avatar.png');
    const response = await fetch(`${base}/api/v1/auth/perfil/foto`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-de-prueba' },
      body: formulario,
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    rutaFoto = body.data.usuario.foto;
    assert.ok(rutaFoto.endsWith('.png'));

    const imagen = await fetch(`${base}${rutaFoto}`);
    assert.equal(imagen.status, 200);
    assert.match(imagen.headers.get('content-type'), /^image\/png/);
    assert.equal(imagen.headers.get('x-content-type-options'), 'nosniff');
    await imagen.arrayBuffer();
  } finally {
    if (rutaFoto) await eliminarFoto(rutaFoto);
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
