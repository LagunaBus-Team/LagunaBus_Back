export function ok(res, data, status = 200) {
  return res.status(status).json({ ok: true, data });
}

export function creado(res, data) {
  return ok(res, data, 201);
}

export function error(res, mensaje, status = 400) {
  return res.status(status).json({ ok: false, mensaje });
}

export function noAutorizado(res, mensaje = 'No autenticado.') {
  return error(res, mensaje, 401);
}

export function prohibido(res, mensaje = 'No tienes permisos para esta acción.') {
  return error(res, mensaje, 403);
}

export function noEncontrado(res, mensaje = 'Recurso no encontrado.') {
  return error(res, mensaje, 404);
}

export function errorInterno(res, mensaje = 'Error interno del servidor.') {
  return error(res, mensaje, 500);
}
