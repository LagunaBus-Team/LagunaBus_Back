import { db } from '../config/database.js';

export const RouteStopModel = {
  async listarParadasDeRuta(rutaId) {
    const { data, error } = await db
      .from('route_stops')
      .select('sentido, orden, parada_id, stops(id, nombre, latitud, longitud, activo, estado_dato)')
      .eq('ruta_id', rutaId)
      .order('sentido')
      .order('orden');
    if (error) throw error;
    return (data ?? []).map(r => ({
      sentido: r.sentido,
      orden:   r.orden,
      ...r.stops,
    }));
  },

  async listarRutasDeParada(paradaId) {
    const { data, error } = await db
      .from('route_stops')
      .select('sentido, orden, ruta_id, routes(id, numero, nombre, color_hex, activo)')
      .eq('parada_id', paradaId)
      .order('sentido')
      .order('orden');
    if (error) throw error;
    return (data ?? []).map(r => ({
      sentido: r.sentido,
      orden:   r.orden,
      ...r.routes,
    }));
  },

  async asignar({ rutaId, paradaId, sentido = 'ida', orden }) {
    const { data, error } = await db
      .from('route_stops')
      .upsert({ ruta_id: rutaId, parada_id: paradaId, sentido, orden })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async quitar({ rutaId, paradaId, sentido }) {
    let query = db
      .from('route_stops')
      .delete()
      .eq('ruta_id', rutaId)
      .eq('parada_id', paradaId);
    if (sentido) query = query.eq('sentido', sentido);
    const { error } = await query;
    if (error) throw error;
  },

  async reordenar(rutaId, sentido, items) {
    const rows = items.map(i => ({ ruta_id: rutaId, parada_id: i.parada_id, sentido, orden: i.orden }));
    const { error } = await db.from('route_stops').upsert(rows);
    if (error) throw error;
  },
};
