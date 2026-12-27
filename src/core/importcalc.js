// Import a game from its calculator files (.8xp program + .8xv AppVars),
// for games made with this engine or with Blade of the Nine Oni's.
// Stage files come back almost whole (maps, tiles, tile properties,
// enemies, boss, text, characters). The program is machine code, so the
// editor's own engine is used in its place; its art and text are read
// out of it where they can be found.
import { FONT, FONTORDER, bits, tileBytes, spriteBytes, sprite16Bytes } from './art.js';
import { BATTLE_MENU, MILESTONE_REWARDS, TILE_FLAGS, BEHAVIORS, ENEMY_FLAGS, BOSS_FLAGS, BOSS_PATTERNS, THING_TYPES, WIND_DIRS, ENGINE_SPRITES, ENGINE_TEXTS } from './defs.js';
import { blankProject, normalizeProject, starterArt } from './templates.js';
import { COLOR_ENGINE_ORDER, COLOR_SKIP_TEXTS, PALETTE_KEYS, DRAW_SIZE, OVL_SIZE, TITLE_W, TITLE_H, TITLE_FULL, rgb565, hex565, hexRgb } from './color.js';

const inv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
const BEH = inv(BEHAVIORS), PAT = inv(BOSS_PATTERNS), WIND = inv(WIND_DIRS);
const TYPES = inv(THING_TYPES), REWARD = inv(MILESTONE_REWARDS);
const flagList = (v, table) => Object.entries(table).filter(([, b]) => v & b).map(([k]) => k);

// The variable inside a .8xp/.8xv file -> { name, type, data }
export function readVarFile(bytes) {
  const sig = String.fromCharCode(...bytes.slice(0, 8));
  if (sig !== '**TI83F*') throw new Error('not a TI-83+/84+ file');
  const u16 = o => bytes[o] | (bytes[o + 1] << 8);
  const o = 55;
  const hl = u16(o);
  const type = bytes[o + 4];
  let name = '';
  for (let i = 0; i < 8; i++) { const c = bytes[o + 5 + i]; if (!c) break; name += String.fromCharCode(c); }
  const dataAt = o + 2 + hl + 2;
  const size = u16(dataAt);
  return { name, type, data: bytes.slice(dataAt + 2, dataAt + 2 + size) };
}

function text(bytes, at) {
  let s = '';
  for (let i = at; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0xFF) return { s, end: i + 1 };
    if (b === 0xFE) s += '\n';
    else if (b < FONTORDER.length) s += FONTORDER[b];
    else return null;
  }
  return null;
}

const rowsFromBits = (vals, w = 8, ch = 'X', off = '.') => vals.map(v => {
  let r = ''; for (let k = w - 1; k >= 0; k--) r += (v >> k) & 1 ? ch : off; return r;
});

// mask/image planes -> art rows. The mask was grown by a pixel (the halo),
// so shrink it back to guess the white-but-solid pixels.
function unhalo(mask, img, size) {
  const at = (y, x) => (y < 0 || x < 0 || y >= size || x >= size) ? true : !!mask[y][x];
  const rows = [];
  for (let y = 0; y < size; y++) {
    let r = '';
    for (let x = 0; x < size; x++) {
      if (img[y][x]) { r += 'X'; continue; }
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!at(y + dy, x + dx)) { all = false; break; }
      r += all ? 'o' : '.';
    }
    rows.push(r);
  }
  return rows;
}
const plane = vals => vals.map(v => Array.from({ length: 8 }, (_, k) => (v >> (7 - k)) & 1));
function sprite8(b, outline = true) {
  const m = plane(b.slice(0, 8)), im = plane(b.slice(8, 16));
  if (!outline) return im.map((r, y) => r.map((v, x) => v ? 'X' : m[y][x] ? 'o' : '.').join(''));
  return unhalo(m, im, 8);
}
function sprite16(b) {
  const m = Array.from({ length: 16 }, () => Array(16).fill(0)), im = Array.from({ length: 16 }, () => Array(16).fill(0));
  [[0, 0], [0, 8], [8, 0], [8, 8]].forEach(([ys, xs], q) => {
    const part = b.slice(q * 16, q * 16 + 16);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      m[ys + y][xs + x] = (part[y] >> (7 - x)) & 1;
      im[ys + y][xs + x] = (part[8 + y] >> (7 - x)) & 1;
    }
  });
  return unhalo(m, im, 16);
}

