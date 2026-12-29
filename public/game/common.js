'use strict';
// Общее: холст, утилиты, маски, Кейр, свет, пар. Маски берёт из sprites.js, поэтому подключается после него.

const W = 320, H = 180, FLOOR = 152, WALK_SPEED = 38;
const cv = document.getElementById('c'), g = cv.getContext('2d');
const textEl = document.getElementById('text');

// ---------- утилиты ----------
function layer(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function rect(ctx, col, x, y, w, h) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Пятно света: ступенчатое, с дизерингом, чтобы не выглядело гладким градиентом
function lightSprite(rx, ry, [r, gr, b]) {
  const [c, x] = layer(rx * 2, ry * 2), im = x.createImageData(rx * 2, ry * 2), N = 5;
  for (let j = 0; j < ry * 2; j++) for (let i = 0; i < rx * 2; i++) {
    const d = Math.hypot((i - rx) / rx, (j - ry) / ry);
    const v = clamp(1 - d, 0, 1) * N;
    const q = clamp(Math.floor(v + BAYER[(j & 3) * 4 + (i & 3)] / 16), 0, N) / N;
    im.data.set([r * q, gr * q, b * q, 255], (j * rx * 2 + i) * 4);
  }
  x.putImageData(im, 0, 0);
  return c;
}
const L_LAMP = lightSprite(80, 85, [150, 165, 180]);
const L_WARM = lightSprite(48, 44, [255, 180, 80]);
const L_DOOR = lightSprite(44, 48, [170, 140, 85]);
const L_ROOM = lightSprite(170, 130, [190, 185, 150]);
const L_DAWN = lightSprite(190, 150, [130, 155, 190]);
const L_HEAT = lightSprite(50, 46, [190, 110, 50]);

// ---------- маски ----------
// Маски нарисованы лицом вправо; ax - колонка, которая попадает на x. Холст готовится один раз на палитру и сторону.
const maskCache = new Map();
function put(ctx, m, pal, x, y, ax = 0, dir = 1) {
  if (!maskCache.has(m)) maskCache.set(m, new Map());
  const byPal = maskCache.get(m);
  if (!byPal.has(pal)) byPal.set(pal, {});
  const w = Math.max(...m.map(s => s.length)), ready = byPal.get(pal);
  if (!ready[dir]) {
    const [c, p] = layer(w, m.length);
    m.forEach((row, j) => [...row].forEach((k, i) => { if (pal[k]) rect(p, pal[k], dir > 0 ? i : w - 1 - i, j, 1, 1); }));
    ready[dir] = c;
  }
  ctx.drawImage(ready[dir], dir > 0 ? x - ax : x - w + ax, y);
}

// ---------- шаг ----------
// Корпус едет плавно, а маска ног внутри фазы сдвигается назад на пройденный пиксель: опорная стопа стоит на земле.
// path - целые пиксели пути, step - сколько из них держится одна фаза, n - сколько фаз в цикле
const BOB = [1, 1, 0, 0, 1, 1, 0, 0], SWING = [0, 0, 1, 3, 4, 4, 3, 1], TAIL_WALK = [0, 0, 1, 1, 0, 0, 2, 2];
const STEP_PX = 3, START_PATH = 6;          // с этого места шаг начинается из покоя без скачка
const phaseOf = (path, step, n) => Math.floor(path / step) % n;
const legShift = (path, step) => step === 3 ? 1 - path % 3 : -(path % 2);

// ---------- Кейр ----------
const BREATH = 2.4, EXHALE = 1.7;
const tinted = (pal, tone) => Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, KEEP.includes(k) ? c : tone(c)]));
// Палитры по стадиям холода: 0 и 1 обычная, 2 и 3 бледнее, 4 замёрз
const KEIR_COLD = [PAL_KEIR, PAL_KEIR, tinted(PAL_KEIR, c => chill(c, .25)), tinted(PAL_KEIR, c => chill(c, .5)), tinted(PAL_KEIR, snowTone)];
const FAR_COLD = KEIR_COLD.map(pal => Object.fromEntries(Object.entries(FAR_ARM).map(([k, to]) => [k, pal[to]])));
const POSE_ARM = { warm: K_ARM_WARM, give: K_ARM_GIVE, shelf: K_ARM_SHELF, tea: K_ARM_TEA, lead: K_ARM_LEAD, near: K_ARM_NEAR, hug: K_ARM_HUG, down: K_ARM[2] };

