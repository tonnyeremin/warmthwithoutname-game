// Автопрохождение в headless Chrome. Без зависимостей.
//   node --experimental-websocket tools/playtest.mjs <сценарий> <папка для снимков>; без аргументов печатает список сценариев
// Сценарии независимы, их можно запускать параллельно, но не больше трёх сразу: иначе не успевают за ожиданием. Код выхода 1, если что-то сломано.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const scenarios = { yard, borders, paper, wall, mobile, full, 'stop-solve': stopSolve, 'stop-bad': stopBad, 'stop-cold': stopCold, 'stop-free': stopFree, 'stop-rules': stopRules, signs: pressSigns };
const [name, out] = process.argv.slice(2);
if (!scenarios[name] || !out) { console.error('usage: playtest.mjs <' + Object.keys(scenarios).join('|') + '> <out-dir>'); process.exit(2); }
mkdirSync(out, { recursive: true });

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9400 + Object.keys(scenarios).indexOf(name);
// Скрытой вкладке Chrome почти останавливает requestAnimationFrame, и игра замирает
const AWAKE = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'];
const profile = mkdtempSync(join(tmpdir(), 'playtest-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--window-size=1280,832', '--no-first-run', '--mute-audio', ...AWAKE, new URL('../public/game/index.html', import.meta.url).href + (name.startsWith('stop') ? '#stop' : '')], { stdio: 'ignore' });
const closed = new Promise(r => chrome.on('exit', r));
// Прерванный сценарий забирает свой Chrome с собой, иначе следующий запуск подключится к старому
const quit = why => { console.error(`${name}: FAIL ${why}`); chrome.kill(); process.exit(1); };
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => quit('прерван'));
setTimeout(() => quit('дольше двух минут'), 120000).unref();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [], pending = new Map();
let ws, id = 0;

