import { Router } from 'express';
import { autenticacionController } from '../controllers/autenticacionController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { subirFoto } from '../middlewares/subirfoto.js';
import { validar } from '../middlewares/validacion.js';
import { loginSchema, registroSchema, actualizarPerfilSchema } from '../validations/authValidation.js';

const router = Router();

router.post('/login',    validar(loginSchema),    autenticacionController.login);
router.post('/registro', validar(registroSchema), autenticacionController.registro);
router.get('/verificar', requerirAutenticacion,   autenticacionController.verificar);
router.post('/logout',   requerirAutenticacion,   autenticacionController.logout);
router.patch('/perfil',  requerirAutenticacion, validar(actualizarPerfilSchema), autenticacionController.actualizarPerfil);
router.post('/perfil/foto', requerirAutenticacion, subirFoto, autenticacionController.actualizarFoto);

export default router;
