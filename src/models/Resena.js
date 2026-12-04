import { db } from '../config/database.js';

const SELECCION = `
  id,
  ruta_id,
  usuario_id,
  calificacion,
  comentario,
  fecha_creacion,
  fecha_actualizacion,
  routes ( id, numero, nombre, color_hex ),
  profiles ( id, nombre, usuario )
`;

function mapear(reseña) {
  if (!reseña) return null;
  return {
    id: reseña.id,
    ruta_id: reseña.ruta_id,
    usuario_id: reseña.usuario_id,
    calificacion: reseña.calificacion,
    comentario: reseña.comentario,
    fecha_creacion: reseña.fecha_creacion,
    fecha_actualizacion: reseña.fecha_actualizacion ?? null,
    ruta: reseña.routes
      ? {
        id: reseña.routes.id,
        numero: reseña.routes.numero,
        nombre: reseña.routes.nombre,
        color_hex: reseña.routes.color_hex,
      }
      : null,
    usuario: reseña.profiles
      ? { id: reseña.profiles.id, nombre: reseña.profiles.nombre, usuario: reseña.profiles.usuario }
      : null,
  };
}

export const ResenaModel = {
  async listar({ rutaId, pagina = 1, porPagina = 50 } = {}) {
    const desde = (pagina - 1) * porPagina;
    let query = db
      .from('reviews')
      .select(SELECCION, { count: 'exact' })
      .order('fecha_creacion', { ascending: false })
      .range(desde, desde + porPagina - 1);

    if (rutaId) query = query.eq('ruta_id', rutaId);

    const { data, error, count } = await query;
    if (error) throw error;

    const reseñas = (data ?? []).map(mapear);
    const promedio = reseñas.length
      ? reseñas.reduce((suma, r) => suma + Number(r.calificacion), 0) / reseñas.length
      : null;

    return { resenas: reseñas, total: count ?? 0, promedio };
  },

  async obtenerPorRutaYUsuario(rutaId, usuarioId) {
    const { data, error } = await db
      .from('reviews')
      .select(SELECCION)
      .eq('ruta_id', rutaId)
      .eq('usuario_id', usuarioId)
      .maybeSingle();
    if (error) throw error;
    return mapear(data);
  },

  async crearOActualizar({ rutaId, usuarioId, calificacion, comentario }) {
    const { data, error } = await db
      .from('reviews')
      .upsert(
        {
          ruta_id: rutaId,
          usuario_id: usuarioId,
          calificacion,
          comentario,
          fecha_actualizacion: new Date().toISOString(),
        },
        { onConflict: 'ruta_id,usuario_id' },
      )
      .select(SELECCION)
      .single();
    if (error) throw error;
    return mapear(data);
  },

  async obtenerPorId(id) {
    const { data, error } = await db
      .from('reviews')
      .select(SELECCION)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return mapear(data);
  },

  async eliminar(id) {
    const { data, error } = await db
      .from('reviews')
      .delete()
      .eq('id', id)
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },

  async existeRuta(rutaId) {
    const { data, error } = await db
      .from('routes')
      .select('id')
      .eq('id', rutaId)
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },
};
