-- 04-reviews-rutas.sql
-- Migra la tabla reviews de "por unidad" a "por ruta":
-- una reseña por usuario y ruta, con calificación 1-5 y comentario.
-- Ejecutar desde Supabase SQL Editor. La tabla anterior no tenía módulo,
-- por lo que se puede recrear sin pérdida de datos.
BEGIN;

DROP TABLE IF EXISTS public.reviews;

CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ruta_id UUID NOT NULL REFERENCES public.routes (id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  calificacion INTEGER NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
  comentario TEXT NOT NULL CHECK (length(btrim(comentario)) > 0),
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMPTZ,
  UNIQUE (ruta_id, usuario_id)
);

CREATE INDEX reviews_ruta_id_idx ON public.reviews (ruta_id);
CREATE INDEX reviews_usuario_id_idx ON public.reviews (usuario_id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

COMMIT;
