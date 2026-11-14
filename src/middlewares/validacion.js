export function validar(schema, propiedad = 'body') {
  return (req, res, next) => {
    const resultado = schema.safeParse(req[propiedad]);
    if (!resultado.success) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Datos inválidos.',
        errores: resultado.error.flatten().fieldErrors,
      });
    }
    req[propiedad] = resultado.data;
    next();
  };
}
