// Runs at the end of the Render build, before the new version goes live: it brings the live
// database up to date, then adds the sample companies if they are not there yet. If the update
// fails, the build fails and the version already live keeps running. The sample companies are only
// extra, and they are added all or nothing, so a problem there never holds back a release.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (!process.env.DATABASE_URL) {
  console.log('No DATABASE_URL, so no database release steps.');
  process.exit(0);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (command, args, cwd = root) =>
  execFileSync(command, args, { cwd, stdio: 'inherit', env: process.env });

// No lock: one build runs at a time, and Neon's pooled address does not keep a lock between queries.
run(
  process.execPath,
  [
    'node_modules/node-pg-migrate/bin/node-pg-migrate.js',
    'up',
    '--no-lock',
    '--migrations-dir',
    'migrations',
    '--ignore-pattern',
    '(\\..*)|(.* [0-9]+\\..*)',
  ],
  fileURLToPath(new URL('../apps/api/', import.meta.url)),
);
try {
  run(process.execPath, ['scripts/seed-showcase.mjs']);
} catch {
  console.warn('The sample companies could not be added. The release goes on without them.');
}
