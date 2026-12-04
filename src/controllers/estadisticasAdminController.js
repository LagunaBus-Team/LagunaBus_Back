import { ok } from '../utils/respuestas.js';
import { estadisticasAdminService } from '../services/estadisticasAdminService.js';

export const estadisticasAdminController = {
  async resumen(req, res, next) {
    try {
      const { fecha_inicio, fecha_fin } = req.query;
      const data = await estadisticasAdminService.obtenerResumen(req.usuario.id, {
        fechaInicio: fecha_inicio,
        fechaFin:    fecha_fin,
      });
      return ok(res, data);
    } catch (err) {
      return next(err);
    }
  },

  async serie(req, res, next) {
    try {
      const { fecha_inicio, fecha_fin } = req.query;
      const data = await estadisticasAdminService.obtenerSerieTemporal(req.usuario.id, {
        fechaInicio: fecha_inicio,
        fechaFin:    fecha_fin,
      });
      return ok(res, { serie: data });
    } catch (err) {
      return next(err);
    }
  },

  async exportar(req, res, next) {
    try {
      const { formato = 'json', fecha_inicio, fecha_fin } = req.query;
      const datos = await estadisticasAdminService.exportar(req.usuario.id, {
        formato,
        fechaInicio: fecha_inicio,
        fechaFin:    fecha_fin,
      });

      if (formato === 'csv') {
        const nombre = `lagunaBus-reportes-${new Date().toISOString().slice(0, 10)}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
        return res.status(200).send(datos);
      }
      return ok(res, datos);
    } catch (err) {
      return next(err);
    }
  },
};
