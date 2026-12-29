'use strict';
// Сцена 2 «Остановка»: переправа. Правила, порядок событий, объекты. Реплики в stop-text.js, люди в stop-folk.js,
// рисунок в stop-art.js, числа из design/stop2-play.md.

const STOP_END = 388, KIOSK_START = 578, KIOSK_END = 728;    // край остановки, край стороны ларька, дальше хода нет
const WARN_AT = 12, HALF_AT = 34, SNOW_AT = 56;              // сколько Кейр отошёл от края: предупреждение, половина пути, снег
const PIPE_X = 118, GUY_X = 344, KIOSK_X = 726;              // где Кейр останавливается
const BESIDE = 18;                                           // так Кейр встаёт рядом с человеком
const LOCK = .4, GAZE = 3;

function stopState() {
  return { side: { woman: 'stop', guy: 'stop', trader: 'stop' }, hand: null, took: 'stop', from: 'stop',
    warmed: false, told: false, warned: false, snowing: false, waited: false, moves: 0, hint: false,
    bad: { 'trader-stop': 0, 'woman-stop': 0, 'trader-kiosk': 0, 'woman-kiosk': 0 },
    people: Object.fromEntries(NAMES.map(k => [k, person(k)])), fear: null, fearT: 0, passers: [], bits: [],
    solo: 0, pair: 0, pairDx: 0, pan: null, pipeT: 0, dripT: 0,
    cups: 0, handT: -1, sheet: false, girlT: -1, tiltAt: Infinity };
}
function enterStop() {
  Object.assign(S, { place: 'stop', x: 40, dir: 1, cam: 0 });
  addPasser(1, 90, -1);
  say(SAY.morning);
}
const stopEnd = () => !S.warmed ? PIPE_X : !S.told ? GUY_X : KIOSK_END;   // мимо трубы и мимо парня не пройти

// ---------- правила ----------
const here = () => S.x <= STOP_END ? 'stop' : S.x >= KIOSK_START ? 'kiosk' : null;
const staying = side => NAMES.filter(k => S.side[k] === side && k !== S.hand);
const beyond = px => S.from === 'stop' ? S.x > STOP_END + px : S.x < KIOSK_START - px;
// Опасная пара: Кейр ушёл, а на стороне остались ровно двое, и один из них парень
function badPair() {
  if (!S.told || S.finale || !beyond(0)) return null;
  const left = staying(S.from);
  if (left.length !== 2 || !left.includes('guy')) return null;
  const other = left.find(k => k !== 'guy');
  return { key: other + '-' + S.from, side: S.from, other, victim: other === 'trader' ? 'trader' : 'guy' };
}

// ---------- события в пути ----------
function halt() { releaseKeys(); S.target = null; S.act = null; S.vel = 0; }
// Реплики из таблицы, если ещё не звучали
function first(table, name, key) {
  const id = name + '-' + key;
  if (S.seen[id]) return [];
  S.seen[id] = 1; return [].concat(table[key]);
}
const roadLine = key => first(ROAD, 'road', key).forEach(quiet);
function events() {
  if (!S.warmed) { if (S.x >= PIPE_X) warmUp(); return; }
  if (!S.told) { if (S.x >= GUY_X) meetGuy(); return; }
  const pair = badPair();
  if (pair && beyond(SNOW_AT)) { freeze(pair); return; }
  if (pair && beyond(WARN_AT) && !S.warned) { warn(pair); return; }
  if (!pair && S.warned) { S.warned = false; once('better', () => quiet(SAY.better)); }
  if (!pair && S.hand) onRoad();
  if (S.hint) giveHint();
}
function onRoad() {
  const alone = staying('stop').join() === 'guy';
  if (S.from === 'stop' && alone && beyond(WARN_AT) && !S.waited) { S.waited = true; halt(); S.dir = -1; run(WAIT); return; }
  if (S.from === 'stop' && S.x > 418) roadLine(S.hand === 'guy' && S.waited ? 'guyWaited' : S.hand);
  if (S.from === 'kiosk' && S.x < 548 && S.hand === 'guy' && staying('kiosk').length) roadLine('guyBack');
}
function crossed(side) {
  S.from = side;
  if (!S.told) return;
  S.moves++; if (S.moves >= 11 && (S.moves - 11) % 4 === 0) S.hint = true;
}
function giveHint() {
  const side = here();
  if (!side || S.hand || S.side.guy !== side || !isHome('guy')) return;
  const others = staying(side).filter(k => k !== 'guy');
  S.hint = false; halt(); say(HINT[side + '-' + (others.length > 1 ? 'all' : others[0] || 'alone')]);
}

