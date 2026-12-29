// Автопрохождение в headless Chrome. Без зависимостей.
//   node --experimental-websocket tools/playtest.mjs <сценарий> <папка для снимков>; без аргументов печатает список сценариев
// Сценарии независимы, их можно запускать параллельно, но не больше трёх сразу: иначе не успевают за ожиданием. Код выхода 1, если что-то сломано.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const scenarios = { yard, paper, mobile, full, 'stop-solve': stopSolve, 'stop-bad': stopBad, 'stop-free': stopFree, 'stop-rules': stopRules };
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
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [], pending = new Map();
let ws, id = 0;

const cmd = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expression) {
  const r = await cmd('Runtime.evaluate', { expression });
  if (r.exceptionDetails) throw new Error(expression + ': ' + r.exceptionDetails.exception?.description);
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
  await cmd('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 2, mobile: true }); await sleep(300);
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
async function heard(text, times = 1) { const n = await ev(`heard.filter(t => t.includes(${JSON.stringify(text)})).length`); if (n !== times) throw new Error(`«${text}» прозвучало ${n} раз, а не ${times}`); }

// ---------- сцена 1 ----------
async function yard() {
  await shot('title'); await press('KeyE'); await heard('Попутка высадила Кейра');
  await walkUntil('ArrowRight', 'S.x > 170'); await shot('pipes');
  await walkUntil('ArrowRight', 'S.x > 420'); await shot('window'); await heard('Впереди у подъезда');
  await visit(549); await shot('bench'); await readAll(); await heard('Здесь был Вася');
  await visit(602); await readAll(); await labelIs('толкнуть сильнее'); await shot('door');
  await ev("S.quiet = 'Горело одно окно. Оно не звало.', S.quietT = 5"); await check('textParts().length === 2', 'тихая строка закрыла подпись');
  await act(); await readAll(); await check("S.place === 'hall'", 'не вошёл'); await heard('На почтовых ящиках что-то белело'); await sleep(200); await shot('hall');
  await visit(31); await settle(); await check("S.place === 'yard'", 'без листа выйти можно'); await heard('На улице не заночуешь'); await labelIs('войти в подъезд');
  await act(); await readAll(); await check("S.place === 'hall'", 'вернуться в подъезд');
}
const inHall = () => ev("S.mode = 'play', S.place = 'hall', S.x = 44, S.doorTries = 2, 0");
async function unfold(n) {
  for (let i = 0; await ev("S.mode === 'paper'"); i++) { if (n) { await skip(.3); await sleep(60); await shot(n + i); } else await skip(.3); await act(); }
  await readAll();
}
async function paper() {
  await inHall(); await labelIs('выйти во двор');
  await visit(218); await readAll(); await heard('всё-таки топят'); await labelIs('погреть руки у батареи');
  for (const x of [105, 175]) {                          // крайние ящики тоже ведут к фигурке
    await inHall(); await visit(x); await check("S.lines[0].includes('бумажная фигурка')", 'ящик на ' + x);
    if (x === 105) await ev('S.lines = [], S.after = null, 0');
  }
  await shot('bird'); await readAll(); await unfold('night');
  await check('S.hasSheet', 'лист не в кармане'); await labelIs('почтовые ящики');
  for (const line of ['Окно на третьем этаже погасло', 'Темно. Снег.']) { await visit(31); await labelIs('выглянуть во двор').catch(() => {}); await readAll(); await heard(line); }
  await check("S.place === 'hall'", 'вышел с листом'); await labelIs('выглянуть во двор');
  await visit(262); await readAll(); await heard('Цой жив');
  await visit(218); await settle(); await act(); await settle(); await shot('sit'); await readAll();
  await check('S.dawn && !S.sitting', 'утро не наступило'); await labelIs('поднять лист с пола'); await shot('dawn');
  await visit(31); await readAll(); await heard('Кейр не стал уходить без него'); await visit(262); await readAll(); await heard('Лист так и лежал у батареи');
  await visit(214); await readAll(); await unfold('prints');
  await check("S.place === 'stop' && S.mode === 'play' && !S.told", 'вторая сцена не началась'); await shot('stop');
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
    await skip(4); await visit(at(k, from)); await readAll(); await check(`S.hand === '${k}'`, 'не взял за руку');
  }
  const over = to === 'kiosk' ? 'S.x >= 578' : 'S.x <= 388';
  for (let i = 0; i < 6 && !await ev(over); i++) { if (byKey) await walkUntil(to === 'kiosk' ? 'ArrowRight' : 'ArrowLeft', over); else await visit(to === 'kiosk' ? 586 : 380); await readAll(); }
  await skip(.1); await check(`${over} && S.moves === ${moves + 1}`, 'не перешёл: ' + k);
  if (!k) return;
  await labelIs(to === 'kiosk' ? 'оставить у ларька' : 'оставить на остановке'); await act(); await sleep(50);
  await check(`S.hand === null && S.side.${k} === '${to}'`, 'не оставил');
}
const SOLVE = (first, second) => [['guy', 'kiosk'], [null, 'stop'], [first, 'kiosk'], ['guy', 'stop'], [second, 'kiosk'], [null, 'stop'], ['guy', 'kiosk']];
async function finale(shots) {
  await check('S.finale && S.moves === 7', 'финал не начался');
  for (let i = 0; i < 80 && await ev("S.mode === 'play'"); i++) {
    await settle(); const line = await ev('S.lines[0] || ""');
    if (shots && /Третьим|запомнила|стояла девочка|наклонила|отпечатками|заходи/.test(line)) { await ev('for (let i = 0; i < 70; i++) update(1 / 60)'); await sleep(60); await shot('end' + String(i).padStart(2, '0')); }
    if (line.includes('Снег перестал')) await check('S.x > 725 && S.x < 727 && S.dir === -1 && NAMES.every(isHome)', 'расстановка в финале');
    await act(); await sleep(20);
  }
  await until("S.mode === 'end' && S.fade === 0"); await act();
  await check("S.mode === 'title' && S.place === 'yard' && !S.finale && S.moves === 0 && S.people.guy.x === 362", 'нет возврата в начало');
}
const ALL_ROADS = ['Меня первым?', 'Он подставил свету', '— Меня? Обратно?', 'Меня всегда уводят', 'Место встречи изменить нельзя', 'Ты же вернёшься?', '— Вернусь,', '— Вернулся,', 'считал шаги', 'Кто крайний?', 'Третьим будешь?', 'Сначала не пускают', 'Ларёк светился'];
async function stopSolve() {
  await enter(); await check('heard.length <= 12', 'экранов до первого решения');
  for (const [k, to] of SOLVE('woman', 'trader')) await cross(k, to);
  for (const t of ALL_ROADS.filter(t => t !== 'Третьим будешь?')) await heard(t);
  await finale(true); await heard('Третьим будешь?');
  await phone(390); byKey = false; await ev("start(), heard.length = 0, 0"); await enter();
  for (const [k, to] of SOLVE('trader', 'woman')) { await cross(k, to); if (k === 'trader') { await readAll(); await shot('phone'); } }
  for (const t of ['— Меня? Обратно?', 'Ты же вернёшься?', '— Вернулся,', 'Парень открыл рот']) await heard(t);
  await finale(false);
}
// Готовая расстановка без разговоров: кто где стоит и где Кейр
const setup = (g, t, w, x) => ev(`start(); Object.assign(S, { mode: 'play', place: 'stop', lines: [], after: null, passers: [], fade: 0, fadeTo: 0, onFade: null, warmed: true, told: true, seen: { meet: 1, bump: 1, third: 1, light: 1 } });
  for (const [k, side] of [['guy', '${g}'], ['trader', '${t}'], ['woman', '${w}']]) { S.side[k] = side; const p = S.people[k]; p.x = PLACES[k][side]; p.stage = p.to = side === 'stop' ? 1 : 0; }
  S.x = ${x}; S.from = here(); heard.length = 0; update(1 / 60)`);
async function stopBad() {
  byKey = false;
  // [кто где, кого ведёт, ключ, предупреждение, повтор, прямая подсказка]
  for (const [g, t, w, k, key, warn, again, tip] of [
    ['stop', 'stop', 'stop', 'woman', 'trader-stop', 'Меня с ним не оставляй', 'Молчание золото', 'Отведи её назад'],
    ['stop', 'stop', 'stop', 'trader', 'woman-stop', 'не стеклянный', 'дорогу высматривает', 'Отведи его назад'],
    ['stop', 'stop', 'kiosk', null, 'trader-stop', 'Меня с ним не оставляй', 'Молчание золото', 'Его возьми'],
    ['stop', 'kiosk', 'stop', null, 'woman-stop', 'не стеклянный', 'дорогу высматривает', 'Её возьми'],
    ['kiosk', 'kiosk', 'stop', null, 'trader-kiosk', 'Он и у ларька замёрзнет', 'Не оставляй меня с ним', 'А он пусть греется'],
    ['kiosk', 'stop', 'kiosk', null, 'woman-kiosk', 'Ларёк греет, а она', 'Ей что я, что снег', 'А она пусть греется'],
  ]) {
    const side = g, stop = side === 'stop', home = stop ? 380 : 586, away = stop ? 586 : 380, victim = key.startsWith('trader') ? 'trader' : 'guy';
    await setup(g, t, w, home);
    const others = await ev('JSON.stringify(S.side)'), leaveSide = async () => { if (k) { await visit(at(k, side)); await readAll(); } await visit(away); };
    await leaveSide(); await check(`S.warned && Math.abs(S.x - ${stop ? 400.5 : 565.5}) < 1.2 && S.target === null`, 'предупреждение ' + key); await heard(warn);
    await skip(1.2); await check(`S.people.${victim}.stage === 2 && [S.x, S.people.${victim}.x].every(x => x - S.camX > 15 && x - S.camX < 305)`, 'иней и кадр'); await sleep(60); await shot(`${key}-${k || 'alone'}-warn`);
    await readAll(); await visit(home + (stop ? 6 : -6)); await check(`!S.warned`, 'не отменилось'); await heard('Так лучше'); await skip(1); await check(`S.people.${victim}.stage === ${stop ? 1 : 0}`, 'иней не сошёл');
    await visit(away); await heard(again); await readAll();
    await visit(away); await check(`S.snowing && Math.abs(S.x - ${stop ? 444.5 : 521.5}) < 1.2 && S.people.${victim}.stage === 4 && S.people.${victim}.x - S.camX > 15 && S.people.${victim}.x - S.camX < 305`, 'снег ' + key); await sleep(60); await shot(`${key}-${k || 'alone'}-snow`);
    const undone = async n => check(`S.x === ${home} && S.dir === ${stop ? -1 : 1} && S.hand === null && !S.warned && !S.snowing && S.fear === null && NAMES.every(isHome) && JSON.stringify(S.side) === '${others}' && S.bad['${key}'] === ${n} && S.people.${victim}.stage === ${stop ? 1 : 0}`, 'откат ' + key);
    await readAll(); await undone(1); await heard('Он ещё никого не оставил'); await heard(tip); await labelIs('взять за руку парня');
    await leaveSide(); await readAll(); await visit(away); await readAll(); await undone(2); await heard(tip, 2);
    await leaveSide(); await heard(tip, 3); await readAll(); await visit(home + (stop ? 6 : -6));
    await heard('Так лучше');                            // один раз за сцену
  }
  // Кейр ушёл сразу, а человек ещё идёт к своему месту
  await setup('kiosk', 'stop', 'stop', 380); await cross('trader', 'kiosk'); await ev('S.lines = [], S.after = null, 0');
  await visit(380); await readAll(); await visit(380); await readAll(); await check("S.bad['trader-kiosk'] === 1 && NAMES.every(isHome) && S.x === 586", 'ушёл, пока торговец шёл к ящику');
}
const mash = () => ev(`for (let i = 0; i < 6; i++) {
  for (const code of ['KeyE', 'ArrowLeft']) for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code }));
  cv.click(); textEl.click(); update(1 / 60); } 0`);
async function stopFree() {
  // минута у расписания: разговор всё равно начинается
  await readAll(); await walkUntil('ArrowRight', 'S.x >= 118'); await check('S.warmed', 'труба'); await readAll();
  await walkUntil('ArrowRight', 'S.x > 185'); await labelIs('расписание'); await act(); await readAll(); await skip(60);
  await walkUntil('ArrowRight', 'false').catch(() => {}); await readAll(); await heard('Никто не останавливался'); await check('S.told', 'разговор без прохожего');
  // подпись называет того, к кому Кейр повёрнут
  await ev('S.dir = -1, 0'); await labelIs('взять за руку женщину'); await ev('S.dir = 1, 0'); await labelIs('взять за руку парня');
  // осмотр всего; дважды, повтор другой
  byKey = false;
  for (const [x, a, b] of [[40, 'Дверь закрылась', 'Дверь не поддалась'], [130, 'Он постоял у трубы', 'Труба гудела'], [190, 'Не ждите', 'через шесть минут'], [236, 'Вся лавка в снегу', 'Недавно.'],
    [483, 'торчала авоська', 'Немного не дошёл'], [604, 'На троих', ''], [676, 'Место в очереди ещё было', ''], [760, 'Кейр был один', 'завтра в долг']]) {
    await visit(x); await ev(x === 760 ? 'draw()' : '0'); if (x === 760) { await sleep(60); await shot('kiosk'); } await readAll(); await visit(x); await readAll(); await heard(a, x === 190 && a === 'Не ждите' ? 1 : x === 676 ? 3 : 1); if (b) await heard(b, x === 190 ? 2 : 1);
  }
  await check('S.moves === 1 && !S.warned', 'ушёл один от троих'); await check('Math.abs(S.x - 726) < 1', 'точка у ларька');
  // лишние переходы с парнем: подсказка на одиннадцатом
  await visit(380); await readAll();
  for (let i = 0; await ev('S.moves') < 11; i++) { await cross('guy', i % 2 ? 'stop' : 'kiosk'); await skip(3); await readAll(); }
  await heard('Уже обратно? Ну, надо'); await heard('Сходи за кем-нибудь', 1); await check('!S.hint', 'подсказка не снялась');
  // подсказка по каждой расстановке
  for (const [g, t, w, x, text] of [['stop', 'stop', 'stop', 380, 'Меня первым возьми'], ['stop', 'stop', 'kiosk', 380, 'Теперь его веди'], ['stop', 'kiosk', 'stop', 380, 'Теперь её веди'], ['stop', 'kiosk', 'kiosk', 380, 'Остался я один'],
    ['kiosk', 'stop', 'stop', 586, 'Сходи за кем-нибудь'], ['kiosk', 'kiosk', 'stop', 586, 'Её сюда приведи'], ['kiosk', 'stop', 'kiosk', 586, 'Его сюда приведи']]) {
    await setup(g, t, w, x); const was = await ev('JSON.stringify([S.side, S.x, NAMES.map(k => S.people[k].stage)])'); await skip(180);
    if (await ev('JSON.stringify([S.side, S.x, NAMES.map(k => S.people[k].stage)])') !== was) throw new Error('за три минуты что-то изменилось');
    await ev('S.hint = true, 0'); await skip(.1); await heard(text); await readAll();
  }
  // оставить на самых краях, лишние слова у женщины и торговца
  await setup('stop', 'stop', 'kiosk', 690); await visit(640); await readAll(); await heard('может, автобус пришёл'); await ev('S.target = 728, S.act = null, 0'); await settle(); await skip(1); await check('S.x > 726 && S.people.woman.x <= 728', 'край'); await act(); await skip(6); await readAll(); await check("isHome('woman')", 'не дошла с 728');
  await visit(640); await readAll(); await ev('S.target = 26, S.act = null, 0'); await settle(); await act(); await skip(12); await check("isHome('woman') && S.side.woman === 'stop'", 'не дошла с 26'); await readAll(); await heard('на прежнее место');
  // со спутником туда и обратно, не отпуская; действие на дороге
  await setup('stop', 'stop', 'stop', 380); await visit(362); await readAll(); await visit(586); await visit(380); await check("S.hand === 'guy' && S.moves === 2", 'не отпуская');
  await ev('S.target = 480, S.act = null, 0'); await settle(); await check('S.x > 470', 'на дороге'); if (await label()) throw new Error('на дороге есть подпись'); await act(); await sleep(60); await heard('Здесь не остановиться'); await check("S.hand === 'guy'", 'отпустил на дороге');
  for (const [x, on] of [[388, 1], [389, 0], [577, 0], [578, 1]]) await check(`(S.x = ${x}, !!near()) === ${!!on}`, 'подпись «оставить» на ' + x);
  // нажатие на другого человека со спутником: оставить своего здесь, второго не брать
  await setup('stop', 'stop', 'stop', 380); await visit(362); await readAll(); await visit(290); await readAll(); await skip(3); await check('S.hand === null && NAMES.every(isHome)', 'второго не брать');
  // повёл парня, нажал на торговца и, не дойдя, на подпись: оставить один раз. Реплики здесь нет, поэтому цель сама не сбрасывается
  await setup('stop', 'stop', 'stop', 380); await visit(362); await readAll(); await tap(await ev('290 - S.cam')); await skip(.3); await check('S.act !== null && S.x > 320', 'идёт к торговцу');
  await act(); await sleep(60); await skip(4); await check("S.hand === null && !('null' in S.side) && NAMES.every(isHome)", 'оставить на ходу');
  // частые нажатия и двойное «оставить»
  await setup('stop', 'stop', 'stop', 344); await ev('S.dir = 1, primary(), 0'); await ev('skipUntil(busy, 2)'); await mash(); await check("S.hand === 'guy' && Math.abs(S.x - 344) < 1", 'жест прервался'); await readAll();
  await act(); await act(); await sleep(40); await check('S.hand === null', 'двойное нажатие взяло снова'); await skip(2); await readAll();
  for (let i = 0; i < 40; i++) await mash(); await ev('S.target = null, 0'); await readAll(); await check('NAMES.every(k => S.side[k] === "stop")', 'частые нажатия');
  // потеря фокуса
  await hold('keyDown', 'ArrowLeft'); await until('S.moving'); await ev("dispatchEvent(new Event('blur'))"); await skip(1); await check('!S.moving', 'идёт после потери фокуса'); await hold('keyUp', 'ArrowLeft');
  // шаг: земля и герой не дрожат, спутник не дальше верёвки, опорная стопа стоит
  await setup('stop', 'stop', 'stop', 344); await visit(362); await readAll();
  const bad = await ev(`(() => { let bad = 0; for (const x of [728, 60, 500, 380]) { skipUntil(idle, 5); goTo(x); for (let i = 0; i < 1500 && S.target !== null; i++) {
      const cam = S.camX, sx = S.x, hero = Math.round(S.x) - cam; update(1 / 60);
      if ((S.camX - cam) * (S.x - sx) < 0 || Math.abs(Math.round(S.x) - S.camX - hero) > 1 || Math.abs(Math.round(S.x) - Math.round(S.people.guy.x)) > 24) bad++; } } return bad; })()`);
  if (bad) throw new Error('дрожание при ходьбе, кадров: ' + bad);
  const feet = await ev(`[[K_WALK, 3], [G_WALK, 3], [V_WALK, 3], [W_WALK, 2]].map(([m, step]) => { const h = Math.max(...m.map(f => f.length)); let least = 9;
    const sole = p => [...(m[phaseOf(p, step, m.length)][h - 1] || '')].flatMap((c, i) => c === 'e' ? [i + legShift(p, step) + p] : []);
    for (let p = 0; p < m.length * step * 2; p++) { const next = sole(p + 1); least = Math.min(least, sole(p).filter(x => next.includes(x)).length); } return least; }).join()`);
  console.log('пикселей опорной стопы остаётся на месте: ' + feet); if (feet.split(',').some(n => n < 2)) throw new Error('стопа скользит');
}
// Перебор по самому коду: из каждой расстановки делаем каждый ход настоящей игрой и смотрим, куда попали
async function stopRules() {
  const report = JSON.parse(await ev(`(() => {
    const place = (g, t, w, keir) => { start(); Object.assign(S, { mode: 'play', place: 'stop', lines: [], after: null, passers: [], fade: 0, fadeTo: 0, onFade: null, warmed: true, told: true, waited: true, seen: { meet: 1, bump: 1, third: 1 } });
      for (const [k, side] of [['guy', g], ['trader', t], ['woman', w]]) { S.side[k] = side; S.people[k].x = PLACES[k][side]; } S.x = keir === 'stop' ? 380 : 586; S.from = keir; update(1 / 60); };
    const key = () => [here(), S.side.guy, S.side.trader, S.side.woman].join();
    const calm = () => { for (let i = 0; i < 9000; i++) { if (S.finale) return; if (S.lines.length && !deaf()) primary(); else if (S.target === null && !busy() && !S.lines.length && !S.fade && !S.fadeTo && !S.lock) return; else update(1 / 60); } throw new Error('зависло'); };
    const move = (state, k) => { const [keir, g, t, w] = state.split(','); place(g, t, w, keir);
      if (k) { const p = S.people[k]; S.x = p.x - 18; S.dir = 1; go(active().find(h => h.who === k)); calm(); if (S.hand !== k) throw new Error('не взял'); }
      const to = keir === 'stop' ? 586 : 380, undone = () => Object.values(S.bad).some(Boolean);
      for (let i = 0; i < 6 && (here() === keir || !here()) && !undone(); i++) { goTo(to); calm(); }
      if (undone()) return key() === state ? 'откат' : 'откат не туда';
      if (S.hand) { near().act(); if (S.finale) return 'финал'; calm(); } return key(); };
    const start0 = 'stop,stop,stop,stop', graph = {}, sides = ['stop', 'kiosk'];
    // все шестнадцать расстановок, а не только достижимые
    for (const a of sides) for (const g of sides) for (const t of sides) for (const w of sides) { const s = [a, g, t, w].join(); if (g === 'kiosk' && t === g && w === g) continue;
      graph[s] = {}; for (const k of [null, ...NAMES]) if (!k || { guy: g, trader: t, woman: w }[k] === a) graph[s][k] = move(s, k); }
    const far = { [start0]: 0 }, queue = [start0]; let shortest = null, ways = {}; ways[start0] = 1; let solutions = 0;
    while (queue.length) { const s = queue.shift(); for (const n of Object.values(graph[s])) { if (n === 'откат') continue; if (n === 'финал') { if (shortest === null || far[s] + 1 === shortest) { shortest = far[s] + 1; solutions += ways[s]; } continue; }
      if (!(n in far)) { far[n] = far[s] + 1; ways[n] = 0; queue.push(n); } if (far[n] === far[s] + 1) ways[n] += ways[s]; } }
    const wins = new Set(['финал']); for (let grew = true; grew;) { grew = false; for (const s in graph) if (!wins.has(s) && Object.values(graph[s]).some(n => wins.has(n))) { wins.add(s); grew = true; } }
    start(); return JSON.stringify({ states: Object.keys(graph).length, moves: Object.values(graph).flatMap(Object.values).length, undone: Object.values(graph).flatMap(Object.values).filter(n => n === 'откат').length,
      wrong: Object.values(graph).flatMap(Object.values).filter(n => n === 'откат не туда').length, reached: Object.keys(far), shortest, solutions, stuck: Object.keys(graph).filter(s => !wins.has(s)) }); })()`));
  console.log(JSON.stringify(report));
  if (report.shortest !== 7 || report.solutions !== 2) throw new Error('кратчайшее решение ' + report.shortest + ', таких ' + report.solutions);
  if (report.stuck.length || report.wrong) throw new Error('есть тупик');
}

// ---------- телефон и вся игра ----------
async function mobile() {
  byKey = false; await phone(390); await shot('title'); await act(); await sleep(100);
  await visit(146); await shot('talk'); await readAll();
  // каждая реплика второй сцены помещается под картинкой, тихая строка вместе с самой длинной подписью
  const fits = async width => {
    const long = JSON.parse(await ev(`(() => { const all = [SAY, TAKE, ROAD, LEAVE, WAIT, WARN, DIRECT, SNOWED, UNDONE, HINT, END, LOOK].flatMap(t => Object.values(t).flat(2)), out = [];
      const free = () => textEl.scrollHeight <= textEl.clientHeight && document.documentElement.scrollWidth <= innerWidth;
      S.anim = { t: -1e9, for: 0 };
      for (const t of all) { S.lines = [t]; drawText(); if (!free()) out.push(t); if (t.length > 110) out.push('длиннее 110: ' + t); }
      S.lines = []; S.anim = null; const nearWas = near; near = () => ({ label: 'оставить на остановке' });
      for (const t of [...Object.values(ROAD), SAY.bump, SAY.call, SAY.light, SAY.noStop, SAY.better]) { S.quiet = t; S.quietT = 5; drawText(); if (!free()) out.push('с подписью: ' + t); }
      near = nearWas; S.quietT = 0; drawText(); return JSON.stringify(out); })()`));
    if (long.length) throw new Error(`не помещается при ${width}: ` + long.join(' | '));
  };
  for (const w of [390, 320]) { await phone(w); await fits(w); }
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
  await go('взять бумажную фигурку'); await readAll(); await unfold(); await go('сесть у батареи и отдохнуть'); await readAll(); await shot('morning');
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
