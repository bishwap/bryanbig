// All sound is synthesised, apart from the death clips.
const dieUrls = Object.values(import.meta.glob('./assets/waifu-die*.mp3', { eager: true, query: '?url', import: 'default' }));
const kindUrls = {};
for (const [f, u] of Object.entries(import.meta.glob('./assets/die-*.mp3', { eager: true, query: '?url', import: 'default' }))) (kindUrls[f.match(/die-([a-z]+)/)[1]] ||= []).push(u);
const kindSnd = {};
const dieBufs = []; let dieReq = false, dieAt = 0, dieLast = null;
let ac, master, musicGain, musicTimer = null;

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
  musicGain = ac.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
  // phones suspend (iOS: "interrupt") audio when the page is left; bring it back on return and on the next touch
  const wake = () => { if (!document.hidden && ac.state !== 'running') ac.resume().catch(() => {}); };
  for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, wake, true);
  document.addEventListener('visibilitychange', wake); addEventListener('pageshow', wake); addEventListener('focus', wake);
  ac.onstatechange = wake;
}

function tone(freq, dur, { type = 'square', vol = 0.2, slide = 0, at = 0, dest } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
}

let noiseBuf;
function noise(dur, { vol = 0.3, freq = 1200, q = 0.7, at = 0, type = 'lowpass', dest } = {}) {
  if (!ac) return;
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + at;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || master); s.start(t); s.stop(t + dur + 0.02);
}

// Big bronze gong: a thump, then inharmonic partials that bloom and beat for several seconds.
function gong() {
  if (!ac) return;
  const t = ac.currentTime + 0.02, out = ac.createGain(); out.gain.value = 1.5; out.connect(master);
  [[1, 1, 6.5, 0.01], [1.003, 0.7, 6.5, 0.01], [1.52, 0.55, 5.5, 0.05], [2.01, 0.6, 5, 0.12], [2.74, 0.42, 4.2, 0.25], [3.02, 0.3, 4, 0.3], [3.77, 0.26, 3.4, 0.4], [4.09, 0.2, 3.2, 0.45], [5.21, 0.15, 2.6, 0.5], [6.6, 0.1, 2.2, 0.55]].forEach(([m, v, dur, atk]) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(74 * m * 1.012, t); o.frequency.exponentialRampToValueAtTime(74 * m, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.42, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  });
  tone(52, 0.5, { type: 'sine', vol: 0.9, slide: -14 });
  noise(0.25, { vol: 0.5, freq: 900 }); noise(3.2, { vol: 0.16, freq: 3200, q: 1.2, type: 'bandpass', at: 0.12 });
}

