import * as THREE from 'three';
import { Coop } from '../coop.js';
import { isTouch } from '../input.js';
import { sfx, music } from '../audio.js';
import { noiseNormal, motes } from '../gfx.js';
import { FX, box, wall, makeDude, animDude, textSprite, emojiSprite, canvasTex, collide, rand, clamp, angLerp } from '../util.js';

// Shared action-RPG engine used by Stage 2 (third-person, WoW-style) and Stage 3 (isometric, Diablo-style).
function createArpg(ctx, cfg) {
  const { net, input, ui } = ctx;
  const scene = new THREE.Scene();
  const iso = cfg.cam === 'iso', wow = cfg.id === 'wow', d4 = cfg.id === 'd4';
  const camera = new THREE.PerspectiveCamera(iso ? 32 : 62, innerWidth / innerHeight, 0.1, 400);
  const fx = new FX(scene);
  const boxes = [];
  cfg.build(scene, boxes, ctx.gfx);

  const npcs = (cfg.npcs || []).map((n) => {
    const obj = n.make(); obj.position.set(n.x, 0, n.z); obj.rotation.y = n.r || 0; scene.add(obj);
    const mark = textSprite('!', { size: 1.3, color: '#ffe14a' }); mark.position.set(n.x, 3.4, n.z); scene.add(mark);
    boxes.push({ x0: n.x - 0.4, x1: n.x + 0.4, z0: n.z - 0.4, z1: n.z + 0.4, h: 2 });
    return { ...n, obj, mark };
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 40, 12, 1, true), new THREE.MeshBasicMaterial({ color: cfg.beaconColor || 0xffe14a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  beacon.position.y = 20; scene.add(beacon);

  // ----- HUD -----
  ui.hud.className = 'rpg ' + (cfg.skin || '');
  ui.hud.innerHTML = `<div class="obj" id="obj"></div>
    <div class="frame"><b>${ctx.name}</b> · <span id="cls"></span><div class="hpb"><i id="hpb"></i></div>${wow ? '<div class="mpb"><i id="mpb"></i></div>' : ''}</div>
    <div class="xp"><i id="xpb"></i><span id="xpt"></span></div><div class="castbar" id="cast"><i></i><span></span></div>
    ${wow ? '<div class="qlog" id="qlog"></div><div class="chat" id="chat"></div><div class="roll" id="roll"></div>' : ''}
    ${d4 ? '<div class="gold" id="gold"></div>' : ''}
    <div class="frame tgt" id="tgt"><span id="tn"></span><div class="hpb"><i id="thp"></i></div></div>
    <div class="globe"><i id="globe"></i></div>
    <div class="bar">${cfg.abilities.map((a, i) => `<div class="ab" title="${a.name}"><u>${i + 1}</u>${a.icon}<i id="cd${i}"></i></div>`).join('')}</div>
    <div class="prompt" id="prompt"></div><div class="dialog" id="dialog"></div><div class="vig" id="vig"></div><div class="dead" id="dead"></div>
    <div class="help" id="help">${iso ? 'WASD move' : 'Click to lock mouse · WASD move · Mouse look'} · Hold click / 1 attack · 2 3 4 abilities · E talk${d4 ? ' · SPACE evade · walk over loot to pick it up' : ''}</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  input.setButtons([...cfg.abilities.map((a, i) => ({ id: 'a' + (i + 1), label: a.icon, cls: (i === 0 ? 'big ' : '') + 'p' + (i + 1) })), { id: 'act', label: '💬', cls: 'p5' }, ...(d4 ? [{ id: 'dodge', label: '⤳', cls: 'p6' }] : [])]);
  input.lock(!iso);
  music(cfg.music);
  ui.banner(cfg.intro, 3200);

  // ----- player -----
  const me = { x: cfg.spawn[0] + rand(-2, 2), z: cfg.spawn[1] + rand(-2, 2), r: Math.PI, hp: 100, dead: 0, cds: [0, 0, 0, 0], cast: 0, lastHurt: 9, target: null, xp: 0, lvl: wow ? 60 : 1, mana: 100, bonus: 1, gold: 0, iframe: 0, dodgeCd: 0, dash: 0, dvx: 0, dvz: 0, casting: null };
  let camYaw = iso ? Math.PI / 4 : 0, camPitch = iso ? 0.82 : 0.32;
  const body = cfg.makeHero(); scene.add(body);
  let clockT = 0;
  let won = false, lastPh = -1, dialogT = 0, rollT = 0, rollItem = null, myRoll = null, manaWarn = 0, chatT = 4;
  const rolls = [], drops = [], qText = [];
  const AFFIX = ['Molten', 'Vampiric', 'Overcooked', 'Michelin-Starred'];
  const RAR = [{ n: 'Magic', c: '#6a8cff', h: 0x4a6cff, b: 0.03 }, { n: 'Rare', c: '#ffe14a', h: 0xffd020, b: 0.06 }, { n: 'Legendary', c: '#ff8a1f', h: 0xff7a10, b: 0.15 }];
  const isElite = (e) => d4 && !cfg.kinds[e.k].boss && e.mhp > cfg.kinds[e.k].hp * 2;
  const chat = (html) => { if (!wow) return; const c = $('chat'); const d = document.createElement('div'); d.innerHTML = html; c.appendChild(d); while (c.children.length > 6) c.firstChild.remove(); };
  function gainXp(n) {
    me.xp += n;
    while (me.xp >= 150) {
      me.xp -= 150; me.lvl++; me.bonus += 0.06; me.hp = 100; me.mana = 100; sfx.win();
      fx.text(wow ? `DING! Level ${me.lvl}` : `LEVEL ${me.lvl}`, me.x, 3.2, me.z, '#ffe14a', 0.8); fx.ring(me.x, me.z, 4, 0xffe14a, 0.5); fx.burst(me.x, 1, me.z, 0xffe14a, 30, 7, 0.16);
      ui.toast(wow ? `<b>DING!</b> You are now level ${me.lvl} (+6% damage)` : `<b>LEVEL UP</b> — level ${me.lvl}, +1 skill point (+6% damage)`);
      chat(`<span style="color:#40ff40">[Guild] Linus: grats ${ctx.name}!</span>`);
    }
  }
  function drop(kind, x, z, rar) {
    const g = new THREE.Group(); let name = '';
    if (kind === 'gold') { for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0xffc830, metalness: 1, roughness: 0.3, emissive: 0x5a3a00 })); c.position.set(rand(-0.25, 0.25), 0.05 + i * 0.05, rand(-0.25, 0.25)); g.add(c); } }
    else if (kind === 'orb') { const o = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2.5, roughness: 0.2 })); o.position.y = 0.5; g.add(o); }
    else {
      const R = RAR[rar]; name = cfg.loot[(Math.random() * cfg.loot.length) | 0].replace(/^[^:]*:\s*/, '');
      const it = box(0.4, 0.4, 0.4, R.h, { y: 0.4, emissive: R.h, glow: 1.5 }); it.rotation.set(0.6, 0.6, 0); g.add(it);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, rar === 2 ? 16 : 6, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(R.h).multiplyScalar(2.5), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.y = rar === 2 ? 8 : 3; g.add(beam);
      const t = textSprite(name, { size: 0.42, color: R.c }); t.position.y = 1.5; g.add(t);
      if (rar === 2) { sfx.quest(); fx.ring(x, z, 2.5, R.h, 0.5); }
    }
    g.position.set(x, 0, z); scene.add(g); drops.push({ g, x, z, kind, rar, name, t: 0 });
  }

  const coop = new Coop(ctx, cfg.id, scene, {
    makeEnemy(e) {
      const g = cfg.kinds[e.k].make();
      if (isElite(e)) {
        const t = textSprite(`${AFFIX[e.id % 4]} ${cfg.kinds[e.k].name}`, { size: 0.45, color: '#ffb020' }); t.position.y = 2.6; g.add(t);
        const halo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a10).multiplyScalar(3), side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.06; g.add(halo);
      }
      if (cfg.kinds[e.k].boss) { const t = textSprite(cfg.kinds[e.k].name, { size: 0.9, color: '#ff6a4a' }); t.position.y = cfg.kinds[e.k].height + 1; g.add(t); }
      return g;
    },
    makeAvatar(p) {
      const g = cfg.makeHero();
      const t = textSprite(p.n || '?', { size: 0.45, color: '#8fd0ff' }); t.position.y = 2.5; g.add(t);
      return g;
    },
    animEnemy(e, dt) {
      const kd = cfg.kinds[e.k];
      e.t = (e.t || Math.random() * 6) + dt;
      const hop = kd.hop ? Math.abs(Math.sin(e.t * (e.moving ? 7 : 3))) * kd.hop : 0;
      e.obj.position.y = hop;
      const s = (kd.scale || 1) * (e.flash > 0 ? 1.15 : 1) * (e.st ? 1.12 : 1) * (isElite(e) ? 1.45 : 1);
      e.obj.scale.set(s, s * (kd.hop ? 1 - hop * 0.25 : 1), s);
      if (e.obj.userData.legL) animDude(e.obj, dt, e.moving, e.st);
    },
    animAvatar(a, p, dt, moving) { animDude(a.obj, dt, moving, 0); },
    elite: (e) => isElite(e),
    onDie(m) {
      const kd = cfg.kinds[m.k];
      fx.burst(m.x, 1, m.z, kd.color, kd.boss ? 60 : 12, kd.boss ? 12 : 5, kd.boss ? 0.3 : 0.14);
      const loot = cfg.loot[(Math.random() * cfg.loot.length) | 0];
      fx.text(loot, m.x, 2.4, m.z, cfg.lootColor, 0.55);
      if (m.by === net.id) { sfx.kill(); ui.toast(`You receive loot: <b style="color:${cfg.lootColor}">${loot}</b>`); }
      if (kd.boss) { sfx.boom(); ui.toast(`<b>${m.n || 'The party'}</b> has slain ${kd.name}!`); }
      if (m.by === net.id) gainXp(kd.boss ? 400 : m.el ? 90 : 30);
      if (wow && kd.boss) { rollItem = '[Wide Straw of the Kraken]'; rollT = 7; myRoll = null; rolls.length = 0; $('roll').style.display = 'block'; $('roll').innerHTML = `<b style="color:#a335ee">${rollItem}</b><small>Epic · Binds when picked up</small><div><button data-r="Need">🎲 Need${isTouch ? '' : ' [N]'}</button><button data-r="Greed">💰 Greed${isTouch ? '' : ' [G]'}</button></div>`; $('roll').querySelectorAll('button').forEach((b) => { b.onclick = () => doRoll(b.dataset.r); }); }
      if (d4) {
        const r = Math.random();
        if (kd.boss) { for (let i = 0; i < 3; i++) drop('item', m.x + rand(-2, 2), m.z + rand(-2, 2), 2); for (let i = 0; i < 5; i++) drop('gold', m.x + rand(-3, 3), m.z + rand(-3, 3)); }
        else if (m.el) { drop('item', m.x, m.z, Math.random() < 0.5 ? 2 : 1); drop('gold', m.x + 0.8, m.z + 0.4); }
        else if (r < 0.2) drop('item', m.x, m.z, r < 0.03 ? 2 : r < 0.09 ? 1 : 0); else if (r < 0.6) drop('gold', m.x, m.z); else if (r < 0.78) drop('orb', m.x, m.z);
      }
    },
    hostTick,
  });
  const sh = () => coop.shared;
  const api = {
    coop,
    get sh() { return coop.shared; },
    get kills() { return coop.shared.k - (coop.shared.k0 || 0); },
    spawn(k, x, z) {
      const kd = cfg.kinds[k];
      const hp = kd.boss ? Math.round(kd.hp * (1 + 0.6 * (coop.players().length - 1))) : d4 && Math.random() < 0.14 ? kd.hp * 3 : kd.hp;
      return coop.spawn(k, x, z, hp, { cd: rand(0.3, 1), aoeT: 3 });
    },
    pack(k, n, x, z, spread) { for (let i = 0; i < n; i++) api.spawn(k, x + rand(-spread, spread), z + rand(-spread, spread)); },
    count: (k) => coop.count(k),
  };

  function doRoll(kind) {
    if (myRoll || rollT <= 0) return;
    myRoll = kind; coop.emit('roll', { n: ctx.name, t: kind, v: 1 + ((Math.random() * 100) | 0) }); $('roll').querySelector('div').innerHTML = `You selected ${kind}`;
  }
  coop.on('roll', (m) => { rolls.push(m); chat(`<span style="color:#ffe14a">${m.n} rolls ${m.t} (${m.v}) for <b style="color:#a335ee">${rollItem}</b></span>`); sfx.ui(); });
  function hurt(d) {
    if (me.dead > 0 || won) return;
    if (me.iframe > 0) { fx.text('Evaded', me.x, 2.6, me.z, '#9ad8ff', 0.4); return; }
    if (me.casting && wow) me.casting.t = Math.min(me.casting.total, me.casting.t + 0.3);
    me.hp -= d; me.lastHurt = 0; sfx.hurt();
    $('vig').style.opacity = 0.6; setTimeout(() => { $('vig').style.opacity = 0; }, 200);
    if (me.hp <= 0) { me.hp = 0; me.dead = 4; ui.toast('You died. Release spirit…'); }
  }
  coop.on('dmg', (m) => { if (m.to === net.id) hurt(m.d); });
  coop.on('aoe', (m) => {
    fx.ring(m.x, m.z, m.r, cfg.aoeColor, m.delay, () => {
      fx.burst(m.x, 0.5, m.z, cfg.aoeColor, 14, 6, 0.2); sfx.nova();
      if (Math.hypot(me.x - m.x, me.z - m.z) < m.r) hurt(m.d);
    });
  });
  coop.on('pfx', (m) => {
    if (m.f === net.id) return;
    if (m.k === 'bolt') fx.beam(new THREE.Vector3(m.a[0], 1.3, m.a[1]), new THREE.Vector3(m.b[0], 1, m.b[1]), m.c, 0.15, 0.12);
    if (m.k === 'nova') fx.ring(m.a[0], m.a[1], m.r, m.c, 0.35);
    if (m.k === 'heal') { fx.burst(m.a[0], 1, m.a[1], 0x55ff88, 10, 3); if (Math.hypot(me.x - m.a[0], me.z - m.a[1]) < 8 && me.dead <= 0) me.hp = Math.min(100, me.hp + m.amt / 2); }
  });
  coop.on('act', (m) => {
    if (m.k !== 'talk') return;
    const ph = cfg.phases[m.ph];
    if (ph?.talk) { $('dialog').innerHTML = `<b>${npcs[ph.talk.npc].name}</b>${ph.talk.say}`; $('dialog').style.display = 'block'; dialogT = 9; sfx.quest(); }
    if (coop.isHost && m.ph === sh().ph && ph?.talk) sh().ph++;
  });

  function hostTick(dt) {
    const s = sh();
    const ph = cfg.phases[s.ph];
    if (ph) {
      if (s.en !== s.ph) { s.en = s.ph; s.k0 = s.k; ph.enter?.(api); }
      else if (ph.done?.(api)) s.ph++;
      ph.tick?.(api, dt);
    }
    const list = [...coop.ents.values()];
    for (const e of list) {
      const kd = cfg.kinds[e.k];
      const t = coop.nearestPlayer(e.x, e.z);
      e.moving = false;
      if (e.stT > 0) { e.stT -= dt; if (e.stT <= 0) e.st = 0; }
      if (!t) continue;
      if (!e.aggro && t.d < kd.aggro) e.aggro = 1;
      if (e.aggro && t.d > 45 && !kd.boss) e.aggro = 0;
      if (!e.aggro) continue;
      const dx = t.x - e.x, dz = t.z - e.z, d = t.d || 0.01;
      e.r = Math.atan2(dx, dz);
      if (d > kd.range) { e.x += (dx / d) * kd.speed * dt; e.z += (dz / d) * kd.speed * dt; e.moving = true; }
      e.cd -= dt;
      if (d <= kd.range + 0.4 && e.cd <= 0) { e.cd = kd.rate; e.st = 1; e.stT = 0.25; coop.emit('dmg', { to: t.id, d: Math.round(kd.dmg * (isElite(e) ? 1.6 : 1)) }); }
      for (const o of list) {
        if (o === e) continue;
        const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), min = (kd.radius || 0.7) + (cfg.kinds[o.k].radius || 0.7);
        if (od < min && od > 0.001) { e.x += (ox / od) * (min - od) * 0.5; e.z += (oz / od) * (min - od) * 0.5; }
      }
      collide(e, kd.radius || 0.6, boxes);
      if (kd.aoe) {
        e.aoeT -= dt;
        if (e.aoeT <= 0) {
          e.aoeT = kd.aoe.every;
          for (const p of coop.players()) if (p.hp > 0) coop.emit('aoe', { x: p.x, z: p.z, r: kd.aoe.r, delay: kd.aoe.delay, d: kd.aoe.d });
        }
        const stage = e.hp < e.mhp * 0.33 ? 2 : e.hp < e.mhp * 0.66 ? 1 : 0;
        if (stage > (e.sum || 0)) { e.sum = stage; api.pack(kd.summon, 4, e.x, e.z, 6); for (const a of coop.ents.values()) a.aggro = a.aggro || 1; }
      }
    }
  }

  function pickTarget(range) {
    let best = null, bs = 1e9;
    const fwx = -Math.sin(camYaw), fwz = -Math.cos(camYaw);
    for (const e of coop.ents.values()) {
      const dx = e.x - me.x, dz = e.z - me.z, d = Math.hypot(dx, dz);
      if (d > range) continue;
      let score = d;
      if (!iso && d > 3) score += (1 - (dx * fwx + dz * fwz) / d) * 14;
      if (score < bs) { bs = score; best = e; }
    }
    return best;
  }
  function useAbility(i, cast) {
    const a = cfg.abilities[i];
    if (me.cds[i] > 0 || me.dead > 0 || won || (me.casting && !cast)) return;
    const cost = wow ? a.mana ?? [0, 15, 20, 35][i] : 0;
    if (me.mana < cost) { if (manaWarn <= 0) { ui.toast('<span style="color:#f66">Not enough mana</span>'); manaWarn = 1.5; } return; }
    if (wow && a.type === 'big' && !cast) {
      if (!pickTarget(a.range)) { ui.toast('No target in range'); return; }
      me.casting = { i, t: 1.5, total: 1.5 }; return;
    }
    me.mana -= cost;
    const crit = Math.random() < 0.2;
    const dmg = Math.round(a.dmg * rand(0.85, 1.2) * me.bonus * (crit ? 2 : 1)), cs = crit ? '!' : '';
    if (a.type === 'bolt' || a.type === 'big') {
      const t = pickTarget(a.range);
      if (!t) { if (i > 0) ui.toast('No target in range'); return; }
      me.target = t.id; me.r = Math.atan2(t.x - me.x, t.z - me.z);
      const from = new THREE.Vector3(me.x, 1.4, me.z), to = new THREE.Vector3(t.x, 1, t.z);
      if (a.type === 'big') {
        const top = new THREE.Vector3(t.x + 2, 16, t.z + 2);
        fx.beam(top, to, a.color, 0.35, 0.5); fx.burst(t.x, 1, t.z, a.color, 24, 8, 0.2); sfx.boom();
        fx.text(a.shout || a.name, t.x, 3.4, t.z, '#fff', 0.5);
      } else { fx.beam(from, to, a.color, 0.14, 0.12); fx.burst(t.x, 1.1, t.z, a.color, 4, 3, 0.1); sfx.bolt(); }
      coop.hit(t.id, dmg, { n: ctx.name });
      fx.text(dmg + cs, t.x + rand(-0.4, 0.4), 2.2, t.z, a.type === 'big' ? '#ffb020' : crit ? '#ffe14a' : '#fff', a.type === 'big' ? 0.7 : crit ? 0.62 : 0.42);
      coop.emit('pfx', { k: 'bolt', a: [me.x, me.z], b: [t.x, t.z], c: a.color });
    } else if (a.type === 'nova') {
      fx.ring(me.x, me.z, a.r, a.color, 0.35); sfx.nova();
      for (const e of coop.ents.values()) if (Math.hypot(e.x - me.x, e.z - me.z) < a.r + 0.8) { coop.hit(e.id, dmg, { n: ctx.name }); fx.text(dmg + cs, e.x, 2.2, e.z, '#ffe14a', crit ? 0.62 : 0.45); }
      coop.emit('pfx', { k: 'nova', a: [me.x, me.z], r: a.r, c: a.color });
    } else if (a.type === 'heal') {
      me.hp = Math.min(100, me.hp + a.amt); sfx.heal(); fx.burst(me.x, 1, me.z, 0x55ff88, 12, 3);
      fx.text(a.shout || `+${a.amt}`, me.x, 2.6, me.z, '#6fff9a', 0.45);
      coop.emit('pfx', { k: 'heal', a: [me.x, me.z], amt: a.amt });
    }
    me.cds[i] = a.cd; me.cast = 0.25;
  }

  function update(dt) {
    const s = sh();
    const phase = cfg.phases[s.ph];
    if (!iso && input.locked) {
      const l = input.takeLook(), sens = isTouch ? 0.003 : 0.0025;
      camYaw -= l.x * sens; camPitch = clamp(camPitch + l.y * sens, 0.05, 1.2);
    }
    $('help').style.display = (iso ? clockT < 12 && innerWidth > 900 : !input.locked) ? '' : 'none';
    let moving = false;
    if (me.dead > 0) {
      me.dead -= dt;
      $('dead').style.display = 'flex'; $('dead').innerHTML = `${cfg.deathText}<br>Resurrecting in ${Math.ceil(me.dead)}…`;
      if (me.dead <= 0) { me.hp = 100; me.x = cfg.spawn[0]; me.z = cfg.spawn[1]; $('dead').style.display = 'none'; }
    } else {
      const m = input.move;
      const fxv = -Math.sin(camYaw), fzv = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      const vx = fxv * m.y + rx * m.x, vz = fzv * m.y + rz * m.x;
      if (d4 && input.hit('dodge') && me.dodgeCd <= 0) {
        const l = Math.hypot(vx, vz); me.dvx = l > 0.1 ? vx / l : Math.sin(me.r); me.dvz = l > 0.1 ? vz / l : Math.cos(me.r);
        me.dash = 0.2; me.iframe = 0.45; me.dodgeCd = 4; sfx.bolt(); fx.burst(me.x, 0.8, me.z, 0xd0d8e0, 10, 4, 0.1);
      }
      if (me.dash > 0) { me.dash -= dt; me.x += me.dvx * 30 * dt; me.z += me.dvz * 30 * dt; moving = true; }
      else if (Math.hypot(vx, vz) > 0.1) {
        if (me.casting) { me.casting = null; ui.toast('<span style="color:#f66">Interrupted</span>'); }
        me.x += vx * 7.5 * dt; me.z += vz * 7.5 * dt; moving = true;
        if (me.cast <= 0) me.r = angLerp(me.r, Math.atan2(vx, vz), Math.min(1, dt * 12));
      }
      collide(me, 0.45, boxes);
      me.x = clamp(me.x, cfg.bounds[0], cfg.bounds[1]); me.z = clamp(me.z, cfg.bounds[2], cfg.bounds[3]);
      me.lastHurt += dt; if (me.lastHurt > 5 && me.hp < 100) me.hp = Math.min(100, me.hp + 6 * dt);
      if (input.down('a1')) useAbility(0);
      for (let i = 1; i < 4; i++) if (input.hit('a' + (i + 1))) useAbility(i);
    }
    clockT += dt;
    me.cast -= dt; me.iframe -= dt; me.dodgeCd -= dt; manaWarn -= dt;
    if (wow) me.mana = Math.min(100, me.mana + 7 * dt);
    if (me.casting) {
      me.casting.t -= dt; me.cast = 0.2;
      if (me.dead > 0) me.casting = null;
      else if (me.casting.t <= 0) { const ci = me.casting.i; me.casting = null; useAbility(ci, true); }
    }
    const cb = $('cast'); cb.style.display = me.casting ? 'block' : 'none';
    if (me.casting) { cb.firstChild.style.width = (1 - me.casting.t / me.casting.total) * 100 + '%'; cb.lastChild.textContent = cfg.abilities[me.casting.i].name; }
    // ground loot
    for (let i = drops.length - 1; i >= 0; i--) {
      const dr = drops[i]; dr.t += dt; dr.g.rotation.y += dt * 1.5;
      const dd = Math.hypot(dr.x - me.x, dr.z - me.z);
      if (dr.kind !== 'item' && dd < 5 && dd > 0.1) { dr.x += ((me.x - dr.x) / dd) * 9 * dt; dr.z += ((me.z - dr.z) / dd) * 9 * dt; dr.g.position.set(dr.x, 0, dr.z); }
      if (dd < 1.3 && me.dead <= 0 && dr.t > 0.3) {
        if (dr.kind === 'gold') { const n = 20 + ((Math.random() * 60) | 0); me.gold += n; fx.text(`+${n} gold`, me.x, 2.4, me.z, '#ffd54a', 0.38); sfx.pickup(); }
        else if (dr.kind === 'orb') { me.hp = Math.min(100, me.hp + 30); fx.text('+30', me.x, 2.4, me.z, '#ff6a6a', 0.45); sfx.heal(); }
        else { const R = RAR[dr.rar]; me.bonus += R.b; sfx.quest(); ui.toast(`Equipped <b style="color:${R.c}">${R.n}: ${dr.name}</b> (+${Math.round(R.b * 100)}% damage)`); fx.burst(me.x, 1, me.z, R.h, 16, 5, 0.14); }
        scene.remove(dr.g); drops.splice(i, 1);
      } else if (dr.t > 60) { scene.remove(dr.g); drops.splice(i, 1); }
    }
    // loot roll + zone chat
    if (wow) {
      if (rollT > 0) {
        if (input.hit('need')) doRoll('Need'); if (input.hit('greed')) doRoll('Greed');
        rollT -= dt;
        if (rollT < 2.5 && !myRoll) doRoll('Greed');
        if (rollT <= 0) {
          const best = rolls.filter((r) => r.t === 'Need').sort((a, b) => b.v - a.v)[0] || rolls.sort((a, b) => b.v - a.v)[0];
          if (best) { chat(`<span style="color:#ffe14a"><b>${best.n}</b> won <b style="color:#a335ee">${rollItem}</b></span>`); ui.toast(`<b>${best.n}</b> receives loot: <b style="color:#a335ee">${rollItem}</b>`); }
          $('roll').style.display = 'none';
        }
      }
      chatT -= dt;
      if (chatT <= 0) { chatT = rand(7, 12); chat(cfg.chatter[(Math.random() * cfg.chatter.length) | 0]); }
    }
    for (let i = 0; i < 4; i++) {
      me.cds[i] = Math.max(0, me.cds[i] - dt);
      const pct = (me.cds[i] / cfg.abilities[i].cd) * 100;
      $('cd' + i).style.height = pct + '%';
      const tb = input.touchRoot.querySelector(`[data-id=a${i + 1}]`); if (tb && i > 0) tb.style.opacity = pct > 0 ? 0.35 : 1;
    }
    body.position.set(me.x, 0, me.z); body.rotation.y = me.r; body.visible = me.dead <= 0;
    animDude(body, dt, moving, me.cast > 0);

    // camera
    const D = iso ? 25 : 8.5;
    const cx = me.x + Math.sin(camYaw) * Math.cos(camPitch) * D, cz = me.z + Math.cos(camYaw) * Math.cos(camPitch) * D;
    camera.position.set(cx, 1.5 + Math.sin(camPitch) * D, cz);
    camera.lookAt(me.x, 1.5, me.z);

    // NPC talk
    let prompt = '';
    npcs.forEach((n, i) => {
      const active = phase?.talk?.npc === i;
      n.mark.visible = active; n.mark.position.y = 3.4 + Math.sin(performance.now() / 300) * 0.15;
      if (active && Math.hypot(me.x - n.x, me.z - n.z) < 4.5) {
        prompt = `${isTouch ? 'Tap 💬' : 'Press E'} to talk to ${n.name}`;
        if (input.hit('act')) coop.emit('act', { k: 'talk', ph: s.ph });
      }
    });
    $('prompt').style.display = prompt ? 'block' : 'none'; $('prompt').textContent = prompt;
    if (dialogT > 0) { dialogT -= dt; if (dialogT <= 0) $('dialog').style.display = 'none'; }

    Object.assign(coop.me, { x: me.x, y: 0, z: me.z, r: me.r, hp: me.hp });
    coop.update(dt, { n: ctx.name });
    fx.update(dt);
    cfg.tick?.(dt, camera.position.x, camera.position.z);

    // objective + beacon
    const at = phase?.at && (typeof phase.at === 'function' ? phase.at(api) : phase.at);
    beacon.visible = !!at; if (at) beacon.position.set(at[0], 20, at[1]);
    $('obj').innerHTML = !coop.ready ? 'Syncing with party…' : phase ? `${phase.text(api)}<small>${cfg.zone} · party of ${1 + coop.avatars.size}</small>` : 'Victory!';
    if (s.ph !== lastPh) { if (lastPh >= 0 && phase?.banner) { ui.banner(phase.banner); sfx.quest(); } lastPh = s.ph; }

    // frames
    $('hpb').style.width = me.hp + '%'; $('globe').style.height = me.hp + '%';
    $('xpb').style.width = (me.xp / 150) * 100 + '%'; $('xpt').textContent = `Level ${me.lvl} · ${Math.round(me.bonus * 100)}% damage`;
    $('cls').textContent = cfg.className.replace(/Lvl \d+/, 'Lvl ' + me.lvl);
    if (wow) {
      $('mpb').style.width = me.mana + '%';
      if (phase) qText[s.ph] = phase.text(api);
      for (let i = 0; i < s.ph; i++) qText[i] = (qText[i] || cfg.phases[i].text(api)).replace(/(\d+)\/(\d+)/, '$2/$2');
      $('qlog').innerHTML = '<b>Quest Log</b>' + cfg.phases.slice(0, s.ph + 1).map((p, i) => `<div class="${i < s.ph ? 'dn' : ''}">${i < s.ph ? '✓' : '•'} ${qText[i] || p.text(api)}</div>`).join('');
    }
    if (d4) $('gold').innerHTML = `<b>${me.gold}</b> gold${me.dodgeCd > 0 ? ` · evade ${Math.ceil(me.dodgeCd)}s` : ' · evade ready'}`;
    let tg = coop.ents.get(me.target);
    for (const e of coop.ents.values()) if (cfg.kinds[e.k].boss) tg = e;
    if (!tg) tg = pickTarget(16);
    $('tgt').style.display = tg ? 'block' : 'none';
    if (tg) { $('tn').textContent = cfg.kinds[tg.k].name; $('thp').style.width = clamp((tg.hp / tg.mhp) * 100, 0, 100) + '%'; }

    if (s.ph >= cfg.phases.length && !won && rollT <= 0) { won = true; ui.banner(cfg.winText, 4000); ctx.win(); }
  }

  return { scene, camera, update, look: cfg.look, me, drops, dispose() { coop.dispose(); music(null); } };
}

// =====================================================================
// Stage 2 — World of Bobacraft
// =====================================================================
function slime() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), new THREE.MeshLambertMaterial({ color: 0xd9a86c, transparent: true, opacity: 0.82 }));
  b.scale.y = 0.75; b.position.y = 0.6; g.add(b);
  for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0x1a0d05 })); p.position.set(rand(-0.4, 0.4), rand(0.2, 0.5), rand(-0.4, 0.4)); g.add(p); }
  g.add(box(0.12, 0.16, 0.05, 0x111111, { x: -0.22, y: 0.8, z: 0.68 }), box(0.12, 0.16, 0.05, 0x111111, { x: 0.22, y: 0.8, z: 0.68 }));
  return g;
}
function kraken() {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 3.4, 20), new THREE.MeshLambertMaterial({ color: 0xe8c9a0, transparent: true, opacity: 0.9 }));
  cup.position.y = 1.7; g.add(cup);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
  lid.position.y = 3.4; g.add(lid);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.6, 8), new THREE.MeshLambertMaterial({ color: 0xff4f9a })); straw.position.set(0.4, 4.4, 0); straw.rotation.z = -0.25; g.add(straw);
  for (let i = 0; i < 22; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0x1a0d05 })); const a = rand(0, 6.28), r = rand(0.2, 1.05); p.position.set(Math.cos(a) * r, rand(0.2, 1.1), Math.sin(a) * r); g.add(p); }
  g.add(box(0.5, 0.6, 0.1, 0x111111, { x: -0.5, y: 2.5, z: 1.36 }), box(0.5, 0.6, 0.1, 0x111111, { x: 0.5, y: 2.5, z: 1.36 }), box(0.7, 0.12, 0.1, 0xaa0000, { x: -0.5, y: 2.95, z: 1.4 }), box(0.7, 0.12, 0.1, 0xaa0000, { x: 0.5, y: 2.95, z: 1.4 }), box(0.9, 0.16, 0.1, 0x551111, { y: 1.7, z: 1.3 }));
  g.children[g.children.length - 3].rotation.z = -0.35; g.children[g.children.length - 2].rotation.z = 0.35;
  return g;
}
function tree(scene, boxes, x, z, s = 1) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.4 * s, 2 * s, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2a })); t.position.set(x, s, z);
  const l = new THREE.Mesh(new THREE.ConeGeometry(2 * s, 4.4 * s, 7), new THREE.MeshLambertMaterial({ color: 0x2f7d3a, flatShading: true })); l.position.set(x, 4 * s, z);
  const l2 = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 3.2 * s, 7), new THREE.MeshLambertMaterial({ color: 0x3c9447, flatShading: true })); l2.position.set(x, 5.6 * s, z);
  scene.add(t, l, l2); boxes.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5, h: 5 });
}

export function createWow(ctx) {
  return createArpg(ctx, {
    id: 'wow', look: { bloom: [0.22, 0.45, 1.0], exposure: 0.72, vignette: 0.75, shadowRange: 45 }, cam: 'tps', skin: 'wow', music: 'wow', className: 'Lvl 60 Boba Mage', zone: 'Tapioca Fields',
    intro: 'WORLD OF BOBACRAFT<small>Find Linus. He has a quest (and a sponsor).</small>',
    winText: 'RAID CLEARED<small>The Boba Kraken drops epic loot…</small>',
    deathText: 'YOU HAVE DIED', spawn: [0, 12], bounds: [-58, 58, -98, 30],
    loot: ['[Tapioca Pearl]', '[LTT Screwdriver]', '[Dropped RTX 5090]', '[Brown Sugar Syrup]', '[Thermal Paste]', '[Slightly Used Water Bottle]', '[Wide Straw of Power]'],
    lootColor: '#a335ee', aoeColor: 0x6b3a1a, beaconColor: 0xffe14a,
    chatter: [
      '<span style="color:#ffc0c0">[2. Trade] Linus: WTS [Slightly Used Water Bottle] lttstore.com</span>',
      '<span style="color:#ffc0c0">[1. General] Elonmusk: anyone seen Mankrik\'s wife? asking for a rocket</span>',
      '<span style="color:#ffc0c0">[2. Trade] Colonel: WTS 11 [Herbs] and [Spices], no lowballers</span>',
      '<span style="color:#ffc0c0">[4. LookingForGroup] Takumi: LFM Boba Kraken, need 1 healer, have tofu</span>',
      '<span style="color:#ffc0c0">[1. General] Gordon: this boba is RAW</span>',
      '<span style="color:#40ff40">[Guild] Bryan: is the bucks weekend BoP or BoE?</span>',
      '<span style="color:#ffc0c0">[2. Trade] Elonmusk: WTB [Twitter] 44b gold, pst</span>',
      '<span style="color:#ff80ff">[Linus] whispers: speaking of raids, this raid is sponsored by…</span>',
    ],
    build(scene, boxes, gfx) {
      scene.fog = new THREE.Fog(0xa9c8e0, 90, 380);
      const sd = gfx.sky(scene, { elevation: 22, azimuth: 150, turbidity: 3, rayleigh: 1.1, envIntensity: 0.6 });
      scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a7a3a, 0.5));
      const sun = new THREE.DirectionalLight(0xffd9a0, 3.2); sun.position.copy(sd).multiplyScalar(80); scene.add(sun);
      this.tick = motes(scene, { count: 220, range: 24, height: 6, color: 0xfff2a0, size: 0.1, rise: 0.08, drift: 0.6, opacity: 0.7 });
      const tex = canvasTex(256, 256, (g) => {
        g.fillStyle = '#4f9e48'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${rand(30, 90) | 0},${rand(120, 190) | 0},${rand(30, 80) | 0},.35)`; g.fillRect(rand(0, 256), rand(0, 256), 2, rand(2, 6)); }
      });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(60, 60);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: tex, normalMap: (() => { const n = noiseNormal(256, 12, 4, 4); n.repeat.set(60, 60); return n; })(), roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
      const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 110), new THREE.MeshLambertMaterial({ color: 0xc9a86a })); path.rotation.x = -Math.PI / 2; path.position.set(0, 0.02, -35); scene.add(path);
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 90; i++) {
        const x = (rnd() - 0.5) * 130, z = 35 - rnd() * 145;
        if (Math.abs(x) < 6 || (Math.hypot(x, z + 78) < 24) || (Math.abs(x) < 34 && z < -14 && z > -52 && rnd() < 0.75)) continue;
        tree(scene, boxes, x, z, 0.8 + rnd() * 0.8);
      }
      // Raid arena
      const arena = new THREE.Mesh(new THREE.CircleGeometry(20, 40), new THREE.MeshLambertMaterial({ color: 0x8a8a96 })); arena.rotation.x = -Math.PI / 2; arena.position.set(0, 0.03, -78); scene.add(arena);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26; if (Math.abs(Math.sin(a)) > 0.96 && Math.cos(a) < 0.3 && Math.sin(a) > 0) continue; wall(scene, boxes, Math.cos(a) * 21, -78 + Math.sin(a) * 21, 1.6, 1.6, 6, 0x777788); }
      // Colonel's Tavern
      wall(scene, boxes, 14, 6, 9, 7, 4.5, 0xf2e6d0); const roof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 3.5, 4), new THREE.MeshLambertMaterial({ color: 0xd5121a })); roof.position.set(14, 6.2, 6); roof.rotation.y = Math.PI / 4; scene.add(roof);
      const s1 = textSprite("🍗 The Colonel's Tavern", { size: 0.9, color: '#fff' }); s1.position.set(14, 8.6, 6); scene.add(s1);
      // Tesla mount
      const shape = new THREE.Shape([[-2.4, 0.4], [-2.4, 1.1], [-0.4, 1.8], [2.4, 1.15], [2.4, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
      const truck = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.9, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.8, roughness: 0.35 })); truck.position.set(-12, 0, 8); scene.add(truck);
      boxes.push({ x0: -14.4, x1: -9.6, z0: 8, z1: 9.9, h: 2 });
      const s2 = textSprite('Epic Mount (Autopilot not included)', { size: 0.5, color: '#7fd4ff' }); s2.position.set(-12, 3, 9); scene.add(s2);
    },
    makeHero: () => {
      const g = makeDude({ shirt: 0x6a3fb8, pants: 0x3a2a6a, hat: 0x4a2a8a });
      const st = box(0.08, 1.9, 0.08, 0x8a5a2a, { x: 0.5, y: 1.1, z: 0.15 }); const orb = emojiSprite('🧋', 0.5); orb.position.set(0.5, 2.2, 0.15); g.add(st, orb);
      return g;
    },
    npcs: [{
      x: 3.5, z: -4, r: -0.6, name: 'Linus <Tech Tipper>',
      make: () => {
        const g = makeDude({ shirt: 0xf2601c, pants: 0x2a2a2a, hair: 0x7a5a30 });
        g.add(box(0.44, 0.16, 0.06, 0x7a5a30, { y: 1.52, z: 0.22 }), box(0.5, 0.06, 0.32, 0x1c1c1c, { x: 0.42, y: 0.78, z: 0.3 }));
        const t = textSprite('Linus <Tech Tipper>', { size: 0.5, color: '#5cff5c' }); t.position.y = 2.6; g.add(t);
        return g;
      },
    }],
    kinds: {
      slime: { name: 'Boba Slime', hp: 55, speed: 3.1, dmg: 6, range: 1.7, rate: 1.3, aggro: 10, color: 0xd9a86c, hop: 0.5, make: slime, radius: 0.8 },
      kraken: { name: 'Tapi-Oka, the Boba Kraken', hp: 1500, speed: 2.3, dmg: 14, range: 3.6, rate: 1.6, aggro: 32, color: 0xe8c9a0, boss: true, height: 5.6, make: kraken, radius: 1.8, aoe: { every: 4.5, r: 4.2, delay: 1.6, d: 28 }, summon: 'slime' },
    },
    abilities: [
      { icon: '🧋', name: 'Boba Bolt', type: 'bolt', dmg: 19, cd: 0.42, range: 19, color: 0x9a5a2a },
      { icon: '💥', name: 'Thermal Paste Nova', type: 'nova', dmg: 32, cd: 6, r: 6.5, color: 0xc0c8d0 },
      { icon: '💚', name: 'Segue to our Sponsor', type: 'heal', amt: 45, cd: 12, shout: '+45 (sponsored)' },
      { icon: '📦', name: 'Drop Tip', type: 'big', dmg: 115, cd: 13, range: 22, color: 0xf2601c, shout: 'LINUS DROPPED IT' },
    ],
    phases: [
      { text: () => '❗ Speak with Linus', at: [3.5, -4], talk: { npc: 0, say: 'Hey! Welcome to Bobacraft. Before the quest, a quick word from our sponsor… kidding. The Boba Slimes up the path stole my tapioca. <i>Bring me 10 Tapioca Pearls</i> and I\'ll tell you what to pack for Bryan\'s bucks.' } },
      { text: (a) => `Tapioca Pearls: ${Math.min(10, a.kills)}/10`, at: [0, -32], banner: 'QUEST ACCEPTED<small>Slay Boba Slimes for Tapioca Pearls</small>',
        enter: (a) => a.pack('slime', 12, 0, -32, 22),
        tick: (a) => { if (a.count('slime') < 5) a.pack('slime', 3, 0, -32, 22); },
        done: (a) => a.kills >= 10 },
      { text: () => '❓ Return to Linus', at: [3.5, -4], banner: 'PEARLS COLLECTED<small>Return to Linus</small>', talk: { npc: 0, say: 'Nice, these are barely chewed. Bad news: the packing list got eaten by <i>Tapi-Oka, the Boba Kraken</i>. It\'s in the stone circle at the end of the path. Go drop it. I\'m great at dropping things.' } },
      { text: () => '☠️ Defeat Tapi-Oka, the Boba Kraken', at: [0, -78], banner: 'RAID BOSS<small>Tapi-Oka awaits in the stone circle. Don\'t stand in the boba.</small>',
        enter: (a) => { a.spawn('kraken', 0, -80); a.sh.bs = 1; },
        done: (a) => a.sh.bs && a.count('kraken') === 0 },
    ],
  });
}

