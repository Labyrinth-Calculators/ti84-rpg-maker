// Color games for the TI-84 Plus C: palettes, 4-bit art, the title picture
// and the DATA file. The calculator draws with up to 16 colors at a time
// for each of: a stage's tiles, a stage's foes and characters, the
// player and items, and the title picture. Projects do not have to care:
// art can use every color of the project's palette, and when a group uses
// too many, the closest ones are merged here.
import { bits, checkRows, enc, FONT, FONTORDER, TEXT_W } from './art.js';
import { ENGINE_TEXTS, BATTLE_MENU, MILESTONE_REWARDS } from './defs.js';
import { DEFAULT_PALETTE, DEFAULT_SCREEN_COLORS } from './colorart.js';

export const isColor = project => project.game.target === 'color';
export const TARGETS = {
  mono: { label: 'TI-84 Plus / Silver Edition (black and white)', short: 'TI-84 Plus', screen: '96×64, black and white' },
  color: { label: 'TI-84 Plus C Silver Edition (color)', short: 'TI-84 Plus C', screen: '320×240, color' },
};
export const paletteOf = project => project.palette || DEFAULT_PALETTE;
export const PALETTE_KEYS = 'XoABCDEFGHIJKLMNOPQRSTUVWYZabcdefghijklmnpqrstuvwxyz0123456789';

export const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export function rgb565(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`"${hex}" is not a color like #30a0ff`);
  const [r, g, b] = hexRgb(hex);
  return (r >> 3) << 11 | (g >> 2) << 5 | b >> 3;
}
export function hex565(v) {
  const r = v >> 11, g = v >> 5 & 63, b = v & 31;
  return '#' + [r << 3 | r >> 2, g << 2 | g >> 4, b << 3 | b >> 2].map(x => x.toString(16).padStart(2, '0')).join('');
}
const dist = (a, b) => {
  const dr = (a >> 11) - (b >> 11), dg = ((a >> 5 & 63) - (b >> 5 & 63)) / 2, db = (a & 31) - (b & 31);
  return 3 * dr * dr + 6 * dg * dg + 2 * db * db;
};

// counts: Map of 565 color -> how often. At most n colors stay; the rest
// are merged into the nearest one. -> { colors, find: 565 -> index }
export function reduceColors(counts, n) {
  const live = [...counts].map(([c, k]) => ({ c, k, all: [c] }));
  while (live.length > n) {
    let best = Infinity, bi = 0, bj = 1;
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const d = (dist(live[i].c, live[j].c) + 1) * Math.min(live[i].k, live[j].k);
      if (d < best) { best = d; bi = i; bj = j; }
    }
    const [a, b] = live[bi].k >= live[bj].k ? [bi, bj] : [bj, bi];
    live[a].k += live[b].k; live[a].all.push(...live[b].all);
    live.splice(b, 1);
  }
  const at = new Map();
  live.forEach((l, i) => l.all.forEach(c => at.set(c, i)));
  return { colors: live.map(l => l.c), at };
}

