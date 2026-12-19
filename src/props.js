import * as THREE from 'three';
import { canvasTex, box } from './util.js';

// Themed set dressing shared by all stages (Bryan's favourite things).
const POSTERS = {
  glee: { bg: '#c8102e', fg: '#fff', ac: '#ffe14a', k: 'McKINLEY HIGH PRESENTS', t: 'GLEE CLUB', s: "REGIONALS · DON'T STOP BELIEVIN'" },
  house: { bg: '#0e3a4a', fg: '#fff', ac: '#7fe8ff', k: 'PRINCETON-PLAINSBORO WALK-IN CLINIC', t: "IT'S NOT LUPUS", s: 'Everybody lies. — Dr House' },
  chef: { bg: '#111', fg: '#fff', ac: '#ff7a1a', k: 'TONIGHT 7:30', t: 'MASTERCHEF', s: 'Mystery box: boba, wagyu, 11 herbs & spices' },
  boba: { bg: '#f7c6d9', fg: '#5a2a3a', ac: '#9a5a2a', k: 'BRYAN-APPROVED', t: 'BOBA', s: '100% sugar · extra pearls · no regrets' },
  kfc: { bg: '#fff', fg: '#c8102e', ac: '#111', k: "FINGER LICKIN'", t: 'KFC', s: 'Bucks bucket · 21 pieces · 0 vegetables' },
  tennis: { bg: '#1f6a3a', fg: '#fff', ac: '#c8ff3a', k: 'BRYAN OPEN', t: 'TENNIS', s: 'New balls please' },
  hotpot: { bg: '#7a0a0a', fg: '#ffe14a', ac: '#fff', k: '火锅 · ALL YOU CAN EAT', t: 'HOTPOT', s: 'Extra spicy broth · bring a spare shirt' },
  wagyu: { bg: '#1a1210', fg: '#f2d6c8', ac: '#e8425a', k: 'A5 · MARBLE SCORE 12', t: 'WAGYU', s: 'Medium rare or get out' },
  solar: { bg: '#0a2a5a', fg: '#fff', ac: '#ffe14a', k: 'POWERED BY', t: 'SOLAR', s: "Bryan's roof makes more power than your house uses" },
  apple: { bg: '#e8e8ec', fg: '#111', ac: '#d5121a', k: 'THIS IS AN ANDROID HOUSEHOLD', t: 'NO APPLE', s: 'Green bubbles only · iPhones will be binned' },
  sophia: { bg: '#2a1030', fg: '#ff9ad0', ac: '#fff', k: 'MISSING YOU SINCE WAY BACK', t: 'SOPHIA ♥', s: '"Bryan, call me." — an old flame' },
  big: { bg: '#ffe14a', fg: '#111', ac: '#c8102e', k: 'CAUTION · OVERSIZE LOAD', t: "BRYAN'S PACKING", s: 'Wide berth required. Legend says it has its own postcode.' },
};
export const POSTER_IDS = Object.keys(POSTERS);
const cache = {};
function tex(id) {
  if (cache[id]) return cache[id];
  const p = POSTERS[id];
  const t = canvasTex(512, 256, (g) => {
    g.fillStyle = p.bg; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = p.ac; g.lineWidth = 8; g.strokeRect(8, 8, 496, 240);
    g.textAlign = 'center'; g.fillStyle = p.ac; g.font = 'bold 22px system-ui,sans-serif'; g.fillText(p.k, 256, 50, 470);
    g.fillStyle = p.fg; g.font = 'bold 112px Impact,"Arial Black",sans-serif'; g.fillText(p.t, 256, 165, 470);
    g.fillStyle = p.fg; g.font = '600 22px system-ui,sans-serif'; g.fillText(p.s, 256, 218, 470);
  });
  t.anisotropy = 4;
  return (cache[id] = t);
}
// Flat poster for walls (faces +Z before rotation).
export function poster(id, w = 4, glow = 0.25) {
  const t = tex(id);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow, roughness: 0.6 }));
}
// Roadside billboard on two posts. Origin at ground, faces +Z.
export function billboard(id, w = 7, h = 4.5) {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.7, roughness: 0.5 });
  const p = poster(id, w); p.position.set(0, h + w / 4, 0.12); g.add(p);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, w / 2 + 0.3, 0.2), steel); back.position.set(0, h + w / 4, 0); g.add(back);
  for (const x of [-w * 0.32, w * 0.32]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, h, 8), steel); post.position.set(x, h / 2, 0); g.add(post); }
  for (const x of [-w * 0.3, 0, w * 0.3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff2c0 })); l.position.set(x, h + w / 2 + 0.2, 0.4); g.add(l); }
  return g;
}
// Tilted solar array. Origin at ground/roof.
export function solarArray(cols = 3, rows = 1) {
  const g = new THREE.Group();
  const t = cache._solar || (cache._solar = canvasTex(128, 128, (c) => { c.fillStyle = '#0c2350'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#9ab8e8'; c.lineWidth = 2; for (let i = 0; i <= 128; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); } }));
  const m = new THREE.MeshStandardMaterial({ map: t, metalness: 0.9, roughness: 0.15 });
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const pnl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.2), m); pnl.position.set((i - (cols - 1) / 2) * 2, 0.55, j * 1.6); pnl.rotation.x = 0.45; g.add(pnl);
    g.add(box(0.08, 0.5, 0.08, 0x8a8f98, { x: (i - (cols - 1) / 2) * 2, y: 0.25, z: j * 1.6 - 0.3 }));
  }
  return g;
}
// KFC bucket; s = 1 is about 1 m tall.
export function bucket(s = 1) {
  const t = cache._bucket || (cache._bucket = canvasTex(256, 128, (c) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#fff' : '#d5121a'; c.fillRect(i * 16, 0, 16, 128); } c.fillStyle = '#fff'; c.fillRect(0, 34, 256, 54); c.fillStyle = '#d5121a'; c.font = 'bold 44px Impact,sans-serif'; c.textAlign = 'center'; c.fillText('KFC', 64, 78); c.fillText('KFC', 192, 78); }));
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 0.9, 24, 1, true), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide })); b.position.y = 0.45; g.add(b);
  const fry = new THREE.MeshStandardMaterial({ color: 0xc8842a, roughness: 0.9 });
  for (let i = 0; i < 7; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), fry); const a = i * 0.9; d.position.set(Math.cos(a) * 0.24 * (i ? 1 : 0), 0.88 + (i % 2) * 0.06, Math.sin(a) * 0.24 * (i ? 1 : 0)); d.scale.set(1, 0.8, 1.3); d.rotation.y = a; g.add(d); }
  g.scale.setScalar(s); return g;
}
// Hotpot table with split broth and stools.
export function hotpot() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 24), new THREE.MeshStandardMaterial({ color: 0x5a3214, roughness: 0.6 })); top.position.y = 0.8; g.add(top, box(0.2, 0.8, 0.2, 0x2a2a2a, { y: 0.4 }));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 0.22, 24), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.25 })); pot.position.y = 0.95; g.add(pot);
  for (const [c, a] of [[0xd5121a, 0], [0xf2e6c8, Math.PI]]) { const br = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20, a, Math.PI), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.2 })); br.rotation.x = -Math.PI / 2; br.position.y = 1.07; g.add(br); }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0xd5121a, roughness: 0.7 })); st.position.set(Math.cos(a) * 1.5, 0.22, Math.sin(a) * 1.5); g.add(st); }
  for (let i = 0; i < 3; i++) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.03, 12), new THREE.MeshStandardMaterial({ color: i ? 0xe8425a : 0xffffff, roughness: 0.5 })); pl.position.set(Math.cos(i * 2.1) * 0.85, 0.86, Math.sin(i * 2.1) * 0.85); g.add(pl); }
  return g;
}
// Tennis court painted on the ground with a net. Origin at centre.
export function tennisCourt(w = 8, l = 16) {
  const g = new THREE.Group();
  const t = cache._court || (cache._court = canvasTex(256, 512, (c) => { c.fillStyle = '#2a6ab8'; c.fillRect(0, 0, 256, 512); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(14, 14, 228, 484); c.strokeRect(42, 14, 172, 484); c.beginPath(); c.moveTo(42, 140); c.lineTo(214, 140); c.moveTo(42, 372); c.lineTo(214, 372); c.moveTo(128, 140); c.lineTo(128, 372); c.stroke(); }));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })); f.rotation.x = -Math.PI / 2; f.position.y = 0.03; g.add(f);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.6, 0.9), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide })); net.position.y = 0.5; g.add(net);
  g.add(box(0.1, 1.05, 0.1, 0x222222, { x: -w / 2 - 0.3, y: 0.52 }), box(0.1, 1.05, 0.1, 0x222222, { x: w / 2 + 0.3, y: 0.52 }), box(w + 0.6, 0.06, 0.04, 0xffffff, { y: 0.96 }));
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8ff3a, emissive: 0xc8ff3a, emissiveIntensity: 0.4 })); b.position.set(-1 + i * 1.3, 0.1, 1 + i * 0.7); g.add(b); }
  return g;
}
// Wheelie bin full of iPhones.
export function appleBin() {
  const g = new THREE.Group();
  g.add(box(0.9, 1.1, 0.9, 0x2a7a3a, { y: 0.55, roughness: 0.6 }), box(1, 0.08, 1, 0x1f5a2a, { y: 1.3, z: -0.3 }));
  g.children[1].rotation.x = -0.9;
  for (let i = 0; i < 5; i++) { const ph = box(0.3, 0.03, 0.6, i % 2 ? 0xf2f2f2 : 0x111111, { x: -0.2 + (i % 3) * 0.2, y: 1.12 + i * 0.03, z: (i % 2) * 0.1, metalness: 0.6, roughness: 0.2 }); ph.rotation.set(i * 0.2, i * 1.3, 0.3); g.add(ph); }
  const s = poster('apple', 1.6, 0.3); s.position.set(0, 0.6, 0.46); g.add(s);
  return g;
}
