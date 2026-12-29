'use strict';
// Сцена 2 «Остановка»: люди и прохожие. Как двигаются, куда смотрят, как белеют и как нарисованы. Решения принимает stop.js.

const NAMES = ['woman', 'guy', 'trader'];             // порядок рисования
const PLACES = { trader: { stop: 290, kiosk: 676 }, woman: { stop: 326, kiosk: 640 }, guy: { stop: 362, kiosk: 604 } };
const WALKS = {                                       // маски шага, px на фазу, на каких фазах корпус ниже на 1 px
  guy: [G_WALK, 3, BOB], trader: [V_WALK, 3, [1, 0, 0, 1, 0, 0]], woman: [W_WALK, 2, [1, 0, 0, 1, 1, 0, 0, 1]],
};
const ROPE = 24, SNOWED_OUT = 4;                      // длина руки; номер стадии «снег»
const HEAD_UP = .15, FEAR_FADE = .6;
const FOLD = [.45, .45, .45, .45, .3];                // четыре движения рук торговца и пауза
const DIG = [.5, .35, .7, .45];                       // женщина роется в сумке
const PACE = [1, .75, .45, .15, 0];                   // скорость движений по стадиям
const MOUTH = { woman: [6, -26], guy: [6, -29], trader: [7, -21] };

const person = k => ({ x: PLACES[k].stop, goTo: null, path: 0, still: 1, back: false,          // положение и шаг
  dir: 1, face: 1, raise: 0, hold: 0, glance: 5, rise: 0, cast: null, cup: false, bag: 0,      // поза; cast задаёт сцена
  stage: 1, to: 1, q: 1, dur: 1, per: 0, touch: 0,                                                    // иней: стадия на экране и переход к следующей
  clock: 0, breath: Math.random() * 3 });

const isHome = k => S.hand !== k && S.people[k].goTo === null && S.people[k].x === PLACES[k][S.side[k]];
const isWalking = p => p.still < .12;
const sideOf = k => Math.sign(S.x - S.people[k].x) || 1;
const seesKeir = k => Math.abs(S.x - S.people[k].x) < 60;
// Человек участвует в опасной паре
const inFear = k => S.fear && (k === 'guy' || k === S.fear.other) && isHome(k) ? S.fear : null;

// ---------- движение ----------
function movePerson(k, p, dt) {
  const was = Math.round(p.x), led = S.hand === k;
  if (led) follow(p, dt); else if (p.goTo !== null) walkToPlace(p, dt);
  const dx = Math.round(p.x) - was;
  if (!dx) { p.still += dt; return; }
  // первый шаг: ведомый на три фазы впереди Кейра, чтобы не маршировали. Запас нужен, чтобы пятиться без минуса
  if (!isWalking(p)) p.path = 144 + (led ? S.path % 24 + 9 : START_PATH);
  p.path += dx * p.dir; p.still = 0;
  const [mask, step] = WALKS[k];
  if (p.path % (mask.length / 2 * step) < Math.abs(dx) && Math.abs(S.x - p.x) < W / 2) stepSound(.4);
}
// Как на верёвочке: тянется за Кейром, а если тот встал вплотную, отходит на длину руки
function follow(p, dt) {
  const kx = Math.round(S.x), gap = Math.abs(kx - p.x);
  if (S.moving || busy() || gap >= ROPE) p.back = false; else if (gap < 18) p.back = true;
  if (p.back) p.x = clamp(p.x - (Math.sign(kx - p.x) || S.dir) * 26 * dt, 14, KIOSK_END);
  p.x = clamp(p.x, kx - ROPE, kx + ROPE);
}
function walkToPlace(p, dt) {
  const left = p.goTo - p.x;
  if (Math.abs(left) > WALK_SPEED * dt) { p.x += Math.sign(left) * WALK_SPEED * dt; return; }
  p.x = p.goTo; p.goTo = null; p.rise = .2;
}
// Руки Кейра и ведомого встречаются, только если Кейр впереди и не вплотную
function linkHands() {
  if (!S.hand || busy()) return null;
  const d = Math.round(S.x) - Math.round(S.people[S.hand].x), gap = Math.abs(d);
  return gap < 10 || Math.sign(d) !== S.dir ? 'down' : gap < 18 ? 'near' : 'lead';
}

