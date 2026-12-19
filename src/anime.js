import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Rigged anime characters (VRoid sample avatars, shrunk by tools/shrink_vrm.py), posed procedurally.
const BONES = { hips: 'J_Bip_C_Hips', spine: 'J_Bip_C_Spine', chest: 'J_Bip_C_Chest', neck: 'J_Bip_C_Neck', head: 'J_Bip_C_Head',
  armL: 'J_Bip_L_UpperArm', armR: 'J_Bip_R_UpperArm', foreL: 'J_Bip_L_LowerArm', foreR: 'J_Bip_R_LowerArm', handL: 'J_Bip_L_Hand', handR: 'J_Bip_R_Hand',
  legL: 'J_Bip_L_UpperLeg', legR: 'J_Bip_R_UpperLeg', shinL: 'J_Bip_L_LowerLeg', shinR: 'J_Bip_R_LowerLeg' };
const KEEP = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];
const cache = {};

function prepare(root) {
  const groups = new Map();
  root.traverse((o) => { if (o.isSkinnedMesh) { const k = o.parent.uuid + o.skeleton.uuid + o.material.uuid; (groups.get(k) || groups.set(k, []).get(k)).push(o); } });
  for (const list of groups.values()) {
    const m0 = list[0];
    const geos = list.map((m) => { const g = m.geometry; g.morphAttributes = {}; for (const n of Object.keys(g.attributes)) if (!KEEP.includes(n)) g.deleteAttribute(n); return g; });
    const mesh = new THREE.SkinnedMesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], m0.material);
    mesh.name = m0.material.name; mesh.frustumCulled = false; mesh.bind(m0.skeleton, m0.bindMatrix);
    m0.parent.add(mesh); for (const m of list) m.parent.remove(m);
  }
  root.traverse((o) => { if (o.isSkinnedMesh) { o.material.color?.multiplyScalar(0.82); if (o.material.transparent) o.material.depthWrite = !/Eye|Brow|Mouth|Highlight/.test(o.material.name) || o.material.depthWrite; } });
  const box = new THREE.Box3().setFromObject(root);
  root.userData.h = box.max.y - box.min.y;
  return root;
}
export function loadAnime(name) {
  return cache[name] ||= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).then((g) => prepare(g.scene)).catch((e) => { console.warn('anime model failed', e); return null; });
}

// Returns a group at once; the rigged model replaces `fallback` when it has loaded.
export function animeChar({ model = 'maid_a', height = 1.7, fallback = null, tint = {}, dress = null } = {}) {
  const g = new THREE.Group();
  if (fallback) g.add(fallback);
  g.userData.fallback = fallback;
  loadAnime(model).then((tpl) => {
    if (!tpl) return;
    const m = cloneSkinned(tpl), s = height / tpl.userData.h;
    m.scale.setScalar(s); m.rotation.y = Math.PI;
    const rig = {}, own = [];
    for (const [k, n] of Object.entries(BONES)) { rig[k] = m.getObjectByName(n); if (rig[k]) rig[k].userData.q0 = rig[k].quaternion.clone(); }
    m.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      for (const [key, col] of Object.entries(tint)) if (o.material.name.includes(key)) { o.material = o.material.clone(); o.material.color.set(col); own.push(o.material); }
    });
    if (fallback) { g.remove(fallback); if (g.userData.keep) for (const k of g.userData.keep) g.add(k); }
    g.add(m); g.userData.rig = rig; g.userData.model = m; g.userData.t = Math.random() * 6;
    dress?.(rig, m, 1 / s);
    g.userData.dispose = () => { own.forEach((x) => x.dispose()); m.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose()); };
  });
  return g;
}

const E = new THREE.Euler(), Q = new THREE.Quaternion();
const rot = (b, x, y, z) => { if (b) b.quaternion.copy(b.userData.q0).multiply(Q.setFromEuler(E.set(x, y, z))); };
// pose: moving -> run cycle; aim (0..1) raises the right arm to point forward; dance sways with arms up.
export function animAnime(g, dt, { moving = false, aim = 0, dance = 0, speed = 1 } = {}) {
  const r = g.userData.rig; if (!r) return false;
  const u = g.userData; u.t += dt * (moving ? 9.5 * speed : 2);
  u.mv = (u.mv ?? 0) + ((moving ? 1 : 0) - (u.mv ?? 0)) * Math.min(1, dt * 8);
  const k = u.mv, s = Math.sin(u.t), c = Math.cos(u.t), idle = Math.sin(u.t * 0.5) * (1 - k);
  u.model.position.y = (Math.abs(c) * 0.05 * k + (dance ? Math.abs(Math.sin(u.t * 2)) * 0.06 : 0)) ;
  rot(r.hips, 0.12 * k, s * 0.12 * k + (dance ? Math.sin(u.t * 2) * 0.25 : 0), dance ? Math.sin(u.t * 2) * 0.08 : 0);
  rot(r.spine, 0.1 * k + idle * 0.02, -s * 0.1 * k, 0);
  rot(r.chest, idle * 0.03, -s * 0.08 * k, dance ? -Math.sin(u.t * 2) * 0.1 : 0);
  rot(r.head, -0.08 * k, dance ? Math.sin(u.t) * 0.2 : 0, dance ? Math.sin(u.t * 2) * 0.12 : 0);
  rot(r.legL, -s * 0.85 * k, 0, 0); rot(r.legR, s * 0.85 * k, 0, 0);
  rot(r.shinL, Math.max(0, c) * 1.3 * k + 0.05, 0, 0); rot(r.shinR, Math.max(0, -c) * 1.3 * k + 0.05, 0, 0);
  const down = 1.22, up = dance ? 1 : 0, w = Math.sin(u.t * 2);
  rot(r.armL, s * 0.7 * k, 0, down - up * (2.1 + w * 0.25)); rot(r.foreL, 0, 0.5 * k + 0.15 + up * 0.4, 0);
  const a = aim;
  rot(r.armR, (-s * 0.7 * k) * (1 - a), 1.35 * a, -(down - up * (2.1 - w * 0.25)) * (1 - a) - 0.15 * a); rot(r.foreR, 0, -(0.5 * k + 0.15 + up * 0.4) * (1 - a), 0);
  return true;
}