// y - строка под подошвами, cold - стадия холода. Возвращает верх спрайта со сдвигом корпуса: к нему привязано то, что в руке
function drawKeir(x, y, cold = 0, ctx = g) {
  x = Math.round(x);
  const d = S.dir, pal = KEIR_COLD[cold];
  if (S.sitting) { put(ctx, K_PACK, pal, x, y - 16, 17, d); put(ctx, K_SIT, pal, x, y - 23, 13, d); return y - 23; }
  const top = y - 34, walk = S.moving, ph = phaseOf(S.path, STEP_PX, 8);
  const still = S.breath > EXHALE ? 1 : 0;
  const bob = walk ? BOB[ph] : still, packBob = walk ? BOB[(ph + 7) % 8] : still;
  if (walk) put(ctx, K_ARM[4 - SWING[ph]], FAR_COLD[cold], x, top + 13 + bob, 13, d);
  if (walk) put(ctx, K_WALK[ph], pal, x + legShift(S.path, STEP_PX) * d, top + 22, 13, d); else put(ctx, K_STAND, pal, x, top + 23, 10, d);
  put(ctx, K_PACK, pal, x, top + 9 + packBob, 13, d);
  put(ctx, K_BODY, pal, x, top + bob, 13, d);
  if (S.blink < .12) for (const i of [2, 5]) rect(ctx, pal.d, d > 0 ? x + i : x - i - 1, top + bob + 6, 1, 1);
  const gust = S.gust < .75 ? [1, 2, 1][Math.floor(S.gust / .25)] : 0;
  put(ctx, K_TAIL[walk ? TAIL_WALK[ph] : gust], pal, x, top + 13 + bob, -2, d);
  const pose = S.pose || S.link || (cold >= 2 && !walk && !S.hand ? 'hug' : null);
  put(ctx, POSE_ARM[pose] || K_ARM[walk ? SWING[ph] : 2], pal, x, top + 13 + bob, 13, d);
  if (cold >= 2) put(ctx, K_FROST, pal, x, top + bob, 13, d);
  return top + bob;
}
function updateKeir(dt) {
  S.breath += dt * S.pant;
  if ((S.blink -= dt) < 0) S.blink = 3 + Math.random() * 2;
  if ((S.gust -= dt) < 0) S.gust = 4 + Math.random() * 2;
  if (S.breath < BREATH) return;
  S.breath -= BREATH; S.puffed = false;
}
function breathe() {
  if (S.puffed || S.breath < EXHALE) return;
  S.puffed = true;
  if (S.mode === 'play' && !S.warm) for (let i = 0; i < 4; i++) puff(S.x + S.dir * 6, FLOOR - (S.sitting ? 12 : 23), S.dir * (5 + i * 2), -3 - i, 1.1, 1 + (i & 1));
}

// ---------- свет и пар ----------
const puffs = [];
function puff(x, y, vx, vy, life, size) { puffs.push({ x, y, vx, vy, life, max: life, size }); }
const [lm, lg] = layer(W, H);
function lightPass(ambient, lights) {
  lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.fillStyle = ambient; lg.fillRect(0, 0, W, H);
  lg.globalCompositeOperation = 'lighter';
  for (const [spr, x, y, a] of lights) { lg.globalAlpha = a; lg.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height / 2)); }
  g.globalCompositeOperation = 'multiply'; g.drawImage(lm, 0, 0); g.globalCompositeOperation = 'source-over';
}
function drawPuffs(cam) {
  for (const p of puffs) {
    const left = p.life / p.max, s = p.size + (1 - left) * p.size * 1.5;
    g.globalAlpha = Math.min(.45, left * .5);
    rect(g, '#aeb7c6', p.x - cam - s / 2, p.y - s / 2, s, s);
  }
  g.globalAlpha = 1;
}
// Ближние снежинки сильнее сдвигаются вместе с камерой
const snowX = (s, cam) => ((s.x - cam * (.3 + s.z * .35)) % W + W) % W;