// ---------- внимание ----------
// Куда повёрнуты тело (dir) и голова (face), поднята ли голова
function attend(k, p, dt) {
  const look = { ...lookOf(k, p, dt), ...p.cast };
  p.dir = look.dir; p.face = look.face ?? look.dir;
  if (look.up) { p.raise = Math.min(HEAD_UP, p.raise + dt); p.hold = .5; }
  else if ((p.hold -= dt) <= 0 || inFear(k)) p.raise = 0;
}
function lookOf(k, p, dt) {
  const toGuy = S.side[k] === 'stop' ? 1 : -1, fear = inFear(k);
  if (S.hand === k) { const dir = Math.sign(Math.round(S.x) - Math.round(p.x)) || p.dir; return { dir, face: busy() ? dir : S.dir, up: true }; }
  if (!isHome(k)) return { dir: p.goTo === null ? p.dir : Math.sign(p.goTo - p.x) || p.dir, up: true };
  if (k === 'guy') return fear && fear.level ? { dir: -toGuy } : { dir: S.told ? 1 : -1, face: sideOf(k) };
  if (fear && S.fearT > FEAR_FADE / 2) {
    if (k === 'woman') return { dir: toGuy, up: true };                       // смотрит вдаль, мимо парня
    return { dir: 1, face: fear.level === 1 ? toGuy : -toGuy, up: fear.level < 3 };
  }
  if (seesKeir(k)) return { dir: 1, face: sideOf(k), up: true };
  if (k === 'woman' && (p.glance -= dt) < 1.5) { if (p.glance < 0) p.glance = 6.5 + Math.random() * 2; return { dir: 1, up: true }; }
  return { dir: 1, up: false };
}

// ---------- иней ----------
function frostGoal(k) {
  const fear = inFear(k);
  if (fear && fear.victim === k && fear.level > 1) return fear.level;
  return S.side[k] === 'kiosk' || S.hand === k ? 0 : 1;
}
const FREEZE_TIME = [0, 1.2, .8, .8, 1.5];            // сколько секунд белеет, по стадии, к которой идёт
const thawTime = p => p.touch ? 1.6 : FEAR_FADE;      // от руки Кейра оттаивает медленнее, чем отпускает страх
// Вид догоняет состояние по одной стадии
function updateFrost(k, p, dt) {
  const goal = frostGoal(k);
  if (p.q < 1) {
    if ((goal - p.to) * (p.to - p.stage) < 0) { p.dur = Math.min(p.dur, .25); p.per = 0; }     // передумал: недоделанный переход не ждёт
    p.q = Math.min(1, p.q + dt / p.dur); if (p.q === 1) p.stage = p.to;
    return;
  }
  if (p.stage === goal) { p.touch = 0; p.per = 0; return; }
  const thaw = goal < p.stage, left = Math.abs(goal - p.stage);
  if (thaw && p.stage > 1) shed(p);
  p.to = p.stage + (thaw ? -1 : 1); p.q = 0;
  if (!p.per) p.per = (thaw ? thawTime(p) : FREEZE_TIME[goal]) / left;   // время на весь путь, стадии поровну
  p.dur = p.per;
}
function shed(p) { for (let i = 0; i < 3; i++) S.bits.push({ x: p.x - 7 + i * 5, y: FLOOR - 20, vy: 0, w: 2, col: '#c3c9d3', t: -i * .15 }); }

function updatePerson(k, p, dt) {
  movePerson(k, p, dt); attend(k, p, dt); updateFrost(k, p, dt);
  p.rise = Math.max(0, p.rise - dt);
  const fold = Math.floor(p.clock / FOLD[0]);
  if (!inFear(k)) p.clock += dt * PACE[p.stage];
  if (k === 'trader' && isHome(k) && !p.cup && Math.floor(p.clock / FOLD[0]) !== fold && Math.abs(S.x - p.x) < 110) burst(3400, .1, .05, 'highpass');
  breatheOut(k, p, dt);
}
function breatheOut(k, p, dt) {
  const [mx, my] = MOUTH[k], x = Math.round(p.x), y = FLOOR + my - (k === 'trader' && !isHome(k) ? 5 : 0);
  const talks = k === 'guy' && S.fear?.level > 0 && isHome(k);
  if ((p.breath -= dt * (talks ? 4 : 1)) < 0) {
    p.breath = 3;
    if (p.stage === 1) for (let i = 0; i < 3; i++) puff(x + p.face * mx, y, p.face * (4 + i * 2), -3 - i, 1, 1);
  }
  if (p.cup && Math.random() < dt / 1.5) puff(x + p.dir * 6, FLOOR - (k === 'guy' ? 23 : k === 'woman' ? 18 : 14), 1, -7, 1.2, 1);
}

