import * as THREE from 'three';
import { isTouch } from '../input.js';
import { sfx, music, engine } from '../audio.js';
import { noiseNormal, motes } from '../gfx.js';
import { FX, box, textSprite, emojiSprite, canvasTex, rand, clamp, lerp, angLerp } from '../util.js';

const PTS = [
  [0, 0, 0], [50, 0, 0], [95, -8, 1], [125, -40, 4], [120, -80, 8], [90, -100, 11], [60, -85, 13], [55, -55, 14], [25, -45, 15], [5, -70, 17],
  [10, -105, 18], [-20, -130, 18], [-60, -125, 16], [-80, -95, 13], [-60, -65, 11], [-75, -35, 8], [-105, -20, 5], [-110, 15, 3], [-80, 30, 1], [-40, 10, 0],
];
const HW = 7, LAPS = 3, NEED = 3;
const RIVALS = [
  { n: 'Elon (Cybertruck)', c: 0xb9bec4, v: 28, truck: true },
  { n: 'Tofu Delivery 86', c: 0xffffff, v: 26.5, panda: true },
  { n: 'Linus (dropped it)', c: 0xe8601c, v: 25 },
  { n: 'Colonel Sanders', c: 0xd5121a, v: 23.5 },
  { n: 'MasterChef Judge', c: 0x2a2a2a, v: 22 },
];
const ITEMS = { boba: '🧋', zinger: '🍗', ludicrous: '⚡', shell: '🍖', spill: '🫧', tweet: '📡' };

function makeCar(color, { truck = false, panda = false } = {}) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: truck ? 1 : 0.55, roughness: truck ? 0.28 : 0.3, clearcoat: truck ? 0 : 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1018, metalness: 0.9, roughness: 0.05, clearcoat: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.7 });
  // side profiles (z forward, y up), extruded across the width
  const prof = (pts, w, mat, bevel = 0.07) => {
    const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 1 });
    geo.translate(0, 0, -(w - bevel * 2) / 2); geo.rotateY(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat); g.add(m); return m;
  };
  if (truck) {
    prof([[-2.2, 0.35], [2.2, 0.35], [2.25, 0.85], [0.35, 1.62], [-2.2, 1.0]], 1.95, paint, 0.03);
    prof([[1.75, 1.0], [0.42, 1.55], [-0.9, 1.4], [-0.9, 1.05]], 1.99, glass, 0.01);
    g.add(box(1.8, 0.06, 0.08, 0xffffff, { y: 0.9, z: 2.25, emissive: 0xffffff, glow: 5 }));
    g.add(box(1.8, 0.06, 0.08, 0xff2020, { y: 0.98, z: -2.2, emissive: 0xff2020, glow: 5 }));
  } else {
    prof([[-2.05, 0.38], [2.0, 0.38], [2.1, 0.6], [1.95, 0.82], [0.75, 0.95], [-1.3, 0.98], [-2.1, 0.92]], 1.8, paint);
    prof([[0.85, 0.9], [0.1, 1.36], [-1.0, 1.36], [-1.55, 0.94]], 1.56, glass, 0.05);
    prof([[0.05, 1.33], [-0.98, 1.33], [-1.0, 1.4], [0.02, 1.4]], 1.4, paint, 0.03);
    if (panda) { prof([[-2.07, 0.36], [2.03, 0.36], [2.06, 0.58], [-2.08, 0.58]], 1.86, dark, 0.03); prof([[2.0, 0.6], [1.92, 0.86], [0.8, 0.975], [0.8, 0.6]], 1.6, dark, 0.03); }
    for (const x of [-0.62, 0.62]) g.add(box(0.42, 0.12, 0.08, 0xfff6c0, { x, y: 0.7, z: 2.1, emissive: 0xfff6c0, glow: 5 }));
    g.add(box(1.6, 0.1, 0.08, 0xff2020, { y: 0.78, z: -2.12, emissive: 0xff2020, glow: 5 }));
    const wing = box(1.7, 0.05, 0.32, color, { y: 1.18, z: -1.95, roughness: 0.3, metalness: 0.5 }); g.add(wing, box(0.06, 0.2, 0.2, 0x0c0c0e, { x: -0.6, y: 1.06, z: -1.95 }), box(0.06, 0.2, 0.2, 0x0c0c0e, { x: 0.6, y: 1.06, z: -1.95 }));
  }
  g.add(box(1.5, 0.1, 3.6, 0x050506, { y: 0.3 }));
  g.wheels = [];
  for (const [x, z] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.3], [0.95, -1.3]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 20), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.85 }));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 1, roughness: 0.25 })); w.add(rim);
    w.rotation.z = Math.PI / 2; w.position.set(x, 0.36, z); g.add(w); g.wheels.push(w);
  }
  return g;
}

