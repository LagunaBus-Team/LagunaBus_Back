import { db } from '../config/database.js';

export const ParadaModel = {
  async listar({ activo, busqueda } = {}) {
    let query = db
      .from('stops')
      .select('*', { count: 'exact' })
      .order('nombre');

    if (activo !== undefined) query = query.eq('activo', activo);
    if (busqueda) query = query.ilike('nombre', `%${busqueda}%`);

    const { data, error, count } = await query;
    if (error) throw error;
    return { paradas: data ?? [], total: count ?? 0 };
  },

  async obtenerPorId(id) {
    const { data, error } = await db
      .from('stops')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async crear({ nombre, latitud, longitud, descripcion, estado_dato, fuente_dato }) {
    const { data, error } = await db
      .from('stops')
      .insert({
        nombre,
        latitud:     latitud     ?? null,
        longitud:    longitud    ?? null,
        descripcion: descripcion ?? null,
        estado_dato: estado_dato ?? 'demo',
        fuente_dato: fuente_dato ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async actualizar(id, campos) {
    const { data, error } = await db
      .from('stops')
      .update(campos)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async desactivar(id) {
    return this.actualizar(id, { activo: false });
  },

  async activar(id) {
    return this.actualizar(id, { activo: true });
  },

  async eliminar(id) {
    const { error } = await db.from('stops').delete().eq('id', id);
    if (error) throw error;
  },
};