export const sfx = {
  // per-character death clip (assets/die-<kind>[n].mp3); vol 0 just preloads
  kindDie(k, vol = 1, chance = 1, gap = 0.6) {
    if (!ac || !kindUrls[k]) return;
    const o = kindSnd[k] ||= { bufs: [], at: 0, last: null };
    if (!o.req) { o.req = true; for (const u of kindUrls[k]) fetch(u).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b, (d) => { o.bufs.push(d); }, () => {})).catch(() => {}); }
    if (!vol || !o.bufs.length || ac.currentTime - o.at < gap || Math.random() > chance) return;
    o.at = ac.currentTime;
    const pool = o.bufs.length > 1 ? o.bufs.filter((b) => b !== o.last) : o.bufs, buf = o.last = pool[Math.floor(Math.random() * pool.length)];
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; src.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = 0.9 * vol;
    src.connect(g); g.connect(master); src.start();
  },
  deathCry(vol = 1, force = false) {
    if (!ac) return;
    if (!dieReq) { dieReq = true; for (const u of dieUrls) fetch(u).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b, (d) => { dieBufs.push(d); }, () => {})).catch(() => {}); }
    if (!dieBufs.length || (!force && ac.currentTime - dieAt < 0.25)) return;
    dieAt = ac.currentTime;
    const pool = dieBufs.length > 1 ? dieBufs.filter((b) => b !== dieLast) : dieBufs, dieBuf = dieLast = pool[Math.floor(Math.random() * pool.length)];
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = dieBuf; src.playbackRate.value = 0.92 + Math.random() * 0.2; g.gain.value = 1.6 * vol;
    src.connect(g); g.connect(master); src.start();
  },
  shot(g) {
    if (g === 'ak') { noise(0.16, { vol: 0.42, freq: 1500 }); tone(120, 0.12, { type: 'sawtooth', vol: 0.24, slide: -70 }); }
    else if (g === 'aug') { noise(0.09, { vol: 0.34, freq: 3200 }); tone(260, 0.06, { type: 'square', vol: 0.14, slide: -150 }); }
    else if (g === 'awp') { noise(0.5, { vol: 0.5, freq: 900 }); tone(70, 0.4, { type: 'sawtooth', vol: 0.32, slide: -40 }); noise(0.9, { vol: 0.12, freq: 500, at: 0.1 }); }
    else { noise(0.1, { vol: 0.3, freq: 2600 }); tone(200, 0.07, { type: 'sawtooth', vol: 0.16, slide: -120 }); }
  },
  eshot() { noise(0.1, { vol: 0.12, freq: 1500 }); },
  hit() { tone(900, 0.04, { vol: 0.12 }); },
  kill() { tone(660, 0.07, { vol: 0.15 }); tone(990, 0.1, { vol: 0.15, at: 0.07 }); },
  hurt() { tone(140, 0.18, { type: 'sawtooth', vol: 0.25, slide: -60 }); },
  magout() { noise(0.05, { vol: 0.25, freq: 3000, type: 'highpass' }); tone(240, 0.05, { vol: 0.1, slide: -100 }); },
  spin() { noise(0.4, { vol: 0.12, freq: 900, q: 4, type: 'bandpass' }); tone(500, 0.35, { type: 'sine', vol: 0.05, slide: 700 }); },
  magin() { noise(0.06, { vol: 0.4, freq: 1800 }); tone(160, 0.08, { type: 'square', vol: 0.16, slide: -60 }); tone(1300, 0.18, { type: 'sine', vol: 0.07, at: 0.02 }); },
  rack() { noise(0.04, { vol: 0.3, freq: 2600, type: 'highpass' }); noise(0.05, { vol: 0.35, freq: 2000, at: 0.09 }); tone(700, 0.03, { vol: 0.08, at: 0.09 }); },
  reload() { tone(300, 0.04, { vol: 0.1 }); tone(420, 0.05, { vol: 0.1, at: 0.25 }); },
  gong,
  ui() { tone(520, 0.05, { vol: 0.12 }); },
  pickup() { tone(700, 0.06, { vol: 0.15 }); tone(1050, 0.1, { vol: 0.15, at: 0.06 }); },
  bolt() { tone(700, 0.15, { type: 'triangle', vol: 0.15, slide: -400 }); },
  nova() { noise(0.4, { vol: 0.3, freq: 700 }); tone(120, 0.4, { type: 'sine', vol: 0.3, slide: -70 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'sine', vol: 0.15, at: i * 0.08 })); },
  boom() { noise(0.9, { vol: 0.6, freq: 500 }); tone(80, 0.8, { type: 'sine', vol: 0.5, slide: -50 }); },
  beep() { tone(1400, 0.06, { vol: 0.12 }); },
  count() { tone(440, 0.2, { vol: 0.2 }); },
  go() { tone(880, 0.5, { vol: 0.22 }); },
  boost() { tone(200, 0.5, { type: 'sawtooth', vol: 0.18, slide: 700 }); },
  crash() { noise(0.3, { vol: 0.35, freq: 900 }); },
  drift() { noise(0.08, { vol: 0.05, freq: 3000, type: 'bandpass', q: 3 }); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, { vol: 0.18, at: i * 0.13 })); },
  choir(fs) { fs.forEach((f) => { tone(f, 0.7, { type: 'triangle', vol: 0.11 }); tone(f * 2.005, 0.7, { type: 'sine', vol: 0.06 }); tone(f * 0.5, 0.7, { type: 'sine', vol: 0.07 }); }); },
  quest() { [392, 523, 659].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.2, at: i * 0.12 })); },
};

