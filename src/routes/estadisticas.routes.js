import { Router } from 'express';
import { estadisticasController } from '../controllers/estadisticasController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { requerirSuperAdmin } from '../middlewares/requerirSuperAdmin.js';

const router = Router();

// Solo SuperAdmin puede ver estadísticas del sistema
router.use(requerirAutenticacion, requerirSuperAdmin);

router.get('/resumen',   estadisticasController.resumen);
router.get('/por-mes',   estadisticasController.porMes);
router.get('/usuarios',  estadisticasController.usuarios);
router.get('/reportes',  estadisticasController.reportes);
router.get('/rutas',     estadisticasController.rutas);
router.get('/exportar',  estadisticasController.exportar);

export default router;
