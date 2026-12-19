import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import fontData from './assets/gentilis_bold.json';

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

// "Bryan's BIG Bucks" title card: brush lettering, sausage letters, Ben-Hur stone monument.
export function mountTitle(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);

  // epic sky: sunburst behind the monument
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshBasicMaterial({ map: tex(1024, 768, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a0508'); gr.addColorStop(0.45, '#7a1408'); gr.addColorStop(0.72, '#e8641a'); gr.addColorStop(0.86, '#ffd36a'); gr.addColorStop(1, '#3a1206');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h * 0.8);
    for (let i = 0; i < 36; i++) { g.rotate(Math.PI / 18); g.fillStyle = `rgba(255,220,130,${i % 2 ? 0.1 : 0.04})`; g.beginPath(); g.moveTo(0, 0); g.lineTo(-40, -1200); g.lineTo(40, -1200); g.fill(); }
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 380); rg.addColorStop(0, 'rgba(255,245,200,.95)'); rg.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = rg; g.fillRect(-w, -h, w * 2, h * 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,8,6,${0.12 + Math.random() * 0.2})`; g.beginPath(); g.ellipse(Math.random() * w, h * (0.1 + Math.random() * 0.5), 90 + Math.random() * 160, 14 + Math.random() * 22, 0, 0, 7); g.fill(); }
  }), fog: false, toneMapped: false }));
  sky.position.set(0, 6, -30); scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xffd0a0, 0x301008, 0.5));
  const key = new THREE.DirectionalLight(0xfff0d8, 3.2); key.position.set(-7, 9, 12); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -8, near: 1, far: 50 }); key.shadow.bias = -0.0008; scene.add(key);
  const rim = new THREE.DirectionalLight(0xff8a30, 2.4); rim.position.set(6, 4, -10); scene.add(rim);

  // ---- BUCKS: carved stone monument ----
  const stoneMap = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9a15c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = Math.random(); g.fillStyle = `rgba(${v < 0.5 ? '60,35,10' : '255,235,180'},${Math.random() * 0.22})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
    g.strokeStyle = 'rgba(50,25,8,.45)'; g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (Math.random() - 0.5) * 50; y += Math.random() * 34; g.lineTo(x, y); } g.stroke(); }
  });
  stoneMap.wrapS = stoneMap.wrapT = THREE.RepeatWrapping; stoneMap.repeat.set(0.35, 0.35);
  const bump = stoneMap.clone(); bump.colorSpace = THREE.NoColorSpace;
  const stone = new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: bump, bumpScale: 2.5, roughness: 0.88, metalness: 0.05, color: 0xf2d9a8 });
  const stoneSide = new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: bump, bumpScale: 2.5, roughness: 0.95, color: 0x9a6a38 });
  const font = new FontLoader().parse(fontData);
  const tg = new TextGeometry('BUCKS', { font, size: 2.7, depth: 6, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.07, bevelSegments: 2 });
  tg.computeBoundingBox(); const bb = tg.boundingBox; tg.translate(-(bb.max.x + bb.min.x) / 2, 0, -6);
  const bucks = new THREE.Mesh(tg, [stone, stoneSide]); bucks.castShadow = bucks.receiveShadow = true; bucks.position.y = -2.1; scene.add(bucks);
  const W = bb.max.x - bb.min.x;
  for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6 + i * 1.6, 0.55, 9 + i * 1.6), stoneSide); st.position.set(0, -2.4 - i * 0.55, -2.6); st.receiveShadow = true; scene.add(st); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshStandardMaterial({ color: 0x4a2410, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -4.05; ground.receiveShadow = true; scene.add(ground);

  // ---- BIG: fat dripping sausages ----
  const meatMap = tex(512, 256, (g, w, h) => {
    g.fillStyle = '#a8452a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const r = Math.random(); g.fillStyle = r < 0.45 ? `rgba(90,22,12,${Math.random() * 0.5})` : r < 0.8 ? `rgba(225,150,110,${Math.random() * 0.4})` : `rgba(250,230,205,${Math.random() * 0.5})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1 + Math.random() * 3, Math.random() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 9; i++) { const x = (i + 0.5) * (w / 9) + (Math.random() - 0.5) * 14; const gr = g.createLinearGradient(x - 9, 0, x + 9, 0); gr.addColorStop(0, 'rgba(30,10,4,0)'); gr.addColorStop(0.5, 'rgba(30,10,4,.75)'); gr.addColorStop(1, 'rgba(30,10,4,0)'); g.fillStyle = gr; g.fillRect(x - 9, 0, 18, h); }
  });
  meatMap.wrapS = meatMap.wrapT = THREE.RepeatWrapping;
  const meatBump = meatMap.clone(); meatBump.colorSpace = THREE.NoColorSpace;
  const meat = new THREE.MeshPhysicalMaterial({ map: meatMap, bumpMap: meatBump, bumpScale: 1.2, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4, sheenColor: 0xff9a60, color: 0xffe4d8 });
  const knotM = new THREE.MeshPhysicalMaterial({ color: 0x6a2414, roughness: 0.4, clearcoat: 0.8 });
  const grease = new THREE.MeshPhysicalMaterial({ color: 0xffb030, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.86, emissive: 0x7a3a00, emissiveIntensity: 0.35 });
  const big = new THREE.Group(); scene.add(big);
  const R = 0.42, drips = [], dripPts = [];
  const sausage = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
    const len = curve.getLength();
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(len * 14), R, 20, false), meat.clone());
    m.material.map = meatMap.clone(); m.material.map.repeat.set(Math.max(1, Math.round(len / 2.2)), 1); m.material.map.needsUpdate = true;
    m.castShadow = m.receiveShadow = true; big.add(m);
    for (const t of [0, 1]) {
      const p = curve.getPoint(t), d = curve.getTangent(t).multiplyScalar(t ? 1 : -1);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), m.material); cap.position.copy(p); cap.castShadow = true; big.add(cap);
      const knot = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 10), knotM); knot.position.copy(p).addScaledVector(d, R + 0.1); knot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); big.add(knot);
    }
    for (let t = 0.06; t < 1; t += 0.9 / Math.max(2, len)) { const p = curve.getPoint(t), tg2 = curve.getTangent(t); if (Math.abs(tg2.y) < 0.75) dripPts.push(p.clone().add(new THREE.Vector3(0, -R * 0.92, 0.05))); }
    dripPts.push(curve.getPoint(curve.getPoint(0).y < curve.getPoint(1).y ? 0 : 1).add(new THREE.Vector3(0, -R * 0.9, 0.05)));
  };
  const H = 2.7;
  // B
  sausage([[0, -0.1], [0.02, H * 0.5], [0, H + 0.1]]);
  sausage([[0.3, H], [1.0, H - 0.05], [1.4, H * 0.76], [1.0, H * 0.54], [0.3, H * 0.52]]);
  sausage([[0.3, H * 0.46], [1.15, H * 0.46], [1.6, H * 0.22], [1.15, 0], [0.3, 0]]);
  // I
  sausage([[2.75, -0.1], [2.8, H * 0.5], [2.75, H + 0.1]]);
  // G
  const gc = [5.3, H / 2], gr = H / 2, gp = [];
  for (let a = 48; a <= 318; a += 30) gp.push([gc[0] + Math.cos((a * Math.PI) / 180) * gr * 1.02, gc[1] + Math.sin((a * Math.PI) / 180) * gr]);
  gp.push([gc[0] + gr * 0.98, gc[1] - gr * 0.42], [gc[0] + gr, gc[1] - 0.1]);
  sausage(gp);
  sausage([[gc[0] + gr + 0.15, gc[1] + 0.02], [gc[0] + 0.1, gc[1] + 0.02]]);
  big.position.set(-(gc[0] + gr) / 2 - 0.1, 1.55, 0.6);
  // static hanging drips + animated drops
  const dropGeo = new THREE.SphereGeometry(0.1, 12, 10);
  dripPts.forEach((p, i) => {
    const s = 0.7 + ((i * 37) % 10) / 10;
    const hang = new THREE.Mesh(new THREE.ConeGeometry(0.085 * s, 0.34 * s, 10), grease); hang.rotation.x = Math.PI; hang.position.copy(p).y -= 0.12 * s; big.add(hang);
    const bead = new THREE.Mesh(dropGeo, grease); bead.scale.setScalar(0.8 * s); bead.position.copy(p).y -= 0.3 * s; big.add(bead);
    const d = new THREE.Mesh(dropGeo, grease); d.userData = { o: bead.position.clone(), t: -((i * 0.73) % 3.2), s }; big.add(d); drips.push(d);
  });
  // glaze highlight puddles on top of BUCKS
  for (let i = 0; i < 7; i++) { const pud = new THREE.Mesh(new THREE.SphereGeometry(0.3 + (i % 3) * 0.12, 14, 8), grease); pud.scale.y = 0.12; pud.position.set(-4.4 + i * 1.5, 0.75, -0.4 - (i % 2) * 0.5); scene.add(pud); }

  // ---- Bryan's: brush lettering, seal and lanterns ----
  const bryanMat = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false });
  const drawBryan = () => {
    bryanMat.map?.dispose();
    bryanMat.map = tex(1024, 320, (g, w, h) => {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '190px Shojumaru, "Papyrus", fantasy';
      g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 18; g.shadowOffsetY = 10;
      g.strokeStyle = '#3a0404'; g.lineWidth = 30; g.strokeText("Bryan's", w / 2 - 50, h / 2);
      g.shadowColor = 'transparent'; g.strokeStyle = '#c8102e'; g.lineWidth = 16; g.strokeText("Bryan's", w / 2 - 50, h / 2);
      const gr = g.createLinearGradient(0, 60, 0, 260); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.5, '#ffcf3a'); gr.addColorStop(1, '#c87a08');
      g.fillStyle = gr; g.fillText("Bryan's", w / 2 - 50, h / 2);
      g.fillStyle = '#c8102e'; g.fillRect(w - 150, 70, 96, 180); g.strokeStyle = '#ffcf3a'; g.lineWidth = 4; g.strokeRect(w - 143, 77, 82, 166);
      g.fillStyle = '#fff3c8'; g.font = 'bold 50px "Noto Serif SC","Songti SC",serif'; ['布', '莱', '恩'].forEach((c, i) => g.fillText(c, w - 102, 108 + i * 54));
    });
    bryanMat.needsUpdate = true;
  };
  drawBryan(); document.fonts?.load('190px Shojumaru').then(drawBryan).catch(() => {});
  const bryan = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.7), bryanMat); bryan.position.set(0, 6.05, 1.2); scene.add(bryan);
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const l = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), new THREE.MeshStandardMaterial({ color: 0xd81818, emissive: 0xff2a10, emissiveIntensity: 0.9, roughness: 0.5 })); b.scale.y = 0.85;
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 0.8, roughness: 0.3 });
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 14), gold); c1.position.y = 0.48; const c2 = c1.clone(); c2.position.y = -0.48;
    const ts = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.01, 0.7, 6), gold); ts.position.y = -0.9;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 3, 4), gold); cord.position.y = 2;
    l.add(b, c1, c2, ts, cord); l.position.set(sx * 5.6, 5.7, 0.8); scene.add(l); lanterns.push(l);
  }

  let raf = 0, t0 = performance.now(), last = t0, alive = true;
  const size = () => { const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = camera.aspect < 1.15 ? 56 : 46; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(canvas); size();
  const loop = (now) => {
    if (!alive) return; raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
    const k = 1 - Math.pow(1 - Math.min(1, t / 3.5), 3); // dolly-in
    camera.position.set(Math.sin(t * 0.25) * 0.7 - 2.2 * (1 - k), -1.9 + 0.2 * Math.sin(t * 0.4), 15.2 + 9 * (1 - k));
    camera.lookAt(0, 2.25, 0);
    big.rotation.z = Math.sin(t * 0.9) * 0.012; big.position.y = 1.55 + Math.sin(t * 1.3) * 0.03;
    lanterns.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.09; });
    for (const d of drips) {
      const u = d.userData; u.t += dt;
      if (u.t < 0) { d.visible = false; continue; }
      d.visible = true;
      if (u.t < 1.2) { const s = (u.t / 1.2) * u.s; d.scale.set(s, s * 1.2, s); d.position.copy(u.o); }
      else { const f = u.t - 1.2; d.scale.set(u.s * 0.9, u.s * (1.3 + f * 1.5), u.s * 0.9); d.position.set(u.o.x, u.o.y - 4.5 * f * f, u.o.z); if (f > 0.75) u.t = -Math.random() * 2.5; }
    }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); pm.dispose(); scene.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } }); renderer.dispose(); renderer.forceContextLoss?.(); };
}
