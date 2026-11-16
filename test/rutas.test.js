import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  actualizarRutaSchema,
  crearRutaSchema,
} from '../src/validations/rutasValidation.js';
import { crearRutasService } from '../src/services/rutasService.js';

const routeAdminId = 'c8fdb880-1697-4c65-99ef-38250f20f14a';
const otherAdminId = 'ea355dc4-b4b2-4574-b970-925ed20c5410';
const routeId = '8e2c99e4-1cb7-481e-b387-a8b8da60e2c4';

function crearClienteDb({ rutas = [], roles = [routeAdminId] } = {}) {
  let siguienteId = 1;

  class Consulta {
    constructor(tabla) {
      this.tabla = tabla;
      this.operacion = 'select';
      this.filtros = [];
      this.columnas = null;
    }

    select(columnas) {
      this.columnas = columnas;
      return this;
    }

    eq(campo, valor) {
      this.filtros.push([campo, valor]);
      return this;
    }

    order() {
      return this;
    }

    insert(datos) {
      this.operacion = 'insert';
      this.datos = datos;
      return this;
    }

    update(datos) {
      this.operacion = 'update';
      this.datos = datos;
      return this;
    }

    single() {
      return this.ejecutar(true);
    }

    maybeSingle() {
      this.multiple = false;
      return this.ejecutar(false);
    }

    then(resolve, reject) {
      this.multiple = true;
      return Promise.resolve().then(() => this.ejecutar(false)).then(resolve, reject);
    }

    proyectar(ruta) {
      if (!this.columnas) return { ...ruta };
      return Object.fromEntries(
        this.columnas.split(',').map((columna) => {
          const nombre = columna.trim();
          return [nombre, ruta[nombre]];
        })
      );
    }

    ejecutar(exigirUno) {
      if (this.tabla === 'profile_roles') {
        const profileId = this.filtros.find(([campo]) => campo === 'profile_id')?.[1];
        const role = this.filtros.find(([campo]) => campo === 'role')?.[1];
        const data = roles.includes(profileId) && role === 'route_admin'
          ? this.proyectar({ profile_id: profileId, role })
          : null;
        return Promise.resolve({ data, error: null });
      }

      const encontrados = rutas.filter((ruta) =>
        this.filtros.every(([campo, valor]) =>
          campo === 'route_admin_profile_id' ? ruta[campo] === valor : ruta[campo] === valor
        )
      );

      if (this.operacion === 'insert') {
        if (this.datos.numero && rutas.some((ruta) => ruta.numero === this.datos.numero)) {
          return Promise.resolve({ data: null, error: { code: '23505' } });
        }
        const ruta = { id: `00000000-0000-4000-8000-${String(siguienteId++).padStart(12, '0')}`, ...this.datos };
        rutas.push(ruta);
        return Promise.resolve({ data: this.proyectar(ruta), error: null });
      }

      if (this.operacion === 'update') {
        const ruta = encontrados[0];
        if (!ruta) return Promise.resolve({ data: null, error: null });
        Object.assign(ruta, this.datos);
        return Promise.resolve({ data: this.proyectar(ruta), error: null });
      }

      if (exigirUno && !encontrados[0]) {
        return Promise.resolve({ data: null, error: { code: 'PGRST116' } });
      }

      return Promise.resolve({
        data: this.multiple ? encontrados.map((ruta) => this.proyectar(ruta)) : encontrados[0] ? this.proyectar(encontrados[0]) : null,
        error: null,
      });
    }
  }

  return {
    from(tabla) {
      return new Consulta(tabla);
    },
  };
}

function rutaFixture(overrides = {}) {
  return {
    id: routeId,
    numero: '12',
    nombre: 'Ruta Centro',
    descripcion: null,
    tarifa: null,
    horario_inicio: null,
    horario_fin: null,
    frecuencia_minutos: null,
    color_hex: '#555555',
    activo: true,
    route_admin_profile_id: routeAdminId,
    estado_dato: 'demo',
    fuente_dato: null,
    verificado_en: null,
    geometria_original: null,
    geometria_actual: null,
    fecha_creacion: '2026-11-13T12:00:00.000Z',
    ...overrides,
  };
}

test('ruta de creación valida campos, datos verificados y campos desconocidos', () => {
  assert.equal(crearRutaSchema.safeParse({ nombre: 'Centro' }).success, true);
  assert.equal(crearRutaSchema.safeParse({ nombre: '   ' }).success, false);
  assert.equal(crearRutaSchema.safeParse({ nombre: 'Centro', route_admin_profile_id: otherAdminId }).success, false);
  assert.equal(crearRutaSchema.safeParse({ nombre: 'Centro', frecuencia_minutos: 2147483648 }).success, false);
  assert.equal(crearRutaSchema.safeParse({ nombre: 'Centro', estado_dato: 'verificado' }).success, false);
  assert.equal(crearRutaSchema.safeParse({
    nombre: 'Centro',
    estado_dato: 'verificado',
    verificado_en: '2026-11-13T10:00:00-06:00',
  }).success, true);
});

