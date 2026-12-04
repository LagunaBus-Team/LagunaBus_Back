import { authService } from '../services/authService.js';
import { UsuarioModel } from '../models/Usuario.js';
import { eliminarFoto } from '../middlewares/subirfoto.js';
import { ok, creado, error } from '../utils/respuestas.js';

export const autenticacionController = {
  async login(req, res, next) {
    try {
      const resultado = await authService.login(req.body);
      ok(res, resultado);
    } catch (error) { next(error); }
  },

  async registro(req, res, next) {
    try {
      const resultado = await authService.registro(req.body);
      creado(res, resultado);
    } catch (error) { next(error); }
  },

  async verificar(req, res) {
    ok(res, { usuario: req.usuario });
  },

  async logout(_req, res) {
    ok(res, { mensaje: 'Sesión cerrada.' });
  },

  async actualizarPerfil(req, res, next) {
    try {
      const nombreUsuario = req.body.usuario;
      const usuarioExistente = await UsuarioModel.buscarPorUsuario(nombreUsuario);

      if (usuarioExistente && usuarioExistente.id !== req.usuario.id) {
        return error(res, 'El nombre de usuario ya está en uso.', 409);
      }

      let perfil;
      try {
        perfil = await UsuarioModel.actualizarPerfil(req.usuario.id, { usuario: nombreUsuario });
      } catch (err) {
        if (err.code === '23505') {
          return error(res, 'El nombre de usuario ya está en uso.', 409);
        }
        throw err;
      }

      return ok(res, {
        usuario: {
          ...req.usuario,
          nombre: perfil.nombre,
          nombreUsuario: perfil.usuario,
        },
      });
    } catch (err) { next(err); }
  },

  async actualizarFoto(req, res, next) {
    if (!req.file) return error(res, 'Selecciona una imagen para subir.', 400);

    const ruta = `/uploads/avatares/${req.file.filename}`;
    try {
      await authService.actualizarFoto(req.usuario.id, ruta);
      await eliminarFoto(req.usuario.foto);
      return ok(res, { usuario: { ...req.usuario, foto: ruta } });
    } catch (err) {
      await eliminarFoto(ruta);
      next(err);
    }
  },

  // --- Password reset ---

  async solicitarReset(req, res, next) {
    try {
      await authService.solicitarReset(req.body.correo);
      ok(res, { mensaje: 'Si el correo está registrado recibirás un enlace de recuperación.' });
    } catch (err) { next(err); }
  },

  async confirmarReset(req, res, next) {
    try {
      await authService.confirmarReset(req.body.nuevaContrasena, req.body.accessToken);
      ok(res, { mensaje: 'Contraseña actualizada correctamente.' });
    } catch (err) { next(err); }
  },

  // --- MFA / TOTP ---

  async mfaIniciar(req, res, next) {
    try {
      const accessToken = req.headers.authorization.slice(7);
      const resultado = await authService.mfaIniciarEnrolamiento(accessToken);
      ok(res, resultado);
    } catch (err) { next(err); }
  },

  async mfaVerificarEnrolamiento(req, res, next) {
    try {
      const accessToken = req.headers.authorization.slice(7);
      const { factorId, codigo } = req.body;
      const resultado = await authService.mfaVerificarEnrolamiento(accessToken, factorId, codigo);
      ok(res, resultado);
    } catch (err) { next(err); }
  },

  async mfaDesactivar(req, res, next) {
    try {
      const accessToken = req.headers.authorization.slice(7);
      const { factorId } = req.body;
      await authService.mfaDesactivar(accessToken, factorId);
      ok(res, { mensaje: 'MFA desactivado correctamente.' });
    } catch (err) { next(err); }
  },

  async mfaFactores(req, res, next) {
    try {
      const accessToken = req.headers.authorization.slice(7);
      const factores = await authService.mfaObtenerFactores(accessToken);
      ok(res, { factores });
    } catch (err) { next(err); }
  },

  async mfaVerificarLogin(req, res, next) {
    try {
      const { factorId, codigo, accessToken } = req.body;
      const resultado = await authService.mfaVerificarLogin(accessToken, factorId, codigo);
      ok(res, resultado);
    } catch (err) { next(err); }
  },
};
