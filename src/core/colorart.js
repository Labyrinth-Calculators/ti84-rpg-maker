// The art a new color game (TI-84 Plus C) starts with: the same cast and
// tiles as starterart.js, under the same names, drawn in color for the RPG
// maker. None of it comes from another game, so makers can ship it, change
// it or throw it away.
// Every letter is a color of DEFAULT_PALETTE; '.' is see-through (sprites).
import { mirror, vflip } from './art.js';
import { STARTER_ENGINE_ART } from './starterart.js';

// 'X' and 'o' are black and white, so black and white art works as it is.
export const DEFAULT_PALETTE = {
  X: '#14121c', o: '#f8f8f0', 1: '#3b3f4f', 2: '#6a7186', 3: '#a2abbd', 4: '#d3dae6',
  a: '#1d4a2c', b: '#2f7d3c', c: '#5cb04a', d: '#9ad65c',
  e: '#1c2f6b', f: '#2c64c8', g: '#58a8f0', h: '#bfe8ff',
  i: '#6d1a2b', j: '#c62f3b', k: '#f0646a', l: '#f8b0b8',
  m: '#a84a1a', n: '#ee8a2c', p: '#ffc93c', q: '#fff2a0',
  r: '#3d2418', s: '#6b4226', t: '#9c6b3c', u: '#cfa068', v: '#ecd3a0', w: '#f2bf94',
  x: '#3b2260', y: '#7a45b5', z: '#b98be6', A: '#1d6f74', B: '#46c2b0',
  C: '#5a4a30', D: '#7d6a43', E: '#e4c884',
};

const art = (size, text) => {
  const rows = text.trim().split(/\s+/);
  if (rows.length !== size || rows.some(r => r.length !== size)) throw new Error('starter art is not ' + size + 'x' + size + ':\n' + text);
  return rows;
};
const T = text => art(8, text);
const S = text => ({ size: 8, rows: art(8, text) });
const B = text => ({ size: 16, rows: art(16, text) });
const of = rows => ({ size: rows.length, rows });
const transpose = rows => rows.map((_, x) => rows.map(r => r[x]).join(''));

const conv = T('21111112 32111123 13211231 11322311 21133112 32111123 13211231 11322311');

export const COLOR_TILES = {
  plain: T('oooooooo oooooooo oooooooo oooooooo oooooooo oooooooo oooooooo oooooooo'),
  grass: T('cccccccc cdcccccc ccccccbc cccccccc cccbcccc cccccccc cccccdcc cccccccc'),
  tallgrass: T('dcbdccbd bdbbdbbc bbabbabb cbcbcbcb cdcbdccb dbbdbbdb babbabbb bcbcbcbc'),
  flowers: T('cccccccc cckccccc ckpkccpc cckccppp ccbcccpc cccccccb coccdccc cccccccc'),
  path: T('uuuuuuuu uuvuuuuu uuuuuutu uuuuuuuu uuuuvuuu tuuuuuuu uuuuuvuu uuutuuuu'),
  sand: T('EEEEvEEE EEEEEEEE EEuEEEEE EEEEEEvE vEEEEEEE EEEEEuEE EEvEEEEE EEEEEEEE'),
  tree: T('ccbbbbcc cbddcbbc bddcbbca bdcbcbba abcbbbaa caabbaac ccarsacc ccbssbcc'),
  pine: T('cccbaccc ccbdbacc ccbbaacc cbdbbaac cabbaaac bdbbbbaa aaaaaaaa cccsrccc'),
  bush: T('cccccccc ccbbcbcc cbddbdbc bdcbdcba bccbccba abbcbbaa caaaaaac cccccccc'),
  rock: T('cccccccc cc3332cc c344322c 34432221 33222221 22222111 c211111c ccbbbbcc'),
  water: T('ffffffff fggfffff gffgffgg ffffffff ffffgfff ffggffff ggffggff ffffffff'),
  bridge: T('rrrrrrrr tututttu ssssssss tttututs ssssssss utttutts ssssssss rrrrrrrr'),
  fence: T('cccccccc ctcccscc uuttuutt csccrccc ctcccscc uuttuutt csccrccc cbcccbcc'),
  wall: T('33313333 32213222 22212222 11111111 33333331 22322221 22222221 11111111'),
  floor: T('44443444 43333433 43333433 33334333 44443444 43333433 43333433 33334333'),
  cavewall: T('sssrsssr rsstrsst srrsrrss tssrsssr rsrrtsrr ssrstssr srsssrrs rrrrrrrr'),
  door: T('rsssssss rtsttstr rtsttstr rppppppr rtsXXstr rtspXstr rtsttstr rrrrrrrr'),
  campfire: T('cccjcccc ccjnjccc cjnpnjcc cjpqpjcc cjnppnjc csjnjjsc cssrsssc ccrrrrcc'),
  stairs: T('44444444 33333333 11111111 44444444 33333333 11111111 44444444 33333333'),
  pit: T('22222222 21111112 1XXXXXX1 1XXXXXX1 1XXXXXX1 1XXXXXX1 1XXXXXX1 11111111'),
  lava: T('jnjjjnnj nppnjjjj jnnjjnjj jjjjnppn mjjjjnnj jjnjjjjm jnppnjjj jjnnjjnj'),
  ice: T('hhhhhhhh hohhhhgh hhohhhhh hhhohhhh hghhhohh hhhhhhoh hhhghhhh hhhhhhhh'),
  mud: T('DDDDDDDD DCCDDDDD DDDDDCDD DDDDCDCD DDDDDDDD DCDDDDDD CDCDDDCC DDDDDDDD'),
  lever: T('44443444 433334jj 43333sj3 3333s333 44222234 42112124 21111112 33334333'),
  crate: T('rsssssss rutttuts rtuttuts rttuutts rttuutts rtuttuts rutttuts rrrrrrrr'),
  conv_d: conv, conv_u: vflip(conv), conv_r: transpose(conv), conv_l: mirror(transpose(conv)),
};

