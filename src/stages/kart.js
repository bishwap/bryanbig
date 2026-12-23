import { billboard as adBoard, solarArray, bucket } from '../props.js';
import * as THREE from 'three';
import { isTouch } from '../input.js';
import { sfx, music, engine } from '../audio.js';
import { noiseNormal, motes } from '../gfx.js';
import { FX, box, textSprite, emojiSprite, canvasTex, rand, clamp, lerp, angLerp } from '../util.js';

const HW = 7;
// Mount Dick: a run-up between two boulders, a spiral up the shaft, finish on the tip.
const SHAFT_R = 38, RIM_R = 41, RIM_Y = 114, DOME_H = 40, TURNS = 5, SPIRAL_TOP = 118;
const domeY = (r) => RIM_Y + DOME_H * Math.sqrt(Math.max(0, 1 - (r / RIM_R) ** 2));
const PTS = (() => {
  const pts = [[0, 250, 0], [0, 226, 0], [-34, 206, 0], [-36, 184, 0], [30, 170, 0], [34, 148, 0], [-20, 130, 0], [0, 108, 0], [0, 84, 0]];
  const end = TURNS * 2 * Math.PI;
  for (let th = 0; th <= end; th += 0.15) {
    const r = 53.5 + 7.5 * Math.sin(th * 5.5) * Math.min(1, th / 2) * Math.min(1, (end - th) / 1.5) + 12 * Math.max(0, 1 - th), k = th / end; // chicanes all the way up
    pts.push([r * Math.sin(th), r * Math.cos(th), SPIRAL_TOP * k * k * (3 - 2 * k) * 0.5 + SPIRAL_TOP * k * 0.5]);
  }
  for (let u = 0.04; u <= 1.0001; u += 0.04) {
    const th = end + u * 3 * Math.PI, r = 53.5 - 47.5 * u ** 1.5;
    const y = Math.max(SPIRAL_TOP, r - HW >= RIM_R ? 0 : domeY(Math.max(0, r - HW)) + 0.4);
    pts.push([r * Math.sin(th), r * Math.cos(th), y]);
  }
  return pts;
})();
const NEED = 3, START = 46, INTRO = 6500;
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const RIVALS = [
  { n: 'Elon (Cybertruck)', c: 0xb9bec4, v: 28, kind: 'ct' },
  { n: 'Tofu Delivery 86', c: 0xffffff, v: 26.5, panda: true },
  { n: 'Linus (dropped it)', c: 0xe8601c, v: 25 },
  { n: 'Colonel Sanders', c: 0xd5121a, v: 23.5 },
  { n: 'MasterChef Judge', c: 0x2a2a2a, v: 22 },
];
const ITEMS = { boba: '🧋', zinger: '🍗', ludicrous: '⚡', shell: '🍖', spill: '🫧', tweet: '📡' };

export const TESLAS = {
  m3: { name: 'Model 3', color: 0xc8102e, vmax: 32, acc: 15, turn: 1.55, perk: 'Balanced all-rounder' },
  my: { name: 'Model Y', color: 0x2a5bd7, vmax: 31, acc: 14.5, turn: 1.5, perk: 'Big boot: every item has +1 use', stock: 1 },
  ms: { name: 'Model S Plaid', color: 0xf2f2f2, vmax: 35.5, acc: 18, turn: 1.38, perk: 'Fastest in a straight line, heavy in corners' },
  ct: { name: 'Cybertruck', color: 0xb9bec4, vmax: 30.5, acc: 14, turn: 1.4, perk: 'Bulletproof: rail hits barely slow you', tank: true },
  rd: { name: 'Roadster', color: 0xff5a1f, vmax: 33.5, acc: 21, turn: 1.8, perk: 'Twitchy rocket: spills the cup twice as fast', fragile: true },
};
const SHAPES = {
  std: { body: [[-2.05, 0.38], [2.0, 0.38], [2.1, 0.6], [1.95, 0.82], [0.75, 0.95], [-1.3, 0.98], [-2.1, 0.92]], glass: [[0.85, 0.9], [0.1, 1.36], [-1.0, 1.36], [-1.55, 0.94]], roof: [[0.05, 1.33], [-0.98, 1.33], [-1.0, 1.4], [0.02, 1.4]], w: 1.8 },
  m3: { body: [[-2.05, 0.38], [2.0, 0.38], [2.12, 0.58], [1.95, 0.8], [0.8, 0.94], [-1.45, 1.0], [-2.1, 0.94]], glass: [[0.9, 0.9], [0.05, 1.38], [-0.85, 1.38], [-1.75, 0.97]], roof: [[0.0, 1.35], [-0.83, 1.35], [-0.86, 1.41], [-0.03, 1.41]], w: 1.82 },
  my: { body: [[-2.1, 0.42], [2.05, 0.42], [2.15, 0.66], [1.98, 0.92], [0.85, 1.06], [-1.6, 1.12], [-2.15, 1.04]], glass: [[0.95, 1.0], [0.15, 1.58], [-1.2, 1.56], [-1.95, 1.08]], roof: [[0.1, 1.55], [-1.18, 1.53], [-1.2, 1.6], [0.08, 1.62]], w: 1.9 },
  ms: { body: [[-2.3, 0.36], [2.25, 0.36], [2.38, 0.54], [2.2, 0.76], [0.9, 0.88], [-1.6, 0.94], [-2.35, 0.86]], glass: [[0.95, 0.84], [0.15, 1.27], [-0.8, 1.27], [-2.0, 0.9]], roof: [[0.1, 1.24], [-0.78, 1.24], [-0.8, 1.3], [0.08, 1.3]], w: 1.9 },
  rd: { body: [[-1.95, 0.32], [1.95, 0.32], [2.1, 0.46], [1.85, 0.66], [0.55, 0.8], [-1.1, 0.9], [-2.0, 0.84]], glass: [[0.6, 0.77], [-0.05, 1.12], [-0.7, 1.12], [-1.35, 0.87]], roof: [[-0.1, 1.09], [-0.68, 1.09], [-0.7, 1.14], [-0.12, 1.14]], w: 1.86 },
};

