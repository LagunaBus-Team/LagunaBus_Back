import { Router } from 'express';
import { estadisticasAdminController } from '../controllers/estadisticasAdminController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { requerirRol } from '../middlewares/autorizacion.js';

const router = Router();

// Solo route_admin (ni superadmin, ni usuario normal)
router.use(requerirAutenticacion, requerirRol('admin'));

router.get('/resumen', estadisticasAdminController.resumen);
router.get('/serie',   estadisticasAdminController.serie);
router.get('/exportar', estadisticasAdminController.exportar);

export default router;
