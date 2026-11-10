import { authService } from '../services/authService.js';
import { noAutorizado } from '../utils/respuestas.js';

export async function requerirAutenticacion(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return noAutorizado(res, 'Token requerido.');
  }

  const token = authHeader.slice(7);

  try {
    req.usuario = await authService.verificarToken(token);
    next();
  } catch {
    return noAutorizado(res, 'Token inválido o expirado.');
  }
}
