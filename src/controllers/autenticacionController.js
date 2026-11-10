import { authService } from '../services/authService.js';
import { ok, creado } from '../utils/respuestas.js';

export const autenticacionController = {
  async login(req, res, next) {
    try {
      const resultado = await authService.login(req.body);
      ok(res, resultado);
    } catch (error) {
      next(error);
    }
  },

  async registro(req, res, next) {
    try {
      const resultado = await authService.registro(req.body);
      creado(res, resultado);
    } catch (error) {
      next(error);
    }
  },

  async verificar(req, res) {
    ok(res, { usuario: req.usuario });
  },

  async logout(_req, res) {
    ok(res, { mensaje: 'Sesión cerrada.' });
  },
};
