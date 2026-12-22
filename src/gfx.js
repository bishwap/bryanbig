import * as THREE from 'three';
import { batchStatic } from './batch.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { isTouch } from './input.js';

const Q = new URLSearchParams(location.search).get('q');
const NO_CAST = new Set(['PlaneGeometry', 'CircleGeometry', 'RingGeometry', 'BufferGeometry']);

// Vignette, slight chromatic fringe and film grain, applied in HDR before tone mapping.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vig: { value: 0.9 }, time: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, sat: { value: 1.1 }, hurt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vig, time, sat, hurt; uniform vec3 tint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec2 o = d * r2 * 0.012;
      vec3 c = vec3(texture2D(tDiffuse, vUv - o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + o).b);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat) * tint;
      c *= 1.0 - vig * smoothstep(0.12, 0.75, r2);
      c += (h(vUv * 800.0) - 0.5) * 0.018 * (0.3 + l);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export class Gfx {
  constructor(renderer) {
    this.r = renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.baseRatio = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
    this.level = Q === 'low' ? 2 : isTouch ? 1 : 0;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: isTouch ? 0 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.Camera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 0.9);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.renderPass); this.composer.addPass(this.bloom); this.composer.addPass(this.grade); this.composer.addPass(new OutputPass());
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.conv = new WeakMap();
    this.scanT = 0; this.slow = 0; this.age = 0; this.ema = 16;
    this._applyLevel();
  }

  _applyLevel() {
    const ratio = this.level === 0 ? this.baseRatio : this.level === 1 ? Math.min(this.baseRatio, 1.5) : 1;
    this.r.setPixelRatio(ratio); this.composer.setPixelRatio(ratio);
    this.bloom.enabled = this.level < 3;
    this.r.shadowMap.enabled = this.level < 3;
    if (this.sun) { this.sun.castShadow = this.level < 3; const s = this.level === 0 ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } }
    this.setSize();
  }

  setSize() { this.r.setSize(innerWidth, innerHeight, false); this.composer.setSize(innerWidth, innerHeight); }

  setStage(stage) {
    this.stage = stage; this.sun = null; this.age = 0; this.slow = 0; this.scanT = 0;
    if (!stage) { this.envRT?.dispose(); this.envRT = null; return; }
    const look = stage.look || {};
    this.renderPass.scene = stage.scene; this.renderPass.camera = stage.camera;
    const [bs, br, bt] = look.bloom || [0.45, 0.6, 0.9];
    this.bloom.strength = bs; this.bloom.radius = br; this.bloom.threshold = bt;
    this.r.toneMappingExposure = look.exposure ?? 1;
    this.grade.uniforms.vig.value = look.vignette ?? 0.9;
    this.grade.uniforms.sat.value = look.sat ?? 1.12;
    this.grade.uniforms.tint.value.set(look.tint ?? 0xffffff);
    stage.scene.traverse((o) => { if (o.isDirectionalLight && !this.sun) this.sun = o; });
    if (this.sun) {
      const s = this.sun, R = look.shadowRange || 45, c = s.shadow.camera;
      this.sunDir = s.position.clone().normalize(); this.shadowAhead = look.shadowAhead ?? R * 0.45;
      c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 260; c.updateProjectionMatrix();
      s.shadow.bias = -0.0005; s.shadow.normalBias = 0.05; s.shadow.radius = 2.5;
      stage.scene.add(s.target);
    }
    this._applyLevel();
    this.scan();
    if (look.batch) batchStatic(stage.scene, look.batch);
    this.level0 = this.level; this.ema0 = 0; this.locked = false;
  }

  // Upgrade any newly added meshes: PBR materials and shadow flags.
  scan() {
    this.stage.scene.traverse((o) => {
      if (!o.isMesh || o.userData.gx) return;
      o.userData.gx = 1;
      let m = o.material;
      if (m.isMeshLambertMaterial) {
        let n = this.conv.get(m);
        if (!n) {
          n = new THREE.MeshStandardMaterial({ color: m.color, map: m.map, emissive: m.emissive, emissiveIntensity: m.emissive.getHex() ? 2.2 : 1, transparent: m.transparent, opacity: m.opacity, flatShading: m.flatShading, side: m.side, roughness: 0.82, metalness: 0.02, depthWrite: m.depthWrite });
          this.conv.set(m, n);
        }
        o.material = m = n;
      }
      // three re-validates the shader twice per draw for two-pass transparent double-sided materials
      for (const x of Array.isArray(m) ? m : [m]) if (x.transparent && x.side === THREE.DoubleSide) x.forceSinglePass = true;
      if (o.userData.noShadow || m.isMeshBasicMaterial || m.isShaderMaterial) return;
      o.receiveShadow = true;
      o.castShadow = !NO_CAST.has(o.geometry.type) && !(m.transparent && m.opacity < 0.5);
    });
  }

  render(dt) {
    const st = this.stage; if (!st) return;
    this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.25; this.scan(); }
    if (this.sun) {
      const cam = st.camera, f = new THREE.Vector3();
      cam.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-6) f.normalize();
      const t = this.sun.target.position;
      cam.getWorldPosition(t); t.addScaledVector(f, this.shadowAhead); t.y = 0;
      t.x = Math.round(t.x); t.z = Math.round(t.z);
      this.sun.position.copy(t).addScaledVector(this.sunDir, 120);
    }
    this.grade.uniforms.time.value = (this.grade.uniforms.time.value + dt) % 10;
    this.composer.render(dt);
    // drop quality when the device can't keep up
    this.age += dt; this.ema += (dt * 1000 - this.ema) * 0.05;
    if (!Q && this.age > 3 && !this.locked) {
      // aim for 60: step down while frames take over 21 ms. If the lowest level is no faster
      // (a 30 Hz screen cap, or the script is the bottleneck), go back to the look we started with.
      this.slow = this.ema > 21 ? this.slow + dt : 0;
      if (this.slow > 2) {
        if (!this.ema0) this.ema0 = this.ema;
        if (this.level < 3) this.level++; else { this.locked = true; if (this.ema > this.ema0 * 0.85) this.level = this.level0; }
        this.slow = 0; this.age = 1; this._applyLevel();
      }
    }
  }

  // Physical sky + matching image-based lighting. Returns the sun direction.
  sky(scene, { elevation = 35, azimuth = 140, turbidity = 4, rayleigh = 1.6, mie = 0.004, envIntensity = 0.8 } = {}) {
    const dir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));
    const mk = () => {
      const s = new Sky(); s.scale.setScalar(1000); s.material.fragmentShader = s.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( min( texColor * 0.42, vec3( 1.6 ) ), 1.0 );'); s.userData.noShadow = 1; s.userData.gx = 1; s.material.fog = false;
      const u = s.material.uniforms; u.turbidity.value = turbidity; u.rayleigh.value = rayleigh; u.mieCoefficient.value = mie; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(dir);
      return s;
    };
    scene.add(mk());
    const tmp = new THREE.Scene(); tmp.add(mk());
    this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(tmp, 0, 0.1, 2000); scene.environment = this.envRT.texture; scene.environmentIntensity = envIntensity; tmp.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    return dir;
  }

  // Simple gradient dome + IBL for night / interior scenes.
  gradEnv(scene, top, mid, bot, { envIntensity = 0.6, visible = true } = {}) {
    const mk = () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(bot) } },
        vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
        fragmentShader: 'uniform vec3 a,b,c; varying vec3 p; void main(){ float h = normalize(p).y; vec3 col = h > 0.0 ? mix(b, a, pow(h, 0.55)) : mix(b, c, pow(-h, 0.4)); gl_FragColor = vec4(col, 1.0); }',
      }));
      m.userData.gx = 1; m.frustumCulled = false; return m;
    };
    if (visible) scene.add(mk());
    const tmp = new THREE.Scene(); tmp.add(mk());
    this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(tmp, 0, 0.1, 2000); scene.environment = this.envRT.texture; scene.environmentIntensity = envIntensity; tmp.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
}