const hero = T('..jjjj.. .jkkjjj. .jwwwwj. .wXwwXw. 3fwwwwf3 3ffppff3 .ffffff. .ss..ss.');
const heroStep = T('..jjjj.. .jkkjjj. .jwwwwj. .wXwwXw. 3fwwwwf3 3ffppff3 .ffffff. ..s..ss.');
const heroUp = T('..jjjj.. .jkjjjj. .jjjjjj. .jjjjjj. 3fjjjjf3 3ffeeff3 .ffffff. .ss..ss.');
const heroUpStep = T('..jjjj.. .jkjjjj. .jjjjjj. .jjjjjj. 3fjjjjf3 3ffeeff3 .ffffff. .ss..s..');
const heroLeft = T('..jjjj.. .jkjjjj. .wwwjjj. .Xwwwjj. .wwwfj.. 33fffe.. .ffffe.. .ss.ss..');
const heroLeftStep = T('..jjjj.. .jkjjjj. .wwwjjj. .Xwwwjj. .wwwfj.. 33fffe.. .ffffe.. ..sss...');
const bladeR = T('........ .p...... .p444443 so444443 .p333333 .p...... ........ ........');
const bladeDR = T('..p..... .p4..... p444.... ..4444.. ...44434 ....443. .....333 ....4.33');
const bladeDown = transpose(bladeR);

