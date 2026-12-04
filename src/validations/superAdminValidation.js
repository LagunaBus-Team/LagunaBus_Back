import { z } from 'zod';

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/;
const uuid = z.string().uuid('El identificador debe ser un UUID válido.');

export const usuarioSuperAdminParamsSchema = z.object({
  id: uuid,
}).strict();

export const crearUsuarioSuperAdminSchema = z.object({
  nombre: z.string().min(2).max(100).trim(),
  correo: z.string().email().trim().toLowerCase(),
  usuario: z.string().trim().min(3).max(50).optional(),
  contrasena: z.string().regex(passwordRegex, 'La contraseña debe tener mínimo 8 caracteres, mayúscula, minúscula, número y carácter especial.'),
  rol: z.enum(['user', 'route_admin']).default('user'),
}).strict();

export const actualizarUsuarioSuperAdminSchema = z.object({
  nombre: z.string().min(2).max(100).trim().optional(),
  usuario: z.string().trim().min(3).max(50).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'Indica al menos un campo para actualizar.',
});

export const estadoCuentaSuperAdminSchema = z.object({
  estado_cuenta: z.enum(['active', 'deactivated']),
}).strict();
