import { Router } from 'express';
import { rutasController } from '../controllers/rutasController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { validar } from '../middlewares/validacion.js';
import {
  actualizarRutaSchema,
  crearRutaSchema,
  rutaIdSchema,
} from '../validations/rutasValidation.js';

const router = Router();

router.get('/', rutasController.listar);
router.get('/:id', validar(rutaIdSchema, 'params'), rutasController.buscarPorId);
router.post('/', requerirAutenticacion, validar(crearRutaSchema), rutasController.crear);
router.patch(
  '/:id',
  requerirAutenticacion,
  validar(rutaIdSchema, 'params'),
  validar(actualizarRutaSchema),
  rutasController.actualizar
);
router.delete('/:id', requerirAutenticacion, validar(rutaIdSchema, 'params'), rutasController.eliminar);

export default router;