// ---------- рисунок людей ----------
// палитры по стадиям: 0 обычная, 1-3 иней, 4 снег. Газета торговца (8, 9) всегда белая
const FOLK = [c => c, c => chill(c, .25), c => chill(c, .5), c => chill(c, .72), snowTone]
  .map(tone => Object.fromEntries(Object.entries(PAL_FOLK).map(([k, c]) => [k, (KEEP + '89').includes(k) ? c : tone(c)])));

// Фаза цикла по накопленным часам: номер отрезка из списка длительностей
function phase(clock, durs) {
  let t = clock % durs.reduce((a, b) => a + b, 0), i = 0;
  while (i < durs.length - 1 && t >= durs[i]) t -= durs[i++];
  return i;
}
function snowOn(ctx, part, stage, x, y, ax, dir) {
  if (stage) { const m = SNOW[part][Math.min(stage, 3) - 1]; put(ctx, m.m, PAL_FOLK, x, y + m.dy, ax, dir); }
}
// Голова: поднята или занята делом. Для снега верх опущенной головы на пиксель ниже
function drawHead(ctx, p, stage, x, t, up, down, names, downDx) {
  const d = p.dir, f = p.face, pal = FOLK[stage];
  if (p.raise >= HEAD_UP) { put(ctx, up, pal, x - d, t - 9, 4, f); snowOn(ctx, names[0], stage, x - d, t - 9, 4, f); return; }
  const lift = p.raise > 0 ? 1 : 0;
  put(ctx, down, pal, x + downDx * d, t - 8 - lift, 4, f); snowOn(ctx, names[1], stage, x + downDx * d, t - 7 - lift, 4, f);
}
// Ноги: стоит или идёт. Возвращает, на сколько опущен корпус
function drawLegs(ctx, k, p, pal, x, y, standing, ax, walkAx) {
  if (!isWalking(p)) { put(ctx, standing, pal, x, y, ax, p.dir); return 0; }
  const [mask, step, low] = WALKS[k], ph = phaseOf(p.path, step, mask.length);
  put(ctx, mask[ph], pal, x + legShift(p.path, step) * p.dir, y, walkAx, p.dir);
  return low[ph];
}
const blinkTalk = (a, b) => S.t % .6 < .3 ? a : b;
// Руки и лицо парня: [рука, голова, ноги]
function guyPose(p) {
  const fear = inFear('guy');
  if (S.hand === 'guy') return [S.link || 'down', G_LOOK, 0];
  if (!isHome('guy')) return ['down', G_LOOK, 0];
  if (fear && fear.level) {
    if (fear.level === SNOWED_OUT) return [fear.victim === 'guy' ? 'point' : 'down', G_LOOK, 0];
    if (fear.victim === 'guy' && fear.level === 3) return ['ask', G_LOOK, 0];
    return [S.t % 1.2 < .6 ? 'ask' : 'talk', blinkTalk(G_TALK, G_LOOK), 0];
  }
  if (!S.seen.meet && S.t % 3 < 1.5) return [S.t % .5 < .25 ? 'wave0' : 'wave1', blinkTalk(G_TALK, G_LOOK), 0];
  if (S.side.guy === 'kiosk') return ['down', G_LOOK, 0];
  return [['fence', 'down', 'neck'][phase(p.clock, [4, 3, 1.2])], G_LOOK, [0, 1, 0, 2][phase(p.clock, [.9, .5, .7, .5])]];   // мёрзнет, переминается
}
const GUY_ARM = { ...G_ARM, wave0: { dy: -3, m: G_WAVE[0] }, wave1: { dy: -3, m: G_WAVE[1] } };
// Руки торговца: сидя крутит кулёк, в снегу кулёк остался недокрученным
function traderArm(p, sits) {
  if (!sits) return S.hand === 'trader' && S.link === 'lead' ? V_LEAD : V_NEAR;
  return V_ROLL[inFear('trader')?.level === SNOWED_OUT ? 2 : Math.min(3, phase(p.clock, FOLD))];
}
function drawBag(ctx, p, stage, x, fy) {
  if (isHome('woman')) { put(ctx, BAG, FOLK[stage], x + 3 + p.bag, fy - 14); snowOn(ctx, 'BAG', stage, x + 3 + p.bag, fy - 14, 0); return; }
  put(ctx, CART, FOLK[stage], x - 11 * p.dir, fy - 14, 11, p.dir); put(ctx, BAG, FOLK[stage], x - 11 * p.dir, fy - 13, 13, p.dir);
}
const drawFolk = {
  woman(ctx, p, stage, x, fy) {
    const pal = FOLK[stage], d = p.dir;
    drawBag(ctx, p, stage, x, fy);
    const t = fy - 22 + drawLegs(ctx, 'woman', p, pal, x, fy - 3, W_LEGS, 13, 13);
    put(ctx, W_BODY, pal, x, t, 13, d); snowOn(ctx, 'W_BODY', stage, x, t, 13, d);
    const looks = inFear('woman') && S.fearT > FEAR_FADE / 2;
    const arm = p.cup ? W_CUP : S.hand === 'woman' && S.link === 'lead' ? W_LEAD : isHome('woman') ? W_ARM[phase(p.clock, DIG)] : W_NEAR;
    if (!looks) put(ctx, arm, pal, x, t + 3, 0, d);
    drawHead(ctx, p, stage, x, t, W_UP, W_DOWN, ['W_UP', 'W_DOWN'], 1);
    if (looks) put(ctx, W_LOOK, pal, x, t - 5, 0, d);
  },
  guy(ctx, p, stage, x, fy) {
    const pal = FOLK[stage], d = p.dir, walks = isWalking(p), ph = phaseOf(p.path, 3, 8);
    const [armName, headMask, legs] = guyPose(p), bob = walks ? BOB[ph] : 0, t = fy - 27 + bob;
    const far = !walks ? null : SWING[ph] > 2 ? G_BACK : SWING[ph] < 1 ? G_FWD : null;
    if (far) put(ctx, far, pal, x, t + 3, 11, d);
    drawLegs(ctx, 'guy', p, pal, x, fy - 13, G_LEGS[legs], 10, 10);
    const sx = legs === 1 && !walks ? x - d : x, arm = GUY_ARM[p.cast?.arm || (p.cup ? 'cup' : armName)];
    const head = p.cast?.head === 'talk' ? blinkTalk(G_TALK, G_LOOK) : p.cast?.head === 'smile' ? G_SMILE : headMask;
    put(ctx, G_BODY, pal, sx, t, 10, d); snowOn(ctx, 'G_BODY', stage, sx, t, 10, d);
    put(ctx, arm.m, pal, sx, t + arm.dy, 11, d);
    put(ctx, head, pal, sx, t - 8, 4, p.face); snowOn(ctx, 'G_LOOK', stage, sx, t - 8, 4, p.face);
  },
  trader(ctx, p, stage, x, fy) {
    const pal = FOLK[stage], d = p.dir, sits = isHome('trader') && p.rise === 0;
    let t = fy - 19;
    if (sits) { put(ctx, V_BODY, pal, x, t, 13, d); snowOn(ctx, 'V_BODY', stage, x, t, 13, d); }
    else {
      t = fy - 23;
      if (!S.finale) put(ctx, V_PAPERS, pal, x, t + 4, 13, d);
      t += drawLegs(ctx, 'trader', p, pal, x, fy - 8, V_LEGS, 13, 13) + (p.rise > 0 ? 3 : 0);
      put(ctx, V_STAND, pal, x, t, 13, d); snowOn(ctx, 'V_STAND', stage, x, t, 13, d);
    }
    if (p.cup) put(ctx, V_CUP, pal, x, t + (p.cast?.offer ? 6 : 3), 13, d);    // второй стакан прижат к животу
    if (p.cast?.offer) { put(ctx, CUP, pal, x, t + 5, -9, d); put(ctx, V_LEAD, pal, x, t + 3, 13, d); }
    else if (!p.cup) put(ctx, traderArm(p, sits), pal, x, t + 3, 13, d);
    drawHead(ctx, p, stage, x, t, V_UP, V_DOWN, ['V_UP', 'V_DOWN'], 0);
  },
};
// Смена стадии: два вида смешиваются по пикселям. Белеет и отходит сверху вниз, за руку - от ладони наружу
const MW = 72, MH = 52, MX = 28, MY = 46;
const [oldC, og] = layer(MW, MH), [newC, ng] = layer(MW, MH), [mixC, mg] = layer(MW, MH);
function drawChange(k, p, x, fy) {
  const im = mg.createImageData(MW, MH), palmX = MX + p.touch * 9, palmY = MY - 16;
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const b = BAYER[(j & 3) * 4 + (i & 3)] / 16;
    const edge = p.touch ? Math.hypot(i - palmX, j - palmY) / 36 * .8 + .2 * b : .6 * Math.max(0, j - 8) / (MY - 8) + .4 * b;
    if (p.q > edge) im.data[(j * MW + i) * 4 + 3] = 255;
  }
  mg.putImageData(im, 0, 0);
  for (const [c, ctx, stage, op] of [[oldC, og, p.stage, 'destination-out'], [newC, ng, p.to, 'destination-in']]) {
    ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, MW, MH); drawFolk[k](ctx, p, stage, MX, MY);
    ctx.globalCompositeOperation = op; ctx.drawImage(mixC, 0, 0);
    g.drawImage(c, x - MX, fy - MY);
  }
}
const DRIFTS = [null, DRIFT.slice(2), DRIFT.slice(1), DRIFT];
const driftRows = p => p.to !== SNOWED_OUT ? 0 : p.q === 1 ? 3 : clamp(Math.floor((p.q - .4) / .2) + 1, 0, 3);   // сугроб растёт последним
function drawPerson(k, cam) {
  const p = S.people[k], x = Math.round(p.x) - cam, fy = FLOOR + 1, rows = driftRows(p);
  if (x < -40 || x > W + 40) return;
  if (p.q >= 1) drawFolk[k](g, p, p.stage, x, fy); else drawChange(k, p, x, fy);
  if (rows) put(g, DRIFTS[rows], PAL_FOLK, x, fy + 1 - rows, 15);
}
// Ящики стоят на обеих сторонах всегда. Когда торговец сидит, его ящик уже нарисован вместе с ним
function drawBoxes(cam) {
  const sits = isHome('trader') && S.people.trader.rise === 0;
  for (const [side, pal] of [['stop', FOLK[1]], ['kiosk', FOLK[0]]]) {
    if (!sits || S.side.trader !== side) put(g, V_BOX, pal, PLACES.trader[side] - 9 - cam, FLOOR - 6);
    put(g, CRATE, pal, PLACES.woman[side] + 4 - cam, FLOOR - 4);
  }
}

