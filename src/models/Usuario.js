import { db } from '../config/database.js';

export const UsuarioModel = {
  async buscarPorId(id) {
    const { data: profile, error } = await db
      .from('profiles')
      .select('id, nombre, usuario, estado_cuenta, fecha_creacion')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    if (!profile) return null;

    const { data: roles, error: errorRoles } = await db
      .from('profile_roles')
      .select('role')
      .eq('profile_id', id);

    if (errorRoles) throw errorRoles;
    return { ...profile, roles: roles.map(r => r.role) };
  },

  async buscarPorUsuario(nombreUsuario) {
    const { data, error } = await db
      .from('profiles')
      .select('id, usuario')
      .eq('usuario', nombreUsuario)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async obtenerRolPrincipal(id) {
    const { data, error } = await db
      .from('profile_roles')
      .select('role')
      .eq('profile_id', id);

    if (error) {
      throw error;
    }

    if (!data || data.length === 0) {
      return 'usuario';
    }

    if (data.some(r => r.role === 'application_admin')) return 'admin';
    if (data.some(r => r.role === 'route_admin')) return 'admin';
    return 'usuario';
  },

  async tieneRol(id, rol) {
    const { data, error } = await db
      .from('profile_roles')
      .select('profile_id')
      .eq('profile_id', id)
      .eq('role', rol)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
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
      .maybeSingle();

    if (error) throw error;
    if (!data) throw Object.assign(new Error('Perfil no encontrado.'), { status: 404 });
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

  async actualizarEstadoCuenta(id, estadoCuenta) {
    const { data, error } = await db
      .from('profiles')
      .update({ estado_cuenta: estadoCuenta })
      .eq('id', id)
      .select('id, estado_cuenta')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw Object.assign(new Error('Usuario no encontrado.'), { status: 404 });
    return data;
  },

  async asignarRol(id, rol) {
    const { error } = await db
      .from('profile_roles')
      .upsert({ profile_id: id, role: rol });

    if (error) throw error;
  },
};
