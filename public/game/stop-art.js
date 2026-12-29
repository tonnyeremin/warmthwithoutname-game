'use strict';
// Сцена 2 «Остановка»: неподвижные слои, ларёк, окно старого дома, предметы, весь кадр. Люди в stop-folk.js, правила в stop.js.
// Состояние здесь не меняется, только читается.

const STOP_W = 820, WINDOW_X = 758;                   // WINDOW_X - середина окошка ларька
const L_KIOSK = lightSprite(150, 60, [200, 108, 24]);
const L_SOLO = lightSprite(19, 21, [190, 108, 48]), L_PAIR = lightSprite(32, 25, [205, 120, 52]);   // свет Кейра: на одного и на двоих

// ---------- неподвижные слои ----------
const [stopFar, sf] = layer(496, H), [stopL, sg] = layer(STOP_W, H);
const dither = (ctx, x, y, cols, v) => rect(ctx, cols[clamp(Math.floor(v + BAYER[(y & 3) * 4 + (x & 3)] / 16), 0, cols.length - 1)], x, y, 1, 1);

(function drawStopFar() {
  const r = rng(31), y0 = FLOOR;
  for (let y = 0; y < H; y++) for (let x = 0; x < 496; x++) dither(sf, x, y, ['#7a8496', '#858f9f', '#9099a8', '#9ba3b0', '#a7aeba'], y / 130 * 4);
  for (const [x, w, h] of [[-6, 70, 84], [74, 52, 62], [140, 84, 98]]) {
    rect(sf, '#727c8f', x, y0 - h, w, h); rect(sf, '#a7aeba', x, y0 - h, w, 1);
    for (let j = y0 - h + 6; j < y0 - 8; j += 8) for (let i = x + 4; i < x + w - 5; i += 7) rect(sf, r() < 1 / 12 ? '#8f99a9' : '#626c80', i, j, 3, 4);
  }
  // завод: труба без дыма, корпус с пилообразной крышей, пустые окна
  rect(sf, '#6a7487', 352, 18, 8, y0 - 18); rect(sf, '#7b859a', 352, 18, 2, y0 - 18); rect(sf, '#a7aeba', 351, 17, 10, 1);
  for (const y of [22, 31, 40]) rect(sf, '#7b6660', 352, y, 8, 4);
  rect(sf, '#6a7487', 371, 52, 5, y0 - 52); rect(sf, '#7b6660', 371, 56, 5, 3);
  rect(sf, '#6d778a', 330, y0 - 34, 166, 34);
  for (let k = 0; k < 7; k++) for (let i = 0; i < 20; i++) {
    const h = Math.floor(i * .6), x = 372 + k * 20 + i;
    rect(sf, '#727c8f', x, y0 - 40 - h, 1, 6 + h); rect(sf, '#a7aeba', x, y0 - 41 - h, 1, 1);
    if (i === 19) rect(sf, '#5d677b', x, y0 - 50, 1, 16);
  }
  for (let x = 334; x < 488; x += 9) { rect(sf, '#5d677b', x, y0 - 29, 6, 9); rect(sf, '#6d778a', x + 2, y0 - 29, 1, 9); rect(sf, '#6d778a', x, y0 - 25, 6, 1); }
  rect(sf, '#7b6660', 330, y0 - 34, 42, 1); rect(sf, '#a7aeba', 330, y0 - 35, 42, 1);
  // старый дом, на 34 px левее прежнего
  rect(sf, '#22293a', 262, 49, 6, 16);
  rect(sf, '#3d4451', 212, 79, 70, 73);
  for (let y = 82; y < y0; y += 4) rect(sf, '#343a48', 212, y, 70, 1);
  rect(sf, '#2b303d', 212, 79, 1, 73); rect(sf, '#2b303d', 281, 79, 1, 73);
  for (let i = 0; i < 20; i++) {
    const w = Math.round((i + 1) * 3.7), x = 247 - Math.floor(w / 2);
    rect(sf, '#353b49', x, 59 + i, w, 1); rect(sf, '#a7aeba', x, 59 + i, 2, 1); rect(sf, '#a7aeba', x + w - 2, 59 + i, 2, 1);
  }
  rect(sf, '#22293a', 245, 67, 5, 6);
  for (const x of [220, 240, 262]) {
    rect(sf, '#59606c', x - 2, 84, 13, 15); rect(sf, '#1a2030', x, 86, 9, 11); rect(sf, '#a7aeba', x - 2, 99, 13, 1);
  }
  rect(sf, '#523934', 220, 86, 9, 11); for (const y of [88, 91, 94]) rect(sf, '#6a4b40', 220, y, 9, 1);
})();

