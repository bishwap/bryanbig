import * as THREE from 'three';
import { clamp, rand, hdr } from './util.js';
import { glowTex } from './gfx.js';

// First-person weapons: four detailed models, gloved hands, shell casings, muzzle flash and a reload choreographed per gun.
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.85, ...o });
const MAT = {
  steel: M(0x23262c), dark: M(0x101216, { roughness: 0.5 }), chrome: M(0xd8dde4, { roughness: 0.15, metalness: 1 }), white: M(0xf2f0ea, { roughness: 0.3, metalness: 0.2 }),
  red: M(0xd5121a, { roughness: 0.35, metalness: 0.3 }), wood: M(0x7a4520, { roughness: 0.5, metalness: 0.05 }), woodD: M(0x5a3214, { roughness: 0.55, metalness: 0.05 }),
  olive: M(0x4d5a36, { roughness: 0.6, metalness: 0.15 }), brass: M(0xd9a441, { roughness: 0.25, metalness: 1 }), glove: M(0x15171c, { roughness: 0.8, metalness: 0 }),
  knuckle: M(0xe8601c, { roughness: 0.5, metalness: 0.1 }), sleeve: M(0x2f4a36, { roughness: 0.9, metalness: 0 }),
  orange: new THREE.MeshBasicMaterial({ color: hdr(0xff6a1a, 2.6) }), cyan: new THREE.MeshBasicMaterial({ color: hdr(0x4ad8ff, 2.2) }), pink: new THREE.MeshBasicMaterial({ color: hdr(0xff3a9a, 2.4) }),
};
// Side profile (forward, up) extruded across the gun's width with a small bevel. Forward is -Z.
function prof(pts, w, mat, bevel = 0.004) {
  const s = new THREE.Shape(pts.map(([f, y]) => new THREE.Vector2(f, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -(w - bevel * 2) / 2);
  const m = new THREE.Mesh(g, mat); m.rotation.y = Math.PI / 2; return m;
}
const cyl = (r, f0, f1, y, mat, x = 0, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, f1 - f0, 20), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, -(f0 + f1) / 2); return m; };
const bx = (w, h, l, f, y, mat, x = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat); m.position.set(x, y, -f); return m; };
const grp = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };

