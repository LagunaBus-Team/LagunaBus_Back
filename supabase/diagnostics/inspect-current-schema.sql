-- Read-only inventory for the LagunaBus Supabase project.
-- Run in the Supabase SQL Editor. It does not read application rows or change schema/data.
-- Expected objects are based on the proposed data dictionary in LagunaBus_README/README.md.

WITH expected_tables(table_name) AS (
  VALUES
    ('profiles'),
    ('profile_roles'),
    ('routes'),
    ('stops'),
    ('route_stops'),
    ('units'),
    ('reviews'),
    ('incident_reports'),
    ('admin_alerts'),
    ('route_changes')
),
expected_foreign_keys(table_name, column_name, referenced_schema, referenced_table, referenced_column) AS (
  VALUES
    ('profiles', 'id', 'auth', 'users', 'id'),
    ('profile_roles', 'profile_id', 'public', 'profiles', 'id'),
    ('routes', 'route_admin_profile_id', 'public', 'profiles', 'id'),
    ('route_stops', 'ruta_id', 'public', 'routes', 'id'),
    ('route_stops', 'parada_id', 'public', 'stops', 'id'),
    ('units', 'ruta_id', 'public', 'routes', 'id'),
    ('reviews', 'unidad_id', 'public', 'units', 'id'),
    ('reviews', 'usuario_id', 'public', 'profiles', 'id'),
    ('incident_reports', 'usuario_id', 'public', 'profiles', 'id'),
    ('incident_reports', 'ruta_id', 'public', 'routes', 'id'),
    ('incident_reports', 'parada_id', 'public', 'stops', 'id'),
    ('admin_alerts', 'ruta_id', 'public', 'routes', 'id'),
    ('admin_alerts', 'admin_revisor_id', 'public', 'profiles', 'id'),
    ('route_changes', 'ruta_id', 'public', 'routes', 'id'),
    ('route_changes', 'route_admin_profile_id', 'public', 'profiles', 'id')
),
expected_columns(table_name, column_name, expected_type) AS (
  VALUES
    ('profiles', 'id', 'uuid'),
    ('profiles', 'estado_cuenta', 'USER-DEFINED'),
    ('profile_roles', 'profile_id', 'uuid'),
    ('profile_roles', 'role', 'USER-DEFINED'),
    ('routes', 'id', 'uuid'),
    ('routes', 'route_admin_profile_id', 'uuid'),
    ('routes', 'activo', 'boolean'),
    ('stops', 'id', 'uuid'),
    ('route_stops', 'ruta_id', 'uuid'),
    ('route_stops', 'parada_id', 'uuid'),
    ('units', 'id', 'uuid'),
    ('reviews', 'id', 'uuid'),
    ('reviews', 'usuario_id', 'uuid'),
    ('incident_reports', 'id', 'uuid'),
    ('incident_reports', 'usuario_id', 'uuid'),
    ('incident_reports', 'ruta_id', 'uuid'),
    ('incident_reports', 'parada_id', 'uuid'),
    ('incident_reports', 'tipo', 'USER-DEFINED'),
    ('incident_reports', 'fecha_creacion', 'timestamp with time zone'),
    ('incident_reports', 'archivado_en', 'timestamp with time zone'),
    ('admin_alerts', 'id', 'uuid'),
    ('admin_alerts', 'ruta_id', 'uuid'),
    ('admin_alerts', 'tipo_incidente', 'USER-DEFINED'),
    ('admin_alerts', 'cantidad_reportes', 'integer'),
    ('admin_alerts', 'ventana_inicio', 'timestamp with time zone'),
    ('admin_alerts', 'ventana_fin', 'timestamp with time zone'),
    ('admin_alerts', 'estado', 'USER-DEFINED'),
    ('admin_alerts', 'admin_revisor_id', 'uuid'),
    ('route_changes', 'id', 'uuid'),
    ('route_changes', 'ruta_id', 'uuid'),
    ('route_changes', 'fecha_inicio', 'timestamp with time zone'),
    ('route_changes', 'fecha_fin', 'timestamp with time zone')
),
actual_foreign_keys AS (
  SELECT
    source_table.relname AS table_name,
    source_column.attname AS column_name,
    target_schema.nspname AS referenced_schema,
    target_table.relname AS referenced_table,
    target_column.attname AS referenced_column
  FROM pg_constraint fk
  JOIN pg_class source_table
    ON source_table.oid = fk.conrelid
  JOIN pg_namespace source_schema
    ON source_schema.oid = source_table.relnamespace
  JOIN pg_class target_table
    ON target_table.oid = fk.confrelid
  JOIN pg_namespace target_schema
    ON target_schema.oid = target_table.relnamespace
  CROSS JOIN LATERAL unnest(fk.conkey) WITH ORDINALITY AS source_key(attnum, position)
  JOIN LATERAL unnest(fk.confkey) WITH ORDINALITY AS target_key(attnum, position)
    ON target_key.position = source_key.position
  JOIN pg_attribute source_column
    ON source_column.attrelid = source_table.oid
   AND source_column.attnum = source_key.attnum
  JOIN pg_attribute target_column
    ON target_column.attrelid = target_table.oid
   AND target_column.attnum = target_key.attnum
  WHERE fk.contype = 'f'
    AND source_schema.nspname = 'public'
),
diagnostics(category, object_name, expected, actual, status) AS (
  SELECT
    'TABLE',
    e.table_name,
    'public table',
    COALESCE(t.table_type, 'MISSING'),
    CASE WHEN t.table_name IS NULL THEN 'MISSING' ELSE 'PRESENT' END
  FROM expected_tables e
  LEFT JOIN information_schema.tables t
    ON t.table_schema = 'public'
   AND t.table_name = e.table_name

  UNION ALL

  SELECT
    'EXTRA_TABLE',
    t.table_name,
    'not listed in proposed model',
    t.table_type,
    'EXTRA'
  FROM information_schema.tables t
  WHERE t.table_schema = 'public'
    AND t.table_type = 'BASE TABLE'
    AND NOT EXISTS (
      SELECT 1 FROM expected_tables e WHERE e.table_name = t.table_name
    )

  UNION ALL

  SELECT
    'COLUMN',
    e.table_name || '.' || e.column_name,
    e.expected_type,
    COALESCE(c.data_type, 'MISSING'),
    CASE
      WHEN c.column_name IS NULL THEN 'MISSING'
      WHEN c.data_type = e.expected_type THEN 'PRESENT'
      ELSE 'TYPE_MISMATCH'
    END
  FROM expected_columns e
  LEFT JOIN information_schema.columns c
    ON c.table_schema = 'public'
   AND c.table_name = e.table_name
   AND c.column_name = e.column_name

  UNION ALL

  SELECT
    'FOREIGN_KEY',
    e.table_name || '.' || e.column_name,
    e.referenced_schema || '.' || e.referenced_table || '.' || e.referenced_column,
    COALESCE(
      a.referenced_schema || '.' || a.referenced_table || '.' || a.referenced_column,
      'MISSING'
    ),
    CASE WHEN a.table_name IS NULL THEN 'MISSING' ELSE 'PRESENT' END
  FROM expected_foreign_keys e
  LEFT JOIN actual_foreign_keys a
    ON a.table_name = e.table_name
   AND a.column_name = e.column_name
   AND a.referenced_schema = e.referenced_schema
   AND a.referenced_table = e.referenced_table
   AND a.referenced_column = e.referenced_column

  UNION ALL

  SELECT
    'RLS',
    e.table_name,
    'enabled',
    CASE
      WHEN c.oid IS NULL THEN 'TABLE MISSING'
      WHEN c.relrowsecurity THEN 'enabled'
      ELSE 'disabled'
    END,
    CASE
      WHEN c.oid IS NULL THEN 'TABLE_MISSING'
      WHEN c.relrowsecurity THEN 'ENABLED'
      ELSE 'DISABLED'
    END
  FROM expected_tables e
  LEFT JOIN pg_class c
    ON c.oid = to_regclass('public.' || e.table_name)

  UNION ALL

  SELECT
    'POLICIES',
    e.table_name,
    'Review policies for intended access',
    count(p.policyname)::text || ' policy/policies',
    CASE WHEN count(p.policyname) = 0 THEN 'NONE' ELSE 'PRESENT' END
  FROM expected_tables e
  LEFT JOIN pg_policies p
    ON p.schemaname = 'public'
   AND p.tablename = e.table_name
  GROUP BY e.table_name

  UNION ALL

  SELECT
    'INDEX',
    'admin_alerts(ruta_id, tipo_incidente)',
    'unique partial index for one active alert per route/type',
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_indexes i
      WHERE i.schemaname = 'public'
        AND i.tablename = 'admin_alerts'
        AND i.indexdef ILIKE '%CREATE UNIQUE INDEX%'
        AND i.indexdef ILIKE '%(ruta_id, tipo_incidente)%'
        AND i.indexdef ILIKE '%WHERE%'
    ) THEN 'matching index found' ELSE 'no matching index found' END,
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_indexes i
      WHERE i.schemaname = 'public'
        AND i.tablename = 'admin_alerts'
        AND i.indexdef ILIKE '%CREATE UNIQUE INDEX%'
        AND i.indexdef ILIKE '%(ruta_id, tipo_incidente)%'
        AND i.indexdef ILIKE '%WHERE%'
    ) THEN 'PRESENT' ELSE 'MISSING' END

  UNION ALL

  SELECT
    'TRIGGER',
    'incident_reports',
    'Inspect whether database triggers exist; application-level evaluation is also valid',
    CASE
      WHEN to_regclass('public.incident_reports') IS NULL THEN 'TABLE MISSING'
      ELSE count(t.oid)::text || ' non-internal trigger(s)'
    END,
    CASE
      WHEN to_regclass('public.incident_reports') IS NULL THEN 'TABLE_MISSING'
      WHEN count(t.oid) = 0 THEN 'NONE'
      ELSE 'PRESENT'
    END
  FROM pg_trigger t
  WHERE t.tgrelid = to_regclass('public.incident_reports')
    AND NOT t.tgisinternal
)
SELECT category, object_name, expected, actual, status
FROM diagnostics
ORDER BY category, object_name;