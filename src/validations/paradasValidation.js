import { z } from 'zod';

const baseParada = z.object({
  nombre:      z.string().min(2, 'El nombre debe tener al menos 2 caracteres.').max(200).trim(),
  latitud:     z.number().min(-90,  'La latitud debe estar entre -90 y 90.').max(90,   'La latitud debe estar entre -90 y 90.').optional().nullable(),
  longitud:    z.number().min(-180, 'La longitud debe estar entre -180 y 180.').max(180, 'La longitud debe estar entre -180 y 180.').optional().nullable(),
  descripcion: z.string().max(500).trim().optional().nullable(),
  estado_dato: z.enum(['demo', 'estimado', 'verificado']).default('demo'),
  fuente_dato: z.string().max(200).trim().optional().nullable(),
});

function validarCoordenadas(d) {
  return (d.latitud == null) === (d.longitud == null);
}

const mensajeCoordenadas = {
  message: 'Latitud y longitud deben proporcionarse juntas o no proporcionarse.',
  path: ['latitud'],
};

export const paradaSchema       = baseParada.refine(validarCoordenadas, mensajeCoordenadas);
export const paradaUpdateSchema = baseParada.partial().refine(validarCoordenadas, mensajeCoordenadas);
