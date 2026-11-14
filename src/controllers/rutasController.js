import { rutasService } from '../services/rutasService.js';
import { creado, noEncontrado, ok } from '../utils/respuestas.js';

export const rutasController = {
  async listar(_req, res, next) {
    try {
      ok(res, await rutasService.listar());
    } catch (error) {
      next(error);
    }
  },

  async buscarPorId(req, res, next) {
    try {
      const ruta = await rutasService.buscarPorId(req.params.id);
      if (!ruta) return noEncontrado(res, 'Ruta no encontrada.');
      return ok(res, ruta);
    } catch (error) {
      return next(error);
    }
  },

  async crear(req, res, next) {
    try {
      creado(res, await rutasService.crear(req.body, req.usuario.id));
    } catch (error) {
      next(error);
    }
  },

  async actualizar(req, res, next) {
    try {
      ok(res, await rutasService.actualizar(req.params.id, req.body, req.usuario.id));
    } catch (error) {
      next(error);
    }
  },

  async eliminar(req, res, next) {
    try {
      ok(res, await rutasService.eliminar(req.params.id, req.usuario.id));
    } catch (error) {
      next(error);
    }
  },
};