// Step-sequenced music. Each track: bpm, bass + lead patterns in semitones from root, drums.
const TRACKS = {
  menu: { bpm: 100, root: 110, bass: [0, , 0, , 3, , 5, , 0, , 0, , 7, , 5, 3], lead: [12, , 15, , 19, , 15, , 12, , 17, , 15, , 10, ,], leadType: 'triangle', kick: [0, 8], hat: [] },
  fps: { bpm: 126, root: 73.4, bass: [0, 0, , 0, , 0, 3, , 0, 0, , 0, , 1, , 1], lead: [], leadType: 'square', kick: [0, 6, 10], hat: [2, 4, 8, 12, 14] },
  wow: { bpm: 84, root: 146.8, bass: [0, , , , 7, , , , 5, , , , 3, , , ,], lead: [12, 14, 15, 19, 17, 15, 14, 12, 10, 12, 14, 15, 14, , 12, ,], leadType: 'triangle', kick: [], hat: [] },
  diablo: { bpm: 70, root: 55, bass: [0, , , 0, , , 1, , 0, , , 0, , , 6, ,], lead: [12, , , , 13, , , , 18, , , , 13, , , ,], leadType: 'sine', kick: [0, 8], hat: [] },
  // Original 156 bpm eurobeat: galloping octave bass, supersaw lead, 16th arps, claps. Eight bars, Am F G Em | Am F G E.
  kart: { bpm: 156, root: 110, prog: [[0, 0], [-4, 1], [-2, 1], [-5, 0], [0, 0], [-4, 1], [-2, 1], [-5, 1]], bass: [0, , 12, 0, 0, , 12, 0, 0, , 12, 0, 0, 12, 0, 12], arp: 1, saw: 1, clap: [4, 12], kick: [0, 4, 8, 12], hat: [2, 6, 10, 14], lead: [], leadType: 'sawtooth',
    leadBars: [[12, , 12, 10, 12, , 15, , 14, , 12, , 10, , 12, ,], [8, , 8, 7, 8, , 12, , 10, , 8, , 7, , 5, ,], [10, , 10, 8, 10, , 14, , 12, , 10, , 14, , 17, ,], [19, , , 17, , , 15, , 14, , 12, , 14, , 11, ,],
      [12, , 15, , 19, , 24, , 22, , 19, , 15, , 19, ,], [20, , 17, , 12, , 17, , 20, , 24, , 20, , 17, ,], [22, , 19, , 14, , 19, , 22, , 26, , 22, , 19, ,], [23, , , 20, , , 16, , 20, , 23, , 28, , , ,]] },
};

export function music(name) {
  clearInterval(musicTimer); musicTimer = null;
  if (!ac || !name) return;
  const tr = TRACKS[name];
  const step = 60 / tr.bpm / 4;
  let i = 0, next = ac.currentTime + 0.1;
  musicTimer = setInterval(() => {
    if (next < ac.currentTime - 0.5) { i += Math.ceil((ac.currentTime - next) / step); next = ac.currentTime + 0.05; } // timers were paused: skip, don't replay
    while (next < ac.currentTime + 0.25) {
      const s = i % 16, at = next - ac.currentTime;
      const bar = Math.floor(i / 16), [pr, maj] = tr.prog ? tr.prog[bar % tr.prog.length] : [0, 0];
      const b = tr.bass[s] === undefined ? undefined : tr.bass[s] + pr, l = tr.leadBars ? tr.leadBars[bar % tr.leadBars.length][s] : tr.lead[s];
      if (b !== undefined) tone(tr.root * 2 ** (b / 12), step * 1.6, { type: 'sawtooth', vol: 0.5, at, dest: musicGain });
      if (l !== undefined) tone(tr.root * 2 * 2 ** (l / 12), step * 1.2, { type: tr.leadType, vol: 0.3, at, dest: musicGain });
      if (l !== undefined && tr.saw) for (const dt of [1.007, 0.993, 0.5]) tone(tr.root * 2 * 2 ** (l / 12) * dt, step * 1.7, { type: 'sawtooth', vol: 0.16, at, dest: musicGain });
      if (tr.arp) tone(tr.root * 4 * 2 ** ((pr + [0, maj ? 4 : 3, 7, 12][s % 4]) / 12), step * 0.8, { type: 'square', vol: 0.09, at, dest: musicGain });
      if (tr.clap?.includes(s)) noise(0.09, { vol: 0.5, freq: 1800, q: 1.5, type: 'bandpass', at, dest: musicGain });
      if (tr.kick.includes(s)) tone(120, 0.12, { type: 'sine', vol: 0.9, slide: -80, at, dest: musicGain });
      if (tr.hat.includes(s)) noise(0.03, { vol: 0.3, freq: 6000, type: 'highpass', at, dest: musicGain });
      next += step; i++;
    }
  }, 60);
}

// Continuous engine drone for the kart stage.
export function engine() {
  if (!ac) return { set() {}, stop() {} };
  const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0.05;
  o.connect(f); f.connect(g); g.connect(master); o.start();
  return {
    set(v) { o.frequency.setTargetAtTime(50 + v * 4, ac.currentTime, 0.05); },
    stop() { try { o.stop(); } catch { /* already stopped */ } },
  };
}