function usp() {
  const g = new THREE.Group();
  const slide = grp(prof([[-0.075, 0.002], [-0.075, 0.03], [-0.065, 0.038], [0.15, 0.038], [0.158, 0.03], [0.158, 0.002]], 0.03, MAT.white),
    bx(0.031, 0.006, 0.2, 0.04, 0.012, MAT.red), bx(0.006, 0.008, 0.012, -0.06, 0.042, MAT.dark), bx(0.004, 0.008, 0.008, 0.145, 0.042, MAT.pink), bx(0.0315, 0.016, 0.03, 0.05, 0.03, MAT.chrome));
  for (let i = 0; i < 6; i++) slide.add(bx(0.0315, 0.022, 0.003, -0.066 + i * 0.008, 0.02, MAT.dark));
  const frame = prof([[-0.078, 0.002], [0.15, 0.002], [0.15, -0.018], [0.06, -0.02], [0.045, -0.034], [-0.012, -0.034], [-0.04, -0.13], [-0.092, -0.122], [-0.082, -0.04]], 0.027, MAT.steel);
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 8, 20, Math.PI), MAT.steel); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -0.032, -0.03);
  const mag = grp(bx(0.02, 0.105, 0.03, 0, -0.045, MAT.chrome), bx(0.024, 0.008, 0.036, 0.002, -0.1, MAT.red)); mag.position.set(0, -0.03, 0.058); mag.rotation.x = 0.19;
  g.add(slide, frame, guard, mag, cyl(0.0165, 0.158, 0.31, 0.02, MAT.dark), cyl(0.018, 0.17, 0.18, 0.02, MAT.red), cyl(0.018, 0.29, 0.3, 0.02, MAT.red), bx(0.006, 0.022, 0.006, 0.012, -0.022, MAT.chrome), bx(0.029, 0.07, 0.03, -0.062, -0.08, MAT.red));
  return { g, mag, slide, muzzle: 0.32, my: 0.02, port: [0.02, 0.035, -0.05], spin: 'x', turns: 2, left: [-0.02, -0.09, 0.05], shell: 0.6, flash: 0.9 };
}
function ak() {
  const g = new THREE.Group();
  const rec = prof([[-0.06, -0.03], [-0.06, 0.03], [0.23, 0.03], [0.23, -0.03]], 0.04, MAT.steel);
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.27, 16, 1, false, -Math.PI / 2, Math.PI), MAT.dark); cover.rotation.x = -Math.PI / 2; cover.position.set(0, 0.03, -0.075);
  const stock = prof([[-0.06, 0.028], [-0.31, 0.012], [-0.33, -0.075], [-0.3, -0.08], [-0.06, -0.028]], 0.036, MAT.wood, 0.008);
  const grip = prof([[-0.02, -0.03], [0.012, -0.03], [-0.012, -0.125], [-0.055, -0.118]], 0.03, MAT.woodD, 0.007);
  const hand = prof([[0.23, -0.028], [0.42, -0.022], [0.42, 0.012], [0.23, 0.012]], 0.042, MAT.wood, 0.01);
  const bolt = grp(cyl(0.006, 0.12, 0.15, 0.012, MAT.chrome, 0.026), bx(0.012, 0.012, 0.012, 0.135, 0.012, MAT.chrome, 0.034));
  const mag = new THREE.Group(); mag.position.set(0, -0.03, -0.13);
  for (let i = 0; i < 6; i++) { const s = bx(0.026, 0.036, 0.058, 0, 0, i === 5 ? MAT.woodD : MAT.dark); const a = 0.1 + i * 0.1; s.position.set(0, -0.016 - i * 0.031, -i * i * 0.0038); s.rotation.x = a; mag.add(s); }
  g.add(rec, cover, stock, grip, hand, bolt, mag, cyl(0.011, 0.23, 0.46, 0.028, MAT.dark), cyl(0.0085, 0.23, 0.62, 0.002, MAT.steel), cyl(0.013, 0.62, 0.67, 0.002, MAT.dark, 0, 0.011),
    bx(0.008, 0.045, 0.012, 0.57, 0.022, MAT.steel), bx(0.03, 0.012, 0.03, 0.2, 0.046, MAT.dark), bx(0.044, 0.004, 0.16, 0.325, -0.005, MAT.orange), bx(0.03, 0.03, 0.02, 0.46, 0.015, MAT.steel),
    bx(0.041, 0.012, 0.05, -0.31, -0.03, MAT.dark));
  const tg = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 8, 16, Math.PI), MAT.steel); tg.rotation.set(0, Math.PI / 2, Math.PI); tg.position.set(0, -0.03, -0.04); g.add(tg);
  return { g, mag, slide: bolt, muzzle: 0.69, my: 0.002, port: [0.03, 0.02, -0.12], spin: 'z', turns: 1, left: [-0.01, -0.045, -0.33], shell: 1, flash: 1.3, off: -0.1 };
}
function awp() {
  const g = new THREE.Group();
  const body = prof([[-0.4, 0.028], [-0.41, -0.085], [-0.33, -0.095], [-0.24, -0.04], [-0.13, -0.042], [-0.1, -0.11], [-0.055, -0.108], [-0.03, -0.036], [0.3, -0.03], [0.34, -0.005], [0.34, 0.022], [-0.1, 0.034]], 0.046, MAT.olive, 0.009);
  const hole = bx(0.05, 0.03, 0.07, -0.19, -0.012, MAT.dark);
  const bolt = grp(cyl(0.007, -0.08, 0.02, 0.03, MAT.chrome), cyl(0.004, 0, 0.012, 0.03, MAT.chrome, 0.03), new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), MAT.dark));
  bolt.children[1].rotation.set(0, 0, Math.PI / 2); bolt.children[1].position.set(0.025, 0.03, -0.006); bolt.children[2].position.set(0.045, 0.03, -0.006);
  const mag = grp(bx(0.03, 0.06, 0.07, 0, -0.03, MAT.dark), bx(0.034, 0.008, 0.074, 0, -0.06, MAT.cyan)); mag.position.set(0, -0.03, -0.1);
  const scope = grp(cyl(0.017, -0.04, 0.26, 0.085, MAT.dark), cyl(0.028, 0.2, 0.3, 0.085, MAT.dark, 0, 0.019), cyl(0.024, -0.12, -0.04, 0.085, MAT.dark, 0, 0.018), cyl(0.0255, 0.299, 0.301, 0.085, MAT.cyan), cyl(0.021, -0.121, -0.119, 0.085, MAT.steel),
    bx(0.014, 0.03, 0.02, 0.02, 0.055, MAT.steel), bx(0.014, 0.03, 0.02, 0.16, 0.055, MAT.steel), cyl(0.008, 0.08, 0.1, 0.108, MAT.chrome));
  scope.children[7].rotation.set(0, 0, 0); scope.children[7].position.set(0, 0.108, -0.09);
  g.add(body, hole, bolt, mag, scope, cyl(0.0115, 0.3, 0.74, 0.008, MAT.steel, 0, 0.009), cyl(0.017, 0.74, 0.8, 0.008, MAT.dark), bx(0.006, 0.006, 0.22, 0.42, -0.022, MAT.steel, 0.012), bx(0.006, 0.006, 0.22, 0.42, -0.022, MAT.steel, -0.012),
    bx(0.047, 0.004, 0.3, 0.12, -0.012, MAT.orange), bx(0.048, 0.1, 0.012, -0.405, -0.03, MAT.dark));
  for (let i = 0; i < 5; i++) g.add(cyl(0.0125, 0.36 + i * 0.07, 0.39 + i * 0.07, 0.008, MAT.dark));
  return { g, mag, slide: bolt, muzzle: 0.82, my: 0.008, port: [0.03, 0.03, -0.02], spin: 'y', turns: 1, left: [-0.01, -0.05, -0.26], shell: 1.5, flash: 2, off: -0.17 };
}
function aug() {
  const g = new THREE.Group();
  const body = prof([[-0.33, 0.03], [-0.34, -0.07], [-0.3, -0.088], [-0.2, -0.075], [-0.1, -0.045], [0.02, -0.036], [0.2, -0.03], [0.27, -0.008], [0.27, 0.026], [0.05, 0.04], [-0.2, 0.04]], 0.05, MAT.white, 0.01);
  const grip = prof([[-0.035, -0.035], [0.008, -0.035], [-0.02, -0.13], [-0.068, -0.124]], 0.032, MAT.dark, 0.008);
  const fore = prof([[0.165, -0.03], [0.2, -0.03], [0.192, -0.125], [0.165, -0.125]], 0.03, MAT.dark, 0.007);
  const mag = grp(bx(0.03, 0.14, 0.058, 0, -0.07, MAT.steel), bx(0.032, 0.1, 0.01, 0.03, -0.07, MAT.cyan), bx(0.034, 0.01, 0.064, 0, -0.142, MAT.dark)); mag.position.set(0, -0.06, 0.2); mag.rotation.x = -0.1;
  const handle = grp(bx(0.016, 0.014, 0.03, 0.19, 0.03, MAT.chrome, -0.031), cyl(0.006, 0.18, 0.2, 0.03, MAT.red, -0.042));
  const optic = grp(cyl(0.02, -0.03, 0.15, 0.092, MAT.dark), cyl(0.026, 0.12, 0.17, 0.092, MAT.dark, 0, 0.021), cyl(0.0235, 0.169, 0.171, 0.092, MAT.cyan), cyl(0.019, -0.031, -0.029, 0.092, MAT.pink),
    bx(0.014, 0.04, 0.02, 0, 0.06, MAT.dark), bx(0.014, 0.04, 0.02, 0.11, 0.06, MAT.dark));
  g.add(body, grip, fore, mag, handle, optic, bx(0.02, 0.008, 0.12, 0.03, -0.128, MAT.dark), bx(0.02, 0.095, 0.008, 0.088, -0.082, MAT.dark), bx(0.022, 0.012, 0.3, 0.06, 0.044, MAT.dark),
    cyl(0.011, 0.27, 0.5, 0.008, MAT.steel), cyl(0.016, 0.5, 0.57, 0.008, MAT.dark), cyl(0.013, 0.27, 0.33, 0.008, MAT.dark), bx(0.004, 0.022, 0.06, -0.15, 0.012, MAT.dark, 0.026),
    bx(0.052, 0.1, 0.014, -0.338, -0.022, MAT.dark), bx(0.0515, 0.005, 0.24, -0.02, -0.002, MAT.orange), bx(0.0515, 0.03, 0.005, -0.25, -0.02, MAT.cyan), bx(0.006, 0.02, 0.006, -0.005, -0.05, MAT.chrome));
  for (let i = 0; i < 4; i++) g.add(bx(0.0515, 0.018, 0.004, -0.29 + i * 0.012, 0.012, MAT.dark));
  return { g, mag, slide: handle, muzzle: 0.58, my: 0.008, port: [0.03, 0.015, 0.15], left: [-0.012, -0.1, -0.185], shell: 0.9, flash: 1.1, off: -0.1 };
}
function hand(side) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), MAT.glove); palm.scale.set(0.95, 1.15, 0.75);
  g.add(palm);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.038, 4, 8), MAT.glove); f.position.set(-side * 0.02, 0.022 - i * 0.017, -0.012); f.rotation.set(0.3, 0, side * 1.25); g.add(f); const k = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), MAT.knuckle); k.position.set(-side * 0.004, 0.026 - i * 0.017, -0.027); g.add(k); }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 4, 8), MAT.glove); th.position.set(-side * 0.012, 0.04, 0.01); th.rotation.set(0.6, 0, side * 0.9); g.add(th);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 14), MAT.knuckle); cuff.position.set(side * 0.01, -0.045, 0.02); cuff.rotation.x = -0.5; g.add(cuff);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.42, 6, 14), MAT.sleeve); arm.position.set(side * 0.05, -0.22, 0.16); arm.rotation.set(-0.62, 0, side * 0.2); g.add(arm);
  return g;
}