// Tileable normal map from layered value noise.
export function noiseNormal(size = 256, cells = 24, strength = 2.2, octaves = 3) {
  const H = new Float32Array(size * size);
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, g = new Float32Array(n * n).map(() => Math.random()), amp = 1 / (1 << o);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * n, fy = (y / size) * n, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      H[y * size + x] += amp * ((g[y0 * n + x0] * (1 - sx) + g[y0 * n + x1] * sx) * (1 - sy) + (g[y1 * n + x0] * (1 - sx) + g[y1 * n + x1] * sx) * sy);
    }
  }
  return heightToNormal(H, size, strength);
}
export function heightToNormal(H, size, strength = 2) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = H[y * size + ((x + size - 1) % size)], r = H[y * size + ((x + 1) % size)], u = H[((y + size - 1) % size) * size + x], dn = H[((y + 1) % size) * size + x];
    let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1; const il = 1 / Math.hypot(nx, ny, nz);
    const i = (y * size + x) * 4; d[i] = (nx * il * 0.5 + 0.5) * 255; d[i + 1] = (ny * il * 0.5 + 0.5) * 255; d[i + 2] = (nz * il * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
// Normal map from a canvas drawing (white = high).
export function canvasNormal(size, draw, strength = 3) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const px = g.getImageData(0, 0, size, size).data, H = new Float32Array(size * size);
  for (let i = 0; i < H.length; i++) H[i] = px[i * 4] / 255;
  return heightToNormal(H, size, strength);
}

// Soft round sprite texture for particles and glows.
let _glow;
export function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (_glow = new THREE.CanvasTexture(c));
}

// Drifting ambient particles (dust, embers, pollen, fireflies) that follow the camera.
export function motes(scene, { count = 300, range = 30, height = 10, color = 0xffffff, size = 0.12, rise = 0.2, drift = 0.4, opacity = 0.7, additive = true } = {}) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * range * 2; pos[i * 3 + 1] = Math.random() * height; pos[i * 3 + 2] = (Math.random() - 0.5) * range * 2; seed[i] = Math.random() * 6.28; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glowTex(), transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true }));
  p.frustumCulled = false; scene.add(p);
  let t = 0;
  return (dt, cx, cz) => {
    t += dt;
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      pos[k] += Math.sin(t * 0.6 + seed[i]) * drift * dt; pos[k + 2] += Math.cos(t * 0.5 + seed[i] * 1.7) * drift * dt; pos[k + 1] += rise * dt * (0.5 + (seed[i] % 1));
      if (pos[k + 1] > height) pos[k + 1] = 0; if (pos[k + 1] < 0) pos[k + 1] = height;
      if (pos[k] - cx > range) pos[k] -= range * 2; else if (pos[k] - cx < -range) pos[k] += range * 2;
      if (pos[k + 2] - cz > range) pos[k + 2] -= range * 2; else if (pos[k + 2] - cz < -range) pos[k + 2] += range * 2;
    }
    g.attributes.position.needsUpdate = true;
  };
}
