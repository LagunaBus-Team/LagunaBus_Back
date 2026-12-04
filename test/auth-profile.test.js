import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';
import { autenticacionController } from '../src/controllers/autenticacionController.js';
import { db, supabase } from '../src/config/database.js';
import { UsuarioModel } from '../src/models/Usuario.js';
import { authService } from '../src/services/authService.js';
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

test('actualizarFoto sube a Fotos, conserva metadatos y elimina el avatar anterior', async (t) => {
  const rutaAnterior = `${perfilId}/123e4567-e89b-42d3-a456-426614174000.png`;
  const metadatos = { ...authUser.user_metadata, fotoStoragePath: rutaAnterior, preferencia: 'oscuro' };
  const usuarioActual = { ...authUser, user_metadata: metadatos };
  const buffer = Buffer.from('imagen-de-prueba');
  let rutaSubida;
  let metadatosActualizados = false;

  t.mock.method(supabase.auth.admin, 'getUserById', async (id) => {
    assert.equal(id, perfilId);
    return { data: { user: usuarioActual }, error: null };
  });
  t.mock.method(supabase.auth.admin, 'updateUserById', async (id, datos) => {
    assert.equal(id, perfilId);
    assert.equal(datos.user_metadata.preferencia, 'oscuro');
    assert.equal(datos.user_metadata.fotoStoragePath, rutaSubida);
    assert.equal(datos.user_metadata.foto, `https://ejemplo.supabase.co/storage/v1/object/public/Fotos/${rutaSubida}`);
    metadatosActualizados = true;
    return { data: { user: authUser }, error: null };
  });
  t.mock.method(supabase.storage, 'from', (bucket) => {
    assert.equal(bucket, 'Fotos');
    return {
      upload: async (ruta, contenido, opciones) => {
        rutaSubida = ruta;
        assert.match(ruta, new RegExp(`^${perfilId}/[\\da-f-]+\\.png$`, 'i'));
        assert.deepEqual(contenido, buffer);
        assert.deepEqual(opciones, { cacheControl: '3600', contentType: 'image/png', upsert: false });
        return { data: { path: ruta }, error: null };
      },
      getPublicUrl: (ruta) => ({
        data: { publicUrl: `https://ejemplo.supabase.co/storage/v1/object/public/Fotos/${ruta}` },
      }),
      remove: async (rutas) => {
        assert.equal(metadatosActualizados, true);
        assert.deepEqual(rutas, [rutaAnterior]);
        return { data: rutas.map((path) => ({ name: path })), error: null };
      },
    };
  });

  const foto = await authService.actualizarFoto(perfilId, { mimetype: 'image/png', buffer });

  assert.equal(foto, `https://ejemplo.supabase.co/storage/v1/object/public/Fotos/${rutaSubida}`);
});

test('actualizarFoto elimina el archivo nuevo si falla la actualización de metadatos', async (t) => {
  const metadatos = { ...authUser.user_metadata };
  let rutaSubida;
  let rutasEliminadas;

  t.mock.method(supabase.auth.admin, 'getUserById', async () => ({
    data: { user: { ...authUser, user_metadata: metadatos } },
    error: null,
  }));
  t.mock.method(supabase.auth.admin, 'updateUserById', async () => ({
    data: null,
    error: new Error('Falló la actualización'),
  }));
  t.mock.method(supabase.storage, 'from', () => ({
    upload: async (ruta) => {
      rutaSubida = ruta;
      return { data: { path: ruta }, error: null };
    },
    getPublicUrl: (ruta) => ({
      data: { publicUrl: `https://ejemplo.supabase.co/storage/v1/object/public/Fotos/${ruta}` },
    }),
    remove: async (rutas) => {
      rutasEliminadas = rutas;
      return { data: rutas.map((path) => ({ name: path })), error: null };
    },
  }));

  await assert.rejects(
    authService.actualizarFoto(perfilId, { mimetype: 'image/png', buffer: Buffer.from('imagen') }),
    { message: 'Falló la actualización' },
  );
  assert.deepEqual(rutasEliminadas, [rutaSubida]);
});

test('actualizarFoto no elimina una ruta anterior que pertenece a otro usuario', async (t) => {
  const metadatos = {
    ...authUser.user_metadata,
    fotoStoragePath: `${otroPerfilId}/123e4567-e89b-42d3-a456-426614174000.png`,
  };
  t.mock.method(supabase.auth.admin, 'getUserById', async () => ({
    data: { user: { ...authUser, user_metadata: metadatos } },
    error: null,
  }));
  t.mock.method(supabase.auth.admin, 'updateUserById', async () => ({ data: { user: authUser }, error: null }));
  t.mock.method(supabase.storage, 'from', () => ({
    upload: async (ruta) => ({ data: { path: ruta }, error: null }),
    getPublicUrl: (ruta) => ({
      data: { publicUrl: `https://ejemplo.supabase.co/storage/v1/object/public/Fotos/${ruta}` },
    }),
    remove: async () => {
      assert.fail('No debe eliminar un objeto fuera de la carpeta del usuario.');
    },
  }));

  await authService.actualizarFoto(perfilId, { mimetype: 'image/png', buffer: Buffer.from('imagen') });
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

test('POST /auth/perfil/foto devuelve la URL pública del avatar en Storage', async (t) => {
  const foto = `https://ejemplo.supabase.co/storage/v1/object/public/Fotos/${perfilId}/avatar.png`;
  t.mock.method(authService, 'verificarToken', async () => ({
    id: perfilId,
    correo: authUser.email,
    nombre: 'Raul Alvarez',
    nombreUsuario: 'raulalv',
    foto: null,
    rol: 'usuario',
  }));
  t.mock.method(authService, 'actualizarFoto', async (id, archivo) => {
    assert.equal(id, perfilId);
    assert.equal(archivo.mimetype, 'image/png');
    assert.deepEqual(archivo.buffer, Buffer.from('imagen-de-prueba'));
    return foto;
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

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
    assert.equal(body.data.usuario.foto, foto);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
