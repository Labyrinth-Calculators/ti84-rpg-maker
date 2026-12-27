// Export a project: generate the engine's include files, assemble it, pack
// the stages and wrap everything as TI-83+/84+ files.
import { assemble } from './asm.js';
import { genDataInc, packStage, makeVar } from './pack.js';
import { genConfigInc, genNamesInc, engineFeatures } from './config.js';
import { varNames, stageVarName, nameProblems } from './defs.js';
import { isColor, colorData, DRAW_SIZE, OVL_SIZE } from './color.js';

// Asm( refuses programs over 8 KB (internal size $2000, marker included).
export const ASM_LIMIT = 0x2000;
export const PROG_START = 0x9D93;

// engineFiles: { 'engine.asm': text, ... } (the engine sources, possibly a
// maker's own edited copies). Returns { files: [{name, file, bytes, kind}],
// bins: {...}, syms, report } or throws an Error with a readable message.
export async function buildProject(project, engineFiles, opts = {}) {
  const probs = nameProblems(project);
  if (probs.length) throw new Error(probs[0]);
  const feat = engineFeatures(project);
  const names = varNames(project);
  const title = project.game.title || names.program;
  if (isColor(project)) return buildColor(project, engineFiles, feat, names, title);
  const files = { ...engineFiles };
  files['data.inc'] = genDataInc(project, feat);
  files['config.inc'] = genConfigInc(project, feat);
  files['names.inc'] = genNamesInc(project);
  const res = await assemble(files, opts.main || 'engine.asm');
  if (!res.ok) throw new Error('The engine did not assemble:\n' + res.log);
  const { bin, syms } = res;
  const report = [];
  const ce = syms.code_end, split = syms.SPLIT, dataAt = syms.DATA_AT;
  const end = PROG_START + bin.length;
  report.push(`engine: ${bin.length} bytes, code ends at $${ce.toString(16).toUpperCase()}`);
  if (ce > 0xC000) throw new Error(`The engine code is too big: it ends at $${ce.toString(16)}, past $C000 (the calculator can't run code there). Remove features or shorten custom code.`);
  // Code may run on into the data part (it is copied in at start), but
  // the loader itself must sit in the program part.
  if ((syms.load_data_end || 0) > dataAt) throw new Error('The engine loader reaches past the split point: lower the code before load_data.');
  const prog = bin.slice(0, 2 + split), extra = bin.slice(2 + split);
  if (prog.length > ASM_LIMIT) throw new Error(`The program part is ${prog.length} bytes; Asm( runs at most ${ASM_LIMIT}.`);
  if (extra.length !== syms.DATA_LEN) throw new Error('internal: data length mismatch');
  if (end > 0xFFFF - 0x800) throw new Error('The engine and its data do not fit in RAM.');
  report.push(`program ${prog.length} bytes (limit ${ASM_LIMIT}), ${names.data} ${extra.length} bytes`);
  const out = [];
  const bins = { [names.program]: bin, [names.data]: extra };
  out.push({ name: names.program, file: names.program + '.8xp', kind: 'program', bytes: makeVar(prog, names.program, 0x06, false, title.slice(0, 42)) });
  out.push({ name: names.data, file: names.data + '.8xv', kind: 'data', bytes: makeVar(extra, names.data, 0x15, true, (title + ' art and text').slice(0, 42)) });
  addStages(project, packStages(project, feat), title, out, bins, report);
  return { files: out, bins, syms, report, names, split };
}

function packStages(project, feat) {
  return project.stages.map((st, i) => {
    try { return packStage(project, st, i + 1, feat); }
    catch (e) { throw new Error(`Stage ${i + 1} (${st.name}): ${e.message}`); }
  });
}
function addStages(project, packed, title, out, bins, report) {
  packed.forEach((sd, i) => {
    const vn = stageVarName(project, i + 1);
    bins[vn] = sd;
    out.push({ name: vn, file: vn + '.8xv', kind: 'stage', bytes: makeVar(sd, vn, 0x15, true, (title + ' stage ' + (i + 1)).slice(0, 42)) });
    report.push(`stage ${i + 1}: ${sd.length} bytes`);
  });
}

// ---------------------------------------------------------------- color
// TI-84 Plus C: color.asm is the program. Its drawing code (from DRAWCODE
// to draw_end) and the overlays go into the DATA file with the art and
// text, because code only runs below $C000 and programs load at $A60B.
export const COLOR_START = 0xA609, COLOR_TOP = 0xC000, MAX_DATA = 24000;

// the overlay list at the top of color.asm: "; OVERLAY 0 color_title.asm"
export function overlayFiles(source) {
  const list = [];
  for (const m of source.matchAll(/^;\s*OVERLAY\s+(\d+)\s+(\S+)/gm)) list[Number(m[1])] = m[2];
  for (let i = 0; i < Math.max(6, list.length); i++) if (!list[i]) throw new Error(`color.asm lists no OVERLAY ${i}`);
  return list;
}

