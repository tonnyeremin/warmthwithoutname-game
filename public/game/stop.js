'use strict';
// Сцена 2 «Остановка»: переправа. Правила, порядок событий, объекты. Реплики в stop-text.js, люди в stop-folk.js,
// рисунок в stop-art.js, числа из design/stop3-play.md.

const STOP_END = 388, KIOSK_START = 578, KIOSK_END = 728;    // край остановки, край стороны ларька, дальше хода нет
const WARN_AT = 12, FLEE_AT = 56;                            // сколько Кейр отошёл от края: предупреждение, побег
const PIPE_X = 118, GUY_X = 344, KIOSK_X = 726;              // где Кейр останавливается
const BESIDE = 18;                                           // так Кейр встаёт рядом с человеком
const LOCK = .4, GAZE = 3, CARD_LOCK = .6;
// Холод Кейра: сколько px дороги пройдено после обогрева. Один переход - 190
const CHILL_1 = 130, CHILL_2 = 300, CHILL_3 = 430, CHILL_MAX = 530;    // зябнет, мёрзнет, последнее предупреждение, замёрз
const CHILL_GO = 340, CHILL_SIDE = 460;                      // с большим ещё одного перехода не хватит; потолок на стороне
const CHILL_SOME = 20, HEAT_TIME = 1.2, FREEZE_TIME = 1.5;   // с этого места есть что греть; секунды
const FROZEN = 4, GLOW = [1, .75, .5, .25, 0], SPEED = [WALK_SPEED, WALK_SPEED, 32, 26, 0];   // по стадиям: свет у груди, шаг

// Загадка: сбрасывается и после провала
function puzzle() {
  return { side: { woman: 'stop', guy: 'stop', trader: 'stop' }, hand: null, took: 'stop', from: 'stop',
    people: Object.fromEntries(NAMES.map(k => [k, person(k)])), fear: null, fearT: 0,
    chill: 0, goChill: 0, coldSaid: 0, coldWarned: false, frozen: 0,            // coldSaid: о какой стадии уже сказал
    warned: false, waited: false, moves: 0, hint: false, hinted: null,
    solo: 0, pair: 0, pairDx: 0, pan: null };
}
function stopState() {
  return { ...puzzle(), warmed: false, told: false, learned: false, fails: 0, reason: null, failHow: null, coach: false,
    passers: [], bits: [], pipeT: 0, dripT: 0, cups: 0, handT: -1, sheet: false, girlT: -1, tiltAt: Infinity };
}
function enterStop() {
  Object.assign(S, { place: 'stop', x: 40, dir: 1, cam: 0 });
  addPasser(1, 90, -1);
  say(SAY.morning);
}
const stopEnd = () => !S.warmed ? PIPE_X : !S.told ? GUY_X : KIOSK_END;   // мимо трубы и мимо парня не пройти

// ---------- правила ----------
const sideAt = x => x <= STOP_END ? 'stop' : x >= KIOSK_START ? 'kiosk' : null;
const here = () => sideAt(S.x);
const staying = side => NAMES.filter(k => S.side[k] === side && k !== S.hand);
const beyond = px => S.from === 'stop' ? S.x > STOP_END + px : S.x < KIOSK_START - px;
// Опасная пара: Кейр ушёл, а на стороне остались ровно двое, и один из них парень
function badPair() {
  if (!S.told || S.finale || !beyond(0)) return null;
  const left = staying(S.from);
  if (left.length !== 2 || !left.includes('guy')) return null;
  const other = left.find(k => k !== 'guy');
  return { key: other + '-' + S.from, side: S.from, other, runner: other === 'trader' ? 'trader' : 'guy' };
}

