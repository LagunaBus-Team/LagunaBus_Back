import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  actualizarRutaSchema,
  crearDesvioSchema,
  crearRutaSchema,
} from '../src/validations/rutasValidation.js';
import { crearRutasService } from '../src/services/rutasService.js';

const routeAdminId = 'c8fdb880-1697-4c65-99ef-38250f20f14a';
const otherAdminId = 'ea355dc4-b4b2-4574-b970-925ed20c5410';
const routeId = '8e2c99e4-1cb7-481e-b387-a8b8da60e2c4';

function crearClienteDb({ rutas = [], routeChanges = [], roles = [routeAdminId], antesDeActualizar } = {}) {
  let siguienteId = 1;

  class Consulta {
    constructor(tabla) {
      this.tabla = tabla;
      this.operacion = 'select';
      this.filtros = [];
      this.columnas = null;
      this.limite = null;
    }

    select(columnas) {
      this.columnas = columnas;
      return this;
    }

    eq(campo, valor) {
      this.filtros.push(['eq', campo, valor]);
      return this;
    }

    is(campo, valor) {
      this.filtros.push(['is', campo, valor]);
      return this;
    }

    in(campo, valores) {
      this.filtros.push(['in', campo, valores]);
      return this;
    }

    lt(campo, valor) {
      this.filtros.push(['lt', campo, valor]);
      return this;
    }

    lte(campo, valor) {
      this.filtros.push(['lte', campo, valor]);
      return this;
    }

    gt(campo, valor) {
      this.filtros.push(['gt', campo, valor]);
      return this;
    }

    limit(cantidad) {
      this.limite = cantidad;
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
      if (!this.columnas || this.columnas === '*') return { ...ruta };
      return Object.fromEntries(
        this.columnas.split(',').map((columna) => {
          const nombre = columna.trim();
          return [nombre, ruta[nombre]];
        })
      );
    }

    ejecutar(exigirUno) {
      if (this.tabla === 'profile_roles') {
        const profileId = this.filtros.find(([, campo]) => campo === 'profile_id')?.[2];
        const role = this.filtros.find(([, campo]) => campo === 'role')?.[2];
        const data = roles.includes(profileId) && role === 'route_admin'
          ? this.proyectar({ profile_id: profileId, role })
          : null;
        return Promise.resolve({ data, error: null });
      }

      const registros = this.tabla === 'route_changes' ? routeChanges : rutas;
      if (this.operacion === 'update') {
        antesDeActualizar?.(this.tabla, this.filtros, this.datos);
      }
      const encontrados = registros.filter((registro) => this.filtros.every(([operador, campo, valor]) => {
        if (operador === 'eq' || operador === 'is') return registro[campo] === valor;
        if (operador === 'in') return valor.includes(registro[campo]);
        if (operador === 'lt') return new Date(registro[campo]) < new Date(valor);
        if (operador === 'lte') return new Date(registro[campo]) <= new Date(valor);
        if (operador === 'gt') return new Date(registro[campo]) > new Date(valor);
        return false;
      }));

      if (this.operacion === 'insert') {
        if (this.tabla === 'routes' && this.datos.numero && rutas.some((ruta) => ruta.numero === this.datos.numero)) {
          return Promise.resolve({ data: null, error: { code: '23505' } });
        }
        const registro = {
          id: `00000000-0000-4000-8000-${String(siguienteId++).padStart(12, '0')}`,
          fecha_cambio: '2026-11-26T12:00:00.000Z',
          fecha_restauracion: null,
          ...this.datos,
        };
        registros.push(registro);
        return Promise.resolve({ data: this.proyectar(registro), error: null });
      }

      if (this.operacion === 'update') {
        const registro = encontrados[0];
        if (!registro) return Promise.resolve({ data: null, error: null });
        Object.assign(registro, this.datos);
        return Promise.resolve({ data: this.proyectar(registro), error: null });
      }

      if (exigirUno && !encontrados[0]) {
        return Promise.resolve({ data: null, error: { code: 'PGRST116' } });
      }

      return Promise.resolve({
        data: this.multiple
          ? encontrados.slice(0, this.limite ?? encontrados.length).map((registro) => this.proyectar(registro))
          : encontrados[0] ? this.proyectar(encontrados[0]) : null,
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

test('desvío requiere geometría LineString y fechas válidas en orden', () => {
  const datos = {
    motivo: 'Obras en la avenida',
    geometria_nueva: { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] },
    fecha_inicio: '2026-11-26T12:00:00Z',
    fecha_fin: '2026-11-26T14:00:00Z',
  };

  assert.equal(crearDesvioSchema.safeParse(datos).success, true);
  assert.equal(crearDesvioSchema.safeParse({
    ...datos,
    fecha_fin: '2026-11-26T11:00:00Z',
  }).success, false);
  assert.equal(crearDesvioSchema.safeParse({
    ...datos,
    geometria_nueva: { type: 'Point', coordinates: [-103.45, 25.55] },
  }).success, false);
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
    'texto_frente_1',
    'texto_frente_2',
    'texto_lado_izq',
    'texto_lado_der',
    'desvio_temporal',
  ]);
  assert.equal((await service.buscarPorId(routeId)).nombre, 'Ruta Centro');
  assert.equal(await service.buscarPorId(otherAdminId), null);
});

test('lectura pública incluye el desvío vigente y omite los periodos futuros o vencidos', async () => {
  const ahora = new Date('2026-11-26T12:00:00.000Z');
  const route2Id = 'f06ebcec-3722-44e1-9af7-30e2a9925bb8';
  const clienteDb = crearClienteDb({
    rutas: [rutaFixture(), rutaFixture({ id: route2Id, nombre: 'Ruta Norte' })],
    routeChanges: [
      {
        id: '00000000-0000-4000-8000-000000000101',
        ruta_id: routeId,
        motivo: 'Obras',
        fecha_inicio: '2026-11-26T11:00:00.000Z',
        fecha_fin: '2026-11-26T13:00:00.000Z',
        geometria_nueva: { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] },
        fecha_restauracion: null,
      },
      {
        id: '00000000-0000-4000-8000-000000000102',
        ruta_id: route2Id,
        motivo: 'Trabajo futuro',
        fecha_inicio: '2026-11-26T13:00:00.000Z',
        fecha_fin: '2026-11-26T14:00:00.000Z',
        geometria_nueva: null,
        fecha_restauracion: null,
      },
      {
        id: '00000000-0000-4000-8000-000000000103',
        ruta_id: routeId,
        motivo: 'Desvío vencido',
        fecha_inicio: '2026-11-26T10:00:00.000Z',
        fecha_fin: '2026-11-26T12:00:00.000Z',
        geometria_nueva: null,
        fecha_restauracion: null,
      },
    ],
  });
  const service = crearRutasService(clienteDb, { ahora: () => ahora });

  const rutas = await service.listar();
  assert.equal(rutas.find((ruta) => ruta.id === routeId).desvio_temporal.motivo, 'Obras');
  assert.equal(rutas.find((ruta) => ruta.id === route2Id).desvio_temporal, null);
  const detalle = await service.buscarPorId(routeId);
  assert.equal(detalle.desvio_temporal.id, '00000000-0000-4000-8000-000000000101');
  assert.deepEqual(detalle.desvio_temporal.geometria_nueva, {
    type: 'LineString',
    coordinates: [[-103.45, 25.55], [-103.44, 25.56]],
  });
});

test('registrar desvío preserva geometría base y exige propiedad y periodos no solapados', async () => {
  const geometriaBase = { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] };
  const geometriaAlterna = { type: 'LineString', coordinates: [[-103.46, 25.54], [-103.43, 25.57]] };
  const fechas = {
    fecha_inicio: '2026-11-26T12:00:00.000Z',
    fecha_fin: '2026-11-26T14:00:00.000Z',
  };
  const clienteDb = crearClienteDb({
    rutas: [rutaFixture({ geometria_original: geometriaBase })],
    roles: [routeAdminId, otherAdminId],
  });
  const service = crearRutasService(clienteDb);

  await assert.rejects(
    service.registrarDesvio(routeId, { ...fechas, motivo: 'Obras', geometria_nueva: geometriaAlterna }, otherAdminId),
    { status: 403 }
  );

  const desvio = await service.registrarDesvio(
    routeId,
    { ...fechas, motivo: 'Obras', geometria_nueva: geometriaAlterna },
    routeAdminId
  );
  assert.deepEqual(desvio.geometria_anterior, geometriaBase);
  assert.deepEqual(desvio.geometria_nueva, geometriaAlterna);

  await assert.rejects(
    service.registrarDesvio(
      routeId,
      {
        fecha_inicio: '2026-11-26T13:00:00.000Z',
        fecha_fin: '2026-11-26T15:00:00.000Z',
        motivo: 'Otro desvío',
        geometria_nueva: geometriaAlterna,
      },
      routeAdminId
    ),
    { status: 409 }
  );
});

