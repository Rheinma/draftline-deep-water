// DRAFTLINE pre-submit validator: structure, offline rules, screenshot specs,
// and a balance re-check through the shipped rules. Exit 1 on any failure.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log((ok ? 'PASS' : 'FAIL'), name, detail);
  if (!ok) failures++;
};

// structure
for (const f of ['main.ts', 'LICENSE', 'README.md', 'vendor/makefun-game.ts',
  'game/index.html', 'game/src/cards.js', 'game/src/rules.js', 'game/src/ai.js',
  'game/src/render.js', 'game/src/main.js', 'game/src/audio.js', 'game/src/debug.js']) {
  check('exists ' + f, existsSync(join(repo, f)));
}

// offline: no network references anywhere under game/
const banned = /https?:\/\/|fetch\(|XMLHttpRequest|WebSocket|type="module"|type='module'/;
const gameFiles = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p); else gameFiles.push(p);
  }
})(join(repo, 'game'));
for (const f of gameFiles) {
  const body = readFileSync(f, 'utf8');
  check('offline ' + f.slice(repo.length + 1), !banned.test(body));
}

// screenshots: 3-4, each <=256KiB, long side <=1280, short side >=480
const shots = readdirSync(join(repo, 'screenshots')).filter(f => /\.(jpe?g|png)$/i.test(f)).sort();
check('screenshot count 3-4', shots.length >= 3 && shots.length <= 4, shots.join(','));
for (const f of shots) {
  const buf = readFileSync(join(repo, 'screenshots', f));
  check('screenshot size ' + f, buf.length <= 262144, buf.length + ' bytes');
  // JPEG SOF0/SOF2 scan for dimensions
  let dims = null;
  for (let i = 2; i < buf.length - 9; i++) {
    if (buf[i] === 0xff && (buf[i + 1] === 0xc0 || buf[i + 1] === 0xc2)) {
      dims = [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      break;
    }
  }
  check('screenshot dims ' + f, !!dims && Math.max(...dims) <= 1280 && Math.min(...dims) >= 480,
    dims ? dims.join('x') : 'unreadable');
}

// balance through the shipped rules
try {
  const out = execFileSync('node', [join(repo, 'tools/simulate.mjs'), '2000', '42'], { encoding: 'utf8' });
  check('balance simulation', out.includes('BALANCE OK'), out.split('\n')[0]);
} catch (e) {
  check('balance simulation', false, String(e.stdout || e.message).split('\n')[0]);
}

console.log(failures === 0 ? 'VALIDATE ALL PASS' : `VALIDATE ${failures} FAILURES`);
process.exit(failures ? 1 : 0);
