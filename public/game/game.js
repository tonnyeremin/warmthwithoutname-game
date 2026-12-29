'use strict';
// Тепло без Имени. Ядро: состояние партии, ввод, цикл. Подключается последним.

// ---------- состояние ----------
let S;
const snow = Array.from({ length: 150 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, z: i % 3, i }));
function reset() {
  S = { mode: 'title', place: 'yard', x: 40, vel: 0, dir: 1, path: START_PATH, moving: false, target: null, act: null, face: 0, cam: 0, camX: 0, t: 0, paperT: 0,
        lines: [], after: null, quiet: '', quietT: 0, fade: 1, fadeTo: 0, onFade: null, doorTries: 0,
        paper: null, step: 0, hasSheet: false, dawn: false, dawnDone: false, sitting: false, seen: {}, warm: false,
        idleT: 0, idleNext: IDLE_FIRST, breath: 0, pant: 1, puffed: false, blink: 3, gust: 4, pose: null,
        anim: null, link: null, lock: 0, look: null, finale: false, ...stopState() };
  puffs.length = 0;
  for (const w of windows) w.on = true;
  for (const s of snow) s.off = false;
}
function say(lines, after) { S.lines = [].concat(lines); S.after = after || null; S.target = null; }
function quiet(t) { S.quiet = t; S.quietT = 5; }
function once(k, fn) { if (!S.seen[k]) { S.seen[k] = 1; fn(); } }
// Реплика в очередной раз: { first, again } - сначала first, потом again по кругу; просто список - по кругу
function inTurn(key, table) {
  const n = S.seen[key] || 0, loop = table.again || table;
  S.seen[key] = n + 1;
  return table.first && !n ? table.first : loop[(table.first ? n - 1 : n) % loop.length];
}
function halt() { releaseKeys(); S.target = null; S.act = null; S.vel = 0; }
function fadeThen(fn) { S.fadeTo = 1; S.onFade = fn; S.target = null; }
const busy = () => S.anim !== null;                              // идёт движение, ввод закрыт
const deaf = () => S.fadeTo === 1 || busy() || S.lock > 0;       // нажатия не принимаются; lock: сразу после действия, от двойных
// Движение с закрытым вводом. until: ждать условия, но не дольше max; walkTo, face: куда Кейр идёт сам; each: каждый кадр
function play(step, done) {
  S.vel = 0; S.anim = { t: 0, for: 0, max: Infinity, ...step, done };
  if (step.walkTo !== undefined) { S.target = step.walkTo; S.face = step.face; S.act = { at: true, act() {} }; }
}
// События по порядку: строка - реплика, объект - движение для play, функция - действие; массив от неё - ещё шаги
function run(steps) {
  if (!steps.length) return;
  const [step, ...rest] = steps, next = () => run(rest);
  if (typeof step === 'string') say(step, next);
  else if (typeof step === 'function') { const more = step(); run(Array.isArray(more) ? [...more, ...rest] : rest); }
  else play(step, next);
}
function updateAnim(dt) {
  const a = S.anim; if (!a) return;
  a.t += dt; if (a.each) a.each(a.t);
  if (a.t >= a.max || (a.t >= a.for && (!a.until || a.until()))) { S.anim = null; a.done(); }
}

// ---------- места ----------
// min, max: границы ходьбы; fall: скорость снега; hum: громкость гула; tap: свои правила нажатий на картинку; idle: действие, когда рядом ничего нет; speed: скорость ходьбы; step: Кейр прошёл от и до; way: куда вести, -1 или 1
const SCENES = {
  yard: { w: YARD_W, min: 14, max: YARD_W - 40, wind: .22, fall: 1, update: updateYard, draw: drawYardScene, hum: () => .05 * clamp(1 - Math.abs(S.x - 384) / 260, .15, 1) },
  hall: { w: W, min: 26, max: 262, wind: .035, fall: 1, update: updateHall, draw: drawHallScene, hum: () => .05 * lampOn },
  stop: { w: STOP_W, min: 26, get max() { return stopEnd(); }, wind: .2, fall: .7, update: updateStop, draw: drawStopScene, tap: tapStop, idle: roadIdle, speed: keirSpeed, step: onStep, way: wayAcross, hum: () => .03 * clamp(1 - Math.abs(S.x - WINDOW_X) / 200, .1, 1) },
};