function countColors(project, arts, tile) {
  const pal = paletteOf(project), counts = new Map();
  for (const rows of arts) for (const r of rows) for (const ch of r) {
    if (ch === '.' && !tile) continue;
    const hex = pal[ch === '.' ? 'o' : ch];
    if (!hex) throw new Error(`the art uses a color ("${ch}") that is not in the palette`);
    const c = rgb565(hex);
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  return counts;
}
export const colorsUsed = (project, arts, tile = false) => countColors(project, arts, tile).size;

// A palette for a group of art. first: the color of index 0, which means
// "see-through" in sprites; leave it out for tiles (all 16 are colors).
export function makePalette(project, arts, first) {
  const tile = first === undefined;
  const { colors, at } = reduceColors(countColors(project, arts, tile), tile ? 16 : 15);
  const pal = paletteOf(project), list = tile ? colors : [rgb565(first), ...colors];
  while (list.length < 16) list.push(0);
  const index = ch => ch === '.' && !tile ? 0 : at.get(rgb565(pal[ch === '.' ? 'o' : ch])) + (tile ? 0 : 1);
  return { list, bytes: list.flatMap(c => [c & 0xFF, c >> 8]), pack: rows => pack4(rows, index) };
}
function pack4(rows, index) {
  const out = [];
  for (const r of checkRows(rows, rows.length)) for (let x = 0; x < r.length; x += 2) out.push(index(r[x]) << 4 | index(r[x + 1]));
  return out;
}
// 16x16 -> its four 8x8 quarters
export const quarters = rows => [[0, 0], [0, 8], [8, 0], [8, 8]].map(([y, x]) => rows.slice(y, y + 8).map(r => r.slice(x, x + 8)));

export function screenColors(project) { return { ...DEFAULT_SCREEN_COLORS, ...(project.colors || {}) }; }

// ---------------------------------------------------------------- engine art
// The order color.asm expects (G_PLAYER, G_SWORD, G_ENT ...).
export const COLOR_ENGINE_ORDER = [
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => 'player_' + i), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => 'sword_' + i),
  'puff', 'heart', 'gem', 'key', 'vessel', 'bell', 'shuri0', 'shuri1', 'orb0', 'orb1', 'boulder0', 'boulder1', 'stash',
  'hud_full', 'hud_empty',
];
const blank = '........';
const WIND = [[blank, blank, blank, 'oooooo..', blank, blank, blank, blank], Array(8).fill(0).map((_, y) => y < 6 ? '...o....' : blank)];

function engineArts(project) {
  return COLOR_ENGINE_ORDER.map(k => {
    const s = project.sprites[project.engineArt[k]];
    if (!s) throw new Error(`missing sprite "${project.engineArt[k]}"`);
    if (s.size !== 8) throw new Error(`sprite "${project.engineArt[k]}" should be 8x8`);
    return s.rows;
  });
}
export const engineArtRows = engineArts;

// Which groups of art use more colors than the calculator shows at once
// (the closest ones are merged): [{ stage: index or null, what, used, max }]
export function colorNotes(project, groupsOf) {
  const out = [];
  const add = (stage, what, arts, max) => {
    let used = 0;
    try { used = colorsUsed(project, arts, max === 16); } catch { return; }
    if (used > max) out.push({ stage, what, used, max });
  };
  project.stages.forEach((st, i) => {
    let g; try { g = groupsOf(project, st); } catch { return; }
    add(i, 'tiles', g.tiles, 16); add(i, 'enemies, boss and characters', g.sprites, 15);
  });
  try { add(null, 'player and items', engineArts(project), 15); } catch { /* missing art is reported elsewhere */ }
  return out;
}
export const noteText = n => `${n.stage === null ? 'The' : `Stage ${n.stage + 1}'s`} ${n.what} use ${n.used} colors. The calculator shows ${n.max} at a time there, so the closest ones are merged.`;

// ---------------------------------------------------------------- title picture
export const TITLE_W = 160, TITLE_H = 72, TITLE_FULL = 120;       // each pixel is 2x2 on the LCD; the menu is below

function textPixels(text, scale, spacing, put) {
  [...text].forEach((ch, i) => (FONT[ch] || []).forEach((row, y) => [...row].forEach((c, x) => {
    if (c === 'X') for (let a = 0; a < scale; a++) for (let b = 0; b < scale; b++) put(i * spacing + x * scale + b, y * scale + a);
  })));
}