// =====================================================================
// Stage 3 — Diablo: Hell's Kitchen
// =====================================================================
function chicken() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf2c4b8, flatShading: true })); b.position.y = 0.85; b.scale.set(1, 0.9, 1.25);
  g.add(b, box(0.3, 0.3, 0.3, 0xf2c4b8, { y: 1.35, z: 0.5 }), box(0.1, 0.12, 0.2, 0xffaa00, { y: 1.33, z: 0.72 }), box(0.08, 0.14, 0.2, 0xd5121a, { y: 1.56, z: 0.5 }),
    box(0.07, 0.07, 0.03, 0xff0000, { x: -0.09, y: 1.4, z: 0.66, emissive: 0xff0000 }), box(0.07, 0.07, 0.03, 0xff0000, { x: 0.09, y: 1.4, z: 0.66, emissive: 0xff0000 }),
    box(0.08, 0.5, 0.08, 0xffaa00, { x: -0.2, y: 0.25 }), box(0.08, 0.5, 0.08, 0xffaa00, { x: 0.2, y: 0.25 }));
  return g;
}
function souffle() {
  const g = new THREE.Group();
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.6, 0.8, 14), new THREE.MeshLambertMaterial({ color: 0xf4f4f4 })); r.position.y = 0.5;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 8), new THREE.MeshLambertMaterial({ color: 0x2a1608, flatShading: true })); top.position.y = 1.05; top.scale.y = 0.8;
  g.add(r, top, box(0.14, 0.1, 0.05, 0xff4400, { x: -0.22, y: 1.15, z: 0.62, emissive: 0xff4400 }), box(0.14, 0.1, 0.05, 0xff4400, { x: 0.22, y: 1.15, z: 0.62, emissive: 0xff4400 }));
  return g;
}
function demonChef() {
  const g = makeDude({ skin: 0xb81a1a, shirt: 0xf4f4f4, pants: 0x1a1a1a, hair: 0xb81a1a });
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.6, 10), new THREE.MeshLambertMaterial({ color: 0xffffff })); hat.position.y = 2.25;
  const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.4, 6), new THREE.MeshLambertMaterial({ color: 0x220000 })); h1.position.set(-0.28, 1.95, 0); h1.rotation.z = 0.5;
  const h2 = h1.clone(); h2.position.x = 0.28; h2.rotation.z = -0.5;
  g.add(hat, h1, h2, box(0.08, 0.08, 0.03, 0xffee00, { x: -0.1, y: 1.7, z: 0.23, emissive: 0xffee00 }), box(0.08, 0.08, 0.03, 0xffee00, { x: 0.1, y: 1.7, z: 0.23, emissive: 0xffee00 }));
  g.userData.armR.add(box(0.06, 0.5, 0.4, 0xc0c8d0, { y: -0.9, z: 0.25 }));
  return g;
}

