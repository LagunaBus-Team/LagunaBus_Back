export function rutasSinProteccionEnDesarrollo(env = process.env) {
  return env.NODE_ENV === 'development' && env.RUTAS_SIN_PROTECCION === 'true';
}
