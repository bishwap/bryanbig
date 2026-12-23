import * as THREE from 'three';

// Verlet ragdoll: 11 joints held together by sticks, drawn as limbs between the joints.
const J = [[0, 1.68], [0, 1.36], [0, 0.8], [-0.42, 1.05], [-0.46, 0.72], [0.42, 1.05], [0.46, 0.72], [-0.15, 0.42], [-0.15, 0.05], [0.15, 0.42], [0.15, 0.05]];
// [a, b, radius, material key, stiffness]; radius 0 = invisible brace
const S = [[0, 1, 0.07, 'skin', 1], [1, 2, 0.2, 'shirt', 1], [1, 3, 0.085, 'shirt', 1], [3, 4, 0.075, 'skin', 1], [1, 5, 0.085, 'shirt', 1], [5, 6, 0.075, 'skin', 1],
  [2, 7, 0.11, 'pants', 1], [7, 8, 0.1, 'pants', 1], [2, 9, 0.11, 'pants', 1], [9, 10, 0.1, 'pants', 1], [0, 2, 0, null, 0.5], [3, 5, 0, null, 0.3], [7, 9, 0, null, 0.15]];
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8), BALL = new THREE.SphereGeometry(1, 12, 10), UP = new THREE.Vector3(0, 1, 0);
const MATS = new Map(), mat = (c) => MATS.get(c) || (MATS.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })), MATS.get(c));
const d = new THREE.Vector3();

// rigged body: [bone, driven parent, from joint, to joint]; joints with x > 0 are the character's left side
const DRIVE = [['head', null, 1, 0], ['armL', null, 1, 5], ['foreL', 'armL', 5, 6], ['armR', null, 1, 3], ['foreR', 'armR', 3, 4], ['legL', null, 2, 9], ['shinL', 'legL', 9, 10], ['legR', null, 2, 7], ['shinR', 'legR', 7, 8]];
const NEXT = { armL: 'foreL', foreL: 'handL', armR: 'foreR', foreR: 'handR', legL: 'shinL', legR: 'shinR' };
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), qa = new THREE.Quaternion(), qr = new THREE.Quaternion(), qi = new THREE.Quaternion(), mb = new THREE.Matrix4();

// `body`: an animeChar group (the fallen character itself) to pose from the joints instead of drawing sticks.
export function makeRagdoll(scene, { x, z, r = 0, vx = 0, vz = 0, vy = 9, scale = 1, skin = 0xa9744f, shirt = 0xf4f4f4, pants = 0x24283a, hair = 0x0c0c0c, body = null, lift = 0.02 }) {
  const g = new THREE.Group(), cols = { skin, shirt, pants };
  const c = Math.cos(r), s = Math.sin(r), spin = (Math.random() - 0.5) * 14;
  const pts = J.map(([jx, jy]) => {
    const p = new THREE.Vector3(x + jx * c * scale, jy * scale + 0.1, z - jx * s * scale);
    // upper body gets thrown harder than the feet so the body tumbles
    const k = 0.55 + jy * 0.55, v = new THREE.Vector3(vx * k + (Math.random() - 0.5) * 5 + jx * spin * c, vy * (0.7 + jy * 0.35) + Math.random() * 3, vz * k + (Math.random() - 0.5) * 5 - jx * spin * s);
    return { p, o: p.clone().addScaledVector(v, -1 / 60), g: ((jy > 1.5 ? 0.26 : jy > 0.7 && !jx ? 0.2 : 0.11) + (body ? lift : 0)) * scale };
  });
  const sticks = S.map(([a, b, rad, key, st]) => {
    let m = null;
    if (rad) { m = new THREE.Mesh(CYL, mat(cols[key])); m.castShadow = true; g.add(m); }
    return { a: pts[a], b: pts[b], len: pts[a].p.distanceTo(pts[b].p), rad: rad * scale, st, m };
  });
  const head = new THREE.Mesh(BALL, mat(skin)), hairM = new THREE.Mesh(BALL, mat(hair));
  head.scale.setScalar(0.235 * scale); hairM.scale.setScalar(0.25 * scale); g.add(head, hairM);
  scene.add(g);
  let rest = null;
  if (body) {
    for (const c of body.children) if (c !== body.userData.model && c !== body.userData.fallback) c.visible = false; // name tags, bubbles
    body.position.set(x, 0, z); body.rotation.set(0, r, 0); body.scale.setScalar(scale); scene.add(body);
  }
  const bind = () => {
    const rig = body.userData.rig, m = body.userData.model; if (!rig || !m) return;
    const keep = [body.position.clone(), body.quaternion.clone(), body.scale.x];
    body.position.set(0, 0, 0); body.quaternion.identity(); body.scale.setScalar(1); m.position.y = 0;
    for (const b of Object.values(rig)) if (b) b.quaternion.copy(b.userData.q0);
    body.updateMatrixWorld(true);
    const wp = (b) => b.getWorldPosition(new THREE.Vector3()), wq = (b) => b.getWorldQuaternion(new THREE.Quaternion());
    rest = { hips: wp(rig.hips), d: [] };
    for (const [k, par, a, b] of DRIVE) {
      const bone = rig[k]; if (!bone) continue;
      const nx = rig[NEXT[k]];
      const dir = k === 'head' ? new THREE.Vector3(0, 1, 0) : nx ? wp(nx).sub(wp(bone)).normalize() : new THREE.Vector3(0, -1, 0);
      rest.d.push({ k, bone, par, a: pts[a].p, b: pts[b].p, dir, q: wq(bone), pq: wq(bone.parent), mq: new THREE.Quaternion() });
    }
    body.position.copy(keep[0]); body.quaternion.copy(keep[1]); body.scale.setScalar(keep[2]);
    g.visible = false;
  };
  const pose = (k) => {
    va.subVectors(pts[1].p, pts[2].p).normalize();                       // up the spine
    vb.subVectors(pts[5].p, pts[3].p); vb.addScaledVector(va, -vb.dot(va)).normalize(); // character's left
    vc.crossVectors(vb, va);
    qr.setFromRotationMatrix(mb.makeBasis(vb, va, vc)); qi.copy(qr).invert();
    body.quaternion.copy(qr); body.scale.setScalar(scale * k);
    body.position.copy(rest.hips).multiplyScalar(-scale * k).applyQuaternion(qr).add(pts[2].p);
    for (const o of rest.d) {
      va.subVectors(o.b, o.a).normalize().applyQuaternion(qi);
      o.mq.setFromUnitVectors(o.dir, va).multiply(o.q);
      const pq = o.par ? rest.d.find((x) => x.k === o.par).mq : o.pq;
      o.bone.quaternion.copy(qa.copy(pq).invert()).multiply(o.mq);
    }
  };
  const drop = () => { scene.remove(g); if (body) { scene.remove(body); body.userData.dispose?.(); } };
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
      const fade = t > 4.5 ? Math.max(0.01, 5.5 - t) : 1;
      if (t > 4.5) { g.scale.setScalar(fade); g.position.copy(pts[1].p).multiplyScalar(1 - fade); }
      if (body) { if (!rest) bind(); if (rest) pose(fade); }
      if (t > 5.5) { drop(); return false; }
      return true;
    },
    remove: drop,
    chest: pts[1].p,
  };
}
