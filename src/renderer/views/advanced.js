// Advanced: the engine's source, editable per project, and the raw project.
import { h, section, toast, modal } from '../ui.js';
import { buildProject, engineFileNames, mainFile, generatedFile, GENERATED } from '../../core/build.js';
import { isColor } from '../../core/color.js';

const ABOUT = {
  'engine.asm': 'The engine for the black and white calculators: title screen, drawing, text and files. It includes the shared files (flow, game, map ...).',
  'color.asm': 'The engine for the TI-84 Plus C: the color screen, drawing, text and files. It includes the shared files (flow, game, map ...) and lists the overlays.',
  'color_title.asm': 'Overlay: makes the work file and shows the title picture and its menu.',
  'color_status.asm': 'Overlay: the status screen (MODE).',
  'color_map.asm': 'Overlay: the map (GRAPH).',
  'color_pause.asm': 'Overlay: the pause box (ENTER).',
  'color_stage.asm': 'Overlay: loads a stage file.',
  'color_combat.asm': 'Overlay: the big part of the combat module (the battle screen, or the boss moves).',
  'vars.asm': 'The engine\'s variables, the stage header and the save layout.',
  'flow.asm': 'Stage start, the main loop, game over, stage clear and the ending.',
  'game.asm': 'The game itself: walking, tiles, doors, rooms, enemies on the field, shots, items and upgrades.',
  'status.asm': 'The status screen.',
  'map.asm': 'The map screen.',
  'keys.asm': 'Reads the keypad.',
  'rand.asm': 'Random numbers.',
  'combat_realtime.asm': 'Real-time combat: what happens when a sword or thrown weapon hits (he_one) and the boss\'s moves (ai_boss).',
  'combat_turn.asm': 'Turn-based combat: the battle screen and its menu (battle), first strikes (he_one), and a boss that waits (ai_boss).',
};