export function makeViewmodel() {
  const root = new THREE.Group(), pivot = new THREE.Group(), fxg = new THREE.Group();
  const guns = { usp: usp(), ak: ak(), awp: awp(), aug: aug() };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // per gun: kick (pitch, back, roll, recovery), where the off hand holds a magazine, reload sound cues
  const TUNE = {
    usp: { k: [0.2, 0.022, 0.02, 9], grab: V(-0.012, -0.135, 0.03), ev: [[0.14, 'magout'], [0.62, 'magin'], [0.74, 'rack']], drop: [0.14, -0.7, -0.1, 0.15] },
    ak: { k: [0.05, 0.028, 0.035, 11], grab: V(-0.012, -0.2, -0.04), ev: [[0.2, 'magout'], [0.54, 'magin'], [0.72, 'rack']], drop: [0.2, -0.25, -0.2, -1.1] },
    awp: { k: [0.26, 0.075, 0.03, 3.6], grab: V(-0.012, -0.1, 0), ev: [[0.17, 'rack'], [0.27, 'magout'], [0.62, 'magin'], [0.76, 'rack']] },
    aug: { k: [0.035, 0.02, 0.02, 12], grab: V(-0.012, -0.17, 0.01), ev: [[0.2, 'magout'], [0.59, 'magin'], [0.74, 'rack']] },
  };
  for (const k in guns) { const G = guns[k]; Object.assign(G, TUNE[k]); G.magRest = G.mag.position.clone(); G.magRot = G.mag.rotation.x; G.slideRest = G.slide.position.clone(); G.leftV = V(...G.left); G.g.visible = false; pivot.add(G.g); }
  const hR = hand(1), hL = hand(-1), RH = V(0.012, -0.075, 0.045), OFF = V(-0.09, -0.42, 0.14);
  pivot.add(hR, hL); root.add(pivot, fxg);
  const glow = glowTex();
  const flashM = new THREE.MeshBasicMaterial({ color: hdr(0xffc050, 6), map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const flash = grp(new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), flashM), new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), flashM), new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.5), flashM), new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.14), flashM));
  flash.children[3].rotation.y = Math.PI / 2; flash.children[3].position.z = -0.2;
  pivot.add(flash);
  const magGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: hdr(0x4ad8ff, 3), map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  pivot.add(magGlow);
  root.traverse((o) => { o.userData.noShadow = 1; o.frustumCulled = false; });
  const shellGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.016, 8), sparkGeo = new THREE.BoxGeometry(0.006, 0.006, 0.03);
  const sparkM = new THREE.MeshBasicMaterial({ color: hdr(0x7fe8ff, 4) }), sparkO = new THREE.MeshBasicMaterial({ color: hdr(0xffa040, 4) });
  for (const g of [shellGeo, sparkGeo]) { const keep = new THREE.Mesh(g, sparkM); keep.visible = false; root.add(keep); } // reachable, so stage exit frees them
  const bits = [];
  const bit = (mesh, x, y, z, vx, vy, vz, life, grav = 3) => { mesh.position.set(x, y, z); mesh.traverse((o) => { o.userData.noShadow = 1; o.frustumCulled = false; }); fxg.add(mesh); bits.push({ m: mesh, vx, vy, vz, life, max: life, grav, sx: rand(-20, 20), sz: rand(-20, 20) }); return bits[bits.length - 1]; };
  let cur = guns.usp, id = 'usp', lastP = -1, kick = 0, kroll = 0, drawT = 0, sway = 0, cyc = 0;
  const e = (p, a, b) => { const t = clamp((p - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bump = (p, a, b, c, d) => e(p, a, b) - e(p, c, d);
  const t1 = V(0, 0, 0), t2 = V(0, 0, 0);
  const magHand = (G) => t1.copy(G.mag.position).add(G.grab);
  const shell = () => { const [x, y, z] = cur.port; const b = bit(new THREE.Mesh(shellGeo, MAT.brass), x, y, z, 0, 0, 0, 0.6, 4.5); pivot.localToWorld(b.m.position); root.worldToLocal(b.m.position); b.vx = rand(0.5, 0.9); b.vy = rand(0.5, 0.9); b.vz = rand(-0.1, 0.25); b.m.scale.setScalar(cur.shell); };
  // the spent magazine leaves the gun as a loose object
  const dropMag = (vx, vy, vz) => { const m = cur.mag.clone(); cur.mag.updateWorldMatrix(true, false); const b = bit(m, 0, 0, 0, vx, vy, vz, 0.9, 5); cur.mag.getWorldPosition(m.position); root.worldToLocal(m.position); b.sx = rand(-6, 6); b.sz = rand(-6, 6); };
  // bolt-action: lift the handle (rotation about the bolt axis), then draw it back
  const setBolt = (G, lift, back) => { const th = lift * 0.95; G.slide.rotation.z = th; G.slide.position.set(G.slideRest.x + 0.03 * Math.sin(th), G.slideRest.y + 0.03 * (1 - Math.cos(th)), G.slideRest.z + back * 0.09); return t2.set(0.045 * Math.cos(th) + 0.018, 0.03 + 0.045 * Math.sin(th) - 0.035, G.slideRest.z + back * 0.09 + 0.03); };
  const RELOAD = {
    // pistol: muzzle up, wrist flick throws the mag clear, fresh mag palmed home, overhand slide rack, punch out
    usp(p, G) {
      const up = bump(p, 0, 0.1, 0.88, 1), flick = bump(p, 0.1, 0.15, 0.17, 0.26);
      pivot.rotation.set(0.34 * up, 0.12 * up, 0.3 * up - 0.6 * flick);
      pivot.position.x += -0.05 * up - 0.03 * flick; pivot.position.y += 0.1 * up; pivot.position.z += 0.02 * up - bump(p, 0.84, 0.9, 0.9, 1) * 0.035;
      if (p >= 0.14 && p < 0.32) G.mag.visible = false;
      if (p >= 0.14) { const k = 1 - (0.92 * e(p, 0.34, 0.54) + 0.08 * e(p, 0.6, 0.63)); G.mag.position.y -= k * 0.3; G.mag.position.z += k * 0.058; }
      const sl = bump(p, 0.72, 0.79, 0.8, 0.82) * 0.045; G.slide.position.z += sl;
      hL.position.lerp(OFF, e(p, 0.02, 0.12));
      if (p >= 0.32) hL.position.copy(magHand(G));
      hL.position.lerp(t1.set(-0.004, 0.052, 0.05 + sl), e(p, 0.65, 0.72));
      hL.position.lerp(G.leftV, e(p, 0.84, 0.96));
      hL.rotation.set(0.4 + 0.5 * bump(p, 0.02, 0.12, 0.84, 0.96), 0, -0.5 - 0.8 * bump(p, 0.65, 0.72, 0.84, 0.94));
      return bump(p, 0.4, 0.55, 0.6, 0.7);
    },
    // AK: cant left, rip the mag out forwards, hook the front lip and rock the new one in, roll over, pull the charging handle under the gun
    ak(p, G) {
      const up = bump(p, 0, 0.1, 0.9, 1), cm = bump(p, 0.02, 0.12, 0.56, 0.64), cb = bump(p, 0.6, 0.68, 0.84, 0.92);
      pivot.rotation.set(0.22 * up + 0.12 * cm, 0.18 * cm - 0.2 * cb, -0.42 * cm + 0.5 * cb);
      pivot.position.x += -0.04 * cm + 0.03 * cb; pivot.position.y += 0.08 * up + 0.02 * cb; pivot.position.z += 0.03 * up;
      if (p < 0.2) { const r = e(p, 0.12, 0.2); G.mag.rotation.x += r * 0.8; G.mag.position.z -= r * 0.03; G.mag.position.y -= r * 0.02; }
      else { if (p < 0.3) G.mag.visible = false; const k = 1 - e(p, 0.3, 0.46), r = 1 - e(p, 0.46, 0.54); G.mag.position.y -= k * 0.28 + r * 0.012; G.mag.position.z -= k * 0.06 + r * 0.02; G.mag.rotation.x += r * 0.7; }
      const sl = bump(p, 0.7, 0.77, 0.78, 0.8) * 0.06; G.slide.position.z += sl;
      hL.position.lerp(magHand(G), e(p, 0.03, 0.11));
      hL.position.lerp(t1.set(0.05, -0.012, -0.12 + sl), e(p, 0.6, 0.69));
      hL.position.lerp(G.leftV, e(p, 0.84, 0.96));
      hL.rotation.set(0.4 + 0.4 * cm, 0, -0.5 + 0.3 * cb);
      return bump(p, 0.36, 0.48, 0.54, 0.62);
    },
    // AWP: open the bolt with the firing hand, swap the box mag, close and lock the bolt
    awp(p, G) {
      const up = bump(p, 0, 0.08, 0.9, 1);
      pivot.rotation.set(0.14 * up, -0.1 * up, 0.42 * up); pivot.position.x -= 0.03 * up; pivot.position.y += 0.07 * up;
      const knob = setBolt(G, bump(p, 0.12, 0.17, 0.8, 0.85), bump(p, 0.17, 0.24, 0.72, 0.8)), on = bump(p, 0.04, 0.12, 0.86, 0.94);
      hR.position.lerp(knob, on); hR.rotation.z = -0.3 * on - pivot.rotation.z * on;
      if (p < 0.34) { const k = e(p, 0.24, 0.34); G.mag.position.y -= k * 0.3; G.mag.rotation.x -= k * 0.3; }
      else { if (p < 0.44) G.mag.visible = false; const k = 1 - (0.92 * e(p, 0.44, 0.58) + 0.08 * e(p, 0.6, 0.63)); G.mag.position.y -= k * 0.3; }
      hL.position.lerp(magHand(G), e(p, 0.1, 0.2));
      hL.position.lerp(G.leftV, e(p, 0.64, 0.74));
      hL.rotation.set(0.4 + 0.4 * bump(p, 0.1, 0.2, 0.64, 0.74), 0, -0.5);
      return bump(p, 0.46, 0.58, 0.62, 0.7);
    },
    // bullpup: stock up, reach back behind the grip, strip the mag, seat a new one, then rack and slap the forward charging handle
    aug(p, G) {
      const up = bump(p, 0, 0.12, 0.6, 0.68), ch = bump(p, 0.62, 0.7, 0.86, 0.96);
      pivot.rotation.set(0.6 * up + 0.12 * ch, 0.2 * up - 0.12 * ch, -0.5 * up - 0.25 * ch);
      pivot.position.x += -0.05 * up; pivot.position.y += 0.1 * up + 0.02 * ch; pivot.position.z += -0.1 * up;
      if (p < 0.28) { const k = e(p, 0.16, 0.27); G.mag.position.y -= k * 0.3; G.mag.position.z += k * 0.05; G.mag.rotation.x -= k * 0.4; }
      else { if (p < 0.36) G.mag.visible = false; const k = 1 - (0.92 * e(p, 0.36, 0.52) + 0.08 * e(p, 0.57, 0.6)); G.mag.position.y -= k * 0.3; G.mag.position.z += k * 0.03; }
      const sl = bump(p, 0.72, 0.79, 0.8, 0.815) * 0.07; G.slide.position.z += sl;
      hL.position.lerp(magHand(G), e(p, 0.04, 0.14));
      hL.position.lerp(t1.set(-0.06, 0.02, -0.17 + sl), e(p, 0.63, 0.71));
      hL.position.lerp(G.leftV, e(p, 0.86, 0.96));
      hL.rotation.set(0.4 + 0.5 * up, 0, -0.5 - 0.5 * ch);
      return bump(p, 0.38, 0.5, 0.58, 0.66);
    },
  };
  const api = {
    root, onEvent: null,
    equip(k) { cur.g.visible = false; id = k; cur = guns[k]; cur.g.visible = true; flash.position.set(0, cur.my, -cur.muzzle - 0.06); flash.scale.setScalar(cur.flash); drawT = 1; lastP = -1; cyc = 0; api.pose(-1); },
    muzzle(v = new THREE.Vector3()) { return pivot.localToWorld(v.set(0, cur.my, -cur.muzzle)); },
    fire() {
      flashM.opacity = 1; flash.rotation.z = rand(0, 6); kick = 1; kroll = rand(-1, 1);
      if (id === 'awp') cyc = 0.0001; else { shell(); cur.slide.position.z = cur.slideRest.z + (id === 'usp' ? 0.045 : 0.05); }
    },
    sparks(x, y, z, n, mat = sparkM) { for (let i = 0; i < n; i++) bit(new THREE.Mesh(sparkGeo, mat), x, y, z, rand(-0.6, 0.6), rand(-0.2, 0.9), rand(-0.5, 0.5), rand(0.2, 0.45), 2.5); },
    // p: reload progress 0..1, or -1 when idle
    pose(p) {
      const G = cur, on = p >= 0, sz = G.slide.position.z;
      pivot.rotation.set(0, 0, 0); pivot.position.set(0, 0, G.off || 0);
      G.mag.visible = true; G.mag.position.copy(G.magRest); G.mag.rotation.set(G.magRot, 0, 0); magGlow.material.opacity = 0;
      G.slide.rotation.z = 0; G.slide.position.copy(G.slideRest); if (!on) G.slide.position.z = sz;
      hL.position.copy(G.leftV); hL.rotation.set(0.4, 0, -0.5); hR.position.copy(RH); hR.rotation.set(0.25, 0, 0);
      if (on) { magGlow.material.opacity = RELOAD[id](p, G); magGlow.position.copy(G.mag.position); magGlow.position.y -= 0.06; hL.rotation.z -= pivot.rotation.z; return; }
      if (id === 'awp' && cyc > 0) {
        // work the bolt after every shot
        const c = cyc, knob = setBolt(G, bump(c, 0.12, 0.26, 0.74, 0.9), bump(c, 0.26, 0.44, 0.52, 0.72)), o = bump(c, 0.02, 0.14, 0.86, 1);
        hR.position.lerp(knob, o); hR.rotation.z = -0.3 * o; pivot.rotation.z += 0.16 * bump(c, 0.1, 0.3, 0.7, 0.95); pivot.rotation.x += 0.05 * bump(c, 0.1, 0.3, 0.7, 0.95);
      }
    },
    update(dt, p) {
      if (p >= 0) {
        for (const [t, n] of cur.ev) if (lastP < t && p >= t) { api.onEvent?.(n, id); if (n === 'magin') { api.sparks(0, -0.02, 0.02, 12); kick = 0.5; } }
        if (cur.drop && lastP < cur.drop[0] && p >= cur.drop[0]) dropMag(cur.drop[1], cur.drop[2], cur.drop[3]);
        cyc = 0;
      } else if (cyc > 0) {
        const c0 = cyc; cyc += dt / 0.95;
        if (c0 < 0.26 && cyc >= 0.26) api.onEvent?.('rack', id);
        if (c0 < 0.42 && cyc >= 0.42) shell();
        if (cyc >= 1) cyc = 0;
      }
      lastP = p; api.pose(p);
      if (p < 0 && !(id === 'awp' && cyc > 0)) cur.slide.position.z += (cur.slideRest.z - cur.slide.position.z) * Math.min(1, dt * 22);
      const [kr, kz, kro, rec] = cur.k;
      drawT = Math.max(0, drawT - dt * 2.6); kick = Math.max(0, kick - dt * rec); sway += dt;
      const d2 = drawT * drawT;
      // each gun comes up its own way
      if (id === 'usp') pivot.rotation.x += d2 * 1.1 - e(drawT, 0, 1) * Math.PI * 2;
      else if (id === 'ak') { pivot.rotation.x += d2 * 1.3; pivot.rotation.z += d2 * 0.9; if (p < 0) cur.slide.position.z = cur.slideRest.z + bump(1 - drawT, 0.45, 0.65, 0.7, 0.8) * 0.06; }
      else if (id === 'awp') { pivot.rotation.x += d2 * 0.9; pivot.rotation.y += d2 * 1.2; }
      else { pivot.rotation.x += d2 * 0.6; pivot.rotation.z -= d2 * 1.6; pivot.position.x -= d2 * 0.12; }
      pivot.position.y -= d2 * 0.22;
      pivot.rotation.x += kick * kick * kr; pivot.position.z += kick * kz; pivot.rotation.z += kick * kroll * kro; pivot.position.y += kick * kick * kr * 0.12;
      pivot.rotation.z += Math.sin(sway * 1.1) * 0.006; pivot.position.y += Math.sin(sway * 1.7) * 0.0015;
      flashM.opacity = Math.max(0, flashM.opacity - dt * 14);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt; b.vy -= b.grav * dt; b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt;
        b.m.rotation.x += b.sx * dt; b.m.rotation.z += b.sz * dt;
        if (b.life <= 0) { fxg.remove(b.m); bits.splice(i, 1); }
      }
    },
  };
  api.equip('usp'); drawT = 0;
  return api;
}
