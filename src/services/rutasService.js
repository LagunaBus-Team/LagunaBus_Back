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

export function crearRutasService(clienteDb = db) {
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
    if (propietarioId !== profileId) {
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
      return data;
    },

    async buscarPorId(id) {
      const { data, error } = await clienteDb
        .from('routes')
        .select(columnasRuta)
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data;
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

    async actualizar(id, datos, profileId) {
      await verificarPropiedad(id, profileId);

      let consulta = clienteDb
        .from('routes')
        .update(datos)
        .eq('id', id);
      if (!rutasSinProteccionEnDesarrollo()) {
        consulta = consulta.eq('route_admin_profile_id', profileId);
      }
      const { data, error } = await consulta.select(columnasRuta).maybeSingle();

      if (error) manejarErrorBaseDatos(error);
      if (!data) {
        throw errorHttp(
          rutasSinProteccionEnDesarrollo()
            ? 'Ruta no encontrada.'
            : 'Solo el administrador asignado puede modificar esta ruta.',
          rutasSinProteccionEnDesarrollo() ? 404 : 403
        );
      }

      return data;
    },

    async eliminar(id, profileId) {
      await verificarPropiedad(id, profileId);

      let consulta = clienteDb
        .from('routes')
        .update({ activo: false })
        .eq('id', id);
      if (!rutasSinProteccionEnDesarrollo()) {
        consulta = consulta.eq('route_admin_profile_id', profileId);
      }
      const { data, error } = await consulta.select(columnasRuta).maybeSingle();

      if (error) manejarErrorBaseDatos(error);
      if (!data) {
        throw errorHttp(
          rutasSinProteccionEnDesarrollo()
            ? 'Ruta no encontrada.'
            : 'Solo el administrador asignado puede modificar esta ruta.',
          rutasSinProteccionEnDesarrollo() ? 404 : 403
        );
      }

      return data;
    },
  };
}

export const rutasService = crearRutasService();
