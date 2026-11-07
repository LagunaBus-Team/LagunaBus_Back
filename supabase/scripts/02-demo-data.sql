-- Fixtures ficticios para validar relaciones y restricciones. No representan
-- rutas, paradas, tarifas, contactos ni opiniones reales. Ejecutar despues
-- de 01-schema.sql desde Supabase SQL Editor.

BEGIN;

INSERT INTO public.routes (
  id,
  nombre,
  descripcion,
  color_hex,
  estado_dato,
  fuente_dato
)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'DEMO - Ruta de prueba CM-26',
  'Registro ficticio para validar el esquema.',
  '#555555',
  'demo',
  'Fixture ficticio incluido en el repositorio.'
)
ON CONFLICT (id) DO UPDATE
SET nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    color_hex = EXCLUDED.color_hex,
    estado_dato = EXCLUDED.estado_dato,
    fuente_dato = EXCLUDED.fuente_dato;

INSERT INTO public.stops (
  id,
  nombre,
  descripcion,
  estado_dato,
  fuente_dato
)
VALUES
  (
    '00000000-0000-4000-8000-000000000002',
    'DEMO - Parada de prueba A',
    'Fixture sin coordenadas reales.',
    'demo',
    'Fixture ficticio incluido en el repositorio.'
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    'DEMO - Parada de prueba B',
    'Fixture sin coordenadas reales.',
    'demo',
    'Fixture ficticio incluido en el repositorio.'
  )
ON CONFLICT (id) DO UPDATE
SET nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    estado_dato = EXCLUDED.estado_dato,
    fuente_dato = EXCLUDED.fuente_dato;

INSERT INTO public.route_stops (ruta_id, parada_id, sentido, orden)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'ida',
    1
  ),
  (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000003',
    'ida',
    2
  )
ON CONFLICT (ruta_id, sentido, orden) DO UPDATE
SET parada_id = EXCLUDED.parada_id;

INSERT INTO public.units (id, ruta_id, numero_economico)
VALUES (
  '00000000-0000-4000-8000-000000000004',
  '00000000-0000-4000-8000-000000000001',
  'DEMO-CM26'
)
ON CONFLICT (id) DO UPDATE
SET ruta_id = EXCLUDED.ruta_id,
    numero_economico = EXCLUDED.numero_economico;

DO $$
DECLARE
  demo_user_id UUID;
BEGIN
  SELECT id
  INTO demo_user_id
  FROM auth.users
  WHERE email = 'REPLACE_WITH_TEST_ACCOUNT_EMAIL'
  LIMIT 1;

  IF demo_user_id IS NULL THEN
    RAISE NOTICE 'Se omitieron reseña y reporte: crea una cuenta de prueba en Auth y reemplaza el correo placeholder en este script.';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = demo_user_id
  ) THEN
    RAISE EXCEPTION 'La cuenta de prueba no tiene perfil. Comprueba que 01-schema.sql se ejecutó antes de crearla.';
  END IF;

  INSERT INTO public.reviews (
    id,
    unidad_id,
    usuario_id,
    calificacion,
    comentario
  )
  VALUES (
    '00000000-0000-4000-8000-000000000005',
    '00000000-0000-4000-8000-000000000004',
    demo_user_id,
    5,
    'Resena ficticia para probar el esquema.'
  )
  ON CONFLICT (id) DO UPDATE
  SET unidad_id = EXCLUDED.unidad_id,
      usuario_id = EXCLUDED.usuario_id,
      calificacion = EXCLUDED.calificacion,
      comentario = EXCLUDED.comentario;

  INSERT INTO public.incident_reports (
    id,
    usuario_id,
    ruta_id,
    parada_id,
    tipo,
    descripcion
  )
  VALUES (
    '00000000-0000-4000-8000-000000000006',
    demo_user_id,
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'lentitud',
    'Reporte ficticio para probar el esquema.'
  )
  ON CONFLICT (id) DO UPDATE
  SET usuario_id = EXCLUDED.usuario_id,
      ruta_id = EXCLUDED.ruta_id,
      parada_id = EXCLUDED.parada_id,
      tipo = EXCLUDED.tipo,
      descripcion = EXCLUDED.descripcion;
END;
$$;

COMMIT;
