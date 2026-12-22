import fpsP from './assets/prev/fps.jpg';
import wowP from './assets/prev/wow.jpg';
import d4P from './assets/prev/d4.jpg';
import kartP from './assets/prev/kart.jpg';
const PREV = { fps: fpsP, wow: wowP, d4: d4P, kart: kartP };
import { mountTitle } from './title3d.js';
import * as THREE from 'three';
import { Net } from './net.js';
import { Input, isTouch } from './input.js';
import { initAudio, music, sfx } from './audio.js';
import { Gfx } from './gfx.js';
import { INVITE } from './invite.js';
import { createFps } from './stages/fps.js';
import { createWow, createDiablo } from './stages/arpg.js';
import { createKart } from './stages/kart.js';

const STAGES = [
  { id: 'fps', hook: 'Beat the gamer girls to get the dates', n: 'Stage 1', em: '🔫', title: 'WAIFU-STRIKE', key: 'dates', reward: 'the dates', make: createFps,
    desc: 'Gamer maids are raiding the 7-Eleven. Defend the Slurpee machine for 5 rounds.' },
  { id: 'wow', hook: 'Reach the Gates of China to get the packing list', n: 'Stage 2', em: '🧋', title: 'WORLD OF BOBACRAFT', key: 'bring', reward: 'what to bring', make: createWow,
    desc: 'Journey to China: pick a class, collect insulin, ride a Cybertruck, raid the gate.' },
  { id: 'd4', hook: 'Survive the Nielsen office to get the location', n: 'Stage 3', em: '🔥', title: 'DIABLO: NIELSEN HQ', key: 'location', reward: 'the location', make: createDiablo,
    desc: 'Fight through the Nielsen offices: corporate zombies, middle managers and the Q4 Review.' },
  { id: 'kart', hook: 'Race to the tip of Mount Dick to get the itinerary', n: 'Stage 4', em: '🏎️', title: 'GAMBLE RUMBLE KART', key: 'itinerary', reward: 'the itinerary', make: createKart,
    desc: 'Pick your Tesla and race up Mount Dick, from the base to the tip. Finish top 3.' },
];

const DEV = new URLSearchParams(location.search).has('dev');
const $ = (s) => document.querySelector(s);
const canvas = $('#c'), screen = $('#screen'), hud = $('#hud');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const gfx = new Gfx(renderer);
const net = new Net();
const input = new Input(canvas);
if (isTouch) document.body.classList.add('touchdev');

const store = {
  get name() { return localStorage.getItem('bq_name') || ''; },
  set name(v) { localStorage.setItem('bq_name', v); },
  get done() { try { return JSON.parse(localStorage.getItem('bq_done')) || {}; } catch { return {}; } },
  mark(id) { const d = this.done; d[id] = 1; localStorage.setItem('bq_done', JSON.stringify(d)); },
};

let stage = null, stageDef = null, hubTimer = null;

const ui = {
  hud,
  toast(html) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 4000);
    while ($('#toasts').children.length > 5) $('#toasts').firstChild.remove();
  },
  shake(px = 6, ms = 240) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const f = [0, 1, -1, 0.7, -0.5, 0].map((k, i) => ({ transform: `translate(${k * px}px,${(i % 2 ? -k : k) * px * 0.6}px)` }));
    canvas.animate(f, { duration: ms });
  },
  banner(html, ms = 2200) {
    const b = $('#banner'); b.innerHTML = `<div>${html}</div>`; b.classList.add('on');
    clearTimeout(ui._bt); ui._bt = setTimeout(() => b.classList.remove('on'), ms);
  },
};

function resize() {
  gfx.setSize();
  document.body.classList.toggle('portrait', innerHeight > innerWidth);
  if (stage?.camera) { stage.camera.aspect = innerWidth / innerHeight; stage.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));

