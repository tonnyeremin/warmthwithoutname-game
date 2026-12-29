'use strict';
// Сцена 1: двор и подъезд. Рисунок, объекты с репликами, логика, отрисовка.

// ---------- двор ----------
const YARD_W = 800, BX = 330, COL = 32, FH = 27, DOOR_X = 602;
const RADIATOR_X = 218;                               // батарея в подъезде: здесь Кейр греется и спит
const LIT = { col: 5, row: 2 };                       // единственное тёплое окно
const winPos = (c, r) => [BX + 9 + c * COL, FLOOR - 30 - r * FH - 14];
const windows = [];
const [yard, yg] = layer(YARD_W, H), [far, fg] = layer(520, H);

// части панельного дома: из них же собран край дома на остановке
function wallPanel(ctx, r, x, y) {
  const shade = ['#59606c', '#555c68', '#5e6470', '#525a67'][Math.floor(r() * 4)];
  rect(ctx, shade, x, y, COL, FH);
  for (let k = 0; k < 26; k++) rect(ctx, r() < .5 ? '#4e5562' : '#666c77', x + r() * COL, y + r() * FH, 1, 1);
  rect(ctx, '#3d4451', x, y, COL, 1); rect(ctx, '#3d4451', x, y, 1, FH);
  if (r() < .3) { const sx = x + 2 + r() * 26, l = 6 + r() * 16; rect(ctx, '#6a4b40', sx, y + 1, 1, l); rect(ctx, '#5b4a48', sx + 1, y + 1, 1, l * .6); }
}
function windowFrame(ctx, x, y) {
  rect(ctx, '#363c49', x - 1, y - 1, 17, 16);
  rect(ctx, '#9097a2', x - 1, y + 15, 17, 1);           // снег на отливе
  rect(ctx, '#171c28', x, y, 15, 14);
  rect(ctx, '#232a39', x + 1, y + 1, 4, 5);
  rect(ctx, '#474e5b', x + 9, y, 1, 14); rect(ctx, '#474e5b', x + 9, y + 5, 6, 1);
}
function porch(ctx, x) {
  const y0 = FLOOR;
  rect(ctx, '#3a404d', x - 15, y0 - 38, 30, 38);
  rect(ctx, '#3c2c2b', x - 9, y0 - 36, 18, 36);
  rect(ctx, '#523934', x - 8, y0 - 35, 16, 34);
  rect(ctx, '#3c2c2b', x - 5, y0 - 31, 10, 11); rect(ctx, '#3c2c2b', x - 5, y0 - 15, 10, 10);
  rect(ctx, '#9a8f7c', x + 5, y0 - 18, 1, 5);
  rect(ctx, '#838a95', x + 11, y0 - 21, 3, 6); rect(ctx, '#2a2f3a', x + 12, y0 - 19, 1, 1);
  rect(ctx, '#707681', x - 20, y0 - 43, 40, 4); rect(ctx, '#aeb5c0', x - 20, y0 - 45, 40, 2);
  rect(ctx, '#c9ced6', x - 13, y0 - 26, 3, 5); rect(ctx, '#a8adb6', x - 13, y0 - 22, 3, 1);
}