(function drawStop() {
  const r = rng(47), y0 = FLOOR;
  // край дома: те же панели, что во дворе
  sg.save(); sg.beginPath(); sg.rect(0, 0, 92, H); sg.clip();
  for (let c = 0; c < 4; c++) for (let f = -1; f < 6; f++) wallPanel(sg, r, c * COL - 8, y0 - 38 - f * FH);
  rect(sg, '#3f4552', 0, y0 - 11, 92, 11); rect(sg, '#343a47', 0, y0 - 11, 92, 1);
  for (let c = 0; c < 3; c++) for (let f = 1; f < 5; f++) windowFrame(sg, 1 + c * COL, y0 - 44 - f * FH);
  porch(sg, 40);
  rect(sg, '#2c313d', 90, 0, 2, y0);
  rect(sg, '#6d727b', 86, 0, 3, y0); rect(sg, '#4b4f59', 88, 0, 1, y0); for (const y of [38, 60, 120]) rect(sg, '#7b5140', 86, y, 3, 1);
  sg.restore();
  // бетонный забор
  for (let i = 0; i < 4; i++) {
    const x = 301 + i * 33;
    rect(sg, '#6b7280', x, y0 - 27, 33, 27);
    for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) { const a = x + 4 + k * 8 - (j & 1) * 2, b = y0 - 22 + j * 8; rect(sg, '#7d8490', a, b, 2, 1); rect(sg, '#7d8490', a - 1, b + 1, 1, 1); rect(sg, '#565d6a', a, b + 2, 2, 1); rect(sg, '#565d6a', a + 2, b + 1, 1, 1); }
    rect(sg, '#4e5562', x, y0 - 28, 1, 28); rect(sg, '#b6bcc7', x, y0 - 28, 33, 1);
  }
  rect(sg, '#4e5562', 432, y0 - 28, 1, 28); rect(sg, '#7b5140', 339, y0 - 25, 1, 12); rect(sg, '#7b5140', 409, y0 - 25, 1, 11);
  // навес: крыша, стена с мозаикой, стойки
  rect(sg, '#59606c', 225, y0 - 42, 74, 42);
  const bird = ['              ', ' b         b  ', ' bb      bbb  ', '  bbb  bbbb   ', '   bbbbbb     ', '    bbbb      ', '   bb bb      ', '  b           '];
  bird.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === ' ' && r() < .15) return;                // часть плиток выпала
    rect(sg, c === 'b' ? '#a7aeba' : i > 11 && j < 2 ? '#7b5140' : ['#4e6e70', '#5a7678', '#46616a', '#6d7f80'][Math.floor(r() * 4)], 232 + i * 3, y0 - 38 + j * 3, 2, 2);
  }));
  for (const x of [221, 299]) rect(sg, '#4e5562', x, y0 - 42, 4, 42);
  rect(sg, '#6b7280', 216, y0 - 47, 92, 5); rect(sg, '#4e5562', 216, y0 - 43, 92, 1); rect(sg, '#b6bcc7', 216, y0 - 49, 92, 2);
  for (const [x, h] of [[218, 4], [224, 7], [227, 3], [239, 5], [255, 3], [263, 6], [276, 4], [287, 8], [290, 4], [304, 7], [306, 4]]) { rect(sg, '#b6bcc7', x, y0 - 42, 1, h); if (h > 4) rect(sg, '#9aa6b8', x + 1, y0 - 42, 1, h - 3); }
  // лавка; на ней маленькое место без снега
  for (const x of [225, 245]) rect(sg, '#4e5562', x, y0 - 10, 2, 10);
  rect(sg, '#6b4c3e', 222, y0 - 12, 28, 2); rect(sg, '#b6bcc7', 222, y0 - 14, 9, 2); rect(sg, '#b6bcc7', 241, y0 - 14, 9, 2);
  // расписание
  rect(sg, '#4b4f59', 189, y0 - 46, 2, 46); rect(sg, '#4e6e70', 183, y0 - 52, 14, 8); rect(sg, '#a7aeba', 185, y0 - 50, 10, 1); rect(sg, '#a7aeba', 185, y0 - 48, 7, 1);
  rect(sg, '#a5a698', 184, y0 - 42, 12, 15); for (let y = y0 - 40; y < y0 - 29; y += 2) { rect(sg, '#6d6f68', 185, y, 3, 1); rect(sg, '#6d6f68', 190, y, 4, 1); }
  rect(sg, '#b6bcc7', 183, y0 - 53, 14, 1);
  // столб с объявлениями, край холодной стороны
  rect(sg, '#4a3f42', 412, 18, 4, y0 - 18); rect(sg, '#5b4e50', 412, 18, 1, y0 - 18); rect(sg, '#4a3f42', 402, 24, 24, 2); rect(sg, '#b6bcc7', 402, 23, 24, 1);
  for (const [x, y, w, h, c] of [[408, 41, 11, 13, '#a5a698'], [410, 24, 9, 10, '#a7aeba'], [409, 57, 7, 6, '#8f9088']]) {
    rect(sg, c, x, y0 - y, w, h); for (let k = 2; k < h - 4; k += 2) rect(sg, '#6d6f68', x + 1, y0 - y + k, w - 3 - (k & 2), 1);
    if (h > 6) for (let k = 0; k < w; k += 2) if (k !== 4) rect(sg, c, x + k, y0 - y + h, 1, 4);   // бахрома, один телефон оторван
  }
  // глухая стена, дальше хода нет
  rect(sg, '#59606c', 806, y0 - 70, 14, 70); rect(sg, '#4e5562', 806, y0 - 70, 1, 70); rect(sg, '#b6bcc7', 806, y0 - 71, 14, 1);
  // ларёк: витрина сверху и справа, окошко с длинной полкой
  rect(sg, '#4e6e70', 734, y0 - 52, 56, 52); for (let x = 740; x < 790; x += 6) rect(sg, '#46616a', x, y0 - 18, 1, 18);
  rect(sg, '#46616a', 734, y0 - 12, 56, 1); for (const x of [738, 751, 785]) rect(sg, '#7b5140', x, y0 - 3, 2, 3);
  rect(sg, '#6b7280', 728, y0 - 57, 68, 5); rect(sg, '#4e5562', 732, y0 - 53, 60, 1); rect(sg, '#b6bcc7', 728, y0 - 59, 68, 2);
  rect(sg, '#2b333c', 738, y0 - 50, 48, 11); rect(sg, '#2b333c', 746, y0 - 37, 24, 17); rect(sg, '#2b333c', 772, y0 - 37, 14, 17);
  rect(sg, '#8b9099', 736, y0 - 20, 36, 2); rect(sg, '#4e5562', 736, y0 - 18, 36, 1);
  drawFir(sg, 780, y0 - 58, 14);                      // ёлочка на крыше ларька
  // земля
  for (let y = y0; y < H; y++) for (let x = 0; x < STOP_W; x++) dither(sg, x, y, ['#b3bac5', '#a7aeba', '#98a0ad', '#858e9f'], (y - y0) / 28 * 3);
  const swept = x => Math.abs(x - 40) < 14 || (x > 100 && x < 182) || (x > 216 && x < 308) || x > 586;
  for (let x = 0, h = 2; x < STOP_W; x++) { if (r() < .18) h = clamp(h + (r() < .5 ? 1 : -1), 0, 4); if (!swept(x)) rect(sg, '#b3bac5', x, y0 - h, 1, h); }
  for (let x = 4; x < 584; x += 4 + r() * 5) rect(sg, '#8e97a6', x, y0 + 5 + Math.floor(r() * 4), 2 + r() * 2, 1);
  rect(sg, '#6f7889', 0, y0 + 17, STOP_W, 2); rect(sg, '#7d8698', 0, y0 + 22, STOP_W, 1);
  // у ларька снег растаял: мокрый асфальт, лужи, поддон
  for (let j = 0; j < 14; j++) for (let x = 574; x < 820; x++) {
    const edge = 116 - 3.2 * j - Math.abs(x - 698);
    if (edge / 7 > BAYER[(j & 3) * 4 + (x & 3)] / 16) rect(sg, r() < .8 ? '#4b4f59' : '#565d6a', x, y0 + j, 1, 1);
  }
  for (const [x, y, w] of [[616, 8, 15], [654, 6, 12], [700, 9, 22], [746, 8, 25], [776, 5, 8]]) { rect(sg, '#6b7788', x, y0 + y, w, 1); rect(sg, '#5d6a7c', x - 2, y0 + y + 1, w + 3, 1); }
  rect(sg, '#6b4c3e', 744, y0 + 2, 32, 2); rect(sg, '#523934', 744, y0 + 4, 32, 1); for (const x of [752, 760, 768]) rect(sg, '#523934', x, y0 + 2, 1, 2);
  // намёт под навесом
  for (let x = 225; x < 299; x++) { const h = Math.round(2 + 2 * Math.sin(x / 7) + Math.abs(x - 262) / 14); rect(sg, '#b3bac5', x, y0 - h, 1, h); }
  // теплотрасса, проталина под ней, картон
  const pipe = (x, y, w, h) => { rect(sg, '#6d727b', x, y, w, h); rect(sg, '#8b9099', x, y, w, 1); rect(sg, '#4b4f59', x, y + h - 1, w, 1); };
  for (const x of [112, 160]) rect(sg, '#3a3f4b', x, y0 - 20, 3, 20);
  rect(sg, '#6d727b', 108, y0 - 50, 6, 36); rect(sg, '#8b9099', 108, y0 - 50, 1, 36); rect(sg, '#4b4f59', 113, y0 - 44, 1, 36);
  pipe(92, y0 - 50, 22, 6); pipe(108, y0 - 20, 58, 7); pipe(108, y0 - 11, 58, 6); rect(sg, '#b6bcc7', 92, y0 - 52, 22, 2);
  rect(sg, '#b6bcc7', 109, y0 - 21, 15, 1); rect(sg, '#b6bcc7', 146, y0 - 21, 18, 1);
  rect(sg, '#523934', 126, y0 - 20, 18, 7); rect(sg, '#7b5140', 126, y0 - 19, 18, 2);
  rect(sg, '#6b7280', 164, y0 - 24, 16, 24); rect(sg, '#4e5562', 178, y0 - 24, 2, 24); rect(sg, '#b6bcc7', 163, y0 - 26, 18, 2);
  for (let j = 0; j < 9; j++) for (let x = 105; x < 166; x++) {
    const edge = 26 - 2.2 * j - Math.abs(x - 135);
    if (edge / 4 > BAYER[(j & 3) * 4 + (x & 3)] / 16) rect(sg, r() < .6 ? '#4b4a4c' : '#59544f', x, y0 + j, 1, 1);
  }
  rect(sg, '#7b6a5c', 121, y0 + 2, 22, 3); rect(sg, '#59544f', 121, y0 + 4, 22, 1);
})();