function show(html) { screen.innerHTML = html; screen.classList.add('on'); screen.scrollTop = 0; }
function hide() { screen.classList.remove('on'); screen.innerHTML = ''; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Title ----------
function title() {
  const room = new URLSearchParams(location.search).get('room') || 'BBBD';
  show(`<div class="menu">
    <p class="tag">You have been summoned</p>
    <h1 class="sr">Bryan's BIG Bucks</h1>
    <canvas id="title3d" aria-label="Bryan's BIG Bucks"></canvas>
    <p class="lead">The invitation is locked inside four games. Beat each stage with the boys to reveal the dates, the packing list, the location and the itinerary.</p>
    <label class="field">Your name<input id="nm" maxlength="14" placeholder="e.g. Dean" value="${esc(store.name)}" autocomplete="off"></label>
    <label class="field">Squad code<input id="rm" maxlength="10" value="${esc(room)}" autocomplete="off"></label>
    <button class="btn" id="play">ENTER</button>
  </div>`);
  let unmount = null;
  try { unmount = mountTitle($('#title3d')); } catch (e) { $('#title3d').remove(); $('.menu h1').classList.remove('sr'); }
  $('#play').onclick = () => {
    const name = $('#nm').value.trim().slice(0, 14);
    if (!name) { $('#nm').focus(); return; }
    unmount?.();
    store.name = name;
    initAudio(); music('menu'); sfx.ui();
    net.state = { n: name, st: 'hub' };
    net.join($('#rm').value);
    hub();
  };
}

// ---------- Hub ----------
function hub() {
  music('menu');
  net.state = { n: store.name, st: 'hub' };
  let open = Math.max(0, STAGES.findIndex((x) => !store.done[x.id]));
  const render = () => {
    const done = store.done;
    const all = STAGES.every((s) => done[s.id]);
    const next = STAGES.find((x) => !done[x.id]);
    const cards = STAGES.map((s, i) => {
      const locked = !DEV && i > 0 && !done[STAGES[i - 1].id];
      const here = [...net.peers.values()].filter((p) => p.st === s.id).map((p) => esc(p.n));
      return `<div class="pv ${locked ? 'locked' : ''} ${done[s.id] ? 'done' : ''} ${open === i ? 'open' : ''}" data-i="${i}" tabindex="0" style="background-image:url(${PREV[s.id]})">
        <span class="num">${i + 1}</span>
        <div class="cap"><h3>${s.hook}</h3><p>${s.desc}</p>
        ${here.length ? `<span class="here">Playing now: ${here.join(', ')}</span>` : ''}
        <span class="go">${locked ? '🔒 Locked: beat Stage ' + i + ' first' : (done[s.id] ? '✓ Cleared · ' : '') + '▶ Tap to play'}</span></div></div>`;
    }).join('');
    const peers = [...net.peers.values()];
    const roster = `<span>Squad <b>${esc(net.room)}</b> ${net.connected ? '' : '(connecting…)'}:</span><span class="chip"><b>${esc(store.name)}</b> (you)</span>` +
      peers.map((p) => `<span class="chip"><b>${esc(p.n)}</b> · ${p.st === 'hub' ? 'in lobby' : (STAGES.find((s) => s.id === p.st)?.title || 'playing')}</span>`).join('');
    const y = screen.scrollTop;
    show(`<div class="hub"><h2>BRYAN'S BIG BUCKS</h2>
      <p class="sub">Four games, played in order with your squad. Each one you beat unlocks a piece of the invitation.</p>
      <div class="pvs">${cards}</div>
      ${next ? `<button class="btn" id="go">${Object.keys(done).length ? 'CONTINUE' : 'START'} ▶</button>` : ''}
      <div class="roster">${roster}</div>
      <div class="hubbar"><button class="btn small ghost" id="share">Copy invite link</button>
      ${DEV ? '<button class="btn small ghost" id="devreset">DEV: reset progress</button><button class="btn small ghost" id="devall">DEV: unlock everything</button>' : ''}
      <button class="btn small ghost" id="inv"${all ? '' : ' style="opacity:.45;filter:grayscale(1)"'}>${all ? '📜 Open the full invitation' : '🔒 Full invitation'}</button></div></div>`);
    screen.scrollTop = y;
    screen.querySelectorAll('.pv').forEach((c) => {
      const i = +c.dataset.i;
      c.onmouseenter = () => { open = i; };
      c.onclick = () => {
        const lock = !DEV && i > 0 && !store.done[STAGES[i - 1].id];
        if (lock) ui.toast(`🔒 Beat Stage ${i} first`); else if (isTouch || c.classList.contains('open')) return startStage(STAGES[i]);
        open = i; screen.querySelectorAll('.pv').forEach((o) => o.classList.toggle('open', o === c)); };
    });
    if ($('#go')) $('#go').onclick = () => startStage(next);
    $('#share').onclick = () => {
      const url = `${location.origin}${location.pathname}?room=${net.room}`;
      navigator.clipboard?.writeText(url).then(() => ui.toast('Link copied'), () => prompt('Copy this link', url));
    };
    if (DEV) {
      $('#devreset').onclick = () => { localStorage.removeItem('bq_done'); render(); };
      $('#devall').onclick = () => { STAGES.forEach((x) => store.mark(x.id)); render(); };
    }
    $('#inv').onclick = () => { if (!STAGES.every((x) => store.done[x.id])) return ui.toast('🔒 Beat all four stages to unlock the invitation'); clearInterval(hubTimer); invitation(); };
  };
  render();
  clearInterval(hubTimer); hubTimer = setInterval(render, 2500);
}

// ---------- Stage lifecycle ----------
function startStage(def) {
  clearInterval(hubTimer); hide(); initAudio(); sfx.gong();
  hud.innerHTML = ''; stageDef = def;
  document.body.classList.add('playing');
  const ctx = {
    renderer, gfx, net, input, ui, name: store.name,
    win: () => win(def),
    quit: () => { endStage(); hub(); },
  };
  stage = def.make(ctx);
  gfx.setStage(stage);
  // objects taken out of the scene mid-stage (swapped cars, spent items, effects) still hold GPU buffers; free them on exit
  const gone = stage.gone = new Set(), rm = stage.scene.remove;
  stage.scene.remove = function (...o) { for (const x of o) gone.add(x); return rm.apply(this, o); };
  const q = document.createElement('button'); q.className = 'quit'; q.textContent = '✕ Lobby'; q.onclick = ctx.quit;
  hud.appendChild(q);
  if (DEV) {
    const d = document.createElement('button'); d.className = 'quit'; d.id = 'devwin'; d.style.left = '110px'; d.textContent = 'DEV: skip to win';
    d.onclick = () => win(def); hud.appendChild(d);
  }
  resize();
}
// Release GPU buffers and textures of a finished stage (cached assets re-upload on next use).
function freeGpu(...roots) {
  const seen = new Set();
  const drop = (x) => { if (x && !seen.has(x)) { seen.add(x); x.dispose?.(); } };
  for (const r of roots) r?.traverse?.((o) => {
    drop(o.geometry); drop(o.skeleton);
    if (o.isLight && o.shadow?.map) { o.shadow.dispose(); }
    for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k]?.isTexture) drop(m[k]); drop(m); }
  });
  for (const r of roots) { if (r?.isScene) { drop(r.background?.isTexture && r.background); drop(r.environment); } }
}