// ---------- холод ----------
const coldStage = () => S.frozen ? FROZEN : S.chill >= CHILL_3 ? 3 : S.chill >= CHILL_2 ? 2 : S.chill >= CHILL_1 ? 1 : 0;
const keirSpeed = () => SPEED[coldStage()];
const roadX = x => clamp(x, STOP_END, KIOSK_START);
// Кейр прошёл от was до x: мёрзнет только на дороге и только если его ведёт игрок
function onStep(was, x) {
  const left = sideAt(was), side = sideAt(x);
  if (left && !side) S.goChill = S.chill;
  if (!busy()) S.chill += Math.abs(roadX(x) - roadX(was));
  if (!side || left) return;
  S.chill = Math.min(S.chill, CHILL_SIDE); S.coldWarned = false;
  if (side !== S.from) crossed(side);
}
const cooling = (from, dur) => t => { S.chill = from * Math.max(0, 1 - t / dur); };   // свет и цвет возвращаются по стадиям
function heat(place) {
  if (place === 'window') burst(700, .08, .4);
  S.pose = place === 'window' ? 'shelf' : 'warm';
  run([{ for: HEAT_TIME, each: cooling(S.chill, HEAT_TIME) }, () => { S.pose = null; S.chill = 0; S.coldSaid = 0; return heatLines(place); }]);
}
function heatLines(place) {
  if (place === 'window' && !S.learned) { S.learned = true; S.hint = true; return inTurn('window', HEAT.window); }
  if (!hintDue()) quiet(inTurn(place, HEAT[place]));            // следующий шаг важнее шутки
  return [];
}
// Слишком холодно, чтобы идти дальше: на выходе со стороны или, если вышел тёплым, посреди дороги
function coldWarning() {
  if (S.coldWarned) return [];
  const atExit = S.goChill > CHILL_GO;
  if (atExit ? !beyond(WARN_AT) : S.chill < CHILL_3) return [];
  S.coldWarned = true;
  return [COLD[atExit ? S.from + (S.hand ? 'Lead' : 'Free') : S.x >= (STOP_END + KIOSK_START) / 2 ? 'toKiosk' : 'toStop']];
}
// Тихие жалобы. Ждут, пока предыдущую строку успеют прочесть
function shiver() {
  const stage = Math.min(2, coldStage());
  if (stage <= S.coldSaid || S.quietT > 1.5) return;
  S.coldSaid = stage;
  if (stage === 2) quiet(inTurn('teeth', COLD.teeth)); else once('feet', () => quiet(COLD.feet));
}

// ---------- события в пути ----------
// Реплики из таблицы, если ещё не звучали
function first(table, name, key) {
  const id = name + '-' + key;
  if (S.seen[id]) return [];
  S.seen[id] = 1; return [].concat(table[key]);
}
const roadLine = key => first(ROAD, 'road', key).forEach(quiet);
function events() {
  if (!S.warmed) { if (S.x >= PIPE_X) atPipe(); return; }
  if (!S.told) { if (S.x >= GUY_X) meetGuy(); return; }
  if (here()) onSide(); else onRoad();
}
function onSide() {
  if (S.warned) { S.warned = false; once('better', () => quiet(SAY.better)); }
  if (hintDue()) giveHint();
}
function onRoad() {
  const pair = badPair();
  if (S.from === 'kiosk' && !S.learned) { goWarmFirst(); return; }
  if (pair && beyond(FLEE_AT)) { flee(pair); return; }
  if (S.chill >= CHILL_MAX) { freeze(); return; }
  const cry = pair && beyond(WARN_AT) && !S.warned ? pairWarning(pair) : [], cold = coldWarning();
  if (cry.length || cold.length) { halt(); S.dir = S.x >= (STOP_END + KIOSK_START) / 2 ? 1 : -1; say([...cry, ...cold]); return; }
  if (!pair && S.hand && S.from === 'stop' && staying('stop').join() === 'guy' && beyond(WARN_AT) && !S.waited && S.goChill <= CHILL_GO) {
    S.waited = true; halt(); S.dir = -1; run(WAIT); return;
  }
  if (!pair && S.hand) roadTalk();
  shiver();
}
function roadTalk() {
  if (S.from === 'stop' && S.x > 396) roadLine(S.hand === 'guy' && S.waited ? 'guyWaited' : S.hand);
  if (S.from === 'kiosk' && S.x < 548 && S.hand === 'guy' && staying('kiosk').length) roadLine('guyBack');
}
// Пока ни разу не грелся у окошка, от ларька не уходит
function goWarmFirst() {
  halt(); run([S.hand ? COLD.wallLead : COLD.wallFree, { walkTo: PLACES.guy.kiosk - BESIDE, face: 1, until: () => S.target === null, max: 3 }]);
}
function crossed(side) {
  S.from = side;
  if (!S.told) return;
  S.moves++; if (S.moves >= 9 && (S.moves - 9) % 4 === 0) S.hint = true;
}
// Следующий шаг: после первого обогрева, на лишних переходах, а после третьего провала в каждой новой расстановке
const arrangement = () => here() + ':' + staying(here()).join();
const hintDue = () => S.hint || (S.coach && arrangement() !== S.hinted);
function giveHint() {
  if (S.hand || !NAMES.every(isHome) || (here() === 'kiosk' && S.chill >= CHILL_1)) return;     // у ларька сначала греется
  S.hint = false; S.hinted = arrangement();
  if (NEXT[S.hinted]) quiet(NEXT[S.hinted]);
}