// Hills, the logo, the hero and the first boss, made from the project.
export function autoTitle(project) {
  const pal = paletteOf(project);
  const px = Array.from({ length: TITLE_H }, () => Array(TITLE_W));
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < TITLE_W && y < TITLE_H) px[y][x] = c; };
  const sky = ['#23408c', '#3866b4', '#5c94d4', '#90c4ec'];
  for (let y = 0; y < TITLE_H; y++) for (let x = 0; x < TITLE_W; x++) {
    const far = 47 - Math.round(6 * Math.sin(x / 17) + 3 * Math.sin(x / 7 + 1)), near = 58 - Math.round(3 * Math.sin(x / 23 + 2));
    px[y][x] = y >= near ? '#3f8f42' : y >= far ? '#2c6a56' : sky[Math.min(3, Math.floor((y + ((x + y) % 2 ? 2 : 0)) / 14))];
  }
  const logo = String(project.game.logo || '').toUpperCase().trim();
  const scale = logo.length <= 9 ? 4 : 3, sp = scale * 4, w = logo.length * sp - scale;
  const x0 = Math.floor((TITLE_W - w) / 2);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 2], [1, 2], [2, 1]]) textPixels(logo, scale, sp, (x, y) => set(x0 + x + dx, 8 + y + dy, '#1a1626'));
  textPixels(logo, scale, sp, (x, y) => set(x0 + x, 8 + y, y < scale * 2.5 ? '#fff0a8' : '#f4b83c'));
  const sub = String(project.texts.txt_title2 || '');
  const sx = Math.floor((TITLE_W - (sub.length * 4 - 1)) / 2);
  textPixels(sub, 1, 4, (x, y) => set(sx + x + 1, 32 + y, '#1a1626'));
  textPixels(sub, 1, 4, (x, y) => set(sx + x, 31 + y, '#fdfdf4'));
  const draw = (rows, x, y, s) => rows.forEach((r, yy) => [...r].forEach((c, xx) => {
    if (c !== '.') for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) set(x + xx * s + b, y + yy * s + a, pal[c]);
  }));
  const hero = project.sprites[project.engineArt.player_0]?.rows, boss = project.sprites[project.stages[0]?.boss?.art?.[0]]?.rows;
  if (hero) draw(hero, 26, 46, 3);
  if (boss) draw(boss, 100, 40, 2);
  return px;
}
// the title as 565 colors: at most 15, plus the menu's color
export function titlePicture(project) {
  const menu = rgb565(screenColors(project).menu);
  const own = project.titlePicture;
  let px;
  if (own) {
    if (own.rows?.length !== TITLE_H || own.rows.some(r => r.length !== TITLE_W)) throw new Error('the title picture is not 160x72');
    px = own.rows.map(r => [...r].map(c => own.colors[parseInt(c, 16)]));
  } else px = autoTitle(project);
  const counts = new Map();
  const v = px.map(r => r.map(h => { const c = rgb565(h); counts.set(c, (counts.get(c) || 0) + 1); return c; }));
  const { colors, at } = reduceColors(counts, 15);
  return { colors: [menu, ...colors], rows: v.map(r => r.map(c => at.get(c) + 1)) };
}
// A picture of any size's pixels (RGBA, already 160x72) -> titlePicture.
export function pictureFromRgba(data) {
  // photos have thousands of colors: round them until few enough are left to merge
  for (let drop = 0; ; drop++) {
    const half = drop ? 1 << (drop - 1) : 0, round = (v, bits) => Math.min((1 << bits) - 1, (v + half) >> drop << drop);
    const px = [], counts = new Map();
    for (let i = 0; i < TITLE_W * TITLE_H; i++) {
      const c = round(data[i * 4] >> 3, 5) << 11 | round(data[i * 4 + 1] >> 2, 6) << 5 | round(data[i * 4 + 2] >> 3, 5);
      px.push(c); counts.set(c, (counts.get(c) || 0) + 1);
    }
    if (counts.size > 400) continue;
    const { colors, at } = reduceColors(counts, 15), rows = [];
    for (let y = 0; y < TITLE_H; y++) rows.push(px.slice(y * TITLE_W, (y + 1) * TITLE_W).map(c => at.get(c).toString(16)).join(''));
    return { colors: colors.map(hex565), rows };
  }
}
function titleBytes(project) {
  const t = titlePicture(project);
  const flat = t.rows.flat();
  while (flat.length < TITLE_W * TITLE_FULL) flat.push(0);
  const out = [];
  while (t.colors.length < 16) t.colors.push(0);
  for (const c of t.colors) out.push(c & 0xFF, c >> 8);
  for (let i = 0; i < flat.length;) {
    let n = 1;
    while (n < 16 && flat[i + n] === flat[i]) n++;
    out.push((n - 1) << 4 | flat[i]);
    i += n;
  }
  return out;
}