// мелкие буквы, выцарапанные по пикселю
const GLYPH = {
  'В': ['##.', '#.#', '##.', '#.#', '##.'], 'А': ['.#.', '#.#', '###', '#.#', '#.#'], 'С': ['.##', '#..', '#..', '#..', '.##'], 'Я': ['.##', '#.#', '.##', '#.#', '#.#'],
  'Ц': ['#.#.', '#.#.', '#.#.', '####', '...#'], 'О': ['.#.', '#.#', '#.#', '#.#', '.#.'], 'Й': ['.##.', '#..#', '#.##', '##.#', '#..#'], 'Ж': ['#.#.#', '.###.', '..#..', '.###.', '#.#.#'],
  'И': ['#..#', '#..#', '#.##', '##.#', '#..#'], ' ': ['..', '..', '..', '..', '..'],
};
function scratch(ctx, col, text, x, y) {
  for (const ch of text) { GLYPH[ch].forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') rect(ctx, col, x + i, y + j, 1, 1); })); x += GLYPH[ch][0].length + 1; }
}

(function drawFar() {
  const r = rng(5);
  const sky = ['#10141f', '#131826', '#171d2c', '#1c2333', '#22293a'];
  for (let y = 0; y < H; y++) for (let x = 0; x < 520; x += 1) {
    const v = y / 150 * 4 + BAYER[(y & 3) * 4 + (x & 3)] / 16;
    fg.fillStyle = sky[clamp(Math.floor(v), 0, 4)]; fg.fillRect(x, y, 1, 1);
  }
  for (const [x, w, h] of [[-10, 90, 78], [96, 44, 104], [160, 120, 66], [300, 40, 110], [350, 130, 74]]) {
    rect(fg, '#1a2030', x, FLOOR - h, w, h);
    rect(fg, '#242b3c', x, FLOOR - h, w, 1);
    for (let j = FLOOR - h + 6; j < FLOOR - 8; j += 8) for (let i = x + 4; i < x + w - 5; i += 7)
      rect(fg, r() < 0.05 ? '#4b4a48' : '#141926', i, j, 3, 4);
  }
  // труба котельной
  rect(fg, '#1d2333', 284, 30, 6, 120); rect(fg, '#4a2f2c', 284, 34, 6, 3); rect(fg, '#4a2f2c', 284, 44, 6, 3);
})();

(function drawYard() {
  const r = rng(11), y0 = FLOOR;
  // дом
  rect(yg, '#59606c', BX, 0, YARD_W - BX, y0);
  for (let c = 0; c * COL + BX < YARD_W; c++) for (let f = -1; f < 6; f++) {
    const x = BX + c * COL, y = y0 - 38 - f * FH;
    wallPanel(yg, r, x, y);
  }
  rect(yg, '#3f4552', BX, y0 - 11, YARD_W - BX, 11);     // цоколь
  rect(yg, '#343a47', BX, y0 - 11, YARD_W - BX, 1);
  rect(yg, '#2c313d', BX, 0, 2, y0);
  const dc = Math.floor((DOOR_X - BX) / COL);
  for (let c = 0; c * COL + BX + 26 < YARD_W; c++) for (let f = 0; f < 5; f++) {
    if (c === dc && f === 0) continue;
    const [x, y] = winPos(c, f);
    windowFrame(yg, x, y);
    const isLit = c === LIT.col && f === LIT.row;
    if (isLit || (r() < .33 && c !== dc)) windows.push({ x, y, lit: isLit, on: true, tone: Math.floor(r() * 3) });
    if (!isLit && r() < .12) { rect(yg, '#3d4451', x + 1, y + 17, 13, 6); rect(yg, '#6a4b40', x + 1, y + 22, 13, 1); }
  }
  porch(yg, DOOR_X);
  // гаражи
  for (let i = 0; i < 3; i++) {
    const x = -14 + i * 42;
    rect(yg, ['#4a3a38', '#3e4a4c', '#54423b'][i], x, y0 - 34, 41, 34);
    rect(yg, '#2c2c34', x + 5, y0 - 27, 31, 27);
    rect(yg, ['#5f4238', '#465557', '#6b4a3c'][i], x + 6, y0 - 26, 14, 26);
    rect(yg, ['#593e36', '#425052', '#644539'][i], x + 21, y0 - 26, 14, 26);
    for (let k = 0; k < 22; k++) rect(yg, '#7b5140', x + 6 + r() * 28, y0 - 3 - r() * r() * 22, 1, 1 + r() * 2);
    rect(yg, '#a3aab6', x - 1, y0 - 37, 43, 3); rect(yg, '#c1c7d0', x + 3, y0 - 38, 30, 1);
  }
  // теплотрасса на опорах
  for (const x of [128, 166]) rect(yg, '#3a3f4b', x, y0 - 40, 3, 40);
  for (const y of [44, 37]) {
    rect(yg, '#6d727b', 112, y0 - y, 74, 5); rect(yg, '#8b9099', 112, y0 - y, 74, 1); rect(yg, '#4b4f59', 112, y0 - y + 4, 74, 1);
    for (let k = 118; k < 184; k += 13) rect(yg, '#7b5140', k, y0 - y, 1, 5);
  }
  rect(yg, '#6d727b', 182, y0 - 44, 5, 44); rect(yg, '#4b4f59', 186, y0 - 44, 1, 44);
  rect(yg, '#aeb5c0', 112, y0 - 46, 74, 2);
  // тополь
  (function branch(x, y, a, l, w) {
    for (let i = 0; i < l; i++) { x += Math.cos(a); y += Math.sin(a); rect(yg, '#23242d', x, y, w, w); if (i % 3 === 0 && Math.abs(Math.cos(a)) > .4) rect(yg, '#8c94a1', x, y - 1, 1, 1); }
    if (l > 6) { const n = l > 20 ? 3 : 2; for (let i = 0; i < n; i++) branch(x, y, a + (r() - .5) * 1.7, l * (.55 + r() * .2), Math.max(1, w - 1)); }
  })(296, y0, -Math.PI / 2, 46, 4);
  // фонарь
  rect(yg, '#2b303b', 384, y0 - 92, 2, 92); rect(yg, '#2b303b', 368, y0 - 92, 18, 2); rect(yg, '#dfe8ee', 367, y0 - 90, 8, 2);
  rect(yg, '#363c49', 382, y0 - 8, 6, 8);
  // лавка у подъезда
  rect(yg, '#6b4c3e', 534, y0 - 10, 30, 2);
  for (const x of [537, 559]) rect(yg, '#2b303b', x, y0 - 14, 2, 14);
  rect(yg, '#6b4c3e', 534, y0 - 22, 30, 8); rect(yg, '#523934', 534, y0 - 15, 30, 1); scratch(yg, '#a49c8b', 'ВАСЯ', 541, y0 - 21);
  rect(yg, '#b6bcc7', 534, y0 - 12, 30, 2);
  // снег на земле
  rect(yg, '#98a0ad', 0, y0, YARD_W, H - y0);
  for (let y = y0; y < H; y++) for (let x = 0; x < YARD_W; x++) {
    const v = (y - y0) / 28 * 3 + BAYER[(y & 3) * 4 + (x & 3)] / 16;
    yg.fillStyle = ['#a7aeba', '#939bab', '#7d869a', '#6b7489'][clamp(Math.floor(v), 0, 3)]; yg.fillRect(x, y, 1, 1);
  }
  let hgt = 2; for (let x = 0; x < YARD_W; x++) { if (r() < .18) hgt = clamp(hgt + (r() < .5 ? 1 : -1), 0, 4); if (Math.abs(x - DOOR_X) > 14) rect(yg, '#a7aeba', x, y0 - hgt, 1, hgt); }
  rect(yg, '#2f3440', 448, y0 + 6, 18, 3); rect(yg, '#454b58', 450, y0 + 6, 14, 1);
})();

// ---------- подъезд ----------
const [hall, hg] = layer(W, H);
(function drawHall() {
  const r = rng(23), y0 = FLOOR;
  rect(hg, '#a5a698', 0, 0, W, 82);
  rect(hg, '#4e6e70', 0, 82, W, y0 - 82);
  rect(hg, '#35494f', 0, 81, W, 2);
  for (let k = 0; k < 420; k++) rect(hg, r() < .6 ? '#99998c' : '#aeafa1', r() * W, r() * 81, 1 + r() * 3, 1);
  for (let k = 0; k < 46; k++) { const x = r() * W, y = 86 + r() * 60; rect(hg, '#87938c', x, y, 1 + r() * 5, 1 + r() * 3); rect(hg, '#43605f', x, y + 3, 4, 1); }
  rect(hg, '#8d8d81', 0, 0, W, 5);
  // пол, плитка
  rect(hg, '#5a5550', 0, y0, W, H - y0);
  for (let x = -40; x < W + 40; x += 16) for (let j = 0; j < 4; j++) if ((x / 16 + j) & 1) rect(hg, '#6b625a', x + j * 3, y0 + j * 7, 16, 7);
  rect(hg, '#37353a', 0, y0, W, 1);
  // входная дверь
  rect(hg, '#2c2a30', 14, y0 - 62, 34, 62); rect(hg, '#523934', 17, y0 - 59, 28, 59);
  rect(hg, '#3f2d2b', 21, y0 - 54, 20, 20); rect(hg, '#3f2d2b', 21, y0 - 28, 20, 20); rect(hg, '#9a8f7c', 40, y0 - 32, 2, 7);
  // объявления
  rect(hg, '#c5c3b4', 60, 62, 13, 17); for (let j = 65; j < 76; j += 2) rect(hg, '#7f7f78', 62, j, 6 + r() * 4, 1);
  rect(hg, '#b3b2a5', 75, 67, 9, 11); for (let j = 69; j < 76; j += 2) rect(hg, '#7f7f78', 77, j, 5, 1);
  // почтовые ящики
  rect(hg, '#2f3f4a', 103, 73, 74, 42);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {
    const x = 105 + i * 14, y = 75 + j * 13, open = i === 3 && j === 2;
    rect(hg, open ? '#161a22' : '#5b7886', x, y, 13, 12);
    if (!open) { rect(hg, '#718d99', x, y, 13, 1); rect(hg, '#25303a', x + 3, y + 3, 7, 1); rect(hg, '#25303a', x + 6, y + 8, 1, 2);
      if (r() < .45) rect(hg, '#74503f', x + r() * 10, y + 5, 2, 5); if (r() < .3) rect(hg, '#d0cebf', x + 4, y + 1, 5, 3); }
    else rect(hg, '#5b7886', x - 1, y + 11, 12, 5);
  }
  rect(hg, '#7f98a2', 103, 72, 74, 1);
  // батарея
  for (let i = 0; i < 8; i++) { rect(hg, '#a49c8b', 196 + i * 5, y0 - 32, 4, 26); rect(hg, '#c2b9a5', 196 + i * 5, y0 - 32, 1, 26); }
  rect(hg, '#857d70', 190, y0 - 29, 50, 2); rect(hg, '#857d70', 190, y0 - 11, 50, 2); rect(hg, '#857d70', 190, 0, 2, y0 - 9);
  // окно на площадке
  rect(hg, '#6f7068', 196, 24, 42, 44); rect(hg, '#18202f', 199, 27, 36, 38); rect(hg, '#85867b', 216, 27, 2, 38); rect(hg, '#b9b9ac', 194, 67, 46, 3);
  // лестница вверх
  for (let i = 0; i < 9; i++) { rect(hg, '#6a665f', 254 + i * 8, y0 - 7 - i * 7, W, 8); rect(hg, '#8d887d', 254 + i * 8, y0 - 7 - i * 7, 9, 1); rect(hg, '#4c4a49', 254 + i * 8, y0 - 6 - i * 7, 1, 7); }
  for (let i = 0; i < 9; i++) rect(hg, '#2b333c', 257 + i * 8, y0 - 30 - i * 7, 1, 24);
  for (let x = 254; x < W; x++) rect(hg, '#74503f', x, y0 - 32 - (x - 254) * 7 / 8, 1, 3);
  scratch(hg, '#a5a698', 'ЦОЙ ЖИВ', 242, 88);
  // лампа
  rect(hg, '#33343a', 140, 0, 1, 12); rect(hg, '#e9dfba', 138, 12, 5, 4);
})();

// ---------- лист бумаги ----------
// Многоугольники в координатах 0..100
const SHAPES = {
  bird:  [[8, 44], [38, 40], [46, 14], [58, 40], [78, 20], [72, 48], [94, 58], [66, 64], [52, 82], [38, 62]],
  open1: [[10, 40], [44, 18], [82, 26], [90, 58], [58, 84], [24, 66]],
  open2: [[14, 50], [50, 12], [88, 50], [50, 88]],
  open3: [[8, 30], [92, 30], [92, 74], [8, 74]],
  sheet: [[6, 7], [94, 5], [95, 94], [5, 95]],
  bad1:  [[6, 84], [90, 78], [60, 22], [34, 40]],
  bad2:  [[12, 30], [70, 12], [92, 62], [60, 60], [40, 90]],
  bad3:  [[20, 20], [80, 30], [70, 50], [94, 84], [30, 78]],
  dawn:  [[6, 56], [36, 48], [30, 22], [54, 42], [90, 40], [66, 60], [74, 82], [44, 70], [18, 78]],
};
const CREASES = [[5, 5, 95, 95], [95, 5, 5, 95], [50, 5, 50, 95], [5, 50, 95, 50], [50, 5, 5, 50], [50, 5, 95, 50], [5, 50, 50, 95], [95, 50, 50, 95], [28, 5, 72, 95], [5, 30, 95, 66]];
function inside(p, x, y) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
const paperCache = {};
function paper(name, prints) {
  const key = name + prints; if (paperCache[key]) return paperCache[key];
  const size = 120, [c, x] = layer(size, size), p = SHAPES[name], k = 100 / size, r = rng(3), flat = name === 'sheet';
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const X = i * k, Y = j * k; if (!inside(p, X, Y)) continue;
    // грани: секторы от центра с разной яркостью и наклоном клетки
    let s = 1, gx = i, gy = j;
    if (!flat) { const f = Math.floor((Math.atan2(Y - cy, X - cx) + Math.PI) / (Math.PI * 2) * p.length); s = [1, .86, .94, .78, .9, .82][f % 6]; if (f & 1) { gx = i + (j >> 1); gy = j - (i >> 1); } }
    else if ((X > Y) !== (X + Y > 100)) s = .95;
    const line = ((gx % 7) + 7) % 7 === 0 || ((gy % 7) + 7) % 7 === 0;
    const b = line ? [150, 172, 196] : [222, 219, 204];
    if (flat && i === 98) { b[0] = 196; b[1] = 120; b[2] = 112; }
    x.fillStyle = `rgb(${b.map(v => v * s | 0)})`; x.fillRect(i, j, 1, 1);
  }
  const ln = (a, b, d, e, col) => { const n = Math.max(Math.abs(d - a), Math.abs(e - b)) / k; for (let t = 0; t <= n; t++) rect(x, col, (a + (d - a) * t / n) / k, (b + (e - b) * t / n) / k, 1, 1); };
  if (flat) for (const q of CREASES) ln(...q, '#a9a794');
  else p.forEach((q, i) => { const n = p[(i + 1) % p.length]; ln(cx, cy, q[0], q[1], '#9d9b8b'); ln(q[0], q[1], n[0], n[1], '#f0eddd'); });
  if (prints) for (const [px, py] of flat ? [[24, 74], [33, 68], [42, 71], [70, 30], [76, 37]] : [[44, 56], [52, 52]])
    for (let j = -4; j <= 4; j++) for (let i = -3; i <= 3; i++) if (i * i / 9 + j * j / 16 <= 1 && (j & 1 || r() < .35)) rect(x, '#6d5a4c', px / k + i, py / k + j, 1, 1);
  return paperCache[key] = c;
}

