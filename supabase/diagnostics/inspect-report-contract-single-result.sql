-- Read-only contract inventory for incident reports.
-- Run in Supabase SQL Editor. Returns one JSON array with every result section.

WITH
columns_result AS (
  SELECT jsonb_agg(jsonb_build_object(
    'column_name', column_name,
    'data_type', data_type,
    'udt_name', udt_name,
    'is_nullable', is_nullable,
    'column_default', column_default
  ) ORDER BY ordinal_position) AS value
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'incident_reports'
),
enums_result AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'column_name', a.attname,
    'enum_name', t.typname,
    'enum_value', e.enumlabel,
    'enum_sort_order', e.enumsortorder
  ) ORDER BY a.attname, e.enumsortorder), '[]'::jsonb) AS value
  FROM pg_class tbl
  JOIN pg_namespace n ON n.oid = tbl.relnamespace
  JOIN pg_attribute a ON a.attrelid = tbl.oid
  JOIN pg_type t ON t.oid = a.atttypid
  JOIN pg_enum e ON e.enumtypid = t.oid
  WHERE n.nspname = 'public'
    AND tbl.relname = 'incident_reports'
    AND a.attnum > 0
    AND NOT a.attisdropped
),
constraints_result AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'constraint_name', conname,
    'constraint_definition', pg_get_constraintdef(con.oid, true)
  ) ORDER BY conname), '[]'::jsonb) AS value
  FROM pg_constraint con
  JOIN pg_class tbl ON tbl.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = tbl.relnamespace
  WHERE n.nspname = 'public'
    AND tbl.relname = 'incident_reports'
),
rls_result AS (
  SELECT jsonb_build_object(
    'rls_enabled', c.relrowsecurity,
    'force_rls', c.relforcerowsecurity,
    'policy_count', count(p.policyname)
  ) AS value
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_policies p
    ON p.schemaname = n.nspname
   AND p.tablename = c.relname
  WHERE n.nspname = 'public'
    AND c.relname = 'incident_reports'
  GROUP BY c.relrowsecurity, c.relforcerowsecurity
),
policies_result AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'policyname', policyname,
    'roles', roles,
    'cmd', cmd,
    'qual', qual,
    'with_check', with_check
  ) ORDER BY policyname), '[]'::jsonb) AS value
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'incident_reports'
)
SELECT jsonb_build_object(
  'columns', columns_result.value,
  'enums', enums_result.value,
  'constraints', constraints_result.value,
  'rls', rls_result.value,
  'policies', policies_result.value
) AS result
FROM columns_result, enums_result, constraints_result, rls_result, policies_result;
