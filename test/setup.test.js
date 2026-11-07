import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { getSetupIssues } from '../scripts/check-setup.js';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));

test('setup check accepts Node.js 24 and the checked-out backend files', () => {
  assert.deepEqual(getSetupIssues(projectRoot, '24.0.0'), []);
});

test('setup check reports an unsupported Node.js version', () => {
  const issues = getSetupIssues(projectRoot, '22.0.0');

  assert.ok(issues.some((issue) => issue.includes('Se requiere Node.js 24')));
});
