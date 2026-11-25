import { Router } from 'express';
import { alertasController } from '../controllers/alertasController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { requerirRol } from '../middlewares/autorizacion.js';
import { validar } from '../middlewares/validacion.js';
import {
  alertaIdSchema,
  actualizarEstadoAlertaSchema,
  listarAlertasQuerySchema,
} from '../validations/alertasValidation.js';

const router = Router();
const soloAdmin = [requerirAutenticacion, requerirRol('admin')];

function validarConsultaAlertas(req, res, next) {
  const resultado = listarAlertasQuerySchema.safeParse(req.query);
  if (!resultado.success) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Datos inválidos.',
      errores: resultado.error.flatten().fieldErrors,
    });
  }
  req.alertasQuery = resultado.data;
  return next();
}

router.get('/', ...soloAdmin, validarConsultaAlertas, alertasController.listar);
router.patch(
  '/:id/estado',
  ...soloAdmin,
  validar(alertaIdSchema, 'params'),
  validar(actualizarEstadoAlertaSchema),
  alertasController.actualizarEstado
);

export default router;