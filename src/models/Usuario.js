import { db } from '../config/database.js';

export const UsuarioModel = {
  async buscarPorId(id) {
    const { data: profile } = await db
      .from('profiles')
      .select('id, nombre, usuario, estado_cuenta, fecha_creacion')
      .eq('id', id)
      .single();

    if (!profile) return null;

    const { data: roles } = await db
      .from('profile_roles')
      .select('role')
      .eq('profile_id', id);

    return { ...profile, roles: roles?.map(r => r.role) ?? [] };
  },

  async buscarPorUsuario(nombreUsuario) {
    const { data } = await db
      .from('profiles')
      .select('id, usuario')
      .eq('usuario', nombreUsuario)
      .maybeSingle();
    return data;
  },

  async obtenerRolPrincipal(id) {
    const { data, error } = await db
      .from('profile_roles')
      .select('role')
      .eq('profile_id', id);

    if (error) {
      console.error('[obtenerRolPrincipal] error:', error.message);
      return 'usuario';
    }

    if (!data || data.length === 0) {
      console.warn('[obtenerRolPrincipal] sin roles para id:', id);
      return 'usuario';
    }

    if (data.some(r => r.role === 'application_admin')) return 'admin';
    if (data.some(r => r.role === 'route_admin')) return 'admin';
    return 'usuario';
  },

  async actualizarPerfil(id, { nombre, usuario }) {
    const campos = {};
    if (nombre !== undefined) campos.nombre = nombre;
    if (usuario !== undefined) campos.usuario = usuario;

    const { data, error } = await db
      .from('profiles')
      .update(campos)
      .eq('id', id)
      .select('id, nombre, usuario')
      .single();

    if (error) throw error;
    return data;
  },

  async actualizarNombre(id, nombre) {
    return this.actualizarPerfil(id, { nombre });
  },

  async desactivar(id) {
    const { data, error } = await db
      .from('profiles')
      .update({ estado_cuenta: 'deactivated' })
      .eq('id', id)
      .select('id, estado_cuenta')
      .single();

    if (error) throw error;
    return data;
  },

  async asignarRol(id, rol) {
    const { error } = await db
      .from('profile_roles')
      .upsert({ profile_id: id, role: rol });

    if (error) throw error;
  },
};
