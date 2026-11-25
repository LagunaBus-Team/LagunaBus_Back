import { z } from 'zod';

const estadosAlerta = ['pendiente', 'en_revision', 'confirmada', 'descartada', 'resuelta'];

export const alertaIdSchema = z.object({
  id: z.string().uuid('El identificador de alerta debe ser un UUID válido.'),
});

export const listarAlertasQuerySchema = z.object({
  estado: z.enum(estadosAlerta).optional(),
  ruta_id: z.string().uuid('El identificador de ruta debe ser un UUID válido.').optional(),
}).strict();

export const actualizarEstadoAlertaSchema = z.object({
  estado: z.enum(estadosAlerta),
}).strict();