// exact matches against the art library, by the bytes the art packs to
function libIndex(lib) {
  if (lib._index) return lib._index;
  const ix = { tile: new Map(), s8: new Map(), s16: new Map() };
  for (const [k, v] of Object.entries(lib.tiles)) { try { ix.tile.set(tileBytes(v).join(','), k); } catch { /* odd art */ } }
  for (const [k, v] of Object.entries(lib.sprites)) {
    try {
      if (v.size === 16) ix.s16.set(sprite16Bytes(v.rows).join(','), k);
      else { ix.s8.set(spriteBytes(v.rows).join(','), k); ix.s8.set('plain:' + spriteBytes(v.rows, false).join(','), k); }
    } catch { /* odd art */ }
  }
  Object.defineProperty(lib, '_index', { value: ix, enumerable: false });
  return ix;
}

// ---- color art: 4 bits a pixel, palettes of 16 colors (RRRRRGGGGGGBBBBB)
// The letter of a color in the project's palette, added if it is new.
function colorKey(lib, v) {
  const pal = lib.palette;
  for (const [k, hex] of Object.entries(pal)) if (rgb565(hex) === v) return k;
  const free = [...PALETTE_KEYS].find(k => !pal[k]);
  if (free) { pal[free] = hex565(v); return free; }
  const [r, g, b] = hexRgb(hex565(v));
  const far = hex => hexRgb(hex).reduce((t, c, i) => t + (c - [r, g, b][i]) ** 2, 0);
  return Object.keys(pal).reduce((a, k) => far(pal[k]) < far(pal[a]) ? k : a);
}
const readPalette = (d, at) => Array.from({ length: 16 }, (_, i) => d[at + i * 2] | d[at + i * 2 + 1] << 8);
// clear: index 0 is see-through
function colorRows(d, at, pal, lib, clear) {
  return Array.from({ length: 8 }, (_, y) => {
    let r = '';
    for (let x = 0; x < 8; x++) {
      const v = x & 1 ? d[at + y * 4 + (x >> 1)] & 15 : d[at + y * 4 + (x >> 1)] >> 4;
      r += clear && !v ? '.' : colorKey(lib, pal[v]);
    }
    return r;
  });
}
const joinQuarters = q => [...q[0].map((r, y) => r + q[1][y]), ...q[2].map((r, y) => r + q[3][y])];

