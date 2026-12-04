import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  registrarSuperAdmin,
  validarCantidadSuperAdmins,
} from '../scripts/bootstrap-superadmin.js';
import app from '../src/app.js';
import { requerirSuperAdmin } from '../src/middlewares/requerirSuperAdmin.js';
import { UsuarioModel } from '../src/models/Usuario.js';
import { crearSuperAdminService } from '../src/services/superAdminService.js';
import { crearUsuarioSuperAdminSchema } from '../src/validations/superAdminValidation.js';

const usuario = {
  nombre: 'Super Admin',
  correo: 'superadmin@example.com',
  contrasena: 'Abcdef1!',
};

function crearClienteBootstrap({ admins = [], errorRol = null } = {}) {
  const registros = [];
  let creacionesAuth = 0;
  let eliminacionesAuth = 0;

  const cliente = {
    from(tabla) {
      return {
        select() { return this; },
        eq() { return this; },
        limit: async () => ({ data: admins, error: null }),
        upsert: async (datos) => {
          registros.push({ tabla, datos });
          return { error: tabla === 'profile_roles' ? errorRol : null };
        },
      };
    },
    auth: {
      admin: {
        createUser: async ({ email }) => {
          creacionesAuth += 1;
          return {
            data: { user: { id: `auth-user-${creacionesAuth}`, email } },
            error: null,
          };
        },
        deleteUser: async () => {
          eliminacionesAuth += 1;
          return { error: null };
        },
      },
    },
  };

  return {
    cliente,
    registros,
    get creacionesAuth() { return creacionesAuth; },
    get eliminacionesAuth() { return eliminacionesAuth; },
  };
}

function crearDbEstado(roles) {
  const operaciones = [];
  return {
    operaciones,
    from(tabla) {
      let campos;
      const consulta = {
        select() { return this; },
        eq() { return this; },
        update(datos) {
          campos = datos;
          operaciones.push({ tabla, campos: datos });
          return this;
        },
        maybeSingle: async () => ({
          data: { id: 'target-user', estado_cuenta: campos.estado_cuenta },
          error: null,
        }),
        is: async () => ({ error: null }),
        then(resolve, reject) {
          return Promise.resolve({ data: roles, error: null }).then(resolve, reject);
        },
      };
      return consulta;
    },
  };
}

test('el bootstrap permite crear un SuperAdmin aunque ya exista otro', async () => {
  const mock = crearClienteBootstrap({ admins: [{ profile_id: 'admin-existente' }] });

  const creado = await registrarSuperAdmin({ cliente: mock.cliente, ...usuario });

  assert.equal(creado.id, 'auth-user-1');
  assert.equal(mock.creacionesAuth, 1);
});

test('el bootstrap crea el perfil y asigna application_admin', async () => {
  const mock = crearClienteBootstrap();

  const creado = await registrarSuperAdmin({ cliente: mock.cliente, ...usuario });

  assert.deepEqual(creado, { id: 'auth-user-1', correo: usuario.correo });
  assert.deepEqual(mock.registros, [
    { tabla: 'profiles', datos: { id: 'auth-user-1', nombre: usuario.nombre } },
    {
      tabla: 'profile_roles',
      datos: [
        { profile_id: 'auth-user-1', role: 'user' },
        { profile_id: 'auth-user-1', role: 'application_admin' },
      ],
    },
  ]);
  assert.equal(mock.eliminacionesAuth, 0);
});

test('el bootstrap permite crear varios SuperAdmins en ejecuciones sucesivas', async () => {
  const mock = crearClienteBootstrap({ admins: [{ profile_id: 'admin-existente' }] });

  const creados = await Promise.all([
    registrarSuperAdmin({ cliente: mock.cliente, ...usuario }),
    registrarSuperAdmin({
      cliente: mock.cliente,
      ...usuario,
      correo: 'otro-admin@example.com',
    }),
  ]);

  assert.deepEqual(creados.map((item) => item.id).sort(), ['auth-user-1', 'auth-user-2']);
  assert.equal(mock.creacionesAuth, 2);
});

test('el bootstrap valida la cantidad y usa uno como valor predeterminado', () => {
  assert.equal(validarCantidadSuperAdmins(''), 1);
  assert.equal(validarCantidadSuperAdmins('3'), 3);
  assert.throws(() => validarCantidadSuperAdmins('0'), /entre 1 y 20/);
  assert.throws(() => validarCantidadSuperAdmins('21'), /entre 1 y 20/);
  assert.throws(() => validarCantidadSuperAdmins('1.5'), /entre 1 y 20/);
});

test('el bootstrap elimina la cuenta Auth parcial si no pudo asignar el rol', async () => {
  const errorRol = new Error('No se pudo guardar el rol.');
  const mock = crearClienteBootstrap({ errorRol });

  await assert.rejects(
    registrarSuperAdmin({ cliente: mock.cliente, ...usuario }),
    errorRol,
  );
  assert.equal(mock.eliminacionesAuth, 1);
});

test('la API no permite crear application_admin y solo acepta datos de perfil no sensibles', () => {
  const datosValidos = {
    ...usuario,
    rol: 'route_admin',
  };
  assert.equal(crearUsuarioSuperAdminSchema.safeParse(datosValidos).success, true);
  assert.equal(
    crearUsuarioSuperAdminSchema.safeParse({ ...datosValidos, rol: 'application_admin' }).success,
    false,
  );
});

test('el middleware de SuperAdmin verifica el rol exacto en la base de datos', async (t) => {
  let rolConsultado;
  t.mock.method(UsuarioModel, 'tieneRol', async (_id, rol) => {
    rolConsultado = rol;
    return false;
  });
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };

  await requerirSuperAdmin({ usuario: { id: 'route-admin-id' } }, res, () => {
    assert.fail('No debe autorizar un route_admin.');
  });

  assert.equal(rolConsultado, 'application_admin');
  assert.equal(res.statusCode, 403);
});

test('desactivar una cuenta bloquea acceso y archiva sus reportes pendientes', async () => {
  const clienteDb = crearDbEstado([{ role: 'user' }]);
  const service = crearSuperAdminService({
    clienteDb,
    ahora: () => new Date('2026-12-03T12:00:00.000Z'),
  });

  const resultado = await service.cambiarEstado('target-user', 'deactivated');

  assert.deepEqual(resultado, { id: 'target-user', estado_cuenta: 'deactivated' });
  assert.deepEqual(clienteDb.operaciones, [
    { tabla: 'profiles', campos: { estado_cuenta: 'deactivated' } },
    { tabla: 'incident_reports', campos: { archivado_en: '2026-12-03T12:00:00.000Z' } },
  ]);
});

test('no permite desactivar otro SuperAdmin', async () => {
  const clienteDb = crearDbEstado([{ role: 'application_admin' }]);
  const service = crearSuperAdminService({ clienteDb });

  await assert.rejects(
    service.cambiarEstado('target-user', 'deactivated'),
    { status: 409 },
  );
  assert.equal(clienteDb.operaciones.length, 0);
});

test('los endpoints SuperAdmin requieren autenticación', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/v1/superadmin/usuarios`,
    );
    assert.equal(response.status, 401);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
