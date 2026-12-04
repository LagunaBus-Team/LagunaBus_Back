import { db } from '../config/database.js';

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

export function crearEstadisticasService(clienteDb = db, { ahora = () => new Date() } = {}) {
  async function obtenerEstadisticasGenerales({ fechaInicio, fechaFin } = {}) {
    // Estadísticas de usuarios
    let queryUsuarios = clienteDb
      .from('profiles')
      .select('id, fecha_creacion', { count: 'exact' });

    if (fechaInicio) queryUsuarios = queryUsuarios.gte('fecha_creacion', fechaInicio);
    if (fechaFin) queryUsuarios = queryUsuarios.lte('fecha_creacion', fechaFin);

    const { count: totalUsuarios, error: errorUsuarios } = await queryUsuarios;
    if (errorUsuarios) throw errorUsuarios;

    // Estadísticas de rutas
    let queryRutas = clienteDb
      .from('routes')
      .select('id, activo, fecha_creacion', { count: 'exact' });

    if (fechaInicio) queryRutas = queryRutas.gte('fecha_creacion', fechaInicio);
    if (fechaFin) queryRutas = queryRutas.lte('fecha_creacion', fechaFin);

    const { data: rutas, count: totalRutas, error: errorRutas } = await queryRutas;
    if (errorRutas) throw errorRutas;

    const rutasActivas = (rutas ?? []).filter(r => r.activo).length;
    const rutasInactivas = (rutas ?? []).filter(r => !r.activo).length;

    // Estadísticas de reportes
    let queryReportes = clienteDb
      .from('incident_reports')
      .select('id, tipo, estado, fecha_creacion', { count: 'exact' })
      .is('archivado_en', null);

    if (fechaInicio) queryReportes = queryReportes.gte('fecha_creacion', fechaInicio);
    if (fechaFin) queryReportes = queryReportes.lte('fecha_creacion', fechaFin);

    const { data: reportes, count: totalReportes, error: errorReportes } = await queryReportes;
    if (errorReportes) throw errorReportes;

    const reportesPorTipo = {};
    const reportesPorEstado = {};
    
    for (const reporte of reportes ?? []) {
      reportesPorTipo[reporte.tipo] = (reportesPorTipo[reporte.tipo] ?? 0) + 1;
      reportesPorEstado[reporte.estado] = (reportesPorEstado[reporte.estado] ?? 0) + 1;
    }

    // Estadísticas de alertas
    let queryAlertas = clienteDb
      .from('admin_alerts')
      .select('id, estado, fecha_generacion', { count: 'exact' });

    if (fechaInicio) queryAlertas = queryAlertas.gte('fecha_generacion', fechaInicio);
    if (fechaFin) queryAlertas = queryAlertas.lte('fecha_generacion', fechaFin);

    const { data: alertas, count: totalAlertas, error: errorAlertas } = await queryAlertas;
    if (errorAlertas) throw errorAlertas;

    const alertasPorEstado = {};
    for (const alerta of alertas ?? []) {
      alertasPorEstado[alerta.estado] = (alertasPorEstado[alerta.estado] ?? 0) + 1;
    }

    return {
      usuarios: {
        total: totalUsuarios ?? 0,
      },
      rutas: {
        total: totalRutas ?? 0,
        activas: rutasActivas,
        inactivas: rutasInactivas,
      },
      reportes: {
        total: totalReportes ?? 0,
        porTipo: reportesPorTipo,
        porEstado: reportesPorEstado,
      },
      alertas: {
        total: totalAlertas ?? 0,
        porEstado: alertasPorEstado,
      },
    };
  }

  async function obtenerEstadisticasPorMes({ anio, mes } = {}) {
    const fechaActual = ahora();
    const anioTarget = anio ?? fechaActual.getFullYear();
    const mesTarget = mes ?? fechaActual.getMonth() + 1;

    const fechaInicio = new Date(Date.UTC(anioTarget, mesTarget - 1, 1)).toISOString();
    const fechaFin = new Date(Date.UTC(anioTarget, mesTarget, 0, 23, 59, 59, 999)).toISOString();

    return obtenerEstadisticasGenerales({ fechaInicio, fechaFin });
  }

  async function obtenerUsuarios({ fechaInicio, fechaFin, estado, limite = 100, offset = 0 } = {}) {
    let query = clienteDb
      .from('profiles')
      .select('id, nombre, usuario, estado_cuenta, fecha_creacion', { count: 'exact' })
      .order('fecha_creacion', { ascending: false })
      .range(offset, offset + limite - 1);

    if (fechaInicio) query = query.gte('fecha_creacion', fechaInicio);
    if (fechaFin) query = query.lte('fecha_creacion', fechaFin);
    if (estado) query = query.eq('estado_cuenta', estado);

    const { data, count, error } = await query;
    if (error) throw error;

    // Obtener roles para cada usuario
    const { data: rolesData, error: errorRoles } = await clienteDb
      .from('profile_roles')
      .select('profile_id, role')
      .in('profile_id', (data ?? []).map(u => u.id));

    if (errorRoles) throw errorRoles;

    const rolesPorUsuario = new Map();
    for (const asignacion of rolesData ?? []) {
      if (!rolesPorUsuario.has(asignacion.profile_id)) {
        rolesPorUsuario.set(asignacion.profile_id, []);
      }
      rolesPorUsuario.get(asignacion.profile_id).push(asignacion.role);
    }

    return {
      usuarios: (data ?? []).map(u => ({
        ...u,
        roles: rolesPorUsuario.get(u.id) ?? [],
      })),
      total: count ?? 0,
      limite,
      offset,
    };
  }

  async function obtenerReportes({ fechaInicio, fechaFin, tipo, estado, limite = 100, offset = 0 } = {}) {
    let query = clienteDb
      .from('incident_reports')
      .select(`
        id,
        usuario_id,
        ruta_id,
        parada_id,
        tipo,
        estado,
        descripcion,
        latitud,
        longitud,
        fecha_creacion
      `, { count: 'exact' })
      .is('archivado_en', null)
      .order('fecha_creacion', { ascending: false })
      .range(offset, offset + limite - 1);

    if (fechaInicio) query = query.gte('fecha_creacion', fechaInicio);
    if (fechaFin) query = query.lte('fecha_creacion', fechaFin);
    if (tipo) query = query.eq('tipo', tipo);
    if (estado) query = query.eq('estado', estado);

    const { data, count, error } = await query;
    if (error) throw error;

    // Obtener información de usuarios y rutas
    const usuariosIds = [...new Set((data ?? []).map(r => r.usuario_id).filter(Boolean))];
    const rutasIds = [...new Set((data ?? []).map(r => r.ruta_id).filter(Boolean))];

    const [
      { data: usuarios, error: errorUsuarios },
      { data: rutasInfo, error: errorRutas }
    ] = await Promise.all([
      usuariosIds.length > 0
        ? clienteDb.from('profiles').select('id, nombre, usuario').in('id', usuariosIds)
        : Promise.resolve({ data: [], error: null }),
      rutasIds.length > 0
        ? clienteDb.from('routes').select('id, numero, nombre').in('id', rutasIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (errorUsuarios) throw errorUsuarios;
    if (errorRutas) throw errorRutas;

    const usuariosPorId = new Map((usuarios ?? []).map(u => [u.id, u]));
    const rutasPorId = new Map((rutasInfo ?? []).map(r => [r.id, r]));

    return {
      reportes: (data ?? []).map(r => ({
        ...r,
        usuario: usuariosPorId.get(r.usuario_id) ?? null,
        ruta: rutasPorId.get(r.ruta_id) ?? null,
      })),
      total: count ?? 0,
      limite,
      offset,
    };
  }

  async function obtenerRutas({ fechaInicio, fechaFin, activo, limite = 100, offset = 0 } = {}) {
    let query = clienteDb
      .from('routes')
      .select('id, numero, nombre, activo, tarifa, horario_inicio, horario_fin, fecha_creacion', { count: 'exact' })
      .order('numero', { ascending: true })
      .range(offset, offset + limite - 1);

    if (fechaInicio) query = query.gte('fecha_creacion', fechaInicio);
    if (fechaFin) query = query.lte('fecha_creacion', fechaFin);
    if (activo !== undefined) query = query.eq('activo', activo);

    const { data, count, error } = await query;
    if (error) throw error;

    return {
      rutas: data ?? [],
      total: count ?? 0,
      limite,
      offset,
    };
  }

  async function exportarDatos({ tipo, formato = 'json', ...filtros } = {}) {
    let datos;
    
    switch (tipo) {
      case 'usuarios':
        datos = await obtenerUsuarios({ ...filtros, limite: 10000, offset: 0 });
        break;
      case 'reportes':
        datos = await obtenerReportes({ ...filtros, limite: 10000, offset: 0 });
        break;
      case 'rutas':
        datos = await obtenerRutas({ ...filtros, limite: 10000, offset: 0 });
        break;
      case 'general':
        datos = await obtenerEstadisticasGenerales(filtros);
        break;
      default:
        throw errorHttp('Tipo de exportación no válido', 400);
    }

    if (formato === 'csv') {
      return convertirACSV(datos, tipo);
    }

    return datos;
  }

  function convertirACSV(datos, tipo) {
    let registros = [];
    let columnas = [];

    switch (tipo) {
      case 'usuarios':
        registros = datos.usuarios;
        columnas = ['id', 'nombre', 'usuario', 'estado_cuenta', 'roles', 'fecha_creacion'];
        break;
      case 'reportes':
        registros = datos.reportes;
        columnas = ['id', 'tipo', 'estado', 'descripcion', 'fecha_creacion', 'usuario.nombre', 'ruta.nombre'];
        break;
      case 'rutas':
        registros = datos.rutas;
        columnas = ['id', 'numero', 'nombre', 'activo', 'tarifa', 'horario_inicio', 'horario_fin', 'fecha_creacion'];
        break;
      default:
        return JSON.stringify(datos);
    }

    const header = columnas.join(',');
    const filas = registros.map(registro => {
      return columnas.map(col => {
        const valor = col.includes('.')
          ? col.split('.').reduce((obj, key) => obj?.[key], registro)
          : registro[col];
        
        const valorStr = Array.isArray(valor)
          ? valor.join(';')
          : valor ?? '';
        
        return `"${String(valorStr).replace(/"/g, '""')}"`;
      }).join(',');
    });

    return [header, ...filas].join('\n');
  }

  return {
    obtenerEstadisticasGenerales,
    obtenerEstadisticasPorMes,
    obtenerUsuarios,
    obtenerReportes,
    obtenerRutas,
    exportarDatos,
  };
}

export const estadisticasService = crearEstadisticasService();
