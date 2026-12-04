import { z } from 'zod';

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/;

export const loginSchema = z.object({
  correo: z.string().email('Correo inválido.').trim().toLowerCase(),
  contrasena: z.string().min(1, 'La contraseña es requerida.'),
});

export const registroSchema = z.object({
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres.').trim(),
  correo: z.string().email('Correo inválido.').trim().toLowerCase(),
  usuario: z.string().trim().min(3, 'El usuario debe tener al menos 3 caracteres.').max(50, 'El usuario no puede tener más de 50 caracteres.').optional(),
  contrasena: z.string().regex(passwordRegex, 'La contraseña debe tener mínimo 8 caracteres, mayúscula, minúscula, número y carácter especial.'),
});

export const actualizarPerfilSchema = z.object({
  usuario: z.string().trim().min(3, 'El usuario debe tener al menos 3 caracteres.').max(50, 'El usuario no puede tener más de 50 caracteres.'),
}).strict();

export const crearAdminSchema = z.object({
  nombre: z.string().min(2).trim(),
  correo: z.string().email().trim().toLowerCase(),
  contrasena: z.string().regex(passwordRegex),
});

export const solicitarResetSchema = z.object({
  correo: z.string().email('Correo inválido.').trim().toLowerCase(),
});

export const confirmarResetSchema = z.object({
  nuevaContrasena: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.'),
  accessToken: z.string().min(1, 'El token de acceso es requerido.'),
});

export const mfaVerificarSchema = z.object({
  factorId: z.string().min(1, 'El ID del factor es requerido.'),
  codigo: z.string().length(6, 'El código debe tener 6 dígitos.'),
});

export const mfaDesactivarSchema = z.object({
  factorId: z.string().min(1, 'El ID del factor es requerido.'),
});

export const mfaVerificarLoginSchema = z.object({
  factorId: z.string().min(1, 'El ID del factor es requerido.'),
  codigo: z.string().length(6, 'El código debe tener 6 dígitos.'),
  accessToken: z.string().min(1, 'El token de acceso es requerido.'),
});
