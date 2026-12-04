import { z } from 'zod';

export const crearResenaSchema = z.object({
  ruta_id: z.string().uuid('El identificador de ruta debe ser un UUID válido.'),
  calificacion: z.coerce.number().int().min(1, 'La calificación mínima es 1 estrella.').max(5, 'La calificación máxima es 5 estrellas.'),
  comentario: z.string().trim().min(3, 'El comentario debe tener al menos 3 caracteres.').max(500, 'El comentario no debe pasar de 500 caracteres.'),
}).strict();

export const listarResenasQuerySchema = z.object({
  ruta_id: z.string().uuid('El identificador de ruta debe ser un UUID válido.').optional(),
  pagina: z.coerce.number().int().min(1).optional(),
  por_pagina: z.coerce.number().int().min(1).max(100).optional(),
}).strict();

export const resenaIdSchema = z.object({
  id: z.string().uuid('El identificador de la reseña debe ser un UUID válido.'),
}).strict();
