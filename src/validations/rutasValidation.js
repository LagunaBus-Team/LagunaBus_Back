import { z } from 'zod';

const horaSchema = z.string().regex(
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?$/,
  'La hora debe usar el formato HH:mm o HH:mm:ss.'
);

const puntoSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const lineaSchema = z.object({
  type: z.literal('LineString'),
  coordinates: z.array(puntoSchema).min(2),
}).strict();

const camposRuta = {
  numero: z.string().trim().min(1).max(20).nullable().optional(),
  nombre: z.string().trim().min(1).max(200),
  descripcion: z.string().nullable().optional(),
  tarifa: z.number().min(0).max(999999.99).nullable().optional(),
  horario_inicio: horaSchema.nullable().optional(),
  horario_fin: horaSchema.nullable().optional(),
  frecuencia_minutos: z.number().int().positive().max(2147483647).nullable().optional(),
  color_hex: z.string().regex(/^#[\da-fA-F]{6}$/).nullable().optional(),
  activo: z.boolean().optional(),
  estado_dato: z.enum(['demo', 'estimado', 'verificado']).optional(),
  fuente_dato: z.string().nullable().optional(),
  verificado_en: z.iso.datetime({ offset: true }).nullable().optional(),
  geometria_original: lineaSchema.nullable().optional(),
  geometria_actual: lineaSchema.nullable().optional(),
  texto_frente_1: z.string().max(200).nullable().optional(),
  texto_frente_2: z.string().max(200).nullable().optional(),
  texto_lado_izq: z.string().max(200).nullable().optional(),
  texto_lado_der: z.string().max(200).nullable().optional(),
};

export const rutaIdSchema = z.object({
  id: z.string().uuid('El identificador de ruta debe ser un UUID válido.'),
});

export const listarRutasQuerySchema = z.object({
  activo: z.enum(['true', 'false']).optional(),
}).strict();

export const crearRutaSchema = z.object(camposRuta)
  .strict()
  .refine(
    (ruta) => ruta.estado_dato !== 'verificado' || Boolean(ruta.verificado_en),
    { message: 'Una ruta verificada requiere la fecha de verificación.', path: ['verificado_en'] }
  );

export const actualizarRutaSchema = z.object(camposRuta)
  .partial()
  .strict()
  .refine((ruta) => Object.keys(ruta).length > 0, {
    message: 'Indica al menos un campo para actualizar.',
  });

export const crearDesvioSchema = z.object({
  motivo: z.string().trim().min(1).max(2000),
  geometria_nueva: lineaSchema,
  fecha_inicio: z.iso.datetime({ offset: true }),
  fecha_fin: z.iso.datetime({ offset: true }),
}).strict().refine(
  (desvio) => new Date(desvio.fecha_inicio) < new Date(desvio.fecha_fin),
  { message: 'La fecha de fin debe ser posterior a la fecha de inicio.', path: ['fecha_fin'] }
);
