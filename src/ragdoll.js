import * as THREE from 'three';

// Verlet ragdoll: 11 joints held together by sticks, drawn as limbs between the joints.
const J = [[0, 1.68], [0, 1.36], [0, 0.8], [-0.42, 1.05], [-0.46, 0.72], [0.42, 1.05], [0.46, 0.72], [-0.15, 0.42], [-0.15, 0.05], [0.15, 0.42], [0.15, 0.05]];
// [a, b, radius, material key, stiffness]; radius 0 = invisible brace
const S = [[0, 1, 0.07, 'skin', 1], [1, 2, 0.2, 'shirt', 1], [1, 3, 0.085, 'shirt', 1], [3, 4, 0.075, 'skin', 1], [1, 5, 0.085, 'shirt', 1], [5, 6, 0.075, 'skin', 1],
  [2, 7, 0.11, 'pants', 1], [7, 8, 0.1, 'pants', 1], [2, 9, 0.11, 'pants', 1], [9, 10, 0.1, 'pants', 1], [0, 2, 0, null, 0.5], [3, 5, 0, null, 0.3], [7, 9, 0, null, 0.15]];
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8), BALL = new THREE.SphereGeometry(1, 12, 10), UP = new THREE.Vector3(0, 1, 0);
const MATS = new Map(), mat = (c) => MATS.get(c) || (MATS.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })), MATS.get(c));
const d = new THREE.Vector3();

export function makeRagdoll(scene, { x, z, r = 0, vx = 0, vz = 0, vy = 9, scale = 1, skin = 0xa9744f, shirt = 0xf4f4f4, pants = 0x24283a, hair = 0x0c0c0c }) {
  const g = new THREE.Group(), cols = { skin, shirt, pants };
  const c = Math.cos(r), s = Math.sin(r), spin = (Math.random() - 0.5) * 14;
  const pts = J.map(([jx, jy]) => {
    const p = new THREE.Vector3(x + jx * c * scale, jy * scale + 0.1, z - jx * s * scale);
    // upper body gets thrown harder than the feet so the body tumbles
    const k = 0.55 + jy * 0.55, v = new THREE.Vector3(vx * k + (Math.random() - 0.5) * 5 + jx * spin * c, vy * (0.7 + jy * 0.35) + Math.random() * 3, vz * k + (Math.random() - 0.5) * 5 - jx * spin * s);
    return { p, o: p.clone().addScaledVector(v, -1 / 60), g: (jy > 1.5 ? 0.26 : jy > 0.7 && !jx ? 0.2 : 0.11) * scale };
  });
  const sticks = S.map(([a, b, rad, key, st]) => {
    let m = null;
    if (rad) { m = new THREE.Mesh(CYL, mat(cols[key])); m.castShadow = true; g.add(m); }
    return { a: pts[a], b: pts[b], len: pts[a].p.distanceTo(pts[b].p), rad: rad * scale, st, m };
  });
  const head = new THREE.Mesh(BALL, mat(skin)), hairM = new THREE.Mesh(BALL, mat(hair));
  head.scale.setScalar(0.235 * scale); hairM.scale.setScalar(0.25 * scale); g.add(head, hairM);
  scene.add(g);
  let t = 0, acc = 0;
  const step = (h) => {
    for (const q of pts) {
      const nx = q.p.x + (q.p.x - q.o.x) * 0.992, ny = q.p.y + (q.p.y - q.o.y) * 0.992 - 24 * h * h, nz = q.p.z + (q.p.z - q.o.z) * 0.992;
      q.o.copy(q.p); q.p.set(nx, ny, nz);
      if (q.p.y < q.g) { q.p.y = q.g; q.o.y = q.p.y + (q.p.y - q.o.y) * 0.35; q.o.x = q.p.x - (q.p.x - q.o.x) * 0.72; q.o.z = q.p.z - (q.p.z - q.o.z) * 0.72; }
    }
    for (let i = 0; i < 5; i++) for (const k of sticks) {
      d.subVectors(k.b.p, k.a.p); const l = d.length() || 1e-4, f = (l - k.len) / l * 0.5 * k.st;
      k.a.p.addScaledVector(d, f); k.b.p.addScaledVector(d, -f);
    }
  };
  return {
    update(dt) {
      t += dt; acc = Math.min(acc + dt, 0.1);
      while (acc > 1 / 60) { step(1 / 60); acc -= 1 / 60; }
      for (const k of sticks) {
        if (!k.m) continue;
        d.subVectors(k.b.p, k.a.p); const l = d.length() || 1e-4;
        k.m.position.copy(k.a.p).addScaledVector(d, 0.5); k.m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); k.m.scale.set(k.rad, l, k.rad);
      }
      head.position.copy(pts[0].p); d.subVectors(pts[0].p, pts[1].p).normalize(); hairM.position.copy(pts[0].p).addScaledVector(d, 0.03 * scale);
      if (t > 4.5) { const k = Math.max(0.01, 5.5 - t); g.scale.setScalar(k); g.position.copy(pts[1].p).multiplyScalar(1 - k); }
      if (t > 5.5) { scene.remove(g); return false; }
      return true;
    },
    remove() { scene.remove(g); },
    chest: pts[1].p,
  };
}