const cmd = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expression) {
  const r = await cmd('Runtime.evaluate', { expression });
  if (r.exceptionDetails) throw new Error(expression.slice(0, 80) + ': ' + r.exceptionDetails.exception?.description);
  return r.result.value;
}
async function until(expression, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await ev(expression)) return;
  throw new Error('не дождались: ' + expression);
}
async function shot(n) { writeFileSync(join(out, `${name}-${n}.png`), Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
async function press(code) { for (const type of ['keyDown', 'keyUp']) await cmd('Input.dispatchKeyEvent', { type, code, key: code }); }
const hold = (type, code) => cmd('Input.dispatchKeyEvent', { type, code, key: code });
async function click(x, y) { for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); }
const check = async (expression, text) => { if (!await ev(expression)) throw new Error(`${text}: не верно ${expression}`); };
const phone = async width => {
  await cmd('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 2, mobile: true }); await cmd('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(300);
  if (await ev('cv.getBoundingClientRect().width') !== width) throw new Error('холст не по ширине экрана: ' + await ev('cv.style.width + " окно " + innerWidth'));
};

// ---------- ход игры ----------
// Ожидания ускоряются обычными шагами update(1/60): правила те же. Всё, что прозвучало, копится в heard
const TOOLS = `heard = []; { const sayWas = say, quietWas = quiet;
    say = (lines, after) => { heard.push(...[].concat(lines)); sayWas(lines, after); }; quiet = t => { heard.push(t); quietWas(t); }; }
  skipUntil = (f, s) => { for (let i = 0; i < s * 60; i++) { if (f()) return true; update(1 / 60); } return f(); };
  idle = () => S.target === null && !busy() && S.lock === 0 && S.fade === 0 && S.fadeTo === 0
    && Math.abs(clamp((S.look ?? S.x) - W / 2, 0, SCENES[S.place].w - W) - S.cam) < 1;     // и камера доехала
  spare = x => !HOT[S.place].some(h => h.w && (!h.there || h.there()) && (!h.if || S.hand || h.if()) && Math.abs(h.x - x) < h.w / 2 + 1) && Math.abs(x - S.x) > 9;0`;
const skip = s => ev(`for (let i = 0; i < ${s} * 60; i++) update(1 / 60)`);
// Дождаться, пока Кейр дойдёт или заговорят
async function settle() { if (!await ev('skipUntil(() => S.lines.length > 0 && S.lock === 0 && S.fade < 1 && S.fadeTo === 0 || S.mode !== "play" || idle(), 60)')) throw new Error('игра не остановилась'); }
// Как жмёт игрок: клавишей, на картинку или на подпись под ней
let byKey = true;
async function act() {
  if (byKey) return press('KeyE');
  const p = JSON.parse(await ev('(() => { const b = textEl.getBoundingClientRect(); return JSON.stringify([b.left + b.width / 2, b.top + 30]); })()')); await click(...p);
}
async function readAll() { for (await settle(); await ev('S.lines.length > 0'); await settle()) await act(); }
async function tap(sx) { const p = JSON.parse(await ev(`(() => { const b = cv.getBoundingClientRect(); return JSON.stringify([b.left + ${sx} / W * b.width, b.top + b.height * .7]); })()`)); await click(...p); }
const label = () => ev('textParts().filter(p => p[1] === "hint").map(p => p[0]).join()');
async function labelIs(text) { const l = await label(); if (l !== `[ ${text} ]`) throw new Error(`ждали подпись «${text}», а там «${l}»`); }
// Дойти нажатиями до места x в сцене: если его нет в кадре, по краю картинки
async function visit(x) {
  await settle();
  for (let i = 0; i < 12; i++) {
    if (i && await ev(`S.lines.length > 0 || Math.abs(S.x - ${x}) < 3`)) return;      // пришёл или остановили
    const sx = await ev(`${x} - S.cam`);
    if (sx > 4 && sx < 316) { await tap(sx); await settle(); return; }
    const e = await ev(`(() => { for (let k = 4; k < 100; k += 3) { const e = ${sx} > 0 ? 320 - k : k; if (spare(e + S.cam)) return e; } })()`);
    await tap(e); await settle();
  }
  throw new Error('не дошёл до ' + x);
}
// Клавишами до точки, где выполнится условие
async function walkUntil(code, expression) {
  await hold('keyDown', code); await until(`keys.${code} || S.lines.length > 0`);
  const ok = await ev(`skipUntil(() => S.lines.length > 0 || busy() || (${expression}), 40)`); await hold('keyUp', code); await until(`!keys.${code}`);
  if (!ok) throw new Error('не дошёл: ' + expression);
}
// Реплики правят часто, поэтому сценарии помнят их место в таблицах игры, а здесь только узнаваемые имена
const LINES = {
  'Ночевать негде': "YARD.start", 'Окна гаснут': "YARD.windows", 'Остановите Землю': "YARD.bench[0]", 'А меня просто высадили': "YARD.bench[1]",
  'Замуровали': "YARD.door[0]", 'Откройте, милиция': "YARD.push", 'Надо пойти погреться': "IDLE[0]", 'Уши отваливаются': "IDLE[1]",
  'Замёрзну я тут': "BACK.garage.first", 'собаки': "BACK.garage.again[0]", 'Туда не пойду': "BACK.garage.again[1]",
  'дальше не пойду': "BACK.door.first", 'Проверять не буду': "BACK.door.again[0]", 'Хватит гулять': "BACK.door.again[1]",
  'Лучше гляну': "BACK.hall.first", 'К ящикам': "BACK.hall.again[0]", 'топят. Живём': "HALL.radiator[0]", 'Птичку жалко': "HALL.nightEnd[0]",
  'К батарее': "BACK.hallSheet.again[0]", 'Лист забыл': "HALL.doorDawn", 'Надо меньше пить': "HALL.dawnEnd[1]", 'Строителей': "HALL.stairs",
  'Снег перестал': "END.all", 'Береги руку': "TAKE.guyStop", 'Лепота': "LEAVE.guyKiosk", 'Ты уже синий': "LEAVE.guyWarmUp",
  'Утром деньги': "HEAT.window.first[0]", 'Теперь за дедом или': "NEXT['kiosk:guy']", 'Меня? Обратно?': "TAKE.guyBack",
  'Туда-сюда водят': "ROAD.guyBack", 'Штирлиц': "LEAVE.guyBack", 'До пятницы': "WAIT[0]", 'Терминатор тоже': "WAIT[1]", 'Вернулся!': "TAKE.guyWaited",
  'Пилите, Шура': "ROAD.guyWaited", 'Кто крайний?': "LEAVE.womanWithGuy[0]", 'В чём сила': "ROAD.guy", 'Ларёк справа': "SAY.light",
  'Теперь деда бери': "LEAVE.guyBackTrader", 'Ног не чувствую': "COLD.feet", 'Зуб на зуб': "COLD.teeth.first",
  'В подъезде же всё написано': "SAY.rules[0]", 'Держи, болтун': "END.offer", 'Лёд тронулся': "END.ice", 'Склифосовский': "LEAVE.traderWithGuy[0]",
  'Теперь бабку бери': "LEAVE.guyBackWoman", 'про девочку ляпну': "WARN['trader-stop']", 'Веди бабку назад': "DIRECT.leadWoman",
  'Видишь суслика': "WARN['woman-stop']", 'Веди деда назад': "DIRECT.leadTrader", 'возьми деда': "DIRECT['trader-stop']",
  'возьми бабку': "DIRECT['woman-stop']", 'три секунды молчу': "WARN['trader-kiosk']", 'Я ей окно': "WARN['woman-kiosk']",
  'никто не бегает': "SAY.better", 'Сквозит что-то': "FLED.woman.first[2]", 'Форрест': "FLED.trader.first[2]", 'Дубль два': "AGAIN.tries[0]",
  'Никуда я не бегал': "AGAIN.traderBack", 'Сквозит': "FLED.woman.first[2]", 'Хулиганы': "FLED.trader.again[0]", 'старушка': "FLED.woman.again[0]",
  'Дубль три': "AGAIN.tries[1]", 'говорю каждый шаг': "AGAIN.tries[2]", 'Бери меня и веди к ларьку': "NEXT['stop:woman,guy,trader']",
  'за бабкой. Всё равно': "NEXT['kiosk:guy']", 'Теперь деда или бабку': "NEXT['stop:woman,trader']", 'Теперь бабку веди': "NEXT['stop:woman,guy']",
  'Теперь за парнем': "NEXT['kiosk:woman,trader']", 'Остался я': "NEXT['stop:guy']", 'Отпускаю тебя и иду греться': "COLD.wallLead",
  'Сначала погреюсь': "COLD.wallFree", 'Быстро влево': "COLD.toStop", 'Быстро вправо': "COLD.toKiosk", 'кина не будет': "FLED.cold[0]",
  'я старался': "FLED.cold[1]", 'такая тёплая': "FLED.cold[2]", 'Назад, к окошку': "COLD.kioskFree", 'Отпущу тебя и к трубе': "COLD.stopLead",
  'ж-ж-ж': "HEAT.pipe[0]", 'Кейр обнял трубу': "HEAT.pipe[1]", 'Отпущу тебя и к окошку': "COLD.kioskLead", 'Третий час прошу': "SAY.passerGone",
  'на свежем воздухе': "LOOK.door[0]", 'Остановка правее': "LOOK.door[1]", 'Кейр тоже': "LOOK.pipe[0]",
  'Снизу карандашом: «Не ждите».': "LOOK.timetable[1]", 'Вся лавка в снегу': "LOOK.bench[0]", 'Недавно.': "LOOK.bench[1]",
  'Теперь назад, за парнем': "NEXT['kiosk:']", 'Тут занято': "LOOK.queue[0]", 'завтра в долг': "LOOK.kiosk[1]", 'держал авоську': "LOOK.snowman[0]",
  'что греться не надо': "LOOK.snowman[1]", 'разглядеть не успел': "TAKE.guyAlone", 'Теперь деда веди': "NEXT['stop:guy,trader']",
  'Пришёл один': "NEXT['kiosk:']", 'Теперь за дедом': "NEXT['kiosk:guy']", 'Я тут первая стояла': "TAKE.womanKiosk",
  'там и поставил': "LEAVE.womanStop", 'Посреди дороги не брошу': "SAY.noStop", 'Лучше сяду': "BACK.hallSheet.first", 'что-то белеет': "HALL.enter",
  'Дед пусть греется': "DIRECT['trader-kiosk']", 'Бабка пусть греется': "DIRECT['woman-kiosk']", 'Шаг: деда оставить': "NEXT['kiosk:guy,trader']",
  'Шаг: бабку оставить': "NEXT['kiosk:woman,guy']", 'через шесть минут': "LOOK.timetable[0]", 'Пусто, но занято': "LOOK.queue[1]",
  'Смотреть в музее': "LOOK.kiosk[0]",
};
async function heard(text, times = 1) {
  if (!LINES[text]) throw new Error('нет в LINES: ' + text);
  const n = await ev(`heard.filter(t => t === ${LINES[text]}).length`); if (n !== times) throw new Error(`«${text}» прозвучало ${n} раз, а не ${times}. Всё подряд: ${await ev('JSON.stringify(heard)')}`);
}

// ---------- сцена 1 ----------
async function yard() {
  await shot('title'); await press('KeyE'); await heard('Ночевать негде');
  await walkUntil('ArrowRight', 'S.x > 170'); await shot('pipes');
  await walkUntil('ArrowRight', 'S.x > 420'); await shot('window'); await heard('Окна гаснут');
  await visit(549); await shot('bench'); await readAll(); await heard('Остановите Землю'); await heard('А меня просто высадили');
  await visit(420); await settle(); await sleep(60); await shot('fir'); await check('S.lines[0] === YARD.fir[0]', 'ёлка'); await readAll();
  await visit(602); await readAll(); await heard('Замуровали'); await labelIs('толкнуть сильнее'); await shot('door');
  await ev('quiet(YARD.lit)'); await check('textParts().length === 2', 'тихая строка закрыла подпись');
  await act(); await readAll(); await check("S.place === 'hall'", 'не вошёл'); await heard('Откройте, милиция'); await heard('что-то белеет'); await sleep(200); await shot('hall');
}
// Долго стоит, уходит за край. Во дворе никто не говорит, куда идти
async function borders() {
  await press('KeyE'); await ev('skipUntil(() => S.quietT <= 0, 20)');
  await skip(14.3); await check('heard.length === 1', 'пожаловался раньше 15 с'); await skip(1); await heard('Надо пойти погреться'); await sleep(60); await shot('cold');
  await skip(5 + 23.5); await check('heard.length === 2', 'вторая жалоба раньше 25 с'); await skip(1.5); await heard('Уши отваливаются');
  await skip(180); await check('IDLE.every(t => heard.includes(t)) && heard.every((t, i) => t !== heard[i - 1])', 'пять жалоб по кругу');
  await ev('S.quietT = 0, S.idleT = 24, 0'); await walkUntil('ArrowRight', 'S.x > 60'); await ev('S.quietT = 0, heard.length = 0, 0');
  await skip(14); await walkUntil('ArrowRight', 'S.x > 80'); await skip(14.5); await check('heard.length === 0', 'шаг не сбросил отсчёт');
  await visit(226); await skip(60); await check('heard.length === 2 && S.lines.length === 2', 'говорит поверх реплики'); await readAll();
  // у двери жалоба и подпись вместе
  await phone(390); await ev('S.x = 602, 0'); await skip(22); await check('textParts().length === 2 && textEl.scrollHeight <= textEl.clientHeight', 'жалоба и подпись двери'); await sleep(60); await shot('door-cold');
  // стрелка всё время нажата: разворачивается сам и остаётся с управлением
  for (const [from, code, stop, texts] of [[40, 'ArrowLeft', 60, ['Замёрзну я тут', 'собаки', 'Туда не пойду', 'собаки']], [40, 'ArrowRight', 630, ['дальше не пойду', 'Проверять не буду', 'Хватит гулять', 'Проверять не буду']]]) {
    await ev(`S.x = ${from}, S.vel = 0, heard.length = 0, 0`);
    for (const [i, text] of texts.entries()) {
      await ev('heard.length = 0'); await hold('keyDown', code); await until(`keys.${code}`); await ev('skipUntil(() => S.lines.length > 0, 40)'); await heard(text);
      if (!i) await check(stop === 60 ? 'S.x < 24 && S.x > 20' : 'S.x > 648 && S.x < 652', 'порог'); await readAll(); await hold('keyUp', code); await until(`!keys.${code}`);
      await check(`Math.abs(S.x - ${stop}) < 1 && S.dir === ${stop === 60 ? 1 : -1} && !busy()`, 'не вернулся сам');
    }
  }
  await ev('S.x = 40, S.quietT = 0, 0'); byKey = false; await skip(2); await tap(6); await settle(); await check("BACK.garage.again.includes(S.lines[0])", 'нажатие за порог'); await readAll();
  await check('![YARD, IDLE, BACK.garage, BACK.door].flatMap(t => Object.values(t).flat(2)).some(t => /подъезд|вправо|влево|направо|налево/.test(t))', 'во дворе сказали, куда идти');
}
const inHall = () => ev("S.mode = 'play', S.place = 'hall', S.x = 44, S.doorTries = 1, 0");
async function unfold(n) {
  for (let i = 0; await ev("S.mode === 'paper'"); i++) { if (n) { await skip(.3); await sleep(60); await shot(n + i); } else await skip(.3); await act(); }
  await readAll();
}
async function lookAtWall() {
  await visit(262); await settle(); if (await ev("S.mode !== 'wall'")) await act();
  await until("S.mode === 'wall'"); await skip(.3); await act(); await until("S.mode === 'play'"); await readAll();
}
async function paper() {
  await inHall();
  for (const text of ['Лучше гляну', 'К ящикам', 'К ящикам']) { await ev('heard.length = 0'); await visit(31); await labelIs('выйти во двор').catch(() => {}); await readAll(); await heard(text); await check("S.place === 'hall' && Math.abs(S.x - 120) < 1", 'ушёл ночью'); await labelIs('взять бумажную фигурку'); }
  await visit(218); await readAll(); await heard('топят. Живём'); await labelIs('погреть руки у батареи');
  for (const x of [105, 175]) {                          // крайние ящики тоже ведут к фигурке
    await inHall(); await visit(x); await check("S.lines[0] === HALL.bird", 'ящик на ' + x);
    if (x === 105) await ev('S.lines = [], S.after = null, 0');
  }
  await shot('bird'); await readAll(); await unfold('night');
  await check('S.hasSheet', 'лист не в кармане'); await heard('Птичку жалко'); await labelIs('почтовые ящики');
  // к батарее только после стены
  await visit(218); await check("S.lines[0] === HALL.notYet", 'пустили спать до стены'); await readAll(); await labelIs('батарея'); await check('!S.dawn && !S.sitting', 'уснул до стены');
  await lookAtWall(); await visit(150); await readAll();
  for (const text of ['Лучше сяду', 'К батарее', 'К батарее']) { await ev('heard.length = 0'); await visit(31); await readAll(); await heard(text); await check("S.place === 'hall' && Math.abs(S.x - 218) < 1", 'вышел с листом'); await labelIs('сесть у батареи и отдохнуть'); }
  await act(); await settle(); await shot('sit'); await readAll();
  await check('S.dawn && !S.sitting', 'утро не наступило'); await labelIs('поднять лист с пола'); await shot('dawn');
  await visit(31); await readAll(); await heard('Лист забыл');
  await visit(214); await readAll(); await unfold('prints'); await heard('Надо меньше пить');
  await check("S.place === 'stop' && S.mode === 'play' && !S.told", 'вторая сцена не началась'); await shot('stop');
}
// Крупный план стены: ночью и утром, клавишей и нажатием, батарее и листу не мешает
async function wall() {
  const open = async () => { await visit(262); await settle(); if (await ev("S.mode !== 'wall'")) { await labelIs('рассмотреть надписи'); await act(); } await until("S.mode === 'wall'"); await skip(.3); };
  await ev("S.mode = 'play', S.place = 'hall', S.x = 60, 0"); await sleep(60); await open();
  await sleep(100); await shot('night'); await heard('Строителей', 0); await skip(20); await check("S.mode === 'wall'", 'закрылась сама');
  await press('ArrowLeft'); await skip(.2); await check("S.mode === 'wall' && S.x > 250", 'стрелка увела от стены');
  await act(); await until("S.mode === 'play'"); await heard('Строителей'); await readAll(); await sleep(60); await shot('hall');
  await act(); await press('KeyE'); await check("S.mode === 'wall'", 'двойное нажатие закрыло сразу'); await skip(.3); await press('KeyE'); await until("S.mode === 'play'"); await readAll(); await heard('Строителей');
  await phone(390); byKey = false; await open(); await sleep(100); await shot('phone'); await tap(160); await until("S.mode === 'play'"); await labelIs('рассмотреть надписи');
  await check('textEl.scrollHeight <= textEl.clientHeight', 'текст не помещается');
  // граница с батареей
  for (const [x, text] of [[241, 'погреть руки у батареи'], [246, 'рассмотреть надписи']]) { await ev(`S.x = ${x}, 0`); await labelIs(text); }
  await ev('S.hasSheet = true, 0'); await visit(218); await readAll(); await check('S.dawn', 'не уснул'); await labelIs('поднять лист с пола');
  await open(); await act(); await until("S.mode === 'play'"); await labelIs('рассмотреть надписи'); await visit(214); await readAll(); await check("S.mode === 'paper'", 'лист не поднять после стены');
  await check('WALL.every(q => q.sign ? SIGNS[q.sign] : [...q.text.toUpperCase()].every(c => FONT[c]))', 'нет буквы для надписи');
}

// ---------- сцена 2 ----------
const PLACE = { trader: [290, 676], woman: [326, 640], guy: [362, 604] };
const at = (k, side) => PLACE[k][side === 'stop' ? 0 : 1];
// Вход: труба и разговор с парнем. Возвращает, сколько экранов прошло до первого решения
async function enter() {
  await readAll();
  if (byKey) { await walkUntil('ArrowRight', 'false').catch(() => {}); await readAll(); await walkUntil('ArrowRight', 'false').catch(() => {}); }
  else { await visit(130); await readAll(); await visit(362); }
  await readAll(); await check('S.told && S.warmed && S.x === 344 && S.look === null', 'разговор с парнем'); await labelIs('взять за руку парня');
}
// Перевести k (или никого) на другую сторону
async function cross(k, to) {
  const from = to === 'kiosk' ? 'stop' : 'kiosk', moves = await ev('S.moves');
  await readAll();
  if (k) {
    await ev('skipUntil(() => NAMES.every(isHome), 6)'); await visit(at(k, from)); await readAll(); await check(`S.hand === '${k}'`, 'не взял за руку');
  }
  const over = to === 'kiosk' ? 'S.x >= 578' : 'S.x <= 388';
  for (let i = 0; i < 6 && !await ev(over); i++) { if (byKey) await walkUntil(to === 'kiosk' ? 'ArrowRight' : 'ArrowLeft', over); else await visit(to === 'kiosk' ? 586 : 380); await readAll(); }
  await skip(.1); await check(`${over} && S.moves === ${moves + 1}`, 'не перешёл: ' + k);
  if (!k) return;
  await labelIs(to === 'kiosk' ? 'оставить у ларька' : 'оставить на остановке'); await act(); await sleep(50);
  await check(`S.hand === null && S.side.${k} === '${to}'`, 'не оставил');
  if (to === 'kiosk' && !await ev('S.finale')) { await readAll(); await warm('окошка'); }
}
// Погреться, как предлагает подпись
async function warm(where) {
  await labelIs('погреться у ' + where); await act(); await settle(); await check('S.chill === 0', 'не согрелся'); await readAll();
}
const SOLVE = (first, second) => [['guy', 'kiosk'], [null, 'stop'], [first, 'kiosk'], ['guy', 'stop'], [second, 'kiosk'], [null, 'stop'], ['guy', 'kiosk']];
async function finale(shots) {
  await check('S.finale && S.moves === 7', 'финал не начался');
  for (let i = 0; i < 80 && await ev("S.mode === 'play'"); i++) {
    await settle(); const line = await ev('S.lines[0] || ""');
    if (shots && /болтун|вы крайний|стояла девочка|наклонила|отпечатками|заходи/.test(line)) { await ev('for (let i = 0; i < 70; i++) update(1 / 60)'); await sleep(60); await shot('end' + String(i).padStart(2, '0')); }
    if (line === await ev('END.all')) await check('S.x > 725 && S.x < 727 && S.dir === -1 && NAMES.every(isHome)', 'расстановка в финале');
    await act(); await sleep(20);
  }
  await until("S.mode === 'end' && S.fade === 0"); await sleep(60); await shot(shots ? 'outro' : 'outro-phone');
  await check("textEl.scrollHeight <= textEl.clientHeight && textEl.querySelectorAll('a').length === OUTRO.links.filter(l => l[1]).length", 'заглушка в конце');
  // нажатие на ссылку не начинает игру сначала; саму страницу не открываем
  await ev("linked = 0; textEl.querySelector('a').addEventListener('click', e => { e.preventDefault(); linked++; }); 0");
  await click(...JSON.parse(await ev("(() => { const b = textEl.querySelector('a').getBoundingClientRect(); return JSON.stringify([b.left + b.width / 2, b.top + b.height / 2]); })()"))); await sleep(60);
  await check("linked === 1 && S.mode === 'end'", 'ссылка в конце'); await act();
  await check("S.mode === 'title' && S.place === 'yard' && !S.finale && S.moves === 0 && S.people.guy.x === 362", 'нет возврата в начало');
}
const ALL_ROADS = ['Береги руку', 'Лепота', 'Ты уже синий', 'Утром деньги', 'Теперь за дедом или', 'Меня? Обратно?', 'Туда-сюда водят', 'Штирлиц', 'До пятницы', 'Терминатор тоже', 'Вернулся!', 'Пилите, Шура', 'Кто крайний?', 'В чём сила', 'Ларёк справа', 'Теперь деда бери', 'Ног не чувствую', 'Зуб на зуб'];
async function stopSolve() {
  await enter(); await check('heard.length <= 14', 'экранов до первого решения'); await heard('В подъезде же всё написано');
  for (const [k, to] of SOLVE('woman', 'trader')) await cross(k, to);
  for (const t of ALL_ROADS) await heard(t); await check("!heard.some(t => [WARN, COLD].flatMap(t => Object.entries(t)).some(([k, v]) => t === v && !k.startsWith('feet'))) && S.fails === 0", 'предупреждение в решении');
  await finale(true); await heard('Держи, болтун'); await heard('Лёд тронулся');
  await phone(390); byKey = false; await ev("start(), heard.length = 0, 0"); await enter();
  for (const [k, to] of SOLVE('trader', 'woman')) { await cross(k, to); if (k === 'trader') { await readAll(); await shot('phone'); } }
  for (const t of ['Меня? Обратно?', 'До пятницы', 'Вернулся!', 'Склифосовский', 'Теперь бабку бери']) await heard(t);
  await finale(false);
}
// Готовая расстановка без разговоров: кто где стоит и где Кейр
const setup = (g, t, w, x) => ev(`start(); Object.assign(S, { mode: 'play', place: 'stop', lines: [], after: null, passers: [], fade: 0, fadeTo: 0, onFade: null, warmed: true, told: true, seen: { meet: 1, bump: 1, third: 1, light: 1 } });
  for (const [k, side] of [['guy', '${g}'], ['trader', '${t}'], ['woman', '${w}']]) { S.side[k] = side; const p = S.people[k]; p.x = PLACES[k][side]; p.frost = side === 'stop' ? 1 : 0; }
  S.learned = true; S.x = ${x}; S.from = here(); heard.length = 0; update(1 / 60)`);
// Карточка: снимок, причина, совет, двойное нажатие; потом загадка с начала
async function card(why, tip, fails, name) {
  await readAll(); await ev("skipUntil(() => S.mode === 'fail', 8)"); await check(`S.mode === 'fail' && S.fails === ${fails}`, 'нет карточки'); await act(); await sleep(40); await check("S.mode === 'fail' && S.fadeTo === 0", 'карточка проскочила');
  await skip(1); await sleep(80); if (name) await shot(name); await check(`textParts()[0][0] === CARD.why.${why} + '\\n' + CARD.${tip} && textEl.scrollHeight <= textEl.clientHeight`, 'карточка: ' + tip);
  await act(); await until("S.mode === 'play'"); await settle();
  await check("S.mode === 'play' && S.x === 344 && S.dir === 1 && S.hand === null && S.chill === 0 && S.moves === 0 && !S.waited && S.told && S.warmed && NAMES.every(k => isHome(k) && S.side[k] === 'stop')", 'загадка не сначала');
}
const TIPS = { trader: 'first.trader', woman: 'first.woman', cold: 'first.cold', lead: 'second.lead', stop: 'second.stop', kiosk: 'second.kiosk', cold2: 'second.cold', order: 'third.pair', cold3: 'third.cold' };
async function stopBad() {
  byKey = false; await phone(390);
  // [кто где, кого ведёт, с кем остался парень, почему, что делать, как ушёл]
  for (const [g, t, w, k, other, warn, tip, how] of [
    ['stop', 'stop', 'stop', 'woman', 'trader', 'про девочку ляпну', 'Веди бабку назад', 'lead'],
    ['stop', 'stop', 'stop', 'trader', 'woman', 'Видишь суслика', 'Веди деда назад', 'lead'],
    ['stop', 'stop', 'kiosk', null, 'trader', 'про девочку ляпну', 'возьми деда', 'stop'],
    ['stop', 'kiosk', 'stop', null, 'woman', 'Видишь суслика', 'возьми бабку', 'stop'],
    ['kiosk', 'kiosk', 'stop', null, 'trader', 'три секунды молчу', 'Дед пусть греется', 'kiosk'],
    ['kiosk', 'stop', 'kiosk', null, 'woman', 'Я ей окно', 'Бабка пусть греется', 'kiosk'],
  ]) {
    const stop = g === 'stop', home = stop ? 380 : 586, away = stop ? 586 : 380, runner = other === 'trader' ? 'trader' : 'guy', name = `${other}-${how}`;
    const leaveSide = async () => { if (k) { await visit(at(k, g)); await readAll(); } await visit(away); };
    await setup(g, t, w, home); await leaveSide();
    await check(`S.warned && Math.abs(S.x - ${stop ? 400.5 : 565.5}) < 1.2 && S.target === null`, 'предупреждение ' + name); await heard(warn);
    await skip(1.2); await check(`[S.x, S.people.${runner}.x].every(x => x - S.camX > 15 && x - S.camX < 305)`, 'в кадре не оба'); await sleep(60); await shot(name + '-warn');
    await readAll(); await heard(tip); await visit(home + (stop ? 6 : -6)); await check('!S.warned && S.fails === 0', 'не отменилось'); await heard('никто не бегает');
    await visit(away); await heard(warn); await heard(tip, 2); await readAll();
    // первый побег из трёх экранов
    await visit(away); await ev('skipUntil(() => S.lines.length > 0, 8)'); await check(`Math.abs(S.x - ${stop ? 444.5 : 521.5}) < 1.2 && S.fails === 1`, 'провал ' + name);
    await act(); await skip(.7); await sleep(60); await check(`S.people.${runner}.run === ${stop ? -1 : 1} && S.lines.length === 1`, 'не бежит во время реплики'); await shot(name + '-run');
    if (other === 'woman') { await check(`S.people.woman.face === ${stop ? 1 : -1}`, 'бабка обернулась'); await act(); await settle(); await heard('Сквозит что-то'); await check(`S.people.woman.face === ${stop ? 1 : -1}`, 'бабка обернулась'); }
    else { await act(); await settle(); await heard('Форрест'); await skip(3); }
    await check(`Math.abs(S.people.${runner}.x - S.cam - 160) > 172`, 'не убежал из кадра'); await card(other, TIPS[other], 1, name + '-card');
    await heard('Дубль два'); await heard('Никуда я не бегал', other === 'trader' ? 1 : 0); await readAll(); await labelIs('взять за руку парня');
  }
  // три провала подряд: советы, короткие сцены, потом каждый шаг вслух до самого конца
  await setup('stop', 'stop', 'stop', 380);
  for (const [n, k, other, tip, text] of [[1, 'woman', 'trader', TIPS.trader, 'Форрест'], [2, 'trader', 'woman', TIPS.lead, 'Сквозит'], [3, 'woman', 'trader', TIPS.order, 'Хулиганы'], [4, 'trader', 'woman', TIPS.order, 'старушка']]) {
    await visit(at(k, 'stop')); await readAll(); for (let i = 0; i < 3 && await ev(`S.fails < ${n}`); i++) { await visit(586); if (await ev(`S.fails < ${n}`)) await readAll(); }
    await readAll(); await heard(text); await card(other, tip, n, n === 3 ? 'card-order' : null); await readAll();
  }
  await heard('Дубль три'); await heard('говорю каждый шаг', 2); await heard('Никуда я не бегал'); await check('S.coach', 'не подсказывает');
  for (const [i, [k, to]] of SOLVE('trader', 'woman').entries()) {     // первый шаг звучал дважды: после третьего и после четвёртого провала
    await readAll(); await ev('skipUntil(() => NAMES.every(isHome), 6)'); await skip(.2); await heard(['Бери меня и веди к ларьку', 'за бабкой. Всё равно', 'Теперь деда или бабку', 'Шаг: деда оставить', 'Теперь бабку веди', 'Теперь за парнем', 'Остался я'][i], i ? 1 : 2); await cross(k, to);
  }
  await check('S.finale', 'по подсказкам не дошёл');
  // Кейр ушёл сразу, а человек ещё идёт к своему месту
  await setup('kiosk', 'kiosk', 'stop', 600); await ev("S.people.trader.x = 620, S.people.trader.goTo = 676, 0"); for (let i = 0; i < 3 && await ev('S.fails === 0'); i++) { await visit(380); await readAll(); }
  await ev("skipUntil(() => S.mode === 'fail', 8)"); await check("S.mode === 'fail' && S.reason === 'trader'", 'ушёл, пока старик шёл к ящику');
}
// Кейр мёрзнет от дороги, греется у окошка и у трубы
async function stopCold() {
  byKey = false;
  const chill = async (n, text) => { if (Math.abs(await ev('S.chill') - n) > 2) throw new Error(`${text}: ${await ev('S.chill')}, а не ${n}`); };
  // учебный шаг: от ларька не уйти, пока не погрелся
  await setup('stop', 'stop', 'stop', 380); await ev('S.learned = false, 0'); await visit(362); await readAll(); await visit(586); await chill(190, 'переход');
  await visit(380); await heard('Отпускаю тебя и иду греться'); await readAll(); await check('S.x === 586 || Math.abs(S.x - 586) < 1', 'не вернулся на 586'); await labelIs('оставить у ларька');
  await act(); await readAll(); await heard('Ты уже синий'); await labelIs('погреться у окошка'); await sleep(60); await shot('label');
  await visit(380); await heard('Сначала погреюсь'); await readAll(); await check('Math.abs(S.x - 586) < 1 && !S.learned', 'ушёл, не погревшись'); await labelIs('погреться у окошка');
  await act(); await ev('skipUntil(busy, 8)'); await skip(.5); await sleep(60); await shot('window'); await settle(); await check('S.x > 725 && S.chill === 0 && S.learned', 'обогрев'); await heard('Утром деньги'); await readAll(); await skip(.1);
  await heard('Теперь за дедом или'); if ((await label()).includes('погреться')) throw new Error('греться уже нечего'); await skip(6); await labelIs('ларёк');
  // время и ходьба по стороне тепла не тратят
  await visit(604); await readAll(); await ev('S.hand = null, S.side.guy = "kiosk", S.people.guy.goTo = 604, 0'); await visit(700); await visit(586); await check('S.chill === 0', 'мёрзнет у ларька');
  await ev("goTo(480), 0"); await settle(); const was = await ev('S.chill'); await skip(180); await chill(was, 'мёрзнет стоя'); await chill(98, 'половина дороги');
  // стадии: скорость, поза, вид
  for (const [c, speed, name] of [[0, 38, 'cold0'], [135, 38, 'cold1'], [305, 32, 'cold2'], [435, 26, 'cold3']]) {
    await setup('stop', 'stop', 'stop', 480); await ev(`S.from = 'stop', S.goChill = 200, S.coldWarned = true, S.coldSaid = 2, S.chill = ${c}, 0`); await skip(1); await sleep(80); await shot(name);
    await ev('goTo(560), 0'); await skip(1); const v = await ev('S.vel'); if (Math.abs(v - speed) > .5) throw new Error(`скорость ${v}, а не ${speed}`);
  }
  // край стороны три раза туда и обратно в каждом заходе: доходит живым
  for (const [from, to, start] of [[380, 586, 0], [586, 380, 0], [380, 586, 190]]) {
    await setup('stop', 'stop', 'stop', from); await ev(`S.chill = ${start}, 0`); const out = from === 380 ? 408 : 558;
    for (let i = 0; i < 3; i++) { await ev(`goTo(${out}), 0`); await settle(); await readAll(); await ev(`goTo(${from}), 0`); await settle(); await readAll(); }
    if (start) await check('S.chill < CHILL_GO', 'запас на топтание'); await ev(`goTo(${to}), 0`); await settle(); await readAll(); if (await ev('here() === null')) { await ev(`goTo(${to}), 0`); await settle(); } await check(`Math.abs(S.x - ${to}) < 2 && S.fails === 0`, 'не дошёл после топтания');
  }
  // предупреждение на дороге: до ближайшего края дойти можно
  for (const x of [389, 482, 484, 577]) {
    await setup('stop', 'stop', 'stop', x < 400 || x === 482 ? 380 : 586);
    await ev(`S.x = ${x}, S.goChill = 200, S.chill = 429.9, S.vel = 0, goTo(${x} + (S.from === 'stop' ? 6 : -6)), 0`); await settle();
    if (await ev('S.lines.length')) { await heard(await ev('S.x < 483') ? 'Быстро влево' : 'Быстро вправо'); await readAll(); await visit(await ev('S.x < 483') ? 380 : 586); }
    await check('here() !== null && S.fails === 0 && S.chill <= 460', 'после предупреждения не дошёл с ' + x);
  }
  // третий переход: предупреждение на выходе, замерзание, карточка, три совета
  const steps = [];
  for (const [n, text, tip] of [[1, 'кина не будет', TIPS.cold], [2, 'я старался', TIPS.cold2], [3, 'такая тёплая', TIPS.cold3]]) {
    if (n === 1) await setup('stop', 'stop', 'stop', 586); else await ev("S.x = 586, S.from = 'kiosk', 0");
    await ev('S.chill = 380, S.coldSaid = 2, 0'); await visit(380); await check('Math.abs(S.x - 565.5) < 1.2 && S.fails === ' + (n - 1), 'предупреждение на выходе'); await heard('Назад, к окошку', n); await readAll();
    await visit(380); await check('S.fails === ' + n, 'не замёрз'); steps.push(Math.round(await ev('578 - S.x'))); await heard(text); await sleep(60); if (n === 1) await shot('frozen'); await card('cold', tip, n, n === 1 ? 'card' : null); await readAll();
  }
  console.log('замёрз на третьем переходе, px от края: ' + steps);
  // труба: подпись на всей стороне, обогрев, переход; со спутником сначала оставить
  await setup('stop', 'stop', 'stop', 380); await ev('S.chill = 380, 0'); await labelIs('погреться у трубы'); await visit(362); await readAll(); await check("S.hand === 'guy'", 'нажатие на человека важнее');
  await visit(586); await heard('Отпущу тебя и к трубе'); await readAll(); await visit(380); await labelIs('оставить на остановке'); await act(); await readAll(); await skip(1); await warm('трубы'); await check('Math.abs(S.x - 118) < 1', 'не у трубы'); await heard('ж-ж-ж'); await sleep(60); await shot('pipe');
  await ev('S.chill = 200, 0'); await labelIs('погреться у трубы'); await visit(130); await skip(2); await heard('Кейр обнял трубу'); await visit(362); await readAll(); await visit(586); await check('here() === "kiosk"', 'переход после трубы');
  // парень у ларька без обогрева: берёт, холод предупреждает на выходе. Пара и холод: одна остановка
  await setup('kiosk', 'stop', 'stop', 586); await ev('S.chill = 380, 0'); await visit(604); await readAll(); await check("S.hand === 'guy'", 'не взял без обогрева'); await visit(380); await heard('Отпущу тебя и к окошку'); await readAll();
  await setup('kiosk', 'kiosk', 'stop', 586); await ev('S.chill = 380, 0'); await visit(380); await check('S.lines.length === 3 && S.lines[0] === WARN["trader-kiosk"] && S.lines[2] === COLD.kioskFree', 'пара и холод вместе');
  await check("S.warned && S.coldWarned", 'оба предупреждения'); await readAll(); await visit(586); await warm('окошка'); await check('S.fails === 0', 'честный возврат');
}
const mash = () => ev(`for (let i = 0; i < 6; i++) {
  for (const code of ['KeyE', 'ArrowLeft']) for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code }));
  cv.click(); textEl.click(); update(1 / 60); } 0`);
async function stopFree() {
  // минута у расписания: разговор всё равно начинается
  await readAll(); await walkUntil('ArrowRight', 'S.x >= 118'); await check('S.warmed', 'труба'); await readAll();
  await walkUntil('ArrowRight', 'S.x > 185'); await labelIs('расписание'); await act(); await readAll(); await skip(60);
  await walkUntil('ArrowRight', 'false').catch(() => {}); await readAll(); await heard('Третий час прошу'); await check('S.told', 'разговор без прохожего');
  // подпись называет того, к кому Кейр повёрнут
  await ev('S.dir = -1, 0'); await labelIs('взять за руку бабку'); await ev('S.dir = 1, 0'); await labelIs('взять за руку парня');
  // осмотр всего; дважды, повтор другой
  byKey = false;
  for (const [x, a, b] of [[40, 'на свежем воздухе', 'Остановка правее'], [130, 'Кейр тоже', ''], [190, 'через шесть минут', 'Снизу карандашом: «Не ждите».'], [236, 'Вся лавка в снегу', 'Недавно.']]) {
    await visit(x); await readAll(); await visit(x); await readAll(); await heard(a, x === 130 ? 2 : 1); if (b) await heard(b, x === 190 ? 2 : 1);
  }
  await visit(586); await readAll(); await act(); await readAll(); await skip(.1); await check('S.learned && S.chill === 0', 'один у ларька'); await heard('Теперь назад, за парнем');
  for (const [x, a, b] of [[604, 'Тут занято', ''], [676, 'Пусто, но занято', ''], [760, 'Смотреть в музее', 'завтра в долг']]) { await visit(x); if (x === 760) await shot('kiosk'); await readAll(); await visit(x); await readAll(); await heard(a, x === 676 ? 3 : 1); if (b) await heard(b); }
  await check('S.moves === 1 && !S.warned', 'ушёл один от троих'); await check('Math.abs(S.x - 726) < 1', 'точка у ларька');
  for (const text of ['держал авоську', 'что греться не надо']) { await visit(483); await readAll(); await heard(text); await ev('S.chill = 0'); }
  // лишние переходы с парнем: подсказка на девятом
  await visit(380); await readAll(); await skip(.1); await ev('S.hint = false, heard.length = 0, 0');
  for (let i = 0; await ev('S.moves') < 9; i++) { await cross('guy', i % 2 ? 'stop' : 'kiosk'); await readAll(); }
  await heard('разглядеть не успел'); await ev('skipUntil(() => !S.hint, 6)'); await heard(await ev("here() === 'stop' ? 'Бери меня и веди к ларьку' : 'Теперь за дедом или'")); await check('!S.hint', 'подсказка не снялась');
  // подсказка по каждой расстановке
  for (const [g, t, w, x, text] of [['stop', 'stop', 'stop', 380, 'Бери меня и веди к ларьку'], ['stop', 'stop', 'kiosk', 380, 'Теперь деда веди'], ['stop', 'kiosk', 'stop', 380, 'Теперь бабку веди'], ['stop', 'kiosk', 'kiosk', 380, 'Остался я'], ['kiosk', 'stop', 'stop', 380, 'Теперь деда или бабку'],
    ['stop', 'stop', 'stop', 586, 'Пришёл один'], ['kiosk', 'stop', 'stop', 586, 'Теперь за дедом'], ['kiosk', 'kiosk', 'stop', 586, 'Шаг: деда оставить'], ['kiosk', 'stop', 'kiosk', 586, 'Шаг: бабку оставить'], ['stop', 'kiosk', 'kiosk', 586, 'Теперь за парнем']]) {
    await setup(g, t, w, x); const was = await ev('JSON.stringify([S.side, S.x, S.chill])'); await skip(180);
    if (await ev('JSON.stringify([S.side, S.x, S.chill])') !== was) throw new Error('за три минуты что-то изменилось');
    await ev('S.hint = true, 0'); await skip(.1); await heard(text); await readAll();
  }
  // оставить на самых краях, лишние слова у женщины и торговца
  await setup('stop', 'stop', 'kiosk', 690); await visit(640); await readAll(); await heard('Я тут первая стояла'); await ev('S.target = 728, S.act = null, 0'); await settle(); await skip(1); await check('S.x > 726 && S.people.woman.x <= 728', 'край'); await act(); await skip(6); await readAll(); await check("isHome('woman')", 'не дошла с 728');
  await visit(640); await readAll(); await ev('S.target = 26, S.act = null, 0'); await settle(); await act(); await skip(12); await check("isHome('woman') && S.side.woman === 'stop'", 'не дошла с 26'); await readAll(); await heard('там и поставил');
  // со спутником туда и обратно, не отпуская; действие на дороге
  await setup('stop', 'stop', 'stop', 380); await visit(362); await readAll(); await visit(586); await visit(380); await ev('S.chill = 0'); await check("S.hand === 'guy' && S.moves === 2", 'не отпуская');
  await ev('S.target = 480, S.act = null, 0'); await settle(); await check('S.x > 470', 'на дороге'); if (await label()) throw new Error('на дороге есть подпись'); await act(); await sleep(60); await heard('Посреди дороги не брошу'); await check("S.hand === 'guy'", 'отпустил на дороге');
  for (const [x, on] of [[388, 1], [389, 0], [577, 0], [578, 1]]) await check(`(S.x = ${x}, !!near()) === ${!!on}`, 'подпись «оставить» на ' + x);
  // нажатие на другого человека со спутником: оставить своего здесь, второго не брать
  await setup('stop', 'stop', 'stop', 380); await visit(362); await readAll(); await visit(290); await readAll(); await skip(3); await check('S.hand === null && NAMES.every(isHome)', 'второго не брать');
  // повёл парня, нажал на торговца и, не дойдя, на подпись: оставить один раз. Реплики здесь нет, поэтому цель сама не сбрасывается
  await setup('stop', 'stop', 'stop', 380); await visit(362); await readAll(); await tap(await ev('290 - S.cam')); await skip(.3); await check('S.act !== null && S.x > 320', 'идёт к старику');
  await act(); await sleep(60); await skip(4); await check("S.hand === null && !('null' in S.side) && NAMES.every(isHome)", 'оставить на ходу');
  // частые нажатия и двойное «оставить»
  await setup('stop', 'stop', 'stop', 344); await ev('S.dir = 1, primary(), 0'); await ev('skipUntil(busy, 2)'); await mash(); await check("S.hand === 'guy' && Math.abs(S.x - 344) < 1", 'жест прервался'); await readAll();
  await act(); await act(); await sleep(40); await check('S.hand === null', 'двойное нажатие взяло снова'); await skip(2); await readAll();
  for (let i = 0; i < 40; i++) await mash(); await ev('S.target = null, 0'); await readAll(); await check('NAMES.every(k => S.side[k] === "stop")', 'частые нажатия');
  // потеря фокуса
  await hold('keyDown', 'ArrowLeft'); await until('S.moving'); await ev("dispatchEvent(new Event('blur'))"); await skip(1); await check('!S.moving', 'идёт после потери фокуса'); await hold('keyUp', 'ArrowLeft');
  // шаг: земля и герой не дрожат, спутник не дальше верёвки, опорная стопа стоит
  await setup('stop', 'stop', 'stop', 344); await visit(362); await readAll();
  const bad = await ev(`(() => { let bad = 0; for (const x of [728, 60, 500, 380]) { skipUntil(idle, 5); S.chill = 0; goTo(x); for (let i = 0; i < 1500 && S.target !== null; i++) {
      const cam = S.camX, sx = S.x, hero = Math.round(S.x) - cam; update(1 / 60);
      if ((S.camX - cam) * (S.x - sx) < 0 || Math.abs(Math.round(S.x) - S.camX - hero) > 1 || Math.abs(Math.round(S.x) - Math.round(S.people.guy.x)) > 24) bad++; } } return bad; })()`);
  if (bad) throw new Error('дрожание при ходьбе, кадров: ' + bad);
  const feet = await ev(`[[K_WALK, 3], [G_WALK, 3], [V_WALK, 3], [W_WALK, 2]].map(([m, step]) => { const h = Math.max(...m.map(f => f.length)); let least = 9;
    const sole = p => [...(m[phaseOf(p, step, m.length)][h - 1] || '')].flatMap((c, i) => c === 'e' ? [i + legShift(p, step) + p] : []);
    for (let p = 0; p < m.length * step * 2; p++) { const next = sole(p + 1); least = Math.min(least, sole(p).filter(x => next.includes(x)).length); } return least; }).join()`);
  console.log('пикселей опорной стопы остаётся на месте: ' + feet); if (feet.split(',').some(n => n < 2)) throw new Error('стопа скользит');
}
// Перебор по самому коду: из каждой расстановки и с любым холодом делаем каждый ход настоящей игрой и смотрим, куда попали
async function stopRules() {
  const report = JSON.parse(await ev(`(() => {
    const place = (g, t, w, keir, chill) => { start(); Object.assign(S, { mode: 'play', place: 'stop', lines: [], after: null, passers: [], fade: 0, fadeTo: 0, onFade: null, warmed: true, told: true, learned: true, waited: true, seen: { meet: 1, bump: 1, third: 1 } });
      for (const [k, side] of [['guy', g], ['trader', t], ['woman', w]]) { S.side[k] = side; S.people[k].x = PLACES[k][side]; } S.x = keir === 'stop' ? 380 : 586; S.from = keir; S.chill = chill; update(1 / 60); };
    const key = () => [here(), S.side.guy, S.side.trader, S.side.woman].join(), START = 'stop,stop,stop,stop';
    const calm = () => { for (let i = 0; i < 9000; i++) { if (S.finale) return; if ((S.lines.length || S.mode === 'fail') && !deaf()) { primary(); if (S.mode === 'fail') update(1 / 60); } else if (S.target === null && !busy() && !S.lines.length && !S.fade && !S.fadeTo && !S.lock) return; else update(1 / 60); } throw new Error('зависло'); };
    // греется, если игра это предлагает; упрямый идёт дальше после любого предупреждения, послушный возвращается и греется
    const warmUp = () => { const h = near(); if (h && h.urgent) { go(h); calm(); if (S.chill) throw new Error('не согрелся'); return true; } return false; };
    let worst = 0, warned = 0, saved = 0, least = 999;
    const move = (state, k, chill, heats) => { const [keir, g, t, w] = state.split(','); place(g, t, w, keir, chill); if (heats) warmUp();
      if (k) { const p = S.people[k]; S.x = p.x - 18; S.dir = 1; go(active().find(h => h.who === k)); calm(); if (S.hand !== k) throw new Error('не взял'); }
      const to = keir === 'stop' ? 586 : 380;
      for (let i = 0; i < 6 && (here() === keir || !here()) && !S.fails; i++) { goTo(to); calm(); }
      if (S.fails) return key() === START && S.chill === 0 && !S.hand ? 'провал ' + S.reason : 'провал, но не сначала';
      worst = Math.max(worst, heats ? S.chill : 0); if (S.hand) { near().act(); if (S.finale) return 'финал'; calm(); } return key(); };
    const graph = {}, frozen = [], sides = ['stop', 'kiosk'], COLDS = [0, 60, 130, 190, 300, 339, 341, 380, 430, 460]; snow.length = 0; initAudio = () => {};      // без снега и звука перебор в разы быстрее
    for (const a of sides) for (const g of sides) for (const t of sides) for (const w of sides) { const s = [a, g, t, w].join(); if (g === 'kiosk' && t === g && w === g) continue;
      graph[s] = {};
      for (const k of [null, ...NAMES]) if (!k || { guy: g, trader: t, woman: w }[k] === a) {
        graph[s][k] = move(s, k, 0, true);
        for (const c of COLDS) {
          const stubborn = move(s, k, c, false); if (stubborn.includes('cold')) frozen.push(c);
          const wise = move(s, k, c, true); if (wise !== graph[s][k]) throw new Error('с холодом ' + c + ' после обогрева иначе: ' + s + ' ' + k + ' ' + wise);
          if (stubborn !== graph[s][k] && !stubborn.includes('cold')) throw new Error('холод ' + c + ' изменил ход: ' + stubborn);
        }
      }
      // с любым холодом на стороне: выйти, услышать предупреждение, вернуться живым, согреться
      for (const c of COLDS) { const [keir] = [a]; place(g, t, w, keir, c); const dir = keir === 'stop' ? 1 : -1; goTo(483 + 90 * dir); calm(); if (S.fails) throw new Error('провал без предупреждения');
        if (here() === null) {
          for (let n = 0; n < 3 && !here() && !S.fails; n++) { const nearest = S.coldWarned && S.goChill <= CHILL_GO; if (S.coldWarned) warned++;
            goTo((nearest ? S.x >= 483 : keir !== 'stop') ? 586 : 380); for (let i = 0; i < 4000 && S.target !== null; i++) { update(1 / 60); if (!here()) least = Math.min(least, CHILL_MAX - S.chill); } calm(); }
          if (S.fails || !here()) throw new Error('не вернулся: ' + s + ' ' + c); if (S.chill > CHILL_GO && !warmUp()) throw new Error('негде согреться'); saved++; } }
    }
    const far = { [START]: 0 }, queue = [START], ways = { [START]: 1 }; let shortest = null, solutions = 0;
    while (queue.length) { const s = queue.shift(); for (const n of Object.values(graph[s])) { if (n.startsWith('провал')) continue; if (n === 'финал') { if (shortest === null || far[s] + 1 === shortest) { shortest = far[s] + 1; solutions += ways[s]; } continue; }
      if (!(n in far)) { far[n] = far[s] + 1; ways[n] = 0; queue.push(n); } if (far[n] === far[s] + 1) ways[n] += ways[s]; } }
    const wins = new Set(['финал']); for (let grew = true; grew;) { grew = false; for (const s in graph) if (!wins.has(s) && Object.values(graph[s]).some(n => wins.has(n))) { wins.add(s); grew = true; } }
    // решение подряд, без остановок: сколько холода набирается
    place('stop', 'stop', 'stop', 'stop', 0); const peaks = [];
    for (const [k, to] of [['guy', 586], [null, 380], ['trader', 586], ['guy', 380], ['woman', 586], [null, 380], ['guy', 586]]) {
      if (k) { go(active().find(h => h.who === k)); calm(); } for (let i = 0; i < 3 && Math.abs(S.x - to) > 2; i++) { goTo(to); calm(); } peaks.push(Math.round(S.chill)); if (k) { near().act(); calm(); } if (to === 586 && !S.finale) warmUp(); }
    const done = S.finale && !S.fails && !S.coldWarned, all = Object.values(graph).flatMap(Object.values);
    start(); return JSON.stringify({ states: Object.keys(graph).length, moves: all.length, fled: all.filter(n => n.startsWith('провал')).length, wrong: all.filter(n => n === 'провал, но не сначала').length, reached: Object.keys(far).length,
      shortest, solutions, stuck: Object.keys(graph).filter(s => !wins.has(s)), frozenFrom: Math.min(...frozen), warned, saved, least: Math.round(least), done, peaks }); })()`));
  console.log(JSON.stringify(report)); console.log(`запас в решении: до предупреждения ${430 - Math.max(...report.peaks)} px, до замерзания ${530 - Math.max(...report.peaks)} px`);
  if (report.shortest !== 7 || report.solutions !== 2 || !report.done) throw new Error('кратчайшее решение ' + report.shortest + ', таких ' + report.solutions);
  if (report.stuck.length || report.wrong) throw new Error('есть тупик');
}

// ---------- значки ----------
// Каждый значок загорается под мышкой, а нажатие на него ведёт героя и делает то, что обещано
async function pressSigns() {
  const spots = { yard: [100, 226, 500], hall: [100, 240], stop: [60, 230, 344, 640] };
  const list = async (place, x) => {
    await ev(`start(); Object.assign(S, { mode: 'play', place: '${place}', warmed: true, told: true, learned: true, passers: [], x: ${x}, fade: 0, fadeTo: 0, onFade: null, lines: [], after: null, quietT: 0, seen: { meet: 1, bump: 1, third: 1, light: 1 } }); if ('${place}' === 'stop') S.from = here(); 0`);
    await settle(); await ev('skipUntil(() => Math.abs(clamp(S.x - W / 2, 0, SCENES[S.place].w - W) - S.cam) < .2, 10)'); await sleep(60);
    return JSON.parse(await ev('JSON.stringify(signs.map(({ kind, x, y }, i) => ({ kind, x, y, i })).filter(s => s.x > 4 && s.x < W - 4))'));
  };
  const at = async s => JSON.parse(await ev(`(() => { const b = cv.getBoundingClientRect(); return JSON.stringify([b.left + ${s.x} / W * b.width, b.top + ${s.y - 9} / H * b.height]); })()`));
  let pressed = 0;
  for (const [place, xs] of Object.entries(spots)) for (const x of xs) {
    const all = await list(place, x); if (!all.length) throw new Error(`нет значков: ${place} ${x}`);
    for (const s of all) {
      await list(place, x); const p = await at(s);
      await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] }); await sleep(40);
      await check(`signAt(mouse) === signs[${s.i}]`, `значок ${s.kind} не под мышкой в ${place} от ${x}`); if (pressed === 1) await shot('hover');
      await click(...p); await sleep(30); await settle();
      await check("S.lines.length > 0 || S.mode !== 'play' || S.hand !== null || S.sitting || S.quietT > 0", `значок ${s.kind} в ${place} от ${x}`); pressed++;
    }
  }
  // взял парня: стрелка у края ведёт к ларьку, значок «оставить» оставляет
  await list('stop', 344); await ev("take('guy'), 0"); await readAll(); await sleep(60);
  const press = async kind => { const s = JSON.parse(await ev(`JSON.stringify(signs.find(s => s.kind === '${kind}') || null)`)); if (!s) throw new Error('нет значка ' + kind); await click(...await at(s)); await sleep(30); await settle(); await sleep(60); };
  await press('go'); await check('here() === "kiosk" && S.hand === "guy"', 'стрелка не ведёт к ларьку'); await readAll(); await sleep(60);
  await press('drop'); await check('S.hand === null && S.side.guy === "kiosk"', 'значок «оставить»');
  console.log('нажато значков: ' + pressed);
}