function endStage() {
  const old = stage;
  if (old) freeGpu(old.scene, old.camera); // before dispose(), which detaches enemies and avatars
  stage?.dispose(); stage = null; gfx.setStage(null); stageDef = null;
  if (old) freeGpu(old.scene, old.camera, ...(old.gone || []));
  hud.innerHTML = ''; hud.className = ''; input.setButtons([]); input.lock(false);
  document.body.classList.remove('playing');
  $('#banner').classList.remove('on');
  renderer.clear();
}
function win(def) {
  if (!stage) return;
  store.mark(def.id);
  net.state = { ...net.state, st: 'hub' };
  input.lock(false);
  sfx.win(); music(null);
  const inv = INVITE[def.key];
  const last = STAGES.every((s) => store.done[s.id]);
  const next = STAGES[STAGES.indexOf(def) + 1];
  const won = stage;
  setTimeout(() => {
    if (stage !== won) return; // left for the lobby during the victory beat
    const sc = stage.coop?.scores || [];
    const board = sc.length ? `<div class="board"><div class="k">Squad scoreboard</div>${sc.map((p, i) => `<div class="row${i ? '' : ' mvp'}"><span>${i ? i + 1 : '👑'} ${esc(p.n)}${i ? '' : ' · MVP'}</span><b>${p.k} kills</b></div>`).join('')}</div>` : '';
    endStage();
    show(`<div class="reveal"><div class="scroll"><div class="k">${def.title} cleared · intel unlocked</div>
      <h2>${esc(inv.title)}</h2>${inv.lines.map((l) => `<div class="line">${esc(l)}</div>`).join('')}${board}
      ${next ? `<div class="k" style="margin-top:14px">Next: ${next.n} · ${next.title}</div>` : ''}
      <button class="btn" id="cont">${next ? 'CONTINUE ▶' : 'OPEN THE FULL INVITATION'}</button>
      ${next ? '<div><button class="quit" id="tolobby" style="position:static;margin-top:10px">Back to lobby</button></div>' : ''}</div></div>`);
    // one continuous run: the squad rolls straight into the next stage together
    let left = 12;
    const go = () => { clearInterval(tick); if (next) startStage(next); else if (last) invitation(); else hub(); };
    const tick = next ? setInterval(() => { left--; const b = $('#cont'); if (!b) return clearInterval(tick); b.textContent = `CONTINUE ▶ (${left})`; if (left <= 0) go(); }, 1000) : 0;
    $('#cont').onclick = go;
    if (next) $('#tolobby').onclick = () => { clearInterval(tick); hub(); };
  }, 1800);
}

