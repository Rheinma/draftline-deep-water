// DRAFTLINE pre-submit validator: structure, offline rules, screenshot specs,
// and a balance re-check through the shipped rules. Exit 1 on any failure.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log((ok ? 'PASS' : 'FAIL'), name, detail);
  if (!ok) failures++;
};

// structure
for (const f of ['main.ts', 'LICENSE', 'README.md', 'vendor/makefun-game.ts',
  'game/index.html', 'game/src/cards.js', 'game/src/rules.js', 'game/src/ai.js',
  'game/src/ships.js', 'game/src/render.js', 'game/src/main.js',
  'game/src/audio.js', 'game/src/debug.js']) {
  check('exists ' + f, existsSync(join(repo, f)));
}

// ships.js must load before render.js, which draws through it
{
  const index = readFileSync(join(repo, 'game/index.html'), 'utf8');
  const shipsAt = index.indexOf('src/ships.js');
  const renderAt = index.indexOf('src/render.js');
  check('ships.js registered before render.js',
    shipsAt >= 0 && renderAt > shipsAt, `ships@${shipsAt} render@${renderAt}`);
}

// rules gates: 24-card decks on every voyage, deploy/modifier helpers,
// REFLOAT only on rising water, Repair never consumed by a no-op target
{
  const require = createRequire(import.meta.url);
  const rules = require(join(repo, 'game/src/rules.js'));
  for (const voyage of rules.VOYAGES) {
    const state = rules.newGame(1, voyage.id);
    const sizes = state.players.map(pl => pl.deck.length + pl.hand.length);
    check('deck 24 ' + voyage.id, sizes[0] === 24 && sizes[1] === 24,
      sizes.join('/'));
  }
  check('rules helpers exported',
    typeof rules.canDeployAfloat === 'function' &&
    typeof rules.activeTideMod === 'function');
  const pilot = rules.newGame(42, 'standard');
  pilot.turn = 8; // tide 3: Anchor Galleon grounded, PILOT would float it
  pilot.players[0].lanes[1] = { cardId: 'anchor-galleon', name: 'Anchor Galleon',
    power: 4, hull: 5, maxHull: 5, draft: 4, bornTurn: 0,
    wasAfloat: false, refloatBonus: false };
  pilot.players[0].hand = ['lantern-cutter'];
  pilot.players[0].coins = 6;
  const pilotEvents = rules.playCard(pilot, 0, { handIndex: 0, lane: 0 });
  check('PILOT deploy does not refloat',
    !pilotEvents.some(e => e.type === 'refloat') &&
    pilot.players[0].lanes[1].refloatBonus === false);
  const rising = rules.newGame(5, 'standard');
  rising.turn = 1; // tide 3, rising to 4 next turn
  rising.players[0].lanes[2] = { cardId: 'anchor-galleon', name: 'Anchor Galleon',
    power: 4, hull: 5, maxHull: 5, draft: 4, bornTurn: 0,
    wasAfloat: false, refloatBonus: false };
  const riseEvents = rules.endTurn(rising);
  check('natural rise refloats with event',
    riseEvents.some(e => e.type === 'refloat') &&
    rising.players[0].lanes[2].refloatBonus === true);
  const repair = rules.newGame(1, 'standard');
  repair.players[0].hand = ['repair'];
  repair.players[0].coins = 3;
  check('repair no-op keeps card and coins',
    rules.playCard(repair, 0, { handIndex: 0, target: 'harbor' }) === null &&
    repair.players[0].hand.length === 1 && repair.players[0].coins === 3);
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
  const out = execFileSync('node', [join(repo, 'tools/simulate.mjs'), '4000', '1000'], { encoding: 'utf8' });
  check('balance simulation', out.includes('BALANCE OK'), out.split('\n')[0]);
} catch (e) {
  check('balance simulation', false, String(e.stdout || e.message).split('\n')[0]);
}

// clean shipped language: no process/rubric vocabulary in game or docs
// (the platform badge URLs in README are exempt — they are not prose)
const meta = /\b(judge|judging|critique|rubric|tier|contact sheet|thumbnail|pairwise|elo|carbon|prompt|bounty|scorer|grading|leaderboard)\b/i;
for (const f of [...gameFiles, join(repo, 'README.md')]) {
  const body = readFileSync(f, 'utf8').split('\n')
    .filter(l => !l.includes('make.fun/badge')).join('\n');
  check('clean language ' + f.slice(repo.length + 1), !meta.test(body));
}
const headerLines = [];
for (const line of readFileSync(join(repo, 'main.ts'), 'utf8').split('\n')) {
  if (!line.startsWith('//')) break;
  headerLines.push(line);
}
const header = headerLines.join('\n');
check('clean language main.ts header', !meta.test(header));

// dossier text budget: whole game/ tree must fit under the cap untruncated
let gameBytes = 0;
for (const f of gameFiles) gameBytes += statSync(f).size;
check('game tree under dossier cap', gameBytes <= 163840, gameBytes + ' bytes');

// screenshot set is exactly the four named scenes
check('screenshot set', JSON.stringify(shots) ===
  JSON.stringify(['1-cover.jpg', '2-surge.jpg', '3-title.jpg', '4-victory.jpg']),
  shots.join(','));

// screenshot scene meta: load each scene in a real browser and verify the
// installed state (voyage, round, tide, selection) matches its contract
{
  const require = createRequire(import.meta.url);
  let chromium = null;
  try {
    ({ chromium } = require('playwright-core'));
  } catch {
    try {
      const alt = process.env.PLAYWRIGHT_CORE ||
        join(process.env.HOME, 'workspace/tools/screenshot/node_modules/playwright-core');
      ({ chromium } = require(alt));
    } catch { /* reported below */ }
  }
  if (!chromium) {
    check('shot meta browser available', false, 'playwright-core not found');
  } else {
    const expectations = {
      cover: m => m.voyage === 'raiders' && m.round >= 4 && m.tide <= 2 &&
        m.selected != null && m.selectedAfloat === true,
      surge: m => m.voyage === 'armada' && m.round >= 1 && m.tide === 5 &&
        m.modifier && m.modifier.delta === 2 && m.heavyAfloat >= 3 &&
        m.selected === null,
      title: m => m.voyage === 'standard' && m.round === 1 &&
        m.screen === 'title',
      win: m => m.voyage === 'standard' && m.round >= 6 && m.winner === 0 &&
        m.screen === 'end',
    };
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    for (const shot of Object.keys(expectations)) {
      const url = 'file://' + join(repo, 'game/index.html') + `?shot=${shot}&seed=7`;
      await page.goto(url);
      await page.waitForFunction(() => window.__DL_READY === true, null,
        { timeout: 15000 });
      const meta = await page.evaluate(() => window.__DL_SHOT_META);
      check('shot meta ' + shot,
        !!meta && !meta.error && expectations[shot](meta),
        meta ? `${meta.voyage} round ${meta.round} tide ${meta.tide} seed ${meta.seed}` : 'no meta');
    }
    await browser.close();
  }
}

console.log(failures === 0 ? 'VALIDATE ALL PASS' : `VALIDATE ${failures} FAILURES`);
process.exit(failures ? 1 : 0);
