import { Router } from 'express';
import { reportesController } from '../controllers/reportesController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { validar } from '../middlewares/validacion.js';
import { crearReporteSchema } from '../validations/reportesValidation.js';

const router = Router();

router.post('/', requerirAutenticacion, validar(crearReporteSchema), reportesController.crear);

export default router;