// ---------- вход ----------
function atPipe() {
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
  const told = key => first(LEAVE, 'leave', key);
  if (side === 'kiosk') {
    if (k === 'guy') return [...told('guyKiosk'), ...(S.learned ? [] : told('guyWarmUp'))];
    return [...told(k + 'Kiosk'), ...(S.side.guy === 'kiosk' ? told(k + 'WithGuy') : [])];
  }
  if (k !== 'guy') return told(k + 'Stop');
  if (S.took !== 'kiosk' || !staying('kiosk').length) return [];
  const near = staying('stop').find(n => n !== 'guy');
  return [...told('guyBack'), ...(near ? told(near === 'trader' ? 'guyBackTrader' : 'guyBackWoman') : [])];
}
function roadIdle() { if (S.hand) quiet(SAY.noStop); }

// ---------- опасная пара и провал ----------
// Первый раз с этой парой: почему и что делать, дальше только что делать
function pairWarning({ key }) {
  S.warned = true;
  const tip = DIRECT[S.hand ? (S.hand === 'woman' ? 'leadWoman' : 'leadTrader') : key];
  return [...first(WARN, 'warn', key), tip];
}
// Сцена провала, потом карточка
function fail(reason, how, scene) {
  halt(); S.fails++; S.reason = reason; S.failHow = how;
  run([...scene, () => fadeThen(() => { S.mode = 'fail'; S.lock = CARD_LOCK; })]);
}
function flee({ side, other, runner }) {
  const p = S.people[runner], where = side === 'stop' ? -1 : 1;   // прочь от Кейра
  const go = () => { p.rise = .2; p.run = p.dir = where; }, gone = { until: () => Math.abs(p.x - S.cam - W / 2) > W / 2 + 20, max: 5 };
  const lines = [].concat(inTurn('fled-' + other, FLED[other]));
  S.dir = where;                                              // Кейр смотрит вслед
  const scene = lines.length === 1 ? [go, lines[0], gone]
    : other === 'trader' ? [lines[0], go, lines[1], lines[2], gone] : [lines[0], go, lines[1], gone, lines[2]];
  fail(other, side === 'kiosk' ? 'kiosk' : S.hand ? 'lead' : 'stop',
    [{ until: () => isHome('guy') && isHome(other), max: 5 }, () => { S.pan = (S.x + p.x) / 2; }, { for: .4 }, ...scene]);
}
function freeze() {
  fail('cold', null, [() => { S.pose = 'hug'; }, { for: FREEZE_TIME, each: t => { S.frozen = Math.min(1, t / FREEZE_TIME); } }, inTurn('frozen', FLED.cold)]);
}
function cardText() {
  const { why, first, second, third } = CARD, cold = S.reason === 'cold';
  const tip = S.fails === 1 ? first[S.reason] : S.fails === 2 ? second[cold ? 'cold' : S.failHow] : third[cold ? 'cold' : 'pair'];
  return [[why[S.reason] + '\n' + tip, ''], ['[ ' + CARD.button + ' ]', 'hint']];
}
// Загадка с начала: все на остановке, Кейр согрет, вступление и разговор уже были
function tryAgain() {
  Object.assign(S, puzzle(), { mode: 'play', x: GUY_X, dir: 1, pose: null, look: null, coach: S.fails >= 3 });
  const line = AGAIN.tries[Math.min(S.fails, 3) - 1];
  say(S.reason === 'trader' ? [...first(AGAIN, 'again', 'traderBack'), line] : line);
}