// ---------- вход ----------
function warmUp() {
  halt(); S.dir = 1; S.warmed = true; S.pose = 'warm';
  const passer = addPasser(2, 60, 1);
  run([{ for: 1.2 }, SAY.pipe, () => { S.pose = null; }, { until: () => passer.nod > .2, max: 1.5 }, SAY.nod, () => { quiet(SAY.call); }]);
}
const cast = (k, pose) => { S.people[k].cast = pose; };
function meetGuy() {
  halt(); S.dir = 1; S.seen.meet = 1;
  const passer = S.passers.find(p => p.kind === 3), gone = () => !passer || !S.passers.includes(passer);
  const touches = () => {
    const near = !gone() && Math.abs(passer.x - PLACES.guy.stop) < 40;
    if (!near) return [SAY.passerGone];
    cast('guy', { dir: 1, arm: 'ask' }); return [{ for: .5 }, SAY.passerNear];
  };
  run([{ until: () => gone() || passer.x < 388, max: 2 }, touches,
    () => { cast('guy', { dir: -1, head: 'talk' }); }, SAY.meet,
    () => { cast('guy', { dir: 1, arm: 'point', head: 'talk' }); }, SAY.snowman,
    () => { S.pan = WINDOW_X; }, { for: 1.2 }, SAY.kiosk, () => { S.pan = null; }, { for: 1.2 },
    () => { cast('guy', { dir: -1, head: 'talk' }); }, ...SAY.rules,
    () => { cast('guy', null); S.told = true; S.lock = LOCK; }]);
}

// ---------- взять и оставить ----------
function take(k) {
  const p = S.people[k];
  S.dir = Math.sign(p.x - S.x) || S.dir;
  S.took = S.side[k]; S.hand = k; S.pose = 'give';
  p.touch = Math.sign(S.x - p.x) || 1; if (k === 'trader') p.rise = .2;
  run([{ for: .5 }, () => { S.pose = null; S.lock = LOCK; return takeLines(k); },
    () => { cast(k, null); once('light', () => quiet(SAY.light)); }]);
}
function takeLines(k) {
  if (S.took === 'stop') {
    if (k !== 'guy') return first(TAKE, 'take', k + 'Stop');
    if (S.waited && !S.seen['take-guyWaited']) cast(k, { head: 'smile' });
    return first(TAKE, 'take', S.waited ? 'guyWaited' : 'guyStop');
  }
  if (k !== 'guy') return first(TAKE, 'take', k + 'Kiosk');
  if (!staying('kiosk').length) return first(TAKE, 'take', 'guyAlone');
  const lines = first(TAKE, 'take', 'guyBack');
  if (lines.length) cast(k, { dir: 1 });                      // один раз оглядывается на окошко
  return lines.length ? [{ for: .9 }, () => { cast(k, null); }, ...lines] : [];
}
function leave() {
  const k = S.hand, p = S.people[k], side = here();
  S.target = null; S.act = null;                              // шёл к месту, чтобы оставить там: второй раз не нужно
  S.hand = null; S.side[k] = side; p.goTo = PLACES[k][side]; p.back = false; S.lock = LOCK;
  if (staying('kiosk').length === 3) finale(); else run(leaveLines(k, side));
}
function leaveLines(k, side) {
  if (side === 'kiosk') {
    const meetsGuy = k !== 'guy' && S.side.guy === 'kiosk';
    return [...first(LEAVE, 'leave', k + 'Kiosk'), ...(meetsGuy ? first(LEAVE, 'leave', k + 'WithGuy') : [])];
  }
  if (k !== 'guy') return first(LEAVE, 'leave', k + 'Stop');
  return S.took === 'kiosk' && staying('kiosk').length ? first(LEAVE, 'leave', 'guyBack') : [];
}
function roadIdle() { if (S.hand) quiet(SAY.noStop); }

