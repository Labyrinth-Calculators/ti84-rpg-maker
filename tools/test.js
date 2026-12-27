// npm test: builds the starter game and a bigger game made from it, plays the starter
// game's stage in the emulator (real-time and turn-based) until the boss
// falls.
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';
import { buildProject } from '../src/core/build.js';
import { calcFor } from '../src/emu/calc.js';
import { blankProject, addStarterStage, colorCopy } from '../src/core/templates.js';
import { projectToZip, projectFromZip } from '../src/core/projectzip.js';
import { pictureFromRgba, titlePicture, rgb565 } from '../src/core/color.js';
import { importCalcFiles } from '../src/core/importcalc.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const engine = {};
for (const f of fs.readdirSync(path.join(root, 'engine'))) engine[f] = fs.readFileSync(path.join(root, 'engine', f), 'utf8');
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed++; };

const boot = (r, save) => calcFor(r, save);
const fresh = n => { const g = new Uint8Array(40); g[0] = 1; g[1] = n; g[2] = n - 1; g[3] = 3; g[9] = 0xFF; return g; };

// play the starter stage: walk right along the path to the boss, fight
async function playStarter(combat, target) {
  const p = blankProject({ combat, target }), what = target === 'color' ? `color ${combat}` : combat;
  const r = await buildProject(p, engine);
  const c = boot(r, fresh(1)), CPU_HZ = c.model.hz;
  const S = r.syms, peek = n => c.mem[S[n]];
  const press = (k, t = 0.08) => { c.pressed.add(k); c.run(CPU_HZ * t); c.pressed.delete(k); c.run(CPU_HZ * 0.05); };
  c.run(CPU_HZ * 0.5);
  press('2nd');                       // PLAY
  for (let i = 0; i < 4; i++) press('2nd');   // stage intro
  c.mem[S.gs_keys] = 1;               // holds the key: the gate opens
  let battles = 0, seen = false;
  for (let step = 0; step < 900 && !c.exited; step++) {
    if (peek('gs_bells') >= 1) break;
    if (combat === 'turn' && peek('php') < 2) c.mem[S.php] = 3;      // keep the hero alive
    let dir = 'right';
    if (peek('gs_boss')) {               // boss beaten: go and get its prize
      for (let i = 0; i < 10; i++) if (c.mem[S.ents + i * 10] === 11) {
        const bx = c.mem[S.ents + i * 10 + 1], by = c.mem[S.ents + i * 10 + 2];
        dir = Math.abs(by - peek('py')) > 2 ? (by < peek('py') ? 'up' : 'down') : (bx < peek('px') ? 'left' : 'right');
      }
    }
    c.pressed.add(dir); c.run(CPU_HZ * 0.05); c.pressed.delete(dir);
    press('2nd');                     // swing / talk / confirm / FIGHT
    if (combat === 'turn') { const f = c.mem[S.bt_foe] | (c.mem[S.bt_foe + 1] << 8); if (f && !seen) { seen = true; battles++; } }
    if (combat !== 'turn' && peek('php') < 2) c.mem[S.php] = 3;
  }
  ok(!c.error, `${what}: no crash ${c.error || ''}`);
  ok(peek('gs_bells') >= 1, `${what}: the starter stage was cleared (bells ${peek('gs_bells')}, room ${peek('roomidx')})`);
  if (combat === 'turn') ok(battles > 0, `${what}: a battle happened`);
  return c;
}

// the four plays take a while: each runs in its own process, side by side
if (process.argv[2] === 'play') {
  await playStarter(process.argv[3], process.argv[4]);
  process.exit(failed ? 1 : 0);
}
const plays = ['mono', 'color'].flatMap(target => ['realtime', 'turn'].map(combat => new Promise(done =>
  execFile(process.execPath, [fileURLToPath(import.meta.url), 'play', combat, target], (err, out, log) => done({ err, text: out + log })))));

// a bigger game: nine stages made from the starter stage, each a little
// different (other tiles, the second boss, other foes, dark screens)
const STAGE_TILES = [['grass', 'tree', 'bush'], ['sand', 'rock', 'bush'], ['floor', 'wall', 'crate'], ['ice', 'pine', 'rock'],
  ['path', 'cavewall', 'rock'], ['flowers', 'fence', 'bush'], ['mud', 'tree', 'bush'], ['floor', 'cavewall', 'crate'], ['tallgrass', 'pine', 'bush']];
const nine = blankProject({ title: 'Test Quest', program: 'TQUEST', prefix: 'TQ' });
nine.stages = [];
STAGE_TILES.forEach(([ground, wall, cut], i) => {
  const st = addStarterStage(nine);
  st.tiles[0].art = ground; st.tiles[1].art = wall; st.tiles[2].art = cut;
  st.map = st.map.map((row, y) => y === 1 + (i % 5) ? row.slice(0, 7) + '2' + row.slice(8) : row);
  if (i % 2) { st.boss.art = ['slimeking0', 'slimeking1']; st.enemies[0].art = ['bat0', 'bat1']; st.enemies[0].behavior = 'float'; }
  if (i === 7) st.dark = [0];
});
const r1 = await buildProject(nine, engine);
ok(r1.files.length === 11, 'a nine-stage game builds (11 files)');
const c1 = boot(r1, null);
c1.run(c1.model.hz);
ok(!c1.error && c1.pixels().some(v => v), 'the nine-stage game boots to its title screen');

