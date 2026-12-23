import * as THREE from 'three';
import { Coop } from '../coop.js';
import { isTouch } from '../input.js';
import { sfx, music } from '../audio.js';
import { poster, billboard, solarArray, bucket, hotpot, tennisCourt, appleBin, skySerpent } from '../props.js';
import { makeViewmodel } from '../guns.js';
import { makeRagdoll } from '../ragdoll.js';
import { animeChar, animAnime, lodAnime, maidDress } from '../anime.js';
import { noiseNormal, canvasNormal, motes, glowTex } from '../gfx.js';
import { FX, hdr, box, wall, makeDude, animDude, textSprite, canvasTex, collide, rayBoxes, raySphere, rand, clamp } from '../util.js';

const WAVES = [5, 7, 9, 11, 12], ROUNDS = 5, BUY_TIME = 12;
// maid roles: index is synced as e.st
const TYPES = [
  { tag: 'GAMER MAID', hp: 1, sp: 1, sc: 1, model: 'maid_a', hair: [0xff7ab8, 0xc89bff, 0xff9a6a], pay: 300 },
  { tag: 'SPEEDRUNNER', hp: 0.6, sp: 1.75, sc: 0.88, model: 'girl_c', hair: [0xfff0a0, 0xffb040], pay: 250 },
  { tag: 'AWP QUEEN', hp: 0.8, sp: 0.8, sc: 1.08, model: 'maid_b', hair: [0x7ad8ff, 0x5a8cff], pay: 450 },
  { tag: 'POCKET HEALER', hp: 0.9, sp: 1, sc: 0.95, model: 'girl_c', hair: [0x9affc8, 0x6affa0], pay: 450 },
  { tag: 'WHALE DONATOR', hp: 3.2, sp: 0.62, sc: 1.3, model: 'maid_b', hair: [0xff4a4a, 0xd03a8a], pay: 600 },
];
const LINES = {
  idle: [
    ['uwu', 'nya~', 'gg ez', 'Sub to my Twitch!', 'Touch grass, nerd', 'Chat, is this real?', 'Smash that follow, senpai~', 'Use code MAID for 10% off', 'No simps in chat pls', 'Clip that! Clip it!', 'Lag!! Not my fault!', 'My Discord mods will hear about this', 'Thanks for the 5 gifted subs~', 'First time chatter? uwu', 'One sec chat, my Slurpee', 'This lobby is so sweaty', 'I only play with RGB on', 'Bath water restock Friday!', 'POGGERS', 'Is that a controller player? lol', 'My cat walked on my keyboard', 'Skill issue tbh'],
    ['WR pace! WR pace!', 'Speeeedrun!', 'Any% Slurpee glitchless', 'Frame perfect, baby~', 'Zoomies!!', 'Too slow, boomer', 'I skipped the tutorial', 'Bhop bhop bhop~'],
    ['360 no-scope incoming~', 'Hold still, senpai', 'One tap. Always one tap.', 'Chat, watch this flick', 'Camping is a strategy', 'I see your hitbox, cutie', 'Peek me. I dare you.'],
    ['Heals! Who needs heals?!', 'Pocketing my duo uwu', 'I main support, obviously', 'Stand in the green!', 'No heals for toxic players', 'Mercy main btw', 'Rez is on cooldown, sorry~'],
    ['I bought every skin', 'Daddy\'s credit card says hi', 'Pay to win and proud', 'Tier 3 sub energy', 'Do you even battle pass?', 'I donated $500 to be here', 'Whale coming through~'],
  ],
  hit: ['Get rekt!', 'Ez clap', 'Sit down, noob', 'Uninstall pls', 'Cry about it~', 'L + ratio', 'Diff.', 'That\'s going in the montage', 'Report me, I dare you'],
  hurt: ['Ow! Stream sniper!', 'Hacker!! Reported!', 'Hey! Not the face cam!', 'Rude!!', 'Chat, ban him!', 'My K/D!!', 'You hit a girl?!'],
  die: ['UwU~', 'Onii-chan~!', 'Onii-chan, no~!', 'U-uwu...', 'Kyaa~!', 'Yamete, onii-chan~!', 'B-baka!', 'Nyaa~...', 'Senpai noticed me...', 'OwO?!'],
  frag: ['UwU~ get rekt, onii-chan', 'Ara ara~', 'Nya nya~ too slow', 'GG EZ', 'Clipped and uploaded~', 'Thanks for the content!', 'Get good, senpai', 'Back to the lobby, nerd', 'Chat: L L L L'],
  boss: ['I am the Head Maid. Bow.', 'Welcome home, MASTER.', 'Banned from my server!', 'I have 2 million followers', 'The Slurpees are MINE', 'Mods, get him!'],
};
const pick = (a) => a[(Math.random() * a.length) | 0];
const HAIR = [0xff7ab8, 0x7ad8ff, 0xc89bff, 0xfff0a0, 0x9affc8, 0xff9a6a];
const SPAWNS = [[-24, 24], [24, 24], [-26, 8], [26, 8], [0, 26], [-12, 26], [12, 26]];
const BOMB = { x: 0, z: -21.5 };
const START = { x: 0, z: -15 };
// Counter-Strike economy: start with a pistol, earn cash per kill and per round, buy up.
const GUNS = {
  usp: { name: 'USP-S "SECRET RECIPE"', dmg: 30, hs: 75, rate: 0.17, mag: 12, auto: false, reload: 1.7, kick: 0.02, len: 0.5 },
  ak: { name: 'AK-4.7 "NOT A FLAMETHROWER"', cost: 2700, dmg: 24, hs: 60, rate: 0.1, mag: 30, auto: true, reload: 2.2, kick: 0.012, len: 1 },
  aug: { name: 'AUG "BOBA BULLPUP"', cost: 3300, dmg: 20, hs: 52, rate: 0.082, mag: 30, auto: true, reload: 2.1, kick: 0.008, len: 0.9 },
  awp: { name: 'AWP "LUDICROUS LORE"', cost: 4750, dmg: 240, hs: 480, rate: 1.25, mag: 5, auto: false, reload: 2.8, kick: 0.07, len: 1.3, scope: true },
};
const SHOP = [
  { id: 'ak', label: 'AK-4.7', cost: 2700 }, { id: 'aug', label: 'AUG bullpup', cost: 3300 }, { id: 'awp', label: 'AWP (right-click scope)', cost: 4750 },
  { id: 'kevlar', label: 'Kevlar + Helmet', cost: 650 }, { id: 'nade', label: 'HE Zinger grenade', cost: 300 },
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

  // world dressing: Bryan's favourite things
  const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  [['glee', -18, 29.94, Math.PI], ['house', 18, 29.94, Math.PI], ['wagyu', -9, -29.94, 0], ['solar', 9, -29.94, 0]].forEach(([id, x, z, ry]) => put(poster(id, 7), x, 4.2, z, ry));
  [['chef', -29.94, -4, Math.PI / 2], ['sophia', -29.94, 20, Math.PI / 2], ['apple', 29.94, -6, -Math.PI / 2], ['big', 29.94, -20, -Math.PI / 2], ['tennis', 29.94, 6, -Math.PI / 2]].forEach(([id, x, z, ry]) => put(poster(id, 7), x, 4.2, z, ry));
  put(poster('kfc', 4), -11, 2.6, 3.03, 0); put(poster('hotpot', 4), 11, 2.6, 0.97, Math.PI); put(poster('boba', 3.6), -23.97, 1.8, -20, Math.PI / 2);
  put(billboard('kfc', 10, 9), -40, 0, -18, Math.PI / 2); put(billboard('hotpot', 10, 9), 40, 0, 14, -Math.PI / 2); put(billboard('glee', 10, 9), 6, 0, 40, Math.PI); put(billboard('sophia', 9, 9), -24, 0, 40, Math.PI);
  const serpent = skySerpent(); scene.add(serpent.obj);
  put(bucket(7), 44, 18, -30); put(bucket(1.2), -25, 3, -19); put(bucket(1), 3, 0, -22.6);
  put(solarArray(8, 2), 0, 5.5, -29); put(solarArray(4, 1), -11, 4.5, 1.6); put(solarArray(4, 1), 11, 4.5, 1.6); put(solarArray(2, 2), 0, 3.2, -7);
  put(tennisCourt(8, 15), 22, 0, -3, 0); put(hotpot(), -24, 0, -14); put(hotpot(), -21, 0, -24.5); boxes.push({ x0: -25.1, x1: -22.9, z0: -15.1, z1: -12.9, h: 1 }, { x0: -22.1, x1: -19.9, z0: -25.6, z1: -23.4, h: 1 });
  put(appleBin(), 8, 0, -23.6); put(appleBin(), -27, 0, 27, 2.2); boxes.push({ x0: 7.5, x1: 8.5, z0: -24.1, z1: -23.1, h: 1.2 });

  // ----- viewmodel -----
  const vm = makeViewmodel(), gun = vm.root; camera.add(gun);
  vm.onEvent = (n) => { if (n === 'magin') pitchKick += 0.012; sfx[n]?.(); };

  // ----- HUD -----
  ui.hud.className = 'cs';
  ui.hud.innerHTML = `<div class="obj" id="obj"></div><div class="cross"></div><div class="hitm" id="hitm"></div>
    <div class="bl"><div class="money" id="money">$800</div>✚ <span id="hp">100</span> <span class="arm">⛨ <span id="arm">0</span></span><small>HEALTH · ARMOR</small></div><div class="br"><span id="ammo">12</span> / ∞ <span class="arm">💣<span id="nades">0</span></span><small id="gname"></small></div>
    <div class="scopeov" id="scopeov"></div><div class="buy" id="buy"></div>
    <div class="prompt" id="prompt"></div><div class="bar" id="bar"><i></i></div><div class="vig" id="vig"></div>
    <button class="aa" id="aa"></button><div class="dead" id="dead"></div><div class="help" id="help">Click to lock mouse · WASD move · Click shoot · R reload · Space jump · B buy menu · 1 rifles · 2 pistol · G grenade</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  let aimAssist = localStorage.getItem('bq_aa') !== '0';
  { const b = $('aa'), draw = () => { b.textContent = `AUTO-FIRE ${aimAssist ? 'ON' : 'OFF'}`; b.classList.toggle('off', !aimAssist); };
    if (!isTouch) b.remove(); else { draw(); b.onclick = () => { aimAssist = !aimAssist; localStorage.setItem('bq_aa', aimAssist ? '1' : '0'); draw(); ui.toast(aimAssist ? 'Auto-fire on: shoots when your crosshair is on a maid' : 'Auto-fire off: use the Fire button'); }; } }
  input.setButtons([{ id: 'fire', label: '🔫', sub: 'Fire', cls: 'big' }, { id: 'jump', label: '⤒', sub: 'Jump' }, { id: 'swap', label: '⇄', sub: 'Swap', tone: 'util' }, { id: 'scope', label: '◎', sub: 'Scope' }, { id: 'nade', label: '💣', sub: 'Nade', tone: 'util' }, { id: 'buy', label: '$', sub: 'Buy', tone: 'util' }]);
  input.lock(true);
  music('fps');
  ui.banner('WAIFU-STRIKE<small>The gamer maids want the Slurpee machine. Hold the 7-Eleven for 5 rounds.</small>', 3500);

  // ----- state -----
  const me = { x: START.x + rand(-3, 3), y: 0, z: START.z, vy: 0, yaw: Math.PI, pitch: 0, hp: 100, ammo: 12, cd: 0, money: 800, armor: 0, nades: 0, gun: 'usp', owned: { usp: 12 }, kills: 0, scoped: false, reload: 0, dead: 0, lastHurt: 0, defuse: 0 };
  let wasBuying = true, won = false, lastPh = -1, recoil = 0, bobT = 0, beepT = 0, buyOpen = false;
  const nadesOut = [];
  const pay = (n, why) => { me.money = Math.min(16000, me.money + n); fx2(`+$${n}${why ? ' ' + why : ''}`); };
  const fx2 = (t) => { const m = $('money'); m.dataset.pop = t; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); };
  function equip(id) {
    if (!(id in me.owned) || me.gun === id) return;
    me.owned[me.gun] = me.ammo; me.gun = id; me.ammo = me.owned[id]; me.reload = 0; me.cd = 0.35; me.scoped = false; sfx.reload();
    vm.equip(id);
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
  function toggleBuy(on) { buyOpen = on; input.showButtons(!on, ['buy']); if (!isTouch) { if (on) document.exitPointerLock?.(); else input.lock(true); } $('buy').style.display = on ? 'block' : 'none'; if (on) drawBuy(); }

  const BLOB_G = new THREE.CircleGeometry(0.55, 16), BLOB_M = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false });
  const esc = (e) => (e.k === 'boss' ? 1.5 : (TYPES[e.st] || TYPES[0]).sc);
  let talkT = 2, voiceT = 0;
  function say(e, line, color = '#ffc0e0') {
    if (!e || e.sayT > 0) return; e.sayT = 2.2;
    const sp = textSprite('“' + line + '”', { size: 0.42, color, font: 'bold 40px system-ui,sans-serif', wide: 2 }); sp.position.set(e.x, 2.3 * esc(e) + 0.75, e.z);
    fx.add(sp, 2.2, (o, k, dt) => { o.position.set(e.x, o.position.y + dt * 0.2, e.z); o.material.opacity = Math.min(1, k * 4); });
    const now = performance.now();
    if (window.speechSynthesis && now > voiceT && Math.hypot(e.x - me.x, e.z - me.z) < 18 && !speechSynthesis.speaking) {
      voiceT = now + 7000;
      const u = new SpeechSynthesisUtterance(line.replace(/~|uwu|owo/g, '')); u.pitch = 1.9; u.rate = 1.15; u.volume = 0.5; speechSynthesis.speak(u);
    }
  }
  const ragdolls = [];
  const coop = new Coop(ctx, 'fps', scene, {
    makeEnemy(e) {
      const boss = e.k === 'boss', T = TYPES[e.st] || TYPES[0], hc = boss ? 0xf4f4ff : T.hair[e.id % T.hair.length];
      const g = makeDude({ shirt: 0x16161e, pants: 0xfafafa, hair: hc, skin: 0xffdcc8, scale: 1 });
      const kb = box(0.12, 0.5, 0.16, 0x222230, { y: -0.6, z: 0.18 }); kb.add(box(0.13, 0.4, 0.04, 0xff3ad8, { z: 0.09, emissive: 0xff3ad8, glow: 1.5 })); g.userData.armR.add(kb); // RGB blaster
      const t = textSprite(boss ? 'HEAD MAID' : T.tag, { size: boss ? 0.42 : 0.26, color: boss ? '#ff6ab0' : '#' + new THREE.Color(hc).getHexString() }); t.position.y = 2.4;
      const out = animeChar({ model: boss ? 'maid_b' : T.model, height: 1.86, fallback: g, dress: maidDress(hc), merge: true, shadow: !isTouch, tint: { Tops: [0x2c2c36, 0x3a2030, 0x1c2c4c, 0x1e3a2c, 0x4a1420][e.st || 0], Hair: new THREE.Color(hc).multiplyScalar(2.2) } });
      if (isTouch) { const b = new THREE.Mesh(BLOB_G, BLOB_M); b.rotation.x = -Math.PI / 2; b.position.y = 0.03; b.userData.noShadow = 1; out.add(b); }
      out.add(t);
      return out;
    },
    makeAvatar(p) {
      const fb = makeDude({ shirt: 0x2b5fb8, pants: 0x23304a, hat: 0x1c2c4c });
      const kb = box(0.1, 0.42, 0.14, 0x20242c, { y: -0.6, z: 0.18 }); fb.userData.armR.add(kb);
      const g = animeChar({ model: 'guy_a', height: 1.8, fallback: fb, shadow: !isTouch, tint: { Tops: 0x4a7ad8, Bottoms: 0x2a3550, Hair: 0x4a3a34 },
        dress: (rig) => { if (!rig.handR) return; const sg = rig.handR.position.x < 0 ? -1 : 1, gun = box(0.34, 0.07, 0.05, 0x20242c, { x: sg * 0.14, y: 0.03 }); gun.add(box(0.05, 0.1, 0.04, 0x20242c, { x: -sg * 0.08, y: -0.07 })); rig.handR.add(gun); } });
      const t = textSprite(p.n || '?', { size: 0.42, color: '#8fd0ff' }); t.position.y = 2.45; g.add(t);
      return g;
    },
    animEnemy(e, dt) { lodAnime(e.obj, Math.hypot(e.x - me.x, e.z - me.z) > (me.scoped ? 60 : 14)); e.aimT = Math.max(0, (e.aimT || 0) - dt); if (!animAnime(e.obj, dt, { moving: e.moving, aim: e.aimT > 0 || !e.moving ? 1 : 0.35 })) animDude(e.obj.userData.fallback, dt, e.moving, 1); e.obj.scale.setScalar(esc(e) * (e.flash > 0 ? 1.12 : 1)); if (e.sayT > 0) e.sayT -= dt; if (e.flash > 0.2 && Math.random() < 0.02) say(e, pick(LINES.hurt)); },
    animAvatar(a, p, dt, moving) { if (!animAnime(a.obj, dt, { moving, aim: 1 })) animDude(a.obj.userData.fallback, dt, moving, 1); },
    onDie(m, obj) {
      let kept = false;
      if (obj?.userData.rig) {
        const dx = m.x - me.x, dz = m.z - me.z, l = Math.hypot(dx, dz) || 1, mine = m.by === net.id, vx = mine ? dx / l * 5 : rand(-3, 3), vz = mine ? dz / l * 5 : rand(-3, 3);
        if (ragdolls.length >= (isTouch ? 3 : 6)) ragdolls.shift().remove();
        ragdolls.push(makeRagdoll(scene, { x: m.x, z: m.z, r: obj.rotation.y, vx, vz, vy: 4, scale: obj.scale.x, body: obj, lift: 0.24 })); kept = true;
      }
      fx.burst(m.x, 1.2, m.z, 0xff7ab8, 18, 5); if (m.k === 'boss') sfx.deathCry(1, true); else sfx.deathCry(clamp(1.2 - Math.hypot(m.x - me.x, m.z - me.z) / 60, 0.35, 1)); fx.text('💗', m.x + rand(-0.5, 0.5), 1.6, m.z + rand(-0.5, 0.5), '#ff7ab8', 0.5); fx.text(pick(LINES.die), m.x, 2.3, m.z, '#ff9ad0', 0.75);
      ui.toast(`<b>${m.n || '?'}</b> ︻╦╤─ ${m.k === 'boss' ? 'Head Maid' : (TYPES[m.st] || TYPES[0]).tag.toLowerCase()}`);
      if (m.by === net.id) { const now = performance.now(); me.streak = now - (me.streakT || 0) < 4500 ? (me.streak || 1) + 1 : 1; me.streakT = now; if (me.streak >= 2) { const c = ['DOUBLE KILL', 'TRIPLE KILL', 'ULTRA KILL', 'RAMPAGE', 'BIG BRYAN ENERGY'][Math.min(4, me.streak - 2)]; ui.toast(`<b style="color:#ffe14a">${c}</b> · +$${me.streak * 100}`); pay(me.streak * 100, c.toLowerCase()); if (me.streak >= 3) sfx.go?.(); }
      sfx.kill(); mark(2); me.kills++; pay(m.k === 'boss' ? 1500 : (TYPES[m.st] || TYPES[0]).pay, 'kill'); }
      return kept;
    },
    hostTick,
    adopt: (e) => { if (e.k === 'boss') { e.sum = Math.max(coop.shared.bp?.[0] === e.id ? coop.shared.bp[1] : 0, e.hp < e.mhp * 0.33 ? 2 : e.hp < e.mhp * 0.66 ? 1 : 0); e.bt = 4; } e.cd = rand(1, 2.5); e.flank ??= e.id % 2 ? 1 : -1; e.raid ??= 0; e.wind = 0; e.stuck = 0; },
  });
  const sh = () => coop.shared;
  sfx.deathCry(0); // preload the death clip

  coop.on('dmg', (m) => {
    if (m.to !== net.id || me.dead > 0 || me.inv > 0 || won) return;
    const soak = Math.min(me.armor, m.d * 0.5); me.armor -= soak;
    me.hp -= m.d - soak; me.lastHurt = 0; sfx.hurt(); ui.shake(Math.min(10, 3 + m.d * 0.25));
    { const v = $('vig'); v.style.opacity = 0.7; setTimeout(() => { v.style.opacity = 0; }, 200); }
    if (me.hp <= 0) { me.hp = 0; me.dead = 3.5; sfx.deathCry(1, true); coop.emit('pdead', { n: ctx.name }); say(coop.ents.get(m.by), pick(LINES.frag), '#ff6a8a'); }
    else if (Math.random() < 0.35) say(coop.ents.get(m.by), pick(LINES.hit), '#ff9ad0');
  });
  coop.on('pdead', (m) => ui.toast(`Gamer Maid ︻╦╤─ <b>${m.n}</b>`));
  coop.on('eshot', (m) => {
    const e = coop.ents.get(m.id); if (!e) return;
    e.aimT = 0.7;
    const a = new THREE.Vector3(e.x, 1.4, e.z);
    const b = new THREE.Vector3(m.x + rand(-0.5, 0.5), 1.2 + rand(-0.4, 0.5), m.z + rand(-0.5, 0.5));
    a.y *= esc(e);
    fx.beam(a, b, [0xff5ad8, 0xffd040, 0x40c8ff, 0x60ff90, 0xff4040][e.st] || 0xff5ad8, e.st === 2 ? 0.25 : 0.07, e.st === 2 ? 0.07 : 0.03);
    if (Math.hypot(e.x - me.x, e.z - me.z) < 40) { sfx.eshot(); if (e.st === 2) sfx.boom(); }
  });
  // sniper wind-up: a laser that tracks its target before the shot
  coop.on('elaser', (m) => {
    const e = coop.ents.get(m.id); if (!e) return;
    e.aimT = 1.2; const tgt = m.to === net.id ? null : coop.avatars.get(m.to);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const ln = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: hdr(0xff2020, 3), transparent: true }));
    ln.frustumCulled = false;
    fx.add(ln, 1, (o, k) => { const p = geo.attributes.position; p.setXYZ(0, e.x, 1.5 * esc(e), e.z); if (tgt) p.setXYZ(1, tgt.x, tgt.y + 1.2, tgt.z); else p.setXYZ(1, me.x, me.y + 1.3, me.z); p.needsUpdate = true; o.material.opacity = 0.35 + 0.65 * (1 - k); });
    if (m.to === net.id) say(e, pick(LINES.idle[2]), '#7ad8ff');
  });
  coop.on('eheal', (m) => {
    const a = coop.ents.get(m.id), b = coop.ents.get(m.to); if (!a || !b) return;
    fx.beam(new THREE.Vector3(a.x, 1.3, a.z), new THREE.Vector3(b.x, 1.2, b.z), 0x60ff90, 0.3, 0.05); fx.text('+heal', b.x, 2.3, b.z, '#7dff9a', 0.32);
    a.aimT = 0.5;
  });
  coop.on('pshot', (m) => { if (m.f !== net.id) { fx.beam(new THREE.Vector3(...m.a), new THREE.Vector3(...m.b), 0xfff0a0, 0.06, 0.03); sfx.eshot(); } });
  coop.on('nade', (m) => { sfx.boom(); fx.burst(m.x, 0.6, m.z, 0xff8a20, 30, 10, 0.25); fx.ring(m.x, m.z, 6, 0xff8a20, 0.3); if (m.f !== net.id) ui.toast(`<b>${m.n}</b>: Fire in the hole!`); });
  const readySet = new Set(); let lastT = 0;
  const readyUp = () => { const q = sh(); if (coop.ready && q.ph < ROUNDS && q.sp !== q.ph && !readySet.has(net.id)) { coop.emit('rdy', { n: ctx.name }); sfx.go?.(); } };
  coop.on('rdy', (m) => { readySet.add(m.f); if (m.f !== net.id) ui.toast(`<b>${m.n}</b> is ready`); });
  const onKey = (e) => { if (e.code === 'Enter') readyUp(); }; addEventListener('keydown', onKey); $('obj').addEventListener('pointerdown', (e) => { if (e.target.id === 'rdy') readyUp(); });
  coop.on('lost', () => { sfx.boom(); fx.burst(BOMB.x, 1.5, BOMB.z, 0x7fe8ff, 50, 12, 0.3); ui.banner('🥤 SLURPEE MACHINE DRAINED<small>Brain freeze. The round restarts.</small>', 3000); });
  function los(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return rayBoxes(ax, 1.5, az, dx / d, 0, dz / d, boxes, d) >= d - 0.01;
  }
  function spawnWave(r) {
    const extra = Math.min(4, coop.players().length - 1) * 2;
    for (let i = 0; i < WAVES[r] + extra; i++) {
      const sp = SPAWNS[(Math.random() * SPAWNS.length) | 0];
      // round 1 is plain maids with a speedrunner; each later round adds a new role to the mix
      const mix = [[0, 0, 0, 0, 1], [0, 0, 1, 0, 1, 2, 0], [0, 1, 2, 0, 3, 0, 1, 0, 2], [0, 4, 1, 2, 3, 0, 1, 0, 2, 0, 4], [0, 4, 1, 2, 3, 0, 1, 2, 4, 0, 3, 1]][r], st = mix[i % mix.length], T = TYPES[st];
      coop.spawn('short', sp[0] + rand(-2, 2), sp[1] + rand(-2, 2), Math.round((50 + r * 9) * T.hp), { st, cd: rand(1.5, 3.5), raid: st === 0 && i % 2 === 0 ? 1 : 0, flank: Math.random() < 0.5 ? 1 : -1 });
    }
    if (r === ROUNDS - 1) coop.spawn('boss', 0, 24, 1300 + 500 * Math.min(4, coop.players().length - 1), { cd: 2, bt: 5, sum: 0 });
  }
  const go = (e, ux, uz, v, dt) => { if (e.stuck > 0) { e.stuck -= dt; ux = e.sx; uz = e.sz; } e.x += ux * v * dt; e.z += uz * v * dt; e.moving = true; };
  const fire = (e, t, dmg) => { coop.emit('eshot', { id: e.id, x: t.x, z: t.z }); if (dmg) coop.emit('dmg', { to: t.id, d: dmg, by: e.id }); };
  // Role behaviours. Returns true when the role handled this tick.
  function roleTick(e, t, dt, d, dx, dz, see, speed, R) {
    const ux = dx / d, uz = dz / d; e.cd -= dt;
    if (e.st === 1) {
      // speedrunner: sprints in a zig-zag and sprays from point-blank
      const zig = Math.sin((e.zt = (e.zt || 0) + dt * 5) + e.id) * 0.9;
      if (d > 3.2 || !see) go(e, ux - uz * zig, uz + ux * zig, speed * 0.75, dt); else go(e, -uz * e.flank, ux * e.flank, speed * 0.5, dt);
      if (see && d < 9 && e.cd <= 0) { e.cd = 0.42; fire(e, t, Math.random() < 0.45 ? 3 + Math.round(R * 0.4) : 0); }
    } else if (e.st === 2) {
      // AWP queen: keeps her distance, paints you with a laser for a second, then one heavy shot
      if (e.wind > 0) {
        e.wind -= dt;
        if (e.wind <= 0) { e.cd = rand(2.6, 3.6); fire(e, t, see && Math.random() < 0.7 ? 24 + R * 2 : 0); }
      } else {
        if (!see || d > 30) go(e, ux, uz, speed, dt); else if (d < 13) go(e, -ux, -uz, speed, dt); else if (e.cd > 1) go(e, -uz * e.flank, ux * e.flank, speed * 0.4, dt);
        if (see && d < 44 && e.cd <= 0) { e.wind = 1; coop.emit('elaser', { id: e.id, to: t.id }); }
      }
    } else if (e.st === 3) {
      // healer: hangs behind the most hurt maid and tops her up
      let pal = null, worst = 0.999;
      for (const o of coop.ents.values()) if (o !== e && o.hp < o.mhp) { const k = o.hp / o.mhp; if (k < worst && Math.hypot(o.x - e.x, o.z - e.z) < 30) { worst = k; pal = o; } }
      if (pal) {
        const px = pal.x - e.x, pz = pal.z - e.z, pd = Math.hypot(px, pz) || 0.01;
        if (pd > 6) go(e, px / pd, pz / pd, speed * 1.15, dt);
        e.hT = (e.hT || 0) - dt;
        if (pd < 9 && e.hT <= 0) { e.hT = 0.8; pal.hp = Math.min(pal.mhp, pal.hp + 9 + R); coop.emit('eheal', { id: e.id, to: pal.id }); }
      } else if (!see || d > 16) go(e, ux, uz, speed, dt); else if (d < 9) go(e, -ux, -uz, speed * 0.8, dt);
      if (see && d < 26 && e.cd <= 0) { e.cd = rand(1.8, 2.6); fire(e, t, Math.random() < 0.3 ? 4 : 0); }
    } else {
      // whale: walks straight at you soaking bullets, then unloads a close-range burst
      if (!see || d > 7) go(e, ux, uz, speed, dt);
      if (see && d < 16 && e.cd <= 0) { e.burst = (e.burst || 0) + 1; e.cd = e.burst % 4 ? 0.13 : 2.2; fire(e, t, Math.random() < clamp(0.75 - d * 0.04, 0.15, 0.7) ? 4 + Math.round(R * 0.5) : 0); }
    }
    return true;
  }
  // compass to the nearest straggler, so the last maid is never a hunt
  let bpSeen = '', markT = 0, markK = 0, btnKey = '';
  // hit marker: white on a hit, larger on a headshot, red and largest on a kill
  const mark = (k) => { const h = $('hitm'); if (!h) return; const nw = performance.now(); if (k < 2 && nw < markK) return; if (k === 2) markK = nw + 220; h.style.opacity = 1; h.style.transform = `scale(${[1, 1.35, 1.8][k]})`; h.style.setProperty('--hc', k === 2 ? '#ff2a2a' : '#fff'); h.style.filter = k === 2 ? 'drop-shadow(0 0 3px #f00)' : ''; clearTimeout(markT); markT = setTimeout(() => { h.style.opacity = 0; }, k === 2 ? 220 : 100); };
  const hunt = () => {
    if (coop.ents.size > 3) return '';
    let b = null, bd = 1e9;
    for (const e of coop.ents.values()) { const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < bd) { bd = d; b = e; } }
    if (!b) return '';
    const rel = Math.atan2(b.x - me.x, b.z - me.z) - Math.atan2(-Math.sin(me.yaw), -Math.cos(me.yaw));
    return ` <span style="display:inline-block;color:#ff4a8a;transform:rotate(${(-rel).toFixed(2)}rad)">⬆</span> ${Math.round(bd)}m`;
  };
  function hostTick(dt) {
    const s = sh();
    if (s.ph < ROUNDS) {
      if (s.sp !== s.ph) {
        // buy phase before each round
        if (s.bt === undefined || s.bt < 0) s.bt = s.ph === 0 ? 6 : BUY_TIME;
        s.bt -= dt;
        if (s.bt > 1 && coop.players().every((p) => readySet.has(p.id))) s.bt = 1;
        if (s.bt <= 0) { readySet.clear(); s.sp = s.ph; s.bt = -1; s.mh = 100; spawnWave(s.ph); }
      } else if (coop.count() === 0) { s.ph++; s.mh = 100; }
      else if (s.mh <= 0) { for (const e of [...coop.ents.values()]) { if (e.obj) { scene.remove(e.obj); e.obj.userData.dispose?.(); } coop.ents.delete(e.id); } s.sp = -1; s.bt = BUY_TIME; s.mh = 100; coop.emit('lost'); }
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
      const R = sh().ph || 0, T = TYPES[e.st] || TYPES[0], speed = e.k === 'boss' ? (e.sum === 2 ? 3.8 : 2.6) : (3 + R * 0.15) * T.sp;
      const ox = e.x, oz = e.z;
      if (e.k === 'boss') {
        // Head Maid: calls her mods at 66% and 33%, then goes live and enrages
        const stg = e.hp < e.mhp * 0.33 ? 2 : e.hp < e.mhp * 0.66 ? 1 : 0;
        if (stg > (e.sum || 0)) {
          e.sum = stg; sh().bp = [e.id, stg];
          for (let i = 0; i < 3 + stg; i++) coop.spawn('short', e.x + rand(-3, 3), e.z + rand(-3, 3), Math.round(86 * TYPES[i % 2 ? 1 : 3].hp), { st: i % 2 ? 1 : 3, cd: rand(1, 2), raid: 0, flank: i % 2 ? 1 : -1 });
        }
        // ban hammer: a one-second laser warning, then a heavy shot unless you break line of sight
        if (e.wind > 0) {
          e.wind -= dt;
          if (e.wind <= 0) { e.bt = e.sum === 2 ? 3.2 : 5.5; fire(e, t, los(e.x, e.z, t.x, t.z) ? 34 : 0); }
          continue;
        }
        e.bt = (e.bt ?? 5) - dt;
        if (e.bt <= 0 && see && d < 44) { e.wind = 1; coop.emit('elaser', { id: e.id, to: t.id }); continue; }
      }
      if (e.k !== 'boss' && e.st && roleTick(e, t, dt, d, dx, dz, see, speed, R)) {
        collide(e, 0.45, boxes);
        if (e.moving && !(e.stuck > 0) && Math.hypot(e.x - ox, e.z - oz) < speed * dt * 0.3) { const side = Math.random() < 0.5 ? 1 : -1; e.stuck = rand(0.6, 1.4); e.sx = (-dz / d) * side; e.sz = (dx / d) * side; }
        continue;
      }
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
        e.cd = e.k === 'boss' ? (e.sum === 2 ? 0.32 : 0.5) : rand(1.3, 2.2) - R * 0.12;
        const hit = Math.random() < clamp(0.4 + R * 0.025 - d * 0.012, 0.12, 0.5);
        coop.emit('eshot', { id: e.id, x: t.x, z: t.z });
        if (hit) coop.emit('dmg', { to: t.id, d: e.k === 'boss' ? 9 : 5 + Math.round(R * 0.5), by: e.id });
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
      const sc = esc(e);
      const th = raySphere(ox, oy, oz, dir.x, dir.y, dir.z, e.x, 1.68 * sc, e.z, 0.3 * sc);
      const tb = raySphere(ox, oy, oz, dir.x, dir.y, dir.z, e.x, 0.95 * sc, e.z, 0.6 * sc);
      if (th >= 0 && th < bt) { bt = th; best = e; hs = true; }
      else if (tb >= 0 && tb < bt) { bt = tb; best = e; hs = false; }
    }
    return { e: best, t: bt, hs };
  }
  function shoot(tg) {
    const G = GUNS[me.gun];
    me.cd = G.rate; me.ammo--; recoil = 1; sfx.shot(me.gun); if (G.scope) me.scoped = false;
    vm.fire();
    const end = new THREE.Vector3(me.x, me.y + 1.6, me.z).addScaledVector(dir, tg.t);
    const muzzle = vm.muzzle();
    fx.beam(muzzle, end, 0xfff0a0, 0.05, 0.02);
    coop.emit('pshot', { a: [me.x, me.y + 1.3, me.z].map((v) => +v.toFixed(1)), b: end.toArray().map((v) => +v.toFixed(1)) });
    if (tg.e) {
      const d = tg.hs ? G.hs : G.dmg;
      coop.hit(tg.e.id, d, { n: ctx.name });
      fx.text(tg.hs ? `HEADSHOT ${d}` : `${d}`, end.x, end.y + 0.3, end.z, tg.hs ? '#ff5544' : '#fff', 0.35);
      sfx.hit(); mark(tg.hs ? 1 : 0);
    } else fx.burst(end.x, end.y, end.z, 0xc9a66b, 3, 2, 0.06);
    pitchKick = G.kick;
  }
  let pitchKick = 0;

  function update(dt) {
    serpent.update(dt);
    talkT -= dt;
    if (talkT <= 0) {
      talkT = rand(1.6, 3.2);
      const near = [...coop.ents.values()].filter((e) => Math.hypot(e.x - me.x, e.z - me.z) < 32);
      if (near.length) { const e = pick(near); say(e, e.k === 'boss' ? pick(LINES.boss) : pick(Math.random() < 0.5 ? LINES.idle[0] : LINES.idle[e.st || 0])); }
    }
    const s = sh();
    // look + move
    if (input.locked) {
      const l = input.takeLook(), sens = (isTouch ? 0.0026 : 0.0022) * (me.scoped ? 0.3 : 1);
      me.yaw -= l.x * sens; me.pitch = clamp(me.pitch - l.y * sens, -1.45, 1.45);
    }
    $('help').style.display = input.locked ? 'none' : '';
    if (me.inv > 0) me.inv -= dt;
    if (me.dead > 0) {
      me.dead -= dt;
      $('dead').style.display = 'flex'; $('dead').innerHTML = `UwU~ YOU DIED, ONII-CHAN<br>Respawning in ${Math.ceil(me.dead)}…`;
      if (me.dead <= 0) { me.hp = 100; me.x = START.x + rand(-3, 3); me.z = START.z; me.yaw = Math.PI; me.ammo = GUNS[me.gun].mag; me.inv = 2; ui.toast('🛡️ Spawn shield: 2 seconds'); $('dead').style.display = 'none'; }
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
      else { if (input.hit('swap')) { const o = ['usp', 'ak', 'aug', 'awp'].filter((k) => k in me.owned); equip(o[(o.indexOf(me.gun) + 1) % o.length]); }
        if (input.hit('w1')) { const o = ['ak', 'aug', 'awp'].filter((k) => k in me.owned); if (o.length) equip(o[(o.indexOf(me.gun) + 1) % o.length]); } if (input.hit('w2')) equip('usp'); if (input.hit('w3') && 'awp' in me.owned) equip('awp'); }
      if (G.scope && !buyOpen) { if (isTouch) { if (input.hit('scope')) me.scoped = !me.scoped; } else me.scoped = input.down('scope') && me.reload <= 0; } else me.scoped = false;
      if (input.hit('nade') && me.nades > 0 && !buyOpen) {
        me.nades--; camera.getWorldDirection(dir);
        const g = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8501a, roughness: 0.6 })); scene.add(g);
        nadesOut.push({ g, x: me.x, y: me.y + 1.5, z: me.z, vx: dir.x * 17, vy: dir.y * 17 + 5, vz: dir.z * 17, t: 1.7 });
        ui.toast('Fire in the hole!'); sfx.reload();
      }
      if (me.reload > 0) { me.reload -= dt; if (me.reload <= 0) me.ammo = G.mag; }
      else if ((input.hit('reload') && me.ammo < G.mag) || me.ammo <= 0 || (isTouch && me.ammo < G.mag && me.cd < -2.5)) { me.reload = G.reload; me.scoped = false; }
      else if (me.cd <= 0 && !won && !buyOpen) {
        const tg = aimTarget();
        if (G.auto ? input.down('fire') : input.hit('fire') || (isTouch && input.down('fire'))) shoot(tg);
        else if (isTouch && aimAssist && tg.e && !G.scope) shoot(tg);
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
    gun.position.set(Math.min(0.17, 0.19 * camera.aspect) + Math.cos(bobT * 0.5) * 0.006, -0.17 + Math.sin(bobT) * 0.006, -0.42 + recoil * 0.04);
    gun.rotation.x = recoil * 0.06; vm.update(dt, me.reload > 0 ? 1 - me.reload / GUNS[me.gun].reload : -1);
    dust(dt, me.x, me.z);

    // shared state → HUD
    Object.assign(coop.me, { x: me.x, y: me.y, z: me.z, r: me.yaw + Math.PI, hp: me.hp });
    coop.update(dt, { n: ctx.name });
    fx.update(dt);
    for (let i = ragdolls.length - 1; i >= 0; i--) if (!ragdolls[i].update(dt)) ragdolls.splice(i, 1);
    const buying = s.ph < ROUNDS && s.sp !== s.ph;
    if (s.ph !== lastPh) {
      if (lastPh >= 0 && s.ph > lastPh) { pay(1400 + s.ph * 400, 'round won'); me.hp = Math.min(100, me.hp + 40); if (s.ph < ROUNDS) { ui.banner(`ROUND ${s.ph} SURVIVED<small>Buy time: press ${isTouch ? '$' : 'B'} to gear up. ${s.ph === ROUNDS - 1 ? 'Final round: the Head Maid is coming.' : 'They are getting better at this.'}</small>`, 3200); sfx.quest(); } }
      lastPh = s.ph;
    }
    if (buying !== wasBuying) { wasBuying = buying; if (!buying && s.ph < ROUNDS) { ui.banner(`ROUND ${s.ph + 1} / ${ROUNDS}<small>${['Welcome home, master~', 'They brought friends', 'Tryhards incoming', 'Sweaty lobby', 'HEAD MAID has entered the chat'][s.ph]}</small>`, 2000); sfx.go(); } }
    const mh = Math.ceil(s.mh ?? 100), left = coop.count();
    if (!buying && readySet.size) readySet.clear();
    if (!buying && left > 0 && left <= 2 && (lastT += dt) > 1.2) { lastT = 0; for (const e of coop.ents.values()) { fx.beam(new THREE.Vector3(e.x, 0, e.z), new THREE.Vector3(e.x, 40, e.z), 0xff4a8a, 1.1, 0.12); } }
    slbl.material.opacity = mh < 35 ? 0.6 + 0.4 * Math.sin(performance.now() / 90) : 1;
    let bossBar = '';
    for (const e of coop.ents.values()) if (e.k === 'boss') bossBar = `<div style="margin:5px auto 0;width:min(300px,70vw);height:9px;border:1px solid #fff8;border-radius:5px;overflow:hidden;background:#0008"><i style="display:block;height:100%;width:${Math.max(0, (e.hp / e.mhp) * 100).toFixed(0)}%;background:linear-gradient(90deg,#ff4a8a,#ffe14a)"></i></div><small>👑 HEAD MAID</small>`;
    if (s.bp && bpSeen !== s.bp.join(':')) {
      bpSeen = s.bp.join(':');
      if (coop.ents.has(s.bp[0])) { ui.banner(s.bp[1] === 2 ? '🔴 THE HEAD MAID IS LIVE<small>Enraged: faster, and the ban hammer comes quicker. Finish her!</small>' : '👑 THE HEAD MAID CALLED HER MODS<small>Break line of sight when her laser locks on.</small>', 2400); sfx.boom(); ui.shake(8); }
    }
    $('obj').innerHTML = !coop.ready ? 'Syncing with squad…'
      : s.ph >= ROUNDS ? 'The boys win'
        : buying ? `BUY TIME — Round ${s.ph + 1}/${ROUNDS} in 0:${String(Math.max(0, Math.ceil(s.bt || 0))).padStart(2, '0')}<small>${isTouch ? 'Tap $' : 'Press B'} to buy weapons and armor · ${readySet.has(net.id) ? 'READY ✔ waiting for squad' : isTouch ? '<b id="rdy" style="pointer-events:auto;color:#7dff9a;padding:6px 10px;border:1px solid #7dff9a;border-radius:6px;display:inline-block;margin-top:4px">TAP WHEN READY ▶</b>' : '<b style="color:#7dff9a">ENTER</b> when ready'}</small>`
          : `Round ${s.ph + 1}/${ROUNDS} — Maids left: ${left}${hunt()}${bossBar}<small>🥤 Slurpee machine <b style="color:${mh > 60 ? '#7fe8ff' : mh > 30 ? '#ffd54a' : '#f66'}">${mh}%</b> · ${1 + coop.avatars.size} defender${coop.avatars.size ? 's' : ''}</small>`;
    $('hp').textContent = Math.ceil(me.hp);
    $('ammo').textContent = me.reload > 0 ? '--' : me.ammo;
    if (isTouch) { const bs = ['fire', 'jump']; if (Object.keys(me.owned).length > 1) bs.push('swap'); if (GUNS[me.gun].scope) bs.push('scope'); if (me.nades > 0) bs.push('nade'); if (buying || buyOpen) bs.push('buy'); const k = bs.join(); if (k !== btnKey) { btnKey = k; input.onlyButtons(bs); } }
    $('money').textContent = '$' + me.money; $('arm').textContent = Math.ceil(me.armor); $('nades').textContent = me.nades; $('gname').textContent = GUNS[me.gun].name;
    if (s.ph >= ROUNDS && !won) {
      won = true; ui.banner('7-ELEVEN DEFENDED<small>The Slurpees are safe. The boys win.</small>', 4000); ctx.win();
    }
  }

  return { scene, camera, update, look: { bloom: [0.18, 0.4, 1.05], exposure: 0.7, vignette: 0.8, shadowRange: 42, shadowAhead: 18, batch: [serpent.obj, slurp, site] }, me, coop, vm, dispose() { removeEventListener('keydown', onKey); coop.dispose(); music(null); } };
}