export function createKart(ctx) {
  const { net, input, ui } = ctx;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1436);
  scene.fog = new THREE.Fog(0x2a1c4a, 60, 260);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 500);
  ctx.gfx.gradEnv(scene, 0x0a0a2a, 0x4a2a6a, 0x100818, { envIntensity: 0.7, visible: false });
  scene.add(new THREE.HemisphereLight(0x9a98ff, 0x403058, 1.0));
  const flies = motes(scene, { count: 200, range: 40, height: 8, color: 0xc8ff9a, size: 0.16, rise: 0.02, drift: 1.2, opacity: 0.8 });
  const moonL = new THREE.DirectionalLight(0xcfd8ff, 1.7); moonL.position.set(-40, 80, 30); scene.add(moonL);
  const fx = new FX(scene);

  // ----- track -----
  const curve = new THREE.CatmullRomCurve3(PTS.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal');
  const N = Math.round(curve.getLength());
  const sp = curve.getSpacedPoints(N); sp.pop();
  const S = sp.map((p, i) => {
    const a = sp[(i + N - 1) % N], b = sp[(i + 1) % N];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    return { x: p.x, y: p.y, z: p.z, tx: tx / l, tz: tz / l, h: Math.atan2(tx, tz), c: 0 };
  });
  for (let i = 0; i < N; i++) {
    const a = S[(i + N - 8) % N], b = S[(i + 8) % N];
    let d = b.h - a.h; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    S[i].c = clamp(Math.abs(d) / 1.1, 0, 1); S[i].cs = d;
  }
  const at = (d) => S[((Math.floor(d) % N) + N) % N];
  // right-hand normal of travel is (-tz, tx) mirrored: lat > 0 means driver's left
  const place = (d, lat) => { const s = at(d); return { x: s.x + s.tz * lat, y: s.y, z: s.z - s.tx * lat, h: s.h }; };

  const terrainY = (x, z) => {
    let sw = 0, sy = 0, md = 1e9;
    for (let i = 0; i < N; i += 3) { const s = S[i], d2 = (s.x - x) ** 2 + (s.z - z) ** 2, w = 1 / (d2 * d2 + 1); sw += w; sy += w * s.y; if (d2 < md) md = d2; }
    const d = Math.sqrt(md);
    return sy / sw - 0.6 + clamp((d - 14) / 30, 0, 1) * 9 * (0.6 + 0.4 * Math.sin(x * 0.07) * Math.cos(z * 0.09));
  };
  const tg = new THREE.PlaneGeometry(520, 460, 104, 92); tg.rotateX(-Math.PI / 2); tg.translate(5, 0, -50);
  const tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setY(i, terrainY(tp.getX(i), tp.getZ(i)));
  tg.computeVertexNormals();
  scene.add(new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ color: 0x24402e })));

  const roadTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#2b2b33'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.01, 0.05)})`; g.fillRect(rand(0, 128), rand(0, 128), 2, 2); }
    g.fillStyle = '#f2c230'; g.fillRect(61, 0, 6, 70);
    g.fillStyle = '#fff'; g.fillRect(4, 0, 4, 128); g.fillRect(120, 0, 4, 128);
  });
  roadTex.wrapT = THREE.RepeatWrapping;
  const railTex = canvasTex(64, 16, (g) => { g.fillStyle = '#eee'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#d5121a'; g.fillRect(0, 0, 32, 16); });
  railTex.wrapS = THREE.RepeatWrapping;
  const ribbon = (fn, mat) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) { const [a, b] = fn(S[i % N]); pos.push(...a, ...b); uv.push(0, i / 8, 1, i / 8); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); scene.add(m); return m;
  };
  ribbon((s) => [[s.x + s.tz * HW, s.y, s.z - s.tx * HW], [s.x - s.tz * HW, s.y, s.z + s.tx * HW]], new THREE.MeshStandardMaterial({ map: roadTex, side: THREE.DoubleSide, roughness: 0.35, metalness: 0.1 }));
  for (const sgn of [1, -1]) {
    const m = ribbon((s) => [[s.x + s.tz * HW * sgn, s.y, s.z - s.tx * HW * sgn], [s.x + s.tz * HW * sgn, s.y + 0.9, s.z - s.tx * HW * sgn]], new THREE.MeshBasicMaterial({ map: railTex, side: THREE.DoubleSide }));
    const uvs = m.geometry.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getY(i) * 2, uvs.getX(i));
    ribbon((s) => [[s.x + s.tz * HW * sgn, s.y, s.z - s.tx * HW * sgn], [s.x + s.tz * (HW + 3) * sgn, s.y - 2.5, s.z - s.tx * (HW + 3) * sgn]], new THREE.MeshLambertMaterial({ color: 0x1c3024, side: THREE.DoubleSide }));
  }
  // scenery
  const trunkM = new THREE.MeshLambertMaterial({ color: 0x3a2a1c }), leafM = new THREE.MeshLambertMaterial({ color: 0x1d5a36 });
  const cone = new THREE.ConeGeometry(2.2, 6, 6), trunk = new THREE.CylinderGeometry(0.35, 0.45, 2, 5);
  for (let i = 0; i < N; i += 7) {
    for (const sgn of [1, -1]) {
      if (Math.random() < 0.3) continue;
      const lat = sgn * rand(HW + 5, HW + 22), p = place(i, lat), y = terrainY(p.x, p.z);
      let near = false; for (let k = 0; k < N; k += 4) if ((S[k].x - p.x) ** 2 + (S[k].z - p.z) ** 2 < (HW + 3) ** 2) { near = true; break; }
      if (near) continue;
      const sc = rand(0.8, 1.6), t = new THREE.Mesh(trunk, trunkM), c = new THREE.Mesh(cone, leafM);
      t.position.set(p.x, y + 1, p.z); c.position.set(p.x, y + 2 + 3 * sc, p.z); c.scale.setScalar(sc); scene.add(t, c);
    }
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfff3c8, fog: false })); moon.position.set(-120, 150, -330); scene.add(moon);
  const starG = new THREE.BufferGeometry(), sv = [];
  for (let i = 0; i < 500; i++) { const a = rand(0, 6.28), e = rand(0.15, 1.4); sv.push(Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400 - 50); }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
  scene.add(new THREE.Points(starG, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, fog: false })));
  const billboard = (d, lat, text, bg, fg = '#fff') => {
    const tex = canvasTex(512, 160, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 512, 160); g.fillStyle = fg; g.font = 'bold 64px Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 84, 490); });
    const p = place(d, lat), m = new THREE.Mesh(new THREE.PlaneGeometry(13, 4), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    m.position.set(p.x, p.y + 5.5, p.z); m.rotation.y = p.h + Math.PI; scene.add(m);
    for (const o of [-5, 5]) { const q = box(0.3, 4, 0.3, 0x444444, { x: p.x + Math.cos(p.h) * o, y: p.y + 2, z: p.z - Math.sin(p.h) * o }); scene.add(q); }
  };
  billboard(N * 0.1, 11, '🍗 KFC · NEXT EXIT', '#d5121a');
  billboard(N * 0.27, -11, 'lttstore.com', '#e8601c');
  billboard(N * 0.42, 11, '🧋 BOBA 500m', '#f3d9b1', '#5a3418');
  billboard(N * 0.6, -11, 'TESLA SUPERCHARGER', '#111', '#e82127');
  billboard(N * 0.76, 11, 'MASTERCHEF PRESSURE TEST', '#fff', '#c1121f');
  billboard(N * 0.9, -11, 'GAMBLE · RUMBLE', '#ffe14a', '#111');
  // start gantry
  {
    const p = place(0, 0), g = new THREE.Group();
    g.add(box(0.6, 7, 0.6, 0x333333, { x: -HW - 0.5, y: 3.5 }), box(0.6, 7, 0.6, 0x333333, { x: HW + 0.5, y: 3.5 }));
    const tex = canvasTex(1024, 128, (c) => { c.fillStyle = '#111'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#ffe14a'; c.font = 'italic bold 84px Impact,sans-serif'; c.textAlign = 'center'; c.fillText("MT BRYAN TOUGE · BUCKS GP", 512, 96, 1000); });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 2, 2), new THREE.MeshBasicMaterial({ map: tex })); s.position.set(0, 6.5, 0.02); const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.02; g.add(s, s2);
    const chk = canvasTex(128, 16, (c) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#fff' : '#111'; c.fillRect(x * 8, y * 8, 8, 8); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 1.6), new THREE.MeshBasicMaterial({ map: chk })); line.rotation.x = -Math.PI / 2; line.position.y = 0.04; g.add(line);
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.h; scene.add(g);
  }
  // boost pads (Superchargers) and item boxes
  const pads = [0.2, 0.55, 0.93].map((f, i) => {
    const d = Math.floor(N * f), lat = [3, -3, 0][i], p = place(d, lat);
    const tex = canvasTex(64, 64, (g) => { g.fillStyle = '#e82127'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.fillText('⚡', 32, 50); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7), new THREE.MeshBasicMaterial({ map: tex })); m.rotation.x = -Math.PI / 2; m.rotation.z = -p.h + Math.PI; m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, p.h, 0);
    m.position.set(p.x, p.y + 0.06, p.z); scene.add(m);
    return { x: p.x, z: p.z };
  });
  const boxes = [];
  const qTex = canvasTex(64, 64, (g) => { g.fillStyle = '#ffb21e'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 58); g.fillStyle = '#fff'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.fillText('?', 32, 48); });
  for (const f of [0.08, 0.3, 0.48, 0.68, 0.84]) for (const lat of [-3.6, 0, 3.6]) {
    const p = place(N * f, lat), m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), new THREE.MeshBasicMaterial({ map: qTex, transparent: true, opacity: 0.9 }));
    m.position.set(p.x, p.y + 1.3, p.z); scene.add(m); boxes.push({ m, x: p.x, z: p.z, off: 0 });
  }

  // ----- racers -----
  const slot = parseInt(net.id, 36) % 3;
  const car = makeCar(0xf4f4f4, { panda: true }); scene.add(car);
  { const hl = new THREE.SpotLight(0xfff0cc, 260, 70, 0.5, 0.6, 1.6); hl.position.set(0, 0.9, 2); hl.target.position.set(0, -0.6, 22); car.add(hl, hl.target); }
  const me = { x: 0, y: 0, z: 0, h: 0, va: 0, v: 0, idx: 0, total: 0, drift: 0, dch: 0, boost: 0, item: null, stock: 0, fin: 0, slip: 0, spin: 0 };
  const ais = RIVALS.map((r, i) => {
    const m = makeCar(r.c, r); const lb = textSprite(r.n, { size: 0.55 }); lb.position.y = 2.4; m.add(lb); scene.add(m);
    return { ...r, m, d: 0, sp: 0, lat: [-3.5, 3.5, 0, -3.5, 3.5][i], ph: i * 1.7, fin: 0, stun: 0 };
  });
  const remotes = new Map();
  const COLORS = [0x3a7bff, 0x2ecc71, 0xf1c40f, 0x9b59b6, 0x1abc9c, 0xff7ab8];
  let ph = 'grid', t0 = 0, lastCount = 9, clock = 0, joinClock = Date.now(), scrape = 0, done = false, placed = 0;

  function reset() {
    const g = place(-6 - slot * 2, [-4.5, 0, 4.5][slot]);
    Object.assign(me, { x: g.x, y: g.y, z: g.z, h: g.h, va: g.h, v: 0, idx: (N - 6 - slot * 2) % N, total: -6 - slot * 2, drift: 0, dch: 0, boost: 0, item: null, stock: 0, fin: 0, slip: 0, spin: 0, cup: 100, rank: 6, lead: 0, blue: 0, gut: 0, draft: 0, gasT: 0, lapSeen: 1 });
    ais.forEach((a, i) => { a.d = -14 - i * 7; a.sp = 0; a.fin = 0; a.stun = 0; });
    for (const h of hazards) scene.remove(h.m); hazards.length = 0; for (const p of shells) scene.remove(p.m); shells.length = 0;
    placeAis(0);
  }
  const hazards = [], shells = [];
  function placeAis(dt) {
    for (const a of ais) {
      const p = place(a.d, a.lat + Math.sin(clock * 0.4 + a.ph) * 1.5), s = at(a.d);
      a.m.position.set(p.x, p.y, p.z); a.m.rotation.y = p.h + (a.stun > 0 ? a.stun * 9 : 0);
      for (const w of a.m.wheels) w.rotation.x += a.sp * dt * 2.5;
      void s;
    }
  }

  ui.hud.className = 'kart';
  ui.hud.innerHTML = `<div class="pos" id="pos"></div><div class="lap" id="lap"></div><div class="spd"><span id="spd">0</span> <small>km/h</small></div>
    <div class="item" id="item"></div><div class="cup" id="cup"></div><div class="kmsg" id="kmsg"></div><canvas id="mm" width="120" height="120" style="position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:${isTouch ? 'auto;top:118px' : '14px'};opacity:.85"></canvas>
    <button class="btn startbtn" id="go">START RACE ▶</button>
    <div class="help" id="khelp" style="position:absolute;left:50%;bottom:10px;transform:translateX(-50%);font:12px system-ui;font-style:normal;opacity:.8;white-space:nowrap">${isTouch ? '' : 'W gas · A/D steer · S brake · SPACE drift (hold in corners, release for turbo) · E use item · hold W just before GO for a rocket start'}</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  input.setButtons([{ id: 'drift', label: 'DRIFT', cls: 'big p1' }, { id: 'item', label: '🧋', cls: 'p2' }, { id: 'brake', label: 'BRAKE', cls: 'p3' }]);
  input.lock(false);
  music('kart');
  const eng = engine();
  ui.banner('GAMBLE RUMBLE KART<small>3 laps of Mt Bryan. Beat 3 of the 5 rivals to unlock the itinerary.</small>', 3500);
  reset();

  const mm = $('mm').getContext('2d');
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (const s of S) { mnx = Math.min(mnx, s.x); mxx = Math.max(mxx, s.x); mnz = Math.min(mnz, s.z); mxz = Math.max(mxz, s.z); }
  const msc = 108 / Math.max(mxx - mnx, mxz - mnz), mp = (x, z) => [6 + (mxx - x) * msc, 6 + (z - mnz) * msc];

  const begin = (delay) => { t0 = performance.now() + delay; ph = 'count'; lastCount = 9; done = false; reset(); $('go').style.display = 'none'; };
  $('go').onclick = () => { if (ph === 'grid' || ph === 'done') net.emit('kstart', { n: ctx.name }); };
  const offs = [
    net.on('kstart', (m) => { if (ph === 'grid' || ph === 'done') { begin(4000); if (m.f !== net.id) ui.toast(`<b>${m.n}</b> started the race`); } }),
    net.on('kfin', (m) => { if (m.f !== net.id) ui.toast(`🏁 <b>${m.n}</b> finished P${m.p}`); }),
  ];

  let kmT = 0;
  function kmsg(t, c) { const el = $('kmsg'); el.textContent = t; el.style.color = c; el.style.opacity = 1; clearTimeout(kmT); kmT = setTimeout(() => { el.style.opacity = 0; }, 1300); }
  function useItem() {
    if (!me.item) return;
    if (me.item === 'ludicrous') { me.boost = 3.2; ui.toast('⚡ LUDICROUS MODE'); sfx.boost(); }
    else if (me.item === 'shell') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd5121a, emissive: 0xff2010, emissiveIntensity: 2 })); scene.add(m);
      shells.push({ m, d: me.total + 3, lat: 0, t: 6 }); sfx.bolt(); ui.toast('🍖 Homing drumstick away!');
    } else if (me.item === 'spill') {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1.6, 16), new THREE.MeshStandardMaterial({ color: 0x3a2010, roughness: 0.1, metalness: 0.3 })); m.rotation.x = -Math.PI / 2;
      const d = me.total - 4, pl = place(d, 0); m.position.set(me.x - Math.sin(me.h) * 4, pl.y + 0.06, me.z - Math.cos(me.h) * 4); scene.add(m);
      const sx = at(d); hazards.push({ m, d, lat: (m.position.x - sx.x) * sx.tz - (m.position.z - sx.z) * sx.tx }); sfx.pickup(); ui.toast('🫧 Boba spill dropped');
    } else if (me.item === 'tweet') {
      for (const a of ais) if (a.d > me.total && !a.fin) a.stun = Math.max(a.stun, 2.6);
      sfx.nova(); ui.banner('📡 ELON TWEETED<small>Everyone ahead of you just crashed</small>', 1600);
    } else { me.boost = Math.max(me.boost, 1.5); sfx.boost(); }
    me.stock--; if (me.stock <= 0) me.item = null;
  }

  function drive(dt) {
    const m = input.move, racing = ph === 'race' && !me.fin;
    const gas = racing && (isTouch ? !input.down('brake') : m.y > 0.1), brake = racing && (input.down('brake') || m.y < -0.1);
    const steer = racing ? clamp(m.x, -1, 1) : 0;
    if (racing && input.hit('item')) useItem();
    if (me.spin > 0) me.spin -= dt;
    if (ph === 'count' && (isTouch ? input.down('drift') : m.y > 0.1) && !me.gasT) me.gasT = performance.now();
    if (ph === 'count' && !(isTouch ? input.down('drift') : m.y > 0.1)) me.gasT = 0;
    const wantDrift = racing && input.down('drift') && me.v > 13;
    if (wantDrift && !me.drift && Math.abs(steer) > 0.2) { me.drift = Math.sign(steer); me.dch = 0; }
    if (me.drift && !wantDrift) {
      if (me.dch > 0.7) { me.boost = Math.max(me.boost, me.dch > 1.8 ? 1.3 : 0.7); sfx.boost(); }
      me.drift = 0; me.dch = 0;
    }
    me.boost = Math.max(0, me.boost - dt);
    const vmax = me.boost > 0 ? 45 : 32;
    if (me.boost > 0) me.v = Math.min(vmax, me.v + 45 * dt);
    else if (gas) me.v += (me.v < vmax ? 15 : -12) * dt;
    else me.v = Math.max(0, me.v - 9 * dt);
    if (brake) me.v = Math.max(0, me.v - 32 * dt);
    if (me.v > vmax) me.v = Math.max(vmax, me.v - 20 * dt);
    let rate = 1.55 * clamp(me.v / 9, 0, 1);
    if (me.drift) { me.dch += dt; rate = 1.35 * (0.75 + 0.85 * Math.max(0, steer * me.drift)); me.h -= me.drift * rate * dt; if (Math.random() < dt * 14) sfx.drift(); } else me.h -= steer * rate * dt;
    me.va = angLerp(me.va, me.h, clamp((me.drift ? 3.2 : 11) * dt, 0, 1));
    me.slip = lerp(me.slip, me.drift ? -me.drift * 0.45 : -steer * 0.06, clamp(6 * dt, 0, 1));
    me.x += Math.sin(me.va) * me.v * dt; me.z += Math.cos(me.va) * me.v * dt;
    // locate on track
    let bi = me.idx, bd = 1e9;
    for (let k = -12; k <= 40; k++) { const i = (me.idx + k + N) % N, s = S[i], d = (s.x - me.x) ** 2 + (s.z - me.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    let dl = bi - me.idx; if (dl < -N / 2) dl += N; if (dl > N / 2) dl -= N;
    me.total += dl; me.idx = bi;
    const s = S[bi]; let lat = (me.x - s.x) * s.tz - (me.z - s.z) * s.tx;
    const lim = HW - 1.15;
    if (Math.abs(lat) > lim) {
      const over = Math.abs(lat) - lim, sg = Math.sign(lat);
      me.x -= s.tz * over * sg; me.z += s.tx * over * sg; lat = lim * sg;
      me.v *= 1 - clamp(1.3 * dt, 0, 1); me.h = angLerp(me.h, s.h, clamp(2.5 * dt, 0, 1)); me.va = angLerp(me.va, s.h, clamp(5 * dt, 0, 1));
      scrape -= dt; if (scrape <= 0 && me.v > 8) { scrape = 0.25; me.cup = Math.max(0, me.cup - 5); me.gut = 0; sfx.crash(); fx.burst(me.x, me.y + 0.5, me.z, 0xffc040, 5, 4, 0.08); }
    }
    me.y = lerp(me.y, s.y, clamp(12 * dt, 0, 1));
    if (racing) {
      // Initial D gutter run: hug the inside edge of a hairpin without touching the rail
      const inside = Math.sign(s.cs || 0) * lat;
      if (s.c > 0.45 && inside > lim - 1.6 && inside < lim - 0.05 && me.v > 14) { me.gut += dt; if (me.gut > 0.8) { me.gut = -3; me.boost = Math.max(me.boost, 1); sfx.boost(); kmsg('GUTTER RUN!', '#7fd4ff'); } } else if (me.gut > 0) me.gut = 0; else me.gut = Math.min(0, me.gut + dt);
      // slipstream
      let tow = false;
      for (const a of ais) { const gap = a.d - me.total; if (gap > 3 && gap < 15 && Math.abs(a.lat + Math.sin(clock * 0.4 + a.ph) * 1.5 - lat) < 2.2) tow = true; }
      me.draft = tow && me.v > 20 ? me.draft + dt : 0;
      if (me.draft > 1.6) { me.draft = -2; me.boost = Math.max(me.boost, 0.9); sfx.boost(); kmsg('SLIPSTREAM', '#c8ff9a'); }
      // my boba spills catch rivals; a spill I drive over spins me
      for (let i = hazards.length - 1; i >= 0; i--) {
        const h = hazards[i]; let used = false;
        for (const a of ais) if (Math.abs(a.d - h.d) < 1.5 && a.stun <= 0 && Math.abs(a.lat + Math.sin(clock * 0.4 + a.ph) * 1.5 - h.lat) < 2.6) { a.stun = 2; used = true; ui.toast(`🫧 <b>${a.n}</b> slipped on your boba`); }
        if (used) { scene.remove(h.m); hazards.splice(i, 1); }
      }
      // blue shell: leading for too long paints a target on you
      me.lead = me.rank === 1 ? me.lead + dt : 0;
      if (me.lead > 14 && !me.blue && Math.random() < dt * 0.12) { me.blue = 2.6; ui.banner('⚠️ BLUE ZINGER INCOMING<small>Boost to dodge it!</small>', 2200); sfx.beep(); }
      if (me.blue > 0) {
        me.blue -= dt; if (Math.random() < dt * 6) sfx.beep();
        if (me.blue <= 0) {
          me.blue = 0; me.lead = 0; fx.burst(me.x, me.y + 1, me.z, 0x3a8cff, 40, 12, 0.3); sfx.boom();
          if (me.boost > 0.2) kmsg('DODGED!', '#ffe14a'); else { me.v *= 0.2; me.spin = 1.1; me.drift = 0; me.cup = Math.max(0, me.cup - 25); kmsg('BLUE ZINGER\'D', '#6ab0ff'); }
        }
      }
      const lapNow = Math.floor(me.total / N) + 1;
      if (lapNow > me.lapSeen && lapNow <= LAPS) { me.lapSeen = lapNow; if (lapNow === LAPS) { ui.banner('FINAL LAP<small>Eurobeat intensifies 🎶</small>', 2000); sfx.go(); } else kmsg(`LAP ${lapNow}`, '#fff'); }
    }
    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i]; sh.t -= dt; sh.d += 55 * dt;
      let tg = null; for (const a of ais) if (!a.fin && a.d > me.total && (!tg || a.d < tg.d)) tg = a;
      const tl = tg ? tg.lat + Math.sin(clock * 0.4 + tg.ph) * 1.5 : 0; sh.lat = lerp(sh.lat, tl, clamp(4 * dt, 0, 1));
      const pp = place(sh.d, sh.lat); sh.m.position.set(pp.x, pp.y + 0.6, pp.z);
      if (tg && sh.d >= tg.d - 1) { tg.stun = 2.4; fx.burst(pp.x, pp.y + 1, pp.z, 0xff4020, 26, 9, 0.22); sfx.crash(); ui.toast(`🍖 You drumsticked <b>${tg.n}</b>`); sh.t = 0; }
      if (sh.t <= 0) { scene.remove(sh.m); shells.splice(i, 1); }
    }
    if (racing) {
      for (const p of pads) if ((p.x - me.x) ** 2 + (p.z - me.z) ** 2 < 12 && me.boost < 0.9) { me.boost = 1.1; sfx.boost(); }
      for (const b of boxes) if (b.off <= 0 && (b.x - me.x) ** 2 + (b.z - me.z) ** 2 < 6.5) {
        b.off = 4; sfx.pickup();
        if (!me.item) {
          // Mario Kart item odds: the further back you are, the better the item
          const r = Math.random(), back = me.rank >= 5, front = me.rank <= 2;
          me.item = front ? (r < 0.45 ? 'spill' : r < 0.8 ? 'boba' : 'shell') : back ? (r < 0.35 ? 'ludicrous' : r < 0.6 ? 'tweet' : r < 0.85 ? 'zinger' : 'shell') : (r < 0.35 ? 'shell' : r < 0.6 ? 'zinger' : r < 0.8 ? 'boba' : r < 0.9 ? 'spill' : 'ludicrous');
          me.stock = me.item === 'zinger' ? 3 : 1;
        }
      }
    }
    if (me.drift && Math.random() < dt * 30) fx.burst(me.x - Math.sin(me.h) * 1.6, me.y + 0.2, me.z - Math.cos(me.h) * 1.6, me.dch > 1.8 ? 0xff7a1a : me.dch > 0.7 ? 0x4ab8ff : 0xdddddd, 2, 2, 0.07);
    if (me.boost > 0 && Math.random() < dt * 40) fx.burst(me.x - Math.sin(me.h) * 2.2, me.y + 0.5, me.z - Math.cos(me.h) * 2.2, 0xffa030, 2, 3, 0.09);
    car.position.set(me.x, me.y, me.z); car.rotation.y = me.h + me.slip + (me.spin > 0 ? me.spin * 11.4 : 0);
    for (const w of car.wheels) w.rotation.x += me.v * dt * 2.5;
    eng.set(me.v * 1.3 + (me.boost > 0 ? 14 : 0));
  }

  function update(dt) {
    clock += dt;
    const now = performance.now();
    // adopt a race a mate already started
    if (ph === 'grid') for (const p of net.peersIn('kart')) if (p.kp === 'go' && p.el > -4000 && p.el < 12000) { begin(-p.el); break; }
    if (ph === 'count') {
      const left = Math.ceil((t0 - now) / 1000);
      if (left !== lastCount) { lastCount = left; if (left > 0 && left <= 3) { ui.banner(`${left}`, 800); sfx.count(); } if (left <= 0) {
        ui.banner('GO!<small>Hold drift through the hairpins</small>', 1200); sfx.go(); ph = 'race';
        const held = me.gasT ? now - me.gasT : 0;
        if (held > 150 && held < 1300) { me.boost = 1.6; sfx.boost(); kmsg('ROCKET START!', '#ffb020'); } else if (held >= 1300) { me.v = 0; me.spin = 0.8; kmsg('ENGINE STALLED — too early', '#f66'); }
      } }
    }
    if (ph === 'race' || ph === 'done') {
      for (const a of ais) {
        if (a.stun > 0) a.stun -= dt;
        // rubber-banding keeps the pack close, Mario Kart style
        const band = clamp(1 + (me.total - a.d) / 500, 0.9, 1.12);
        const tv = a.d >= LAPS * N ? 8 : a.stun > 0 ? 4 : a.v * band * (1 - 0.3 * at(a.d + 10).c);
        a.sp = lerp(a.sp, tv, clamp((a.stun > 0 ? 5 : 1.2) * dt, 0, 1)); a.d += a.sp * dt;
        if (!a.fin && a.d >= LAPS * N) a.fin = now;
      }
    }
    placeAis(dt);
    drive(dt);
    for (const b of boxes) { b.m.rotation.y += dt * 2; b.m.rotation.x += dt; if (b.off > 0) { b.off -= dt; } b.m.visible = b.off <= 0; }

    // finish
    if (ph === 'race' && !me.fin && me.total >= LAPS * N) {
      me.fin = now; ph = 'done';
      const aiAhead = ais.filter((a) => a.fin).length;
      placed = aiAhead + 1 + net.peersIn('kart').filter((p) => p.fin).length;
      net.emit('kfin', { n: ctx.name, p: placed });
      if (aiAhead <= RIVALS.length - NEED) {
        done = true; ui.banner(`🏁 P${placed} — TOUGE KING<small>${me.cup >= 70 ? 'Tofu delivered without spilling a drop.' : 'Eurobeat intensifies.'} Itinerary unlocked.</small>`, 4000); ctx.win();
      } else {
        ui.banner(`🏁 P${placed}<small>Beat at least ${NEED} rivals to unlock the itinerary. Go again!</small>`, 4000);
        $('go').textContent = 'RACE AGAIN ▶'; $('go').style.display = '';
      }
    }

    // remote racers
    const seen = new Set();
    let ci = 0;
    for (const p of net.peersIn('kart')) {
      seen.add(p.f); if (!p.p) continue;
      let r = remotes.get(p.f);
      if (!r) {
        r = { m: makeCar(COLORS[parseInt(p.f, 36) % COLORS.length]), x: p.p[0], y: p.p[1], z: p.p[2], h: p.r || 0 };
        const lb = textSprite(p.n || '?', { size: 0.6, color: '#ffe14a' }); lb.position.y = 2.5; r.m.add(lb); scene.add(r.m); remotes.set(p.f, r);
      }
      const k = clamp(10 * dt, 0, 1);
      r.x = lerp(r.x, p.p[0], k); r.y = lerp(r.y, p.p[1], k); r.z = lerp(r.z, p.p[2], k); r.h = angLerp(r.h, p.r || 0, k);
      r.m.position.set(r.x, r.y, r.z); r.m.rotation.y = r.h; ci++;
    }
    for (const [id, r] of remotes) if (!seen.has(id)) { scene.remove(r.m); remotes.delete(id); }

    // camera
    const fwdx = Math.sin(me.h), fwdz = Math.cos(me.h), back = 7.5 + me.v * 0.04;
    const tgt = new THREE.Vector3(me.x - fwdx * back, me.y + 3.4, me.z - fwdz * back);
    camera.position.lerp(tgt, clamp(7 * dt, 0, 1));
    if (camera.position.distanceToSquared(tgt) > 900) camera.position.copy(tgt);
    camera.lookAt(me.x + fwdx * 5, me.y + 1.2, me.z + fwdz * 5);
    const fov = 70 + me.v * 0.35 + (me.boost > 0 ? 8 : 0); camera.fov = lerp(camera.fov, fov, clamp(4 * dt, 0, 1)); camera.updateProjectionMatrix();
    fx.update(dt, camera);
    flies(dt, camera.position.x, camera.position.z);

    // HUD
    const peers = net.peersIn('kart');
    let rank = 1; for (const a of ais) if (a.d > me.total) rank++; for (const p of peers) if ((p.pr || 0) > me.total) rank++;
    if (me.fin) rank = placed;
    me.rank = rank;
    $('cup').innerHTML = ph === 'grid' ? '' : `🥤 Tofu-run water cup <b style="color:${me.cup > 60 ? '#7fd4ff' : me.cup > 30 ? '#ffd54a' : '#f66'}">${Math.round(me.cup)}%</b>`;
    const tot = 1 + ais.length + peers.length;
    $('pos').innerHTML = ph === 'grid' ? '' : `${rank}<small>/${tot}</small>`;
    $('lap').textContent = ph === 'grid' ? `On the grid: ${peers.length + 1} driver${peers.length ? 's' : ''}` : `LAP ${clamp(Math.floor(me.total / N) + 1, 1, LAPS)}/${LAPS}`;
    $('spd').textContent = Math.round(me.v * 5.2);
    $('item').textContent = me.item ? ITEMS[me.item] + (me.stock > 1 ? '×' + me.stock : '') : '';
    $('item').style.fontSize = me.stock > 1 ? '22px' : '';
    mm.clearRect(0, 0, 120, 120); mm.strokeStyle = '#fff'; mm.lineWidth = 3; mm.beginPath();
    for (let i = 0; i <= N; i += 6) { const [x, y] = mp(S[i % N].x, S[i % N].z); if (i) mm.lineTo(x, y); else mm.moveTo(x, y); } mm.stroke();
    const dot = (x, z, c, r) => { const [a, b] = mp(x, z); mm.fillStyle = c; mm.beginPath(); mm.arc(a, b, r, 0, 7); mm.fill(); };
    for (const a of ais) dot(a.m.position.x, a.m.position.z, '#ff5a4a', 3);
    for (const r of remotes.values()) dot(r.x, r.z, '#4ab8ff', 3.5);
    dot(me.x, me.z, '#ffe14a', 4.5);

    const r2 = (v) => Math.round(v * 100) / 100;
    if (!done) net.state = { ...net.state, st: 'kart', n: ctx.name, j: joinClock, p: [r2(me.x), r2(me.y), r2(me.z)], r: r2(me.h + me.slip), pr: Math.round(me.total), fin: me.fin ? 1 : 0, kp: ph === 'count' || (ph === 'race') ? 'go' : ph, el: Math.round(now - t0) };
  }

  return { scene, camera, update, me, lapLen: N, look: { bloom: [0.4, 0.55, 0.95], exposure: 1.15, vignette: 1.0, sat: 1.25, shadowRange: 60 }, dispose() { offs.forEach((f) => f()); eng.stop(); music(null); } };
}
