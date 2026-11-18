import { ParadaModel } from '../models/Parada.js';
import { db } from '../config/database.js';

export const paradasService = {
  async listar({ activo, busqueda } = {}) {
    return ParadaModel.listar({ activo, busqueda });
  },

  async obtener(id) {
    const parada = await ParadaModel.obtenerPorId(id).catch(() => null);
    if (!parada) throw Object.assign(new Error('Parada no encontrada.'), { status: 404 });
    return parada;
  },

  async crear(datos) {
    return ParadaModel.crear(datos);
  },

  async actualizar(id, datos) {
    await this.obtener(id);
    return ParadaModel.actualizar(id, datos);
  },

  async desactivar(id) {
    await this.obtener(id);
    return ParadaModel.desactivar(id);
  },

  async activar(id) {
    await this.obtener(id);
    return ParadaModel.activar(id);
  },

  async eliminar(id) {
    await this.obtener(id);
    const { error: errRS } = await db.from('route_stops').delete().eq('parada_id', id);
    if (errRS) throw errRS;
    return ParadaModel.eliminar(id);
  },
};