export function decodeStage(d, lib, tag) {
  const u16 = o => d[o] | (d[o + 1] << 8);
  const color = d[0] === 'C'.charCodeAt(0);
  if (!color && d[0] !== 'O'.charCodeAt(0)) throw new Error('not a stage file');
  const SH = u16(40);
  const nptr = (SH - 40) / 2;
  if (nptr !== 13 && nptr !== 14) throw new Error('unknown stage layout');
  const P = i => u16(40 + i * 2);
  const w = d[2], h = d[3], n = d[4];
  // tiles: art into the library (reusing identical art)
  const findOrAdd = (store, rows, base) => {
    const key = rows.join('/');
    for (const [k, v] of Object.entries(store)) if ((v.rows || v).join('/') === key) return k;
    let nm = base, i = 2;
    while (store[nm]) nm = base + '_' + i++;
    return nm;
  };
  const flags = Array.from(d.slice(P(3), P(3) + 16));
  const used = new Set();                          // tiles that are on the map
  for (let r = 0; r < n; r++) for (let j = 0; j < 42; j++) { const b = d[P(0) + r * 43 + j]; used.add(b >> 4); used.add(b & 15); }
  const tpal = color && readPalette(d, P(2)), spal = color && readPalette(d, P(2) + 32);
  // each piece of art: its rows, and its name if the library has it already
  const tileAt = i => color ? { rows: colorRows(d, P(2) + 64 + i * 32, tpal, lib, false) } : {
    rows: rowsFromBits(Array.from(d.slice(P(2) + i * 8, P(2) + i * 8 + 8))),
    hit: libIndex(lib).tile.get(Array.from(d.slice(P(2) + i * 8, P(2) + i * 8 + 8)).join(',')),
  };
  const spriteBytesLen = color ? 32 : 16;
  const spriteAt = at => {
    if (color) return { rows: colorRows(d, at, spal, lib, true) };
    const raw = Array.from(d.slice(at, at + 16));
    return { rows: sprite8(raw), hit: libIndex(lib).s8.get(raw.join(',')) };
  };
  const bigAt = at => {
    if (color) return { rows: joinQuarters([0, 1, 2, 3].map(q => colorRows(d, at + q * 32, spal, lib, true))) };
    const raw = Array.from(d.slice(at, at + 64));
    return { rows: sprite16(raw), hit: libIndex(lib).s16.get(raw.join(',')) };
  };
  const addSprite = ({ rows, hit }, name) => {
    if (hit) return hit;
    const nm = findOrAdd(lib.sprites, rows, name);
    if (!lib.sprites[nm]) lib.sprites[nm] = { size: rows.length, rows };
    return nm;
  };
  const tiles = [];
  const first = tileAt(0).rows.join();
  for (let i = 0; i < 15; i++) {
    const { rows, hit } = tileAt(i);
    const blank = (color ? !used.has(i) && rows.join() === first : rows.every(r => r === '........')) && flags[i] === TILE_FLAGS.solid;
    if (blank && i > 0) { tiles.push(null); continue; }
    const nm = hit || findOrAdd(lib.tiles, rows, `${tag}_tile${i + 1}`);
    if (!lib.tiles[nm]) lib.tiles[nm] = rows;
    tiles.push({ art: nm, flags: flagList(flags[i], TILE_FLAGS) });
  }
  while (tiles.length && tiles[tiles.length - 1] === null) tiles.pop();
  for (let i = 0; i < tiles.length; i++) if (!tiles[i]) tiles[i] = { art: 'blank', flags: ['solid'] };
  // rooms
  const map = Array.from({ length: h * 7 }, () => []);
  const dark = [], wind = {};
  for (let r = 0; r < n; r++) {
    const base = P(0) + r * 43;
    const rx = r % w, ry = Math.floor(r / w);
    for (let j = 0; j < 42; j++) {
      const b = d[base + j];
      for (const [k, t] of [[0, b >> 4], [1, b & 15]]) {
        const idx = j * 2 + k, y = Math.floor(idx / 12), x = idx % 12;
        map[ry * 7 + y][rx * 12 + x] = t.toString(16);
      }
    }
    const pr = d[base + 42];
    if (pr & 16) dark.push(r);
    if (pr & 32) wind[String(r)] = WIND[(pr >> 6) & 3];
  }
  // things
  const things = [];
  let q = P(1);
  let maxKind = 0;
  for (let r = 0; r < n; r++) {
    const cnt = d[q++];
    for (let k = 0; k < cnt; k++) {
      const t = d[q], x = d[q + 1], y = d[q + 2];
      q += 3;
      const gx = (r % w) * 12 + x, gy = Math.floor(r / w) * 7 + y;
      if (t >= THING_TYPES.npc) things.push({ type: 'npc', x: gx, y: gy, talker: t - THING_TYPES.npc });
      else if (TYPES[t]) things.push({ type: TYPES[t], x: gx, y: gy });
      if (t >= 1 && t <= 4) maxKind = Math.max(maxKind, t);
    }
  }
  // enemies
  const eg = P(4);
  const EL = spriteBytesLen * 2;
  for (let k = 0; k < 4; k++) if (d.slice(eg + k * EL, eg + k * EL + EL).some(v => v)) maxKind = Math.max(maxKind, k + 1);
  const enemies = [];
  for (let k = 0; k < maxKind; k++) {
    const art = [0, 1].map(f => addSprite(spriteAt(eg + k * EL + f * spriteBytesLen), `${tag}_enemy${k + 1}_${f}`));
    const def = d.slice(24 + k * 4, 28 + k * 4);
    enemies.push({ name: `ENEMY ${k + 1}`, art, behavior: BEH[def[0]] || 'walk', hp: def[1] || 1, speed: def[2], flags: flagList(def[3], ENEMY_FLAGS) });
  }
  const bossArt = [0, 1].map(f => addSprite(bigAt(P(5) + f * spriteBytesLen * 4), `${tag}_boss_${f}`));
  const scripts = [];
  for (let s = 0; s < 3; s++) {
    const out = [];
    for (let o = P(6 + s); d[o] !== 0xFF && o < d.length; o += 2) out.push([PAT[d[o]] || 'wait', d[o + 1]]);
    scripts.push(out);
  }
  while (scripts.length > 1 && JSON.stringify(scripts[scripts.length - 1]) === JSON.stringify(scripts[scripts.length - 2])) scripts.pop();
  const tx = i => (text(d, P(i)) || { s: '' }).s;
  // characters
  const talkers = [];
  if (nptr === 14) {
    let o = P(13);
    const cnt = d[o++];
    for (let i = 0; i < cnt; i++) {
      const nm = addSprite(spriteAt(o), `${tag}_char${i + 1}`);
      o += spriteBytesLen;
      const pages = [];
      const np = d[o++];
      for (let k = 0; k < np; k++) { const t = text(d, o); if (!t) break; pages.push(t.s); o = t.end; }
      talkers.push({ name: `CHARACTER ${i + 1}`, art: nm, pages });
    }
  }
  return {
    num: d[1], ours: nptr === 14,
    stage: {
      name: tx(9), intro: tx(10), bossText: tx(11), clear: tx(12), w, h, tiles, shut: d[9], pulse: d[10], dark, wind,
      start: { x: (d[5] % w) * 12 + d[6] / 8, y: Math.floor(d[5] / w) * 7 + (d[7] - 8) / 8 },
      map: map.map(r => r.join('')), things, talkers, enemies,
      boss: { name: 'BOSS', art: bossArt, hp: d[11], phase2: d[12], phase3: d[13], flags: flagList(d[14], BOSS_FLAGS), summon: d[15], speed: d[16], scripts },
    },
  };
}

