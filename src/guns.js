import * as THREE from 'three';
import { clamp, rand, hdr } from './util.js';
import { glowTex } from './gfx.js';

// First-person weapons: three detailed models, gloved hands, shell casings, muzzle flash and a show-off reload.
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
  const guns = { usp: usp(), ak: ak(), awp: awp() };
  for (const k in guns) { const G = guns[k]; G.magRest = G.mag.position.clone(); G.magRot = G.mag.rotation.x; G.slideRest = G.slide.position.z; G.g.visible = false; pivot.add(G.g); }
  const hR = hand(1), hL = hand(-1); hR.position.set(0.012, -0.075, 0.045); hR.rotation.set(0.25, 0, 0);
  root.add(pivot, hR, hL, fxg);
  const glow = glowTex();
  const flashM = new THREE.MeshBasicMaterial({ color: hdr(0xffc050, 6), map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const flash = grp(new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), flashM), new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), flashM), new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.5), flashM), new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.14), flashM));
  flash.children[3].rotation.y = Math.PI / 2; flash.children[3].position.z = -0.2;
  const light = new THREE.PointLight(0xffb040, 0, 14); flash.add(light); pivot.add(flash);
  const magGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ color: hdr(0x4ad8ff, 3), map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  root.add(magGlow);
  root.traverse((o) => { o.userData.noShadow = 1; o.frustumCulled = false; });
  const shellGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.016, 8), sparkGeo = new THREE.BoxGeometry(0.006, 0.006, 0.03);
  const sparkM = new THREE.MeshBasicMaterial({ color: hdr(0x7fe8ff, 4) }), sparkO = new THREE.MeshBasicMaterial({ color: hdr(0xffa040, 4) });
  const bits = [];
  const bit = (mesh, x, y, z, vx, vy, vz, life, grav = 3) => { mesh.position.set(x, y, z); mesh.userData.noShadow = 1; fxg.add(mesh); bits.push({ m: mesh, vx, vy, vz, life, max: life, grav, sx: rand(-20, 20), sz: rand(-20, 20) }); };
  let cur = guns.usp, id = 'usp', lastP = -1, kick = 0, drawT = 0, sway = 0;
  const e = (p, a, b) => { const t = clamp((p - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const api = {
    root, onEvent: null,
    equip(k) { cur.g.visible = false; id = k; cur = guns[k]; cur.g.visible = true; flash.position.set(0, cur.my, -cur.muzzle - 0.06); flash.scale.setScalar(cur.flash); drawT = 1; lastP = -1; api.pose(-1); },
    muzzle(v = new THREE.Vector3()) { return pivot.localToWorld(v.set(0, cur.my, -cur.muzzle)); },
    fire() {
      flashM.opacity = 1; flash.rotation.z = rand(0, 6); kick = 1;
      const [x, y, z0] = cur.port, z = z0 + (cur.off || 0);
      bit(new THREE.Mesh(shellGeo, MAT.brass), x, y, z, rand(0.5, 0.9), rand(0.5, 0.9), rand(-0.1, 0.25), 0.55, 4.5); bits[bits.length - 1].m.scale.setScalar(cur.shell);
      cur.slide.position.z = cur.slideRest + (id === 'awp' ? 0 : 0.035);
    },
    sparks(x, y, z, n, mat = sparkM) { for (let i = 0; i < n; i++) bit(new THREE.Mesh(sparkGeo, mat), x, y, z, rand(-0.6, 0.6), rand(-0.2, 0.9), rand(-0.5, 0.5), rand(0.2, 0.45), 2.5); },
    // p: reload progress 0..1, or -1 when idle
    pose(p) {
      const G = cur, oz = G.off || 0, on = p >= 0, up = on ? e(p, 0, 0.1) - e(p, 0.9, 1) : 0;
      pivot.rotation.set(0.32 * up, 0.22 * up, 0.5 * up); pivot.position.set(-0.035 * up, 0.035 * up, 0.01 * up + oz);
      G.mag.visible = true; G.mag.position.copy(G.magRest); G.mag.rotation.set(G.magRot, 0, 0); magGlow.material.opacity = 0;
      hL.position.set(G.left[0], G.left[1], G.left[2] + oz); hL.rotation.set(0.4, 0, -0.5);
      hR.position.set(0.012, -0.075 + 0.035 * up, 0.045 + oz); hR.rotation.set(0.25 + 0.3 * up, 0, 0.3 * up);
      if (!on) return;
      const sp = e(p, 0.2, 0.58), toss = Math.sin(Math.PI * clamp((p - 0.2) / 0.38, 0, 1));
      pivot.rotation[G.spin] += (G.spin === 'x' ? -1 : 1) * sp * Math.PI * 2 * G.turns; pivot.position.y += toss * 0.06; pivot.position.x -= toss * 0.03;
      if (p < 0.3) { const d = clamp((p - 0.08) / 0.2, 0, 1); G.mag.position.y -= d * d * 0.55; G.mag.position.x -= d * 0.12; G.mag.rotation.x += d * 3; G.mag.rotation.z = d * 2; }
      else if (p < 0.5) G.mag.visible = false;
      else { const k = 1 - e(p, 0.5, 0.72); G.mag.position.y -= k * 0.32; G.mag.position.x -= k * 0.16; G.mag.position.z += k * 0.05; G.mag.rotation.x += k * k * 9; G.mag.rotation.z = k * 1.2; }
      const rk = e(p, 0.77, 0.83) - e(p, 0.86, 0.9); G.slide.position.z = G.slideRest + rk * 0.05;
      const gl = p > 0.5 ? clamp(1 - Math.abs(p - 0.72) / 0.14, 0, 1) : 0; magGlow.material.opacity = gl;
      G.mag.getWorldPosition(magGlow.position); root.worldToLocal(magGlow.position);
      // off hand: lets go, brings the fresh mag up, racks the action, returns
      const away = e(p, 0.02, 0.14) - e(p, 0.5, 0.7), rack = e(p, 0.74, 0.8) - e(p, 0.9, 0.98);
      const mp = magGlow.position;
      hL.position.set(G.left[0] - 0.14 * away, G.left[1] - 0.3 * away, G.left[2] + oz + 0.12 * away);
      if (p > 0.5 && p < 0.74) hL.position.set(mp.x - 0.02, mp.y - 0.06, mp.z + 0.02);
      if (rack > 0) { hL.position.lerp(new THREE.Vector3(-0.03, 0.05, G === guns.usp ? 0.03 : -0.1).applyEuler(pivot.rotation).add(pivot.position), rack); hL.position.z += rk * 0.05; }
      hL.rotation.set(0.4 + away * 0.6, 0, -0.5 - rack * 0.6);
    },
    update(dt, p) {
      if (p >= 0) {
        const ev = (t, n) => { if (lastP < t && p >= t) api.onEvent?.(n, id); };
        ev(0.08, 'magout'); ev(0.2, 'spin'); ev(0.77, 'rack');
        if (lastP < 0.72 && p >= 0.72) { api.onEvent?.('magin', id); const mp = magGlow.position; api.sparks(mp.x, mp.y + 0.04, mp.z, 14); kick = 0.6; }
        if (lastP < 0.83 && p >= 0.83) api.sparks(cur.port[0], cur.port[1], cur.port[2] + (cur.off || 0), 6, sparkO);
      }
      lastP = p; api.pose(p);
      if (p < 0) cur.slide.position.z += (cur.slideRest - cur.slide.position.z) * Math.min(1, dt * 22);
      drawT = Math.max(0, drawT - dt * 3.2); kick = Math.max(0, kick - dt * 7); sway += dt;
      pivot.rotation.x += drawT * drawT * 1.3 + kick * 0.05; pivot.position.y -= drawT * drawT * 0.22; pivot.position.z += kick * 0.012;
      pivot.rotation.z += Math.sin(sway * 1.1) * 0.006; pivot.position.y += Math.sin(sway * 1.7) * 0.0015;
      flashM.opacity = Math.max(0, flashM.opacity - dt * 14); light.intensity = flashM.opacity * 30;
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
