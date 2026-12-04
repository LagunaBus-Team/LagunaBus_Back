import { db } from '../config/database.js';

export function crearEstadisticasAdminService(clienteDb = db) {
  /**
   * Devuelve estadísticas de las rutas asignadas al route_admin.
   * @param {string} profileId  - ID del route_admin autenticado
   * @param {object} [opciones]
   * @param {string} [opciones.fechaInicio] - ISO string, inicio del rango
   * @param {string} [opciones.fechaFin]   - ISO string, fin del rango
   */
  async function obtenerResumen(profileId, { fechaInicio, fechaFin } = {}) {
    // 1. Rutas asignadas a este admin
    const { data: rutas, error: errorRutas } = await clienteDb
      .from('routes')
      .select('id, numero, nombre, activo, fecha_creacion')
      .eq('route_admin_profile_id', profileId);
    if (errorRutas) throw errorRutas;

    const rutasIds = (rutas ?? []).map(r => r.id);
    const totalRutas    = rutas?.length ?? 0;
    const rutasActivas  = (rutas ?? []).filter(r => r.activo).length;
    const rutasInactivas = totalRutas - rutasActivas;

    if (rutasIds.length === 0) {
      return {
        rutas:    { total: 0, activas: 0, inactivas: 0, lista: [] },
        reportes: { total: 0, porTipo: {}, porEstado: {}, porRuta: [] },
        alertas:  { total: 0, porEstado: {}, recientes: [] },
      };
    }

    // 2. Reportes de esas rutas
    let qReportes = clienteDb
      .from('incident_reports')
      .select('id, ruta_id, tipo, estado, fecha_creacion')
      .in('ruta_id', rutasIds)
      .is('archivado_en', null);
    if (fechaInicio) qReportes = qReportes.gte('fecha_creacion', fechaInicio);
    if (fechaFin)    qReportes = qReportes.lte('fecha_creacion', fechaFin);

    const { data: reportes, error: errorReportes } = await qReportes;
    if (errorReportes) throw errorReportes;

    const porTipo   = {};
    const porEstado = {};
    const conteoRuta = {};
    for (const r of reportes ?? []) {
      porTipo[r.tipo]     = (porTipo[r.tipo]     ?? 0) + 1;
      porEstado[r.estado] = (porEstado[r.estado] ?? 0) + 1;
      conteoRuta[r.ruta_id] = (conteoRuta[r.ruta_id] ?? 0) + 1;
    }

    const rutasPorId = new Map((rutas ?? []).map(r => [r.id, r]));
    const porRuta = Object.entries(conteoRuta)
      .map(([rutaId, total]) => ({
        ruta_id: rutaId,
        numero:  rutasPorId.get(rutaId)?.numero ?? '?',
        nombre:  rutasPorId.get(rutaId)?.nombre ?? 'Desconocida',
        total,
      }))
      .sort((a, b) => b.total - a.total);

    // 3. Alertas de esas rutas
    let qAlertas = clienteDb
      .from('admin_alerts')
      .select('id, ruta_id, tipo_incidente, estado, cantidad_reportes, fecha_generacion')
      .in('ruta_id', rutasIds)
      .order('fecha_generacion', { ascending: false });
    if (fechaInicio) qAlertas = qAlertas.gte('fecha_generacion', fechaInicio);
    if (fechaFin)    qAlertas = qAlertas.lte('fecha_generacion', fechaFin);

    const { data: alertas, error: errorAlertas } = await qAlertas;
    if (errorAlertas) throw errorAlertas;

    const alertasPorEstado = {};
    for (const a of alertas ?? []) {
      alertasPorEstado[a.estado] = (alertasPorEstado[a.estado] ?? 0) + 1;
    }

    const recientes = (alertas ?? []).slice(0, 5).map(a => ({
      ...a,
      ruta: rutasPorId.get(a.ruta_id) ?? null,
    }));

    return {
      rutas: {
        total: totalRutas,
        activas: rutasActivas,
        inactivas: rutasInactivas,
        lista: rutas ?? [],
      },
      reportes: {
        total: (reportes ?? []).length,
        porTipo,
        porEstado,
        porRuta,
      },
      alertas: {
        total: (alertas ?? []).length,
        porEstado: alertasPorEstado,
        recientes,
      },
    };
  }

  /**
   * Devuelve totales de reportes agrupados por día dentro del rango dado,
   * solo de las rutas del admin.
   */
  async function obtenerSerieTemporal(profileId, { fechaInicio, fechaFin } = {}) {
    const { data: rutas, error: errorRutas } = await clienteDb
      .from('routes')
      .select('id')
      .eq('route_admin_profile_id', profileId);
    if (errorRutas) throw errorRutas;

    const rutasIds = (rutas ?? []).map(r => r.id);
    if (rutasIds.length === 0) return [];

    let q = clienteDb
      .from('incident_reports')
      .select('fecha_creacion, tipo')
      .in('ruta_id', rutasIds)
      .is('archivado_en', null)
      .order('fecha_creacion', { ascending: true });
    if (fechaInicio) q = q.gte('fecha_creacion', fechaInicio);
    if (fechaFin)    q = q.lte('fecha_creacion', fechaFin);

    const { data, error } = await q;
    if (error) throw error;

    // Agrupar por fecha (YYYY-MM-DD)
    const porDia = {};
    for (const r of data ?? []) {
      const dia = r.fecha_creacion.slice(0, 10);
      porDia[dia] = (porDia[dia] ?? 0) + 1;
    }

    return Object.entries(porDia)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, total]) => ({ fecha, total }));
  }

  /**
   * Exporta reportes completos del admin como CSV o JSON.
   */
  async function exportar(profileId, { formato = 'json', fechaInicio, fechaFin } = {}) {
    const { data: rutas, error: errorRutas } = await clienteDb
      .from('routes')
      .select('id, numero, nombre')
      .eq('route_admin_profile_id', profileId);
    if (errorRutas) throw errorRutas;

    const rutasIds = (rutas ?? []).map(r => r.id);
    if (rutasIds.length === 0) return formato === 'csv' ? 'fecha,ruta,tipo,estado\n' : { reportes: [] };

    const rutasPorId = new Map((rutas ?? []).map(r => [r.id, r]));

    let q = clienteDb
      .from('incident_reports')
      .select('id, ruta_id, tipo, estado, descripcion, latitud, longitud, fecha_creacion')
      .in('ruta_id', rutasIds)
      .is('archivado_en', null)
      .order('fecha_creacion', { ascending: false });
    if (fechaInicio) q = q.gte('fecha_creacion', fechaInicio);
    if (fechaFin)    q = q.lte('fecha_creacion', fechaFin);

    const { data: reportes, error } = await q;
    if (error) throw error;

    const filas = (reportes ?? []).map(r => ({
      ...r,
      ruta: rutasPorId.get(r.ruta_id) ?? null,
    }));

    if (formato === 'json') return { reportes: filas };

    const cols = ['id', 'fecha_creacion', 'ruta.numero', 'ruta.nombre', 'tipo', 'estado', 'descripcion', 'latitud', 'longitud'];
    const header = cols.join(',');
    const rows = filas.map(r =>
      cols.map(col => {
        const val = col.includes('.')
          ? col.split('.').reduce((o, k) => o?.[k], r)
          : r[col];
        return `"${String(val ?? '').replace(/"/g, '""')}"`;
      }).join(',')
    );
    return [header, ...rows].join('\n');
  }

  return { obtenerResumen, obtenerSerieTemporal, exportar };
}

export const estadisticasAdminService = crearEstadisticasAdminService();
