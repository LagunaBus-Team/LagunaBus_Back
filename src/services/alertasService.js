import { db } from '../config/database.js';
import { configuracionAlertas } from '../config/alertas.js';

const estadosActivos = ['pendiente', 'en_revision', 'confirmada'];
const estadosTerminales = ['descartada', 'resuelta'];
const transicionesEstado = {
  pendiente: ['en_revision', 'confirmada', 'descartada'],
  en_revision: ['confirmada', 'descartada'],
  confirmada: ['resuelta'],
  descartada: [],
  resuelta: [],
};

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

function validarConfiguracion(valor, nombre) {
  if (!Number.isSafeInteger(valor) || valor < 1) {
    throw new TypeError(`${nombre} debe ser un entero positivo.`);
  }
}

export function crearAlertasService(clienteDb = db, {
  umbral = 4,
  ventanaMinutos = 60,
  ahora = () => new Date(),
} = {}) {
  validarConfiguracion(umbral, 'El umbral');
  validarConfiguracion(ventanaMinutos, 'La ventana de alertas');

  async function verificarRouteAdmin(profileId) {
    const { data, error } = await clienteDb
      .from('profile_roles')
      .select('profile_id')
      .eq('profile_id', profileId)
      .eq('role', 'route_admin')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw errorHttp('Se requiere el rol route_admin.', 403);
  }

  async function verificarPropiedadRuta(rutaId, profileId) {
    await verificarRouteAdmin(profileId);

    const { data, error } = await clienteDb
      .from('routes')
      .select('id, route_admin_profile_id')
      .eq('id', rutaId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw errorHttp('Ruta no encontrada.', 404);
    if (data.route_admin_profile_id !== profileId) {
      throw errorHttp('Solo el administrador asignado puede consultar esta alerta.', 403);
    }
  }

  async function buscarAlertaActiva(rutaId, tipo) {
    const { data, error } = await clienteDb
      .from('admin_alerts')
      .select('*')
      .eq('ruta_id', rutaId)
      .eq('tipo_incidente', tipo)
      .in('estado', estadosActivos)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  async function buscarUltimaAlertaTerminal(rutaId, tipo) {
    const { data, error } = await clienteDb
      .from('admin_alerts')
      .select('id, ventana_fin')
      .eq('ruta_id', rutaId)
      .eq('tipo_incidente', tipo)
      .in('estado', estadosTerminales);

    if (error) throw error;
    return (data ?? []).reduce((ultima, alerta) => (
      !ultima || new Date(alerta.ventana_fin) > new Date(ultima.ventana_fin) ? alerta : ultima
    ), null);
  }

  async function actualizarAcumulacion(alerta, cantidadReportes, ventanaInicio, fechaActual) {
    const { data, error } = await clienteDb
      .from('admin_alerts')
      .update({
        cantidad_reportes: cantidadReportes,
        ventana_inicio: ventanaInicio,
        ventana_fin: fechaActual.toISOString(),
      })
      .eq('id', alerta.id)
      .select('*')
      .single();

    if (error) throw error;
    return data;
  }

  return {
    async evaluarAcumulacion({ rutaId, tipo }) {
      const fechaActual = ahora();
      const inicioVentana = new Date(fechaActual.getTime() - ventanaMinutos * 60_000);
      const { data: reportes, error } = await clienteDb
        .from('incident_reports')
        .select('usuario_id, fecha_creacion')
        .eq('ruta_id', rutaId)
        .eq('tipo', tipo)
        .is('archivado_en', null)
        .gte('fecha_creacion', inicioVentana.toISOString())
        .lte('fecha_creacion', fechaActual.toISOString());

      if (error) throw error;

      const reportesPorUsuario = new Map();
      for (const reporte of reportes ?? []) {
        if (!reporte.usuario_id) continue;
        const fechaReporte = new Date(reporte.fecha_creacion);
        const fechaAnterior = reportesPorUsuario.get(reporte.usuario_id);
        if (!fechaAnterior || fechaReporte < fechaAnterior) {
          reportesPorUsuario.set(reporte.usuario_id, fechaReporte);
        }
      }

      const cantidadReportes = reportesPorUsuario.size;
      if (cantidadReportes < umbral) {
        return { generada: false, cantidadReportes, umbral };
      }

      let ventanaInicio = new Date(Math.min(...reportesPorUsuario.values()));
      const alertaActiva = await buscarAlertaActiva(rutaId, tipo);
      if (alertaActiva) {
        return {
          generada: false,
          actualizada: true,
          cantidadReportes,
          alerta: await actualizarAcumulacion(
            alertaActiva,
            cantidadReportes,
            ventanaInicio,
            fechaActual
          ),
        };
      }

      const alertaTerminal = await buscarUltimaAlertaTerminal(rutaId, tipo);
      if (alertaTerminal) {
        const finUltimaAlerta = new Date(alertaTerminal.ventana_fin);
        const reportesNuevos = (reportes ?? []).filter((reporte) => (
          reporte.usuario_id && new Date(reporte.fecha_creacion) > finUltimaAlerta
        ));
        const usuariosNuevos = new Set(reportesNuevos.map((reporte) => reporte.usuario_id));

        if (usuariosNuevos.size < umbral) {
          return {
            generada: false,
            suprimida: true,
            cantidadReportes,
            cantidadReportesNuevos: usuariosNuevos.size,
            umbral,
          };
        }

        ventanaInicio = new Date(Math.min(
          ...reportesNuevos.map((reporte) => new Date(reporte.fecha_creacion))
        ));
      }

      const { data: alerta, error: errorInsercion } = await clienteDb
        .from('admin_alerts')
        .insert({
          ruta_id: rutaId,
          tipo_incidente: tipo,
          cantidad_reportes: cantidadReportes,
          ventana_inicio: ventanaInicio.toISOString(),
          ventana_fin: fechaActual.toISOString(),
          estado: 'pendiente',
        })
        .select('*')
        .single();

      if (!errorInsercion) {
        return { generada: true, cantidadReportes, alerta };
      }

      if (errorInsercion.code !== '23505') throw errorInsercion;

      const alertaConcurrente = await buscarAlertaActiva(rutaId, tipo);
      if (!alertaConcurrente) throw errorInsercion;

      return {
        generada: false,
        actualizada: true,
        cantidadReportes,
        alerta: await actualizarAcumulacion(
          alertaConcurrente,
          cantidadReportes,
          ventanaInicio,
          fechaActual
        ),
      };
    },

    async listar({ profileId, estado, rutaId } = {}) {
      await verificarRouteAdmin(profileId);

      let rutasQuery = clienteDb
        .from('routes')
        .select('id, numero, nombre')
        .eq('route_admin_profile_id', profileId);
      if (rutaId) rutasQuery = rutasQuery.eq('id', rutaId);

      const { data: rutas, error: errorRutas } = await rutasQuery;
      if (errorRutas) throw errorRutas;
      const rutasIds = (rutas ?? []).map((ruta) => ruta.id);
      if (rutasIds.length === 0) return [];
      const rutasPorId = new Map((rutas ?? []).map((ruta) => [ruta.id, ruta]));

      let alertasQuery = clienteDb
        .from('admin_alerts')
        .select('*')
        .in('ruta_id', rutasIds)
        .order('fecha_generacion', { ascending: false });
      if (estado) alertasQuery = alertasQuery.eq('estado', estado);

      const { data: alertas, error: errorAlertas } = await alertasQuery;
      if (errorAlertas) throw errorAlertas;
      return (alertas ?? []).map((alerta) => ({
        ...alerta,
        ruta: rutasPorId.get(alerta.ruta_id),
      }));
    },

    async actualizarEstado({ alertaId, estado, profileId }) {
      const { data: alerta, error } = await clienteDb
        .from('admin_alerts')
        .select('*')
        .eq('id', alertaId)
        .maybeSingle();

      if (error) throw error;
      if (!alerta) throw errorHttp('Alerta no encontrada.', 404);

      await verificarPropiedadRuta(alerta.ruta_id, profileId);

      if (!transicionesEstado[alerta.estado]?.includes(estado)) {
        throw errorHttp('La alerta no puede cambiar a ese estado.', 409);
      }

      const { data, error: errorActualizacion } = await clienteDb
        .from('admin_alerts')
        .update({ estado, admin_revisor_id: profileId })
        .eq('id', alertaId)
        .select('*')
        .single();

      if (errorActualizacion) throw errorActualizacion;
      return data;
    },
  };
}

export const alertasService = crearAlertasService(db, configuracionAlertas);