export function createDiablo(ctx) {
  return createArpg(ctx, {
    id: 'd4', look: { bloom: [0.45, 0.6, 0.9], exposure: 1.5, vignette: 0.9, sat: 1.2, shadowRange: 30, shadowAhead: 0 }, cam: 'iso', skin: 'd4', music: 'diablo', className: 'Barbarian Sous-Chef', zone: "Hell's Kitchen",
    intro: "DIABLO: HELL'S KITCHEN<small>\"Your time starts… now.\"</small>",
    winText: 'THE PRESSURE TEST IS OVER<small>A legendary item drops…</small>',
    deathText: 'YOU HAVE BEEN ELIMINATED', spawn: [0, 6], bounds: [-17, 17, -118, 12],
    loot: ['Legendary: Mystery Box', "Rare: Gordon's Lamb Sauce", "Unique: Colonel's Secret Recipe", 'Sacred: Immunity Pin', 'Magic: Blunt Whisk', 'Ancestral: Croquembouche', 'Rare: Burnt Apron'],
    lootColor: '#ff8a1f', aoeColor: 0xff3a00, beaconColor: 0xff3a00,
    build(scene, boxes, gfx) {
      scene.background = new THREE.Color(0x070304); scene.fog = new THREE.Fog(0x0a0304, 40, 90);
      gfx.gradEnv(scene, 0x1a0806, 0x5a1a08, 0x120404, { envIntensity: 0.5, visible: false });
      scene.add(new THREE.HemisphereLight(0xffb090, 0x3a1410, 1.0));
      const d = new THREE.DirectionalLight(0xffb48a, 2.2); d.position.set(-14, 30, 12); scene.add(d);
      this.tick = motes(scene, { count: 260, range: 22, height: 7, color: 0xff7a20, size: 0.14, rise: 0.9, drift: 0.8, opacity: 0.9 });
      const tex = canvasTex(128, 128, (g) => {
        for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#3a3236' : '#241d20'; g.fillRect(x * 64, y * 64, 64, 64); }
        for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,10,10,${rand(0.05, 0.2)})`; g.fillRect(rand(0, 128), rand(0, 128), rand(2, 12), rand(2, 12)); }
      });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(9, 34);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 136), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.1, normalMap: (() => { const n = noiseNormal(256, 6, 0.35, 2); n.repeat.set(9, 34); return n; })() })); ground.rotation.x = -Math.PI / 2; ground.position.z = -53; scene.add(ground);
      const WC = 0x2a2226;
      wall(scene, boxes, -18.5, -53, 1, 136, 5, WC); wall(scene, boxes, 18.5, -53, 1, 136, 5, WC); wall(scene, boxes, 0, 13.5, 38, 1, 5, WC); wall(scene, boxes, 0, -119.5, 38, 1, 5, WC);
      for (const z of [-30, -74]) { wall(scene, boxes, -11, z, 14, 1.4, 5, WC); wall(scene, boxes, 11, z, 14, 1.4, 5, WC); }
      // benches + stoves
      for (const [x, z] of [[-8, -6], [8, -6], [-8, -18], [8, -18], [-9, -46], [9, -46], [-9, -60], [9, -60], [0, -52]]) {
        wall(scene, boxes, x, z, 5, 1.6, 1.1, 0x8a8f96);
        const fl = box(0.9, 0.25, 0.9, 0xff5a00, { x: x - 1.2, y: 1.22, z, emissive: 0xff4400 }); scene.add(fl);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 10), new THREE.MeshLambertMaterial({ color: 0x33363a })); pot.position.set(x + 1, 1.35, z); scene.add(pot);
      }
      // torches / fire pits
      for (const [x, z] of [[-16, 0], [16, -24], [-16, -52], [16, -84], [-16, -108], [16, -108]]) {
        scene.add(box(0.5, 2.4, 0.5, 0x1a1214, { x, y: 1.2, z }), box(0.7, 0.5, 0.7, 0xff7a00, { x, y: 2.6, z, emissive: 0xff5a00 }));
        const l = new THREE.PointLight(0xff5a1a, 60, 26); l.position.set(x, 3.2, z); scene.add(l);
      }
      // boss arena
      const pent = new THREE.Mesh(new THREE.RingGeometry(9, 9.5, 5), new THREE.MeshBasicMaterial({ color: 0xff2a00, side: THREE.DoubleSide })); pent.rotation.x = -Math.PI / 2; pent.position.set(0, 0.04, -98); scene.add(pent);
      const s = textSprite('🔥 MASTERCHEF: PRESSURE TEST 🔥', { size: 1.2, color: '#ff5a1a' }); s.position.set(0, 6.5, -118); scene.add(s);
      const s2 = textSprite('THE PANTRY', { size: 0.8, color: '#c8b8a0' }); s2.position.set(0, 5.6, -30); scene.add(s2);
      const s3 = textSprite('THE WALK-IN', { size: 0.8, color: '#c8b8a0' }); s3.position.set(0, 5.6, -74); scene.add(s3);
    },
    makeHero: () => {
      const g = makeDude({ shirt: 0xf4f4f4, pants: 0x30343c, hat: 0xffffff, hair: 0x3a2a1a });
      g.add(box(0.5, 0.5, 0.03, 0x1a1a1a, { y: 0.95, z: 0.19 }));
      g.userData.armR.add(box(0.05, 0.6, 0.22, 0xd0d8e0, { y: -0.95, z: 0.1 }));
      return g;
    },
    kinds: {
      chicken: { name: 'Raw Chicken', hp: 42, speed: 4.3, dmg: 6, range: 1.6, rate: 1.1, aggro: 14, color: 0xf2c4b8, hop: 0.25, make: chicken },
      souffle: { name: 'Burnt Soufflé', hp: 95, speed: 2.7, dmg: 12, range: 1.8, rate: 1.5, aggro: 14, color: 0x2a1608, hop: 0.15, make: souffle, radius: 0.8 },
      boss: { name: 'The Pressure Test', hp: 1900, speed: 2.7, dmg: 16, range: 4, rate: 1.5, aggro: 34, color: 0xb81a1a, boss: true, scale: 2.6, height: 2.4, make: demonChef, radius: 1.6, aoe: { every: 4, r: 4.4, delay: 1.5, d: 30 }, summon: 'chicken' },
    },
    abilities: [
      { icon: '🔥', name: 'Flambé', type: 'bolt', dmg: 21, cd: 0.4, range: 15, color: 0xff6a1a },
      { icon: '🌪️', name: 'Whirlwind Whisk', type: 'nova', dmg: 36, cd: 5, r: 5.8, color: 0xd0d8e0 },
      { icon: '🧪', name: 'Health Potion (Gravy)', type: 'heal', amt: 50, cd: 12, shout: '+50 gravy' },
      { icon: '☄️', name: '11 Herbs & Spices', type: 'big', dmg: 125, cd: 12, range: 18, color: 0xffb020, shout: '11 HERBS & SPICES' },
    ],
    phases: [
      { text: (a) => `Slay the Raw Chickens in the Pantry: ${Math.min(10, a.kills)}/10`, at: [0, -14],
        enter: (a) => a.pack('chicken', 11, 0, -14, 9), done: (a) => a.kills >= 10 },
      { text: (a) => `Purge the Walk-in of Burnt Soufflés: ${Math.min(12, a.kills)}/12`, at: [0, -54], banner: 'THE WALK-IN<small>Something in here is very overcooked</small>',
        enter: (a) => { a.pack('souffle', 7, 0, -54, 9); a.pack('chicken', 6, 0, -58, 9); }, done: (a) => a.kills >= 12 },
      { text: () => '☠️ Survive THE PRESSURE TEST', at: [0, -98], banner: 'THE PRESSURE TEST<small>"Where is the LAMB SAUCE?!" — step out of the fire.</small>',
        enter: (a) => { a.spawn('boss', 0, -100); a.sh.bs = 1; }, done: (a) => a.sh.bs && a.count('boss') === 0 },
    ],
  });
}
