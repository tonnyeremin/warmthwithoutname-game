'use strict';
// Звук: всё синтезируется в Web Audio.

let ac, master, windGain, humGain, muted = false;
function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : .6; master.connect(ac.destination);
  const buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  initAudio.noise = buf;
  const n = ac.createBufferSource(), f = ac.createBiquadFilter(), lfo = ac.createOscillator(), lg = ac.createGain();
  n.buffer = buf; n.loop = true; f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = .8;
  lfo.frequency.value = .09; lg.gain.value = 180; lfo.connect(lg).connect(f.frequency); lfo.start();
  windGain = ac.createGain(); windGain.gain.value = 0; n.connect(f).connect(windGain).connect(master); n.start();
  humGain = ac.createGain(); humGain.gain.value = 0; humGain.connect(master);
  for (const [fr, v] of [[50, .5], [100, .35], [200, .08], [301, .03]]) { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = fr; a.gain.value = v; o.connect(a).connect(humGain); o.start(); }
}
function burst(freq, dur, vol, type = 'bandpass', q = 1) {
  if (!ac) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(), t = ac.currentTime;
  s.buffer = initAudio.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + dur * .2); a.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(a).connect(master); s.start(t, Math.random() * 2, dur);
}
function drip() {
  if (!ac) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
  o.frequency.setValueAtTime(1300, t); o.frequency.exponentialRampToValueAtTime(520, t + .06);
  a.gain.setValueAtTime(.06, t); a.gain.exponentialRampToValueAtTime(.0001, t + .16); o.connect(a).connect(master); o.start(t); o.stop(t + .2);
}
const rustle = () => { burst(3800, .22, .22, 'highpass'); setTimeout(() => burst(2600, .18, .14, 'highpass'), 110); };
