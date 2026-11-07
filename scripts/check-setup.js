import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function getSetupIssues(root = projectRoot, nodeVersion = process.versions.node) {
  const issues = [];
  const nodeMajor = Number(nodeVersion.split('.')[0]);

  if (nodeMajor !== 24) {
    issues.push(`Se requiere Node.js 24; se detectó ${nodeVersion}.`);
  }

  const requiredFiles = [
    'package-lock.json',
    '.env.example',
    'supabase/scripts/01-schema.sql',
    'supabase/scripts/02-demo-data.sql',
    'node_modules/express/package.json',
  ];

  for (const file of requiredFiles) {
    if (!existsSync(join(root, file))) {
      issues.push(`Falta ${file}; revisa la instalación local del backend.`);
    }
  }

  return issues;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const issues = getSetupIssues();

  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(`ERROR: ${issue}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`Setup local verificado con Node.js ${process.versions.node}.`);
    console.log('Dependencias y scripts SQL requeridos encontrados.');
  }

  console.log('Supabase: conexión no comprobada; el backend aún no tiene integración configurada.');
}