// Maid outfit bolted onto the rig: skirt, apron, bows, frilly headband, cat-ear headset, RGB blaster.
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
const MAID = { white: mat(0xcfcfd6), black: mat(0x15151c, { side: THREE.DoubleSide }), pink: mat(0xff3a7a), inner: mat(0xff9ac0), gun: mat(0x222230), rgb: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3ad8).multiplyScalar(2.5) }) };
const GEO = new Map(), EARS = {};
const geo = (C, ...a) => { let m = GEO.get(C); if (!m) GEO.set(C, (m = {})); return m[a.join()] || (m[a.join()] = new C(...a)); };
export function maidDress(earColor = 0x222222) {
  return (r) => {
    const add = (bone, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); bone?.add(o); return o; };
    const frill = (R, n, y, bone, z = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; add(bone, geo(THREE.SphereGeometry, R * 0.13, 8, 6), MAID.white, Math.sin(a) * R, y, Math.cos(a) * R + z); } };
    add(r.hips, geo(THREE.CylinderGeometry, 0.115, 0.3, 0.3, 24, 1, true), MAID.black, 0, -0.07, 0); // skirt
    frill(0.295, 30, -0.22, r.hips);
    add(r.hips, geo(THREE.CylinderGeometry, 0.125, 0.125, 0.045, 20), MAID.white, 0, 0.075, 0); // waistband
    add(r.hips, geo(THREE.BoxGeometry, 0.2, 0.26, 0.012), MAID.white, 0, -0.07, -0.235, 0.36); // apron skirt
    add(r.spine, geo(THREE.BoxGeometry, 0.15, 0.2, 0.012), MAID.white, 0, 0.1, -0.1, -0.08); // apron bib
    for (const sx of [-1, 1]) add(r.hips, geo(THREE.ConeGeometry, 0.07, 0.17, 4), MAID.white, sx * 0.09, 0.07, 0.135, 0, 0, sx * 1.35).scale.z = 0.4; // back bow
    for (const sx of [-1, 1]) add(r.neck, geo(THREE.ConeGeometry, 0.035, 0.08, 4), MAID.pink, sx * 0.04, -0.01, -0.06, 0, 0, sx * 1.57).scale.z = 0.5; // neck bow
    const hb = add(r.head, geo(THREE.TorusGeometry, 0.105, 0.012, 6, 20, Math.PI), MAID.white, 0, 0.085, -0.005);
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; add(hb, geo(THREE.SphereGeometry, 0.02, 8, 6), MAID.white, Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0); }
    const ear = EARS[earColor] || (EARS[earColor] = mat(earColor));
    for (const sx of [-1, 1]) {
      add(r.head, geo(THREE.ConeGeometry, 0.045, 0.1, 4), ear, sx * 0.075, 0.205, 0, 0, 0, -sx * 0.3);
      add(r.head, geo(THREE.ConeGeometry, 0.026, 0.06, 4), MAID.inner, sx * 0.075, 0.2, -0.014, 0, 0, -sx * 0.3);
      add(r.head, geo(THREE.CylinderGeometry, 0.04, 0.04, 0.03, 12), MAID.gun, sx * 0.108, 0.07, 0.005, 0, 0, Math.PI / 2);
      add(r.head, geo(THREE.TorusGeometry, 0.04, 0.007, 6, 14), MAID.rgb, sx * 0.125, 0.07, 0.005, 0, Math.PI / 2, 0);
    }
    add(r.head, geo(THREE.BoxGeometry, 0.008, 0.008, 0.1), MAID.gun, -0.1, 0.035, -0.05, 0, 0.5, 0); // mic
    const sgn = r.handR.position.x < 0 ? -1 : 1, blaster = new THREE.Group();
    blaster.add(new THREE.Mesh(geo(THREE.BoxGeometry, 0.28, 0.07, 0.045), MAID.gun), new THREE.Mesh(geo(THREE.BoxGeometry, 0.2, 0.012, 0.05), MAID.rgb), new THREE.Mesh(geo(THREE.BoxGeometry, 0.05, 0.1, 0.04), MAID.gun));
    blaster.children[1].position.y = 0.02; blaster.children[2].position.set(-sgn * 0.06, -0.07, 0);
    blaster.position.set(sgn * 0.13, 0.03, 0); r.handR.add(blaster);
  };
}
