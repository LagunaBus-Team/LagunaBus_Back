import { Router } from 'express';
import { autenticacionController } from '../controllers/autenticacionController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { subirFoto } from '../middlewares/subirfoto.js';
import { validar } from '../middlewares/validacion.js';
import {
  loginSchema,
  registroSchema,
  actualizarPerfilSchema,
  solicitarResetSchema,
  confirmarResetSchema,
  mfaVerificarSchema,
  mfaDesactivarSchema,
  mfaVerificarLoginSchema,
} from '../validations/authValidation.js';

const router = Router();

router.post('/login',    validar(loginSchema),    autenticacionController.login);
router.post('/registro', validar(registroSchema), autenticacionController.registro);
router.get('/verificar', requerirAutenticacion,   autenticacionController.verificar);
router.post('/logout',   requerirAutenticacion,   autenticacionController.logout);
router.patch('/perfil',  requerirAutenticacion, validar(actualizarPerfilSchema), autenticacionController.actualizarPerfil);
router.post('/perfil/foto', requerirAutenticacion, subirFoto, autenticacionController.actualizarFoto);

// Password reset
router.post('/reset/solicitar', validar(solicitarResetSchema), autenticacionController.solicitarReset);
router.post('/reset/confirmar', validar(confirmarResetSchema), autenticacionController.confirmarReset);

// MFA / TOTP
router.get('/mfa/factores',                 requerirAutenticacion, autenticacionController.mfaFactores);
router.post('/mfa/iniciar',                 requerirAutenticacion, autenticacionController.mfaIniciar);
router.post('/mfa/verificar-enrolamiento',  requerirAutenticacion, validar(mfaVerificarSchema), autenticacionController.mfaVerificarEnrolamiento);
router.delete('/mfa/desactivar',            requerirAutenticacion, validar(mfaDesactivarSchema), autenticacionController.mfaDesactivar);
router.post('/mfa/verificar-login',         validar(mfaVerificarLoginSchema), autenticacionController.mfaVerificarLogin);

export default router;
