import { z } from 'zod';

const coordenadaSchema = z.object({
  latitud: z.number().min(-90).max(90).nullable().optional(),
  longitud: z.number().min(-180).max(180).nullable().optional(),
});

export const crearReporteSchema = z.object({
  ruta_id: z.string().uuid('El identificador de ruta debe ser un UUID válido.').nullable().optional(),
  parada_id: z.string().uuid('El identificador de parada debe ser un UUID válido.').nullable().optional(),
  tipo: z.enum(['bloqueo', 'choque', 'desvio', 'lentitud']),
  latitud: z.number().min(-90).max(90).nullable().optional(),
  longitud: z.number().min(-180).max(180).nullable().optional(),
  descripcion: z.string().trim().max(2000).nullable().optional(),
}).strict()
  .superRefine((datos, ctx) => {
    if (!datos.ruta_id && !datos.parada_id) {
      ctx.addIssue({
        code: 'custom',
        message: 'Indica al menos una ruta o una parada.',
        path: ['ruta_id'],
      });
    }

    const tieneLatitud = datos.latitud != null;
    const tieneLongitud = datos.longitud != null;
    if (tieneLatitud !== tieneLongitud) {
      ctx.addIssue({
        code: 'custom',
        message: 'Latitud y longitud deben proporcionarse juntas.',
        path: ['latitud'],
      });
    }
  });
