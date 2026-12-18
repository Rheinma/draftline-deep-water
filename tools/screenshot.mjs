// Capture the four DRAFTLINE screenshots from the real game code.
// Scenes come from game/src/debug.js (?shot=...), which reaches each state by
// playing the actual rules with the actual AI — no hand-placed entities.
// Usage: node tools/screenshot.mjs [seed]
// Needs playwright-core; point PLAYWRIGHT_CORE at its folder if not installed
// beside this repo (the build machine keeps it in ~/workspace/tools/screenshot).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { statSync } from 'node:fs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright-core'));
} catch {
  const alt = process.env.PLAYWRIGHT_CORE ||
    join(process.env.HOME, 'workspace/tools/screenshot/node_modules/playwright-core');
  ({ chromium } = require(alt));
}

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const seed = process.argv[2] || '7';
const shots = [
  ['1-cover.jpg', 'cover'],
  ['2-surge.jpg', 'surge'],
  ['3-title.jpg', 'title'],
  ['4-victory.jpg', 'win'],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (err) => { console.error('PAGE ERROR', err.message); process.exitCode = 1; });
page.on('console', (msg) => { if (msg.type() === 'error') console.error('CONSOLE', msg.text()); });

const expectations = {
  cover: m => m.voyage === 'raiders' && m.tide <= 2 && m.round >= 4 &&
    m.selected != null && m.selectedAfloat === true,
  surge: m => m.voyage === 'armada' && m.tide === 5 && m.modifier &&
    m.modifier.delta === 2 && m.heavyAfloat >= 3 && m.selected === null,
  title: m => m.voyage === 'standard' && m.screen === 'title',
  win: m => m.voyage === 'standard' && m.winner === 0 && m.screen === 'end',
};

for (const [file, shot] of shots) {
  const url = 'file://' + join(repo, 'game/index.html') + `?shot=${shot}&seed=${seed}`;
  await page.goto(url);
  await page.waitForFunction(() => window.__DL_READY === true, null, { timeout: 15000 });
  const meta = await page.evaluate(() => window.__DL_SHOT_META);
  console.log(file, 'meta', JSON.stringify(meta));
  if (!meta || meta.error || !expectations[shot](meta)) {
    console.error(file, 'META MISMATCH');
    process.exitCode = 1;
  }
  await page.waitForTimeout(650); // let bobbing/waves settle into a readable frame
  const out = join(repo, 'screenshots', file);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  const bytes = statSync(out).size;
  console.log(file, bytes, 'bytes', bytes <= 262144 ? 'OK' : 'OVER 256KiB');
  if (bytes > 262144) process.exitCode = 1;
}
await browser.close();
