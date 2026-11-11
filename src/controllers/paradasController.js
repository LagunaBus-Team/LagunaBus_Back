import { paradasService } from '../services/paradasService.js';
import { ok, creado } from '../utils/respuestas.js';

export const paradasController = {
  async listar(req, res, next) {
    try {
      const { activo, busqueda } = req.query;
      const filtroActivo = activo === 'true' ? true : activo === 'false' ? false : undefined;
      const resultado = await paradasService.listar({ activo: filtroActivo, busqueda });
      ok(res, resultado);
    } catch (error) { next(error); }
  },

  async obtener(req, res, next) {
    try {
      const parada = await paradasService.obtener(req.params.id);
      ok(res, parada);
    } catch (error) { next(error); }
  },

  async crear(req, res, next) {
    try {
      const parada = await paradasService.crear(req.body);
      creado(res, parada);
    } catch (error) { next(error); }
  },

  async actualizar(req, res, next) {
    try {
      const parada = await paradasService.actualizar(req.params.id, req.body);
      ok(res, parada);
    } catch (error) { next(error); }
  },

  async desactivar(req, res, next) {
    try {
      const parada = await paradasService.desactivar(req.params.id);
      ok(res, parada);
    } catch (error) { next(error); }
  },

  async activar(req, res, next) {
    try {
      const parada = await paradasService.activar(req.params.id);
      ok(res, parada);
    } catch (error) { next(error); }
  },

  async eliminar(req, res, next) {
    try {
      await paradasService.eliminar(req.params.id);
      ok(res, { mensaje: 'Parada eliminada.' });
    } catch (error) { next(error); }
  },
};