// Oni's original text order (its data.inc), with the upgrade messages
const ONI_TEXTS = ['txt_title2', 'txt_title3', 'txt_title4', 'txt_title5', 'txt_bells', 'txt_gems', 'txt_intro1', 'txt_intro2', 'txt_intro3',
  'txt_key', 'txt_vessel', 'txt_stash', 'txt_shrine', 'txt_over', 'txt_ms0', 'txt_ms1', 'txt_ms2', 'txt_ms3', 'txt_ms4', 'txt_ending1', 'txt_ending2',
  'txt_done', 'txt_missing', 'txt_lowram', 'txt_unarc', 'txt_st_keys', 'txt_st_boss', 'txt_beaten', 'txt_awake', 'txt_st_gems', 'txt_st_next',
  'txt_st_katana', 'txt_st_shuri', 'txt_press', 'txt_paused'];

// where the 3x5 font is: the art is in front of it, the texts behind
function findFont(full) {
  const fontBytes = [];
  for (const ch of FONTORDER) fontBytes.push(...FONT[ch].map(x => bits(x + '.....', 'X')));
  outer: for (let i = 0; i + fontBytes.length <= full.length; i++) {
    for (let j = 0; j < fontBytes.length; j++) if (full[i + j] !== fontBytes[j]) continue outer;
    return i;
  }
  return -1;
}

