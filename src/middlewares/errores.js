import logger from '../utils/logger.js';

export function manejarErrores(err, _req, res, _next) {
  logger.error(err.message, err.stack);

  const status = err.status ?? err.statusCode ?? 500;
  const mensaje = status < 500 ? err.message : 'Error interno del servidor.';

  const respuesta = { ok: false, mensaje };
  if (process.env.NODE_ENV !== 'production') {
    respuesta.stack = err.stack;
  }

  res.status(status).json(respuesta);
}

export function rutaNoEncontrada(_req, res) {
  res.status(404).json({ ok: false, mensaje: 'Ruta no encontrada.' });
}
