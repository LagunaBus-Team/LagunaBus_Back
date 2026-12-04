import { ok } from '../utils/respuestas.js';
import { estadisticasService } from '../services/estadisticasService.js';

export const estadisticasController = {
  async resumen(req, res, next) {
    try {
      const { fecha_inicio, fecha_fin } = req.query;
      const estadisticas = await estadisticasService.obtenerEstadisticasGenerales({
        fechaInicio: fecha_inicio,
        fechaFin: fecha_fin,
      });
      return ok(res, { estadisticas });
    } catch (error) {
      return next(error);
    }
  },

  async porMes(req, res, next) {
    try {
      const { anio, mes } = req.query;
      const estadisticas = await estadisticasService.obtenerEstadisticasPorMes({
        anio: anio ? parseInt(anio, 10) : undefined,
        mes: mes ? parseInt(mes, 10) : undefined,
      });
      return ok(res, { estadisticas });
    } catch (error) {
      return next(error);
    }
  },

  async usuarios(req, res, next) {
    try {
      const { fecha_inicio, fecha_fin, estado, limite, offset } = req.query;
      const resultado = await estadisticasService.obtenerUsuarios({
        fechaInicio: fecha_inicio,
        fechaFin: fecha_fin,
        estado,
        limite: limite ? parseInt(limite, 10) : undefined,
        offset: offset ? parseInt(offset, 10) : undefined,
      });
      return ok(res, resultado);
    } catch (error) {
      return next(error);
    }
  },

  async reportes(req, res, next) {
    try {
      const { fecha_inicio, fecha_fin, tipo, estado, limite, offset } = req.query;
      const resultado = await estadisticasService.obtenerReportes({
        fechaInicio: fecha_inicio,
        fechaFin: fecha_fin,
        tipo,
        estado,
        limite: limite ? parseInt(limite, 10) : undefined,
        offset: offset ? parseInt(offset, 10) : undefined,
      });
      return ok(res, resultado);
    } catch (error) {
      return next(error);
    }
  },

  async rutas(req, res, next) {
    try {
      const { fecha_inicio, fecha_fin, activo, limite, offset } = req.query;
      const resultado = await estadisticasService.obtenerRutas({
        fechaInicio: fecha_inicio,
        fechaFin: fecha_fin,
        activo: activo !== undefined ? activo === 'true' : undefined,
        limite: limite ? parseInt(limite, 10) : undefined,
        offset: offset ? parseInt(offset, 10) : undefined,
      });
      return ok(res, resultado);
    } catch (error) {
      return next(error);
    }
  },

  async exportar(req, res, next) {
    try {
      const { tipo, formato = 'json', fecha_inicio, fecha_fin, estado, activo } = req.query;

      if (!tipo) {
        return res.status(400).json({ ok: false, mensaje: 'El parámetro "tipo" es requerido.' });
      }

      const filtros = {
        fechaInicio: fecha_inicio,
        fechaFin: fecha_fin,
        estado,
        activo: activo !== undefined ? activo === 'true' : undefined,
      };

      const datos = await estadisticasService.exportarDatos({ tipo, formato, ...filtros });

      if (formato === 'csv') {
        const nombre = `lagunaBus-${tipo}-${new Date().toISOString().slice(0, 10)}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
        return res.status(200).send(datos);
      }

      return ok(res, datos);
    } catch (error) {
      return next(error);
    }
  },
};