// ---------- ларёк ----------
const WRAPS = ['#8a5c4b', '#5f7a62', '#9a8150', '#7a6478', '#74828c', '#a5a698'];
const [shop, shg] = layer(48, 30);                    // левый верх: x = 738, y = FLOOR - 50
(function drawShop() {
  const r = rng(7), wrap = () => WRAPS[Math.floor(r() * WRAPS.length)];
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 11; i++) { const h = r() < .33 ? 2 : 3; rect(shg, wrap(), 2 + i * 4 + (i > 5 ? 1 : 0), 5 + j * 5 - h, 3, h); }
    rect(shg, '#4a3f42', 1, 5 + j * 5, 46, 1);
  }
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) rect(shg, wrap(), 36 + i * 4, 15 + j * 5, 3, 3);
    rect(shg, '#4a3f42', 35, 18 + j * 5, 12, 1);
  }
})();
// Окошко светится, поэтому рисуется поверх темноты
function drawKiosk(cam) {
  const x = WINDOW_X - cam, y0 = FLOOR;
  g.drawImage(shop, 738 - cam, y0 - 50);
  rect(g, '#ffc65c', x - 10, y0 - 35, 20, 13); rect(g, '#ffe09a', x - 8, y0 - 34, 8, 7);
  for (const i of [-10, 0, 9]) rect(g, '#d98f3c', x + i, y0 - 35, 1, 13);
  rect(g, '#6a4b40', x + 2, y0 - 30, 5, 8); rect(g, '#6a4b40', x + 3, y0 - 33, 3, 3);
}

