// Вертикальные ролики 1080x1920 из настоящей игры: кадр за кадром, звук пишется вместе с картинкой.
//   FFMPEG=/путь/к/ffmpeg node --experimental-websocket tools/promo.mjs <wall|fail|newyear> <папка>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const NAMES_ = ['wall', 'fail', 'newyear'], [name, out] = process.argv.slice(2), FFMPEG = process.env.FFMPEG || 'ffmpeg';
if (!NAMES_.includes(name) || !out) { console.error('usage: promo.mjs <' + NAMES_.join('|') + '> <out-dir>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', PORT = 9700 + NAMES_.indexOf(name);

// ---------- до загрузки игры: свой ход времени и звук в файл ----------
const BEFORE = `window.requestAnimationFrame = () => 0;
  window.offline = new OfflineAudioContext(1, 48000 * 60, 48000); window.AudioContext = function () { return window.offline; };`;

// ---------- в странице: оператор, монтаж, сценарии ----------
const STUDIO = `(() => {
  const FPS = 30, VW = 1080, VH = 1920, K = 5, CW = VW / K, TOP = 380, big = document.createElement('canvas'), b = big.getContext('2d');
  big.width = VW; big.height = VH;
  initAudio(); const noise = initAudio.noise; initAudio = () => {}; initAudio.noise = noise;
  const film = { hook: '', camera: null, x: null, tap: null, speed: 1, card: null, cardT: 0, cover: false };
  window.film = film;
  // ---- рисунок кадра ----
  function wrap(text, width) {
    const rows = [];
    for (const part of text.split('\\n')) { let row = ''; for (const w of part.split(' ')) { const t = row ? row + ' ' + w : w; if (row && b.measureText(t).width > width) { rows.push(row); row = w; } else row = t; } rows.push(row); }
    return rows;
  }
  function write(text, font, color, y, step, width = 940) { b.font = font; b.fillStyle = color; b.textAlign = 'center'; wrap(text, width).forEach((r, i) => b.fillText(r, VW / 2, y + i * step)); }
  function caption() {
    if (S.mode === 'title' || S.mode === 'end' || S.mode === 'wall' && film.silent) return '';
    return textParts().map(([t, kind]) => kind === 'hint' ? '' : String(t).split('\\n').filter(r => r !== '▾' && !r.startsWith('[')).join('\\n')).filter(Boolean)[0] || '';
  }
  function compose() {
    draw();
    const want = clamp(film.camera ? film.camera() : S.mode === 'play' ? S.x - S.camX - CW / 2 : (W - CW) / 2, 0, W - CW);
    film.x = film.x === null ? want : film.x + (want - film.x) * (film.camera ? 1 : .12);
    b.fillStyle = '#07090e'; b.fillRect(0, 0, VW, VH); b.imageSmoothingEnabled = false;
    b.drawImage(cv, Math.round(film.x), 0, CW, H, 0, TOP, VW, H * K);
    if (film.tap && film.tap.t < .5) {
      const { x, y, t } = film.tap; b.globalAlpha = 1 - t * 2; b.strokeStyle = '#fff'; b.lineWidth = 8;
      b.beginPath(); b.arc((x - Math.round(film.x)) * K, TOP + y * K, 30 + t * 130, 0, 7); b.stroke(); b.globalAlpha = 1; film.tap.t += 1 / FPS;
    }
    write(film.hook, 'bold 74px "PT Serif"', '#e8c27a', 240, 86, 960);
    write(caption(), '52px "PT Mono"', '#d3d8e0', 1365, 68, 980);
    if (film.card) {
      film.cardT += 1 / FPS; b.globalAlpha = Math.min(1, film.cardT * 3); b.fillStyle = '#07090e'; b.fillRect(0, 0, VW, VH);
      b.globalAlpha *= .28; b.drawImage(cv, Math.round(film.x), 0, CW, H, 0, TOP, VW, H * K); b.globalAlpha = Math.min(1, film.cardT * 3);
      write(film.card, 'bold 104px "PT Serif"', '#e8c27a', 720, 120, 980);
      write('Квест про рабочий посёлок. Бесплатно, прямо в браузере', '46px "PT Mono"', '#d3d8e0', 1000, 64, 860);
      b.fillStyle = '#e8c27a'; b.fillRect(150, 1150, 780, 120); write('ссылка в профиле', 'bold 56px "PT Mono"', '#07090e', 1228, 60);
      write('warmthwithoutname.com/game', '40px "PT Mono"', '#9aa2b0', 1350, 60); b.globalAlpha = 1;
    }
  }
  // ---- режиссёр ----
  const sec = function* (s) { for (let i = 0; i < Math.round(s * FPS); i++) yield; };
  const till = function* (f, max = 8) { for (let i = 0; i < max * FPS; i++) { if (f()) return; yield; } throw new Error('не дождались: ' + f); };
  const scene = (place, x, more = {}) => { start(); Object.assign(S, { mode: 'play', place, x, lines: [], after: null, quietT: 0, fade: 1, fadeTo: 0, onFade: null, passers: [], warmed: true, told: true, learned: true,
    seen: { meet: 1, bump: 1, third: 1, light: 1, look: 1, last: 1 }, ...more }); if (place === 'stop') S.from = here(); film.x = null; film.camera = null; S.cam = clamp(x - W / 2, 0, SCENES[place].w - W); S.camX = Math.round(S.cam); };
  const press = function* (find) { draw(); const s = signs.find(find); if (!s) throw new Error('нет значка: ' + find + ' ' + JSON.stringify(signs)); film.tap = { x: s.x, y: s.y - 9, t: 0 }; yield* sec(.25); s.press(); };
  const read = function* (s) { yield* sec(s); primary(); yield; };
  const pan = function* (hold1, move, hold2) { let k = 0; film.camera = () => (W - CW) * k * k * (3 - 2 * k); film.silent = true; yield* sec(hold1); for (let i = 0; i < move * FPS; i++) { k = i / (move * FPS); yield; } k = 1; yield* sec(hold2); };
  const ending = function* (title) { film.hook = ''; film.card = title; yield* sec(3); };

  const REELS = {
    *wall() {
      film.hook = 'Кто вырос в таком подъезде, тот поймёт'; scene('yard', 545, { doorTries: 1 });
      yield* sec(1.1); yield* press(s => s.kind === 'hand'); yield* till(() => S.lines.length); yield* read(2.2); yield* till(() => S.place === 'hall');
      S.x = 205; S.quietT = 0; film.x = null; yield* till(() => S.fade === 0); yield* sec(.5);
      yield* press(s => s.kind === 'look' && s.x > 200); yield* till(() => S.mode === 'wall');
      film.hook = 'Найди свою надпись'; yield* pan(2.6, 3, 2.6); film.cover = true; film.silent = false; film.camera = null; film.x = null; closeWall(); film.hook = 'Кто вырос в таком подъезде, тот поймёт';
      yield* sec(2.6); yield* ending('Тепло без Имени');
    },
    *fail() {
      film.hook = 'Все подсказки на стене'; scene('hall', 262); S.fade = 0; S.mode = 'wall'; yield* pan(1.8, 1.8, 1.4);
      film.silent = false; film.hook = 'Доведи троих до ларька. Никого не потеряй'; scene('stop', 344, { seen: { meet: 1, bump: 1, third: 1, light: 1, 'take-womanStop': 1 } });
      yield* sec(1.6); yield* press(s => s.kind === 'hand' && Math.abs(s.x + S.camX - 326) < 3); yield* till(() => S.hand && !busy() && S.lock === 0); yield* sec(.4);
      yield* press(s => s.kind === 'go'); yield* till(() => S.lines.length); film.hook = 'Ой'; yield* read(2.6); yield* read(2);
      film.hook = 'Да ладно, дойдём'; yield* press(s => s.kind === 'go'); yield* till(() => S.fails); film.hook = 'Не дошли'; film.camera = () => S.people.trader.x - S.camX - CW / 2 + 20;
      for (const s of [2.4, 2.4, 2.2]) { yield* till(() => S.lines.length && !busy()); yield* read(s); }
      film.camera = null; yield* till(() => S.mode === 'fail' && S.fade === 0); film.cover = true; film.hook = 'Сможешь лучше?'; yield* sec(2.8); yield* ending('Тепло без Имени');
    },
    *newyear() {
      film.hook = 'Новый год в рабочем посёлке'; scene('yard', 350);
      yield* sec(1); yield* press(s => Math.abs(s.x + S.camX - FIR_X) < 3); yield* till(() => S.lines.length); yield* sec(.2); film.cover = true; yield* read(2.4); yield* read(2.2);
      scene('hall', 100); S.fade = .5; yield* sec(.5); yield* press(s => s.kind === 'look' && s.x < 100); yield* till(() => S.lines.length); primary(); yield* read(2.6);
      film.hook = 'Стена с подсказками'; S.mode = 'wall'; S.lines = []; yield* pan(1.6, 1.8, 1.4); film.silent = false; film.hook = 'Новый год в рабочем посёлке';
      scene('stop', 318, { told: false, seen: { bump: 1, third: 1 } }); addPasser(3, 430, -1); S.fade = .5; S.target = 360; film.camera = () => 352 - S.camX - CW / 2;
      yield* till(() => S.lines.length && !busy()); yield* sec(3); S.lines = []; S.after = null;
      scene('stop', 690, { chill: 200, side: { woman: 'kiosk', guy: 'kiosk', trader: 'kiosk' }, seen: { meet: 1, bump: 1, third: 1, light: 1, window: 4 } });
      for (const k of NAMES) S.people[k].x = PLACES[k].kiosk; S.fade = .5; film.camera = () => W - CW;
      yield* sec(.4); yield* press(s => s.kind === 'fire' && s.x > 200); yield* till(() => S.quietT > 0); yield* sec(2.8); film.camera = null;
      yield* ending('Всех с Новым годом!!!');
    },
  };
  // ---- запись ----
  window.record = async name => {
    const script = REELS[name](); let frame = 0, done = false, error = null, tail = 0;
    const png = () => new Promise(r => big.toBlob(blob => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); }, 'image/png'));
    const step = async () => {
      try { if (script.next().done) done = true; } catch (e) { error = e; done = true; }
      if (done) return;
      for (let i = 0; i < 2 * film.speed; i++) update(1 / 60);
      compose(); send(JSON.stringify({ frame: await png(), cover: film.cover })); film.cover = false; frame++;
    };
    const tick = async () => { await step(); if (!done) offline.suspend((frame + 1) / FPS).then(tick); offline.resume(); };
    offline.suspend(1 / FPS).then(tick);
    const sound = (await offline.startRendering()).getChannelData(0).subarray(0, Math.round((frame + 1) / FPS * 48000));
    if (error) throw error;
    const bytes = new Uint8Array(sound.slice().buffer); let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    send(JSON.stringify({ sound: btoa(s), frames: frame }));
  };
})()`;

// ---------- запуск ----------
const tmp = mkdtempSync(join(tmpdir(), 'promo-')), sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}/profile`, '--mute-audio', '--no-first-run', '--disable-renderer-backgrounding', 'about:blank'], { stdio: 'ignore' });
const run = args => { const p = spawn(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); return { p, end: new Promise((r, j) => p.on('exit', c => c ? j(new Error('ffmpeg ' + c)) : r())) }; };
let code = 0;
try {
  let page; for (let i = 0; i < 60 && !page; i++) { await sleep(200); page = await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const wait = new Map(), cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const picture = join(tmp, 'picture.mp4'), video = run(['-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', picture]);
  let finish; const finished = new Promise(r => { finish = r; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.bindingCalled') {
      const d = JSON.parse(m.params.payload);
      if (d.sound !== undefined) { finish(d); return; }
      const png = Buffer.from(d.frame, 'base64'); video.p.stdin.write(png); if (d.cover) writeFileSync(join(out, name + '-cover.png'), png);
    } else wait.get(m.id)?.(m.result);
  };
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Runtime.addBinding', { name: 'send' });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: BEFORE });
  await cmd('Page.navigate', { url: new URL('../public/game/index.html', import.meta.url).href }); await sleep(800);
  for (const expression of [STUDIO, `record('${name}')`]) {
    const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  }
  const { sound, frames } = await finished; video.p.stdin.end(); await video.end;
  writeFileSync(join(tmp, 'sound.f32'), Buffer.from(sound, 'base64'));
  await run(['-i', picture, '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', join(tmp, 'sound.f32'), '-c:v', 'copy', '-af', `volume=${process.env.VOLUME || 6},alimiter=limit=0.9,afade=t=out:st=${frames / 30 - .6}:d=0.6`, '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-shortest', '-movflags', '+faststart', join(out, name + '.mp4')]).end;
  console.log(`${name}: ${(frames / 30).toFixed(1)} с`);
} catch (e) { console.error(`${name}: FAIL ${e.message}`); code = 1; }
chrome.kill(); await sleep(500); rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); process.exit(code);