// program body + data AppVar -> engine sprites and texts, if found
function decodeEngine(full, project, lib, notes) {
  const at = findFont(full);
  if (at < 0) { notes.push('The program\'s art and text could not be found, so the player sprites and messages are the editor\'s defaults.'); return; }
  const spStart = at - ENGINE_SPRITES.length * 16;
  if (spStart >= 0) {
    ENGINE_SPRITES.forEach((s, i) => {
      const raw = Array.from(full.slice(spStart + i * 16, spStart + i * 16 + 16));
      const hit = libIndex(lib).s8.get((s.outline === false ? 'plain:' : '') + raw.join(','));
      if (hit) { project.engineArt[s.name] = hit; return; }
      const rows = sprite8(raw, s.outline !== false);
      const nm = 'game_' + s.name;
      lib.sprites[nm] = { size: 8, rows };
      project.engineArt[s.name] = nm;
    });
  }
  // texts after the font
  const strings = [];
  let o = at + FONTORDER.length * 5;
  while (strings.length < 60) { const t = text(full, o); if (!t) break; strings.push(t.s); o = t.end; }
  if (strings.length >= ONI_TEXTS.length) {
    ONI_TEXTS.forEach((k, i) => { if (!k.startsWith('txt_ms')) project.texts[k] = strings[i]; });
    const ms = [(15), (35), (60), (90), (125), (165), (210)];
    const rw = [0, 1, 2, 1, 0, 1, 2];
    const tk = [0, 1, 2, 1, 3, 1, 4];
    project.milestones = ms.map((g, i) => ({ gems: g, reward: ['sword', 'heart', 'throw'][rw[i]], text: strings[14 + tk[i]] }));
    notes.push('Read the title, story, messages and upgrade texts from the program. The gem totals for upgrades are set to the Blade of the Nine Oni ones; check them under Game.');
  } else {
    const keys = ENGINE_TEXTS.filter(t => !t.combat).map(t => t.key);
    keys.forEach((k, i) => { if (strings[i] !== undefined) project.texts[k] = strings[i]; });
    notes.push('Read the messages from the program.');
  }
}

// The DATA file of a color game -> player and item art, texts, upgrades and
// the title picture.
function decodeColorData(d, project, ours, notes) {
  const at = findFont(d);
  if (at < 0) { notes.push('The art and text in the data file could not be found, so the player sprites and messages are the editor\'s defaults.'); return; }
  const gfx = at - 32 - 33 * 32, pal = readPalette(d, at - 32);
  if (gfx < 0) throw new Error('the data file is too short');
  COLOR_ENGINE_ORDER.forEach((name, i) => {
    const rows = colorRows(d, gfx + i * 32, pal, project, true);
    const old = project.sprites[project.engineArt[name]];
    if (old && old.rows.join() === rows.join()) return;
    project.sprites['game_' + name] = { size: 8, rows };
    project.engineArt[name] = 'game_' + name;
  });
  if (!ours) { notes.push('The title, story and messages of this game are kept in an order this editor does not know, so they are the editor\'s defaults.'); return; }
  // the two combat styles have different texts: the right one ends exactly
  // where the file does
  for (const combat of ['realtime', 'turn']) {
    const t = readColorTexts(d, at + FONTORDER.length * 5, combat);
    if (!t) continue;
    project.game.combat = combat;
    Object.assign(project.texts, t.texts);
    project.milestones = t.milestones;
    project.titlePicture = t.titlePicture;
    notes.push('Read the messages, upgrades and title picture from the data file.');
    return;
  }
  notes.push('The messages in the data file could not be read, so they are the editor\'s defaults.');
}
function readColorTexts(d, o, combat) {
  const texts = {};
  let bad = false;
  const next = () => { const t = text(d, o); if (!t) { bad = true; return ''; } o = t.end; return t.s; };
  for (const t of ENGINE_TEXTS) if ((!t.combat || t.combat === combat) && !COLOR_SKIP_TEXTS.includes(t.key)) texts[t.key] = next();
  if (combat === 'turn') {
    const m = next().split('\n').flatMap(l => [l.slice(0, 10).trim(), l.slice(10).trim()]);
    BATTLE_MENU.forEach((b, i) => { texts[b.key] = m[i] ?? b.def; });
  }
  const n = d[o++], table = o;
  o += n * 5;
  const milestones = [];
  for (let i = 0; i < n && !bad; i++) {
    const e = table + i * 5;
    milestones.push({ gems: d[e] | d[e + 1] << 8, reward: REWARD[d[e + 2]], text: next() });
  }
  // the title: 16 colors (0 is the menu's), then runs of pixels
  const tp = readPalette(d, o), px = [];
  for (o += 32; o < d.length; o++) for (let k = d[o] >> 4; k >= 0; k--) px.push(d[o] & 15);
  if (bad || px.length !== TITLE_W * TITLE_FULL || milestones.some(m => !m.reward)) return null;
  const row = y => px.slice(y * TITLE_W, (y + 1) * TITLE_W).map(v => Math.max(0, v - 1).toString(16)).join('');
  return { texts, milestones, titlePicture: { colors: tp.slice(1).map(hex565), rows: Array.from({ length: TITLE_H }, (_, y) => row(y)) } };
}

