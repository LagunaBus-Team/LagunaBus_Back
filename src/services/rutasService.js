import { db } from '../config/database.js';
import { rutasSinProteccionEnDesarrollo } from '../config/rutas.js';

const columnasRuta = [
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
].join(', ');

const columnasAvisoDesvio = 'id, ruta_id, motivo, fecha_inicio, fecha_fin, geometria_nueva';
const columnasDesvio = [
  'id',
  'ruta_id',
  'geometria_anterior',
  'geometria_nueva',
  'motivo',
  'route_admin_profile_id',
  'fecha_cambio',
  'fecha_inicio',
  'fecha_fin',
  'fecha_restauracion',
].join(', ');

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

function manejarErrorBaseDatos(error) {
  if (error.code === '23505') {
    throw errorHttp('Ya existe una ruta con ese número.', 409);
  }
  if (error.code === '23514' || error.code === '22P02') {
    throw errorHttp('Los datos de la ruta no son válidos.', 400);
  }
  throw error;
}

export function crearRutasService(clienteDb = db, { ahora = () => new Date() } = {}) {
  async function buscarDesviosActivos(rutas, fechaReferencia) {
    if (rutas.length === 0) return new Map();

    const referenciaIso = fechaReferencia.toISOString();
    const { data: desvios, error } = await clienteDb
      .from('route_changes')
      .select(columnasAvisoDesvio)
      .in('ruta_id', rutas.map((ruta) => ruta.id))
      .lte('fecha_inicio', referenciaIso)
      .gt('fecha_fin', referenciaIso)
      .is('fecha_restauracion', null);

    if (error) throw error;

    const desviosPorRuta = new Map();
    for (const desvio of desvios ?? []) {
      const actual = desviosPorRuta.get(desvio.ruta_id);
      if (!actual || new Date(desvio.fecha_inicio) > new Date(actual.fecha_inicio)) {
        desviosPorRuta.set(desvio.ruta_id, {
          id: desvio.id,
          motivo: desvio.motivo,
          geometria_nueva: desvio.geometria_nueva,
          fecha_inicio: desvio.fecha_inicio,
          fecha_fin: desvio.fecha_fin,
        });
      }
    }

    return desviosPorRuta;
  }

  async function verificarRouteAdmin(profileId) {
    if (rutasSinProteccionEnDesarrollo()) return;

    const { data, error } = await clienteDb
      .from('profile_roles')
      .select('profile_id')
      .eq('profile_id', profileId)
      .eq('role', 'route_admin')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw errorHttp('Se requiere el rol route_admin.', 403);
  }

  async function buscarPropietario(id) {
    const { data, error } = await clienteDb
      .from('routes')
      .select('route_admin_profile_id')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw errorHttp('Ruta no encontrada.', 404);
    return data.route_admin_profile_id;
  }

  async function verificarPropiedad(id, profileId) {
    if (rutasSinProteccionEnDesarrollo()) return;

    await verificarRouteAdmin(profileId);
    const propietarioId = await buscarPropietario(id);
    // route_admin puede editar rutas sin dueño (null) o las que le pertenecen
    if (propietarioId !== null && propietarioId !== profileId) {
      throw errorHttp('Solo el administrador asignado puede modificar esta ruta.', 403);
    }
  }

  return {
    async listar({ activo } = {}) {
      let consulta = clienteDb
        .from('routes')
        .select(columnasRuta);
      if (activo !== undefined) consulta = consulta.eq('activo', activo);
      const { data, error } = await consulta.order('nombre', { ascending: true });

      if (error) throw error;
      const rutas = data ?? [];
      const desvios = await buscarDesviosActivos(rutas, ahora());
      return rutas.map((ruta) => ({
        ...ruta,
        desvio_temporal: desvios.get(ruta.id) ?? null,
      }));
    },

    async buscarPorId(id) {
      const { data, error } = await clienteDb
        .from('routes')
        .select(columnasRuta)
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      const desvios = await buscarDesviosActivos([data], ahora());
      return {
        ...data,
        desvio_temporal: desvios.get(data.id) ?? null,
      };
    },

    async crear(datos, profileId) {
      await verificarRouteAdmin(profileId);

      const { data, error } = await clienteDb
        .from('routes')
        .insert({ ...datos, route_admin_profile_id: profileId ?? null })
        .select(columnasRuta)
        .single();

      if (error) manejarErrorBaseDatos(error);
      return data;
    },

    async registrarDesvio(id, datos, profileId) {
      const sinProteccion = rutasSinProteccionEnDesarrollo();
      if (!sinProteccion) await verificarRouteAdmin(profileId);

      const { data: ruta, error: errorRuta } = await clienteDb
        .from('routes')
        .select('geometria_actual, geometria_original, route_admin_profile_id')
        .eq('id', id)
        .maybeSingle();

      if (errorRuta) throw errorRuta;
      if (!ruta) throw errorHttp('Ruta no encontrada.', 404);

      const geometriaAnterior = ruta.geometria_actual ?? ruta.geometria_original;
      if (!geometriaAnterior) {
        throw errorHttp('La ruta necesita una geometría base antes de registrar un desvío.', 409);
      }
      if (!sinProteccion && ruta.route_admin_profile_id
        && ruta.route_admin_profile_id !== profileId) {
        throw errorHttp('Solo el administrador asignado puede modificar esta ruta.', 403);
      }
      const routeAdminProfileId = sinProteccion
        ? profileId ?? ruta.route_admin_profile_id
        : profileId;
      if (!routeAdminProfileId) {
        throw errorHttp('La ruta necesita un route_admin asignado para registrar un desvío.', 409);
      }

      const { data: conflictos, error: errorConflictos } = await clienteDb
        .from('route_changes')
        .select('id')
        .eq('ruta_id', id)
        .is('fecha_restauracion', null)
        .lt('fecha_inicio', datos.fecha_fin)
        .gt('fecha_fin', datos.fecha_inicio);

      if (errorConflictos) throw errorConflictos;
      if ((conflictos ?? []).length > 0) {
        throw errorHttp('Ya existe un desvío programado para ese periodo.', 409);
      }

      if (!sinProteccion && !ruta.route_admin_profile_id) {
        const { data: rutaAsignada, error: errorAsignacion } = await clienteDb
          .from('routes')
          .update({ route_admin_profile_id: profileId })
          .eq('id', id)
          .is('route_admin_profile_id', null)
          .select('route_admin_profile_id')
          .maybeSingle();

        if (errorAsignacion) throw errorAsignacion;
        if (!rutaAsignada) {
          throw errorHttp('La ruta acaba de asignarse a otro administrador. Vuelve a intentarlo.', 409);
        }
      }

      const { data, error } = await clienteDb
        .from('route_changes')
        .insert({
          ruta_id: id,
          geometria_anterior: geometriaAnterior,
          geometria_nueva: datos.geometria_nueva,
          motivo: datos.motivo,
          route_admin_profile_id: routeAdminProfileId,
          fecha_inicio: datos.fecha_inicio,
          fecha_fin: datos.fecha_fin,
        })
        .select(columnasDesvio)
        .single();

      if (error) {
        if (error.code === '23505') {
          throw errorHttp('Ya existe un desvío para ese periodo.', 409);
        }
        if (error.code === '23514' || error.code === '22P02') {
          throw errorHttp('Los datos del desvío no son válidos.', 400);
        }
        throw error;
      }

      return data;
    },

    async actualizar(id, datos, profileId) {
      await verificarPropiedad(id, profileId);

      const sinProteccion = rutasSinProteccionEnDesarrollo();

      let consulta = clienteDb
        .from('routes')
        .update(datos)
        .eq('id', id);
      if (!sinProteccion) {
        consulta = consulta.or(`route_admin_profile_id.eq.${profileId},route_admin_profile_id.is.null`);
      }
      const { data, error } = await consulta.select(columnasRuta).maybeSingle();

      if (error) manejarErrorBaseDatos(error);
      if (!data) {
        throw errorHttp(
          sinProteccion
            ? 'Ruta no encontrada.'
            : 'Solo el administrador asignado puede modificar esta ruta.',
          sinProteccion ? 404 : 403
        );
      }

      return data;
    },

    async eliminar(id, profileId) {
      await verificarPropiedad(id, profileId);

      const sinProteccion = rutasSinProteccionEnDesarrollo();

      let consulta = clienteDb
        .from('routes')
        .update({ activo: false })
        .eq('id', id);
      if (!sinProteccion) {
        consulta = consulta.or(`route_admin_profile_id.eq.${profileId},route_admin_profile_id.is.null`);
      }
      const { data, error } = await consulta.select(columnasRuta).maybeSingle();

      if (error) manejarErrorBaseDatos(error);
      if (!data) {
        throw errorHttp(
          sinProteccion
            ? 'Ruta no encontrada.'
            : 'Solo el administrador asignado puede modificar esta ruta.',
          sinProteccion ? 404 : 403
        );
      }

      return data;
    },
  };
}

export const rutasService = crearRutasService();