export const COLOR_SPRITES = {
  slime0: S('........ ........ ..eeee.. .ehhhge. ehXgXgge egggggge .eeeeee. ........'),
  slime1: S('........ ........ ........ .eeeeee. ehXgXgge egggggge eeeeeeee ........'),
  bat0: S('x......x xy....yx xzy..yzx xyyxxyyx .xpyypx. ..xyyx.. ...xx... ........'),
  bat1: S('........ ........ ..xxxx.. .xyyyyx. xyypypyx xzy..yzx xy....yx x......x'),
  skeleton0: S('..444... .4oooo.. .XoXo3.. ..ooo... 33o4o33. ..4o4... .33.33.. .3...3..'),
  skeleton1: S('..444... .4oooo.. .XoXo3.. ..ooo... 33o4o33. ..4o4... ..3.3... ..3.3...'),
  goblin0: S('........ d..dd..d .ddddda. .dpddpa. ..dXXa.. .dtttta. .atttta. .a....a.'),
  goblin1: S('........ d..dd..d .ddddda. .dpddpa. ..dXXa.. .dtttta. .atttta. ..a..a..'),
  ghost0: S('..hhhh.. .hoooog. hoXooXog hooooohg hooXXohg hoooohhg hohohhgg h.h..g.g'),
  ghost1: S('..hhhh.. .hoooog. hoXooXog hooooohg hooXXohg hoooohhg hhohhhgg .hh.gg.g'),
  eye0: S('.333332. 34444432 34oooo32 3ooXXoo2 34oooo32 34433322 22222211 .1....1.'),
  eye1: S('.333332. 34444432 34oooo32 3ojXXjo2 34oooo32 34433322 22222211 .1....1.'),
  golem0: B(`
    ....33333332....
    ...3444433332...
    ...34nn33nn32...
    ...34np33pn32...
    ...3333333322...
    ...3311111122...
    ..222333322211..
    .23322222222321.
    2433323bb3233321
    2333223bb3222331
    2332.222222.2321
    .22.23333321.21.
    ....2332.332....
    ...2332..2332...
    ...2221..2221...
    ................`),
  golem1: B(`
    ....33333332....
    ...3444433332...
    ...3444333332...
    ...34nn33nn32...
    ...3333333322...
    ...3311111122...
    ..222333322211..
    .23322222222321.
    2433323dd3233321
    2333223dd3222331
    2332.222222.2321
    .22.23333321.21.
    ....2332.332....
    ..2332....2332..
    ..2221....2221..
    ................`),
  slimeking0: B(`
    .....p.pp.p.....
    .....pppppp.....
    ....xxpjjpxx....
    ...xzzzzyyyyx...
    ..xzzXXyyXXyyx..
    ..xzyXoyyXoyyx..
    .xzzyyyyyyyyyyx.
    .xzyyyyyyyyyyyx.
    xzzyyyyyyyyyyyxx
    xzyyyXXXXXXyyyxx
    xzyyyyijjiyyyyxx
    xyyyyyyyyyyyyyxx
    .xyyyyyyyyyxxxx.
    ..xxxxxxxxxxxx..
    ................
    ................`),
  slimeking1: B(`
    ................
    .....p.pp.p.....
    .....pppppp.....
    ....xxpjjpxx....
    ...xzzzzyyyyx...
    ..xzzXXyyXXyyx..
    ..xzyXoyyXoyyx..
    .xzzyyyyyyyyyyx.
    .xzyyyyyyyyyyyx.
    xzzyyyyyyyyyyyxx
    xzyyyXXXXXXyyyxx
    xzyyyyijjiyyyyxx
    xyyyyyyyyyyyyyxx
    xyyyyyyyyyyxxxxx
    xxxxxxxxxxxxxxxx
    ................`),
  villager: S('..3333.. .34ww43. .wXwwXw. .4wwww4. .t4444t. wttttttw .tttttt. .rr..rr.'),
  wizard: S('...y.... ..yzy... .yyyzy.. yyppyyy. .wXwXw.. .ooooo.. zyoooyz. yyyyyyy.'),
  sign: S('ssssssss uvvvvvvt urrrrrvt uvvvvvvt urrrvvvt tttttttt ...st... ...st...'),
  hero_0: of(hero), hero_1: of(heroStep), hero_2: of(heroUp), hero_3: of(heroUpStep),
  hero_4: of(heroLeft), hero_5: of(heroLeftStep), hero_6: of(mirror(heroLeft)), hero_7: of(mirror(heroLeftStep)),
  blade_0: of(bladeDown), blade_1: of(vflip(bladeDown)), blade_2: of(mirror(bladeR)), blade_3: of(bladeR),
  blade_4: of(vflip(mirror(bladeDR))), blade_5: of(vflip(bladeDR)), blade_6: of(mirror(bladeDR)), blade_7: of(bladeDR),
  spark0: S('........ ...p.... ..pop... .pooop.. ..pop... ...p.... ........ ........'),
  spark1: S('........ .n...n.. ..p.p... ...o.... ..p.p... .n...n.. ........ ........'),
  poof: S('.4.o.4.. 4.....4. ...o.... o.ooo.o. ...o.... 4.....4. .4.o.4.. ........'),
  heart: S('........ .jj..jj. jkkjjjjj jkojjjjj .jjjjjj. ..jjjj.. ...jj... ........'),
  gem: S('........ .ooggg.. ooggfgf. gggffff. .gogff.. ..gff... ...f.... ........'),
  key: S('........ .pp..... p..p.... p..ppppp .pp..p.p ........ ........ ........'),
  vessel: S('.jj.jj.. jkkjjjj. jkojjjj. jjpppjj. .jjpjj.. ..jjj... ...j.... ........'),
  crystal: S('...o.... ..oo.... .oogo... .ooggf.. .oggff.. ..ggf... ...f.... ........'),
  hud_heart: S('.jj.jj.. jkkjjjj. jkjjjjj. .jjjjj.. ..jjj... ...j.... ........ ........'),
  hud_nothing: S('.22.22.. 2..2..2. 2.....2. .2...2.. ..2.2... ...2.... ........ ........'),
  shot0: S('........ ..nnn... .noopn.. .noopn.. .nppnn.. ..nnn... ........ ........'),
  shot1: S('........ ..j.j... .joopj.. ..oop... .jppnj.. ..j.j... ........ ........'),
  boulder0: S('..3332.. .344322. 34433222 34332222 33322222 23222222 .222222. ..2222..'),
  boulder1: S('..3322.. .332222. 33222322 32234322 32233222 22222222 .222222. ..2222..'),
  chest: S('........ .tttttt. twwwwwwt ssspppss tttpXptt twwwwwwt ssssssss ........'),
};

export const COLOR_ENGINE_ART = { ...STARTER_ENGINE_ART };

// Colors of the message boxes, the map and the space around the game.
export const DEFAULT_SCREEN_COLORS = {
  back: '#101820', panel: '#1b3344', line: '#e0b050', head: '#ffd878', text: '#f4f4ec', room: '#3f7088', mark: '#e8503c', menu: '#14243a',
};
export const SCREEN_COLOR_INFO = {
  back: 'Around the game screen, behind the hearts', panel: 'Message boxes and battles', line: 'Frames and map lines', head: 'First line of a message',
  text: 'Text and numbers', room: 'Rooms on the map', mark: 'The player\'s room on the map', menu: 'Title screen menu',
};
