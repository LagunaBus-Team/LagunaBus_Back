import { Router } from 'express';
import { paradasController } from '../controllers/paradasController.js';
import { routeStopsController } from '../controllers/routeStopsController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { requerirRol } from '../middlewares/autorizacion.js';
import { validar } from '../middlewares/validacion.js';
import { paradaSchema, paradaUpdateSchema } from '../validations/paradasValidation.js';

const router = Router();
const soloAdmin = [requerirAutenticacion, requerirRol('admin')];

router.get('/',                  paradasController.listar);
router.get('/:id',               paradasController.obtener);
router.get('/:id/rutas',         routeStopsController.listarRutasDeParada);
router.post('/',                 ...soloAdmin, validar(paradaSchema),      paradasController.crear);
router.put('/:id',               ...soloAdmin, validar(paradaUpdateSchema), paradasController.actualizar);
router.patch('/:id/desactivar',  ...soloAdmin,                              paradasController.desactivar);
router.patch('/:id/activar',     ...soloAdmin,                              paradasController.activar);
router.delete('/:id',            ...soloAdmin,                              paradasController.eliminar);

export default router;