// library: art to match against by name (default: the starter art).
export function importCalcFiles(files, library = {}) {
  const vars = files.map(f => { try { return { ...readVarFile(f.bytes), file: f.name }; } catch (e) { return { error: e.message, file: f.name }; } });
  const notes = [];
  for (const v of vars) if (v.error) notes.push(`${v.file}: skipped (${v.error})`);
  const stages = [];
  const stageVars = vars.filter(v => !v.error && v.type === 0x15 && 'OC'.includes(String.fromCharCode(v.data[0])) && /ST[0-9A-Z]$/.test(v.name));
  const target = stageVars.some(v => v.data[0] === 'C'.charCodeAt(0)) ? 'color' : 'mono';
  if (target === 'color' && stageVars.some(v => v.data[0] === 'O'.charCodeAt(0))) throw new Error('some files are from a color game and some from a black and white one: pick the files of one game');
  const start = blankProject({ target });
  const lib = { tiles: { ...starterArt(start).tiles, ...library.tiles }, sprites: { ...starterArt(start).sprites, ...library.sprites }, palette: start.palette };
  let prefix = null;
  for (const v of stageVars) {
    try {
      const r = decodeStage(v.data, lib, 'st' + v.data[1]);
      stages.push(r);
      const m = /^(.*)ST[0-9A-Z]$/.exec(v.name);
      if (m && !prefix) prefix = m[1];
    } catch (e) { notes.push(`${v.name}: not read (${e.message})`); }
  }
  if (!stages.length) throw new Error('none of the files is a stage file of this engine');
  stages.sort((a, b) => a.num - b.num);
  const prog = vars.find(v => !v.error && (v.type === 0x06 || v.type === 0x05));
  const project = blankProject({ target, program: prog?.name || 'GAME', prefix: (prefix || 'GAM').slice(0, 4), title: prog?.name || 'Imported game', logo: (prog?.name || 'GAME').slice(0, 11) });
  project.stages = stages.map(s => s.stage);
  project.tiles = lib.tiles; project.sprites = lib.sprites;
  if (target === 'color') project.palette = lib.palette;
  const data = vars.find(v => !v.error && v.type === 0x15 && v.name === (prefix || '') + 'DATA') || vars.find(v => !v.error && v.type === 0x15 && /DATA$/.test(v.name));
  if (target === 'color') {
    if (data) decodeColorData(data.data, project, stages[0].ours, notes);
    else notes.push('No data file (…DATA.8xv) was picked, so the title, messages and player art are the editor\'s defaults.');
    notes.push('Colors the calculator files had merged stay merged.');
    return { project: normalizeProject(project), notes };
  }
  if (prog) {
    const body = prog.data.slice(2);              // after the AsmPrgm marker
    const full = new Uint8Array(body.length + (data ? data.data.length : 0));
    full.set(body); if (data) full.set(data.data, body.length);
    decodeEngine(full, project, project, notes);
    project.sprites = { ...project.sprites };
    if (!data) notes.push('No data file (…DATA.8xv) was picked, so some art and text may be missing.');
  } else notes.push('No program (.8xp) was picked, so the title, story and player art are the editor\'s defaults.');
  notes.push('Sprite outlines are guessed from the calculator data; touch up white (solid) pixels if something looks off.');
  return { project: normalizeProject(project), notes };
}
