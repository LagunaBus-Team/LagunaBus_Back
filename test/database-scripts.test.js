import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const schemaUrl = new URL('../supabase/scripts/01-schema.sql', import.meta.url);
const demoDataUrl = new URL('../supabase/scripts/02-demo-data.sql', import.meta.url);
const expectedTables = [
  'admin_alerts',
  'incident_reports',
  'profile_roles',
  'profiles',
  'reviews',
  'route_changes',
  'route_stops',
  'routes',
  'stops',
  'units',
];

test('schema script creates the ten documented tables with RLS enabled', async () => {
  const schema = await readFile(schemaUrl, 'utf8');
  const createdTables = [...schema.matchAll(/CREATE TABLE public\.(\w+)/g)]
    .map((match) => match[1])
    .sort();

  assert.deepEqual(createdTables, expectedTables);

  for (const table of expectedTables) {
    assert.match(schema, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`));
  }

  assert.match(schema, /GRANT EXECUTE ON FUNCTION public\.handle_new_auth_user\(\) TO supabase_auth_admin;/);
  assert.doesNotMatch(schema, /CREATE POLICY/i);
});

test('demo data is repeatable and explicitly not official data', async () => {
  const demoData = await readFile(demoDataUrl, 'utf8');

  assert.match(demoData, /'demo'/);
  assert.match(demoData, /ON CONFLICT/);
  assert.match(demoData, /REPLACE_WITH_TEST_ACCOUNT_EMAIL/);
  assert.match(demoData, /sin coordenadas reales/i);
});
