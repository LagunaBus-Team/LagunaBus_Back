import { alertasService } from '../services/alertasService.js';
import { ok } from '../utils/respuestas.js';

export const alertasController = {
  async listar(req, res, next) {
    try {
      const resultado = await alertasService.listar({
        profileId: req.usuario.id,
        estado: req.alertasQuery.estado,
        rutaId: req.alertasQuery.ruta_id,
      });
      return ok(res, resultado);
    } catch (error) {
      return next(error);
    }
  },

  async actualizarEstado(req, res, next) {
    try {
      const resultado = await alertasService.actualizarEstado({
        alertaId: req.params.id,
        estado: req.body.estado,
        profileId: req.usuario.id,
      });
      return ok(res, resultado);
    } catch (error) {
      return next(error);
    }
  },
};