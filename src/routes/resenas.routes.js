import { Router } from 'express';
import { resenasController } from '../controllers/resenasController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { requerirRol } from '../middlewares/autorizacion.js';
import { validar } from '../middlewares/validacion.js';
import {
  crearResenaSchema,
  listarResenasQuerySchema,
  resenaIdSchema,
} from '../validations/resenasValidation.js';

const router = Router();

function validarConsultaResenas(req, res, next) {
  const resultado = listarResenasQuerySchema.safeParse(req.query);
  if (!resultado.success) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Datos inválidos.',
      errores: resultado.error.flatten().fieldErrors,
    });
  }
  req.resenasQuery = resultado.data;
  return next();
}

// Pública: permite ver reseñas de una ruta (o todas) sin sesión
router.get(
  '/',
  validarConsultaResenas,
  resenasController.listar,
);

// Crea o actualiza la reseña del usuario para una ruta
router.post(
  '/',
  requerirAutenticacion,
  validar(crearResenaSchema),
  resenasController.crear,
);

// Elimina una reseña — solo administradores
router.delete(
  '/:id',
  requerirAutenticacion,
  requerirRol('route_admin', 'application_admin'),
  validar(resenaIdSchema, 'params'),
  resenasController.eliminar,
);

export default router;