// ---------- объекты ----------
const HOT = {
  yard: [
    { x: 146, w: 60, label: 'теплотрасса', act: () => say(['Труба тёплая. Снег под ней не держится.', 'Кто-то подложил картон от телевизора. Давно. Картон уже принял форму земли.']) },
    { x: 226, w: 28, label: 'качели', act: () => say(['Качели чуть двигались.', 'Ветра с этой стороны не было.']) },
    { x: 457, w: 24, label: 'люк', act: () => say('Пар шёл ровно. Как будто под двором кто-то дышал. Чуть медленнее, чем Кейр.') },
    { x: 549, w: 34, label: 'лавка', act: () => say(['На спинке вырезано: «Здесь был Вася». На лавке нетронутый снег.', 'Рядом с ней было вытоптано. Стояли. Не садились.']) },
    { x: DOOR_X, w: 26, get label() { return ['открыть дверь подъезда', 'толкнуть сильнее'][S.doorTries] || 'войти в подъезд'; }, act: door },
  ],
  hall: [
    { x: 31, w: 34, label: 'выйти во двор', if: () => !S.hasSheet, act: leaveHall },
    { x: 31, w: 34, label: 'выглянуть во двор', if: () => S.hasSheet && !S.dawn, act: peekOut },
    { x: 31, w: 34, label: 'дверь', if: () => S.dawn && !S.dawnDone, act: () => say('У батареи остался лежать лист. Кейр не стал уходить без него.') },
    { x: 72, w: 26, label: 'объявления', act: () => say(['«Куплю волосы. Дорого». «Сниму комнату». Ни один номер не оторван.', 'Ниже, от руки: «Дети должны вернуться». Без даты.']) },
    { x: 140, w: 74, label: 'взять бумажную фигурку', if: () => !S.hasSheet, act: takeBird },
    { x: 140, w: 74, label: 'почтовые ящики', if: () => S.hasSheet, act: () => say(['Из щелей торчали квитанции. На одном ящике бумажка есть, а фамилии нет.', 'Не стёрлась. Просто не написали.']) },
    { x: RADIATOR_X, w: 44, get label() { return S.hasSheet ? 'сесть у батареи и отдохнуть' : 'погреть руки у батареи'; }, if: () => !S.dawn, act: radiator },
    { x: 214, w: 30, label: 'поднять лист с пола', if: () => S.dawn && !S.dawnDone, act: takeDawn },
    { x: 262, w: 50, label: 'лестница', act: () => say(S.dawn ? ['Наверху скрипнула дверь. Чья-то речь, короткая, сонная.', 'Лист так и лежал у батареи.']
      : ['Выше света не было. На стене выцарапано: «Цой жив».', 'Он постоял, послушал. Наверху тоже кто-то стоял и слушал. Или показалось.']) },
  ],
};
function door() {
  if (S.doorTries++ === 0) { burst(160, .3, .5, 'lowpass'); say(['Дверь не открылась. Не заперта, просто не поддалась.', 'Такие открывают плечом.']); return; }
  burst(420, 1.1, .35);
  const go = () => fadeThen(() => { S.place = 'hall'; S.x = 44; S.dir = 1; once('hall', () => quiet('Внутри было теплее. Ненамного. На почтовых ящиках что-то белело.')); });
  if (S.doorTries === 2) say('Он толкнул сильнее. Дверь подалась медленно, со звуком, похожим на выдох.', go); else go();
}
function leaveHall() {
  burst(300, .5, .25);
  fadeThen(() => { S.place = 'yard'; S.x = DOOR_X; S.dir = -1; once('outside', () => quiet('На улице не заночуешь. В подъезде хотя бы топили.')); });
}
// С листом в кармане во двор уже не выйти: делать там нечего
function peekOut() {
  burst(300, .5, .25);
  if (S.seen.peek) say('Темно. Снег. У батареи было теплее.');
  else say(['Окно на третьем этаже погасло. Во дворе стало совсем темно.', 'Идти было некуда. У батареи хотя бы тепло.']);
  S.seen.peek = 1;
}
function takeBird() {
  say(['На ящике лежала бумажная фигурка. Тетрадный лист в клетку.', 'Кто-то сложил её терпеливо, сгиб к сгибу. Маленькие руки, наверное.'],
    () => { S.mode = 'paper'; S.paper = 'night'; S.step = 0; rustle(); });
}
function takeDawn() { say('Лист был сложен.', () => { S.mode = 'paper'; S.paper = 'dawn'; S.step = 0; rustle(); }); }
function radiator() {
  if (!S.hasSheet) { say(['Батарея тёплая. Не горячая. Значит, всё-таки топят.', 'Он подержал над ней руки. Слева, на почтовых ящиках, что-то белело.']); return; }
  say('Кейр сел у батареи и закрыл глаза.', () => {
    S.sitting = true; S.x = RADIATOR_X; S.dir = -1;
    say(['Батарея гудела. Капала вода. Между ними было что-то третье. Не звук. Пауза.', 'Кто-то рядом засмеялся. Коротко. По-детски.', 'Он хотел открыть глаза.'],
      () => fadeThen(() => { S.dawn = true; S.x = RADIATOR_X; say(['Утром подъезд не стал приветливее. Наверху включили радио.', 'К ногам упал лист бумаги.'], () => { S.sitting = false; }); }));
  });
}
const PAPER = {
  night: [
    ['bird', 'Похоже на птицу. Крыльев больше, чем нужно.', 'потянуть за край'],
    ['open1', 'Он не собирался её разворачивать. Пальцы сами нашли край.', 'развернуть'],
    ['open2', 'Второй сгиб. Третий.', 'развернуть'],
    ['open3', 'Каждый слой открывался проще предыдущего.', 'развернуть'],
    ['sheet', 'Лист в клетку. Ничего не написано. Только складки.', 'сложить обратно'],
    ['bad1', 'Согнул по первой линии. Не тот угол.', 'сложить иначе'],
    ['bad2', 'По второй. Бумага пошла не туда.', 'сложить иначе'],
    ['bad3', 'Медленнее. Он читал сгибы как карту. Не сходилось.', 'отпустить'],
    ['sheet', 'Все линии были на месте. Формы больше не было.', 'убрать в карман'],
  ],
  dawn: [
    ['dawn', 'Кто-то сложил фигурку. Неумело, не по тем линиям, не до конца.', 'развернуть'],
    ['sheet', 'На бумаге были маленькие отпечатки пальцев. Детские.', 'убрать в карман'],
  ],
};
function paperNext() {
  const seq = PAPER[S.paper];
  if (S.paperT < .25) return;
  rustle(); S.paperT = 0;
  if (++S.step < seq.length) return;
  S.mode = 'play';
  if (S.paper === 'night') { S.hasSheet = true; say(['Развернуть оказалось просто.', 'Ноги гудели. У тёплой батареи под окном можно было сесть и отдохнуть.']); }
  else { S.dawnDone = true; say(['Вчера он их не заметил.', 'Наверное.'], () => fadeThen(enterStop)); }
}