// ---------- ошибка ----------
const directHint = pair => S.hand ? DIRECT[S.hand === 'woman' ? 'leadWoman' : 'leadTrader'] : DIRECT[pair.key];
const lookBack = () => { S.dir = S.from === 'stop' ? -1 : 1; };
function warn(pair) {
  halt(); lookBack(); S.warned = true;
  const id = 'warn-' + pair.key, again = S.seen[id]; S.seen[id] = 1;
  say(S.bad[pair.key] > 1 ? directHint(pair) : WARN[pair.key][again ? 1 : 0]);
}
function freeze(pair) {
  halt(); lookBack();
  const { victim, side } = pair, p = S.people[victim], tip = directHint(pair), again = S.seen['snow-' + victim];
  let lines;
  if (victim === 'guy') lines = again ? [SNOWED.guyAgain] : SNOWED.guy;
  else lines = again ? [SNOWED.traderAgain] : [SNOWED.trader, side === 'stop' ? SNOWED.traderStop : SNOWED.traderKiosk];
  S.seen['snow-' + victim] = 1;
  run([{ until: () => isHome(victim) }, () => { S.snowing = true; }, { for: 1.5, until: () => p.stage === SNOWED_OUT && p.q === 1 },
    ...lines, () => fadeThen(() => undo(pair, tip))]);
}
// Всё как перед уходом. Другая сторона, просмотренные реплики и счётчики остаются
function undo({ key, side }, tip) {
  if (S.hand) S.side[S.hand] = side;
  S.hand = null;
  for (const k of staying(side)) S.people[k] = { ...person(k), x: PLACES[k][side], stage: side === 'stop' ? 1 : 0, to: side === 'stop' ? 1 : 0 };
  Object.assign(S, { warned: false, snowing: false, fear: null, look: null, bits: [], vel: 0, pair: 0,
    x: side === 'stop' ? PLACES.guy.stop + BESIDE : PLACES.guy.kiosk - BESIDE, dir: side === 'stop' ? -1 : 1 });
  say(++S.bad[key] > 1 ? tip : [UNDONE[side], tip]);
}

