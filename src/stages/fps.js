import * as THREE from 'three';
import { Coop } from '../coop.js';
import { isTouch } from '../input.js';
import { sfx, music } from '../audio.js';
import { FX, box, wall, makeDude, animDude, textSprite, canvasTex, collide, rayBoxes, raySphere, rand, clamp } from '../util.js';

const WAVES = [6, 8, 10];
const SPAWNS = [[-24, -24], [24, -24], [-26, -6], [26, -6], [0, -22], [-12, -26], [12, -26]];
const BOMB = { x: 0, z: -19 };
const START = { x: 0, z: 24 };

export function createFps(ctx) {
  const { net, input, ui } = ctx;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd3f5);
  scene.fog = new THREE.Fog(0xf2d9a8, 30, 95);
  const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.05, 200);
  camera.rotation.order = 'YXZ'; scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xfff4d8, 0x8a6a40, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(20, 40, 10); scene.add(sun);
  const fx = new FX(scene);
  const boxes = [];

  // ----- de_bucket -----
  const sandTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#d9b877'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rand(90, 160) | 0},${rand(70, 110) | 0},40,${rand(0.05, 0.2)})`; g.fillRect(rand(0, 256), rand(0, 256), rand(1, 5), rand(1, 5)); }
  });
  sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping; sandTex.repeat.set(16, 16);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshLambertMaterial({ map: sandTex }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const brick = canvasTex(128, 128, (g) => {
    g.fillStyle = '#c9a66b'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#a8854f'; g.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 16) % 2 ? 0 : 16; x < 128; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } }
  });
  const W = (x, z, w, d, h, color = 0xffffff, map = brick) => wall(scene, boxes, x, z, w, d, h, color, { map });
  W(0, -31, 64, 2, 7); W(0, 31, 64, 2, 7); W(-31, 0, 2, 64, 7); W(31, 0, 2, 64, 7);
  // mid structures
  W(-11, 2, 10, 2, 4.5); W(11, 2, 10, 2, 4.5); W(-15, 9, 2, 12, 4.5); W(15, 9, 2, 12, 4.5);
  W(0, -6, 6, 6, 3.2, 0xe8d0a0); W(-20, -12, 8, 2, 4); W(20, -12, 8, 2, 4);
  // crates (LTT orange)
  const crateTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#e8601c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#7a2c06'; g.lineWidth = 8; g.strokeRect(4, 4, 120, 120);
    g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText('lttstore', 64, 58); g.fillText('.com', 64, 82);
  });
  for (const [x, z, s] of [[-5, 14, 1.6], [-3.3, 14, 1.6], [6, 12, 1.6], [-22, 2, 1.6], [22, 4, 1.6], [8, -14, 1.6], [-8, -15, 1.6], [-8, -13.4, 1.6], [3, 20, 1.6], [-14, -22, 1.6], [14, -21, 1.6], [0, 9, 2.2]]) W(x, z, s, s, s, 0xffffff, crateTex);
  // KFC bombsite
  const kfcTex = canvasTex(512, 128, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 128);
    for (let x = 0; x < 512; x += 64) { g.fillStyle = '#d5121a'; g.fillRect(x, 0, 32, 128); }
    g.fillStyle = '#d5121a'; g.fillRect(96, 14, 320, 100); g.fillStyle = '#fff'; g.font = 'bold 86px Impact,sans-serif'; g.textAlign = 'center'; g.fillText('🍗 KFC', 256, 96);
  });
  W(0, -27.5, 20, 5, 5, 0xf4f4f4, null);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: kfcTex })); sign.position.set(0, 3.4, -24.97); scene.add(sign);
  scene.add(box(20.6, 0.5, 6, 0xd5121a, { y: 5.25, z: -27.3 }));
  const site = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 40), new THREE.MeshBasicMaterial({ color: 0xd5121a, side: THREE.DoubleSide }));
  site.rotation.x = -Math.PI / 2; site.position.set(BOMB.x, 0.03, BOMB.z); scene.add(site);
  // Tesla Superchargers + Cybertruck
  for (let i = 0; i < 4; i++) {
    const x = 26, z = 14 + i * 3;
    W(x, z, 0.5, 1.1, 2.2, 0xf8f8f8, null); scene.add(box(0.52, 0.5, 0.6, 0xe82127, { x, y: 1.7, z }));
  }
  const shape = new THREE.Shape([[-2.8, 0.4], [-2.8, 1.25], [-0.5, 2.0], [2.8, 1.3], [2.8, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
  const truck = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.1, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.8, roughness: 0.35 }));
  truck.position.set(-22, 0, 15); scene.add(truck);
  for (const [wx, wz] of [[-1.8, -0.05], [1.8, -0.05], [-1.8, 2.15], [1.8, 2.15]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12), new THREE.MeshLambertMaterial({ color: 0x111111 })); w.rotation.x = Math.PI / 2; w.position.set(-22 + wx, 0.5, 15 + wz); scene.add(w); }
  boxes.push({ x0: -24.8, x1: -19.2, z0: 15, z1: 17.1, h: 1.9 });
  // Boba stall
  W(-26, -20, 4, 4, 3, 0xf7c6d9, null);
  const boba = textSprite('🧋 BOBA BRYAN', { size: 1.1, color: '#ff5fa2' }); boba.position.set(-26, 4, -20); scene.add(boba);

  // Bomb (KFC bucket)
  const bomb = new THREE.Group();
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 0.8, 16), new THREE.MeshLambertMaterial({ map: canvasTex(128, 64, (g) => { for (let x = 0; x < 128; x += 16) { g.fillStyle = (x / 16) % 2 ? '#fff' : '#d5121a'; g.fillRect(x, 0, 16, 64); } }) }));
  bucket.position.y = 0.4;
  const led = box(0.16, 0.16, 0.16, 0xff0000, { y: 0.9, emissive: 0xff0000 });
  bomb.add(bucket, led); bomb.position.set(BOMB.x, 0, BOMB.z); bomb.visible = false; scene.add(bomb);

  // ----- viewmodel -----
  const gun = new THREE.Group();
  gun.add(box(0.07, 0.1, 0.62, 0x22252b, { z: -0.1 }), box(0.06, 0.18, 0.1, 0x3a2a1a, { y: -0.12, z: 0.1 }), box(0.05, 0.2, 0.08, 0x22252b, { y: -0.14, z: -0.12 }), box(0.03, 0.03, 0.3, 0x111111, { y: 0.02, z: -0.5 }));
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0 }));
  flash.position.set(0, 0.02, -0.7); gun.add(flash);
  gun.scale.setScalar(0.6); camera.add(gun);

  // ----- HUD -----
  ui.hud.className = 'cs';
  ui.hud.innerHTML = `<div class="obj" id="obj"></div><div class="cross"></div><div class="hitm" id="hitm"></div>
    <div class="bl">✚ <span id="hp">100</span><small>HEALTH</small></div><div class="br"><span id="ammo">30</span> / ∞<small>AK-4.7 "NOT A FLAMETHROWER"</small></div>
    <div class="prompt" id="prompt"></div><div class="bar" id="bar"><i></i></div><div class="vig" id="vig"></div>
    <div class="dead" id="dead"></div><div class="help" id="help">Click to lock mouse · WASD move · Click shoot · R reload · Space jump · E defuse</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  input.setButtons([{ id: 'fire', label: '🔫', cls: 'big p1' }, { id: 'jump', label: '⤒', cls: 'p2' }, { id: 'act', label: 'E', cls: 'p3' }, { id: 'reload', label: '↻', cls: 'p4' }]);
  input.lock(true);
  music('fps');
  ui.banner('COUNTER-STAG<small>Eliminate the short sellers. Protect the KFC.</small>', 3000);

  // ----- state -----
  const me = { x: START.x + rand(-3, 3), y: 0, z: START.z, vy: 0, yaw: 0, pitch: 0, hp: 100, ammo: 30, cd: 0, reload: 0, dead: 0, lastHurt: 0, defuse: 0 };
  let won = false, lastPh = -1, recoil = 0, bobT = 0, beepT = 0;

  const coop = new Coop(ctx, 'fps', scene, {
    makeEnemy(e) {
      const boss = e.k === 'boss';
      const g = makeDude({ shirt: boss ? 0x5a1a6a : 0x2a2a30, pants: 0x1a1a1e, tie: 0xd5121a, hair: 0x111111, scale: boss ? 1.5 : 1, skin: 0xe0b090 });
      g.add(box(0.5, 0.08, 0.06, 0x111111, { y: 1.7, z: 0.22 })); // shades
      if (boss) { const t = textSprite('HEDGE FUND MANAGER', { size: 0.4, color: '#ff6a6a' }); t.position.y = 2.5; g.add(t); }
      return g;
    },
    makeAvatar(p) {
      const g = makeDude({ shirt: 0x2b5fb8, pants: 0x23304a, hat: 0x1c2c4c });
      const t = textSprite(p.n || '?', { size: 0.42, color: '#8fd0ff' }); t.position.y = 2.45; g.add(t);
      return g;
    },
    animEnemy(e, dt) { animDude(e.obj, dt, e.moving, 1); e.obj.scale.setScalar((e.k === 'boss' ? 1.5 : 1) * (e.flash > 0 ? 1.12 : 1)); },
    animAvatar(a, p, dt, moving) { animDude(a.obj, dt, moving, 1); },
    onDie(m) {
      fx.burst(m.x, 1.2, m.z, 0x33cc55, 14, 5); fx.text('$TSLA +420', m.x, 2.2, m.z, '#4dff7a', 0.5);
      ui.toast(`<b>${m.n || '?'}</b> ︻╦╤─ ${m.k === 'boss' ? 'Hedge Fund Manager' : 'Short Seller'}`);
      if (m.by === net.id) sfx.kill();
    },
    hostTick,
  });
  const sh = () => coop.shared;

  coop.on('dmg', (m) => {
    if (m.to !== net.id || me.dead > 0 || won) return;
    me.hp -= m.d; me.lastHurt = 0; sfx.hurt();
    $('vig').style.opacity = 0.7; setTimeout(() => { $('vig').style.opacity = 0; }, 200);
    if (me.hp <= 0) { me.hp = 0; me.dead = 3.5; coop.emit('pdead', { n: ctx.name }); }
  });
  coop.on('pdead', (m) => ui.toast(`Short Seller ︻╦╤─ <b>${m.n}</b>`));
  coop.on('eshot', (m) => {
    const e = coop.ents.get(m.id); if (!e) return;
    const a = new THREE.Vector3(e.x, 1.4, e.z);
    const b = new THREE.Vector3(m.x + rand(-0.5, 0.5), 1.2 + rand(-0.4, 0.5), m.z + rand(-0.5, 0.5));
    fx.beam(a, b, 0xffaa33, 0.07, 0.03);
    if (Math.hypot(e.x - me.x, e.z - me.z) < 40) sfx.eshot();
  });
  coop.on('pshot', (m) => { if (m.f !== net.id) { fx.beam(new THREE.Vector3(...m.a), new THREE.Vector3(...m.b), 0xfff0a0, 0.06, 0.03); sfx.eshot(); } });
  coop.on('act', (m) => { if (coop.isHost && m.k === 'defuse' && sh().ph === 3) { sh().ph = 4; sh().by = m.n; } });
  coop.on('boom', () => {
    sfx.boom(); fx.burst(BOMB.x, 1, BOMB.z, 0xff6a00, 40, 12, 0.3);
    ui.banner('💥 11 HERBS & SPICES EVERYWHERE<small>The bomb re-arms. Defuse it this time!</small>');
    if (Math.hypot(me.x - BOMB.x, me.z - BOMB.z) < 14 && me.dead <= 0) { me.hp = Math.max(1, me.hp - 60); sfx.hurt(); }
  });

  function los(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return rayBoxes(ax, 1.5, az, dx / d, 0, dz / d, boxes, d) >= d - 0.01;
  }
  function spawnWave(n, withBoss) {
    for (let i = 0; i < n; i++) {
      const s = SPAWNS[(Math.random() * SPAWNS.length) | 0];
      coop.spawn('short', s[0] + rand(-2, 2), s[1] + rand(-2, 2), 60, { cd: rand(1, 3) });
    }
    if (withBoss) coop.spawn('boss', 0, -22, 450, { cd: 2 });
  }
  function hostTick(dt) {
    const s = sh();
    if (s.ph < 3) {
      if (s.sp !== s.ph) { s.sp = s.ph; spawnWave(WAVES[s.ph], s.ph === 2); s.k0 = s.k; }
      if (coop.count() === 0) s.ph++;
      if (s.ph === 3) s.bomb = 50;
    } else if (s.ph === 3) {
      s.bomb -= dt;
      if (coop.count() < 3 && Math.random() < dt * 0.5) spawnWave(1);
      if (s.bomb <= 0) { s.bomb = 50; coop.emit('boom'); }
    }
    for (const e of coop.ents.values()) {
      const t = coop.nearestPlayer(e.x, e.z);
      e.moving = false;
      if (!t) continue;
      const dx = t.x - e.x, dz = t.z - e.z, d = t.d || 0.01;
      const see = los(e.x, e.z, t.x, t.z);
      e.r = Math.atan2(dx, dz);
      const speed = e.k === 'boss' ? 2.4 : 3.4;
      const ox = e.x, oz = e.z;
      if (!see || d > 15) {
        let mx = dx / d, mz = dz / d;
        if (e.stuck > 0) { e.stuck -= dt; mx = e.sx; mz = e.sz; }
        e.x += mx * speed * dt; e.z += mz * speed * dt; e.moving = true;
      } else if (d > 5) {
        e.strafe = (e.strafe || 0) + dt;
        const dir = Math.sin(e.strafe * 0.9 + e.id) > 0 ? 1 : -1;
        e.x += (-dz / d) * dir * 1.6 * dt; e.z += (dx / d) * dir * 1.6 * dt; e.moving = true;
      }
      collide(e, 0.45, boxes);
      if (e.moving && !(e.stuck > 0) && Math.hypot(e.x - ox, e.z - oz) < speed * dt * 0.3) {
        const side = Math.random() < 0.5 ? 1 : -1; e.stuck = rand(0.6, 1.4); e.sx = (-dz / d) * side; e.sz = (dx / d) * side;
      }
      e.cd -= dt;
      if (see && d < 34 && e.cd <= 0) {
        e.cd = e.k === 'boss' ? 0.45 : rand(0.9, 1.7);
        const hit = Math.random() < clamp(0.55 - d * 0.012, 0.15, 0.5);
        coop.emit('eshot', { id: e.id, x: t.x, z: t.z });
        if (hit) coop.emit('dmg', { to: t.id, d: e.k === 'boss' ? 9 : 7 });
      }
    }
  }

  const dir = new THREE.Vector3();
  function aimTarget() {
    camera.getWorldDirection(dir);
    const ox = me.x, oy = me.y + 1.6, oz = me.z;
    const wallT = rayBoxes(ox, oy, oz, dir.x, dir.y, dir.z, boxes, 120);
    let best = null, bt = wallT, hs = false;
    for (const e of coop.ents.values()) {
      const sc = e.k === 'boss' ? 1.5 : 1;
      const th = raySphere(ox, oy, oz, dir.x, dir.y, dir.z, e.x, 1.68 * sc, e.z, 0.3 * sc);
      const tb = raySphere(ox, oy, oz, dir.x, dir.y, dir.z, e.x, 0.95 * sc, e.z, 0.6 * sc);
      if (th >= 0 && th < bt) { bt = th; best = e; hs = true; }
      else if (tb >= 0 && tb < bt) { bt = tb; best = e; hs = false; }
    }
    return { e: best, t: bt, hs };
  }
  function shoot(tg) {
    me.cd = 0.105; me.ammo--; recoil = 1; sfx.shot();
    flash.material.opacity = 1; flash.rotation.z = rand(0, 6);
    const end = new THREE.Vector3(me.x, me.y + 1.6, me.z).addScaledVector(dir, tg.t);
    const muzzle = new THREE.Vector3(0, 0.02, -0.7); gun.localToWorld(muzzle);
    fx.beam(muzzle, end, 0xfff0a0, 0.05, 0.02);
    coop.emit('pshot', { a: [me.x, me.y + 1.3, me.z].map((v) => +v.toFixed(1)), b: end.toArray().map((v) => +v.toFixed(1)) });
    if (tg.e) {
      const d = tg.hs ? 55 : 22;
      coop.hit(tg.e.id, d, { n: ctx.name });
      fx.text(tg.hs ? `HEADSHOT ${d}` : `${d}`, end.x, end.y + 0.3, end.z, tg.hs ? '#ff5544' : '#fff', 0.35);
      sfx.hit(); $('hitm').style.opacity = 1; setTimeout(() => { $('hitm').style.opacity = 0; }, 90);
    } else fx.burst(end.x, end.y, end.z, 0xc9a66b, 3, 2, 0.06);
    pitchKick = 0.012;
  }
  let pitchKick = 0;

  function update(dt) {
    const s = sh();
    // look + move
    if (input.locked) {
      const l = input.takeLook(), sens = isTouch ? 0.0026 : 0.0022;
      me.yaw -= l.x * sens; me.pitch = clamp(me.pitch - l.y * sens, -1.45, 1.45);
    }
    $('help').style.display = input.locked ? 'none' : '';
    if (me.dead > 0) {
      me.dead -= dt;
      $('dead').style.display = 'flex'; $('dead').innerHTML = `YOU GOT SHORTED<br>Respawning in ${Math.ceil(me.dead)}…`;
      if (me.dead <= 0) { me.hp = 100; me.x = START.x + rand(-3, 3); me.z = START.z; me.ammo = 30; $('dead').style.display = 'none'; }
    } else {
      const m = input.move, sp = 7.2;
      const fxv = -Math.sin(me.yaw), fzv = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
      me.x += (fxv * m.y + rx * m.x) * sp * dt; me.z += (fzv * m.y + rz * m.x) * sp * dt;
      if (input.hit('jump') && me.y <= 0.001) me.vy = 6.2;
      me.vy -= 18 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = Math.max(0, me.vy);
      collide(me, 0.4, boxes, me.y);
      if (Math.hypot(m.x, m.y) > 0.1 && me.y === 0) bobT += dt * 11;
      me.lastHurt += dt; if (me.lastHurt > 4 && me.hp < 100) me.hp = Math.min(100, me.hp + 10 * dt);

      // weapon
      me.cd -= dt;
      if (me.reload > 0) { me.reload -= dt; if (me.reload <= 0) me.ammo = 30; }
      else if ((input.hit('reload') && me.ammo < 30) || me.ammo <= 0) { me.reload = 1.4; sfx.reload(); }
      else if (me.cd <= 0 && !won) {
        const tg = aimTarget();
        if (input.down('fire') || (isTouch && tg.e)) shoot(tg);
      }
      // defuse
      const near = s.ph === 3 && Math.hypot(me.x - BOMB.x, me.z - BOMB.z) < 3.4;
      $('prompt').style.display = near ? 'block' : 'none';
      if (near) {
        $('prompt').textContent = isTouch ? 'Hold E to defuse the Zinger bomb' : 'Hold E to defuse the Zinger bomb';
        if (input.down('act')) { me.defuse += dt / 4; if (me.defuse >= 1) { me.defuse = 0; coop.emit('act', { k: 'defuse', n: ctx.name }); } }
        else me.defuse = 0;
      } else me.defuse = 0;
      $('bar').style.display = me.defuse > 0 ? 'block' : 'none'; $('bar').firstChild.style.width = me.defuse * 100 + '%';
    }

    // camera + gun
    pitchKick *= 0.8; recoil = Math.max(0, recoil - dt * 9);
    camera.position.set(me.x, me.y + 1.6 + Math.sin(bobT) * 0.035 - (me.dead > 0 ? 1.2 : 0), me.z);
    camera.rotation.set(me.pitch + pitchKick, me.yaw, 0);
    gun.position.set(0.2 + Math.cos(bobT * 0.5) * 0.006, -0.19 + Math.sin(bobT) * 0.006 - (me.reload > 0 ? 0.14 : 0), -0.42 + recoil * 0.04);
    gun.rotation.x = recoil * 0.06 - (me.reload > 0 ? 0.6 : 0);
    flash.material.opacity = Math.max(0, flash.material.opacity - dt * 14);

    // shared state → HUD
    Object.assign(coop.me, { x: me.x, y: me.y, z: me.z, r: me.yaw + Math.PI, hp: me.hp });
    coop.update(dt, { n: ctx.name });
    fx.update(dt);
    bomb.visible = s.ph === 3;
    if (s.ph !== lastPh) {
      if (lastPh >= 0 || s.ph > 0) {
        if (s.ph === 1 || s.ph === 2) ui.banner(`WAVE ${s.ph + 1}<small>${s.ph === 2 ? 'The Hedge Fund Manager has entered the chat' : 'More shorts incoming'}</small>`);
        if (s.ph === 3) { ui.banner('THE BOMB HAS BEEN PLANTED<small>Get to the KFC and defuse it</small>'); sfx.quest(); }
      }
      lastPh = s.ph;
    }
    if (s.ph === 3) {
      beepT -= dt; led.visible = beepT > 0.15;
      if (beepT <= 0) { beepT = clamp(s.bomb / 25, 0.15, 1); if (Math.hypot(me.x - BOMB.x, me.z - BOMB.z) < 30) sfx.beep(); }
    }
    const left = coop.count();
    $('obj').innerHTML = !coop.ready ? 'Syncing with squad…'
      : s.ph < 3 ? `Wave ${s.ph + 1}/3 — Short sellers left: ${left}<small>${1 + coop.avatars.size} counter-stag${coop.avatars.size ? 's' : ''} online</small>`
        : s.ph === 3 ? `💣 DEFUSE THE ZINGER BOMB — 0:${String(Math.max(0, Math.ceil(s.bomb))).padStart(2, '0')}<small>Bombsite KFC (north)</small>` : 'Counter-Stags win';
    $('hp').textContent = Math.ceil(me.hp);
    $('ammo').textContent = me.reload > 0 ? '--' : me.ammo;
    if (s.ph >= 4 && !won) {
      won = true; ui.banner(`BOMB DEFUSED<small>${s.by || 'Counter-Stags'} saved the chicken. Counter-Stags win.</small>`, 4000); ctx.win();
    }
  }

  return { scene, camera, update, dispose() { coop.dispose(); music(null); } };
}