// ---------- логика ----------
let lampOn = 1, lampT = 2, dripT = 3;
function updateYard(dt) {
  // окна гаснут по одному, пока он идёт
  const others = windows.filter(w => !w.lit), keep = Math.ceil(others.length * clamp(1 - (S.x - 130) / 380, 0, 1));
  const on = others.filter(w => w.on);
  if (on.length > keep) on[(on.length * 7 + 3) % on.length].on = false;
  if (S.x > 330) once('look', () => quiet('Окна гасли. Не из-за него. Впереди у подъезда ещё было светло.'));
  if (S.x > 515) once('last', () => quiet('Горело одно окно. Оно не звало.'));
  // рядом с теплом не видно дыхания
  const underWindow = Math.abs(S.x - winPos(LIT.col, 0)[0] - 7) < 26;
  S.warm = underWindow || Math.abs(S.x - 146) < 26;
  if (Math.random() < dt * 9) puff(452 + Math.random() * 10, FLOOR + 5, 4, -14, 2.8, 3);
  if (Math.random() < dt * 2) puff(184, FLOOR - 40, 5, -5, 1.8, 2);
}
function updateHall(dt) {
  S.warm = Math.abs(S.x - RADIATOR_X) < 26;
  // лампа иногда мигает, не чаще пары раз за несколько секунд
  if ((lampT -= dt) < 0) { lampOn = lampOn === 1 ? .55 : 1; lampT = lampOn === 1 ? 2 + Math.random() * 5 : .12 + Math.random() * .3; }
  if ((dripT -= dt) < 0) { dripT = 2.5 + Math.random() * 4; drip(); }
}

