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
// Значок - кнопка: signs помнит нарисованные в этом кадре, mouse - где указатель на картинке. Под указателем значок загорается
let signs = [], mouse = null;
const signAt = p => p && [...signs].reverse().find(s => Math.abs(p.x - s.x) <= 9 && p.y >= s.y - 18 && p.y <= s.y + 3);
function drawSigns() {
  const mine = near(), sway = Math.round(Math.sin(S.t * 3)), way = SCENES[S.place].way?.();
  const at = h => Math.round(h.x) - S.camX, list = [];
  for (const h of active()) if (h !== mine && h.sign && h.w) list.push({ kind: h.sign, x: at(h), y: FLOOR - (h.tall || h.up), press: () => go(h) });
  // куда вести: у края кадра. Это главное, «оставить» пока тусклое
  if (mine) list.push({ kind: mine.sign || 'look', x: at(mine), y: FLOOR - Math.max(mine.tall || mine.up || 0, SIGN_TOP), sway: way ? 0 : sway, on: !way, press: primary });
  if (way) list.push({ kind: 'go', x: way > 0 ? W - 12 : 12, y: 92, slide: sway * way, on: true, way, press: () => goTo(acrossX(way)) });
  signs = list;
  const over = signAt(mouse);
  for (const s of list) drawSign(s.kind, s.x + (s.slide || 0), s.y + (s.sway || 0), s.on || s === over, !s.way, s.way);
}
const onPicture = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * W, y: (e.clientY - b.top) / b.height * H }; };
cv.addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' ? onPicture(e) : null; });
cv.addEventListener('pointerleave', () => { mouse = null; });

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
