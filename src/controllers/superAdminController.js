import { creado, ok } from '../utils/respuestas.js';
import { superAdminService } from '../services/superAdminService.js';

export const superAdminController = {
  async listar(_req, res, next) {
    try {
      return ok(res, { usuarios: await superAdminService.listar() });
    } catch (error) {
      return next(error);
    }
  },

  async crear(req, res, next) {
    try {
      return creado(res, { usuario: await superAdminService.crear(req.body) });
    } catch (error) {
      return next(error);
    }
  },

  async actualizar(req, res, next) {
    try {
      const usuario = await superAdminService.actualizar(req.params.id, req.body);
      return ok(res, { usuario });
    } catch (error) {
      return next(error);
    }
  },

  async cambiarEstado(req, res, next) {
    try {
      const usuario = await superAdminService.cambiarEstado(
        req.params.id,
        req.body.estado_cuenta,
      );
      return ok(res, { usuario });
    } catch (error) {
      return next(error);
    }
  },

  async eliminar(req, res, next) {
    try {
      return ok(res, await superAdminService.eliminar(req.params.id, req.usuario.id));
    } catch (error) {
      return next(error);
    }
  },
};
