import { Router } from 'express';
import { rutasSinProteccionEnDesarrollo } from '../config/rutas.js';
import { rutasController } from '../controllers/rutasController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { validar } from '../middlewares/validacion.js';
import {
  actualizarRutaSchema,
  crearRutaSchema,
  listarRutasQuerySchema,
  rutaIdSchema,
} from '../validations/rutasValidation.js';

const router = Router();

function requerirAccesoRutas(req, res, next) {
  if (rutasSinProteccionEnDesarrollo()) return next();
  return requerirAutenticacion(req, res, next);
}

function validarConsultaRutas(req, res, next) {
  const resultado = listarRutasQuerySchema.safeParse(req.query);
  if (!resultado.success) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Datos inválidos.',
      errores: resultado.error.flatten().fieldErrors,
    });
  }
  req.rutasQuery = resultado.data;
  return next();
}

router.get('/', validarConsultaRutas, rutasController.listar);
router.get('/:id', validar(rutaIdSchema, 'params'), rutasController.buscarPorId);
router.post('/', requerirAccesoRutas, validar(crearRutaSchema), rutasController.crear);
router.patch(
  '/:id',
  requerirAccesoRutas,
  validar(rutaIdSchema, 'params'),
  validar(actualizarRutaSchema),
  rutasController.actualizar
);
router.delete('/:id', requerirAccesoRutas, validar(rutaIdSchema, 'params'), rutasController.eliminar);

export default router;
