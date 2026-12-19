import * as THREE from 'three';

export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function textSprite(text, { color = '#fff', size = 0.5, stroke = '#000', font = 'bold 44px system-ui,sans-serif', wide = 1 } = {}) {
  const tex = canvasTex(512 * wide, 72, (g, w, h) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = stroke; g.strokeText(text, w / 2, h / 2, w - 12);
    g.fillStyle = color; g.fillText(text, w / 2, h / 2, w - 12);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(size * 7.1 * wide, size, 1); s.renderOrder = 10;
  return s;
}

const emojiCache = new Map();
export function emojiTex(e) {
  if (!emojiCache.has(e)) {
    emojiCache.set(e, canvasTex(128, 128, (g) => {
      g.font = '100px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 72);
    }));
  }
  return emojiCache.get(e);
}
export function emojiSprite(e, size = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(e), transparent: true }));
  s.scale.set(size, size, 1);
  return s;
}

export function box(w, h, d, color, { x = 0, y = 0, z = 0, emissive = 0, map = null, normalMap = null, roughness = 0.82, metalness = 0.02, glow = 2.2 } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: emissive ? glow : 1, map, normalMap, roughness, metalness }));
  m.position.set(x, y, z);
  return m;
}

// Stylised humanoid built from capsules. Faces +Z. Returns group with animatable limbs in userData.
export function makeDude({ skin = 0xe8b890, shirt = 0x3366cc, pants = 0x222233, hair = 0x221100, hat = null, tie = null, scale = 1, face = null } = {}) {
  const g = new THREE.Group();
  const M = (color, r = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: 0.02, ...extra });
  const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  const skinM = M(skin, 0.6), shirtM = M(shirt, 0.8), pantsM = M(pants, 0.85), hairM = M(hair, 0.9), shoeM = M(0x141418, 0.5);
  const torso = mesh(new THREE.CapsuleGeometry(0.25, 0.3, 6, 16), shirtM, 0, 1.1, 0); torso.scale.set(1.22, 1, 0.78);
  const hips = mesh(new THREE.SphereGeometry(0.27, 14, 10), pantsM, 0, 0.8, 0); hips.scale.set(1.12, 0.7, 0.78);
  const neck = mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 10), skinM, 0, 1.46, 0);
  const head = mesh(new THREE.SphereGeometry(0.235, 20, 16), skinM, 0, 1.68, 0); head.scale.set(0.95, 1.05, 1);
  const hairT = mesh(new THREE.SphereGeometry(0.25, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hairM, 0, 1.7, -0.02); hairT.scale.set(0.98, 1.05, 1.04);
  g.add(torso, hips, neck, head, hairT);
  const eyeW = M(0xffffff, 0.3), eyeB = M(0x101014, 0.3);
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(0.042, 10, 8), eyeW, sx * 0.085, 1.71, 0.2), mesh(new THREE.SphereGeometry(0.024, 8, 6), eyeB, sx * 0.085, 1.71, 0.236));
    g.add(mesh(new THREE.BoxGeometry(0.08, 0.018, 0.02), hairM, sx * 0.085, 1.775, 0.215));
  }
  g.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), skinM, 0, 1.655, 0.235));
  if (tie) g.add(mesh(new THREE.BoxGeometry(0.09, 0.46, 0.02), M(tie, 0.5), 0, 1.14, 0.2), mesh(new THREE.BoxGeometry(0.3, 0.1, 0.03), M(0xf4f4f4), 0, 1.4, 0.17));
  if (hat) {
    const hm = M(hat, 0.8);
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.255, 0.2, 18), hm, 0, 1.92, 0), mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20), hm, 0, 1.83, 0));
  }
  if (face) { const f = emojiSprite(face, 0.5); f.position.set(0, 1.66, 0.3); g.add(f); }
  const limb = (x, y, mat, r, len, endMat, foot) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    p.add(mesh(new THREE.CapsuleGeometry(r, len - r * 2, 4, 10), mat, 0, -len / 2, 0));
    if (foot) p.add(mesh(new THREE.BoxGeometry(r * 2.2, 0.12, r * 3.6), endMat, 0, -len + 0.04, r * 0.9));
    else p.add(mesh(new THREE.SphereGeometry(r * 1.05, 10, 8), endMat, 0, -len + 0.02, 0));
    g.add(p); return p;
  };
  const armL = limb(-0.39, 1.36, shirtM, 0.085, 0.66, skinM), armR = limb(0.39, 1.36, shirtM, 0.085, 0.66, skinM);
  const legL = limb(-0.15, 0.74, pantsM, 0.11, 0.72, shoeM, true), legR = limb(0.15, 0.74, pantsM, 0.11, 0.72, shoeM, true);
  g.userData = { armL, armR, legL, legR, torso, t: Math.random() * 9 };
  g.scale.setScalar(scale);
  return g;
}
export function animDude(g, dt, moving, action = 0) {
  const u = g.userData; if (!u.legL) return;
  u.t += dt * (moving ? 11 : 2);
  const s = moving ? Math.sin(u.t) * 0.7 : 0;
  u.legL.rotation.x = s; u.legR.rotation.x = -s;
  u.armL.rotation.x = -s * 0.8; u.armR.rotation.x = action ? -1.5 : s * 0.8;
  if (u.torso) u.torso.position.y = 1.1 + (moving ? Math.abs(Math.sin(u.t)) * 0.03 : Math.sin(u.t) * 0.008);
}

