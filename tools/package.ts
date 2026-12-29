/** Builds the server as one file, with the game's page inside it. `npm run package`, or `npm run package -- all`. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..'), bun = join(root, 'node_modules/bun/bin/bun.exe');
const ALL = ['windows-x64', 'linux-x64', 'linux-arm64', 'darwin-arm64', 'darwin-x64'];
const here = `${process.platform === 'win32' ? 'windows' : process.platform}-${process.arch}`;
const asked = process.argv.slice(2);
const targets = asked[0] === 'all' ? ALL : asked.length ? asked : [here];

if (!existsSync(join(root, 'dist/index.html'))) { console.error('Build the page first: npm run build'); process.exit(1); }
mkdirSync(join(root, 'release'), { recursive: true });
for (const t of targets) {
  const out = `release/paper-trains-server-${t}${t.startsWith('windows') ? '.exe' : ''}`;
  console.log(`Building ${out}`);
  // The route finder runs on threads of its own, so it has to be named as well as the server.
  const r = spawnSync(bun, ['build', '--compile', `--target=bun-${t}`, '--define', 'PACKED=true', './src/server/main.ts', './src/server/search-worker.ts', '--asset', './dist', '--outfile', out], { cwd: root, stdio: 'inherit' });
  if (r.status) process.exit(r.status ?? 1);
}
