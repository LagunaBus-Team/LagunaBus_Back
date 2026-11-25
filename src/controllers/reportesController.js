import { reportesService } from '../services/reportesService.js';
import { creado } from '../utils/respuestas.js';

export const reportesController = {
  async crear(req, res, next) {
    try {
      const resultado = await reportesService.crear(req.body, req.usuario.id);
      return creado(res, resultado);
    } catch (error) {
      return next(error);
    }
  },
};