// World collision: axis-aligned boxes {x0,x1,z0,z1,h}. Push circle out of boxes.
export function collide(p, r, boxes, feetY = 0) {
  for (const b of boxes) {
    if (feetY >= b.h - 0.05) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
    let dx = p.x - cx, dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2); p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r;
    } else {
      const l = p.x - b.x0, ri = b.x1 - p.x, n = p.z - b.z0, f = b.z1 - p.z, m = Math.min(l, ri, n, f);
      if (m === l) p.x = b.x0 - r; else if (m === ri) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r;
    }
  }
}

// Ray vs boxes (slab test). Returns nearest t or maxT.
export function rayBoxes(ox, oy, oz, dx, dy, dz, boxes, maxT = 200) {
  let best = maxT;
  for (const b of boxes) {
    let t0 = 0, t1 = best;
    const sl = (o, d, lo, hi) => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
      let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c); return t0 <= t1;
    };
    if (sl(ox, dx, b.x0, b.x1) && sl(oy, dy, 0, b.h) && sl(oz, dz, b.z0, b.z1) && t0 < best) best = t0;
  }
  if (dy < -1e-6) { const t = -oy / dy; if (t > 0 && t < best) best = t; }
  return best;
}
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return -1;
  const disc = b * b - c; if (disc < 0) return -1;
  return Math.max(0, -b - Math.sqrt(disc));
}

// Adds a solid box to the scene and to the collision list.
export function wall(scene, boxes, x, z, w, d, h, color, opts = {}) {
  const m = box(w, h, d, color, { x, y: h / 2, z, ...opts });
  scene.add(m); boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
  return m;
}

// Over-bright colour so the bloom pass picks it up.
export const hdr = (c, k = 2.5) => new THREE.Color(c).multiplyScalar(k);

// Short-lived visual effects.
export class FX {
  constructor(scene) { this.scene = scene; this.list = []; }
  add(obj, life, update) { this.scene.add(obj); this.list.push({ obj, life, max: life, update }); return obj; }
  text(str, x, y, z, color = '#ffdd33', size = 0.6) {
    const s = textSprite(str, { color, size });
    s.position.set(x, y, z);
    this.add(s, 0.9, (o, k, dt) => { o.position.y += dt * 1.6; o.material.opacity = k; });
  }
  burst(x, y, z, color, n = 8, speed = 5, size = 0.14) {
    const geo = new THREE.BoxGeometry(size, size, size), mat = new THREE.MeshBasicMaterial({ color: hdr(color, 2.4) });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      const v = new THREE.Vector3(rand(-1, 1), rand(0.2, 1.4), rand(-1, 1)).multiplyScalar(speed);
      this.add(m, rand(0.4, 0.8), (o, k, dt) => { v.y -= 14 * dt; o.position.addScaledVector(v, dt); o.rotation.x += dt * 9; o.scale.setScalar(k); });
    }
  }
  beam(a, b, color, life = 0.08, width = 0.04) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, width, len), new THREE.MeshBasicMaterial({ color: hdr(color, 3), transparent: true }));
    m.position.copy(a).addScaledVector(d, 0.5); m.lookAt(b);
    this.add(m, life, (o, k) => { o.material.opacity = k; });
  }
  ring(x, z, r, color, life, onEnd) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.92, r, 40), new THREE.MeshBasicMaterial({ color: hdr(color, 2.2), transparent: true, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.06, z);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
    fill.position.z = 0.01; m.add(fill);
    this.add(m, life, (o, k) => { fill.scale.setScalar(1 - k); if (k <= 0.02 && onEnd) { onEnd(); onEnd = null; } });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]; f.life -= dt;
      f.update?.(f.obj, Math.max(0, f.life / f.max), dt);
      if (f.life <= 0) { this.scene.remove(f.obj); this.list.splice(i, 1); }
    }
  }
}