test('un route_admin puede reclamar una ruta sin asignar al registrar su primer desvío', async () => {
  const geometriaBase = { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] };
  const geometriaAlterna = { type: 'LineString', coordinates: [[-103.46, 25.54], [-103.43, 25.57]] };
  const datos = {
    motivo: 'Obras en la avenida',
    geometria_nueva: geometriaAlterna,
    fecha_inicio: '2026-11-26T12:00:00.000Z',
    fecha_fin: '2026-11-26T14:00:00.000Z',
  };
  const rutas = [rutaFixture({
    route_admin_profile_id: null,
    geometria_original: geometriaBase,
  })];
  const clienteDb = crearClienteDb({ rutas, roles: [routeAdminId, otherAdminId] });
  const service = crearRutasService(clienteDb);

  const desvio = await service.registrarDesvio(routeId, datos, routeAdminId);

  assert.equal(rutas[0].route_admin_profile_id, routeAdminId);
  assert.equal(desvio.route_admin_profile_id, routeAdminId);
  assert.deepEqual(desvio.geometria_anterior, geometriaBase);
  assert.deepEqual(desvio.geometria_nueva, geometriaAlterna);

  await assert.rejects(
    service.registrarDesvio(routeId, {
      ...datos,
      fecha_inicio: '2026-11-26T15:00:00.000Z',
      fecha_fin: '2026-11-26T16:00:00.000Z',
    }, otherAdminId),
    { status: 403 }
  );
});