// ---------- финал ----------
function finale() {
  const { woman, guy, trader } = S.people;
  S.finale = true; halt();
  const all = face => { for (const k of NAMES) S.people[k].cast = { dir: 1, face, up: true }; };
  const comes = (p, x) => { p.goTo = x; return { until: () => p.goTo === null }; };
  run([
    { for: 4, walkTo: KIOSK_X, face: -1, until: () => S.target === null && NAMES.every(isHome) },
    END.all,
    () => { S.handT = 0; },
    { for: CUP_TIME * 4, each: t => { S.handT = t; S.cups = Math.min(4, Math.floor(t / CUP_TIME + .5)); } },
    END.cups,
    // торговец встаёт к полке, Кейр подаёт ему два стакана, торговец несёт один парню
    () => { trader.rise = .2; return [comes(trader, 702)]; },
    () => { S.dir = 1; S.pose = 'shelf'; }, { for: .5 },
    () => { S.cups = 2; S.dir = -1; S.pose = 'give'; trader.cup = true; }, { for: .4 },
    () => { S.pose = null; return [comes(trader, 628)]; },
    () => { cast('trader', { dir: -1, up: true, offer: true }); cast('guy', { dir: 1 }); }, { for: .6 },
    END.offer,
    // парень оглянулся, никого; тогда взял
    () => { cast('guy', { dir: 1, face: -1 }); }, { for: .9 },
    () => { cast('guy', { dir: 1, arm: 'ask' }); }, { for: .5 },
    () => { cast('guy', { dir: 1, head: 'smile' }); guy.cup = true; cast('trader', { dir: -1, up: true }); }, { for: .4 },
    END.took,
    () => { cast('trader', null); trader.goTo = PLACES.trader.kiosk; S.cups = 0; S.pose = 'tea'; woman.cup = true; cast('woman', { dir: 1, face: -1, up: true }); },
    { for: .5, each: t => { woman.bag = Math.min(2, Math.floor(t * 6)); } },
    END.woman,
    { until: () => isHome('trader') && trader.rise === 0 },
    () => { all(-1); cast('guy', { dir: 1, head: 'talk' }); }, END.girl,
    () => { cast('trader', { dir: 1, up: false }); cast('guy', { dir: 1 }); }, END.trader,
    () => { cast('guy', { dir: 1, head: 'talk' }); }, ...END.onlyMe,
    () => { all(-1); cast('guy', { dir: -1, arm: 'high' }); }, END.points,
    () => { S.girlT = 0; }, { for: GAZE },
    END.window, END.sweets, () => { S.tiltAt = S.girlT + .8; }, END.tilt,
    () => { S.pose = 'give'; S.sheet = true; cast('trader', { dir: 1, face: 1, up: true }); cast('woman', { dir: 1, face: 1, up: true }); cast('guy', { dir: 1 }); },
    END.sheet, END.fingers,
    () => { S.sheet = false; S.pose = 'tea'; cast('woman', { dir: 1, face: -1, up: true }); }, { for: 4 },
    () => { cast('guy', { dir: 1, head: 'smile' }); }, END.bye,
    () => { S.breath = EXHALE; }, END.nod,                                 // кивок: корпус опускается, как на выдохе
    () => fadeThen(() => { S.mode = 'end'; }),
  ]);
}

// ---------- объекты ----------
// at: куда встать и куда смотреть; there: на месте ли; onRoad: сюда со спутником просто идут
const spot = (x, dir) => () => ({ x, dir });
const beside = x => () => S.x <= x ? { x: x - BESIDE, dir: 1 } : { x: x + BESIDE, dir: -1 };
const item = h => ({ pad: 4, there: () => true, at: () => ({ x: h.x, dir: 0 }), ...h, if() { return !S.hand && this.there(); } });
const inspect = key => () => { const [a, b = a] = LOOK[key], seen = S.seen['look-' + key]; S.seen['look-' + key] = 1; say(seen ? b : a); };
function knock() {
  burst(700, .08, .4); S.pose = 'shelf';
  run([{ for: .5 }, () => { inspect('kiosk')(); S.after = () => { S.pose = null; }; }]);
}
const WHOM = { woman: 'женщину', guy: 'парня', trader: 'торговца' }, TALL = { woman: 38, guy: 42, trader: 35 };
const folkItems = NAMES.flatMap(k => ['stop', 'kiosk'].flatMap(side => {
  const x = PLACES[k][side], at = beside(x);
  return [
    item({ x, w: 32, who: k, tall: TALL[k], label: 'взять за руку ' + WHOM[k], at, act: () => take(k), there: () => S.told && S.side[k] === side && isHome(k) }),
    item({ x, w: 32, label: side === 'stop' ? 'пустое место' : 'место в очереди', at, act: inspect(side === 'stop' ? k : 'queue'), there: () => (side === 'kiosk' || S.told) && (S.side[k] !== side || S.hand === k) }),
  ];
}));
HOT.stop = [
  { get x() { return S.x; }, w: 0, get label() { return here() === 'stop' ? 'оставить на остановке' : 'оставить у ларька'; }, if: () => S.hand && here(), act: leave },
  item({ x: 40, w: 30, label: 'подъезд', act: inspect('door') }),
  item({ x: 130, w: 36, pad: 6, label: 'теплотрасса', at: spot(PIPE_X, 1), act: inspect('pipe'), there: () => S.warmed }),
  item({ x: 190, w: 16, label: 'расписание', at: spot(178, 1), act: inspect('timetable') }),
  item({ x: 236, w: 28, label: 'лавка', at: spot(250, -1), act: inspect('bench') }),
  item({ x: 483, w: 24, label: 'снеговик', onRoad: true, at: () => S.x <= 483 ? { x: 468, dir: 1 } : { x: 498, dir: -1 }, act: inspect('snowman') }),
  item({ x: 760, w: 64, pad: 6, label: 'ларёк', at: spot(KIOSK_X, 1), act: knock }),
  ...folkItems,
];
// Нажатие на картинку: человек, предмет, сам Кейр, край кадра, пустая земля
function tapStop(x) {
  const hit = hotAt(HOT.stop.filter(h => h.there && h.there() && !(S.hand && h.onRoad)), x), mine = Math.abs(x - S.x);
  const self = mine <= 8 || (S.hand && Math.abs(x - S.people[S.hand].x) <= 8);
  if (self && !(hit && hit.who && Math.abs(hit.x - x) < mine)) { primary(); return; }
  if (hit) { go(S.hand ? { at: hit.at, act: leave } : hit); return; }
  const edge = x - S.cam > W - 32 ? PLACES.guy.kiosk - BESIDE : x - S.cam < 32 ? PLACES.guy.stop + BESIDE : null;
  goTo(edge !== null && (edge - S.x) * Math.sign(x - S.x) > 3 ? edge : x);         // край кадра ведёт сразу на другую сторону
}