function makeCar(color, { kind = null, panda = false } = {}) {
  const truck = kind === 'ct', sh0 = SHAPES[kind] || SHAPES.std;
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
    const fz = sh0.body[2][0], rz = sh0.body[sh0.body.length - 1][0], hy = sh0.body[3][1] - 0.12;
    prof(sh0.body, sh0.w, paint);
    prof(sh0.glass, sh0.w - 0.24, glass, 0.05);
    prof(sh0.roof, sh0.w - 0.4, kind ? glass : paint, 0.03);
    if (panda) { prof([[-2.07, 0.36], [2.03, 0.36], [2.06, 0.58], [-2.08, 0.58]], 1.86, dark, 0.03); prof([[2.0, 0.6], [1.92, 0.86], [0.8, 0.975], [0.8, 0.6]], 1.6, dark, 0.03); }
    for (const x of [-0.62, 0.62]) g.add(box(kind ? 0.5 : 0.42, kind ? 0.07 : 0.12, 0.08, 0xfff6c0, { x, y: hy, z: fz - 0.02, emissive: 0xfff6c0, glow: 5 }));
    g.add(box(1.6, kind ? 0.06 : 0.1, 0.08, 0xff2020, { y: hy + 0.08, z: rz - 0.02, emissive: 0xff2020, glow: 5 }));
    if (!kind) { const wing = box(1.7, 0.05, 0.32, color, { y: 1.18, z: -1.95, roughness: 0.3, metalness: 0.5 }); g.add(wing, box(0.06, 0.2, 0.2, 0x0c0c0e, { x: -0.6, y: 1.06, z: -1.95 }), box(0.06, 0.2, 0.2, 0x0c0c0e, { x: 0.6, y: 1.06, z: -1.95 })); }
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
  scene.fog = new THREE.Fog(0x2a1c4a, 90, 520);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 1200);
  ctx.gfx.gradEnv(scene, 0x0a0a2a, 0x4a2a6a, 0x100818, { envIntensity: 0.7, visible: false });
  scene.add(new THREE.HemisphereLight(0x9a98ff, 0x403058, 1.0));
  const flies = motes(scene, { count: 200, range: 40, height: 8, color: 0xc8ff9a, size: 0.16, rise: 0.02, drift: 1.2, opacity: 0.8 });
  const moonL = new THREE.DirectionalLight(0xcfd8ff, 1.7); moonL.position.set(-40, 80, 30); scene.add(moonL);
  const fx = new FX(scene);

  // ----- track -----
  const curve = new THREE.CatmullRomCurve3(PTS.map(([x, z, y]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const N = Math.round(curve.getLength());
  const sp = curve.getSpacedPoints(N); sp.pop();
  const S = sp.map((p, i) => {
    const a = sp[Math.max(0, i - 1)], b = sp[Math.min(N - 1, i + 1)];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    return { x: p.x, y: p.y, z: p.z, tx: tx / l, tz: tz / l, h: Math.atan2(tx, tz), c: 0 };
  });
  for (let i = 0; i < N; i++) {
    const a = S[Math.max(0, i - 8)], b = S[Math.min(N - 1, i + 8)];
    let d = b.h - a.h; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    S[i].c = clamp(Math.abs(d) / 1.1, 0, 1); S[i].cs = d;
  }
  const at = (d) => S[clamp(Math.floor(d), 0, N - 1)];
  const FIN = N - 4;
  // lateral offset that points away from the shaft
  const outLat = (d, a) => { const s = at(d); return (s.x * s.tz - s.z * s.tx) >= 0 ? a : -a; };
  // right-hand normal of travel is (-tz, tx) mirrored: lat > 0 means driver's left
  const place = (d, lat) => { const s = at(d); return { x: s.x + s.tz * lat, y: s.y, z: s.z - s.tx * lat, h: s.h }; };

  const lowS = S.filter((s, i) => s.y < 14 && i % 3 === 0);
  const terrainY = (x, z) => {
    let md = 1e9;
    for (const s of lowS) { const d2 = (s.x - x) ** 2 + (s.z - z) ** 2; if (d2 < md) md = d2; }
    return -0.6 + clamp((Math.sqrt(md) - 14) / 30, 0, 1) * 7 * (0.6 + 0.4 * Math.sin(x * 0.07) * Math.cos(z * 0.09));
  };
  const tg = new THREE.PlaneGeometry(900, 900, 120, 120); tg.rotateX(-Math.PI / 2); tg.translate(0, 0, 60);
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
    for (let i = 0; i < N; i++) { const [a, b] = fn(S[i]); pos.push(...a, ...b); uv.push(0, i / 8, 1, i / 8); if (i < N - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); scene.add(m); return m;
  };
  ribbon((s) => [[s.x + s.tz * HW, s.y, s.z - s.tx * HW], [s.x - s.tz * HW, s.y, s.z + s.tx * HW]], new THREE.MeshStandardMaterial({ map: roadTex, side: THREE.DoubleSide, roughness: 0.35, metalness: 0.1 }));
  for (const sgn of [1, -1]) {
    const m = ribbon((s) => [[s.x + s.tz * HW * sgn, s.y, s.z - s.tx * HW * sgn], [s.x + s.tz * HW * sgn, s.y + 0.9, s.z - s.tx * HW * sgn]], new THREE.MeshBasicMaterial({ map: railTex, side: THREE.DoubleSide }));
    const uvs = m.geometry.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getY(i) * 2, uvs.getX(i));
    ribbon((s) => [[s.x + s.tz * HW * sgn, s.y, s.z - s.tx * HW * sgn], [s.x + s.tz * (HW + 3) * sgn, s.y - (s.y > SPIRAL_TOP + 0.5 ? 16 : 2.5), s.z - s.tx * (HW + 3) * sgn]], new THREE.MeshLambertMaterial({ color: 0x1c3024, side: THREE.DoubleSide }));
  }
  // ledge between the spiral road and the shaft
  ribbon((s) => { const r = Math.hypot(s.x, s.z) || 1, k = Math.min(1, (SHAFT_R - 2) / r), sg = (s.x * s.tz - s.z * s.tx) >= 0 ? -1 : 1; return s.y < 2 || s.y > SPIRAL_TOP + 2 ? [[s.x, s.y - 0.1, s.z], [s.x, s.y - 0.1, s.z]] : [[s.x + s.tz * HW * sg, s.y - 0.05, s.z - s.tx * HW * sg], [s.x * k, s.y - 0.05, s.z * k]]; }, new THREE.MeshLambertMaterial({ color: 0x6a4a44, side: THREE.DoubleSide }));
  // ----- Mount Dick -----
  {
    const skinTex = canvasTex(256, 256, (g) => {
      g.fillStyle = '#c08a78'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(70,35,30,${rand(0.03, 0.16)})` : `rgba(255,220,200,${rand(0.03, 0.14)})`; g.fillRect(rand(0, 256), rand(0, 256), rand(1, 5), rand(2, 12)); }
    });
    skinTex.wrapS = skinTex.wrapT = THREE.RepeatWrapping; skinTex.repeat.set(10, 6);
    const rock = new THREE.MeshStandardMaterial({ map: skinTex, color: 0xd8a898, roughness: 0.95, emissive: 0x3a1c18, emissiveIntensity: 0.35 });
    const tipM = new THREE.MeshStandardMaterial({ map: skinTex, color: 0xf0a8ac, roughness: 0.7, emissive: 0x5a2028, emissiveIntensity: 0.4 });
    const prof = [new THREE.Vector2(SHAFT_R + 6, -8), new THREE.Vector2(SHAFT_R + 1.5, 2), new THREE.Vector2(SHAFT_R, 10), new THREE.Vector2(SHAFT_R, RIM_Y - 6), new THREE.Vector2(SHAFT_R - 1.5, RIM_Y - 3)];
    scene.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), rock));
    const tp2 = [new THREE.Vector2(SHAFT_R - 1.5, RIM_Y - 3), new THREE.Vector2(RIM_R, RIM_Y - 1.5), new THREE.Vector2(RIM_R + 0.6, RIM_Y)];
    for (let a = 0; a <= 16; a++) { const t = (a / 16) * Math.PI / 2; tp2.push(new THREE.Vector2(Math.max(0.01, RIM_R * Math.cos(t)), RIM_Y + DOME_H * Math.sin(t))); }
    scene.add(new THREE.Mesh(new THREE.LatheGeometry(tp2, 48), tipM));
    // a prominent vein, because of course
    const vein = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4, 5, 6].map((i) => { const a = 3.6 + Math.sin(i * 1.3) * 0.25, y = 6 + i * 17; return new THREE.Vector3(Math.sin(a) * (SHAFT_R + 0.2), y, Math.cos(a) * (SHAFT_R + 0.2)); }));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(vein, 40, 1.5, 8), rock));
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(36, 32, 24), rock); b.scale.y = 0.9; b.position.set(sx * 66, 6, 84); scene.add(b);
      for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), e = rand(0.25, 1.45), t = new THREE.Mesh(new THREE.ConeGeometry(1.1, rand(3, 6), 5), new THREE.MeshLambertMaterial({ color: 0x1a1410 })); const n = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); t.position.set(sx * 66 + n.x * 36, 6 + n.y * 32.4, 84 + n.z * 36); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); scene.add(t); }
    }
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, 3, 32), tipM); plaza.position.y = domeY(0) - 1.3; scene.add(plaza);
    const sign = textSprite('MOUNT DICK · 1,069m', { size: 7, color: '#ffe14a' }); sign.position.set(0, domeY(0) + 16, 0); sign.name = 'summit'; scene.add(sign);
    const glow = new THREE.PointLight(0xffb0b8, 4000, 260, 1.6); glow.position.set(0, RIM_Y + 70, 90); scene.add(glow);
    const glow2 = new THREE.PointLight(0xffc8a0, 5000, 300, 1.6); glow2.position.set(0, 60, 140); scene.add(glow2);
  }
  // scenery
  const trunkM = new THREE.MeshLambertMaterial({ color: 0x3a2a1c }), leafM = new THREE.MeshLambertMaterial({ color: 0x1d5a36 });
  const cone = new THREE.ConeGeometry(2.2, 6, 6), trunk = new THREE.CylinderGeometry(0.35, 0.45, 2, 5);
  for (let i = 0; i < N * 0.22; i += 4) {
    for (const sgn of [1, -1]) {
      if (S[i].y > 8) continue;
      const lat = sgn * rand(HW + 5, HW + 22), p = place(i, lat), y = terrainY(p.x, p.z);
      let near = false; for (let k = 0; k < N; k += 4) if ((S[k].x - p.x) ** 2 + (S[k].z - p.z) ** 2 < (HW + 3) ** 2) { near = true; break; }
      if (near || Math.hypot(p.x, p.z) < SHAFT_R + 8 || Math.hypot(Math.abs(p.x) - 66, p.z - 84) < 38) continue;
      const sc = rand(0.8, 1.6), t = new THREE.Mesh(trunk, trunkM), c = new THREE.Mesh(cone, leafM);
      t.position.set(p.x, y + 1, p.z); c.position.set(p.x, y + 2 + 3 * sc, p.z); c.scale.setScalar(sc); scene.add(t, c);
    }
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfff3c8, fog: false })); moon.position.set(-150, 260, -420); scene.add(moon);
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
  billboard(N * 0.1, outLat(N * 0.1, 10.5), '🍗 KFC · NEXT EXIT', '#d5121a');
  billboard(N * 0.27, outLat(N * 0.27, 10.5), 'lttstore.com', '#e8601c');
  billboard(N * 0.42, outLat(N * 0.42, 10.5), '🧋 BOBA 500m', '#f3d9b1', '#5a3418');
  billboard(N * 0.6, outLat(N * 0.6, 10.5), 'TESLA SUPERCHARGER', '#111', '#e82127');
  billboard(N * 0.76, outLat(N * 0.76, 10.5), 'MASTERCHEF PRESSURE TEST', '#fff', '#c1121f');
  billboard(N * 0.9, outLat(N * 0.9, 10.5), 'GAMBLE · RUMBLE', '#ffe14a', '#111');
  // start gantry
  {
    const p = place(START, 0), g = new THREE.Group();
    g.add(box(0.6, 7, 0.6, 0x333333, { x: -HW - 0.5, y: 3.5 }), box(0.6, 7, 0.6, 0x333333, { x: HW + 0.5, y: 3.5 }));
    const tex = canvasTex(1024, 128, (c) => { c.fillStyle = '#111'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#ffe14a'; c.font = 'italic bold 84px Impact,sans-serif'; c.textAlign = 'center'; c.fillText("MOUNT DICK HILLCLIMB · BUCKS GP", 512, 96, 1000); });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 2, 2), new THREE.MeshBasicMaterial({ map: tex })); s.position.set(0, 6.5, 0.02); const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.02; g.add(s, s2);
    const chk = canvasTex(128, 16, (c) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#fff' : '#111'; c.fillRect(x * 8, y * 8, 8, 8); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 1.6), new THREE.MeshBasicMaterial({ map: chk })); line.rotation.x = -Math.PI / 2; line.position.y = 0.04; g.add(line);
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.h; scene.add(g);
  }
  // boost pads (Superchargers) and item boxes
  const pads = [0.2, 0.5, 0.78].map((f, i) => {
    const d = Math.floor(N * f), lat = [3, -3, 0][i], p = place(d, lat);
    const tex = canvasTex(64, 64, (g) => { g.fillStyle = '#e82127'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.fillText('⚡', 32, 50); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7), new THREE.MeshBasicMaterial({ map: tex })); m.rotation.x = -Math.PI / 2; m.rotation.z = -p.h + Math.PI; m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, p.h, 0);
    m.position.set(p.x, p.y + 0.06, p.z); scene.add(m);
    return { x: p.x, y: p.y, z: p.z };
  });
  const boxes = [];
  const qTex = canvasTex(64, 64, (g) => { g.fillStyle = '#ffb21e'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 58); g.fillStyle = '#fff'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.fillText('?', 32, 48); });
  for (const f of [0.08, 0.3, 0.48, 0.68, 0.84]) for (const lat of [-3.6, 0, 3.6]) {
    const p = place(N * f, lat), m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), new THREE.MeshBasicMaterial({ map: qTex, transparent: true, opacity: 0.9 }));
    m.position.set(p.x, p.y + 1.3, p.z); scene.add(m); boxes.push({ m, x: p.x, y: p.y, z: p.z, off: 0 });
  }

  // roadblocks: same spots for everyone, so the line through them is learnable
  const blocks = [];
  {
    const bm = new THREE.MeshStandardMaterial({ map: railTex, roughness: 0.6 }), cm = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.7, emissive: 0x662200 });
    const F = [0.125, 0.16, 0.235, 0.27, 0.34, 0.375, 0.42, 0.455, 0.54, 0.575, 0.61, 0.65, 0.72, 0.75, 0.81, 0.87, 0.9];
    F.forEach((f, i) => {
      const d = Math.floor(N * f), lat = [-3.4, 3.4, 0, 3.4, -3.4, 0][i % 6], p = place(d, lat), g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 0.7), bm); b.position.y = 0.55; g.add(b);
      for (const x of [-1.3, 1.3]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 8), cm); c.position.set(x, 1.45, 0); g.add(c); }
      g.position.set(p.x, p.y, p.z); g.rotation.y = p.h; scene.add(g); blocks.push({ d, lat, m: g });
    });
  }

  // ----- racers -----
  const slot = parseInt(net.id, 36) % 3;
  let pick = TESLAS[localStorage.getItem('bq_tesla')] ? localStorage.getItem('bq_tesla') : 'm3', T = TESLAS[pick];
  let car = makeCar(T.color, { kind: pick }); scene.add(car);
  const headlight = (c) => { const hl = new THREE.SpotLight(0xfff0cc, 260, 70, 0.5, 0.6, 1.6); hl.position.set(0, 0.9, 2); hl.target.position.set(0, -0.6, 22); c.add(hl, hl.target); };
  headlight(car);
  const me = { x: 0, y: 0, z: 0, h: 0, va: 0, v: 0, idx: 0, total: 0, drift: 0, dch: 0, boost: 0, item: null, stock: 0, fin: 0, slip: 0, spin: 0 };
  const ais = RIVALS.map((r, i) => {
    const m = makeCar(r.c, r); const lb = textSprite(r.n, { size: 0.55 }); lb.position.y = 2.4; m.add(lb); scene.add(m);
    return { ...r, m, d: 0, sp: 0, lat: [-3.5, 3.5, 0, -3.5, 3.5][i], ph: i * 1.7, fin: 0, stun: 0 };
  });
  const remotes = new Map();
  const COLORS = [0x3a7bff, 0x2ecc71, 0xf1c40f, 0x9b59b6, 0x1abc9c, 0xff7ab8];
  let ph = 'grid', t0 = 0, lastCount = 9, clock = 0, joinClock = Date.now(), scrape = 0, done = false, placed = 0; const finished = new Set(), peerFin = new Map();

  function reset() {
    const g = place(START - 6 - slot * 2, [-4.5, 0, 4.5][slot]);
    Object.assign(me, { x: g.x, y: g.y, z: g.z, h: g.h, va: g.h, v: 0, idx: START - 6 - slot * 2, total: START - 6 - slot * 2, drift: 0, dch: 0, boost: 0, item: null, stock: 0, fin: 0, slip: 0, spin: 0, cup: 100, rank: 6, lead: 0, blue: 0, gut: 0, draft: 0, gasT: 0, lapSeen: 0 });
    ais.forEach((a, i) => { a.d = START - 13 - i * 6; a.sp = 0; a.fin = 0; a.stun = 0; });
    for (const h of hazards) scene.remove(h.m); hazards.length = 0; for (const p of shells) scene.remove(p.m); shells.length = 0;
    placeAis(0);
  }
  const hazards = [], shells = [];
  // rivals weave, and swerve around roadblocks
  function aiLat(a) {
    let l = a.lat + Math.sin(clock * 0.4 + a.ph) * 1.5;
    const n = ais.indexOf(a);
    for (const o of blocks) {
      const g = o.d - a.d; if (g < -5 || g > 26 || Math.abs(l - o.lat) >= 3.3) continue;
      const safe = o.lat ? -Math.sign(o.lat) * (1 + (n % 3) * 1.2) : (a.lat >= 0 ? 1 : -1) * (3.7 + (n % 2) * 0.7), w = clamp(Math.min((26 - g) / 14, (g + 5) / 3), 0, 1);
      l = lerp(l, safe, w * w * (3 - 2 * w));
    }
    return clamp(l, -HW + 1.4, HW - 1.4);
  }
  function placeAis(dt) {
    for (const a of ais) {
      const p = place(a.d, aiLat(a)), s = at(a.d);
      a.m.position.set(p.x, p.y, p.z); a.m.rotation.y = p.h + (a.stun > 0 ? a.stun * 9 : 0);
      for (const w of a.m.wheels) w.rotation.x += a.sp * dt * 2.5;
      void s;
    }
  }

  ui.hud.className = 'kart';
  ui.hud.innerHTML = `<div class="pos" id="pos"></div><div class="lap" id="lap"></div><div class="spd"><span id="spd">0</span> <small>km/h</small></div>
    <div class="item" id="item"></div><div class="cup" id="cup"></div><div class="kmsg" id="kmsg"></div><canvas id="mm" width="120" height="120" style="position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:${isTouch ? 'auto;top:118px' : '14px'};opacity:.85"></canvas>
    <div class="fin" id="fin"><b>CONGRATS, LEGENDS!</b><span>See you at my bucks. — Bryan</span></div><div class="podium" id="podium"></div><div class="carpick" id="carpick"></div><button class="btn startbtn" id="go">START RACE ▶</button>
    <div class="help" id="khelp" style="position:absolute;left:50%;bottom:10px;transform:translateX(-50%);font:12px system-ui;font-style:normal;opacity:.8;white-space:nowrap">${isTouch ? '' : 'W gas · A/D steer · S brake · SPACE drift (hold in corners, release for turbo) · E use item · hold W just before GO for a rocket start'}</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  input.setButtons([{ id: 'drift', label: '💨', sub: 'Drift', cls: 'big' }, { id: 'brake', label: '⏷', sub: 'Brake' }, { id: 'item', label: '🧋', sub: 'Item', tone: 'util' }]);
  input.lock(false);
  music('kart');
  const eng = engine();
  ui.toast('<b>MOUNT DICK HILLCLIMB</b> · race from the base to the tip, finish top 3');
  reset();

  const mm = $('mm').getContext('2d');
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (const s of S) { mnx = Math.min(mnx, s.x); mxx = Math.max(mxx, s.x); mnz = Math.min(mnz, s.z); mxz = Math.max(mxz, s.z); }
  const msc = 108 / Math.max(mxx - mnx, mxz - mnz), mp = (x, z) => [6 + (mxx - x) * msc, 6 + (z - mnz) * msc];

  const drawPick = () => {
    $('carpick').innerHTML = `<div class="cph">CHOOSE YOUR TESLA</div><div class="cpr">${Object.entries(TESLAS).map(([k, t]) => `<button data-k="${k}" class="${k === pick ? 'on' : ''}"><i style="background:#${t.color.toString(16).padStart(6, '0')}"></i><b>${t.name}</b><small>${t.perk}</small></button>`).join('')}</div>`;
    $('carpick').querySelectorAll('button').forEach((b) => { b.onclick = () => {
      if (ph !== 'grid' && ph !== 'done') return;
      pick = b.dataset.k; T = TESLAS[pick]; localStorage.setItem('bq_tesla', pick); sfx.ui();
      scene.remove(car); car = makeCar(T.color, { kind: pick }); headlight(car); scene.add(car); car.position.set(me.x, me.y, me.z); car.rotation.y = me.h; drawPick();
    }; });
  };
  drawPick();
  const begin = (delay) => { t0 = performance.now() + delay; ph = 'count'; lastCount = 99; if (delay > 3400) ui.toast('<b>MOUNT DICK</b> · base to tip: chicanes, roadblocks, five times round the shaft', 5000); done = false; finished.clear(); peerFin.clear(); reset(); $('go').style.display = 'none'; $('carpick').style.display = 'none'; };
  $('go').onclick = () => { if (ph === 'grid' || ph === 'done') net.emit('kstart', { n: ctx.name }); };
  const offs = [
    net.on('kstart', (m) => { if (ph === 'grid' || ph === 'done') { begin(INTRO + 3200); if (m.f !== net.id) ui.toast(`<b>${m.n}</b> started the race`); } }),
    net.on('kfin', (m) => { if (m.f !== net.id) { finished.add(m.f); peerFin.set(m.f, { n: m.n, t: m.t || performance.now() - t0, p: m.p, id: m.f }); ui.toast(`🏁 <b>${m.n}</b> finished P${m.p}`); } }),
  ];

  // ----- glee club -----
  const clubs = [];
  const gleeClub = (x, y, z, ry) => {
    const g = new THREE.Group(), singers = [];
    const riser = new THREE.MeshStandardMaterial({ color: 0x5a1220, roughness: 0.8 });
    { const r1 = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 2.2), riser), r2 = new THREE.Mesh(new THREE.BoxGeometry(11, 1.1, 2.2), riser); r1.position.y = 0.25; r2.position.set(0, 0.55, -2.2); g.add(r1, r2); }
    const skins = [0xf1c9a5, 0x8d5a3b, 0xe0ac7e, 0xc68642, 0xffdcc0], hairs = [0x2a1a10, 0x111111, 0xd8a840, 0x7a3a1a, 0xb02a2a];
    for (let row = 0; row < 2; row++) for (let i = 0; i < 5 - row; i++) {
      const p = new THREE.Group(), k = row * 5 + i;
      const top = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.6, 6, 12), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xc8102e : 0xd8d8d8, roughness: 0.8 })); top.position.y = 1.25;
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0x15151c })); legs.position.y = 0.45;
      const skin = new THREE.MeshStandardMaterial({ color: skins[k % 5], roughness: 0.7 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), skin); head.position.y = 2.05;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10, 0, 6.3, 0, 1.7), new THREE.MeshStandardMaterial({ color: hairs[k % 5] })); hair.position.set(0, 2.1, -0.04);
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0x300808 })); mouth.position.set(0, 1.96, 0.27);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.05), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xffffff : 0xc8102e })); tie.position.set(0, 1.4, 0.34);
      const arms = [-1, 1].map((sx) => { const a = new THREE.Group(); a.position.set(sx * 0.42, 1.62, 0); const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.6, 4, 8), top.material); m.position.y = 0.38; const h = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), skin); h.position.y = 0.78; a.add(m, h); p.add(a); return a; });
      p.add(top, legs, head, hair, mouth, tie); p.position.set((i - (4 - row) / 2) * 2.1, row ? 1.1 : 0.5, row ? -2.2 : 0); g.add(p); singers.push({ p, arms, mouth, k });
    }
    const tex = canvasTex(512, 128, (c) => { c.fillStyle = '#c8102e'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#fff'; c.font = 'bold 76px Impact,sans-serif'; c.textAlign = 'center'; c.fillText('♪ GLEE CLUB ♪', 256, 92); });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ map: tex })); ban.position.set(0, 5.4, -3.4); g.add(ban, box(0.2, 5.5, 0.2, 0x333333, { x: -4.4, y: 2.75, z: -3.4 }), box(0.2, 5.5, 0.2, 0x333333, { x: 4.4, y: 2.75, z: -3.4 }));
    const notes = [0, 1, 2, 3].map((i) => { const n = textSprite(i % 2 ? '♫' : '♪', { size: 1.3, color: ['#ffe14a', '#ff7ab8', '#7fd4ff', '#c8ff9a'][i] }); g.add(n); return n; });
    const spot = new THREE.PointLight(0xfff0d0, 30, 24, 1.4); spot.position.set(0, 5, 4); g.add(spot);
    g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    clubs.push({ g, singers, notes, x, y, z, seen: false });
  };
  ['big', 'kfc', 'house', 'tennis', 'hotpot', 'wagyu', 'solar', 'apple', 'sophia', 'boba', 'chef', 'big', 'glee', 'sophia'].forEach((id, k) => {
    const d = N * (0.03 + k * 0.066), p = place(d, outLat(d, HW + 3)), s = at(d), b = adBoard(id, 8, 2.5);
    b.position.set(p.x, p.y - 1, p.z); { const l = Math.hypot(s.x - p.x, s.z - p.z) || 1; b.rotation.y = Math.atan2(-s.tx + (s.x - p.x) / l * 0.6, -s.tz + (s.z - p.z) / l * 0.6); } scene.add(b);
  });
  [0.2, 0.5, 0.75].forEach((f, k) => { const d = N * f, p = place(d, outLat(d, HW + 3)), s = at(d), o = k === 1 ? bucket(5) : solarArray(4, 2); o.position.set(p.x, p.y, p.z); o.rotation.y = s.h; scene.add(o); });
  for (const f of [0.085, 0.36, 0.63, 0.86]) {
    const d = N * f, lat = outLat(d, HW + 5.5), p = place(d, lat), s = at(d);
    const slab = box(13, 1.2, 9, 0x3a2a30, { x: p.x, y: p.y - 0.62, z: p.z }); slab.rotation.y = s.h + Math.PI / 2; scene.add(slab);
    gleeClub(p.x, p.y, p.z, Math.atan2(s.x + 0 - p.x, s.z - p.z));
  }
  gleeClub(-13, domeY(13) + 0.6, -4, 0.7);
  const CHORDS = [[329.6, 415.3, 493.9], [246.9, 311.1, 370], [277.2, 329.6, 415.3], [220, 277.2, 329.6]];
  let gleeT = 0, gleeI = 0;
  function glee(dt) {
    let near = null;
    for (const c of clubs) {
      const d2 = (c.x - me.x) ** 2 + (c.z - me.z) ** 2 + (c.y - me.y) ** 2 * 4;
      if (d2 > 160 * 160) continue;
      for (const s of c.singers) { const t = clock * 4 + s.k * 0.7; s.p.rotation.z = Math.sin(clock * 2.6 + (s.k % 2) * Math.PI) * 0.14; s.p.position.y += 0; s.arms[0].rotation.z = 0.5 + Math.sin(t) * 0.9; s.arms[1].rotation.z = -0.5 - Math.sin(t + 1.2) * 0.9; s.mouth.scale.setScalar(0.7 + 0.6 * Math.abs(Math.sin(t * 1.3))); }
      c.notes.forEach((n, i) => { const u = (clock * 0.45 + i * 0.25) % 1; n.position.set((i - 1.5) * 2.6 + Math.sin(clock * 2 + i) * 0.6, 3 + u * 5, 0.5); n.material.opacity = 1 - u; });
      if (d2 < 55 * 55) near = c;
    }
    gleeT -= dt;
    if (near && gleeT <= 0) { gleeT = 0.76; sfx.choir(CHORDS[gleeI++ % 4]); if (!near.seen) { near.seen = true; kmsg("🎶 DON'T STOP BELIEVIN'", '#ff7ab8'); } }
  }

  // ----- finale: giant Bryan -----
  let finale = null, alive = true, bryan = null;
  function bryanHead() {
    const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0x98716b, roughness: 0.65, emissive: 0x98716b, emissiveIntensity: 0.3 });
    const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
    const dark = new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 0.5 });
    // Bryan's photo, projected flat onto the front of the head; the back half samples the plain-skin corner
    const hg = new THREE.SphereGeometry(1, 64, 48), hp = hg.attributes.position, hu = hg.attributes.uv;
    for (let i = 0; i < hp.count; i++) { const f = hp.getZ(i) > 0.02; hu.setXY(i, f ? hp.getX(i) * 0.5 + 0.5 : 0.01, f ? hp.getY(i) * 0.5 + 0.5 : 0.01); }
    const ftex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}bryan.jpg`); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 4;
    const face = new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.65, emissive: 0xffffff, emissiveMap: ftex, emissiveIntensity: 0.3 });
    add(hg, face, 0, 0, 0, 0.92, 1.12, 0.95);
    add(new THREE.SphereGeometry(1.0, 40, 24, 0, 6.3, 0, 1.25), dark, 0, 0.2, -0.08, 0.97, 1.05, 1.0);
    for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.2, 16, 12), skin, sx * 0.92, 0, 0, 0.5, 1, 0.8);
    // godlike: halo, sunburst rays, golden laurel crown, parting clouds
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 0.9, roughness: 0.25, emissive: 0xffb62a, emissiveIntensity: 0.9 });
    const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const halo = add(new THREE.TorusGeometry(1.75, 0.07, 12, 64), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }), 0, 0.25, -0.75);
    add(new THREE.RingGeometry(1.2, 1.75, 64), glow(0xffe9a0, 0.12), 0, 0.25, -0.76);
    const rays = new THREE.Group(); rays.position.set(0, 0.25, -0.9); g.add(rays);
    for (let i = 0; i < 28; i++) {
      const len = i % 2 ? 3.2 : 5.2, r = new THREE.Mesh(new THREE.CylinderGeometry(i % 2 ? 0.2 : 0.5, 0.02, len, 3, 1, true), glow(i % 2 ? 0xfff6d0 : 0xffc04a, i % 2 ? 0.1 : 0.16)); r.scale.z = 0.05;
      r.geometry.translate(0, 1.7 + len / 2, 0); r.rotation.z = (i / 28) * Math.PI * 2; rays.add(r);
    }
    g.userData.rays = rays; g.userData.halo = halo;
    const leaf = new THREE.SphereGeometry(0.14, 10, 8);
    for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = 0.35 + i * 0.3, m = add(leaf, gold, sx * Math.sin(a) * 0.98, 0.62 + i * 0.035, Math.cos(a) * 0.98, 0.55, 1.5, 0.3);
      m.rotation.set(0.15, sx * a, -sx * (1.0 - i * 0.04));
    }
    const cl = new THREE.MeshStandardMaterial({ color: 0xcfc6d8, roughness: 1, emissive: 0xffd9a8, emissiveIntensity: 0.12 }), puff = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = 1.25 + (i % 3) * 0.18, s = 0.42 + ((i * 7) % 5) * 0.07; add(puff, cl, Math.sin(a) * r, -1.5 - (i % 2) * 0.12, Math.cos(a) * r * 0.9, s * 1.3, s * 0.75, s); }
    return g;
  }
  function runFinale(dt) {
    const f = finale;
    if (!bryan) {
      bryan = bryanHead(); bryan.scale.setScalar(16); scene.add(bryan);
      f.dx = 0; f.dz = -1; f.bx = 0; f.bz = -34; f.top = domeY(0);
      bryan.rotation.y = Math.atan2(-f.dx, -f.dz); scene.getObjectByName('summit').visible = false;
      $('item').style.display = 'none';
      const l = new THREE.PointLight(0xfff0e0, 1500, 200, 1.5); l.position.set(0, f.top + 30, 20); scene.add(l);
    }
    f.t += dt;
    if (f.t > 2.4) $('fin').classList.add('on');
    if (f.t > 3.2 && (f.bt = (f.bt || 0) - dt) <= 0) {
      // podium: finishers by time, then whoever is still climbing by distance
      f.bt = 0.5;
      const tm = (ms) => `${Math.floor(ms / 60000)}:${(ms / 1000 % 60).toFixed(1).padStart(4, '0')}`;
      // each player races their own rivals, so humans are listed with the place they earned, then this client's rivals
      const squad = [{ n: ctx.name, t: Math.round(me.fin - t0), p: placed, me: 1, id: net.id }, ...peerFin.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
      squad.forEach((r, k) => { r.p = k + 1; }); // humans are ranked against each other by time
      const riv = ais.map((a) => ({ n: a.n, t: a.fin ? a.fin - t0 : 0, d: a.d })).sort((a, b) => (a.t && b.t ? a.t - b.t : a.t ? -1 : b.t ? 1 : b.d - a.d));
      $('podium').innerHTML = [...squad, ...riv].slice(0, 6).map((r) => `<div${r.me ? ' class="me"' : ''}><span>${r.p ? `${['🥇', '🥈', '🥉'][r.p - 1] || '🏁'} P${r.p} ` : '· '}${esc(r.n)}</span><b>${r.t ? tm(r.t) : 'still climbing'}</b></div>`).join('');
      $('podium').classList.add('on');
    }
    if (f.t > 8 && !f.won) { f.won = true; if (alive) ctx.win(); }
    const k = 1 - Math.pow(1 - Math.min(1, f.t / 2.6), 3), y = f.top - 34 + k * 55 + Math.sin(f.t * 2) * 0.8;
    bryan.position.set(f.bx, y, f.bz); bryan.rotation.z = Math.sin(f.t * 0.8) * 0.025; bryan.userData.rays.rotation.z = f.t * 0.12; bryan.userData.rays.scale.setScalar(1 + Math.sin(f.t * 2.2) * 0.05);

    if (Math.random() < dt * 14) fx.burst(rand(-30, 30), f.top + rand(5, 40), rand(-30, 10), [0xffe14a, 0xfff6d0, 0xffb62a, 0xffffff][Math.floor(rand(0, 4))], 14, 14, 0.5);
    const cp = new THREE.Vector3(Math.sin(f.t * 0.3) * 8, f.top + 17, 60);
    f.cam = f.cam || camera.position.clone(); f.cam.lerp(cp, clamp(2.5 * dt, 0, 1)); camera.position.copy(f.cam); camera.lookAt(0, f.top + 24, f.bz); camera.fov = 62; camera.updateProjectionMatrix();
  }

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
    { const vis = ph === 'race' || ph === 'count'; if (vis !== me._tb) { me._tb = vis; input.showButtons(vis); } }
    if (isTouch) { const it = !!me.item; if (it !== me._ib) { me._ib = it; input.onlyButtons(it ? ['drift', 'brake', 'item'] : ['drift', 'brake']); } }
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
    const vmax = me.boost > 0 ? T.vmax + 13 : T.vmax;
    if (me.boost > 0) me.v = Math.min(vmax, me.v + 45 * dt);
    else if (gas) me.v += (me.v < vmax ? T.acc : -12) * dt;
    else me.v = Math.max(0, me.v - 9 * dt);
    if (brake) me.v = Math.max(0, me.v - 32 * dt);
    if (me.v > vmax) me.v = Math.max(vmax, me.v - 20 * dt);
    let rate = T.turn * clamp(me.v / 9, 0, 1);
    if (me.drift) { me.dch += dt; rate = (T.turn - 0.2) * (0.75 + 0.85 * Math.max(0, steer * me.drift)); me.h -= me.drift * rate * dt; if (Math.random() < dt * 14) sfx.drift(); } else me.h -= steer * rate * dt;
    me.va = angLerp(me.va, me.h, clamp((me.drift ? 3.2 : 11) * dt, 0, 1));
    me.slip = lerp(me.slip, me.drift ? -me.drift * 0.45 : -steer * 0.06, clamp(6 * dt, 0, 1));
    me.x += Math.sin(me.va) * me.v * dt; me.z += Math.cos(me.va) * me.v * dt;
    // locate on track
    let bi = me.idx, bd = 1e9;
    for (let k = -12; k <= 40; k++) { const i = clamp(me.idx + k, 0, N - 1), s = S[i], d = (s.x - me.x) ** 2 + (s.z - me.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    const dl = bi - me.idx;
    me.total += dl; me.idx = bi;
    const s = S[bi]; let lat = (me.x - s.x) * s.tz - (me.z - s.z) * s.tx;
    const lim = HW - 1.15;
    if (Math.abs(lat) > lim) {
      const over = Math.abs(lat) - lim, sg = Math.sign(lat);
      me.x -= s.tz * over * sg; me.z += s.tx * over * sg; lat = lim * sg;
      me.v *= 1 - clamp((T.tank ? 0.35 : 1.3) * dt, 0, 1); me.h = angLerp(me.h, s.h, clamp(2.5 * dt, 0, 1)); me.va = angLerp(me.va, s.h, clamp(5 * dt, 0, 1));
      scrape -= dt; if (scrape <= 0 && me.v > 8) { scrape = 0.25; me.cup = Math.max(0, me.cup - (T.tank ? 2 : T.fragile ? 10 : 5)); me.gut = 0; sfx.crash(); ui.shake(7); fx.burst(me.x, me.y + 0.5, me.z, 0xffc040, 5, 4, 0.08); }
    }
    me.y = lerp(me.y, s.y, clamp(12 * dt, 0, 1));
    me.hitT = Math.max(0, (me.hitT || 0) - dt);
    if (!me.hitT) for (const o of blocks) if (Math.abs(bi - o.d) < 1.4 && Math.abs(lat - o.lat) < 2.5) {
      me.hitT = 1.2; me.v *= T.tank ? 0.7 : 0.3; me.boost = 0; me.drift = 0; me.dch = 0; me.cup = Math.max(0, me.cup - (T.tank ? 3 : T.fragile ? 12 : 7)); sfx.crash(); ui.shake(10); fx.burst(me.x, me.y + 0.6, me.z, 0xff7a1a, 10, 6, 0.1); kmsg('ROADBLOCK!', '#ff9a4a'); break;
    }
    if (racing) {
      // Initial D gutter run: hug the inside edge of a hairpin without touching the rail
      const inside = Math.sign(s.cs || 0) * lat;
      if (s.c > 0.28 && inside > lim - 1.6 && inside < lim - 0.05 && me.v > 14) { me.gut += dt; if (me.gut > 0.8) { me.gut = -3; me.boost = Math.max(me.boost, 1); sfx.boost(); kmsg('GUTTER RUN!', '#7fd4ff'); } } else if (me.gut > 0) me.gut = 0; else me.gut = Math.min(0, me.gut + dt);
      // slipstream
      let tow = false;
      for (const a of ais) { const gap = a.d - me.total; if (gap > 3 && gap < 15 && Math.abs(aiLat(a) - lat) < 2.2) tow = true; }
      me.draft = tow && me.v > 20 ? me.draft + dt : 0;
      if (me.draft > 1.6) { me.draft = -2; me.boost = Math.max(me.boost, 0.9); sfx.boost(); kmsg('SLIPSTREAM', '#c8ff9a'); }
      // my boba spills catch rivals; a spill I drive over spins me
      for (let i = hazards.length - 1; i >= 0; i--) {
        const h = hazards[i]; let used = false;
        for (const a of ais) if (Math.abs(a.d - h.d) < 1.5 && a.stun <= 0 && Math.abs(aiLat(a) - h.lat) < 2.6) { a.stun = 2; used = true; ui.toast(`🫧 <b>${a.n}</b> slipped on your boba`); }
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
      const q = Math.floor((me.total - START) / (FIN - START) * 4);
      if (q > me.lapSeen && q < 4) { me.lapSeen = q; if (q === 3) { ui.banner('THE TIP IS IN SIGHT<small>Eurobeat intensifies 🎶</small>', 2000); sfx.go(); } else kmsg(['', 'QUARTER WAY UP', 'HALFWAY UP THE SHAFT'][q], '#fff'); }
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
      for (const p of pads) if (Math.abs(p.y - me.y) < 4 && (p.x - me.x) ** 2 + (p.z - me.z) ** 2 < 12 && me.boost < 0.9) { me.boost = 1.1; sfx.boost(); }
      for (const b of boxes) if (b.off <= 0 && Math.abs(b.y - me.y) < 4 && (b.x - me.x) ** 2 + (b.z - me.z) ** 2 < 6.5) {
        b.off = 4; sfx.pickup();
        if (!me.item) {
          // Mario Kart item odds: the further back you are, the better the item
          const r = Math.random(), back = me.rank >= 5, front = me.rank <= 2;
          me.item = front ? (r < 0.45 ? 'spill' : r < 0.8 ? 'boba' : 'shell') : back ? (r < 0.35 ? 'ludicrous' : r < 0.6 ? 'tweet' : r < 0.85 ? 'zinger' : 'shell') : (r < 0.35 ? 'shell' : r < 0.6 ? 'zinger' : r < 0.8 ? 'boba' : r < 0.9 ? 'spill' : 'ludicrous');
          me.stock = (me.item === 'zinger' ? 3 : 1) + (T.stock || 0);
        }
      }
    }
    if (me.drift && Math.random() < dt * 30) fx.burst(me.x - Math.sin(me.h) * 1.6, me.y + 0.2, me.z - Math.cos(me.h) * 1.6, me.dch > 1.8 ? 0xff7a1a : me.dch > 0.7 ? 0x4ab8ff : 0xdddddd, 2, 2, 0.07);
    if (me.boost > 0 && Math.random() < dt * 40) fx.burst(me.x - Math.sin(me.h) * 2.2, me.y + 0.5, me.z - Math.cos(me.h) * 2.2, 0xffa030, 2, 3, 0.09);
    car.position.set(me.x, me.y, me.z); car.rotation.y = me.h + me.slip + (me.spin > 0 ? me.spin * 11.4 : 0);
    { const a0 = S[clamp(me.idx - 2, 0, N - 1)], a1 = S[clamp(me.idx + 2, 0, N - 1)]; car.rotation.order = 'YXZ'; car.rotation.x = -Math.atan2(a1.y - a0.y, Math.hypot(a1.x - a0.x, a1.z - a0.z) || 1); }
    for (const w of car.wheels) w.rotation.x += me.v * dt * 2.5;
    eng.set(me.v * 1.3 + (me.boost > 0 ? 14 : 0));
  }

  function update(dt) {
    clock += dt;
    const now = performance.now();
    // adopt a race a mate already started
    if (ph === 'grid') for (const p of net.peersIn('kart')) if (p.kp === 'go' && p.el > -INTRO - 3600 && p.el < 12000) { begin(-p.el - clamp(performance.now() - (p.t || performance.now()), 0, 3000)); break; }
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
        const hot = a.v >= 26, band = clamp(1 + (me.total - a.d) / (hot ? 170 : 500), 0.9, hot ? 1.22 : 1.12); // the two fastest rivals fight for the win; top 3 stays easy
        const tv = a.d >= FIN ? 0 : a.stun > 0 ? 4 : a.v * band * (1 - 0.3 * at(a.d + 10).c);
        a.sp = lerp(a.sp, tv, clamp((a.stun > 0 ? 5 : 1.2) * dt, 0, 1)); a.d += a.sp * dt;
        if (!a.fin && a.d >= FIN) a.fin = now;
        a.d = Math.min(a.d, N - 2 - ais.indexOf(a) * 0.01);
      }
    }
    placeAis(dt);
    drive(dt);
    for (const b of boxes) { b.m.rotation.y += dt * 2; b.m.rotation.x += dt; if (b.off > 0) { b.off -= dt; } b.m.visible = b.off <= 0; }

    // finish
    if (ph === 'race' && !me.fin && me.total >= FIN) {
      me.fin = now; ph = 'done';
      const aiAhead = ais.filter((a) => a.fin).length;
      placed = aiAhead + 1 + finished.size;
      net.emit('kfin', { n: ctx.name, p: placed, t: Math.round(me.fin - t0) });
      if (aiAhead <= RIVALS.length - NEED) {
        done = true; ui.toast(`🏁 <b>P${placed}</b> · you reached the tip`); finale = { t: 0 }; sfx.win();
      } else {
        ui.banner(`🏁 P${placed}<small>Beat at least ${NEED} rivals to unlock the itinerary. Go again!</small>`, 4000);
        $('go').textContent = 'RACE AGAIN ▶'; $('go').style.display = ''; $('carpick').style.display = '';
      }
    }

    // remote racers
    const seen = new Set();
    let ci = 0;
    for (const p of net.peersIn('kart')) {
      seen.add(p.f); if (!p.p) continue;
      let r = remotes.get(p.f);
      if (!r) {
        r = { m: makeCar(TESLAS[p.ck] ? TESLAS[p.ck].color : COLORS[parseInt(p.f, 36) % COLORS.length], { kind: TESLAS[p.ck] ? p.ck : 'm3' }), ck: p.ck, x: p.p[0], y: p.p[1], z: p.p[2], h: p.r || 0 };
        const lb = textSprite(p.n || '?', { size: 0.6, color: '#ffe14a' }); lb.position.y = 2.5; r.m.add(lb); scene.add(r.m); remotes.set(p.f, r);
      }
      if (r.ck !== p.ck && TESLAS[p.ck]) { const lb = r.m.children.find((c) => c.isSprite); scene.remove(r.m); r.m = makeCar(TESLAS[p.ck].color, { kind: p.ck }); r.ck = p.ck; if (lb) r.m.add(lb); scene.add(r.m); }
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
    // course preview: sweep round the mountain, then drop in behind the car for 3-2-1
    const pre = ph === 'count' ? t0 - now - 3000 : 0;
    if (pre > 0) {
      const u = clamp(1 - pre / INTRO, 0, 1), e = u * u * (3 - 2 * u), w = clamp((u - 0.72) / 0.28, 0, 1), wk = w * w * (3 - 2 * w);
      const a = lerp(-2.2, 0, e), R = lerp(250, 150, e), cp = new THREE.Vector3(Math.sin(a) * R, lerp(215, 60, e), Math.cos(a) * R + 30), lk = new THREE.Vector3(0, lerp(105, 55, e), 0);
      camera.position.copy(cp.lerp(tgt, wk)); camera.lookAt(lk.lerp(new THREE.Vector3(me.x + fwdx * 5, me.y + 1.2, me.z + fwdz * 5), wk));
    }
    glee(dt); if (finale) runFinale(dt);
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
    $('lap').textContent = ph === 'grid' ? `On the grid: ${peers.length + 1} driver${peers.length ? 's' : ''}` : `CLIMB ${Math.round(clamp((me.total - START) / (FIN - START), 0, 1) * 100)}%`;
    $('spd').textContent = Math.round(me.v * 5.2);
    $('item').textContent = me.item ? ITEMS[me.item] + (me.stock > 1 ? '×' + me.stock : '') : '';
    $('item').style.fontSize = me.stock > 1 ? '22px' : '';
    mm.clearRect(0, 0, 120, 120); mm.strokeStyle = '#fff'; mm.lineWidth = 3; mm.beginPath();
    for (let i = 0; i < N; i += 6) { const [x, y] = mp(S[i].x, S[i].z); if (i) mm.lineTo(x, y); else mm.moveTo(x, y); } mm.stroke();
    const dot = (x, z, c, r) => { const [a, b] = mp(x, z); mm.fillStyle = c; mm.beginPath(); mm.arc(a, b, r, 0, 7); mm.fill(); };
    for (const a of ais) dot(a.m.position.x, a.m.position.z, '#ff5a4a', 3);
    for (const r of remotes.values()) dot(r.x, r.z, '#4ab8ff', 3.5);
    dot(me.x, me.z, '#ffe14a', 4.5);

    const r2 = (v) => Math.round(v * 100) / 100;
    if (!done) net.state = { ...net.state, st: 'kart', n: ctx.name, ck: pick, j: joinClock, p: [r2(me.x), r2(me.y), r2(me.z)], r: r2(me.h + me.slip), pr: Math.round(me.total), fin: me.fin ? 1 : 0, kp: ph === 'count' || (ph === 'race') ? 'go' : ph, el: Math.round(now - t0) };
  }

  return { scene, camera, update, me, lapLen: N, track: S, look: { bloom: [0.4, 0.55, 0.95], exposure: 1.15, vignette: 1.0, sat: 1.25, shadowRange: 60, batch: [car, ...ais.map((a) => a.m), ...boxes.map((b) => b.m), ...clubs.flatMap((c) => c.singers.map((q) => q.p))] }, dispose() { alive = false; offs.forEach((f) => f()); eng.stop(); music(null); } };
}