// The engine files a project's calculator uses, the main one first.
export const mainFile = project => isColor(project) ? 'color.asm' : 'engine.asm';
export function engineFileNames(project, all, overrides = {}) {
  const main = mainFile(project);
  const other = n => isColor(project) ? n === 'engine.asm' : /^color(_\w+)?\.asm$/.test(n);
  return Object.keys(all).filter(n => !other(n) || overrides[n] !== undefined)
    .sort((a, b) => a === main ? -1 : b === main ? 1 : a.localeCompare(b));
}
// The include files made for each build, to look at.
export const GENERATED = ['config.inc', 'names.inc', 'data.inc'];
export function generatedFile(project, engineFiles, name) {
  const feat = engineFeatures(project);
  if (name === 'names.inc') return genNamesInc(project);
  if (name === 'config.inc') return genConfigInc(project, isColor(project) ? { ...feat, maxStage: Math.max(...packStages(project, feat).map(s => s.length)) } : feat);
  return isColor(project) ? colorData(project, feat, overlayFiles(engineFiles['color.asm']).length).inc.join('\n') : genDataInc(project, feat);
}

async function buildColor(project, engineFiles, feat, names, title) {
  const files = { ...engineFiles };
  if (!files['color.asm']) throw new Error('The color engine (color.asm) is missing.');
  const ovls = overlayFiles(files['color.asm']);
  const stages = packStages(project, feat);
  feat = { ...feat, maxStage: Math.max(...stages.map(s => s.length)) };
  const cd = colorData(project, feat, ovls.length);
  files['data.inc'] = cd.inc.join('\n') + '\n';
  files['config.inc'] = genConfigInc(project, feat);
  // the program and its DATA file must come from the same build: both
  // carry this number, made from everything that goes in
  let id = 7;
  const mix = b => { id = (id * 31 + b) & 0xFFFF; };
  cd.bytes.forEach(mix);
  for (const f of Object.keys(files).sort()) for (let i = 0; i < files[f].length; i++) mix(files[f].charCodeAt(i));
  files['config.inc'] = genConfigInc(project, { ...feat, dataId: id });
  files['names.inc'] = genNamesInc(project);
  const res = await assemble(files, 'color.asm');
  if (!res.ok) throw new Error('The engine did not assemble:\n' + res.log);
  const { bin, syms } = res;
  const drawLen = syms.draw_end - syms.DRAWCODE;
  if (drawLen > DRAW_SIZE) throw new Error(`The drawing code in color.asm is ${drawLen} bytes (at most ${DRAW_SIZE}).`);
  const over = syms.code_end - COLOR_TOP;
  if (over > 0) throw new Error(`The engine code is ${over} bytes too big: the calculator can't run code past $C000. Shorten custom code, or move some of it to an overlay (see the top of color.asm).`);
  const prog = bin.slice(COLOR_START - syms.DRAWCODE);
  const report = [`engine: ${prog.length} bytes, ${-over} bytes of code space left`, `drawing code ${drawLen} of ${DRAW_SIZE} bytes`];
  // the overlays, with the labels of the program (except the ways into them)
  const main = Object.entries(syms).filter(([k, v]) => !['COMBAT_RES', 'COMBAT_OVL'].includes(k) && !(v >= syms.stubs_begin && v < syms.stubs_end))
    .map(([k, v]) => `${k} equ ${v}`);
  files['color_main.inc'] = [...main, 'COMBAT_RES equ 0', 'COMBAT_OVL equ 1'].join('\n') + '\n';
  const data = [id & 0xFF, id >> 8, 0, 0, ...bin.slice(0, drawLen)];
  while (data.length < 4 + DRAW_SIZE) data.push(0);
  const overlays = [];
  for (const [i, f] of ovls.entries()) {
    if (files[f] === undefined) throw new Error(`color.asm lists the overlay ${f}, but there is no such file.`);
    const o = await assemble(files, f);
    if (!o.ok) throw new Error(`The engine did not assemble (overlay ${f}):\n` + o.log);
    if (o.bin.length > OVL_SIZE) throw new Error(`The overlay ${f} is ${o.bin.length} bytes (at most ${OVL_SIZE}).`);
    report.push(`overlay ${i} (${f}): ${o.bin.length} of ${OVL_SIZE} bytes`);
    overlays.push({ file: f, size: o.bin.length, syms: o.syms });
    data.push(...o.bin, ...Array(OVL_SIZE - o.bin.length).fill(0));
  }
  data.push(...cd.bytes);
  if (data.length > MAX_DATA) throw new Error(`The data file is ${data.length} bytes (at most ${MAX_DATA}). A simpler title picture makes it smaller.`);
  const extra = Uint8Array.from(data);
  report.push(`${names.data} ${extra.length} bytes`);
  const bins = { [names.program]: prog, [names.data]: extra };
  const out = [
    { name: names.program, file: names.program + '.8xp', kind: 'program', bytes: makeVar(prog, names.program, 0x06, false, title.slice(0, 42)) },
    { name: names.data, file: names.data + '.8xv', kind: 'data', bytes: makeVar(extra, names.data, 0x15, true, (title + ' art and text').slice(0, 42)) },
  ];
  addStages(project, stages, title, out, bins, report);
  // free RAM the calculator needs: the running copy and the work AppVar
  const ram = prog.length + syms.TMP_SIZE + 400;
  report.push(`needs about ${Math.ceil(ram / 1024)} KB of free RAM besides the program`);
  return { files: out, bins, syms, report, names, split: null, color: true, overlays, ram };
}