// ---------- финал ----------
function finale() {
  const { woman, guy, trader } = S.people, thaw = cooling(S.chill, 1.5);
  S.finale = true; halt();
  const all = face => { for (const k of NAMES) S.people[k].cast = { dir: 1, face, up: true }; };
  const comes = (p, x) => { p.goTo = x; return { until: () => p.goTo === null }; };
  run([
    { for: 4, walkTo: KIOSK_X, face: -1, each: thaw, until: () => S.target === null && NAMES.every(isHome) },
    END.all,
    () => { cast('guy', { dir: 1, head: 'smile' }); }, END.ice,
    () => { cast('guy', null); cast('woman', { dir: 1, up: true }); }, END.order,
    () => { cast('woman', null); S.handT = 0; },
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
    ...END.woman,
    { until: () => isHome('trader') && trader.rise === 0 }, END.toast,
    () => { all(-1); cast('guy', { dir: 1, head: 'talk' }); }, END.girl,
    () => { cast('trader', { dir: 1, up: false }); cast('guy', { dir: 1 }); }, END.trader,
    () => { cast('guy', { dir: 1, head: 'talk' }); }, END.onlyMe,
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
const item = h => Object.defineProperties({ pad: 4, there: () => true, at: () => ({ x: h.x, dir: 0 }), if() { return !S.hand && this.there(); } },
  Object.getOwnPropertyDescriptors(h));                      // не ...h: подписи и места бывают вычисляемые
const inspect = key => () => { const [a, b = a] = LOOK[key], seen = S.seen['look-' + key]; S.seen['look-' + key] = 1; say(seen ? b : a); };
function knock() {
  burst(700, .08, .4); S.pose = 'shelf';
  run([{ for: .5 }, () => { inspect('kiosk')(); S.after = () => { S.pose = null; }; }]);
}
const WHOM = { woman: 'бабку', guy: 'парня', trader: 'старика' }, TALL = { woman: 38, guy: 42, trader: 35 };
const folkItems = NAMES.flatMap(k => ['stop', 'kiosk'].flatMap(side => {
  const x = PLACES[k][side], at = beside(x);
  return [
    item({ x, w: 32, who: k, tall: TALL[k], sign: 'hand', label: 'взять за руку ' + WHOM[k], at, act: () => take(k), there: () => S.told && S.side[k] === side && isHome(k) }),
    item({ x, w: 32, label: side === 'stop' ? 'пустое место' : 'место в очереди', at, act: inspect(side === 'stop' ? k : 'queue'), there: () => (side === 'kiosk' || S.told) && (S.side[k] !== side || S.hand === k) }),
  ];
}));
HOT.stop = [
  { get x() { return S.x; }, w: 0, sign: 'drop', get label() { return here() === 'stop' ? 'оставить на остановке' : 'оставить у ларька'; }, if: () => S.hand && here(), act: leave },
  // греться важнее людей и предметов: у ларька после любого перехода, на остановке, когда на дорогу уже не хватит
  item({ get x() { return S.x; }, w: 0, urgent: true, sign: 'fire', get label() { return 'погреться у ' + (here() === 'kiosk' ? 'окошка' : 'трубы'); },
    at: () => here() === 'kiosk' ? { x: KIOSK_X, dir: 1 } : { x: PIPE_X, dir: 1 }, act: () => heat(here() === 'kiosk' ? 'window' : 'pipe'),
    there: () => here() === 'kiosk' ? S.chill >= CHILL_1 || (S.chill >= CHILL_SOME && S.x >= 700) : here() === 'stop' && S.chill > CHILL_GO }),
  item({ x: 40, w: 30, sign: 'look', up: 56, label: 'подъезд', act: inspect('door') }),
  item({ x: 130, w: 36, pad: 6, get sign() { return S.chill >= CHILL_SOME ? 'fire' : 'look'; }, up: 34, get label() { return S.chill >= CHILL_SOME ? 'погреться у трубы' : 'теплотрасса'; }, at: spot(PIPE_X, 1),
    act: () => S.chill >= CHILL_SOME ? heat('pipe') : inspect('pipe')(), there: () => S.warmed }),
  item({ x: 190, w: 16, sign: 'look', up: 48, label: 'расписание', at: spot(178, 1), act: inspect('timetable') }),
  item({ x: 236, w: 28, sign: 'look', up: 28, label: 'лавка', at: spot(250, -1), act: inspect('bench') }),
  item({ x: 483, w: 24, sign: 'look', up: 34, label: 'снеговик', onRoad: true, at: () => S.x <= 483 ? { x: 468, dir: 1 } : { x: 498, dir: -1 }, act: inspect('snowman') }),
  item({ x: 760, w: 64, pad: 6, get sign() { return S.chill >= CHILL_SOME ? 'fire' : 'look'; }, up: 62, label: 'ларёк', at: spot(KIOSK_X, 1), act: () => S.chill >= CHILL_SOME ? heat('window') : knock() }),
  ...folkItems,
];
// Где встать на другой стороне: 1 - у ларька, -1 - на остановке
const acrossX = way => way > 0 ? PLACES.guy.kiosk - BESIDE : PLACES.guy.stop + BESIDE;
// Нажатие на картинку: человек, предмет, сам Кейр, край кадра, пустая земля
function tapStop(x) {
  const hit = hotAt(HOT.stop.filter(h => h.there && h.there() && !(S.hand && h.onRoad)), x), mine = Math.abs(x - S.x);
  const self = mine <= 8 || (S.hand && here() && Math.abs(x - S.people[S.hand].x) <= 8);
  if (self && !(hit && hit.who && Math.abs(hit.x - x) < mine)) { primary(); return; }
  if (hit) { go(S.hand ? { at: hit.at, act: leave } : hit); return; }
  // край кадра ведёт сразу на другую сторону. Но если людей на остановке ещё не видно, то сначала к ним
  const toStop = !S.hand && PLACES.guy.stop + BESIDE > S.cam + W;
  const edge = x - S.cam > W - 32 && !toStop ? acrossX(1) : x - S.cam > W - 32 || x - S.cam < 32 ? acrossX(-1) : null;
  goTo(edge !== null && (edge - S.x) * Math.sign(x - S.x) > 3 ? edge : x);
}

// Взял человека и ещё не перевёл: стрелка показывает, куда вести
const wayAcross = () => !S.hand || S.finale || S.from !== S.took ? 0 : S.from === 'stop' ? 1 : -1;

// ---------- логика ----------
function updateFear(dt) {
  const pair = badPair();
  if (pair) { S.fear = { ...pair, on: true }; S.fearT = FEAR_FADE; }
  else if (S.fear) { S.fear.on = false; if ((S.fearT -= dt) <= 0) S.fear = null; }
  // после предупреждения в кадре и Кейр, и тот, кто сбежит
  S.look = S.pan ?? (pair && S.warned ? (S.x + S.people[pair.runner].x) / 2 : null);
}
function updateStop(dt) {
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
  const cold = coldStage();
  S.warm = S.warmed && cold === 0; S.pant = cold === 3 ? 2 : cold === FROZEN ? 0 : 1;      // пар изо рта: греется - нет, совсем замёрз - вдвое чаще
  if ((S.pipeT += dt) > .5) { S.pipeT = 0; puff(130 + Math.random() * 10, FLOOR - 21, 3, -9, 2, 2); }
  if ((S.dripT += dt) > 1.5) { S.dripT = 0; S.bits.push({ x: [732, 776, 792][Math.floor(Math.random() * 3)], y: FLOOR - 51, vy: 0, w: 1, col: '#7d869a', t: 0 }); }
}
