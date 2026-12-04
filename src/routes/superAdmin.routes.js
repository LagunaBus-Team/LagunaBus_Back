import { Router } from 'express';
import { superAdminController } from '../controllers/superAdminController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { requerirSuperAdmin } from '../middlewares/requerirSuperAdmin.js';
import { validar } from '../middlewares/validacion.js';
import {
  actualizarUsuarioSuperAdminSchema,
  crearUsuarioSuperAdminSchema,
  estadoCuentaSuperAdminSchema,
  usuarioSuperAdminParamsSchema,
} from '../validations/superAdminValidation.js';

const router = Router();

router.use(requerirAutenticacion, requerirSuperAdmin);
router.get('/usuarios', superAdminController.listar);
router.post('/usuarios', validar(crearUsuarioSuperAdminSchema), superAdminController.crear);
router.patch(
  '/usuarios/:id',
  validar(usuarioSuperAdminParamsSchema, 'params'),
  validar(actualizarUsuarioSuperAdminSchema),
  superAdminController.actualizar,
);
router.patch(
  '/usuarios/:id/estado',
  validar(usuarioSuperAdminParamsSchema, 'params'),
  validar(estadoCuentaSuperAdminSchema),
  superAdminController.cambiarEstado,
);
router.delete(
  '/usuarios/:id',
  validar(usuarioSuperAdminParamsSchema, 'params'),
  superAdminController.eliminar,
);

export default router;
