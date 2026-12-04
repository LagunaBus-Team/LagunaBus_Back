import { UsuarioModel } from '../models/Usuario.js';
import { noAutorizado, prohibido } from '../utils/respuestas.js';

export async function requerirSuperAdmin(req, res, next) {
  if (!req.usuario) return noAutorizado(res);

  try {
    if (!await UsuarioModel.tieneRol(req.usuario.id, 'application_admin')) {
      return prohibido(res);
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