// ---------- телефон и вся игра ----------
async function mobile() {
  byKey = false; await phone(390); await shot('title'); await act(); await sleep(100);
  // кнопка ходьбы: держишь - идёт, отпустил - стоит
  const right = JSON.parse(await ev("(() => { const b = document.getElementById('right').getBoundingClientRect(); return JSON.stringify({ x: b.left + b.width / 2, y: b.top + b.height / 2, width: b.width, was: S.x }); })()"));
  if (right.width < 44) throw new Error('кнопка ходьбы мала или не видна');
  const finger = type => cmd('Input.dispatchMouseEvent', { type, x: right.x, y: right.y, button: 'left', clickCount: 1 });
  await finger('mousePressed'); await until(`S.x > ${right.was} + 6`); await finger('mouseReleased'); await until('!keys.ArrowRight && !S.moving'); await shot('signs');
  await visit(146); await shot('talk'); await readAll();
  // каждая реплика второй сцены помещается под картинкой, тихая строка вместе с самой длинной подписью
  const fits = async width => {
    const long = JSON.parse(await ev(`(() => { const deep = v => typeof v === 'string' ? [v] : Object.values(v).flatMap(deep), all = [YARD, IDLE, HALL, SAY, TAKE, ROAD, LEAVE, WAIT, COLD, HEAT, WARN, DIRECT, FLED, AGAIN, NEXT, END, LOOK].flatMap(deep), out = [];
      const free = () => textEl.scrollHeight <= textEl.clientHeight && document.documentElement.scrollWidth <= innerWidth;
      S.anim = { t: -1e9, for: 0 };
      for (const t of all) { S.lines = [t]; drawText(); if (!free()) out.push(t); if (t.length > 90) out.push('длиннее 90: ' + t); }
      S.lines = []; S.anim = null; const nearWas = near; near = () => ({ label: 'сесть у батареи и отдохнуть' });
      for (const t of [ROAD, IDLE, COLD, NEXT, HEAT.window.again, HEAT.pipe, SAY.bump, SAY.call, SAY.light, SAY.noStop, SAY.better, HALL.enter].flatMap(deep)) { S.quiet = t; S.quietT = 5; drawText(); if (!free()) out.push('с подписью: ' + t); }
      near = nearWas; S.quietT = 0; S.mode = 'fail';
      for (const reason of ['trader', 'woman', 'cold']) for (const fails of [1, 2, 3]) for (const failHow of ['lead', 'stop', 'kiosk']) { Object.assign(S, { reason, fails, failHow }); drawText(); if (!free()) out.push('карточка: ' + reason + fails + failHow); }
      S.mode = 'play'; S.fails = 0; drawText(); return JSON.stringify(out); })()`));
    if (long.length) throw new Error(`не помещается при ${width}: ` + long.join(' | '));
  };
  for (const w of [390, 360, 320]) { await phone(w); await fits(w); }
  await phone(390); await ev("location.hash = '#stop'"); await until("S.place === 'stop'"); await enter(); await shot('meet');
  await act(); await readAll(); await check("S.hand === 'guy'", 'подпись под картинкой не нажимается'); await check('textParts().length === 2', 'тихая строка и подпись вместе'); await sleep(60); await shot('both');
  await visit(586); await sleep(60); await shot('lead'); await check('S.x > 584', 'край картинки не ведёт к ларьку');
  // сам Кейр - то же действие
  await tap(await ev('S.x - S.cam')); await sleep(60); await check('S.hand === null', 'нажатие на Кейра'); await readAll();
  await phone(280); await sleep(100); await check('document.documentElement.scrollWidth <= innerWidth', 'узкое окно');
}
// Вся игра подряд, как её видит игрок: только нажатия на подписанные объекты, без подстановки состояния
async function full() {
  byKey = false; await phone(390);
  const go = async (text, x) => { await visit(x ?? await ev(`(active().find(h => h.label === '${text}') || {}).x`)); };
  await tap(160); await sleep(50); await check("S.mode === 'play'", 'титул');
  await go('открыть дверь подъезда'); await readAll(); await go('толкнуть сильнее'); await readAll(); await check("S.place === 'hall'", 'подъезд'); await shot('hall');
  await go('взять бумажную фигурку'); await readAll(); await unfold(); await lookAtWall(); await go('сесть у батареи и отдохнуть'); await readAll(); await shot('morning');
  await go('поднять лист с пола'); await readAll(); await unfold(); await check("S.place === 'stop'", 'остановка');
  await enter(); await shot('stop');
  for (const [k, to] of SOLVE('trader', 'woman')) await cross(k, to);
  await finale(false); console.log('реплик за игру: ' + await ev('heard.length'));
}

let failed = false;
try {
  let page;
  for (let i = 0; i < 50 && !page; i++) { await sleep(200); page = await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => null); }
  if (!page) throw new Error('Chrome не запустился');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { pending.get(d.id)(d.result ?? {}); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  await cmd('Runtime.enable'); await cmd('Page.bringToFront'); await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });
  await until("typeof S === 'object' && S.fade === 0"); await ev(TOOLS);
  await scenarios[name]();
  if (!errors.length) console.log(`${name}: ok`);
} catch (e) { failed = true; console.error(`${name}: FAIL ${e.message}`); if (ws) console.error(await ev("JSON.stringify({ vis: document.visibilityState, t: S.t, x: S.x, cam: S.cam, target: S.target, busy: busy(), hand: S.hand, side: S.side, line: S.lines[0], mode: S.mode, place: S.place })").catch(() => '')); }
finally { chrome.kill(); await closed; rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
if (errors.length) { failed = true; console.error(`${name}: FAIL ошибки в игре:\n` + [...new Set(errors)].join('\n')); }
process.exit(failed ? 1 : 0);