// ---------- отрисовка ----------
function drawSwing(x) {
  const sway = Math.sin(S.t * 1.3) * 3, y0 = FLOOR;
  rect(g, '#4a3f42', x - 13, y0 - 34, 2, 34); rect(g, '#4a3f42', x + 12, y0 - 34, 2, 34); rect(g, '#6b4c3e', x - 13, y0 - 35, 27, 2);
  for (let i = 0; i < 24; i++) for (const side of [-5, 5]) rect(g, '#7a808b', x + side + sway * i / 24, y0 - 33 + i, 1, 1);
  rect(g, '#6b4c3e', x - 6 + sway, y0 - 9, 13, 2);
}
// Светящееся окно рисуется поверх темноты
function drawLitWindow(w, x) {
  if (x < -20 || x > W) return;
  const [a, b] = w.lit ? ['#ffc65c', '#ffe09a'] : [['#6f7d90', '#8593a4'], ['#66748a', '#77869b'], ['#7a8291', '#8f97a4']][w.tone];
  rect(g, a, x, w.y, 9, 14); rect(g, a, x + 10, w.y, 5, 5); rect(g, a, x + 10, w.y + 6, 5, 8); rect(g, b, x + 1, w.y + 1, 7, 6);
  if (!w.lit) return;
  rect(g, '#d98f3c', x, w.y, 2, 14); rect(g, '#d98f3c', x + 13, w.y, 2, 14);
  if (S.x > 420 && S.x < 575) { rect(g, '#4a2d1c', x + 4, w.y + 7, 4, 4); rect(g, '#4a2d1c', x + 3, w.y + 11, 6, 3); }  // тот, кто смотрит
}
function drawYardScene() {
  const cam = S.camX;
  g.drawImage(far, -Math.round(cam * .35), 0);
  g.drawImage(yard, -cam, 0);
  drawSwing(226 - cam);
  drawKeir(Math.round(S.x) - cam, FLOOR + 3);
  const [lx, ly] = winPos(LIT.col, LIT.row);
  const lights = [[L_LAMP, 371 - cam, FLOOR - 40, 1], [L_DOOR, DOOR_X - 11 - cam, FLOOR - 20, .8],
    [L_WARM, lx + 7 - cam, ly + 8, .9], [L_WARM, lx + 7 - cam, FLOOR + 10, .7]];
  lightPass('#6c7896', lights);
  for (const w of windows) if (w.on) drawLitWindow(w, w.x - cam);
  rect(g, '#eef5f8', 367 - cam, FLOOR - 90, 8, 2);
  drawPuffs(cam);
  for (const s of snow) { const px = s.z ? snowX(s, cam) : s.x; rect(g, ['#5d6880', '#97a2b5', '#d5dbe4'][s.z], px, s.y, s.z === 2 && s.y % 3 < 1 ? 2 : 1, 1); }
}
const PAL_BIRD_GLINT = { ...PAL_BIRD, W: '#f4f1e2' };
function drawHallScene() {
  g.drawImage(hall, 0, 0);
  // снег или рассвет за окном
  rect(g, S.dawn ? '#8fa3bd' : '#18202f', 199, 27, 17, 38); rect(g, S.dawn ? '#9fb1c7' : '#18202f', 218, 27, 17, 38);
  for (const s of snow) { const x = 199 + s.x % 36; if (s.y > 27 && s.y < 65 && (x < 215 || x > 218) && s.z) rect(g, S.dawn ? '#dbe4ee' : '#66748a', x, s.y, 1, 1); }
  if (S.dawn && !S.dawnDone && S.mode !== 'paper') { rect(g, '#e6e3d3', 203, FLOOR + 1, 6, 3); rect(g, '#cfccbc', 207, FLOOR - 1, 4, 2); }
  drawKeir(S.x, FLOOR + 3);
  if (S.dawn) lightPass('#6a7386', [[L_DAWN, 217, 70, .8], [L_HEAT, 216, FLOOR - 16, .4]]);
  else lightPass('#39404f', [[L_ROOM, 140, 50, lampOn], [L_HEAT, 216, FLOOR - 16, .8]]);
  if (!S.hasSheet && S.mode !== 'paper') put(g, BIRD, S.t % 3 < .2 ? PAL_BIRD_GLINT : PAL_BIRD, 127, 63);   // поверх темноты: видно из любого угла
  if (!S.dawn) rect(g, lampOn === 1 ? '#fff3c9' : '#b9ab7e', 138, 12, 5, 4);
  drawPuffs(0);
}
function drawPaper() {
  g.fillStyle = 'rgba(8,10,16,.82)'; g.fillRect(0, 0, W, H);
  const [n] = PAPER[S.paper][Math.min(S.step, PAPER[S.paper].length - 1)];
  const k = clamp(S.paperT / .18, 0, 1), w = Math.round(120 * (.6 + .4 * k));
  g.drawImage(paper(n, S.paper === 'dawn'), Math.round(W / 2 - w / 2), 28, w, 120);
}
