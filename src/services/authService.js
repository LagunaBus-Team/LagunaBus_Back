import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '../config/database.js';
import { UsuarioModel } from '../models/Usuario.js';
import { extensionesAvatar } from '../utils/avatares.js';

const BUCKET_AVATARES = 'Fotos';

// Builds a Supabase client authenticated as the user (required for MFA and user-scoped calls)
function clienteUsuario(accessToken) {
  return createClient(
    process.env.SUPABASE_URL ?? 'http://localhost',
    process.env.SUPABASE_ANON_KEY ?? 'placeholder',
    {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

// URL del frontend en producción (Vercel); en local la define .env
const FRONTEND_PRODUCCION = 'https://lagunabus-front.vercel.app';

function crearUsuarioAutenticado(authUser, perfil, rol) {
  return {
    id: authUser.id,
    correo: authUser.email,
    nombre: perfil?.nombre ?? authUser.user_metadata?.nombre ?? null,
    nombreUsuario: perfil?.usuario ?? authUser.user_metadata?.usuario ?? null,
    foto: authUser.user_metadata?.foto ?? null,
    roles: perfil?.roles ?? [],
    rol,
  };
}

function esRutaAvatarPropia(ruta, id) {
  if (typeof ruta !== 'string' || !ruta.startsWith(`${id}/`)) return false;
  return /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.(jpg|png|webp)$/i
    .test(ruta.slice(id.length + 1));
}

async function limpiarAvatarSubido(storage, ruta, errorOriginal) {
  try {
    const { error } = await storage.remove([ruta]);
    if (error) throw error;
  } catch (errorLimpieza) {
    throw new AggregateError(
      [errorOriginal, errorLimpieza],
      'No se pudo actualizar el perfil ni limpiar el avatar recién subido.',
    );
  }
  throw errorOriginal;
}

function requerirCuentaActiva(perfil) {
  if (!perfil || perfil.estado_cuenta !== 'active') {
    throw Object.assign(new Error('La cuenta está desactivada o no disponible.'), { status: 403 });
  }
}

async function limpiarCuentaAuth(id, errorOriginal) {
  const { error: errorLimpieza } = await supabase.auth.admin.deleteUser(id);
  if (errorLimpieza) {
    throw new AggregateError(
      [errorOriginal, errorLimpieza],
      'Falló el registro y no se pudo eliminar la cuenta parcial de Supabase Auth.',
    );
  }
  throw errorOriginal;
}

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

    // Check for an active TOTP factor — if present, return a partial session for MFA verification
    const factorActivo = data.user.factors?.find(
      (f) => f.factor_type === 'totp' && f.status === 'verified',
    );
    if (factorActivo) {
      return {
        requiereMfa: true,
        factorId: factorActivo.id,
        accessToken: data.session.access_token,
      };
    }

    const perfil = await UsuarioModel.buscarPorId(data.user.id);
    requerirCuentaActiva(perfil);
    const rol = await UsuarioModel.obtenerRolPrincipal(data.user.id);
    const usuario = crearUsuarioAutenticado(data.user, perfil, rol);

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

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({ id: data.user.id, nombre, usuario: nombreUsuario ?? null });

    if (profileError) await limpiarCuentaAuth(data.user.id, profileError);

    const { error: roleError } = await supabase
      .from('profile_roles')
      .upsert({ profile_id: data.user.id, role: 'user' });
    if (roleError) await limpiarCuentaAuth(data.user.id, roleError);

    const { data: loginData } = await supabase.auth.signInWithPassword({
      email: correo,
      password: contrasena,
    });

    const usuario = {
      id: data.user.id,
      correo: data.user.email,
      nombre,
      nombreUsuario: nombreUsuario ?? null,
      foto: null,
      roles: ['user'],
      rol: 'usuario',
    };

    return { usuario, token: loginData?.session?.access_token ?? null };
  },

  async actualizarFoto(id, archivo) {
    const extension = extensionesAvatar[archivo?.mimetype];
    if (!extension || !Buffer.isBuffer(archivo?.buffer)) {
      throw new Error('El archivo de avatar no tiene un formato válido.');
    }

    const { data: actual, error: errorConsulta } = await supabase.auth.admin.getUserById(id);
    if (errorConsulta || !actual?.user) throw errorConsulta ?? new Error('No se pudo consultar el usuario.');

    const storage = supabase.storage.from(BUCKET_AVATARES);
    const ruta = `${id}/${randomUUID()}${extension}`;
    const { error: errorSubida } = await storage.upload(ruta, archivo.buffer, {
      cacheControl: '3600',
      contentType: archivo.mimetype,
      upsert: false,
    });
    if (errorSubida) throw errorSubida;

    let foto;
    try {
      foto = storage.getPublicUrl(ruta).data?.publicUrl;
      if (typeof foto !== 'string' || !foto) {
        throw new Error('Supabase no devolvió la URL pública del avatar.');
      }

      const { error: errorActualizacion } = await supabase.auth.admin.updateUserById(id, {
        user_metadata: {
          ...actual.user.user_metadata,
          foto,
          fotoStoragePath: ruta,
        },
      });
      if (errorActualizacion) throw errorActualizacion;
    } catch (errorOriginal) {
      await limpiarAvatarSubido(storage, ruta, errorOriginal);
    }

    const rutaAnterior = actual.user.user_metadata?.fotoStoragePath;
    if (esRutaAvatarPropia(rutaAnterior, id)) {
      const { error: errorEliminacion } = await storage.remove([rutaAnterior]);
      if (errorEliminacion) {
        console.error('No se pudo eliminar el avatar anterior de Supabase Storage:', errorEliminacion.message);
      }
    }

    return foto;
  },

  async verificarToken(token) {
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      throw Object.assign(new Error('Token inválido o expirado.'), { status: 401 });
    }

    const perfil = await UsuarioModel.buscarPorId(data.user.id);
    requerirCuentaActiva(perfil);
    const rol = await UsuarioModel.obtenerRolPrincipal(data.user.id);

    return crearUsuarioAutenticado(data.user, perfil, rol);
  },

  // --- Password reset ---

  async solicitarReset(correo) {
    const frontendUrl = process.env.FRONTEND_URL ?? FRONTEND_PRODUCCION;
    const { error } = await supabase.auth.resetPasswordForEmail(correo, {
      redirectTo: `${frontendUrl}/nueva-contrasena`,
    });
    // Don't expose whether the email exists — prevents enumeration
    if (error && !error.message?.toLowerCase().includes('user not found')) {
      throw Object.assign(new Error('No se pudo enviar el correo de recuperación.'), { status: 500 });
    }
  },

  async confirmarReset(nuevaContrasena, accessToken) {
    // Validate the token and get the user identity
    const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError || !userData?.user) {
      throw Object.assign(new Error('Token de recuperación inválido o expirado.'), { status: 401 });
    }

    const { error } = await supabase.auth.admin.updateUserById(userData.user.id, {
      password: nuevaContrasena,
    });
    if (error) {
      if (error.message?.includes('Password should be')) {
        throw Object.assign(new Error('La contraseña no cumple los requisitos de seguridad.'), { status: 400 });
      }
      throw Object.assign(new Error('No se pudo actualizar la contraseña.'), { status: 500 });
    }
  },

  // --- MFA / TOTP ---

  async mfaIniciarEnrolamiento(accessToken) {
    const cliente = clienteUsuario(accessToken);
    const { data, error } = await cliente.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'LagunaBus',
    });
    if (error) throw Object.assign(new Error(error.message), { status: 400 });
    return {
      id: data.id,
      totp: {
        qr_code: data.totp.qr_code,
        secret: data.totp.secret,
        uri: data.totp.uri,
      },
    };
  },

  async mfaVerificarEnrolamiento(accessToken, factorId, codigo) {
    const cliente = clienteUsuario(accessToken);
    const { data: challengeData, error: challengeError } = await cliente.auth.mfa.challenge({ factorId });
    if (challengeError) throw Object.assign(new Error(challengeError.message), { status: 400 });

    const { data, error } = await cliente.auth.mfa.verify({
      factorId,
      challengeId: challengeData.id,
      code: codigo,
    });
    if (error) throw Object.assign(new Error('Código inválido.'), { status: 400 });
    return data;
  },

  async mfaDesactivar(accessToken, factorId) {
    const cliente = clienteUsuario(accessToken);
    const { error } = await cliente.auth.mfa.unenroll({ factorId });
    if (error) throw Object.assign(new Error(error.message), { status: 400 });
  },

  async mfaObtenerFactores(accessToken) {
    const cliente = clienteUsuario(accessToken);
    const { data, error } = await cliente.auth.mfa.listFactors();
    if (error) throw Object.assign(new Error(error.message), { status: 400 });
    // listFactors returns { all, phone, totp, ... } — return the flat factor list
    return data?.all ?? [];
  },

  async mfaVerificarLogin(accessToken, factorId, codigo) {
    const cliente = clienteUsuario(accessToken);
    const { data: challengeData, error: challengeError } = await cliente.auth.mfa.challenge({ factorId });
    if (challengeError) throw Object.assign(new Error(challengeError.message), { status: 400 });

    const { data, error } = await cliente.auth.mfa.verify({
      factorId,
      challengeId: challengeData.id,
      code: codigo,
    });
    if (error) throw Object.assign(new Error('Código MFA inválido.'), { status: 401 });

    // After MFA, get the full user and build the session
    const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError || !userData?.user) {
      throw Object.assign(new Error('No se pudo obtener el usuario tras verificar MFA.'), { status: 500 });
    }

    const perfil = await UsuarioModel.buscarPorId(userData.user.id);
    requerirCuentaActiva(perfil);
    const rol = await UsuarioModel.obtenerRolPrincipal(userData.user.id);
    const usuario = crearUsuarioAutenticado(userData.user, perfil, rol);

    // The verify call returns a new session; use its access_token if available
    const token = data?.access_token ?? accessToken;
    return { usuario, token };
  },

};
