import * as THREE from 'three';
import { batchStatic } from './batch.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Rigged anime characters (VRoid sample avatars, shrunk by tools/shrink_vrm.py), posed procedurally.
const BONES = { hips: 'J_Bip_C_Hips', spine: 'J_Bip_C_Spine', chest: 'J_Bip_C_Chest', neck: 'J_Bip_C_Neck', head: 'J_Bip_C_Head',
  armL: 'J_Bip_L_UpperArm', armR: 'J_Bip_R_UpperArm', foreL: 'J_Bip_L_LowerArm', foreR: 'J_Bip_R_LowerArm', handL: 'J_Bip_L_Hand', handR: 'J_Bip_R_Hand',
  legL: 'J_Bip_L_UpperLeg', legR: 'J_Bip_R_UpperLeg', shinL: 'J_Bip_L_LowerLeg', shinR: 'J_Bip_R_LowerLeg' };
const KEEP = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];
const cache = {};
// decimated ~10k-triangle models by default (visually identical at game distances); ?q=hi loads the full ones
const LO = new URLSearchParams(location.search).get('q') !== 'hi';

function prepare(root) {
  const groups = new Map();
  root.traverse((o) => { if (o.isSkinnedMesh) { const k = o.parent.uuid + o.skeleton.uuid + o.material.uuid; (groups.get(k) || groups.set(k, []).get(k)).push(o); } });
  for (const list of groups.values()) {
    const m0 = list[0];
    const geos = list.map((m) => { const g = m.geometry; g.morphAttributes = {}; for (const n of Object.keys(g.attributes)) if (!KEEP.includes(n)) g.deleteAttribute(n); return g; });
    for (const n of KEEP) if (geos.some((g) => !g.attributes[n])) geos.forEach((g) => g.deleteAttribute(n));
    // decimated models can mix attribute storage between primitives; give them one plain layout so they merge
    if (geos.length > 1) for (const n of KEEP) {
      const as = geos.map((g) => g.attributes[n]); if (!as[0] || as.every((x) => x.array.constructor === as[0].array.constructor && x.normalized === as[0].normalized && x.gpuType === as[0].gpuType && !x.isInterleavedBufferAttribute)) continue;
      for (const g of geos) { const x = g.attributes[n], T = n === 'skinIndex' ? Uint16Array : Float32Array, arr = new T(x.count * x.itemSize); for (let i = 0; i < x.count; i++) for (let k = 0; k < x.itemSize; k++) arr[i * x.itemSize + k] = x.getComponent(i, k); g.setAttribute(n, new THREE.BufferAttribute(arr, x.itemSize)); }
    }
    const mesh = new THREE.SkinnedMesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], m0.material);
    mesh.name = m0.material.name; mesh.frustumCulled = false; mesh.bind(m0.skeleton, m0.bindMatrix);
    m0.parent.add(mesh); for (const m of list) m.parent.remove(m);
  }
  // Only the BONES rig is ever posed, so every other bone (hair, skirt, fingers...) is rigid under its nearest rig
  // ancestor: fold its weights into that ancestor and drop it. ~150 bones per character become ~20.
  const rigNames = new Set(Object.values(BONES)), skels = new Map(), used = new Set(), drop = new Set();
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isSkinnedMesh) (skels.get(o.skeleton) || skels.set(o.skeleton, []).get(o.skeleton)).push(o); });
  for (const [sk, meshes] of skels) {
    const keep = new Set();
    for (const b of sk.bones) if (rigNames.has(b.name)) for (let p = b; p && p.isBone; p = p.parent) keep.add(p);
    if (!keep.size) continue;
    // a bone whose rest pose differs from its bind pose is not a pure passenger: keep it
    const skinM = (b) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[sk.bones.indexOf(b)]), I4 = new THREE.Matrix4();
    for (const b of sk.bones) {
      if (keep.has(b)) continue;
      let p = b.parent; while (p && !keep.has(p)) p = p.parent; if (!p) continue;
      const d = skinM(p).invert().multiply(skinM(b)).elements;
      if (d.some((v, i) => Math.abs(v - I4.elements[i]) > 2e-3)) for (let q = b; q && q.isBone && !keep.has(q); q = q.parent) keep.add(q);
    }
    const kept = sk.bones.filter((b) => keep.has(b)), map = sk.bones.map((b) => { let p = b; while (p && !keep.has(p)) p = p.parent; return Math.max(0, kept.indexOf(p)); });
    const nsk = new THREE.Skeleton(kept, kept.map((b) => sk.boneInverses[sk.bones.indexOf(b)]));
    const done = new Set();
    for (const m of meshes) {
      const g = m.geometry, a = g.attributes.skinIndex;
      if (!done.has(g)) { done.add(g); const arr = new Uint16Array(a.count * 4); for (let i = 0; i < a.count; i++) for (let k = 0; k < 4; k++) arr[i * 4 + k] = map[a.getComponent(i, k)]; g.setAttribute('skinIndex', new THREE.BufferAttribute(arr, 4)); }
      m.bind(nsk, m.bindMatrix);
    }
    for (const b of sk.bones) (keep.has(b) ? used : drop).add(b);
  }
  // skins can share joints, so only detach once every skeleton has been remapped
  for (const b of drop) if (!used.has(b) && !b.children.some((c) => !c.isBone)) b.parent?.remove(b);
  root.traverse((o) => { if (o.isSkinnedMesh) { o.material.color?.multiplyScalar(0.82); if (o.material.transparent) o.material.depthWrite = !/Eye|Brow|Mouth|Highlight/.test(o.material.name) || o.material.depthWrite; } });
  const box = new THREE.Box3().setFromObject(root);
  root.userData.h = box.max.y - box.min.y;
  return root;
}
export function loadAnime(name) {
  return cache[name] ||= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${name}${LO ? '_lo' : ''}.glb`).then((g) => prepare(g.scene)).catch((e) => { console.warn('anime model failed', e); return null; });
}

// Returns a group at once; the rigged model replaces `fallback` when it has loaded.
export function animeChar({ model = 'maid_a', height = 1.7, fallback = null, tint = {}, dress = null, merge = false, shadow = true } = {}) {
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
    if (fallback) { g.remove(fallback); if (g.userData.keep) for (const k of g.userData.keep) g.add(k); fallback.traverse((o) => { o.geometry?.dispose(); for (const x of [].concat(o.material || [])) x.dispose(); }); }
    g.add(m); g.userData.rig = rig; g.userData.model = m; g.userData.t = Math.random() * 6;
    dress?.(rig, m, 1 / s);
    // one mesh per bone and surface instead of one per frill
    const made = [];
    if (merge) for (const b of new Set(Object.values(rig))) {
      const kids = b ? b.children.filter((c) => !c.isBone) : [];
      if (!kids.length) continue;
      const h = new THREE.Group(); b.add(h); for (const c of kids) h.add(c);
      for (const x of batchStatic(h)) { x.castShadow = shadow; x.receiveShadow = true; made.push(x); }
    }
    if (!shadow) m.traverse((o) => { if (o.isMesh) o.userData.noShadow = 1; });
    // face decals never need a shadow pass, and the finest ones are invisible from range
    const fine = [];
    m.traverse((o) => { if (!o.isSkinnedMesh) return; const n = o.material.name; if (/Eye|Brow|Mouth/.test(n)) o.userData.noShadow = 1; if (/Eyeline|Eyelash|Brow|Highlight|EyeExtra/.test(n)) fine.push(o); });
    g.userData.fine = fine;
    g.userData.dispose = () => { own.forEach((x) => x.dispose()); made.forEach((x) => { x.geometry.dispose(); x.material.dispose(); }); m.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose()); };
  });
  return g;
}

const E = new THREE.Euler(), Q = new THREE.Quaternion();
const rot = (b, x, y, z) => { if (b) b.quaternion.copy(b.userData.q0).multiply(Q.setFromEuler(E.set(x, y, z))); };
export function lodAnime(g, far) { const f = g.userData.fine; if (f && g.userData.far !== far) { g.userData.far = far; for (const o of f) o.visible = !far; } }
// pose: moving -> run cycle; aim (0..1) raises the right arm to point forward; dance sways with arms up.
export function animAnime(g, dt, { moving = false, aim = 0, dance = 0, speed = 1 } = {}) {
  const r = g.userData.rig; if (!r) return false;
  const u = g.userData;
  // cadence follows real ground speed so feet don't slide
  const we = g.matrixWorld.elements, v = u.px === undefined || dt <= 0 ? 3 : Math.min(8, Math.hypot(we[12] - u.px, we[14] - u.pz) / dt);
  u.px = we[12]; u.pz = we[14]; u.v = (u.v ?? 3) + (v - (u.v ?? 3)) * Math.min(1, dt * 6);
  u.t += dt * (moving ? 9.5 * speed * Math.min(1.7, Math.max(0.75, u.v / 3.2)) : 2);
  u.mv = (u.mv ?? 0) + ((moving ? 1 : 0) - (u.mv ?? 0)) * Math.min(1, dt * 8);
  const k = u.mv, s = Math.sin(u.t), c = Math.cos(u.t), idle = Math.sin(u.t * 0.5) * (1 - k);
  u.model.position.y = (Math.abs(c) * 0.05 * k + (dance ? Math.abs(Math.sin(u.t * 2)) * 0.06 : 0)) ;
  rot(r.hips, 0.12 * k, s * 0.12 * k + (dance ? Math.sin(u.t * 2) * 0.25 : 0), dance ? Math.sin(u.t * 2) * 0.08 : 0);
  rot(r.spine, 0.1 * k + idle * 0.02, -s * 0.1 * k, 0);
  rot(r.chest, idle * 0.03, -s * 0.08 * k, dance ? -Math.sin(u.t * 2) * 0.1 : 0);
  rot(r.head, -0.08 * k, dance ? Math.sin(u.t) * 0.2 : 0, dance ? Math.sin(u.t * 2) * 0.12 : 0);
  // thigh reaches further forward than back; the knee folds while the leg swings through and is nearly straight on the ground
  const knee = (v) => (0.1 + 1.05 * Math.max(0, v) ** 1.5) * k + 0.05, kc = Math.cos(u.t - 0.1);
  rot(r.legL, (s * 0.6 + 0.04) * k, 0, 0); rot(r.legR, (-s * 0.6 + 0.04) * k, 0, 0);
  rot(r.shinL, knee(kc), 0, 0); rot(r.shinR, knee(-kc), 0, 0);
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

// ---- Outfits for the RPG stages. Bone space: +y up, -z is the character's front. ----
const OFF = { dark: mat(0x15161c, { roughness: 0.5 }), led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40ff60).multiplyScalar(2.5) }), strap: mat(0x2a6ae0), card: mat(0xf4f4f4), wood: mat(0x8a5a2a), gold: mat(0xf2c230, { metalness: 0.6, roughness: 0.35 }), glass: mat(0x0c0c0c), phone: new THREE.MeshBasicMaterial({ color: 0x6aa8ff }) };
const CM = new Map(), cmat = (c, o) => CM.get(c) || CM.set(c, mat(c, o)).get(c);
const put = (bone, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); bone?.add(o); return o; };
const side = (r) => (r.handR.position.x < 0 ? -1 : 1);
function headset(r) {
  put(r.head, geo(THREE.TorusGeometry, 0.112, 0.011, 6, 20, Math.PI), OFF.dark, 0, 0.075, 0.005);
  for (const sx of [-1, 1]) put(r.head, geo(THREE.CylinderGeometry, 0.042, 0.042, 0.034, 14), OFF.dark, sx * 0.112, 0.07, 0.005, 0, 0, Math.PI / 2);
  put(r.head, geo(THREE.CylinderGeometry, 0.005, 0.005, 0.11, 6), OFF.dark, -0.1, 0.03, -0.05, Math.PI / 2, 0, -0.45);
  put(r.head, geo(THREE.SphereGeometry, 0.014, 8, 6), OFF.led, -0.075, 0.03, -0.1);
}
function lanyard(r) {
  for (const sx of [-1, 1]) put(r.chest, geo(THREE.BoxGeometry, 0.012, 0.2, 0.006), OFF.strap, sx * 0.035, 0.04, -0.105, -0.1, 0, sx * 0.18);
  put(r.chest, geo(THREE.BoxGeometry, 0.065, 0.085, 0.006), OFF.card, 0, -0.09, -0.118, -0.1);
}
// tier 0 caller, 1 tech support, 2 team lead
export function callerDress(tier = 0, glasses = false) {
  return (r) => {
    headset(r); lanyard(r);
    if (glasses || tier === 2) { for (const sx of [-1, 1]) put(r.head, geo(THREE.TorusGeometry, 0.024, 0.004, 6, 14), OFF.glass, sx * 0.034, 0.062, -0.092); put(r.head, geo(THREE.BoxGeometry, 0.02, 0.004, 0.004), OFF.glass, 0, 0.066, -0.092); }
    const sg = side(r);
    if (tier === 2) { put(r.handL, geo(THREE.BoxGeometry, 0.02, 0.26, 0.2), OFF.wood, -sg * 0.07, -0.02, -0.03); put(r.handL, geo(THREE.BoxGeometry, 0.006, 0.22, 0.16), OFF.card, -sg * 0.07, -0.02, -0.043); put(r.chest, geo(THREE.BoxGeometry, 0.05, 0.02, 0.006), OFF.gold, 0.06, 0.07, -0.108); }
    else { put(r.handR, geo(THREE.BoxGeometry, 0.012, 0.13, 0.065), OFF.dark, sg * 0.075, 0, -0.02); put(r.handR, geo(THREE.BoxGeometry, 0.004, 0.115, 0.055), OFF.phone, sg * 0.075, 0, -0.028); }
    if (tier === 1) put(r.armL, geo(THREE.CylinderGeometry, 0.045, 0.045, 0.03, 12), cmat(0x40c060), 0, 0, 0, 0, 0, Math.PI / 2).position.x = -sg * 0.08; // "IT" armband
  };
}
// Adventurer kit: cape, pauldrons, belt pouch, staff with a glowing orb.
export function heroDress(color = 0x6a3fb8, orb = 0xffb060) {
  return (r, m) => {
    const c = mat(color, { side: THREE.DoubleSide }), sg = side(r);
    const cape = put(r.chest, geo(THREE.CylinderGeometry, 0.13, 0.26, 0.72, 14, 4, true, -Math.PI / 2 + 0.25, Math.PI - 0.5), c, 0, -0.26, 0.05); cape.rotation.x = 0.12;
    const own = m.parent.userData; own.torso = cape; if (own.clsColor) c.color.set(own.clsColor);
    put(r.chest, geo(THREE.TorusGeometry, 0.075, 0.018, 6, 16), OFF.gold, 0, 0.115, 0, Math.PI / 2);
    for (const b of [r.armL, r.armR]) { const k = b === r.armR ? sg : -sg; put(b, geo(THREE.SphereGeometry, 0.075, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c, k * 0.02, 0.015, 0).scale.set(1.15, 0.8, 1.1); put(b, geo(THREE.TorusGeometry, 0.07, 0.01, 6, 14), OFF.gold, k * 0.02, 0.015, 0, Math.PI / 2); }
    put(r.hips, geo(THREE.TorusGeometry, 0.135, 0.016, 6, 18), OFF.wood, 0, 0.06, 0, Math.PI / 2); put(r.hips, geo(THREE.BoxGeometry, 0.07, 0.08, 0.04), OFF.wood, -0.11, 0, -0.08); put(r.hips, geo(THREE.BoxGeometry, 0.03, 0.03, 0.012), OFF.gold, 0, 0.06, -0.14);
    const st = new THREE.Group(); st.position.set(sg * 0.075, 0, -0.02); st.rotation.z = sg * Math.PI / 2; r.handR.add(st);
    put(st, geo(THREE.CylinderGeometry, 0.014, 0.018, 1.45, 8), OFF.wood, 0, 0, 0, Math.PI / 2 - 0.25);
    const top = new THREE.Group(); top.position.set(0, -0.18, -0.7); st.add(top);
    put(top, geo(THREE.SphereGeometry, 0.055, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(orb).multiplyScalar(2.2) }), 0, 0, 0);
    for (let i = 0; i < 3; i++) put(top, geo(THREE.TorusGeometry, 0.07, 0.007, 6, 16), OFF.gold, 0, 0, 0, i * 1.05, i * 0.9, 0);
  };
}
// Small props for named NPCs.
export function npcDress(kind) {
  return (r) => {
    const sg = side(r);
    if (kind === 'linus') { put(r.head, geo(THREE.SphereGeometry, 0.062, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), cmat(0x7a5a30), 0, -0.005, -0.05).scale.set(1.1, 0.75, 0.7); put(r.handL, geo(THREE.BoxGeometry, 0.02, 0.2, 0.3), OFF.dark, -sg * 0.07, -0.02, -0.03); put(r.chest, geo(THREE.BoxGeometry, 0.1, 0.03, 0.006), cmat(0xffffff), 0, 0.06, -0.125); }
    if (kind === 'elon') { put(r.head, geo(THREE.CylinderGeometry, 0.1, 0.105, 0.05, 16), OFF.dark, 0, 0.165, 0); put(r.head, geo(THREE.BoxGeometry, 0.16, 0.012, 0.1), OFF.dark, 0, 0.145, -0.11); put(r.head, geo(THREE.BoxGeometry, 0.14, 0.03, 0.01), OFF.glass, 0, 0.062, -0.1); }
    if (kind === 'colonel') { put(r.head, geo(THREE.ConeGeometry, 0.028, 0.07, 8), OFF.card, 0, -0.012, -0.085, Math.PI); for (const sx of [-1, 1]) put(r.neck, geo(THREE.ConeGeometry, 0.03, 0.07, 4), OFF.dark, sx * 0.035, 0.005, -0.065, 0, 0, sx * 1.57).scale.z = 0.5; for (const sx of [-1, 1]) put(r.head, geo(THREE.TorusGeometry, 0.026, 0.005, 6, 14), OFF.dark, sx * 0.036, 0.062, -0.094); put(r.handR, geo(THREE.CylinderGeometry, 0.06, 0.045, 0.11, 14), cmat(0xd5121a), sg * 0.08, 0.06, -0.03); }
    if (kind === 'analyst') { lanyard(r); put(r.handR, geo(THREE.BoxGeometry, 0.2, 0.05, 0.05), cmat(0xd5121a), sg * 0.1, 0.02, -0.04); put(r.handR, geo(THREE.BoxGeometry, 0.2, 0.012, 0.035), OFF.dark, sg * 0.1, -0.012, -0.04); }
    if (kind === 'fan') { const h = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a7a).multiplyScalar(2) }); for (const sx of [-1, 1]) put(r.head, geo(THREE.SphereGeometry, 0.03, 10, 8), h, sx * 0.024, 0.33, 0); put(r.head, geo(THREE.ConeGeometry, 0.05, 0.07, 4), h, 0, 0.29, 0, Math.PI, Math.PI / 4).scale.z = 0.6; put(r.handR, geo(THREE.BoxGeometry, 0.012, 0.13, 0.065), OFF.dark, sg * 0.075, 0, -0.02); put(r.handR, geo(THREE.BoxGeometry, 0.004, 0.115, 0.055), h, sg * 0.075, 0, -0.028); }
  };
}