test('actualizar ruta requiere al menos un campo y no acepta campos de asignación', () => {
  assert.equal(actualizarRutaSchema.safeParse({}).success, false);
  assert.equal(actualizarRutaSchema.safeParse({ nombre: 'Nueva ruta' }).success, true);
  assert.equal(actualizarRutaSchema.safeParse({ route_admin_profile_id: otherAdminId }).success, false);
  assert.equal(actualizarRutaSchema.safeParse({ geometria_actual: { type: 'Point', coordinates: [0, 0] } }).success, false);
});

test('lectura de rutas es pública en el servicio e incluye la ruta por identificador', async () => {
  const clienteDb = crearClienteDb({
    rutas: [
      rutaFixture(),
      rutaFixture({
        id: 'f06ebcec-3722-44e1-9af7-30e2a9925bb8',
        nombre: 'Ruta Inactiva',
        activo: false,
      }),
    ],
  });
  const service = crearRutasService(clienteDb);

  const rutas = await service.listar();
  assert.equal(rutas.length, 2);
  const rutasActivas = await service.listar({ activo: true });
  assert.deepEqual(rutasActivas.map((ruta) => ruta.nombre), ['Ruta Centro']);
  assert.deepEqual(Object.keys(rutas[0]), [
    'id',
    'numero',
    'nombre',
    'descripcion',
    'tarifa',
    'horario_inicio',
    'horario_fin',
    'frecuencia_minutos',
    'color_hex',
    'activo',
    'route_admin_profile_id',
    'estado_dato',
    'fuente_dato',
    'verificado_en',
    'geometria_original',
    'geometria_actual',
    'fecha_creacion',
  ]);
  assert.equal((await service.buscarPorId(routeId)).nombre, 'Ruta Centro');
  assert.equal(await service.buscarPorId(otherAdminId), null);
});

test('crear asigna la ruta al route_admin autenticado y no permite crear a otros roles', async () => {
  const clienteDb = crearClienteDb();
  const service = crearRutasService(clienteDb);

  const creada = await service.crear({ nombre: 'Nueva ruta', route_admin_profile_id: otherAdminId }, routeAdminId);
  assert.equal(creada.route_admin_profile_id, routeAdminId);
  await assert.rejects(service.crear({ nombre: 'No autorizada' }, otherAdminId), { status: 403 });
});

test('actualizar y eliminar requieren el route_admin propietario; eliminar es lógico', async () => {
  const clienteDb = crearClienteDb({ rutas: [rutaFixture()] });
  const service = crearRutasService(clienteDb);

  await assert.rejects(service.actualizar(routeId, { nombre: 'Ajena' }, otherAdminId), { status: 403 });
  await assert.rejects(service.eliminar(routeId, otherAdminId), { status: 403 });

  const actualizada = await service.actualizar(routeId, { nombre: 'Ruta Actualizada' }, routeAdminId);
  assert.equal(actualizada.nombre, 'Ruta Actualizada');

  const eliminada = await service.eliminar(routeId, routeAdminId);
  assert.equal(eliminada.activo, false);
});

test('el acceso temporal en desarrollo permite mutar rutas sin rol ni propietario', async () => {
  const nodeEnvAnterior = process.env.NODE_ENV;
  const accesoAnterior = process.env.RUTAS_SIN_PROTECCION;
  process.env.NODE_ENV = 'development';
  process.env.RUTAS_SIN_PROTECCION = 'true';

  try {
    const clienteDb = crearClienteDb({ rutas: [rutaFixture()] });
    const service = crearRutasService(clienteDb);

    const creada = await service.crear({ nombre: 'Ruta de prueba' });
    assert.equal(creada.route_admin_profile_id, null);

    const actualizada = await service.actualizar(routeId, { nombre: 'Ruta editada' });
    assert.equal(actualizada.nombre, 'Ruta editada');

    const eliminada = await service.eliminar(routeId);
    assert.equal(eliminada.activo, false);
  } finally {
    if (nodeEnvAnterior === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnvAnterior;
    if (accesoAnterior === undefined) delete process.env.RUTAS_SIN_PROTECCION;
    else process.env.RUTAS_SIN_PROTECCION = accesoAnterior;
  }
});

test('el servicio transforma números duplicados en conflictos y propaga fallos de base de datos', async () => {
  const clienteDb = crearClienteDb({ rutas: [rutaFixture()] });
  const service = crearRutasService(clienteDb);

  await assert.rejects(service.crear({ nombre: 'Duplicada', numero: '12' }, routeAdminId), { status: 409 });

  const clienteConFallo = {
    from() {
      return {
        select() {
          return this;
        },
        order() {
          return Promise.resolve({ data: null, error: new Error('database unavailable') });
        },
      };
    },
  };

  await assert.rejects(crearRutasService(clienteConFallo).listar(), /database unavailable/);
});