// zip round trip
const p = blankProject();
p.engineOverrides = { 'combat_realtime.asm': engine['combat_realtime.asm'] + '\n; edited\n' };
const back = projectFromZip(projectToZip(p, r1.files));
ok(back.engineOverrides['combat_realtime.asm'].endsWith('; edited\n') && back.stages.length === 1, 'a project .zip keeps the game and edited engine code');

// import from calculator files
const files = r1.files.map(f => ({ name: f.file, bytes: f.bytes }));
const imp = importCalcFiles(files).project;
ok(imp.stages.length === 9 && JSON.stringify(imp.stages.map(s => s.map)) === JSON.stringify(nine.stages.map(s => s.map)), 'importing the calculator files gives back the nine maps');
const tileArt = pr => pr.stages.map(s => s.tiles.map(t => pr.tiles[t.art].join('')).join());
ok(JSON.stringify(tileArt(imp)) === JSON.stringify(tileArt(nine)), 'importing gives back the tile pictures');

// many stages
for (const target of ['mono', 'color']) {
  const big = blankProject({ target });
  for (let i = 2; i <= 12; i++) big.stages.push(JSON.parse(JSON.stringify(big.stages[0])));
  const rb = await buildProject(big, engine);
  ok(rb.files.some(f => f.name === 'RPGSTC'), `${target}: stage 12 is named RPGSTC`);
  const cb = boot(rb, fresh(12)), hz = cb.model.hz;
  cb.run(hz); cb.pressed.add('2nd'); cb.run(hz * 0.1); cb.pressed.delete('2nd'); cb.run(hz * 0.5);
  ok(!cb.error && cb.mem[rb.syms.stg_num] === 12, `${target}: stage 12 loads from its file`);
}

// ---- color games (TI-84 Plus C)
const SCREENS = { mode: 'status screen', graph: 'map', enter: 'pause screen' };
{
  const p = blankProject({ target: 'color' }), r = await buildProject(p, engine), S = r.syms;
  const c = boot(r, fresh(1)), hz = c.model.hz;
  const press = k => { c.pressed.add(k); c.run(hz * 0.1); c.pressed.delete(k); c.run(hz * 0.6); };
  const hash = () => c.vram.reduce((h, v) => (h * 31 + v) >>> 0, 7);
  c.run(hz);
  ok(new Set(c.vram).size > 12, `color: the title screen is in color (${new Set(c.vram).size} colors)`);
  for (let i = 0; i < 4; i++) press('2nd');
  c.mem[S.ents] = 0;
  for (const [key, name] of Object.entries(SCREENS)) {
    const before = hash(); press(key);
    const during = hash(); press('2nd');
    ok(!c.error && during !== before && c.mem[S.redraw] === 0, `color: the ${name} opens and closes`);
  }
  press('clear');
  ok(c.exited && !c.error, 'color: CLEAR saves and quits');
  ok(c.vars.has(r.names.save) && !c.vars.has('RPGTMP'), 'color: the save is kept and the work file is gone');

  const old = boot({ ...r, bins: { ...r.bins, [r.names.data]: r.bins[r.names.data].map((b, i) => i ? b : b ^ 1) } }, null);
  old.run(hz);
  ok(old.exited && !old.error, 'color: files from two different builds stop with a message');

  const back = projectFromZip(projectToZip(p, r.files));
  ok(back.game.target === 'color' && JSON.stringify(back.palette) === JSON.stringify(p.palette), 'color: a project .zip keeps the palette');
  const pic = Uint8ClampedArray.from({ length: 160 * 72 * 4 }, (_, i) => i % 4 === 3 ? 255 : (i * 7919 >> 5) % 256);
  p.titlePicture = pictureFromRgba(pic);
  p.game.combat = 'turn'; p.texts.txt_b_won = 'WELL FOUGHT!'; p.milestones[0].gems = 12;
  const imp = importCalcFiles((await buildProject(p, engine)).files.map(f => ({ name: f.file, bytes: f.bytes }))).project;
  ok(imp.game.target === 'color' && imp.game.combat === 'turn' && imp.texts.txt_b_won === 'WELL FOUGHT!' && imp.milestones[0].gems === 12
    && imp.stages[0].map.join() === p.stages[0].map.join(), 'color: importing gives back the map, texts and upgrades');
  const look = pr => JSON.stringify([titlePicture(pr), pr.stages[0].tiles.map(t => pr.tiles[t.art].map(r => [...r].map(c => rgb565(pr.palette[c])))),
    pr.sprites[pr.stages[0].boss.art[0]].rows.map(r => [...r].map(c => c === '.' ? -1 : rgb565(pr.palette[c])))]);
  ok(look(imp) === look(p), 'color: importing gives back the title picture and the art');
  const copy = colorCopy(blankProject());
  ok(copy.own === 0 && (await buildProject(copy.project, engine)).color, 'a black and white game becomes a color game');
  copy.project.tiles[copy.project.stages[0].tiles[0].art] = Array(8).fill('X.X.X.X.');
  await buildProject(copy.project, engine);
}

for (const r of await Promise.all(plays)) { process.stdout.write(r.text); if (r.err) failed++; }
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