// Рука выставляет стаканы по одному и каждый раз прячется обратно в окошко
const CUP_X = [738, 742, 746, 750], CUP_TIME = .35;
function drawCups(cam) {
  const y = FLOOR - 24;
  for (let i = 0; i < S.cups; i++) put(g, CUP, PAL_FOLK, CUP_X[i] - cam, y);
  if (S.handT < 0 || S.handT >= CUP_TIME * 4) return;
  const i = Math.floor(S.handT / CUP_TIME), hidden = Math.abs(S.handT / CUP_TIME - i - .5) * 2;
  g.save(); g.beginPath(); g.rect(734 - cam, y - 4, 33, 8); g.clip();
  put(g, HAND, PAL_FOLK, CUP_X[i] + 8 + Math.round(hidden * 12) - cam, y + 1, 0, -1);
  g.restore();
}

// ---------- окно старого дома ----------
const dots = (m, x, y, pal, a) => m.forEach((row, j) => [...row].forEach((c, i) => { if (pal[c] && a > BAYER[(j & 3) * 4 + (i & 3)] / 16) rect(g, pal[c], x + i, y + j, 1, 1); }));
function drawGirlWindow(farX) {
  const t = S.girlT; if (t < 0) return;
  rect(g, t < .33 ? '#1a2030' : t < .66 ? '#2a3446' : t < 1 ? '#3d4a61' : '#66748a', 240 - farX, 86, 9, 11);
  dots(t > S.tiltAt ? FIGURE_TILT : FIGURE, 242 - farX, 89, { x: '#171c28', o: '#8a8088' }, t - 1);
}

