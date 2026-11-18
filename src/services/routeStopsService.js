import { RouteStopModel } from '../models/RouteStop.js';
import { db } from '../config/database.js';

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

async function verificarRuta(rutaId) {
  const { data, error } = await db.from('routes').select('id').eq('id', rutaId).maybeSingle();
  if (error) throw error;
  if (!data) throw errorHttp('Ruta no encontrada.', 404);
}

async function verificarParada(paradaId) {
  const { data, error } = await db.from('stops').select('id').eq('id', paradaId).maybeSingle();
  if (error) throw error;
  if (!data) throw errorHttp('Parada no encontrada.', 404);
}

export const routeStopsService = {
  async listarParadasDeRuta(rutaId) {
    await verificarRuta(rutaId);
    return RouteStopModel.listarParadasDeRuta(rutaId);
  },

  async listarRutasDeParada(paradaId) {
    await verificarParada(paradaId);
    return RouteStopModel.listarRutasDeParada(paradaId);
  },

  async asignar({ rutaId, paradaId, sentido = 'ida', orden }) {
    await verificarRuta(rutaId);
    await verificarParada(paradaId);
    if (!Number.isInteger(orden) || orden < 1) {
      throw errorHttp('El orden debe ser un entero mayor a 0.', 400);
    }
    return RouteStopModel.asignar({ rutaId, paradaId, sentido, orden });
  },

  async quitar({ rutaId, paradaId, sentido }) {
    await verificarRuta(rutaId);
    await verificarParada(paradaId);
    return RouteStopModel.quitar({ rutaId, paradaId, sentido });
  },

  async reordenar(rutaId, sentido, items) {
    await verificarRuta(rutaId);
    if (!Array.isArray(items) || items.length === 0) {
      throw errorHttp('Se requiere un arreglo de paradas con su orden.', 400);
    }
    return RouteStopModel.reordenar(rutaId, sentido, items);
  },
};