test('reclamar una ruta sin asignar es condicional y no la roba si otro administrador la obtiene primero', async () => {
  const geometriaBase = { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] };
  const geometriaAlterna = { type: 'LineString', coordinates: [[-103.46, 25.54], [-103.43, 25.57]] };
  const rutas = [rutaFixture({
    route_admin_profile_id: null,
    geometria_original: geometriaBase,
  })];
  const routeChanges = [];
  const clienteDb = crearClienteDb({
    rutas,
    routeChanges,
    roles: [routeAdminId, otherAdminId],
    antesDeActualizar(tabla) {
      if (tabla === 'routes') rutas[0].route_admin_profile_id = otherAdminId;
    },
  });
  const service = crearRutasService(clienteDb);

  await assert.rejects(
    service.registrarDesvio(routeId, {
      motivo: 'Obras',
      geometria_nueva: geometriaAlterna,
      fecha_inicio: '2026-11-26T12:00:00.000Z',
      fecha_fin: '2026-11-26T14:00:00.000Z',
    }, routeAdminId),
    { status: 409 }
  );
  assert.equal(rutas[0].route_admin_profile_id, otherAdminId);
  assert.equal(routeChanges.length, 0);
});

test('un usuario sin rol route_admin no puede reclamar una ruta para registrar un desvío', async () => {
  const rutas = [rutaFixture({
    route_admin_profile_id: null,
    geometria_original: { type: 'LineString', coordinates: [[-103.45, 25.55], [-103.44, 25.56]] },
  })];
  const routeChanges = [];
  const service = crearRutasService(crearClienteDb({ rutas, routeChanges, roles: [] }));

  await assert.rejects(
    service.registrarDesvio(routeId, {
      motivo: 'Obras',
      geometria_nueva: { type: 'LineString', coordinates: [[-103.46, 25.54], [-103.43, 25.57]] },
      fecha_inicio: '2026-11-26T12:00:00.000Z',
      fecha_fin: '2026-11-26T14:00:00.000Z',
    }, routeAdminId),
    { status: 403 }
  );
  assert.equal(rutas[0].route_admin_profile_id, null);
  assert.equal(routeChanges.length, 0);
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
