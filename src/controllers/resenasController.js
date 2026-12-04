import { ResenaModel } from '../models/Resena.js';
import { creado, ok } from '../utils/respuestas.js';

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

export const resenasController = {
  // GET /api/v1/resenas?ruta_id=... — lista reseñas (todas o de una ruta)
  async listar(req, res, next) {
    try {
      const { ruta_id, pagina, por_pagina } = req.resenasQuery ?? req.query;
      const resultado = await ResenaModel.listar({
        rutaId: ruta_id,
        pagina: pagina ?? 1,
        porPagina: por_pagina ?? 50,
      });
      return ok(res, {
        resenas: resultado.resenas,
        total: resultado.total,
        promedio: resultado.promedio,
        pagina: Number(pagina ?? 1),
      });
    } catch (err) { next(err); }
  },

  // POST /api/v1/resenas — crea o actualiza la reseña del usuario para una ruta
  async crear(req, res, next) {
    try {
      const { ruta_id, calificacion, comentario } = req.body;

      const existeRuta = await ResenaModel.existeRuta(ruta_id);
      if (!existeRuta) throw errorHttp('La ruta indicada no existe.', 404);

      const previa = await ResenaModel.obtenerPorRutaYUsuario(ruta_id, req.usuario.id);
      const resena = await ResenaModel.crearOActualizar({
        rutaId: ruta_id,
        usuarioId: req.usuario.id,
        calificacion,
        comentario,
      });

      return previa
        ? ok(res, { resena, actualizada: true })
        : creado(res, { resena, actualizada: false });
    } catch (err) { next(err); }
  },

  // DELETE /api/v1/resenas/:id — elimina una reseña (solo administradores)
  async eliminar(req, res, next) {
    try {
      const { id } = req.params;
      const resena = await ResenaModel.obtenerPorId(id);
      if (!resena) throw errorHttp('La reseña no existe.', 404);

      await ResenaModel.eliminar(id);
      return ok(res, { mensaje: 'Reseña eliminada correctamente.' });
    } catch (err) { next(err); }
  },
};
