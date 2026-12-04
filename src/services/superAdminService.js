import { db, supabase } from '../config/database.js';

const cantidadPorPagina = 1000;

function errorHttp(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

function esConflicto(error) {
  return error?.code === '23505'
    || error?.code === 'email_exists'
    || /already (registered|exists)/i.test(error?.message ?? '');
}

function manejarErrorCreacion(error) {
  if (esConflicto(error)) {
    throw errorHttp('Ya existe una cuenta con ese correo o nombre de usuario.', 409);
  }
  if (error?.code === '23514' || error?.code === '22P02') {
    throw errorHttp('Los datos del usuario no son válidos.', 400);
  }
  throw error;
}

export function crearSuperAdminService({
  clienteDb = db,
  clienteAuth = supabase.auth.admin,
  ahora = () => new Date(),
} = {}) {
  async function limpiarUsuarioAuth(id, errorOriginal) {
    const { error: errorLimpieza } = await clienteAuth.deleteUser(id);
    if (errorLimpieza) {
      throw new AggregateError(
        [errorOriginal, errorLimpieza],
        'La creación falló y no se pudo eliminar la cuenta parcial de Supabase Auth.',
      );
    }
    throw errorOriginal;
  }

  async function listar() {
    const usuariosAuth = [];
    for (let pagina = 1; ; pagina += 1) {
      const { data, error } = await clienteAuth.listUsers({
        page: pagina,
        perPage: cantidadPorPagina,
      });
      if (error) throw error;
      const usuariosPagina = data?.users ?? [];
      usuariosAuth.push(...usuariosPagina);
      if (usuariosPagina.length < cantidadPorPagina) break;
    }

    const [{ data: perfiles, error: errorPerfiles }, { data: roles, error: errorRoles }] = await Promise.all([
      clienteDb.from('profiles')
        .select('id, nombre, usuario, estado_cuenta, fecha_creacion')
        .order('fecha_creacion', { ascending: false }),
      clienteDb.from('profile_roles').select('profile_id, role'),
    ]);

    if (errorPerfiles) throw errorPerfiles;
    if (errorRoles) throw errorRoles;

    const correoPorId = new Map(usuariosAuth.map((usuario) => [usuario.id, usuario.email]));
    const rolesPorId = new Map();
    for (const asignacion of roles ?? []) {
      const rolesActuales = rolesPorId.get(asignacion.profile_id) ?? [];
      rolesActuales.push(asignacion.role);
      rolesPorId.set(asignacion.profile_id, rolesActuales);
    }

    return (perfiles ?? []).map((perfil) => ({
      ...perfil,
      correo: correoPorId.get(perfil.id) ?? null,
      roles: rolesPorId.get(perfil.id) ?? [],
    }));
  }

  async function crear({ nombre, correo, usuario, contrasena, rol = 'user' }) {
    if (usuario) {
      const { data: existente, error } = await clienteDb
        .from('profiles')
        .select('id')
        .eq('usuario', usuario)
        .maybeSingle();
      if (error) throw error;
      if (existente) throw errorHttp('El nombre de usuario ya está en uso.', 409);
    }

    const { data, error: errorAuth } = await clienteAuth.createUser({
      email: correo,
      password: contrasena,
      user_metadata: { nombre, usuario: usuario ?? null },
      email_confirm: true,
    });
    if (errorAuth) manejarErrorCreacion(errorAuth);
    if (!data?.user?.id) throw new Error('Supabase Auth no devolvió el identificador de la cuenta creada.');

    const userId = data.user.id;
    const { error: errorPerfil } = await clienteDb
      .from('profiles')
      .upsert({ id: userId, nombre, usuario: usuario ?? null });
    if (errorPerfil) await limpiarUsuarioAuth(userId, errorPerfil);

    const roles = [{ profile_id: userId, role: 'user' }];
    if (rol === 'route_admin') roles.push({ profile_id: userId, role: 'route_admin' });
    const { error: errorRoles } = await clienteDb
      .from('profile_roles')
      .upsert(roles);
    if (errorRoles) await limpiarUsuarioAuth(userId, errorRoles);

    return {
      id: userId,
      correo: data.user.email,
      nombre,
      usuario: usuario ?? null,
      estado_cuenta: 'active',
      roles: rol === 'route_admin' ? ['user', 'route_admin'] : ['user'],
    };
  }

  async function actualizar(id, cambios) {
    if (cambios.usuario) {
      const { data: existente, error: errorConsulta } = await clienteDb
        .from('profiles')
        .select('id')
        .eq('usuario', cambios.usuario)
        .neq('id', id)
        .maybeSingle();
      if (errorConsulta) throw errorConsulta;
      if (existente) throw errorHttp('El nombre de usuario ya está en uso.', 409);
    }

    const { data, error } = await clienteDb
      .from('profiles')
      .update(cambios)
      .eq('id', id)
      .select('id, nombre, usuario, estado_cuenta')
      .maybeSingle();
    if (error) {
      if (error.code === '23505') throw errorHttp('El nombre de usuario ya está en uso.', 409);
      throw error;
    }
    if (!data) throw errorHttp('Usuario no encontrado.', 404);
    return data;
  }

  async function cambiarEstado(id, estadoCuenta) {
    const { data: roles, error: errorRoles } = await clienteDb
      .from('profile_roles')
      .select('role')
      .eq('profile_id', id);
    if (errorRoles) throw errorRoles;
    if (!roles?.length) throw errorHttp('Usuario no encontrado.', 404);
    if (roles.some(({ role }) => role === 'application_admin')) {
      throw errorHttp('La cuenta de un SuperAdmin no se puede desactivar desde este módulo.', 409);
    }

    const { data, error } = await clienteDb
      .from('profiles')
      .update({ estado_cuenta: estadoCuenta })
      .eq('id', id)
      .select('id, estado_cuenta')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw errorHttp('Usuario no encontrado.', 404);

    if (estadoCuenta === 'deactivated') {
      const { error: errorReportes } = await clienteDb
        .from('incident_reports')
        .update({ archivado_en: ahora().toISOString() })
        .eq('usuario_id', id)
        .is('archivado_en', null);
      if (errorReportes) throw errorReportes;
    }

    return data;
  }

  async function eliminar(id, actorId) {
    if (id === actorId) {
      throw errorHttp('No puedes eliminar tu propia cuenta de SuperAdmin.', 409);
    }

    const { data: roles, error: errorRoles } = await clienteDb
      .from('profile_roles')
      .select('role')
      .eq('profile_id', id);
    if (errorRoles) throw errorRoles;
    if (!roles?.length) throw errorHttp('Usuario no encontrado.', 404);
    if (roles.some(({ role }) => role === 'application_admin')) {
      throw errorHttp('Las cuentas de SuperAdmin no se pueden eliminar desde este módulo.', 409);
    }

    const { data: usuario, error: errorUsuario } = await clienteAuth.getUserById(id);
    if (errorUsuario) throw errorUsuario;
    if (!usuario?.user) throw errorHttp('Usuario no encontrado.', 404);

    const { error } = await clienteAuth.deleteUser(id);
    if (error?.code === '23503') {
      throw errorHttp('No se puede eliminar la cuenta mientras tenga registros relacionados.', 409);
    }
    if (error) throw error;
    return { id };
  }

  return { listar, crear, actualizar, cambiarEstado, eliminar };
}

export const superAdminService = crearSuperAdminService();
