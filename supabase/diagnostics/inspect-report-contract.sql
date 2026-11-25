-- Read-only contract inventory for incident reports and alert integration.
-- Run in Supabase SQL Editor. It does not modify data or schema.

SELECT
  'incident_reports' AS table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'incident_reports'
ORDER BY ordinal_position;

SELECT
  'incident_reports enums' AS result_type,
  a.attname AS column_name,
  t.typname AS enum_name,
  e.enumlabel AS enum_value,
  e.enumsortorder
FROM pg_class tbl
JOIN pg_namespace n ON n.oid = tbl.relnamespace
JOIN pg_attribute a ON a.attrelid = tbl.oid
JOIN pg_type t ON t.oid = a.atttypid
JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public'
  AND tbl.relname = 'incident_reports'
  AND a.attnum > 0
  AND NOT a.attisdropped
ORDER BY column_name, enumsortorder;

SELECT
  'incident_reports constraints' AS result_type,
  conname AS constraint_name,
  pg_get_constraintdef(con.oid, true) AS constraint_definition
FROM pg_constraint con
JOIN pg_class tbl ON tbl.oid = con.conrelid
JOIN pg_namespace n ON n.oid = tbl.relnamespace
WHERE n.nspname = 'public'
  AND tbl.relname = 'incident_reports'
ORDER BY conname;

SELECT
  'incident_reports RLS' AS result_type,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  count(p.policyname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policies p
  ON p.schemaname = n.nspname
 AND p.tablename = c.relname
WHERE n.nspname = 'public'
  AND c.relname = 'incident_reports'
GROUP BY c.relrowsecurity, c.relforcerowsecurity;

SELECT
  policyname,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'incident_reports'
ORDER BY policyname;