// ---------- логика ----------
function updateFear(dt) {
  const pair = badPair();
  if (pair) { S.fear = { ...pair, level: S.snowing ? SNOWED_OUT : !S.warned ? 1 : beyond(HALF_AT) ? 3 : 2 }; S.fearT = FEAR_FADE; }
  else if (S.fear) { S.fear.level = 0; if ((S.fearT -= dt) <= 0) S.fear = null; }
  // пока кто-то белеет, в кадре и он, и Кейр
  S.look = S.pan ?? (pair && S.warned ? (S.x + S.people[pair.victim].x) / 2 : null);
}
function updateStop(dt) {
  const side = here(); if (side && side !== S.from) crossed(side);
  if (S.mode === 'play' && !S.lines.length && !busy() && S.fadeTo === 0) events();
  updateFear(dt);
  if (S.girlT >= 0) S.girlT += dt;
  for (const k of NAMES) updatePerson(k, S.people[k], dt);
  S.link = linkHands();
  updatePassers(dt);
  updateWarmth(dt);
  for (const b of S.bits) { b.t += dt; if (b.t > 0) { b.vy += 60 * dt; b.y += b.vy * dt; } }
  S.bits = S.bits.filter(b => b.y < FLOOR + 2);
}
// Свет у груди: на одного или на двоих. Пар трубы, капли со свеса ларька
function updateWarmth(dt) {
  const paired = S.hand !== null, rate = S.pose === 'warm' ? dt / 1.2 : dt * 2;
  S.solo = clamp(S.solo + (S.warmed && !paired ? rate : -rate), 0, 1);
  S.pair = clamp(S.pair + (paired ? rate : -rate), 0, 1);
  const dx = paired ? (S.people[S.hand].x - S.x) / 2 : 0;
  S.pairDx += (dx - S.pairDx) * Math.min(1, dt * 6);
  S.warm = S.warmed;
  if ((S.pipeT += dt) > .5) { S.pipeT = 0; puff(130 + Math.random() * 10, FLOOR - 21, 3, -9, 2, 2); }
  if ((S.dripT += dt) > 1.5) { S.dripT = 0; S.bits.push({ x: [732, 776, 792][Math.floor(Math.random() * 3)], y: FLOOR - 51, vy: 0, w: 1, col: '#7d869a', t: 0 }); }
}
