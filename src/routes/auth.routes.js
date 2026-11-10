import { Router } from 'express';
import { autenticacionController } from '../controllers/autenticacionController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { validar } from '../middlewares/validacion.js';
import { loginSchema, registroSchema } from '../validations/authValidation.js';

const router = Router();

router.post('/login',    validar(loginSchema),    autenticacionController.login);
router.post('/registro', validar(registroSchema), autenticacionController.registro);
router.get('/verificar', requerirAutenticacion,   autenticacionController.verificar);
router.post('/logout',   requerirAutenticacion,   autenticacionController.logout);

export default router;