function invitation() {
  const done = store.done;
  const parts = STAGES.map((s) => {
    const inv = INVITE[s.key];
    return `<h3>${esc(inv.title)}</h3>` + (done[s.id] ? inv.lines.map((l) => `<div class="line">${esc(l)}</div>`).join('') : `<div class="line">🔒 Beat ${s.title} to unlock</div>`);
  }).join('');
  show(`<div class="reveal"><div class="scroll final"><div class="k">Official summons</div><h2>${esc(INVITE.buck).toUpperCase()}'S BUCKS</h2>${parts}
    <div class="acts">${done.fps ? '<button class="btn small" id="cal">📅 Add to calendar</button>' : ''}${done.d4 ? `<a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(INVITE.map)}">📍 Open in Maps</a>` : ''}</div>
    <div style="text-align:center"><button class="btn" id="back">BACK TO LOBBY</button></div></div></div>`);
  $('#back').onclick = hub;
  if ($('#cal')) $('#cal').onclick = () => {
    const desc = STAGES.filter((s) => done[s.id] && s.key !== 'dates').map((s) => `${INVITE[s.key].title}: ${INVITE[s.key].lines.join('; ')}`).join('\\n\\n').replace(/,/g, '\\,');
    const fold = (l) => l.match(/.{1,70}/gu).join('\r\n ');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bryanbig//EN', 'BEGIN:VEVENT', 'UID:bryans-big-bucks@bryanbig', `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
      `DTSTART;VALUE=DATE:${INVITE.when.start}`, `DTEND;VALUE=DATE:${INVITE.when.end}`, `SUMMARY:${INVITE.buck}'s BIG Bucks`, ...(done.d4 ? [`LOCATION:${INVITE.map.replace(/,/g, '\\,')}`] : []), `DESCRIPTION:${desc}`, 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'bryans-big-bucks.ics'; a.click();
  };
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (stage) {
    stage.update(dt);
    if (stage) gfx.render(dt);
  }
  input.endFrame();
}
resize(); title(); requestAnimationFrame(frame);

// Debug hooks for automated testing.
window.__bq = { gfx, net, store, input, start: (i) => startStage(STAGES[i]), get stage() { return stage; } };
