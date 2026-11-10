import { noAutorizado, prohibido } from '../utils/respuestas.js';

export function requerirRol(rolesPermitidos) {
  const roles = Array.isArray(rolesPermitidos) ? rolesPermitidos : [rolesPermitidos];

  return (req, res, next) => {
    if (!req.usuario) return noAutorizado(res);
    if (!roles.includes(req.usuario.rol)) return prohibido(res);
    next();
  };
}