// ---------- кадр ----------
const mixHex = (a, b, t) => { const q = hex(b); return `rgb(${hex(a).map((v, i) => Math.round(v + (q[i] - v) * t))})`; };
const steps4 = v => Math.ceil(v * 4) / 4;             // свет меняется четырьмя ступенями
// Блики окошка в лужах: два пикселя из трёх
function drawReflections(cam) {
  for (const [x, dy, w] of [[619, 8, 5], [657, 6, 4], [704, 9, 12], [750, 8, 14]])
    for (let i = 0; i < w; i++) if (i % 3 < 2) rect(g, i & 1 ? '#7b6660' : '#a8703e', x + i - cam, FLOOR + dy, 1, 1);
}
function drawInHand(x, top) {
  if (S.pose === 'tea') put(g, CUP, PAL_KEIR, x, top + 14, -5, S.dir);
  if (S.sheet) rect(g, '#dedbcc', S.dir > 0 ? x + 11 : x - 15, top + 13, 4, 3);
}
function drawStopScene() {
  const cam = S.camX, farX = Math.round(cam * .35), y0 = FLOOR;
  g.drawImage(stopFar, -farX, 0); drawGirlWindow(farX);
  g.drawImage(stopL, -cam, 0);
  for (const p of S.passers) drawPasser(p, cam);
  put(g, SNOWMAN, PAL_FOLK, 475 - cam, y0 - 18); drawCap(cam);
  put(g, GOODS2, PAL_FOLK, 299 - cam, y0 - 5);
  drawBoxes(cam);
  for (const k of NAMES) if (k !== S.hand) drawPerson(k, cam);
  if (S.hand) drawPerson(S.hand, cam);
  for (const b of S.bits) if (b.t > 0) rect(g, b.col, b.x - cam, b.y, b.w, 1);
  const kx = Math.round(S.x) - cam, cold = coldStage();
  if (S.frozen > 0 && S.frozen < 1) drawChange(S.frozen, kx, y0 + 1, fromTop, (ctx, isNew, px, py) => drawKeir(px, py + 2, isNew ? FROZEN : 3, ctx));
  else drawInHand(kx, drawKeir(kx, y0 + 3, cold));

  const lights = [[L_HEAT, 135 - cam, y0 - 10, S.warmed ? .35 : .55], [L_KIOSK, 694 - cam, y0 - 20, .7]];
  const glow = GLOW[cold];
  if (S.solo > 0) lights.push([L_SOLO, S.x + S.dir * 3 - cam, y0 - 14, .8 * glow * steps4(S.solo)]);
  if (S.pair > 0) lights.push([L_PAIR, S.x + S.pairDx + S.dir * 2 - cam, y0 - 14, .9 * glow * steps4(S.pair)]);
  lightPass(mixHex('#b1bacd', '#a5aec0', clamp(S.girlT, 0, 1)), lights);

  drawKiosk(cam); drawKioskLamps(cam); drawCups(cam); drawReflections(cam);
  drawPuffs(cam);
  for (const s of snow) {                              // к ларьку снежинки не долетают
    const x = snowX(s, cam);
    if (s.i < 70 && !s.off && !(x + cam > 586 && s.y > y0 - 62)) rect(g, ['#a3abb8', '#bcc3cd', '#dfe4ea'][s.z], x, s.y, 1, 1);
  }
}
