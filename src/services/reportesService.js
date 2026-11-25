import { db } from '../config/database.js';
import { alertasService } from './alertasService.js';

const LIMITE_REPORTES_DIA = 5;

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

function inicioDiaUtc(fecha = new Date()) {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate())).toISOString();
}

export function crearReportesService(clienteDb = db, evaluadorAlertas = alertasService, {
  limitePorDia = LIMITE_REPORTES_DIA,
  ahora = () => new Date(),
} = {}) {
  return {
    async crear(datos, usuarioId) {
      const inicio = inicioDiaUtc(ahora());
      const { count, error: errorConteo } = await clienteDb
        .from('incident_reports')
        .select('id', { count: 'exact', head: true })
        .eq('usuario_id', usuarioId)
        .gte('fecha_creacion', inicio);

      if (errorConteo) throw errorConteo;
      if ((count ?? 0) >= limitePorDia) {
        throw errorHttp('Has alcanzado el límite de 5 reportes por día.', 429);
      }

      const payload = {
        usuario_id: usuarioId,
        ruta_id: datos.ruta_id ?? null,
        parada_id: datos.parada_id ?? null,
        tipo: datos.tipo,
        latitud: datos.latitud ?? null,
        longitud: datos.longitud ?? null,
        descripcion: datos.descripcion?.trim() || null,
        estado: 'pendiente',
      };

      const { data: reporte, error } = await clienteDb
        .from('incident_reports')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        if (error.code === '23514') {
          throw errorHttp('El reporte no cumple las restricciones de ubicación o referencia.', 400);
        }
        throw error;
      }

      let evaluacion = null;
      if (reporte.ruta_id) {
        evaluacion = await evaluadorAlertas.evaluarAcumulacion({
          rutaId: reporte.ruta_id,
          tipo: reporte.tipo,
        });
      }

      return { reporte, evaluacion };
    },
  };
}

export const reportesService = crearReportesService();
