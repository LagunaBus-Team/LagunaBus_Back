import { routeStopsService } from '../services/routeStopsService.js';
import { ok, creado } from '../utils/respuestas.js';

export const routeStopsController = {
  async listarParadasDeRuta(req, res, next) {
    try {
      const data = await routeStopsService.listarParadasDeRuta(req.params.id);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async listarRutasDeParada(req, res, next) {
    try {
      const data = await routeStopsService.listarRutasDeParada(req.params.id);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async asignar(req, res, next) {
    try {
      const { parada_id, sentido, orden } = req.body;
      const data = await routeStopsService.asignar({
        rutaId:   req.params.id,
        paradaId: parada_id,
        sentido,
        orden: Number(orden),
      });
      creado(res, data);
    } catch (err) { next(err); }
  },

  async quitar(req, res, next) {
    try {
      await routeStopsService.quitar({
        rutaId:   req.params.id,
        paradaId: req.params.paradaId,
        sentido:  req.query.sentido,
      });
      ok(res, { mensaje: 'Parada quitada de la ruta.' });
    } catch (err) { next(err); }
  },

  async reordenar(req, res, next) {
    try {
      const { sentido = 'ida', paradas } = req.body;
      await routeStopsService.reordenar(req.params.id, sentido, paradas);
      ok(res, { mensaje: 'Orden actualizado.' });
    } catch (err) { next(err); }
  },
};
