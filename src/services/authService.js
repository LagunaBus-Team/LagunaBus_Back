import { supabase } from '../config/database.js';
import { UsuarioModel } from '../models/Usuario.js';

export const authService = {
  async login({ correo, contrasena }) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: correo,
      password: contrasena,
    });

    if (error) {
      if (error.message?.includes('security purposes') || error.message?.includes('after')) {
        throw Object.assign(new Error('Demasiados intentos. Espera unos segundos e intenta de nuevo.'), { status: 429 });
      }
      throw Object.assign(new Error('Correo o contraseña incorrectos.'), { status: 401 });
    }

    const rol = await UsuarioModel.obtenerRolPrincipal(data.user.id);

    const usuario = {
      id: data.user.id,
      correo: data.user.email,
      nombre: data.user.user_metadata?.nombre ?? null,
      rol,
    };

    return { usuario, token: data.session.access_token };
  },

  async registro({ nombre, correo, contrasena, usuario: nombreUsuario }) {
    if (nombreUsuario) {
      const usuarioExistente = await UsuarioModel.buscarPorUsuario(nombreUsuario);
      if (usuarioExistente) {
        throw Object.assign(new Error('El nombre de usuario ya está en uso.'), { status: 409 });
      }
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email: correo,
      password: contrasena,
      user_metadata: { nombre, usuario: nombreUsuario ?? null },
      email_confirm: true,
    });

    if (error) {
      if (error.message?.includes('already registered') || error.message?.includes('already been registered') || error.message?.includes('already exists')) {
        throw Object.assign(new Error('Ya existe un correo vinculado a otra cuenta.'), { status: 409 });
      }
      if (error.message?.includes('security purposes') || error.message?.includes('rate limit')) {
        throw Object.assign(new Error('Demasiados intentos. Espera unos minutos e intenta de nuevo.'), { status: 429 });
      }
      if (error.message?.includes('Password should be')) {
        throw Object.assign(new Error('La contraseña no cumple los requisitos de seguridad.'), { status: 400 });
      }
      throw Object.assign(new Error(`No se pudo crear la cuenta: ${error.message}`), { status: 400 });
    }

    // Crear perfil manualmente (el trigger puede no dispararse con admin.createUser)
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({ id: data.user.id, nombre, usuario: nombreUsuario ?? null });

    if (profileError) {
      console.error('Error creando perfil:', profileError.message);
    }

    // Asignar rol 'user' en profile_roles
    await supabase
      .from('profile_roles')
      .upsert({ profile_id: data.user.id, role: 'user' });

    const { data: loginData } = await supabase.auth.signInWithPassword({
      email: correo,
      password: contrasena,
    });

    const usuario = {
      id: data.user.id,
      correo: data.user.email,
      nombre,
      nombreUsuario: nombreUsuario ?? null,
      rol: 'usuario',
    };

    return { usuario, token: loginData?.session?.access_token ?? null };
  },

  async verificarToken(token) {
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      throw Object.assign(new Error('Token inválido o expirado.'), { status: 401 });
    }

    const rol = await UsuarioModel.obtenerRolPrincipal(data.user.id);

    return {
      id: data.user.id,
      correo: data.user.email,
      nombre: data.user.user_metadata?.nombre ?? null,
      rol,
    };
  },

  async crearAdmin({ nombre, correo, contrasena }) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: correo,
      password: contrasena,
      user_metadata: { nombre },
      email_confirm: true,
    });

    if (error) {
      throw Object.assign(new Error(error.message), { status: 400 });
    }

    await UsuarioModel.actualizarNombre(data.user.id, nombre);
    await UsuarioModel.asignarRol(data.user.id, 'application_admin');

    return {
      id: data.user.id,
      correo: data.user.email,
      nombre,
      rol: 'admin',
    };
  },
};
