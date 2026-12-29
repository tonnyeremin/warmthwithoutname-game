'use strict';
// Новый год в обеих сценах: ёлка, гирлянды, бумажные снежинки, колпак снеговика. Только рисунок.

const BULBS = ['#d0705a', '#e0b85e', '#7fb07c', '#7d9fc6'];
// Ёлка: x - ствол, y - земля, rows - высота кроны
function drawFir(ctx, x, y, rows) {
  rect(ctx, '#4a3f42', x - 1, y - 3, 2, 3);
  for (let i = 0; i < rows; i++) {
    const w = 1 + Math.floor(i % 7 * .9 + i * .42), top = y - 3 - rows + i;
    rect(ctx, '#33503f', x - w, top, w * 2, 1); rect(ctx, '#46684f', x - w, top, w, 1);
    if (i % 7 === 6) { rect(ctx, '#b3bac5', x - w, top, 3, 1); rect(ctx, '#98a0ad', x + w - 2, top, 2, 1); }
  }
}
const lampsOf = list => list.map(([x, y], i) => ({ x, y, i }));
// Лампочки горят по очереди: каждая четвёртая гаснет, волна идёт раз в полсекунды
function drawLamps(lamps, cam) {
  const wave = Math.floor(S.t * 2);
  for (const { x, y, i } of lamps) {
    const on = (i + wave) % 4 !== 0;
    g.globalAlpha = on ? 1 : .35; rect(g, BULBS[i % BULBS.length], x - cam, y, 1, 1);
    if (on) { g.globalAlpha = .22; rect(g, BULBS[i % BULBS.length], x - 1 - cam, y - 1, 3, 3); }
  }
  g.globalAlpha = 1;
}
const garland = (x, y, n, step, sag) => lampsOf(Array.from({ length: n }, (_, i) => [x + i * step, y + (i % 4 === 1 || i % 4 === 2 ? sag : 0)]));

// ---------- двор и подъезд ----------
const FIR_X = 420;
const FIR_LAMPS = lampsOf([[420, 124], [417, 128], [423, 131], [418, 134], [425, 137], [414, 139], [420, 141], [426, 144], [412, 145], [417, 147]]);
// Гирлянды в окнах дома: [колонка, этаж]. Горят и тогда, когда хозяева уже спят. Через одно - дугами и ёлочкой
let windowLamps = null;                                           // winPos есть только после yard.js
const hangLamps = () => [[1, 1], [2, 3], [4, 1], [3, 4], [6, 3], [7, 1], [8, 2], [10, 1], [11, 3], [13, 2]].flatMap(([c, f], n) => {
  const [x, y] = winPos(c, f), dots = n % 2 ? [[7, 2], [5, 5], [8, 6], [4, 9], [7, 10], [11, 9]] : [[1, 1], [3, 3], [6, 3], [8, 1], [11, 3], [13, 1], [2, 8], [6, 9], [11, 8]];
  return dots.map(([dx, dy], i) => ({ x: x + dx, y: y + dy, i: i + n }));
});
function drawYardLamps(cam) {
  drawLamps(windowLamps ??= hangLamps(), cam);
  const seen = l => Math.abs(l.x - S.x) > 8;                       // за спиной Кирпича лампочек не видно
  drawLamps(FIR_LAMPS.filter(seen), cam);
  if (seen({ x: FIR_X })) { rect(g, '#d0705a', FIR_X - 1 - cam, FLOOR - 33, 2, 2); rect(g, '#e8c27a', FIR_X - 1 - cam, FLOOR - 32, 1, 1); }
}
const FLAKE = ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'];
function drawPaperFlakes() { for (const [x, y] of [[205, 32], [223, 44], [208, 54]]) put(g, FLAKE, FLAKE_PAL, x, y); }
const FLAKE_PAL = { '#': '#c9cdd2' };

// ---------- остановка и ларёк ----------
const KIOSK_LAMPS = garland(730, FLOOR - 52, 17, 4, 1), ROOF_LAMPS = lampsOf([[780, 82], [778, 86], [782, 87], [779, 90]]);
const CAP = ['...rr....', '..rrrr...', '.rrrrrr..', 'wwwwwwww.', '.......ww'];
const CAP_PAL = { r: '#96504a', w: '#dfe4ea' };
function drawKioskLamps(cam) { drawLamps(KIOSK_LAMPS, cam); drawLamps(ROOF_LAMPS, cam); }
// Срубленная ёлка на плече: x, y - плечо, dir - куда идёт прохожий; комель впереди, макушка сзади
function drawCarriedFir(x, y, dir) {
  const px = (i, dy, h, col) => rect(g, col, x + dir * (13 - i), y + dy, 1, h);
  for (let i = 0; i < 4; i++) px(i, 0, 2, '#6b4c3e');
  for (let i = 4; i < 34; i++) {
    const half = Math.max(1, Math.round((34 - i) / 7 + (i % 5) * .5)), droop = Math.floor(i / 11);
    px(i, 1 - half + droop, half * 2, '#33503f'); px(i, 1 - half + droop, half, '#46684f');
    if (i % 9 === 0) px(i, 1 - half + droop, half * 2, '#8b8474');      // перевязана бечёвкой
  }
}
function drawCap(cam) { put(g, CAP, CAP_PAL, 481 - cam, FLOOR - 22); }