// ---------------------------------------------------------------- DATA file
export const DRAW_SIZE = 768, OVL_SIZE = 531;
export const COLOR_SKIP_TEXTS = ['txt_title2', 'txt_lowram', 'txt_unarc'];      // in the picture, or fixed in color.asm

// Everything in the DATA file but the code: { inc: data.inc, bytes }.
// ovls = the number of overlays in front of it.
export function colorData(project, feat, ovls) {
  const at = 4 + DRAW_SIZE + ovls * OVL_SIZE;
  const bytes = [], L = ['; ---- generated by the RPG maker, do not edit ----', '; where things are in the DATA file'];
  const eq = (k, v) => L.push(`${k.padEnd(13)} equ ${v}`);
  const here = k => eq(k, at + bytes.length);
  eq('D_DRAW', 4); eq('D_OVL', 4 + DRAW_SIZE); eq('NOVL', ovls);
  here('D_GFX');
  const arts = [...engineArts(project), ...WIND];
  const pal = makePalette(project, arts, screenColors(project).back);
  for (const a of arts) bytes.push(...pal.pack(a));
  bytes.push(...pal.bytes);
  for (const ch of FONTORDER) bytes.push(...FONT[ch].map(x => bits(x + '.....', 'X')));
  const text = (k, v, ...lim) => { here(k); bytes.push(...enc(v, ...lim)); };
  for (const t of ENGINE_TEXTS) {
    if (t.combat && t.combat !== feat.combat || COLOR_SKIP_TEXTS.includes(t.key)) continue;
    let v = project.texts[t.key] ?? t.def;
    if (v === undefined) throw new Error(`missing engine text ${t.key}`);
    if (t.key === 'txt_bells') v = v.replace(/\/\d+$/, '/' + project.stages.length);
    text(t.key, v, t.w || TEXT_W, t.lines || 7, `the text "${t.label || t.key}"`);
  }
  if (feat.combat === 'turn') {
    const m = BATTLE_MENU.map(b => {
      const v = project.texts[b.key] ?? b.def;
      if (v.length > 9) throw new Error(`the battle menu choice "${v}" is longer than 9 characters`);
      return v;
    });
    text('txt_b_menu', m[0].padEnd(10) + m[1] + '\n' + m[2].padEnd(10) + m[3], 22, 2, 'the battle menu');
  }
  // gem upgrades: how many, then dw gems, db reward, dw message for each
  const ms = project.milestones || [];
  bytes.push(ms.length);
  here('D_MS');
  eq('NMS', ms.length);
  const table = bytes.length;
  bytes.push(...Array(ms.length * 5).fill(0));
  let last = 0;
  ms.forEach((m, i) => {
    if (MILESTONE_REWARDS[m.reward] === undefined) throw new Error(`unknown upgrade "${m.reward}"`);
    if (!(m.gems > last && m.gems <= 999)) throw new Error('gem upgrades must come at rising gem totals, up to 999');
    last = m.gems;
    const o = at + bytes.length;
    bytes.splice(table + i * 5, 5, m.gems & 0xFF, m.gems >> 8, MILESTONE_REWARDS[m.reward], o & 0xFF, o >> 8);
    bytes.push(...enc(m.text, TEXT_W, 7, `the upgrade message ${i + 1}`));
  });
  if (at + bytes.length > 0x4000) throw new Error('There is too much text in the game for the data file.');
  here('D_PIC');
  bytes.push(...titleBytes(project));
  return { inc: L, bytes };
}