// ---------- прохожие ----------
// kind: 1 задевает плечом, 2 кивает, 3 обходит парня
const PASS_SPEED = 28, NOD = .8;
const PASS_NOD = ['.', ...PASS_SEES, ...PASS_B.slice(9)];
function addPasser(kind, x, dir) { const p = { kind, x, dir, path: START_PATH, age: 0, nod: -1, waits: false }; S.passers.push(p); return p; }
function updatePassers(dt) {
  if (S.x >= 180) once('third', () => addPasser(3, 500, -1));
  for (const p of S.passers) {
    p.age += dt;
    p.waits = p.kind === 2 && S.lines.length > 0 && p.x >= 100 && p.x < S.x;    // не проходит мимо, пока открыта реплика
    if (p.waits) continue;
    if (p.kind === 1 && p.x <= S.x) once('bump', () => quiet(SAY.bump));
    if (p.kind === 2 && p.x >= S.x + 16 && p.nod < NOD) p.nod = Math.max(0, p.nod) + dt;
    const nods = p.nod >= 0 && p.nod < NOD, was = Math.round(p.x);
    p.x += p.dir * PASS_SPEED * dt * (nods ? .5 : 1);
    p.path += Math.abs(Math.round(p.x) - was);
  }
  S.passers = S.passers.filter(p => p.dir > 0 ? p.x < S.cam + W + 20 : p.x > S.cam - 20);
}
function drawPasser(p, cam) {
  const x = Math.round(p.x) - cam, ph = phaseOf(p.path, STEP_PX, 8), nods = p.nod >= 0 && p.nod < NOD;
  g.globalAlpha = Math.min(1, Math.ceil(p.age * 10) / 4);
  put(g, nods ? PASS_NOD : p.kind === 2 ? PASS_B : PASS_A, PAL_PASS, x, FLOOR - 30 + (p.waits ? 0 : BOB[ph]), 13, p.dir);
  if (p.waits) put(g, K_STAND, PAL_PASS, x, FLOOR - 10, 10, p.dir);
  else put(g, K_WALK[ph], PAL_PASS, x + legShift(p.path, STEP_PX) * p.dir, FLOOR - 11, 13, p.dir);
  g.globalAlpha = 1;
}