// ---------- ввод ----------
const keys = {};
function primary() {
  initAudio();
  if (deaf()) return;
  if (S.mode === 'title') { S.mode = 'play'; quiet(YARD.start); return; }
  if (S.mode === 'end') { if (S.fade === 0) reset(); return; }        // частые нажатия не проскакивают конец
  if (S.mode === 'fail') { if (S.fade === 0) fadeThen(tryAgain); return; }
  if (S.mode === 'paper') { paperNext(); return; }
  if (S.mode === 'wall') { closeWall(); return; }
  if (S.lines.length) { nextLine(); return; }
  const h = near(); if (!h) { SCENES[S.place].idle?.(); return; }
  if (h.at) { releaseKeys(); go(h); } else h.act();
}
function nextLine() {
  S.lines.shift();
  if (S.lines.length || !S.after) return;
  const f = S.after; S.after = null; f();
}
function releaseKeys() { for (const k in keys) keys[k] = false; }
// Идти к объекту; at - точка рядом с ним, куда встать
function go(h) { const spot = h.at ? h.at() : { x: h.x, dir: 0 }; S.target = spot.x; S.face = spot.dir; S.act = h; }
function goTo(x) { S.target = x; S.act = null; }
const hotAt = (list, x) => closest(list.filter(h => Math.abs(h.x - x) < h.w / 2), x);
const active = () => HOT[S.place].filter(h => !h.if || h.if());
const closest = (list, x) => list.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
// Рядом с Кейром. Важнее всего urgent, потом человек (who), потом предмет, а из двух людей тот, к кому Кейр повёрнут
function near() {
  const list = active().filter(h => Math.abs(h.x - S.x) <= h.w / 2 + (h.pad || 4)), urgent = list.find(h => h.urgent);
  if (urgent) return urgent;
  const people = list.filter(h => h.who), ahead = people.filter(h => (h.x - S.x) * S.dir >= 0);
  return closest(ahead.length ? ahead : people.length ? people : list, S.x);
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyM') { muted = !muted; if (master) master.gain.value = muted ? 0 : .6; return; }
  if (e.code === 'Enter' && e.target.closest?.('a')) return;      // Enter на ссылке открывает её
  if (/^Arrow|Space|Enter/.test(e.code)) e.preventDefault();
  if (/^(Space|Enter|KeyE)$/.test(e.code)) { if (!e.repeat) primary(); return; }
  initAudio(); if (!e.repeat) keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', releaseKeys);
textEl.addEventListener('click', primary);
cv.addEventListener('click', e => {
  if (S.mode !== 'play' || S.lines.length) { primary(); return; }
  initAudio(); if (deaf()) return;
  const p = onPicture(e), sign = signAt(p), x = p.x + S.cam;
  if (sign) { sign.press(); return; }
  const { tap } = SCENES[S.place], h = hotAt(active(), x);
  if (tap) tap(x); else if (h) go(h); else goTo(x);
});

// ---------- логика ----------
function update(dt) {
  S.t += dt; S.paperT += dt;
  const df = dt * 1.6; S.fade = S.fadeTo > S.fade ? Math.min(S.fadeTo, S.fade + df) : Math.max(S.fadeTo, S.fade - df);
  if (S.fade === 1 && S.fadeTo === 1) { const f = S.onFade; S.onFade = null; S.fadeTo = 0; puffs.length = 0; if (f) f(); }
  if (S.quietT > 0 && !S.lines.length) S.quietT -= dt;
  S.lock = Math.max(0, S.lock - dt);
  updateAnim(dt);

  walk(dt);
  const place = SCENES[S.place];
  moveCamera(dt, place.w);
  place.update(dt);
  updateKeir(dt); breathe();
  for (let i = puffs.length; i--;) { const p = puffs[i]; p.x += p.vx * dt; p.y += p.vy * dt; if ((p.life -= dt) < 0) puffs.splice(i, 1); }
  updateSnow(dt * place.fall);
  if (ac) updateAmbience(place);
}
function updateAmbience(place) {
  const t = ac.currentTime, end = S.mode === 'end' || S.mode === 'fail';
  windGain.gain.setTargetAtTime(end ? .02 : place.wind, t, .4);
  humGain.gain.setTargetAtTime(end ? 0 : place.hum(), t, .05);
}
function moveCamera(dt, placeW) {
  const to = clamp((S.look ?? S.x) - W / 2, 0, placeW - W), way = to - S.cam;
  S.cam += way * (S.fade > .95 ? 1 : Math.min(1, dt * 3));
  // Для рисунка: отступ героя от края округляется отдельно, иначе дрожит фигура.
  // Шаг в 1 пиксель против хода камеры - ошибка округления, от неё дрожит земля
  const camX = Math.round(S.x) - Math.round(S.x - S.cam), d = camX - S.camX;
  if (Math.abs(d) > 1 || d * way > 0) S.camX = camX;
}
function walk(dt) {
  S.moving = false;
  const sent = busy() && S.anim.walkTo !== undefined;              // идёт сам по ходу события
  if (S.mode === 'play' && !S.lines.length && !S.sitting && S.fadeTo === 0 && (!busy() || sent)) {
    let v = sent ? 0 : (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    if (v) { S.target = null; S.act = null; }
    else if (S.target !== null) {
      const d = S.target - S.x, a = S.act;
      if (Math.abs(d) < (a && a.at ? .6 : 1.5)) arrive(a); else v = Math.sign(d);
    }
    // разгон и торможение: у цели герой замедляется, а не встаёт как вкопанный
    const ease = S.target !== null ? clamp(Math.abs(S.target - S.x) / 10, .3, 1) : 1;
    const speed = SCENES[S.place].speed?.() ?? WALK_SPEED;
    S.vel += (v * speed * ease - S.vel) * Math.min(1, dt * 9);
    if (Math.abs(S.vel) > 3) {
      const { min, max } = SCENES[S.place], nx = clamp(S.x + S.vel * dt, min, max);
      if (nx !== S.x) stepTo(nx); else if (nx === min || nx === max) { S.target = null; S.vel = 0; }
    }
  }
  if (!S.moving) { S.path = START_PATH; if (S.lines.length || S.fadeTo || (busy() && !sent)) S.vel = 0; }
}
// Встал у цели. Скорость гасим сразу: остаток движения развернул бы героя от собеседника.
// Пока шёл, у цели могло всё измениться, поэтому условие проверяется ещё раз
function arrive(hot) {
  S.target = null; S.act = null;
  if (!hot) return;
  S.vel = 0; if (S.face) S.dir = S.face;
  if (!hot.if || hot.if()) hot.act();
}
function stepTo(x) {
  const passed = Math.abs(Math.round(x) - Math.round(S.x));
  S.moving = true; S.dir = Math.sign(S.vel);
  SCENES[S.place].step?.(S.x, x); S.x = x;
  if (!passed) return;
  S.path += passed;                                               // путь растёт только вместе с целым x
  if (S.path % (4 * STEP_PX) < passed) stepSound(1);              // стопа встаёт на фазах 0 и 4
}
function stepSound(vol) {
  if (S.place === 'hall') burst(240, .09, .4 * vol, 'lowpass'); else burst(1100, .13, .2 * vol, 'bandpass', .6);
}
function updateSnow(dt) {
  const stopped = S.finale;                // новых снежинок нет, старые долетают
  for (const s of snow) {
    s.y += (14 + s.z * 11) * dt; s.x += (Math.sin(S.t * .6 + s.z + s.y * .03) * 7 - 7 - s.z * 3) * dt;
    if (s.y > H) { if (stopped) s.off = true; s.y = -2; s.x = Math.random() * W; }
    s.x = (s.x + W) % W;
  }
}

// ---------- отрисовка ----------
const [title, tg] = layer(W, H);
function drawTitle(text = 'Тепло без Имени', size = 20, y = 62, wish = '') {
  tg.clearRect(0, 0, W, H); tg.textAlign = 'center'; tg.fillStyle = '#e8c27a'; tg.font = size + 'px "PT Serif", Georgia, serif'; tg.fillText(text, W / 2, y);
  if (wish) { tg.font = '18px "PT Serif", Georgia, serif'; tg.fillText(wish, W / 2, y + 34); }
  g.fillStyle = 'rgba(7,9,14,.45)'; g.fillRect(0, 0, W, H); g.drawImage(title, 0, 0);
}
function draw() {
  signs = [];
  g.globalAlpha = 1;
  if (S.mode === 'end') { rect(g, '#07090e', 0, 0, W, H); drawTitle(OUTRO.title, 30, 82, OUTRO.wish); }
  else if (S.mode === 'fail') { rect(g, '#07090e', 0, 0, W, H); drawTitle(CARD.title, 30, 98); }
  else if (S.mode === 'wall') drawWall();
  else {
    SCENES[S.place].draw();
    if (S.mode === 'paper') drawPaper(); else if (S.mode === 'title') drawTitle();
    else if (!S.lines.length && !S.sitting && !busy() && S.fadeTo === 0) drawSigns();
  }
  if (S.fade > 0) { g.globalAlpha = Math.ceil(S.fade * 6) / 6; rect(g, '#07090e', 0, 0, W, H); g.globalAlpha = 1; }
}
// Под картинкой части [текст или список ссылок, вид]: тихая строка не закрывает подпись, видно и то и другое
function textParts() {
  if (S.mode === 'title') return [[finger.matches ? 'Кнопки внизу — идти.\nЗначок — тут можно что-то сделать.\nЖми прямо на него.' : '← → идти · E действие · M звук\nЗначок — тут можно что-то сделать. Жми на него мышкой.', 'hint'], ['[ начать ]', 'hint']];
  if (S.mode === 'end') return [[OUTRO.text, ''], [OUTRO.links.filter(([, url]) => url), 'links'], ['[ ' + OUTRO.button + ' ]', 'hint']];
  if (S.mode === 'fail') return S.fadeTo === 1 ? [] : cardText();
  if (S.mode === 'wall') return [[HALL.wall + '\n[ ' + HALL.wallAction + ' ]', '']];
  if (S.mode === 'paper') { const p = PAPER[S.paper][S.step]; return p ? [[p[1] + '\n[ ' + p[2] + ' ]', '']] : []; }
  if (S.fadeTo === 1) return [];
  if (S.lines.length) return [[S.lines[0] + '\n▾', '']];
  const h = busy() ? null : near(), parts = [];
  if (S.quietT > 0) parts.push([S.quiet, 'quiet']);
  if (h) parts.push(['[ ' + h.label + ' ]', 'hint']);
  return parts;
}
let shown = null;
function drawText() {
  const parts = textParts(), key = JSON.stringify(parts);
  if (key === shown) return;
  shown = key;
  textEl.replaceChildren(...parts.map(([text, kind]) => { const p = document.createElement('div'); p.className = kind;
    if (Array.isArray(text)) p.append(...text.map(link)); else p.append(...text.split('\n').map(row));
    return p;
  }));
}
// Строка в скобках - кнопка, ▾ - дальше
function row(text) {
  const p = document.createElement('div'), name = text === '▾' ? 'дальше' : /^\[ (.*) \]$/.exec(text)?.[1];
  if (!name) { p.textContent = text; return p; }
  const b = document.createElement('span'); b.className = 'button'; b.textContent = name; p.append(b);
  return p;
}
function link([name, url]) {
  const a = document.createElement('a');
  a.href = url; a.textContent = name; a.target = '_blank'; a.rel = 'noopener';
  a.addEventListener('click', e => e.stopPropagation());          // иначе нажатие начнёт игру сначала
  return a;
}
function fit() {
  // не innerWidth: на телефоне он растёт вслед за широким холстом, и после поворота картинка не влезает
  const { clientWidth, clientHeight } = document.documentElement;
  const s = Math.min(clientWidth / W, (clientHeight - textEl.offsetHeight) / H), k = s >= 2 ? Math.floor(s) : s;
  cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px';
}
addEventListener('resize', fit);
// index.html#stop открывает сразу вторую сцену
function start() {
  reset();
  if (location.hash === '#stop') { S.mode = 'play'; S.hasSheet = S.dawn = S.dawnDone = true; enterStop(); }
}
addEventListener('hashchange', start);
start(); fit();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);   // первым: ошибка в одном кадре не остановит игру
  const dt = clamp((now - last) / 1000, 0, .05);
  last = now; update(dt); draw(); drawText(); updatePad();
}
requestAnimationFrame(frame);