export function render(app, main) {
  const p = app.project, vs = app.viewState;
  const files = app.engine();
  const names = engineFileNames(p, app.engineFiles, p.engineOverrides);
  const extra = Object.keys(p.engineOverrides || {}).filter(n => !app.engineFiles[n]);
  const all = [...names, ...extra];
  vs.advFile = vs.advFile && all.includes(vs.advFile) ? vs.advFile : 'combat_' + (p.game.combat === 'turn' ? 'turn' : 'realtime') + '.asm';
  const cur = vs.advFile;
  main.append(h('h1', {}, 'Advanced'));
  main.append(h('p', { class: 'lead' }, 'For programmers: the engine is Z80 assembly, and every file of it can be changed for this game only. Your changes are saved in the project (and in its .zip), and the built-in engine stays as it was. The editor assembles it with pasmo every time you play or export.'));

  const out = h('pre', { class: 'report' });
  const ta = h('textarea', { class: 'code', spellcheck: 'false', wrap: 'off' });
  ta.value = files[cur] ?? '';
  const changed = n => p.engineOverrides?.[n] !== undefined;
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('\t', s, ta.selectionEnd, 'end'); }
  });
  ta.addEventListener('change', () => {
    app.change(pp => {
      if (ta.value === app.engineFiles[cur]) delete pp.engineOverrides[cur];
      else pp.engineOverrides[cur] = ta.value;
    });
    fileList();
  });
  const list = h('div', { class: 'filelist' });
  const fileList = () => {
    list.innerHTML = '';
    for (const n of all) list.append(h('button', { class: 'file' + (n === cur ? ' on' : ''), onclick: () => { vs.advFile = n; app.render(); } },
      n, changed(n) ? h('span', { class: 'badge' }, app.engineFiles[n] ? 'changed' : 'yours') : null));
    list.append(h('button', { class: 'small', onclick: async () => {
      const inp = h('input', { value: 'my_combat.asm' });
      const nm = await modal('New engine file', h('div', {}, inp, h('p', { class: 'hint' }, `Then include it from ${mainFile(p)} (for example: include "my_combat.asm").`)),
        [['Create', () => inp.value.trim(), 'primary'], ['Cancel', null]]);
      if (!nm || !/^[A-Za-z0-9_.-]+\.(asm|inc)$/.test(nm)) return nm && toast('Use a name like my_code.asm', 'error');
      app.change(pp => { pp.engineOverrides[nm] = '; ' + nm + '\n'; });
      vs.advFile = nm; app.render();
    } }, '+ New file'));
  };
  fileList();

  main.append(h('div', { class: 'advlayout' },
    h('div', { class: 'card' }, h('b', {}, 'Engine files'), list,
      h('p', { class: 'hint' }, 'Made for each build (read only): config.inc (rules and choices), names.inc (file names), data.inc (art and text).'),
      h('div', { class: 'toolrow col' },
        ['config.inc', 'names.inc', 'data.inc'].map(g => h('button', { class: 'small', onclick: () => {
          try {
            const feat = engineFeatures(p);
            const txt = g === 'config.inc' ? genConfigInc(p, feat) : g === 'names.inc' ? genNamesInc(p) : genDataInc(p, feat);
            modal(g, h('pre', { class: 'code view' }, txt));
          } catch (e) { toast(e.message, 'error'); }
        } }, 'View ' + g)))),
    h('div', { class: 'card' },
      h('div', { class: 'rowhead' }, h('h3', { class: 'mono' }, cur), h('div', { class: 'grow' }),
        h('button', { class: 'small', onclick: async () => {
          ta.dispatchEvent(new Event('change'));
          out.textContent = 'Assembling…';
          try { const r = await buildProject(app.project, app.engine()); out.textContent = '✓ Assembled.\n' + r.report.join('\n'); }
          catch (e) { out.textContent = e.message; }
        } }, 'Check (assemble)'),
        changed(cur) && app.engineFiles[cur] ? h('button', { class: 'small danger', onclick: () => {
          app.change(pp => { delete pp.engineOverrides[cur]; }, { rerender: true }); toast('Back to the built-in ' + cur);
        } }, 'Undo my changes to this file') : null,
        changed(cur) && !app.engineFiles[cur] ? h('button', { class: 'small danger', onclick: () => {
          app.change(pp => { delete pp.engineOverrides[cur]; }, { rerender: true });
        } }, 'Delete file') : null),
      ABOUT[cur] ? h('p', { class: 'hint' }, ABOUT[cur]) : null,
      ta, out)));

  main.append(section('How the engine fits together',
    h('ul', {},
      isColor(p) ? h('li', {}, 'Color games: color.asm is the program. Programs load at $A60B on this calculator, so only about 6.6 KB of code fits below $C000. The drawing code and the overlays (title, status, map, pause, stage loading, combat) are kept in the DATA file and copied to spare RAM when they are needed. An overlay can be up to 531 bytes and may use every label of color.asm.') : null,
      isColor(p) ? h('li', {}, 'Combat modules are assembled twice for color games: the parts in IF COMBAT_RES stay in memory, the parts in IF COMBAT_OVL go in the combat overlay. IF COLOR marks code that draws in color.') : null,
      h('li', {}, mainFile(p) + ' includes config.inc first. COMBAT_TURN in it picks combat_turn.asm or combat_realtime.asm (near code_end).'),
      h('li', {}, 'A combat module provides he_one (a foe was struck), ai_boss (the boss, each frame) and, for turn-based, battle. To write your own, copy one of them, change it, and change the IF near code_end in ' + mainFile(p) + ' to include yours' + (isColor(p) ? ' (and the one in color_combat.asm).' : '.')),
      h('li', {}, 'Code must end below $C000 (the calculator will not run code above it) ' + (isColor(p) ? '' : 'and the program part must stay under 8 KB for Asm(') + '. Check shows how much room is left.'),
      h('li', {}, 'Each stage file has a 68-byte header (see vars.asm) and 14 sections; the editor packs it from your maps.'),
      h('li', {}, 'Free RAM for your module: mod_ram (32 bytes). The engine\'s own variables are listed under ; ---- RAM layout.'))));

  const raw = h('textarea', { class: 'code small', spellcheck: 'false' });
  raw.value = JSON.stringify(p, null, 1);
  main.append(section('Project data (JSON)',
    h('p', { class: 'hint' }, 'Everything about the game as text. Edit with care; Apply checks it first.'),
    raw,
    h('button', { onclick: () => {
      try {
        const np = JSON.parse(raw.value);
        if (!np.game || !np.stages) throw new Error('needs game and stages');
        app.change(pp => { Object.keys(pp).forEach(k => delete pp[k]); Object.assign(pp, np); }, { rerender: true });
        toast('Applied');
      } catch (e) { toast('Not applied: ' + e.message, 'error', 6000); }
    } }, 'Apply')));
}
