import { Router } from 'express';
import { rutasSinProteccionEnDesarrollo } from '../config/rutas.js';
import { rutasController } from '../controllers/rutasController.js';
import { routeStopsController } from '../controllers/routeStopsController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { validar } from '../middlewares/validacion.js';
import {
  actualizarRutaSchema,
  crearDesvioSchema,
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
router.post(
  '/:id/desvios',
  requerirAccesoRutas,
  validar(rutaIdSchema, 'params'),
  validar(crearDesvioSchema),
  rutasController.registrarDesvio
);
router.patch(
  '/:id',
  requerirAccesoRutas,
  validar(rutaIdSchema, 'params'),
  validar(actualizarRutaSchema),
  rutasController.actualizar
);
router.delete('/:id', requerirAccesoRutas, validar(rutaIdSchema, 'params'), rutasController.eliminar);

router.get('/:id/paradas',                     routeStopsController.listarParadasDeRuta);
router.post('/:id/paradas',    requerirAccesoRutas, routeStopsController.asignar);
router.put('/:id/paradas/orden', requerirAccesoRutas, routeStopsController.reordenar);
router.delete('/:id/paradas/:paradaId', requerirAccesoRutas, routeStopsController.quitar);

export default router;
