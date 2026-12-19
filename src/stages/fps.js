import * as THREE from 'three';
import { Coop } from '../coop.js';
import { isTouch } from '../input.js';
import { sfx, music } from '../audio.js';
import { noiseNormal, canvasNormal, motes, glowTex } from '../gfx.js';
import { FX, hdr, box, wall, makeDude, animDude, textSprite, canvasTex, collide, rayBoxes, raySphere, rand, clamp } from '../util.js';

const WAVES = [5, 7, 9, 11, 12], ROUNDS = 5, BUY_TIME = 12;
const HAIR = [0xff7ab8, 0x7ad8ff, 0xc89bff, 0xfff0a0, 0x9affc8, 0xff9a6a];
const SPAWNS = [[-24, 24], [24, 24], [-26, 8], [26, 8], [0, 26], [-12, 26], [12, 26]];
const BOMB = { x: 0, z: -21.5 };
const START = { x: 0, z: -15 };
// Counter-Strike economy: start with a pistol, earn cash per kill and per round, buy up.
const GUNS = {
  usp: { name: 'USP-S "SECRET RECIPE"', dmg: 30, hs: 75, rate: 0.17, mag: 12, auto: false, reload: 1.1, kick: 0.02, len: 0.5 },
  ak: { name: 'AK-4.7 "NOT A FLAMETHROWER"', cost: 2700, dmg: 24, hs: 60, rate: 0.1, mag: 30, auto: true, reload: 1.5, kick: 0.012, len: 1 },
  awp: { name: 'AWP "LUDICROUS LORE"', cost: 4750, dmg: 240, hs: 480, rate: 1.25, mag: 5, auto: false, reload: 2.2, kick: 0.07, len: 1.3, scope: true },
};
const SHOP = [
  { id: 'ak', label: 'AK-4.7', cost: 2700 }, { id: 'awp', label: 'AWP (right-click scope)', cost: 4750 },
  { id: 'kevlar', label: 'Kevlar + Helmet', cost: 650 }, { id: 'nade', label: 'HE Zinger grenade', cost: 300 }, { id: 'ammo', label: 'Refill ammo', cost: 0 },
];

