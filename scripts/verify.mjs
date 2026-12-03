import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const steps = [
  ['lint', ['run', 'lint']],
  ['typecheck', ['run', 'typecheck']],
  ['test', ['run', 'test']],
  ['build', ['run', 'build']],
];

for (const [label, args] of steps) {
  console.log(`\n=== Running ${label} ===`);
  const result = spawnSync(npmCmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n[verify] Step "${label}" failed with exit code ${result.status ?? 1}.`);
    process.exit(result.status ?? 1);
  }
}

const headersPath = resolve(process.cwd(), 'dist', '_headers');
if (!existsSync(headersPath)) {
  console.error('\n[verify] Missing dist/_headers after build.');
  process.exit(1);
}
const headersText = readFileSync(headersPath, 'utf8');
if (/unsafe-eval/i.test(headersText)) {
  console.error('\n[verify] dist/_headers contains forbidden unsafe-eval.');
  process.exit(1);
}
if (existsSync(resolve(process.cwd(), 'dist', '404.html'))) {
  console.error('\n[verify] Forbidden dist/404.html exists (would break Cloudflare Pages SPA fallback).');
  process.exit(1);
}

console.log('\n=== All verify steps passed ===');
