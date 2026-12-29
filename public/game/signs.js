'use strict';
// Подсказки, с чем и как можно что-то сделать: значки над предметами и людьми, кнопки ходьбы для пальца.

// ---------- значки ----------
// У объекта: sign - что нарисовать, up - высота верха предмета над землёй. Без sign значок виден, только когда герой рядом
const SIGN = {
  hand: ['...#.#...', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '.#######.', '#.######.', '#########', '.#######.', '..#####..'],
  look: ['.........', '...###...', '.##...##.', '#..###..#', '#..###..#', '#..###..#', '.##...##.', '...###...', '.........'],
  fire: ['....#....', '....##...', '...###...', '..####.#.', '.#######.', '.###.###.', '.##...##.', '.##...##.', '..##.##..'],
  drop: ['...###...', '...###...', '...###...', '...###...', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  go: ['....#....', '....##...', '....###..', '########.', '#########', '########.', '....###..', '....##...', '....#....'],
};
const SIGN_FAR = { '#': '#a9b0bd' }, SIGN_NEAR = { '#': '#07090e' };
const SIGN_TOP = 47;                                               // рядом с героем значок поднимается над его головой

// x - середина в кадре, y - кончик хвостика. Ближний значок залит светом: кнопка под картинкой относится к нему
function drawSign(kind, x, y, on, tail = true, dir = 1) {
  const edge = on ? '#e8c27a' : '#5d6573', fill = on ? '#e8c27a' : '#0d1119';
  rect(g, edge, x - 6, y - 16, 13, 15); rect(g, edge, x - 7, y - 15, 15, 13);
  rect(g, fill, x - 6, y - 15, 13, 13);
  if (tail) { rect(g, edge, x - 1, y - 1, 3, 1); rect(g, edge, x, y, 1, 1); }
  put(g, SIGN[kind], on ? SIGN_NEAR : SIGN_FAR, x, y - 13, 4, dir);
}
function drawSigns() {
  const mine = near(), sway = Math.round(Math.sin(S.t * 3));
  const at = h => Math.round(h.x) - S.camX;
  for (const h of active()) if (h !== mine && h.sign && h.w) drawSign(h.sign, at(h), FLOOR - (h.tall || h.up), false);
  const way = SCENES[S.place].way?.();                             // куда вести: у края кадра. Это главное, «оставить» пока тусклое
  if (mine) drawSign(mine.sign || 'look', at(mine), FLOOR - Math.max(mine.tall || mine.up || 0, SIGN_TOP) + (way ? 0 : sway), !way);
  if (way) drawSign('go', way > 0 ? W - 12 + sway : 12 - sway, 92, true, false, way);
}

// ---------- палец ----------
const finger = matchMedia('(pointer: coarse)');                   // может смениться: планшет с клавиатурой
const padEl = document.getElementById('pad');
const markTouch = () => document.body.classList.toggle('touch', finger.matches);
finger.addEventListener('change', markTouch); markTouch();
for (const [id, code] of [['left', 'ArrowLeft'], ['right', 'ArrowRight']]) {
  const b = document.getElementById(id), up = () => { keys[code] = false; };
  b.addEventListener('pointerdown', e => { e.preventDefault(); initAudio(); keys[code] = true; });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) b.addEventListener(type, up);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
// Кнопки видны, пока герой может идти. Спрятанная кнопка не узнает, что палец убрали, поэтому клавиши отпускаем сами
function updatePad() {
  textEl.classList.toggle('weak', S.mode === 'play' && !S.lines.length && !!SCENES[S.place].way?.());
  const on = S.mode === 'play' && !S.lines.length && !S.sitting && !busy();
  if (on === padEl.classList.contains('on')) return;
  padEl.classList.toggle('on', on); if (!on && finger.matches) releaseKeys();
}