export function createFps(ctx) {
  const { net, input, ui } = ctx;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd3f5);
  scene.fog = new THREE.Fog(0xd9c7a6, 70, 300);
  const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.05, 200);
  camera.rotation.order = 'YXZ'; scene.add(camera);
  const sunDir = ctx.gfx.sky(scene, { elevation: 27, azimuth: 205, turbidity: 6, rayleigh: 1.3, envIntensity: 0.55 });
  scene.add(new THREE.HemisphereLight(0xcfe4ff, 0xb08a50, 0.55));
  const sun = new THREE.DirectionalLight(0xffe2b8, 3.4); sun.position.copy(sunDir).multiplyScalar(80); scene.add(sun);
  const dust = motes(scene, { count: 260, range: 26, height: 7, color: 0xffe6b0, size: 0.07, rise: 0.05, drift: 0.5, opacity: 0.5 });
  const fx = new FX(scene);
  const boxes = [];

  // ----- de_bucket -----
  const sandTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#d9b877'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rand(90, 160) | 0},${rand(70, 110) | 0},40,${rand(0.05, 0.2)})`; g.fillRect(rand(0, 256), rand(0, 256), rand(1, 5), rand(1, 5)); }
  });
  sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping; sandTex.repeat.set(16, 16);
  const sandN = noiseNormal(256, 10, 3.5, 4); sandN.repeat.set(14, 14);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ map: sandTex, normalMap: sandN, roughness: 0.95 }));
  const outN = noiseNormal(256, 6, 5, 4); outN.repeat.set(40, 40);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0xcfae72, normalMap: outN, roughness: 1 })); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; scene.add(outer);
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const brick = canvasTex(128, 128, (g) => {
    g.fillStyle = '#c9a66b'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#a8854f'; g.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 16) % 2 ? 0 : 16; x < 128; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  const brickN = canvasNormal(128, (g) => {
    g.fillStyle = '#bbb'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},.12)`; g.fillRect(rand(0, 128), rand(0, 128), rand(1, 4), rand(1, 4)); }
    g.strokeStyle = '#000'; g.lineWidth = 3;
    for (let y = 0; y < 128; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 16) % 2 ? 0 : 16; x < 128; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } }
  }, 4);
  const tile = (t, u, v) => { const c = t.clone(); c.repeat.set(u, v); c.needsUpdate = true; return c; };
  const W = (x, z, w, d, h, color = 0xffffff, map = brick) => {
    if (map !== brick) return wall(scene, boxes, x, z, w, d, h, color, { map, roughness: map ? 0.6 : 0.75 });
    const u = Math.max(1, Math.round(Math.max(w, d) / 3.2)), v = Math.max(1, Math.round(h / 3.2));
    return wall(scene, boxes, x, z, w, d, h, color, { map: tile(brick, u, v), normalMap: tile(brickN, u, v), roughness: 0.9 });
  };
  // skyline beyond the walls
  for (const [x, z, w, h] of [[-46, -38, 14, 15], [-52, 8, 12, 11], [44, -30, 16, 18], [50, 20, 12, 12], [8, -50, 18, 13], [-20, -52, 12, 20], [30, 48, 14, 10], [-34, 46, 16, 14]]) {
    const b = box(w, h, w, 0xd8b98a, { x, y: h / 2, z, map: tile(brick, 4, 4), normalMap: tile(brickN, 4, 4), roughness: 0.9 }); scene.add(b);
    scene.add(box(w * 0.5, 3, w * 0.5, 0xc9a66b, { x: x + 1, y: h + 1.5, z, roughness: 0.9 }));
  }
  for (const [x, z] of [[-36, -10], [37, 6], [-10, 38], [16, -38], [38, -18], [-38, 26]]) {
    const hgt = rand(8, 11), tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, hgt, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1 })); tr.position.set(x, hgt / 2, z); tr.rotation.z = rand(-0.08, 0.08); scene.add(tr);
    for (let i = 0; i < 9; i++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 4.2, 4), new THREE.MeshStandardMaterial({ color: 0x3f7a35, roughness: 0.8, flatShading: true })); lf.scale.z = 0.25; lf.position.set(x, hgt, z); lf.rotation.set(0, (i / 9) * 6.28, 1.95, 'YXZ'); lf.translateY(2); scene.add(lf); }
  }
  W(0, -31, 64, 2, 7); W(0, 31, 64, 2, 7); W(-31, 0, 2, 64, 7); W(31, 0, 2, 64, 7);
  // mid structures
  W(-11, 2, 10, 2, 4.5); W(11, 2, 10, 2, 4.5); W(-15, 9, 2, 12, 4.5); W(15, 9, 2, 12, 4.5);
  W(0, -6, 6, 6, 3.2, 0xe8d0a0); W(-20, -12, 8, 2, 4); W(20, -12, 8, 2, 4);
  // crates (LTT orange)
  const crateTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#e8601c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#7a2c06'; g.lineWidth = 8; g.strokeRect(4, 4, 120, 120);
    g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText('lttstore', 64, 58); g.fillText('.com', 64, 82);
  });
  for (const [x, z, s] of [[-5, 14, 1.6], [-3.3, 14, 1.6], [6, 12, 1.6], [-22, 2, 1.6], [22, 4, 1.6], [8, -14, 1.6], [-8, -15, 1.6], [-8, -13.4, 1.6], [3, 20, 1.6], [-14, -22, 1.6], [14, -21, 1.6], [0, 9, 2.2]]) W(x, z, s, s, s, 0xffffff, crateTex);
  // 7-Eleven
  const kfcTex = canvasTex(512, 128, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#f58220'; g.fillRect(0, 12, 512, 30); g.fillStyle = '#008c45'; g.fillRect(0, 48, 512, 30); g.fillStyle = '#e4002b'; g.fillRect(0, 84, 512, 30);
    g.fillStyle = '#fff'; g.fillRect(146, 4, 220, 120); g.fillStyle = '#e4002b'; g.font = 'bold 84px Impact,sans-serif'; g.textAlign = 'center'; g.fillText('7', 196, 96);
    g.fillStyle = '#008c45'; g.font = 'bold 40px Impact,sans-serif'; g.fillText('ELEVEN', 286, 80);
  });
  W(0, -27.5, 20, 5, 5, 0xf4f4f4, null);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: kfcTex })); sign.position.set(0, 3.6, -24.97); scene.add(sign);
  scene.add(box(20.6, 0.5, 6, 0x008c45, { y: 5.25, z: -27.3 }), box(20.6, 0.18, 6.1, 0xf58220, { y: 4.9, z: -27.3 }));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.9), new THREE.MeshStandardMaterial({ color: 0x9ad8ff, emissive: 0x9ad8ff, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.4 })); glass.position.set(0, 1.1, -24.96); scene.add(glass);
  const site = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.5, 40), new THREE.MeshBasicMaterial({ color: 0x00c8ff, side: THREE.DoubleSide }));
  site.rotation.x = -Math.PI / 2; site.position.set(BOMB.x, 0.03, BOMB.z); scene.add(site);
  // Slurpee machine
  const slurp = new THREE.Group();
  slurp.add(box(2.6, 1, 1.1, 0xe8e8ee, { y: 0.5 }), box(2.6, 0.5, 1.1, 0xe4002b, { y: 2.45 }));
  [0xff2a6a, 0x2a8cff, 0x7aff3a].forEach((c, i) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.1, 16), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, roughness: 0.15, transparent: true, opacity: 0.9 }));
    tank.position.set(-0.85 + i * 0.85, 1.6, 0); slurp.add(tank, box(0.12, 0.12, 0.3, 0x222222, { x: -0.85 + i * 0.85, y: 1.15, z: 0.6 }));
  });
  const slbl = textSprite('SLURPEE', { size: 0.7, color: '#7fe8ff' }); slbl.position.y = 3.3; slurp.add(slbl);
  slurp.position.set(BOMB.x, 0, BOMB.z); scene.add(slurp);
  boxes.push({ x0: BOMB.x - 1.3, x1: BOMB.x + 1.3, z0: BOMB.z - 0.55, z1: BOMB.z + 0.55, h: 2.7 });
  // Tesla Superchargers + Cybertruck
  for (let i = 0; i < 4; i++) {
    const x = 26, z = 14 + i * 3;
    W(x, z, 0.5, 1.1, 2.2, 0xf8f8f8, null); scene.add(box(0.52, 0.5, 0.6, 0xe82127, { x, y: 1.7, z }));
  }
  const shape = new THREE.Shape([[-2.8, 0.4], [-2.8, 1.25], [-0.5, 2.0], [2.8, 1.3], [2.8, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
  const truck = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.1, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xc4c8ce, metalness: 1, roughness: 0.22 }));
  truck.position.set(-22, 0, 15); scene.add(truck);
  for (const [wx, wz] of [[-1.8, -0.05], [1.8, -0.05], [-1.8, 2.15], [1.8, 2.15]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12), new THREE.MeshLambertMaterial({ color: 0x111111 })); w.rotation.x = Math.PI / 2; w.position.set(-22 + wx, 0.5, 15 + wz); scene.add(w); }
  boxes.push({ x0: -24.8, x1: -19.2, z0: 15, z1: 17.1, h: 1.9 });
  // Boba stall
  W(-26, -20, 4, 4, 3, 0xf7c6d9, null);
  const boba = textSprite('🧋 BOBA BRYAN', { size: 1.1, color: '#ff5fa2' }); boba.position.set(-26, 4, -20); scene.add(boba);

  // ----- viewmodel -----
  const gun = new THREE.Group();
  {
    const steel = { roughness: 0.35, metalness: 0.9 }, wood = { roughness: 0.55, metalness: 0.05 };
    const cyl = (r, l, c, o, x, y, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 14), new THREE.MeshStandardMaterial({ color: c, ...o })); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m; };
    gun.add(box(0.062, 0.085, 0.42, 0x1c1f24, { z: -0.02, ...steel }), box(0.05, 0.03, 0.36, 0x2a2e35, { y: 0.055, z: -0.04, ...steel }),
      box(0.058, 0.075, 0.26, 0x6b3f1c, { y: -0.005, z: -0.34, ...wood }), cyl(0.014, 0.42, 0x14161a, steel, 0, 0.012, -0.62), cyl(0.011, 0.3, 0x14161a, steel, 0, 0.05, -0.4),
      cyl(0.021, 0.07, 0x101114, steel, 0, 0.012, -0.84), box(0.012, 0.05, 0.012, 0x14161a, { y: 0.05, z: -0.76, ...steel }), box(0.03, 0.03, 0.02, 0x14161a, { y: 0.085, z: 0.02, ...steel }),
      box(0.056, 0.1, 0.3, 0x6b3f1c, { y: -0.035, z: 0.33, ...wood }), box(0.05, 0.15, 0.07, 0x5a3416, { y: -0.11, z: 0.12, ...wood }));
    const grip = gun.children[gun.children.length - 1]; grip.rotation.x = -0.3;
    const stock = gun.children[gun.children.length - 2]; stock.rotation.x = 0.1;
    const mag = box(0.045, 0.22, 0.085, 0x23262c, { y: -0.14, z: -0.1, ...steel }); mag.rotation.x = 0.35; gun.add(mag);
    // hands
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8b890, roughness: 0.6 }), sleeve = new THREE.MeshStandardMaterial({ color: 0x2f4a36, roughness: 0.9 });
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), skin); h1.position.set(0, -0.1, 0.12); h1.scale.set(1, 1.1, 1.2);
    const a1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.4, 4, 10), sleeve); a1.position.set(0.05, -0.22, 0.36); a1.rotation.set(1.2, 0, -0.2);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), skin); h2.position.set(-0.01, -0.05, -0.34); h2.scale.set(1.1, 0.9, 1.3);
    const a2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.5, 4, 10), sleeve); a2.position.set(-0.13, -0.2, -0.14); a2.rotation.set(1.2, 0, 0.6);
    gun.add(h1, a1, h2);
    gun.traverse((o) => { o.userData.noShadow = 1; });
  }
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ color: hdr(0xffc050, 6), map: glowTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  flash.position.set(0, 0.012, -0.92); flash.scale.setScalar(1.6);
  const flashL = new THREE.PointLight(0xffb040, 0, 14); flashL.position.set(0, 0.05, -1); gun.add(flashL); gun.add(flash);
  gun.scale.set(0.6, 0.6, 0.33); camera.add(gun);

  // ----- HUD -----
  ui.hud.className = 'cs';
  ui.hud.innerHTML = `<div class="obj" id="obj"></div><div class="cross"></div><div class="hitm" id="hitm"></div>
    <div class="bl"><div class="money" id="money">$800</div>✚ <span id="hp">100</span> <span class="arm">⛨ <span id="arm">0</span></span><small>HEALTH · ARMOR</small></div><div class="br"><span id="ammo">12</span> / ∞ <span class="arm">💣<span id="nades">0</span></span><small id="gname"></small></div>
    <div class="scopeov" id="scopeov"></div><div class="buy" id="buy"></div>
    <div class="prompt" id="prompt"></div><div class="bar" id="bar"><i></i></div><div class="vig" id="vig"></div>
    <div class="dead" id="dead"></div><div class="help" id="help">Click to lock mouse · WASD move · Click shoot · R reload · Space jump · B buy menu · 1/2 switch weapon · G grenade</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  input.setButtons([{ id: 'fire', label: '🔫', cls: 'big p1' }, { id: 'jump', label: '⤒', cls: 'p2' }, { id: 'act', label: 'E', cls: 'p3' }, { id: 'reload', label: '↻', cls: 'p4' }, { id: 'buy', label: '$', cls: 'p5' }, { id: 'nade', label: '💣', cls: 'p6' }, { id: 'scope', label: '◎', cls: 'p7' }]);
  input.lock(true);
  music('fps');
  ui.banner('COUNTER-STAG<small>The gamer maids want the Slurpee machine. Hold the 7-Eleven for 5 rounds.</small>', 3500);

  // ----- state -----
  const me = { x: START.x + rand(-3, 3), y: 0, z: START.z, vy: 0, yaw: Math.PI, pitch: 0, hp: 100, ammo: 12, cd: 0, money: 800, armor: 0, nades: 0, gun: 'usp', owned: { usp: 12 }, kills: 0, scoped: false, reload: 0, dead: 0, lastHurt: 0, defuse: 0 };
  let wasBuying = true, won = false, lastPh = -1, recoil = 0, bobT = 0, beepT = 0, buyOpen = false;
  const nadesOut = [];
  const pay = (n, why) => { me.money = Math.min(16000, me.money + n); fx2(`+$${n}${why ? ' ' + why : ''}`); };
  const fx2 = (t) => { const m = $('money'); m.dataset.pop = t; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); };
  function equip(id) {
    if (!(id in me.owned) || me.gun === id) return;
    me.owned[me.gun] = me.ammo; me.gun = id; me.ammo = me.owned[id]; me.reload = 0; me.cd = 0.35; me.scoped = false; sfx.reload();
    const L = GUNS[id].len; gun.scale.set(0.6, 0.6, 0.6 * (id === 'usp' ? 0.55 : L));
  }
  function buy(i) {
    const it = SHOP[i]; if (!it) return;
    if (me.money < it.cost) { ui.toast('Not enough money'); return; }
    if (GUNS[it.id]) { if (it.id in me.owned) { equip(it.id); return; } me.owned[it.id] = GUNS[it.id].mag; equip(it.id); }
    else if (it.id === 'kevlar') { if (me.armor >= 100) return; me.armor = 100; }
    else if (it.id === 'nade') { if (me.nades >= 3) { ui.toast('You can only carry 3'); return; } me.nades++; }
    else if (it.id === 'ammo') { me.ammo = GUNS[me.gun].mag; }
    me.money -= it.cost; sfx.pickup(); drawBuy();
  }
  function drawBuy() {
    $('buy').innerHTML = `<h3>BUY MENU <small>$${me.money}</small></h3>` + SHOP.map((it, i) => `<button data-i="${i}" class="${me.money < it.cost ? 'no' : ''}"><u>${i + 1}</u>${it.label}${it.id in me.owned ? ' ✓' : ''}<b>${it.cost ? '$' + it.cost : 'free'}</b></button>`).join('') + `<p>${isTouch ? 'Tap $ to close' : 'Press 1-5 to buy · B to close'}</p>`;
    $('buy').querySelectorAll('button').forEach((b) => { b.onclick = () => buy(+b.dataset.i); });
  }
  function toggleBuy(on) { buyOpen = on; if (!isTouch) { if (on) document.exitPointerLock?.(); else input.lock(true); } $('buy').style.display = on ? 'block' : 'none'; if (on) drawBuy(); }

  const coop = new Coop(ctx, 'fps', scene, {
    makeEnemy(e) {
      const boss = e.k === 'boss', hc = boss ? 0xf4f4ff : HAIR[e.id % HAIR.length];
      const g = makeDude({ shirt: 0x16161e, pants: 0xfafafa, hair: hc, skin: 0xffdcc8, scale: boss ? 1.45 : 1 });
      const M = (c, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...x });
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
      const hm = M(hc, { roughness: 0.5 }), white = M(0xffffff), black = M(0x16161e);
      add(new THREE.ConeGeometry(0.52, 0.55, 20, 1, true), M(0x16161e, { side: THREE.DoubleSide }), 0, 0.82, 0); // skirt
      add(new THREE.TorusGeometry(0.5, 0.035, 6, 24), white, 0, 0.56, 0).rotation.x = Math.PI / 2; // petticoat frill
      add(new THREE.BoxGeometry(0.34, 0.62, 0.03), white, 0, 0.98, 0.215); // apron
      add(new THREE.BoxGeometry(0.3, 0.07, 0.04), white, 0, 1.4, 0.18); // collar
      add(new THREE.SphereGeometry(0.05, 8, 6), M(0xff3a7a), 0, 1.37, 0.21); // bow
      const bw = add(new THREE.BoxGeometry(0.42, 0.14, 0.06), white, 0, 1.0, -0.2); bw.rotation.z = 0.2; // back bow
      add(new THREE.TorusGeometry(0.235, 0.03, 6, 20, Math.PI), white, 0, 1.76, 0.02); // frilly headband
      for (const sx of [-1, 1]) {
        const ear = add(new THREE.ConeGeometry(0.075, 0.16, 4), hm, sx * 0.15, 1.99, 0); ear.rotation.z = -sx * 0.25; // cat ears
        add(new THREE.ConeGeometry(0.04, 0.09, 4), M(0xff9ac0), sx * 0.15, 1.975, 0.025).rotation.z = -sx * 0.25;
        const tail = add(new THREE.CapsuleGeometry(0.075, 0.5, 4, 8), hm, sx * 0.3, 1.5, -0.08); tail.rotation.z = sx * 0.3; // twin tails
        add(new THREE.SphereGeometry(0.045, 8, 6), M(0xff3a7a), sx * 0.26, 1.78, -0.06);
        add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), black, sx * 0.24, 1.7, 0).rotation.z = Math.PI / 2; // headset cups
        add(new THREE.SphereGeometry(0.03, 8, 6), M(0xff8aa8, { transparent: true, opacity: 0.7 }), sx * 0.14, 1.64, 0.2); // blush
        add(new THREE.TorusGeometry(0.115, 0.022, 6, 14), white, sx * 0.15, 0.5, 0).rotation.x = Math.PI / 2; // thigh-high tops
      }
      const fr = add(new THREE.SphereGeometry(0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), hm, 0, 1.71, 0.03); fr.rotation.x = 0.35; // fringe
      const mic = add(new THREE.BoxGeometry(0.02, 0.02, 0.2), black, 0.2, 1.62, 0.12); mic.rotation.y = -0.5;
      const kb = box(0.12, 0.5, 0.16, 0x222230, { y: -0.6, z: 0.18 }); kb.add(box(0.13, 0.4, 0.04, 0xff3ad8, { z: 0.09, emissive: 0xff3ad8, glow: 1.5 })); g.userData.armR.add(kb); // RGB blaster
      const t = textSprite(boss ? 'HEAD MAID' : ['uwu', 'nya~', 'gg ez', 'senpai!', 'owo'][e.id % 5], { size: boss ? 0.42 : 0.3, color: boss ? '#ff6ab0' : '#ffc0e0' }); t.position.y = 2.4; g.add(t);
      return g;
    },
    makeAvatar(p) {
      const g = makeDude({ shirt: 0x2b5fb8, pants: 0x23304a, hat: 0x1c2c4c });
      const t = textSprite(p.n || '?', { size: 0.42, color: '#8fd0ff' }); t.position.y = 2.45; g.add(t);
      return g;
    },
    animEnemy(e, dt) { animDude(e.obj, dt, e.moving, 1); e.obj.scale.setScalar((e.k === 'boss' ? 1.5 : 1) * (e.flash > 0 ? 1.12 : 1)); },
    animAvatar(a, p, dt, moving) { animDude(a.obj, dt, moving, 1); },
    onDie(m) {
      fx.burst(m.x, 1.2, m.z, 0xff7ab8, 18, 5); fx.text(['rage quit', 'lagging!!', 'reported', 'kyaa~'][(Math.random() * 4) | 0], m.x, 2.2, m.z, '#ff9ad0', 0.5);
      ui.toast(`<b>${m.n || '?'}</b> ︻╦╤─ ${m.k === 'boss' ? 'Head Maid' : 'Gamer Maid'}`);
      if (m.by === net.id) { sfx.kill(); me.kills++; pay(m.k === 'boss' ? 1500 : 300, 'kill'); }
    },
    hostTick,
  });
  const sh = () => coop.shared;

  coop.on('dmg', (m) => {
    if (m.to !== net.id || me.dead > 0 || won) return;
    const soak = Math.min(me.armor, m.d * 0.5); me.armor -= soak;
    me.hp -= m.d - soak; me.lastHurt = 0; sfx.hurt();
    $('vig').style.opacity = 0.7; setTimeout(() => { $('vig').style.opacity = 0; }, 200);
    if (me.hp <= 0) { me.hp = 0; me.dead = 3.5; coop.emit('pdead', { n: ctx.name }); }
  });
  coop.on('pdead', (m) => ui.toast(`Gamer Maid ︻╦╤─ <b>${m.n}</b>`));
  coop.on('eshot', (m) => {
    const e = coop.ents.get(m.id); if (!e) return;
    const a = new THREE.Vector3(e.x, 1.4, e.z);
    const b = new THREE.Vector3(m.x + rand(-0.5, 0.5), 1.2 + rand(-0.4, 0.5), m.z + rand(-0.5, 0.5));
    fx.beam(a, b, 0xff5ad8, 0.07, 0.03);
    if (Math.hypot(e.x - me.x, e.z - me.z) < 40) sfx.eshot();
  });
  coop.on('pshot', (m) => { if (m.f !== net.id) { fx.beam(new THREE.Vector3(...m.a), new THREE.Vector3(...m.b), 0xfff0a0, 0.06, 0.03); sfx.eshot(); } });
  coop.on('nade', (m) => { sfx.boom(); fx.burst(m.x, 0.6, m.z, 0xff8a20, 30, 10, 0.25); fx.ring(m.x, m.z, 6, 0xff8a20, 0.3); if (m.f !== net.id) ui.toast(`<b>${m.n}</b>: Fire in the hole!`); });
  coop.on('lost', () => { sfx.boom(); fx.burst(BOMB.x, 1.5, BOMB.z, 0x7fe8ff, 50, 12, 0.3); ui.banner('🥤 SLURPEE MACHINE DRAINED<small>Brain freeze. The round restarts.</small>', 3000); });
  function los(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return rayBoxes(ax, 1.5, az, dx / d, 0, dz / d, boxes, d) >= d - 0.01;
  }
  function spawnWave(r) {
    const extra = Math.min(4, coop.players().length - 1) * 2;
    for (let i = 0; i < WAVES[r] + extra; i++) {
      const sp = SPAWNS[(Math.random() * SPAWNS.length) | 0];
      coop.spawn('short', sp[0] + rand(-2, 2), sp[1] + rand(-2, 2), 50 + r * 9, { cd: rand(1.5, 3.5), raid: i % 3 === 0 ? 1 : 0 });
    }
    if (r === ROUNDS - 1) coop.spawn('boss', 0, 24, 420, { cd: 2 });
  }
  function hostTick(dt) {
    const s = sh();
    if (s.ph < ROUNDS) {
      if (s.sp !== s.ph) {
        // buy phase before each round
        if (s.bt === undefined || s.bt < 0) s.bt = s.ph === 0 ? 6 : BUY_TIME;
        s.bt -= dt;
        if (s.bt <= 0) { s.sp = s.ph; s.bt = -1; s.mh = 100; spawnWave(s.ph); }
      } else if (coop.count() === 0) { s.ph++; s.mh = 100; }
      else if (s.mh <= 0) { for (const e of [...coop.ents.values()]) { if (e.obj) scene.remove(e.obj); coop.ents.delete(e.id); } s.sp = -1; s.bt = BUY_TIME; s.mh = 100; coop.emit('lost'); }
    }
    for (const e of coop.ents.values()) {
      let t = coop.nearestPlayer(e.x, e.z);
      e.moving = false;
      if (!t) continue;
      // raiders ignore distant players and go for the Slurpee machine
      if (e.raid && t.d > 9) {
        const mx = BOMB.x - e.x, mz = BOMB.z + 1.6 - e.z, md = Math.hypot(mx, mz);
        e.r = Math.atan2(mx, mz);
        if (md > 2.2) {
          const ox = e.x, oz = e.z; let ux = mx / md, uz = mz / md;
          if (e.stuck > 0) { e.stuck -= dt; ux = e.sx; uz = e.sz; }
          e.x += ux * 3.2 * dt; e.z += uz * 3.2 * dt; e.moving = true; collide(e, 0.45, boxes);
          if (!(e.stuck > 0) && Math.hypot(e.x - ox, e.z - oz) < 3.2 * dt * 0.3) { const side = e.id % 2 ? 1 : -1; e.stuck = rand(0.6, 1.4); e.sx = (-mz / md) * side; e.sz = (mx / md) * side; }
        } else sh().mh = Math.max(0, (sh().mh ?? 100) - 2.2 * dt);
        continue;
      }
      const dx = t.x - e.x, dz = t.z - e.z, d = t.d || 0.01;
      const see = los(e.x, e.z, t.x, t.z);
      e.r = Math.atan2(dx, dz);
      const R = sh().ph || 0, speed = e.k === 'boss' ? 2.4 : 3 + R * 0.15;
      const ox = e.x, oz = e.z;
      if (!see || d > 15) {
        let mx = dx / d, mz = dz / d;
        if (e.stuck > 0) { e.stuck -= dt; mx = e.sx; mz = e.sz; }
        e.x += mx * speed * dt; e.z += mz * speed * dt; e.moving = true;
      } else if (d > 5) {
        e.strafe = (e.strafe || 0) + dt;
        const dir = Math.sin(e.strafe * 0.9 + e.id) > 0 ? 1 : -1;
        e.x += (-dz / d) * dir * 1.6 * dt; e.z += (dx / d) * dir * 1.6 * dt; e.moving = true;
      }
      collide(e, 0.45, boxes);
      if (e.moving && !(e.stuck > 0) && Math.hypot(e.x - ox, e.z - oz) < speed * dt * 0.3) {
        const side = Math.random() < 0.5 ? 1 : -1; e.stuck = rand(0.6, 1.4); e.sx = (-dz / d) * side; e.sz = (dx / d) * side;
      }
      e.cd -= dt;
      if (see && d < 34 && e.cd <= 0) {
        e.cd = e.k === 'boss' ? 0.5 : rand(1.3, 2.2) - R * 0.12;
        const hit = Math.random() < clamp(0.4 + R * 0.025 - d * 0.012, 0.12, 0.5);
        coop.emit('eshot', { id: e.id, x: t.x, z: t.z });
        if (hit) coop.emit('dmg', { to: t.id, d: e.k === 'boss' ? 9 : 5 + Math.round(R * 0.5) });
      }
    }
  }

  const dir = new THREE.Vector3();
  function aimTarget() {
    camera.getWorldDirection(dir);
    const ox = me.x, oy = me.y + 1.6, oz = me.z;
    const wallT = rayBoxes(ox, oy, oz, dir.x, dir.y, dir.z, boxes, 120);
    let best = null, bt = wallT, hs = false;
    for (const e of coop.ents.values()) {
      const sc = e.k === 'boss' ? 1.5 : 1;
      const th = raySphere(ox, oy, oz, dir.x, dir.y, dir.z, e.x, 1.68 * sc, e.z, 0.3 * sc);
      const tb = raySphere(ox, oy, oz, dir.x, dir.y, dir.z, e.x, 0.95 * sc, e.z, 0.6 * sc);
      if (th >= 0 && th < bt) { bt = th; best = e; hs = true; }
      else if (tb >= 0 && tb < bt) { bt = tb; best = e; hs = false; }
    }
    return { e: best, t: bt, hs };
  }
  function shoot(tg) {
    const G = GUNS[me.gun];
    me.cd = G.rate; me.ammo--; recoil = 1; sfx.shot(); if (G.scope) { sfx.boom(); me.scoped = false; }
    flash.material.opacity = 1; flash.rotation.z = rand(0, 6);
    const end = new THREE.Vector3(me.x, me.y + 1.6, me.z).addScaledVector(dir, tg.t);
    const muzzle = new THREE.Vector3(0, 0.02, -0.7); gun.localToWorld(muzzle);
    fx.beam(muzzle, end, 0xfff0a0, 0.05, 0.02);
    coop.emit('pshot', { a: [me.x, me.y + 1.3, me.z].map((v) => +v.toFixed(1)), b: end.toArray().map((v) => +v.toFixed(1)) });
    if (tg.e) {
      const d = tg.hs ? G.hs : G.dmg;
      coop.hit(tg.e.id, d, { n: ctx.name });
      fx.text(tg.hs ? `HEADSHOT ${d}` : `${d}`, end.x, end.y + 0.3, end.z, tg.hs ? '#ff5544' : '#fff', 0.35);
      sfx.hit(); $('hitm').style.opacity = 1; setTimeout(() => { $('hitm').style.opacity = 0; }, 90);
    } else fx.burst(end.x, end.y, end.z, 0xc9a66b, 3, 2, 0.06);
    pitchKick = G.kick;
  }
  let pitchKick = 0;

  function update(dt) {
    const s = sh();
    // look + move
    if (input.locked) {
      const l = input.takeLook(), sens = (isTouch ? 0.0026 : 0.0022) * (me.scoped ? 0.3 : 1);
      me.yaw -= l.x * sens; me.pitch = clamp(me.pitch - l.y * sens, -1.45, 1.45);
    }
    $('help').style.display = input.locked ? 'none' : '';
    if (me.dead > 0) {
      me.dead -= dt;
      $('dead').style.display = 'flex'; $('dead').innerHTML = `YOU GOT SHORTED<br>Respawning in ${Math.ceil(me.dead)}…`;
      if (me.dead <= 0) { me.hp = 100; me.x = START.x + rand(-3, 3); me.z = START.z; me.yaw = Math.PI; me.ammo = GUNS[me.gun].mag; $('dead').style.display = 'none'; }
    } else {
      const m = input.move, sp = me.scoped ? 3.2 : me.gun === 'awp' ? 6.2 : 7.2;
      const fxv = -Math.sin(me.yaw), fzv = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
      me.x += (fxv * m.y + rx * m.x) * sp * dt; me.z += (fzv * m.y + rz * m.x) * sp * dt;
      if (input.hit('jump') && me.y <= 0.001) me.vy = 6.2;
      me.vy -= 18 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = Math.max(0, me.vy);
      collide(me, 0.4, boxes, me.y);
      if (Math.hypot(m.x, m.y) > 0.1 && me.y === 0) bobT += dt * 11;
      me.lastHurt += dt; if (me.lastHurt > 4 && me.hp < 100) me.hp = Math.min(100, me.hp + 10 * dt);

      // weapon
      me.cd -= dt;
      const G = GUNS[me.gun];
      if (input.hit('buy')) toggleBuy(!buyOpen);
      if (buyOpen) { for (let i = 0; i < 5; i++) if (input.hit('w' + (i + 1))) buy(i); }
      else { if (input.hit('w1')) equip('ak' in me.owned ? 'ak' : 'awp' in me.owned ? 'awp' : 'usp'); if (input.hit('w2')) equip('usp'); if (input.hit('w3') && 'awp' in me.owned) equip('awp'); }
      if (G.scope && !buyOpen) { if (isTouch) { if (input.hit('scope')) me.scoped = !me.scoped; } else me.scoped = input.down('scope') && me.reload <= 0; } else me.scoped = false;
      if (input.hit('nade') && me.nades > 0 && !buyOpen) {
        me.nades--; camera.getWorldDirection(dir);
        const g = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8501a, roughness: 0.6 })); scene.add(g);
        nadesOut.push({ g, x: me.x, y: me.y + 1.5, z: me.z, vx: dir.x * 17, vy: dir.y * 17 + 5, vz: dir.z * 17, t: 1.7 });
        ui.toast('Fire in the hole!'); sfx.reload();
      }
      if (me.reload > 0) { me.reload -= dt; if (me.reload <= 0) me.ammo = G.mag; }
      else if ((input.hit('reload') && me.ammo < G.mag) || me.ammo <= 0) { me.reload = G.reload; me.scoped = false; sfx.reload(); }
      else if (me.cd <= 0 && !won && !buyOpen) {
        const tg = aimTarget();
        if (G.auto ? input.down('fire') : input.hit('fire') || (isTouch && input.down('fire'))) shoot(tg);
        else if (isTouch && tg.e && !G.scope) shoot(tg);
      }
    }

    // grenades
    for (let i = nadesOut.length - 1; i >= 0; i--) {
      const n = nadesOut[i]; n.t -= dt; n.vy -= 20 * dt;
      const nx = n.x + n.vx * dt, nz = n.z + n.vz * dt, q = { x: nx, z: nz }; collide(q, 0.15, boxes, n.y);
      if (Math.abs(q.x - nx) > 1e-4) n.vx *= -0.4; if (Math.abs(q.z - nz) > 1e-4) n.vz *= -0.4;
      n.x = q.x; n.z = q.z; n.y += n.vy * dt;
      if (n.y < 0.15) { n.y = 0.15; n.vy *= -0.35; n.vx *= 0.6; n.vz *= 0.6; }
      n.g.position.set(n.x, n.y, n.z); n.g.rotation.x += dt * 9;
      if (n.t <= 0) {
        scene.remove(n.g); nadesOut.splice(i, 1);
        coop.emit('nade', { x: +n.x.toFixed(1), z: +n.z.toFixed(1), n: ctx.name });
        for (const e of coop.ents.values()) { const d = Math.hypot(e.x - n.x, e.z - n.z); if (d < 7) { const dm = Math.round(160 * (1 - d / 8)); coop.hit(e.id, dm, { n: ctx.name }); fx.text(`${dm}`, e.x, 2.2, e.z, '#ffb020', 0.4); } }
        if (Math.hypot(me.x - n.x, me.z - n.z) < 4 && me.dead <= 0) { me.hp = Math.max(1, me.hp - 30); sfx.hurt(); }
      }
    }
    // camera + gun
    const fovT = me.scoped ? 18 : 74; if (Math.abs(camera.fov - fovT) > 0.1) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 18); camera.updateProjectionMatrix(); }
    gun.visible = !me.scoped; $('scopeov').style.display = me.scoped ? 'block' : 'none';
    pitchKick *= 0.8; recoil = Math.max(0, recoil - dt * 9);
    camera.position.set(me.x, me.y + 1.6 + Math.sin(bobT) * 0.035 - (me.dead > 0 ? 1.2 : 0), me.z);
    camera.rotation.set(me.pitch + pitchKick, me.yaw, 0);
    gun.position.set(0.17 + Math.cos(bobT * 0.5) * 0.006, -0.17 + Math.sin(bobT) * 0.006 - (me.reload > 0 ? 0.14 : 0), -0.42 + recoil * 0.04);
    gun.rotation.x = recoil * 0.06 - (me.reload > 0 ? 0.6 : 0);
    flash.material.opacity = Math.max(0, flash.material.opacity - dt * 14); flashL.intensity = flash.material.opacity * 30;
    dust(dt, me.x, me.z);

    // shared state → HUD
    Object.assign(coop.me, { x: me.x, y: me.y, z: me.z, r: me.yaw + Math.PI, hp: me.hp });
    coop.update(dt, { n: ctx.name });
    fx.update(dt);
    const buying = s.ph < ROUNDS && s.sp !== s.ph;
    if (s.ph !== lastPh) {
      if (lastPh >= 0 && s.ph > lastPh) { pay(1400 + s.ph * 400, 'round won'); me.hp = Math.min(100, me.hp + 40); if (s.ph < ROUNDS) { ui.banner(`ROUND ${s.ph} SURVIVED<small>Buy time: press ${isTouch ? '$' : 'B'} to gear up. ${s.ph === ROUNDS - 1 ? 'Final round: the Head Maid is coming.' : 'They are getting better at this.'}</small>`, 3200); sfx.quest(); } }
      lastPh = s.ph;
    }
    if (buying !== wasBuying) { wasBuying = buying; if (!buying && s.ph < ROUNDS) { ui.banner(`ROUND ${s.ph + 1} / ${ROUNDS}<small>${['Welcome home, master~', 'They brought friends', 'Tryhards incoming', 'Sweaty lobby', 'HEAD MAID has entered the chat'][s.ph]}</small>`, 2000); sfx.go(); } }
    const mh = Math.ceil(s.mh ?? 100), left = coop.count();
    slbl.material.opacity = mh < 35 ? 0.6 + 0.4 * Math.sin(performance.now() / 90) : 1;
    $('obj').innerHTML = !coop.ready ? 'Syncing with squad…'
      : s.ph >= ROUNDS ? 'Counter-Stags win'
        : buying ? `BUY TIME — Round ${s.ph + 1}/${ROUNDS} in 0:${String(Math.max(0, Math.ceil(s.bt || 0))).padStart(2, '0')}<small>${isTouch ? 'Tap $' : 'Press B'} to buy weapons and armor</small>`
          : `Round ${s.ph + 1}/${ROUNDS} — Maids left: ${left}<small>🥤 Slurpee machine <b style="color:${mh > 60 ? '#7fe8ff' : mh > 30 ? '#ffd54a' : '#f66'}">${mh}%</b> · ${1 + coop.avatars.size} defender${coop.avatars.size ? 's' : ''}</small>`;
    $('hp').textContent = Math.ceil(me.hp);
    $('ammo').textContent = me.reload > 0 ? '--' : me.ammo;
    $('money').textContent = '$' + me.money; $('arm').textContent = Math.ceil(me.armor); $('nades').textContent = me.nades; $('gname').textContent = GUNS[me.gun].name;
    if (s.ph >= ROUNDS && !won) {
      won = true; ui.banner('7-ELEVEN DEFENDED<small>The Slurpees are safe. Counter-Stags win.</small>', 4000); ctx.win();
    }
  }

  return { scene, camera, update, look: { bloom: [0.18, 0.4, 1.05], exposure: 0.7, vignette: 0.8, shadowRange: 42, shadowAhead: 18 }, me, coop, dispose() { coop.dispose(); music(null); } };
}
