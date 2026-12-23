import * as THREE from 'three';
import { Coop } from '../coop.js';
import { isTouch } from '../input.js';
import { makeRagdoll } from '../ragdoll.js';
import { sfx, music } from '../audio.js';
import { noiseNormal, motes } from '../gfx.js';
import { poster, billboard, solarArray, bucket, hotpot, tennisCourt, appleBin } from '../props.js';
import { animeChar, animAnime, callerDress, heroDress, npcDress } from '../anime.js';
import { FX, box, wall, makeDude, animDude, textSprite, emojiSprite, canvasTex, collide, rand, clamp, angLerp } from '../util.js';

// Shared action-RPG engine used by Stage 2 (third-person, WoW-style) and Stage 3 (isometric, Diablo-style).
function createArpg(ctx, cfg) {
  const { net, input, ui } = ctx;
  const scene = new THREE.Scene();
  const iso = cfg.cam === 'iso', wow = cfg.id === 'wow', d4 = cfg.id === 'd4';
  const camera = new THREE.PerspectiveCamera(iso ? 32 : 62, innerWidth / innerHeight, 0.1, 400);
  const fx = new FX(scene);
  const boxes = [];
  const world = cfg.build(scene, boxes, ctx.gfx) || {};
  const abil = [...cfg.abilities]; if (cfg.sig) abil.push(cfg.sig); else if (cfg.classes) abil.push({ icon: '❔', name: 'Class move', type: 'none', cd: 1, locked: true });
  const gates = world.gates || [], nodes = world.nodes || [];

  const npcs = (cfg.npcs || []).map((n) => {
    const obj = n.make(); obj.position.set(n.x, 0, n.z); obj.rotation.y = n.r || 0; scene.add(obj);
    const mark = textSprite('!', { size: 1.3, color: '#ffe14a' }); mark.position.set(n.x, 3.4, n.z); scene.add(mark);
    boxes.push({ x0: n.x - 0.4, x1: n.x + 0.4, z0: n.z - 0.4, z1: n.z + 0.4, h: 2 });
    return { ...n, obj, mark };
  });
  const wdir = new THREE.Vector3();
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 40, 12, 1, true), new THREE.MeshBasicMaterial({ color: cfg.beaconColor || 0xffe14a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  beacon.position.y = 20; scene.add(beacon);

  // ----- HUD -----
  ui.hud.className = 'rpg ' + (cfg.skin || '');
  ui.hud.innerHTML = `<div class="obj" id="obj"></div>
    <div class="frame"><b>${ctx.name}</b> · <span id="cls"></span><div class="hpb"><i id="hpb"></i></div>${wow ? '<div class="mpb"><i id="mpb"></i></div>' : ''}</div>
    <div class="xp"><i id="xpb"></i><span id="xpt"></span></div><div class="castbar" id="cast"><i></i><span></span></div>
    ${cfg.classes ? `<div class="cpick" id="cpick"><h3>Choose your class</h3>${cfg.classes.map((c, i) => `<button data-i="${i}"><span>${c.icon}</span><b>${isTouch ? '' : i + 1 + ' · '}${c.name}</b><small>${c.desc}</small></button>`).join('')}</div>` : ''}
    ${wow ? '<div class="qlog" id="qlog"></div><div class="chat" id="chat"></div><div class="roll" id="roll"></div>' : ''}
    ${d4 ? '<div class="gold" id="gold"></div>' : ''}
    <div class="frame tgt" id="tgt"><span id="tn"></span><div class="hpb"><i id="thp"></i></div></div>
    <div class="globe"><i id="globe"></i></div>
    <div class="bar">${abil.map((a, i) => `<div class="ab" title="${a.name}"><u>${i + 1}</u>${a.icon}<i id="cd${i}"></i></div>`).join('')}</div>
    <div class="upick" id="upick"></div><div class="ups" id="ups"></div><div class="prompt" id="prompt"></div><div class="dialog" id="dialog"></div><div class="vig" id="vig"></div><div class="dead" id="dead"></div>
    <div class="help" id="help">${iso ? 'WASD move' : 'Click to lock mouse · WASD move · Mouse look'} · Hold click / 1 attack · 2 3 4 5 abilities · 7 8 9 pick an upgrade · E talk${d4 ? ' · SPACE evade · walk over loot to pick it up' : ''}</div>`;
  const $ = (id) => ui.hud.querySelector('#' + id);
  const SUB = { bolt: 'Attack', nova: 'Nova', heal: 'Heal', big: 'Blast', charge: 'Charge', zone: 'Hotpot', chain: 'Flare', line: 'Serve', none: 'Class' };
  input.setButtons([{ id: 'a1', label: abil[0].icon, sub: 'Attack', cls: 'big' }, ...[1, 3, 4].map((i) => ({ id: 'a' + (i + 1), label: abil[i].icon, sub: SUB[abil[i].type] })), { id: 'a3', label: abil[2].icon, sub: 'Heal', tone: 'util' }, { id: 'act', label: '💬', sub: 'Talk', tone: 'util' }, ...(d4 ? [{ id: 'dodge', label: '⤳', sub: 'Evade', tone: 'util' }] : []), ...(cfg.mount ? [{ id: 'mount', label: '🚙', sub: 'Truck', tone: 'util' }] : [])]);
  input.lock(!iso);
  music(cfg.music);
  ui.banner(cfg.intro, 3200);

  // ----- player -----
  const me = { x: cfg.spawn[0] + rand(-2, 2), z: cfg.spawn[1] + rand(-2, 2), r: Math.PI, hp: 100, dead: 0, cds: [0, 0, 0, 0, 0], cast: 0, lastHurt: 9, target: null, xp: 0, lvl: wow ? 60 : 1, mana: cfg.manaStart ?? 100, cls: null, mt: false, bonus: 1, gold: 0, iframe: 0, dodgeCd: 0, dash: 0, dvx: 0, dvz: 0, casting: null };
  let camYaw = iso ? Math.PI / 4 : 0, camPitch = iso ? 0.82 : 0.32;
  const body = cfg.makeHero(); scene.add(body);
  for (const k in cfg.kinds) sfx.kindDie(k, 0);
  const mountObj = cfg.mount ? cfg.mount.make() : null; if (mountObj) { mountObj.visible = false; scene.add(mountObj); }
  const MN = cfg.manaName || 'mana';
  function pickClass(i) {
    if (me.cls) return; me.cls = cfg.classes[i]; $('cpick').style.display = 'none'; sfx.quest();
    body.userData.clsColor = me.cls.color; (body.userData.torso || body.userData.fallback?.userData.torso)?.material.color.set(me.cls.color);
    ui.toast(`You are a <b>${me.cls.name}</b>. ${me.cls.desc}`);
    if (me.cls.sig) { abil[4] = me.cls.sig; const el = ui.hud.querySelectorAll('.bar .ab')[4]; el.title = me.cls.sig.name; el.childNodes[1].textContent = me.cls.sig.icon; const tb = input.touchRoot.querySelector('[data-id=a5]'); if (tb) { tb.firstChild.textContent = me.cls.sig.icon; if (tb.children[0]) tb.children[0].textContent = SUB[me.cls.sig.type]; } ui.toast(`<b>Class move (5):</b> ${me.cls.sig.icon} ${me.cls.sig.name}`); }
  }
  if (cfg.classes) $('cpick').querySelectorAll('button').forEach((b) => { b.onclick = () => pickClass(+b.dataset.i); });
  let zoneName = cfg.zone, unlocked = -1;
  const seenZones = new Set([cfg.zone]);
  let clockT = 0;
  let won = false, lastPh = -1, dialogT = 0, rollT = 0, rollItem = null, myRoll = null, manaWarn = 0, chatT = 4;
  const rolls = [], drops = [], qText = [];
  const AFFIX = cfg.affix || ['Molten', 'Vampiric', 'Overcooked', 'Michelin-Starred'];
  const RAR = [{ n: 'Magic', c: '#6a8cff', h: 0x4a6cff, b: 0.03 }, { n: 'Rare', c: '#ffe14a', h: 0xffd020, b: 0.06 }, { n: 'Legendary', c: '#ff8a1f', h: 0xff7a10, b: 0.15 }];
  const isElite = (e) => d4 && !cfg.kinds[e.k].boss && e.mhp > cfg.kinds[e.k].hp * 2;
  const chat = (html) => { if (!wow) return; const c = $('chat'); const d = document.createElement('div'); d.innerHTML = html; c.appendChild(d); while (c.children.length > 6) c.firstChild.remove(); };
  const up = { dmg: 1, cd: 1, crit: 0, leech: 0, multi: 0, area: 1, take: 1, spd: 1, cost: 1, regen: 0 };
  const UPS = [
    { i: '🍗', n: 'KFC Bucket', d: '+15% damage', f: () => { up.dmg += 0.15; } },
    { i: '🤖', n: 'Android Update', d: 'Cooldowns 14% shorter', f: () => { up.cd *= 0.86; } },
    { i: '🩺', n: "House MD: It's Never Lupus", d: '+12% crit chance', f: () => { up.crit += 0.12; } },
    { i: '🥩', n: 'Wagyu Marbling', d: 'Heal for 5% of damage dealt', f: () => { up.leech += 0.05; } },
    { i: '🎾', n: 'Tennis Arm', d: 'Basic attack hits +1 extra enemy', f: () => { up.multi++; } },
    { i: '🎤', n: 'Glee Chorus', d: 'Area moves 25% bigger', f: () => { up.area += 0.25; } },
    { i: '🍲', n: 'Hotpot Broth', d: 'Take 12% less damage', f: () => { up.take *= 0.88; } },
    { i: '⚡', n: 'Ludicrous Mode', d: '+12% move speed', f: () => { up.spd += 0.12; } },
    ...(wow ? [{ i: '☀️', n: 'Solar Panels', d: `Slowly recharge ${cfg.manaName || 'mana'} for free`, f: () => { up.regen += 2.5; } }, { i: '💉', n: 'Insulin Pump', d: `Moves cost 20% less ${cfg.manaName || 'mana'}`, f: () => { up.cost *= 0.8; } }]
      : [{ i: '🍎', n: 'Anti-Apple Rage', d: '+25% damage to bosses and elites', f: () => { up.rage = (up.rage || 0) + 0.25; } }]),
  ];
  let upPending = 0, upOffer = null, upOpen = false; const upTaken = [];
  function showUps() {
    const el = $('upick');
    if (!upPending) { el.style.display = 'none'; upOffer = null; upOpen = false; return; }
    if (!upOffer) upOffer = [...UPS].sort(() => Math.random() - 0.5).slice(0, 3);
    el.classList.toggle('open', upOpen);
    // phones: a small chip until tapped, so the cards never cover the fight
    if (isTouch && !upOpen) { el.innerHTML = `<button class="chip">⬆ LEVEL UP${upPending > 1 ? ` ×${upPending}` : ''}</button>`; el.style.display = 'block'; el.firstChild.onclick = () => { upOpen = true; showUps(); }; return; }
    el.innerHTML = `<h3>LEVEL UP: pick an upgrade${upPending > 1 ? ` (${upPending})` : ''}</h3>` + upOffer.map((u, i) => `<button data-i="${i}"><span>${u.i}</span><b>${isTouch ? '' : i + 7 + ' · '}${u.n}</b><small>${u.d}</small></button>`).join('') + (isTouch ? '<button class="later">Later</button>' : '');
    el.style.display = 'block'; if (document.pointerLockElement) document.exitPointerLock();
    el.querySelectorAll('button[data-i]').forEach((b) => { b.onclick = () => takeUp(+b.dataset.i); });
    if (isTouch) el.querySelector('.later').onclick = () => { upOpen = false; showUps(); };
  }
  function takeUp(i) {
    if (!upOffer?.[i]) return; const u = upOffer[i]; u.f(); upTaken.push(u.i); upPending--; upOffer = null; sfx.pickup();
    ui.toast(`<b>${u.i} ${u.n}</b>: ${u.d}`); $('ups').textContent = upTaken.join(''); showUps();
  }
  const ragdolls = [], pick = (a) => a[(Math.random() * a.length) | 0];
  let talkT = 3, voiceT = 0;
  function say(line, x, z, color = '#fff', voice = true) {
    const sp = textSprite('“' + line + '”', { size: 0.5, color, font: 'bold 40px system-ui,sans-serif', wide: 2 }); sp.position.set(x, 2.7, z);
    fx.add(sp, 2.6, (o, k, dt) => { o.position.y += dt * 0.25; o.material.opacity = Math.min(1, k * 4); });
    const now = performance.now();
    if (voice && window.speechSynthesis && now > voiceT && Math.hypot(x - me.x, z - me.z) < 16 && !speechSynthesis.speaking) {
      voiceT = now + 6000;
      const u = new SpeechSynthesisUtterance(line), v = speechSynthesis.getVoices().find((v) => /en[-_]IN/i.test(v.lang));
      if (v) { u.voice = v; u.lang = v.lang; u.volume = 0.55; u.rate = 1.1; speechSynthesis.speak(u); }
    }
  }
  const strike = (e, d) => { if (up.rage && (cfg.kinds[e.k].boss || isElite(e))) d = Math.round(d * (1 + up.rage)); coop.hit(e.id, d, { n: ctx.name }); if (up.leech && me.dead <= 0) me.hp = Math.min(100, me.hp + d * up.leech); return d; };
  const zones = [];
  function gainXp(n) {
    me.xp += n;
    while (me.xp >= 120) {
      me.xp -= 120; me.lvl++; me.bonus += 0.1; upPending++; showUps(); me.hp = 100; me.mana = 100; sfx.win();
      fx.text(wow ? `DING! Level ${me.lvl}` : `LEVEL ${me.lvl}`, me.x, 3.2, me.z, '#ffe14a', 0.8); fx.ring(me.x, me.z, 4, 0xffe14a, 0.5); fx.burst(me.x, 1, me.z, 0xffe14a, 30, 7, 0.16);
      ui.toast(wow ? `<b>DING!</b> You are now level ${me.lvl} (+10% damage)` : `<b>LEVEL UP</b> — level ${me.lvl}, +1 skill point (+10% damage)`);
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
    noCredit: (e) => !!cfg.kinds[e.k].extra,
    makeEnemy(e) {
      const g = cfg.kinds[e.k].make();
      if (isElite(e)) {
        const t = textSprite(`${AFFIX[e.id % 4]} ${cfg.kinds[e.k].name}`, { size: 0.45, color: '#ffb020' }); t.position.y = 2.6; g.add(t);
        const halo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a10).multiplyScalar(3), side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.06; g.add(halo);
      }
      if (cfg.kinds[e.k].boss || cfg.kinds[e.k].named) { const t = textSprite(cfg.kinds[e.k].name, { size: 0.9, color: '#ff6a4a' }); t.position.y = cfg.kinds[e.k].height + 1; g.add(t); }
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
      anim(e.obj, dt, e.moving, e.st);
    },
    animAvatar(a, p, dt, moving) {
      anim(a.obj, dt, moving, 0);
      if (cfg.mount && (p.mt || a.mt)) { if (!a.mt) { a.mt = cfg.mount.make(); a.obj.add(a.mt); } a.mt.visible = !!p.mt; }
    },
    elite: (e) => isElite(e),
    onDie(m, obj) {
      const kd = cfg.kinds[m.k]; let kept = false;
      if (kd.rag && (m.rv || Math.random() < 0.35)) {
        const rv = m.rv || [rand(-5, 5), rand(-5, 5)];
        if (ragdolls.length > 14) ragdolls.shift().remove();
        ragdolls.push(makeRagdoll(scene, { x: m.x, z: m.z, r: Math.atan2(rv[0], rv[1]), vx: rv[0], vz: rv[1], vy: m.rv ? 10 : 5, scale: obj?.userData.rig ? obj.scale.x : kd.scale || 1, ...kd.rag, body: obj?.userData.rig ? (kept = true, obj) : null }));
        if (kd.lines) say(pick(kd.lines.die), m.x, m.z, kd.lines === FANS ? '#ffb0d8' : '#ffd0d0', kd.lines !== FANS);
      }
      fx.burst(m.x, 1, m.z, kd.color, kd.boss ? 60 : 12, kd.boss ? 12 : 5, kd.boss ? 0.3 : 0.14); sfx.kindDie(m.k, kd.boss ? 1 : clamp(1.1 - Math.hypot(m.x - me.x, m.z - me.z) / 40, 0.25, 1), kd.boss || kd.named ? 1 : 1 / 6, kd.boss || kd.named ? 0.6 : 10);
      const loot = cfg.loot[(Math.random() * cfg.loot.length) | 0];
      fx.text(loot, m.x, 2.4, m.z, cfg.lootColor, 0.55);
      if (m.by === net.id) { sfx.kill(); ui.toast(`You receive loot: <b style="color:${cfg.lootColor}">${loot}</b>`); }
      if (kd.boss) { sfx.boom(); ui.toast(`<b>${m.n || 'The party'}</b> has slain ${kd.name}!`); }
      if (m.by === net.id) gainXp(kd.boss ? 400 : kd.named ? 150 : m.el ? 90 : 30);
      if (cfg.manaKill && Math.hypot(m.x - me.x, m.z - me.z) < 30) { const n = m.by === net.id ? cfg.manaKill : cfg.manaKill / 2; me.mana = Math.min(100, me.mana + n); fx.text(`+${n} ${MN}`, me.x, 2.8, me.z, '#7fe8ff', 0.36); }
      if (wow && kd.boss) { rollItem = '[Wide Straw of the Kraken]'; rollT = 7; myRoll = null; rolls.length = 0; $('roll').style.display = 'block'; $('roll').innerHTML = `<b style="color:#a335ee">${rollItem}</b><small>Epic · Binds when picked up</small><div><button data-r="Need">🎲 Need${isTouch ? '' : ' [N]'}</button><button data-r="Greed">💰 Greed${isTouch ? '' : ' [G]'}</button></div>`; $('roll').querySelectorAll('button').forEach((b) => { b.onclick = () => doRoll(b.dataset.r); }); }
      if (d4) {
        const r = Math.random();
        if (kd.boss) { for (let i = 0; i < 3; i++) drop('item', m.x + rand(-2, 2), m.z + rand(-2, 2), 2); for (let i = 0; i < 5; i++) drop('gold', m.x + rand(-3, 3), m.z + rand(-3, 3)); }
        else if (m.el) { drop('item', m.x, m.z, Math.random() < 0.5 ? 2 : 1); drop('gold', m.x + 0.8, m.z + 0.4); }
        else if (r < 0.2) drop('item', m.x, m.z, r < 0.03 ? 2 : r < 0.09 ? 1 : 0); else if (r < 0.6) drop('gold', m.x, m.z); else if (r < 0.78) drop('orb', m.x, m.z);
      }
      return kept;
    },
    hostTick,
    onHit(e, m) { const mine = m.f === net.id; if (mine || Math.hypot(e.x - me.x, e.z - me.z) < 30) fx.text(`${m.d >= 999 ? 'SPLAT' : m.d}`, e.x + rand(-0.4, 0.4), (cfg.kinds[e.k].height || 2) + 0.6, e.z, mine ? '#ffe14a' : '#ddd', mine ? 0.42 : 0.3); },
    adopt: (e) => { const kd = cfg.kinds[e.k]; e.cd = rand(0.3, 1); e.aoeT = 3; e.stT = 0; e.aggro ??= e.hp < e.mhp || kd.boss ? 1 : 0; if (kd.aoe) e.sum = e.hp < e.mhp * 0.33 ? 2 : e.hp < e.mhp * 0.66 ? 1 : 0; },
  });
  const sh = () => coop.shared;
  const api = {
    coop,
    get sh() { return coop.shared; },
    get kills() { return coop.shared.k - (coop.shared.k0 || 0); },
    clear(k) { for (const e of [...coop.ents.values()]) if (e.k === k) { if (e.obj) scene.remove(e.obj); coop.ents.delete(e.id); } },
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
    ui.shake(Math.min(10, 3 + d * 0.3));
    if (me.casting && wow) me.casting.t = Math.min(me.casting.total, me.casting.t + 0.3);
    if (me.mt) d *= 0.6;
    d *= (me.cls?.take ?? 1) * up.take;
    me.hp -= d; me.lastHurt = 0; sfx.hurt();
    { const v = $('vig'); v.style.opacity = 0.6; setTimeout(() => { v.style.opacity = 0; }, 200); }
    if (me.hp <= 0) { me.hp = 0; me.dead = 4; ui.toast('You died. Release spirit…'); }
  }
  coop.on('dmg', (m) => { if (m.to === net.id) hurt(m.d); });
  coop.on('taunt', (m) => { if (!coop.isHost) return; for (const e of coop.ents.values()) if (Math.hypot(e.x - m.x, e.z - m.z) < m.r) { e.tt = m.f; e.ttT = 6; e.aggro = 1; } });
  coop.on('aoe', (m) => {
    fx.ring(m.x, m.z, m.r, cfg.aoeColor, m.delay, () => {
      fx.burst(m.x, 0.5, m.z, cfg.aoeColor, 14, 6, 0.2); sfx.nova();
      if (Math.hypot(me.x - m.x, me.z - m.z) < m.r) hurt(m.d);
    });
  });
  coop.on('pfx', (m) => {
    if (m.k === 'mend') { fx.text(m.t, m.a[0], 3, m.a[1], '#8aff8a', 0.4); fx.ring(m.a[0], m.a[1], 6, 0x55ff88); return; }
    if (m.k === 'zone') { zones.push({ x: m.a[0], z: m.a[1], r: m.r, t: m.t, c: m.c, heal: m.amt, mine: m.f === net.id, dmg: m.d, tick: 0 }); return; }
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
      let t = coop.nearestPlayer(e.x, e.z);
      if (e.ttT > 0) { e.ttT -= dt; const p = coop.players().find((q) => q.id === e.tt && q.hp > 0); if (p) t = { ...p, d: Math.hypot(p.x - e.x, p.z - e.z) }; }
      e.moving = false;
      if (e.stT > 0) { e.stT -= dt; if (e.stT <= 0) e.st = 0; }
      if (!t) continue;
      if (!e.aggro && t.d < kd.aggro) e.aggro = 1;
      if (e.aggro && t.d > 45 && !kd.boss) e.aggro = 0;
      if (!e.aggro) continue;
      const dx = t.x - e.x, dz = t.z - e.z, d = t.d || 0.01;
      e.r = Math.atan2(dx, dz);
      if (d > kd.range) { const v = kd.speed * (e.sum === 2 ? 1.35 : 1); e.x += (dx / d) * v * dt; e.z += (dz / d) * v * dt; e.moving = true; }
      e.cd -= dt;
      if (d <= kd.range + 0.4 && e.cd <= 0) { e.cd = kd.rate; e.st = 1; e.stT = 0.25; coop.emit('dmg', { to: t.id, d: Math.round(kd.dmg * (isElite(e) ? 1.6 : 1)) }); }
      for (const o of list) {
        if (o === e) continue;
        const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), min = (kd.radius || 0.7) + (cfg.kinds[o.k].radius || 0.7);
        if (od < min && od > 0.001) { e.x += (ox / od) * (min - od) * 0.5; e.z += (oz / od) * (min - od) * 0.5; }
      }
      collide(e, kd.radius || 0.6, boxes);
      if (kd.mend) {
        e.mT = (e.mT ?? kd.mend.every) - dt;
        if (e.mT <= 0) { e.mT = kd.mend.every; let n = 0; for (const o of list) if (o !== e && o.hp < o.mhp && Math.hypot(o.x - e.x, o.z - e.z) < kd.mend.r) { o.hp = Math.min(o.mhp, o.hp + kd.mend.amt); n++; } if (n) coop.emit('pfx', { k: 'mend', a: [e.x, e.z], t: kd.mend.say }); }
      }
      if (kd.aoe) {
        const stage = e.hp < e.mhp * 0.33 ? 2 : e.hp < e.mhp * 0.66 ? 1 : 0;
        e.aoeT -= dt;
        if (e.aoeT <= 0) {
          e.aoeT = kd.aoe.every * (stage === 2 ? 0.6 : stage === 1 ? 0.8 : 1);
          for (const p of coop.players()) if (p.hp > 0) coop.emit('aoe', { x: p.x, z: p.z, r: kd.aoe.r, delay: kd.aoe.delay, d: kd.aoe.d });
          // later phases also ring the boss with zones, so standing next to it stops being safe
          if (stage) { const n = stage === 2 ? 7 : 5, o = Math.random() * 6.28; for (let i = 0; i < n; i++) coop.emit('aoe', { x: e.x + Math.sin(o + (i / n) * 6.28) * 7, z: e.z + Math.cos(o + (i / n) * 6.28) * 7, r: kd.aoe.r * 0.8, delay: kd.aoe.delay + 0.3, d: kd.aoe.d }); }
        }
        if (stage > (e.sum || 0)) { e.sum = stage; api.pack(kd.summon, 4, e.x, e.z, 6); for (const a of coop.ents.values()) a.aggro = a.aggro || 1; s.rg = [e.id, stage, Math.round(e.x), Math.round(e.z), kd.name]; }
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
    const a = abil[i];
    if (me.cds[i] > 0 || me.dead > 0 || won || (me.casting && !cast)) return;
    if (a.unlock > sh().ph) { if (manaWarn <= 0) { ui.toast(`🔒 ${a.name} unlocks further down the road`); manaWarn = 1.5; } return; }
    if (me.mt) me.mt = false;
    if (a.locked) return;
    const cost = wow ? Math.round((a.mana ?? [0, 15, 20, 35, 20][i]) * up.cost) : 0;
    if (me.mana < cost) { if (manaWarn <= 0) { ui.toast(`<span style="color:#f66">Not enough ${MN}</span>`); manaWarn = 1.5; } return; }
    if (wow && a.type === 'big' && !cast) {
      if (!pickTarget(a.range)) { ui.toast('No target in range'); return; }
      me.casting = { i, t: 1.5, total: 1.5 }; return;
    }
    if ((a.type === 'chain' || a.type === 'charge') && !pickTarget(a.range)) { ui.toast('No target in range'); return; }
    me.mana -= cost;
    const crit = Math.random() < 0.2 + up.crit;
    const dmg = Math.round((a.dmg || 0) * rand(0.85, 1.2) * me.bonus * up.dmg * (me.cls?.dmg ?? 1) * (crit ? 2 : 1)), cs = crit ? '!' : '';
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
      strike(t, dmg);
      if (a.type === 'bolt' && up.multi) { const near = [...coop.ents.values()].filter((e) => e !== t && Math.hypot(e.x - t.x, e.z - t.z) < 8).sort((p, q) => Math.hypot(p.x - t.x, p.z - t.z) - Math.hypot(q.x - t.x, q.z - t.z)).slice(0, up.multi); for (const e of near) { const d2 = Math.round(dmg * 0.6); strike(e, d2); fx.beam(to, new THREE.Vector3(e.x, 1, e.z), 0xc8ff3a, 0.14, 0.08); fx.text(d2, e.x, 2.2, e.z, '#c8ff3a', 0.38); } }
      fx.text(dmg + cs, t.x + rand(-0.4, 0.4), 2.2, t.z, a.type === 'big' ? '#ffb020' : crit ? '#ffe14a' : '#fff', a.type === 'big' ? 0.7 : crit ? 0.62 : 0.42);
      coop.emit('pfx', { k: 'bolt', a: [me.x, me.z], b: [t.x, t.z], c: a.color });
    } else if (a.type === 'nova') {
      const R = a.r * up.area;
      fx.ring(me.x, me.z, R, a.color, 0.35); sfx.nova();
      for (const e of coop.ents.values()) if (Math.hypot(e.x - me.x, e.z - me.z) < R + 0.8) { strike(e, dmg); fx.text(dmg + cs, e.x, 2.2, e.z, '#ffe14a', crit ? 0.62 : 0.45); }
      coop.emit('pfx', { k: 'nova', a: [me.x, me.z], r: R, c: a.color });
      if (me.cls?.taunt) { coop.emit('taunt', { x: me.x, z: me.z, r: R + 6 }); fx.text('TAUNT', me.x, 3, me.z, '#ffb020', 0.5); }
    } else if (a.type === 'heal') {
      const amt = Math.round(a.amt * (me.cls?.heal ?? 1));
      me.hp = Math.min(100, me.hp + amt); sfx.heal(); fx.burst(me.x, 1, me.z, 0x55ff88, 12, 3);
      fx.text(a.shout ? a.shout.replace(/\d+/, amt) : `+${amt}`, me.x, 2.6, me.z, '#6fff9a', 0.45);
      coop.emit('pfx', { k: 'heal', a: [me.x, me.z], amt: me.cls?.heal ? amt * 2 : amt });
    }
    else if (a.type === 'chain') {
      let t = pickTarget(a.range); if (!t) { ui.toast('No target in range'); return; }
      me.target = t.id; me.r = Math.atan2(t.x - me.x, t.z - me.z); sfx.bolt(); sfx.nova();
      const seen = new Set(); let from = new THREE.Vector3(me.x, 1.4, me.z), d = dmg;
      for (let h = 0; h < a.hops && t; h++) {
        seen.add(t.id); const to = new THREE.Vector3(t.x, 1.1, t.z);
        fx.beam(from, to, a.color, 0.28, 0.16); fx.burst(t.x, 1.1, t.z, a.color, 8, 5, 0.1); strike(t, d); fx.text(d + cs, t.x, 2.3 + h * 0.15, t.z, '#b9a0ff', 0.5);
        coop.emit('pfx', { k: 'bolt', a: [from.x, from.z], b: [t.x, t.z], c: a.color });
        from = to; d = Math.round(d * 0.82); const c = t; t = null; let bd = 10;
        for (const e of coop.ents.values()) { const q = Math.hypot(e.x - c.x, e.z - c.z); if (!seen.has(e.id) && q < bd) { bd = q; t = e; } }
      }
      fx.text(a.shout, me.x, 3.1, me.z, '#fff', 0.45);
    } else if (a.type === 'charge') {
      const t = pickTarget(a.range); if (!t) { ui.toast('No target in range'); return; }
      const dx = t.x - me.x, dz = t.z - me.z, d = Math.hypot(dx, dz) || 1, R = a.r * up.area;
      fx.beam(new THREE.Vector3(me.x, 0.8, me.z), new THREE.Vector3(t.x, 0.8, t.z), a.color, 0.3, 0.5);
      for (let left = Math.max(0, d - 1.8); left > 0; left -= 0.35) { const st = Math.min(0.35, left); me.x += (dx / d) * st; me.z += (dz / d) * st; collide(me, 0.45, boxes); }
      me.x = clamp(me.x, cfg.bounds[0], cfg.bounds[1]); me.z = clamp(me.z, cfg.bounds[2], cfg.bounds[3]); me.r = Math.atan2(dx, dz); me.iframe = 1.5; me.target = t.id;
      fx.ring(me.x, me.z, R, a.color, 0.4); fx.burst(me.x, 0.6, me.z, a.color, 26, 9, 0.2); sfx.boom(); fx.text(a.shout, me.x, 3.1, me.z, '#fff', 0.5);
      for (const e of coop.ents.values()) if (Math.hypot(e.x - me.x, e.z - me.z) < R + 0.8) { strike(e, dmg); fx.text(dmg + cs, e.x, 2.2, e.z, '#ffe14a', 0.5); }
      coop.emit('pfx', { k: 'nova', a: [me.x, me.z], r: R, c: a.color }); coop.emit('taunt', { x: me.x, z: me.z, r: R + 6 });
    } else if (a.type === 'zone') {
      sfx.heal(); fx.text(a.shout, me.x, 3.1, me.z, '#fff', 0.5);
      coop.emit('pfx', { k: 'zone', a: [+me.x.toFixed(1), +me.z.toFixed(1)], r: a.r * up.area, t: a.dur, c: a.color, amt: Math.round(a.amt * (me.cls?.heal ?? 1)), d: Math.round(dmg / 4) });
    } else if (a.type === 'line') {
      const t = pickTarget(a.range); if (t) me.r = Math.atan2(t.x - me.x, t.z - me.z);
      const ux = Math.sin(me.r), uz = Math.cos(me.r), L = a.range;
      fx.beam(new THREE.Vector3(me.x, 1.2, me.z), new THREE.Vector3(me.x + ux * L, 1.2, me.z + uz * L), a.color, 0.3, 0.14); sfx.boom(); fx.text(a.shout, me.x, 3.1, me.z, '#fff', 0.5);
      coop.emit('pfx', { k: 'bolt', a: [me.x, me.z], b: [me.x + ux * L, me.z + uz * L], c: a.color });
      for (const e of coop.ents.values()) { const ex = e.x - me.x, ez = e.z - me.z, al = ex * ux + ez * uz; if (al > 0 && al < L && Math.abs(ex * uz - ez * ux) < 1.6 * up.area) { strike(e, dmg); fx.burst(e.x, 1, e.z, a.color, 6, 5, 0.1); fx.text(dmg + cs, e.x, 2.2, e.z, '#c8ff3a', 0.5); } }
    }
    me.cds[i] = a.cd * up.cd; me.cast = 0.25;
  }

  let rageSeen = '', rageClock = 0, rageAt = -9; const rageQ = [];
  function update(dt) {
    const s = sh();
    // boss phases live in shared state, so a client that missed a packet still gets the banner
    if (s.rg && rageSeen !== s.rg[0] + ':' + s.rg[1]) {
      const prev = rageSeen.startsWith(s.rg[0] + ':') ? +rageSeen.split(':')[1] : 0, [id, n, x, z, name] = s.rg;
      rageSeen = id + ':' + n;
      const show = (k) => { ui.banner(k === 2 ? `${name.split(',')[0].toUpperCase()} IS ENRAGED<small>Faster, angrier, more red zones. Finish it!</small>` : 'PHASE 2<small>Reinforcements incoming. Keep moving.</small>', 2200); sfx.boom(); fx.ring(x, z, 12, 0xff3030, 0.6); };
      // queued in stage time, so banners never stack on each other or outlive the stage
      if (coop.ents.has(id)) for (let k = prev + 1; k <= n; k++) { rageAt = Math.max(rageAt + 2.3, rageClock); rageQ.push([rageAt, () => show(k)]); }
    }
    rageClock += dt;
    while (rageQ.length && rageQ[0][0] <= rageClock) rageQ.shift()[1]();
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
      if (me.dead <= 0) { const rs = cfg.respawn?.(s.ph) || cfg.spawn; me.hp = 100; me.x = rs[0]; me.z = rs[1]; me.iframe = 2; $('dead').style.display = 'none'; }
    } else {
      const frozen = cfg.classes && !me.cls;
      if (frozen && document.pointerLockElement) document.exitPointerLock();
      if (frozen) for (let i = 0; i < cfg.classes.length; i++) if (input.hit('w' + (i + 1))) pickClass(i);
      const m = frozen ? { x: 0, y: 0 } : input.move;
      if (cfg.mount && !frozen && input.hit('mount')) { if (s.ph < cfg.mount.ph) ui.toast('🔒 You have no mount yet'); else { me.mt = !me.mt; sfx.boost(); } }
      const fxv = -Math.sin(camYaw), fzv = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      const vx = fxv * m.y + rx * m.x, vz = fzv * m.y + rz * m.x;
      if (d4 && input.hit('dodge') && me.dodgeCd <= 0) {
        const l = Math.hypot(vx, vz); me.dvx = l > 0.1 ? vx / l : Math.sin(me.r); me.dvz = l > 0.1 ? vz / l : Math.cos(me.r);
        me.dash = 0.2; me.iframe = 0.45; me.dodgeCd = 4; sfx.bolt(); fx.burst(me.x, 0.8, me.z, 0xd0d8e0, 10, 4, 0.1);
      }
      if (me.dash > 0) { me.dash -= dt; me.x += me.dvx * 30 * dt; me.z += me.dvz * 30 * dt; moving = true; }
      else if (Math.hypot(vx, vz) > 0.1) {
        if (me.casting) { me.casting = null; ui.toast('<span style="color:#f66">Interrupted</span>'); }
        me.bonk = Math.max(0, (me.bonk || 0) - dt);
        const spd = (me.mt ? (me.bonk > 0 ? 7 : 16) : 7.5) * up.spd; me.x += vx * spd * dt; me.z += vz * spd * dt; moving = true;
        if (me.mt && me.dead <= 0) { // run people over
          const now = performance.now();
          for (const e of coop.ents.values()) {
            const kd = cfg.kinds[e.k];
            if ((e.rcd || 0) > now || Math.hypot(e.x - me.x, e.z - me.z) > (kd.radius || 0.6) + 1.5) continue;
            e.rcd = now + 900;
            const big = kd.boss || kd.named || isElite(e);
            coop.hit(e.id, big ? 45 : 999, { n: ctx.name, rv: [vx * spd * 0.9 + rand(-2, 2), vz * spd * 0.9 + rand(-2, 2)] });
            fx.text(big ? 'BONK' : pick(['ROAD KILL', 'BULLETPROOF', 'AUTOPILOT ENGAGED', 'RECALL NOTICE', 'SPLAT']), e.x, 3, e.z, '#ffe14a', 0.6);
            fx.burst(e.x, 1, e.z, 0xffffff, 10, 7, 0.12); sfx.boom(); me.bonk = big ? 0.5 : 0.12; navigator.vibrate?.(30);
          }
        }
        if (me.cast <= 0) me.r = angLerp(me.r, Math.atan2(vx, vz), Math.min(1, dt * 12));
      }
      collide(me, 0.45, boxes);
      me.x = clamp(me.x, cfg.bounds[0], cfg.bounds[1]); me.z = clamp(me.z, cfg.bounds[2], cfg.bounds[3]);
      me.lastHurt += dt; if (me.lastHurt > 5 && me.hp < 100) me.hp = Math.min(100, me.hp + 6 * dt);
      if (!frozen) { if (input.down('a1')) useAbility(0);
      for (let i = 1; i < abil.length; i++) if (input.hit('a' + (i + 1))) useAbility(i);
      if (upOffer) for (let i = 0; i < 3; i++) if (input.hit('up' + (i + 1))) takeUp(i); }
    }
    clockT += dt;
    me.cast -= dt; me.iframe -= dt; me.dodgeCd -= dt; manaWarn -= dt;
    if (wow) me.mana = Math.min(100, me.mana + ((cfg.manaRegen ?? 7) + up.regen) * dt);
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i]; z.t -= dt; z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.5; fx.ring(z.x, z.z, z.r, z.c, 0.5); fx.burst(z.x + rand(-z.r, z.r) * 0.6, 0.3, z.z + rand(-z.r, z.r) * 0.6, z.c, 3, 3, 0.1);
        if (me.dead <= 0 && Math.hypot(me.x - z.x, me.z - z.z) < z.r && me.hp < 100) { me.hp = Math.min(100, me.hp + z.heal / 2); fx.text(`+${Math.round(z.heal / 2)}`, me.x, 2.7, me.z, '#6fff9a', 0.35); }
        if (z.mine) for (const e of coop.ents.values()) if (Math.hypot(e.x - z.x, e.z - z.z) < z.r + 0.6) { strike(e, z.dmg); fx.text(z.dmg, e.x, 2.2, e.z, '#ffb020', 0.35); }
      }
      if (z.t <= 0) zones.splice(i, 1);
    }
    for (const g of gates) {
      if (!g.open && s.ph >= g.ph) { g.open = true; const bi = boxes.indexOf(g.box); if (bi >= 0) boxes.splice(bi, 1); if (lastPh >= 0) { sfx.boom(); ui.toast(`<b>${g.name}</b> grinds open`); } }
      if (g.open && g.mesh.position.y > -g.h) g.mesh.position.y -= dt * 3;
    }
    for (const n of nodes) {
      if (n.off > 0) { n.off -= dt; n.m.visible = n.off <= 0; continue; }
      n.m.rotation.y += dt * 2; n.m.position.y = 0.2 + Math.sin(clockT * 2 + n.x) * 0.15;
      if (me.dead <= 0 && me.mana < 100 && Math.hypot(n.x - me.x, n.z - me.z) < 1.8) { n.off = 25; n.m.visible = false; me.mana = Math.min(100, me.mana + 35); sfx.pickup(); fx.text(`+35 ${MN}`, me.x, 2.8, me.z, '#7fe8ff', 0.45); }
    }
    if (cfg.zoneAt) { const z = cfg.zoneAt(me.z); if (z !== zoneName) { zoneName = z; if (!seenZones.has(z)) { seenZones.add(z); ui.banner(`${z}<small>New zone discovered</small>`, 2200); sfx.quest(); gainXp(40); } } }
    for (let i = 0; i < abil.length; i++) { const a = abil[i]; if (a.unlock && a.unlock <= s.ph && unlocked < a.unlock && lastPh >= 0 && lastPh < a.unlock) { ui.toast(`<b>New spell learned:</b> ${a.icon} ${a.name}`); sfx.win(); } }
    unlocked = s.ph;
    if (me.casting) {
      me.casting.t -= dt; me.cast = 0.2;
      if (me.dead > 0) me.casting = null;
      else if (me.casting.t <= 0) { const ci = me.casting.i; me.casting = null; useAbility(ci, true); }
    }
    if (isTouch) { const pk = (cfg.classes && !me.cls) || upOpen; if (pk !== me._pk) { me._pk = pk; input.showButtons(!pk); } }
    if (upOffer) { const busy = (cfg.classes && !me.cls) || dialogT > 0 || rollT > 0; if (busy && upOpen) { upOpen = false; showUps(); } $('upick').style.display = busy ? 'none' : 'block'; }
    const cb = $('cast'); cb.style.display = me.casting ? 'block' : 'none';
    if (me.casting) { cb.firstChild.style.width = (1 - me.casting.t / me.casting.total) * 100 + '%'; cb.lastChild.textContent = abil[me.casting.i].name; }
    // ground loot
    for (let i = drops.length - 1; i >= 0; i--) {
      const dr = drops[i]; dr.t += dt; dr.g.rotation.y += dt * 1.5;
      const dd = Math.hypot(dr.x - me.x, dr.z - me.z);
      if (dr.kind !== 'item' && dd < 5 && dd > 0.1) { dr.x += ((me.x - dr.x) / dd) * 9 * dt; dr.z += ((me.z - dr.z) / dd) * 9 * dt; dr.g.position.set(dr.x, 0, dr.z); }
      if (dd < 1.3 && me.dead <= 0 && dr.t > 0.3) {
        if (dr.kind === 'gold') { const n = 20 + ((Math.random() * 60) | 0); me.gold += n; fx.text(`+${n} gold`, me.x, 2.4, me.z, '#ffd54a', 0.38); sfx.pickup(); }
        else if (dr.kind === 'orb') { me.hp = Math.min(100, me.hp + 30); fx.text(cfg.orbText || '+30', me.x, 2.4, me.z, '#ff6a6a', 0.45); sfx.heal(); }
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
    for (let i = 0; i < abil.length; i++) {
      me.cds[i] = Math.max(0, me.cds[i] - dt);
      const pct = abil[i].unlock > s.ph || abil[i].locked ? 100 : (me.cds[i] / (abil[i].cd * up.cd)) * 100;
      $('cd' + i).style.height = pct + '%';
      const tb = input.touchRoot.querySelector(`[data-id=a${i + 1}]`); if (tb && i > 0) tb.style.opacity = pct > 0 ? 0.35 : 1;
    }
    body.position.set(me.x, me.mt ? 1.0 : 0, me.z); body.rotation.y = me.r; body.visible = me.dead <= 0;
    anim(body, dt, moving && !me.mt, me.cast > 0);
    if (mountObj) { mountObj.visible = me.mt && me.dead <= 0; mountObj.position.set(me.x, 0, me.z); mountObj.rotation.y = me.r; }

    // camera
    const D = iso ? 25 : 8.5;
    const cx = me.x + Math.sin(camYaw) * Math.cos(camPitch) * D, cz = me.z + Math.cos(camYaw) * Math.cos(camPitch) * D;
    camera.position.set(cx, 1.5 + Math.sin(camPitch) * D, cz);
    camera.lookAt(me.x, 1.5, me.z);

    // NPC talk
    let prompt = '';
    npcs.forEach((n, i) => {
      const active = phase?.talk?.npc === i;
      anim(n.obj, dt, false, 0);
      n.mark.visible = active; n.mark.position.y = 3.4 + Math.sin(performance.now() / 300) * 0.15;
      if (active && Math.hypot(me.x - n.x, me.z - n.z) < 4.5) {
        prompt = `${isTouch ? 'Tap 💬' : 'Press E'} to talk to ${n.name}`;
        if (input.hit('act')) coop.emit('act', { k: 'talk', ph: s.ph });
      }
    });
    $('prompt').style.display = prompt ? 'block' : 'none'; $('prompt').textContent = prompt;
    if (isTouch) { const bs = ['a1', 'dodge']; abil.forEach((ab, i) => { if (i && !(ab.unlock > s.ph) && !ab.locked) bs.push('a' + (i + 1)); }); if (prompt) bs.push('act'); if (cfg.mount && s.ph >= cfg.mount.ph) bs.push('mount'); const k = bs.join(); if (k !== me._bk) { me._bk = k; input.onlyButtons(bs); } }
    if (dialogT > 0) { dialogT -= dt; if (dialogT <= 0) $('dialog').style.display = 'none'; }

    Object.assign(coop.me, { x: me.x, y: 0, z: me.z, r: me.r, hp: me.hp });
    coop.update(dt, { n: ctx.name, mt: me.mt && me.dead <= 0 ? 1 : 0 });
    fx.update(dt);
    for (let i = ragdolls.length - 1; i >= 0; i--) if (!ragdolls[i].update(dt)) ragdolls.splice(i, 1);
    if ((talkT -= dt) <= 0) {
      talkT = rand(2.4, 4.2);
      const near = [...coop.ents.values()].filter((e) => cfg.kinds[e.k].lines && Math.hypot(e.x - me.x, e.z - me.z) < 18);
      if (near.length) { const e = pick(near); const L = cfg.kinds[e.k].lines; say(pick(L.idle), e.x, e.z, L === FANS ? '#ffb0d8' : '#fff', L !== FANS); }
    }
    cfg.tick?.(dt, camera.position.x, camera.position.z);

    // objective + beacon
    const at = phase?.at && (typeof phase.at === 'function' ? phase.at(api) : phase.at);
    beacon.visible = !!at; if (at) beacon.position.set(at[0], 20, at[1]);
    let way = '';
    if (at) { const dx = at[0] - me.x, dz = at[1] - me.z, d = Math.hypot(dx, dz); if (d > 12) { camera.getWorldDirection(wdir); const rel = Math.atan2(dx, dz) - Math.atan2(wdir.x, wdir.z); way = ` <span style="display:inline-block;color:#ffe14a;transform:rotate(${(-rel).toFixed(2)}rad)">⬆</span> <span style="color:#ffe14a">${Math.round(d)}m</span>`; } }
    $('obj').innerHTML = !coop.ready ? 'Syncing with party…' : phase ? `${phase.text(api)}${way}<small>${zoneName} · party of ${1 + coop.avatars.size}</small>` : 'Victory!';
    if (s.ph !== lastPh) { if (lastPh >= 0 && phase?.banner) { ui.banner(phase.banner); sfx.quest(); } lastPh = s.ph; }

    // frames
    $('hpb').style.width = me.hp + '%'; $('globe').style.height = me.hp + '%';
    $('xpb').style.width = (me.xp / 120) * 100 + '%'; $('xpt').textContent = `Level ${me.lvl} · ${Math.round(me.bonus * 100)}% damage`;
    $('cls').textContent = (me.cls ? 'Lvl 60 ' + me.cls.name : cfg.className).replace(/Lvl \d+/, 'Lvl ' + me.lvl);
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

  return { scene, camera, update, look: { ...cfg.look, batch: [body, mountObj, beacon, ...npcs.flatMap((n) => [n.obj, n.mark]), ...gates.map((g) => g.mesh), ...nodes.map((n) => n.m)].filter(Boolean) }, me, drops, gainXp, useAbility, coop, ragdolls, dispose() { coop.dispose(); music(null); } };
}

// =====================================================================
// Stage 2 — World of Bryan
// =====================================================================
// Rigged anime model when loaded, blocky dude until then.
function anim(g, dt, moving, action) {
  if (animAnime(g, dt, { moving, aim: action ? 1 : 0 })) return;
  const d = g.userData.fallback || g; if (d.userData.legL) animDude(d, dt, moving, action);
}
const SKIN = [0xd9a883, 0xc8956e, 0xe2b592];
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

const CALLS = {
  idle: ['Hello sir, I am calling from Microsoft', 'Your computer is having virus, sir', 'Kindly do the needful', 'Please buy the gift cards, sir', 'Sir, do not hang up', 'Your car warranty has expired, sir', 'I am Kevin from the Windows department', 'Please be holding the line', 'Open the TeamViewer, sir', 'What are the three digits on the back?', 'Sir, do not redeem it!', 'Am I audible, sir?', 'This is your final notice', 'One moment, I am transferring you'],
  die: ['WHY DID YOU REDEEM IT?!', 'The line is dropping, sir!', 'I will revert back to you!', 'Please rate this call 5 stars...', 'Do one thing... aaargh'],
};
// Scam call-centre staff: office wear, lanyard, headset with boom mic.
function caller(tier) {
  const vest = [0x2a3350, 0x1f5fae, 0x8c1414][tier], k = (Math.random() * 3) | 0;
  const fb = makeDude({ skin: 0xb98558, shirt: vest, pants: 0x24283a, hair: 0x0c0c0c, tie: 0x1c2a55 });
  return animeChar({ model: 'guy_b', height: 1.72, fallback: fb, tint: { Tops: vest, Bottoms: tier === 2 ? 0x30303a : 0x8088a0, Hair: [0x2a2a30, 0x3a2a22, 0x1c1c22][k], SKIN: SKIN[k] }, dress: callerDress(tier, k === 1) });
}
const FANS = {
  idle: ['How big is it, Bryan?', 'Take me to dinner, Bryan!', 'Is it really as big as a Gyarados?', 'Bryan! Sign my boba!', 'Is the wagyu the only thing that is A5?', 'I heard you have solar panels...', 'Does it need its own seat on the plane?', 'Bryan, notice me!', 'Sophia never deserved you!', 'Hotpot for two?', 'Do you need a permit to carry that?', 'Mount Dick was named after you, right?'],
  die: ['Call me, Bryan!', 'Worth it...', 'It really IS that big!', 'I will wait for you!', 'Tell Bryan I said hi...'],
};
function fan() {
  const k = (Math.random() * 3) | 0, fb = makeDude({ shirt: 0xff5a9a, pants: 0x2a2a3a, hair: 0x3a1a20 });
  return animeChar({ model: ['girl_c', 'maid_a', 'maid_b'][k], height: 1.62, fallback: fb, dress: npcDress('fan') });
}
function cybertruck() {
  const g = new THREE.Group();
  const shape = new THREE.Shape([[-2.2, 0.35], [-2.2, 1.0], [-0.4, 1.6], [2.2, 1.05], [2.2, 0.35]].map(([x, y]) => new THREE.Vector2(x, y)));
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.7, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 }));
  b.rotation.y = -Math.PI / 2; b.position.set(0.85, 0, 0); g.add(b);
  for (const [x, z] of [[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x111111 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.42, z); g.add(w); }
  g.add(box(1.6, 0.06, 0.05, 0xffffff, { y: 1.02, z: 2.2, emissive: 0xffffff, glow: 2 }), box(1.6, 0.06, 0.05, 0xff2020, { y: 1.02, z: -2.2, emissive: 0xff2020, glow: 2 }));
  return g;
}

export function createWow(ctx) {
  return createArpg(ctx, {
    id: 'wow', look: { bloom: [0.22, 0.45, 1.0], exposure: 0.72, vignette: 0.75, shadowRange: 45 }, cam: 'tps', skin: 'wow', music: 'wow', className: 'Lvl 60 Adventurer', zone: 'Tapioca Fields',
    intro: 'WORLD OF BRYAN<small>The Journey to China. Pick a class, then find Linus.</small>',
    winText: 'WELCOME TO CHINA<small>The gate opens. The packing list is yours.</small>',
    deathText: 'YOU HAVE DIED', spawn: [0, 12], bounds: [-40, 40, -262, 30],
    manaName: 'insulin', manaStart: 50, manaRegen: 0.8, manaKill: 12,
    zoneAt: (z) => (z > -60 ? 'Tapioca Fields' : z > -160 ? 'The Great Wall' : 'Gates of China'),
    respawn: (ph) => (ph < 3 ? [0, 12] : ph < 5 ? [0, -68] : [0, -168]),
    classes: [
      { icon: '🛡️', name: 'Tofu Tank', color: 0x8a8f98, take: 0.55, dmg: 0.9, taunt: true, desc: 'Takes 45% less damage. Nova taunts. Class move: Cybertruck Charge.', sig: { icon: '🛻', name: 'Cybertruck Charge', type: 'charge', dmg: 110, cd: 8, range: 20, r: 5, color: 0xb9bec4, mana: 18, shout: 'BULLETPROOF!' } },
      { icon: '💚', name: 'Boba Priest', color: 0xf2e6c8, heal: 1.6, dmg: 0.85, desc: 'Heals 60% stronger and heal allies. Class move: Hotpot Circle.', sig: { icon: '🍲', name: 'Hotpot Circle (heals allies, scalds enemies)', type: 'zone', dmg: 60, amt: 9, dur: 7, cd: 14, r: 6, color: 0xff6a2a, mana: 22, shout: 'HOTPOT TIME' } },
      { icon: '🔮', name: 'Insulin Mage', color: 0x6a3fb8, dmg: 1.35, take: 1.15, desc: '+35% damage, a bit squishy. Class move: Solar Flare chain lightning.', sig: { icon: '☀️', name: 'Solar Flare', type: 'chain', dmg: 95, hops: 5, cd: 7, range: 20, color: 0xffe14a, mana: 20, shout: 'POWERED BY SOLAR' } },
    ],
    mount: { ph: 4, make: cybertruck },
    loot: ['[Tapioca Pearl]', '[LTT Screwdriver]', '[Dropped RTX 5090]', '[Brown Sugar Syrup]', '[Thermal Paste]', '[Slightly Used Water Bottle]', '[Wide Straw of Power]', '[Fortune Cookie]', '[Counterfeit AirPods]'],
    lootColor: '#a335ee', aoeColor: 0x6b3a1a, beaconColor: 0xffe14a,
    chatter: [
      '<span style="color:#ffc0c0">[2. Trade] Linus: WTS [Slightly Used Water Bottle] lttstore.com</span>',
      '<span style="color:#ffc0c0">[1. General] Elonmusk: anyone seen Mankrik\'s wife? asking for a rocket</span>',
      '<span style="color:#ffc0c0">[2. Trade] Colonel: WTS 11 [Herbs] and [Spices], no lowballers</span>',
      '<span style="color:#ffc0c0">[4. LookingForGroup] Takumi: LFM Gates of China, need 1 healer, have tofu</span>',
      '<span style="color:#ffc0c0">[1. General] Gordon: this boba is RAW</span>',
      '<span style="color:#40ff40">[Guild] Bryan: is the bucks weekend BoP or BoE?</span>',
      '<span style="color:#ffc0c0">[2. Trade] Elonmusk: WTB [Twitter] 44b gold, pst</span>',
      '<span style="color:#ffc0c0">[1. General] Bryan: WTB insulin, paying in boba</span>',
      '<span style="color:#ff80ff">[Linus] whispers: speaking of raids, this raid is sponsored by…</span>',
    ],
    build(scene, boxes, gfx) {
      const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
      ['boba', 'kfc', 'glee', 'house', 'chef', 'tennis', 'solar', 'hotpot', 'wagyu', 'apple', 'sophia', 'big', 'glee', 'hotpot'].forEach((id, k) => { const sx = k % 2 ? 1 : -1; put(billboard(id, 7, 3.2), sx * 10.5, 0, -6 - k * 17, -sx * Math.PI / 2 + sx * 0.35); });
      put(tennisCourt(8, 16), -20, 0, -100, 0.3); put(hotpot(), 9, 0, -180); put(hotpot(), -9, 0, -186); put(hotpot(), 12, 0, -196); put(bucket(3), -12, 0, -20); put(bucket(2.2), 13, 0, -120);
      put(solarArray(5, 3), 17, 0, -84, -0.5); put(solarArray(5, 3), -17, 0, -138, 0.5); put(solarArray(3, 1), 14, 4.4, 5); put(appleBin(), 8.5, 0, 2, -0.6); put(appleBin(), -7, 0, -172, 0.5);
      scene.fog = new THREE.Fog(0xa9c8e0, 80, 300);
      const sd = gfx.sky(scene, { elevation: 22, azimuth: 150, turbidity: 3, rayleigh: 1.1, envIntensity: 0.6 });
      scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a7a3a, 0.5));
      const sun = new THREE.DirectionalLight(0xffd9a0, 3.2); sun.position.copy(sd).multiplyScalar(80); scene.add(sun);
      this.tick = motes(scene, { count: 220, range: 24, height: 6, color: 0xfff2a0, size: 0.1, rise: 0.08, drift: 0.6, opacity: 0.7 });
      const tex = canvasTex(256, 256, (g) => { g.fillStyle = '#4f9a3c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = ['#58a844', '#468a35', '#62b34c'][i % 3]; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); } });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(70, 70);
      const nrm = () => { const n = noiseNormal(256, 12, 4, 4); n.repeat.set(30, 30); return n; };
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ map: tex, normalMap: (() => { const n = nrm(); n.repeat.set(70, 70); return n; })(), roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.z = -110; scene.add(ground);
      const flat = (w, d, x, z, color, y = 0.02, extra = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...extra })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; };
      flat(100, 100, 0, -110, 0xa89a78, 0.015, { normalMap: nrm() }); // rocky pass
      flat(100, 104, 0, -212, 0x7a3028, 0.015, { normalMap: nrm() }); // red paving
      flat(5, 296, 0, -116, 0xc9a86a, 0.03);
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 110; i++) {
        const x = (rnd() - 0.5) * 100, z = 35 - rnd() * 92;
        if (Math.abs(x) < 6 || (Math.abs(x) < 26 && z < -14 && z > -52 && rnd() < 0.75) || z < -55) continue;
        tree(scene, boxes, x, z, 0.8 + rnd() * 0.8);
      }
      // rocks and bamboo in the pass
      for (let i = 0; i < 40; i++) {
        const x = (rnd() - 0.5) * 84, z = -66 - rnd() * 88; if (Math.abs(x) < 7) continue;
        if (i % 2) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + rnd() * 1.6), new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 1, flatShading: true })); r.position.set(x, 0.6, z); scene.add(r); boxes.push({ x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1, h: 2 }); }
        else for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 7, 6), new THREE.MeshStandardMaterial({ color: 0x5aa03a, roughness: 0.6 })); b.position.set(x + rnd() * 1.4, 3.5, z + rnd() * 1.4); b.rotation.z = (rnd() - 0.5) * 0.12; scene.add(b); }
      }
      // walls with gates
      const gates = [];
      const barrier = (z, color, h, name, ph, crenel) => {
        for (const sx of [-1, 1]) {
          wall(scene, boxes, sx * 26, z, 44, 3, h, color);
          wall(scene, boxes, sx * 5.2, z, 2.6, 4.2, h + 3, color);
          if (crenel) for (let x = 8; x < 48; x += 3) scene.add(box(1.5, 1, 3, color, { x: sx * x, y: h + 0.5, z }));
          const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2, 4), new THREE.MeshStandardMaterial({ color: 0x8a1c14, roughness: 0.6 })); roof.position.set(sx * 5.2, h + 4, z); roof.rotation.y = Math.PI / 4; scene.add(roof);
        }
        const mesh = box(7.8, h, 1, 0x5a3418, { y: h / 2, z }); scene.add(mesh);
        for (const sx of [-1.9, 1.9]) mesh.add(box(0.5, 0.5, 0.3, 0xd8a020, { x: sx, z: 0.55, emissive: 0x6a4a00 }));
        const bx = { x0: -4, x1: 4, z0: z - 0.6, z1: z + 0.6, h };
        boxes.push(bx); gates.push({ mesh, box: bx, ph, h: h + 1, name });
        const lbl = textSprite(name, { size: 0.8, color: '#ffe14a' }); lbl.position.set(0, h + 5.5, z); scene.add(lbl);
      };
      barrier(-60, 0x9a7a52, 5, 'The Sugar Gate', 3, false);
      barrier(-160, 0x9a9488, 8, 'The Great Wall', 5, true);
      // insulin nodes along the road
      const nodes = [[4, -10], [-5, -22], [9, -38], [-9, -46], [3, -57], [-4, -78], [6, -96], [-7, -118], [5, -138], [-3, -155], [4, -176], [-12, -200], [12, -200], [-12, -226], [12, -226], [0, -190]].map(([x, z]) => {
        const m = new THREE.Group();
        const v = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0x7fe8ff, emissive: 0x30c8ff, emissiveIntensity: 2.2, roughness: 0.15, transparent: true, opacity: 0.9 })); v.position.y = 0.7; v.rotation.z = 0.5;
        const cap = box(0.2, 0.14, 0.2, 0xff7a20, { y: 0.98, x: -0.16 }); cap.rotation.z = 0.5;
        const sp = emojiSprite('💉', 0.5); sp.position.y = 1.6; m.add(v, cap, sp); m.position.set(x, 0.2, z); scene.add(m);
        return { m, x, z, off: 0 };
      });
      // Raid arena + Gate of China
      const arena = new THREE.Mesh(new THREE.CircleGeometry(20, 40), new THREE.MeshStandardMaterial({ color: 0x8a8a96, roughness: 0.8 })); arena.rotation.x = -Math.PI / 2; arena.position.set(0, 0.035, -215); scene.add(arena);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.26; if (Math.abs(Math.cos(a)) < 0.3) continue;
        wall(scene, boxes, Math.cos(a) * 21, -215 + Math.sin(a) * 21, 1.2, 1.2, 5, 0xb01818);
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 2 })); lan.scale.y = 1.2; lan.position.set(Math.cos(a) * 21, 6, -215 + Math.sin(a) * 21); scene.add(lan);
      }
      for (const sx of [-1, 1]) { wall(scene, boxes, sx * 9, -250, 2.4, 2.4, 14, 0xb01818); wall(scene, boxes, sx * 28, -250, 36, 3, 9, 0xb01818); }
      scene.add(box(30, 1.6, 5, 0xd8a020, { y: 14.8, z: -250, emissive: 0x4a3000 }), box(24, 1.2, 4, 0x8a1c14, { y: 16.4, z: -250 }), box(34, 0.6, 6.5, 0x1c7a4a, { y: 17.3, z: -250 }));
      const door = box(15.6, 13, 0.8, 0x7a1210, { y: 6.5, z: -250.5 }); scene.add(door); boxes.push({ x0: -8, x1: 8, z0: -251, z1: -250, h: 13 });
      const cn = textSprite('中国 · CHINA', { size: 2.2, color: '#ffe14a' }); cn.position.set(0, 12, -249); scene.add(cn);
      // Colonel's Tavern + Elon's camp
      wall(scene, boxes, 14, 6, 9, 7, 4.5, 0xf2e6d0); const roof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 3.5, 4), new THREE.MeshLambertMaterial({ color: 0xd5121a })); roof.position.set(14, 6.2, 6); roof.rotation.y = Math.PI / 4; scene.add(roof);
      const s1 = textSprite("🍗 The Colonel's Tavern", { size: 0.9, color: '#fff' }); s1.position.set(14, 8.6, 6); scene.add(s1);
      const truck = cybertruck(); truck.position.set(-10, 0, -74); truck.rotation.y = 0.6; scene.add(truck); boxes.push({ x0: -12, x1: -8, z0: -76, z1: -72, h: 2 });
      const s2 = textSprite('Mount Vendor · Autopilot not included', { size: 0.5, color: '#7fd4ff' }); s2.position.set(-10, 3.2, -74); scene.add(s2);
      return { gates, nodes };
    },
    makeHero: () => animeChar({ model: 'guy_a', height: 1.78, fallback: makeDude({ shirt: 0x6a3fb8, pants: 0x3a2a6a, hat: 0x4a2a8a }), tint: { Tops: 0xb9a0ff, Hair: 0x4a3a34 }, dress: heroDress(0x6a3fb8) }),
    npcs: [{
      x: 3.5, z: -4, r: -0.6, name: 'Linus <Tech Tipper>',
      make: () => {
        const g = animeChar({ model: 'guy_a', height: 1.8, fallback: makeDude({ shirt: 0xf2601c, pants: 0x2a2a2a, hair: 0x7a5a30 }), tint: { Tops: 0xff8a3a, Hair: 0xa07a48 }, dress: npcDress('linus') });
        const t = textSprite('Linus <Tech Tipper>', { size: 0.5, color: '#5cff5c' }); t.position.y = 2.6; g.add(t);
        return g;
      },
    }, {
      x: -5, z: -72, r: 0.5, name: 'Elon <Mount Vendor>',
      make: () => {
        const g = animeChar({ model: 'guy_a', height: 1.86, fallback: makeDude({ shirt: 0x111111, pants: 0x1a1a1a, hair: 0x2a1a10 }), tint: { Tops: 0x3a3a40, Hair: 0x4a3a30 }, dress: npcDress('elon') });
        const t = textSprite('Elon <Mount Vendor>', { size: 0.5, color: '#5cff5c' }); t.position.y = 2.6; g.add(t);
        return g;
      },
    }, {
      x: 4, z: -170, r: -0.5, name: 'The Colonel <Customs Officer>',
      make: () => {
        const g = animeChar({ model: 'guy_b', height: 1.76, fallback: makeDude({ shirt: 0xffffff, pants: 0xffffff, hair: 0xf0f0f0, tie: 0x111111 }), tint: { Tops: 0xffffff, Bottoms: 0xffffff, Hair: 0xffffff, Neck: 0x222222, Shoes: 0xffffff }, dress: npcDress('colonel') });
        const t = textSprite('The Colonel <Customs Officer>', { size: 0.5, color: '#5cff5c' }); t.position.y = 2.6; g.add(t);
        return g;
      },
    }],
    kinds: {
      slime: { name: 'Scam Caller', hp: 55, speed: 3.1, dmg: 6, range: 1.7, rate: 1.3, aggro: 10, color: 0xdfe6f2, make: () => caller(0), radius: 0.6, rag: { shirt: 0x2a3350, pants: 0x24283a }, lines: CALLS },
      terra: { name: 'Tech Support Agent', hp: 90, speed: 3.4, dmg: 9, range: 1.9, rate: 1.4, aggro: 13, color: 0x7fb4ff, make: () => caller(1), radius: 0.6, rag: { shirt: 0x1f5fae, pants: 0x1c2030 }, lines: CALLS },
      tso: { name: '“Steve from Microsoft” <Team Lead>', hp: 520, speed: 3.6, dmg: 13, range: 2.6, rate: 1.3, aggro: 18, color: 0xb01818, named: true, height: 2.2, scale: 1.7, make: () => caller(2), radius: 1.1, rag: { shirt: 0x8c1414, pants: 0x101018 }, lines: { idle: ['I am the supervisor, sir', 'This call is being recorded for training', 'Sir, I am Steve. From Microsoft.', 'Kindly do the needful or I will escalate', 'Your refund is processing, give me remote access'], die: ['I will be escalating this!', 'My name was never Steve...'] } },
      fan: { name: 'Bryan Admirer', hp: 70, speed: 4.3, dmg: 5, range: 1.6, rate: 1.1, aggro: 22, color: 0xff5a9a, make: fan, extra: 1, radius: 0.55, rag: { shirt: 0xff8ab8, pants: 0x2a2a3a, skin: 0xf0c8a8, hair: 0x5a3a40 }, lines: FANS },
      sophia: { name: 'Sophia <The Old Flame>', hp: 1000, speed: 4.1, dmg: 11, range: 2.1, rate: 1.2, aggro: 26, color: 0xff3a7a, named: true, height: 2.5, scale: 1.45, make: fan, extra: 1, radius: 0.9, rag: { shirt: 0xd8143c, pants: 0x1a1a24, skin: 0xf0c8a8, hair: 0x2a1418 }, lines: { idle: ['Bryan, call me.', 'You never returned my Tupperware!', 'We could have had it all, Bryan', 'I saw your Hinge profile.', 'Who are these boys? Where is BRYAN?', 'I still have your hoodie', 'Is this bucks party for HER?', 'I unblocked you. You are welcome.'], die: ['Tell Bryan... I kept the hoodie', 'He was never that big anyway', 'I am texting him right now', 'Fine. I hope you are happy together.'] } },
      kraken: { name: 'Tapi-Oka, Guardian of the Gate', hp: 2400, speed: 2.3, dmg: 14, range: 3.6, rate: 1.6, aggro: 32, color: 0xe8c9a0, boss: true, height: 5.6, make: kraken, radius: 1.8, aoe: { every: 4.5, r: 4.2, delay: 1.6, d: 28 }, summon: 'slime' },
    },
    abilities: [
      { icon: '🧋', name: 'Boba Bolt', type: 'bolt', dmg: 19, cd: 0.42, range: 19, color: 0x9a5a2a, mana: 0 },
      { icon: '💥', name: 'Thermal Paste Nova', type: 'nova', dmg: 70, cd: 6, r: 6.5, color: 0xc0c8d0, mana: 15, unlock: 3 },
      { icon: '🥤', name: 'Chug Boba (heals, burns insulin)', type: 'heal', amt: 45, cd: 10, shout: '+45 sugar rush', mana: 25 },
      { icon: '📦', name: 'Drop Tip', type: 'big', dmg: 260, cd: 13, range: 22, color: 0xf2601c, shout: 'LINUS DROPPED IT', mana: 35, unlock: 5 },
    ],
    phases: [
      { text: () => '❗ Speak with Linus', at: [3.5, -4], talk: { npc: 0, say: 'Welcome to the World of Bryan! Bryan\'s packing list is locked behind the <i>Gates of China</i>, way up north. Spells here run on <i>insulin</i>, and boba burns through it. The Scam Callers up the path are carrying vials. <i>Recover 8 Insulin Vials</i> and I\'ll get the Sugar Gate opened.' } },
      { text: (a) => `Insulin Vials recovered: ${Math.min(8, a.kills)}/8`, at: [0, -32], banner: 'QUEST ACCEPTED<small>Slay Scam Callers for Insulin Vials. Grab the 💉 on the road to refill.</small>',
        enter: (a) => a.pack('slime', 11, 0, -32, 18),
        tick: (a) => { if (a.sh.ph === 1 && a.count('slime') < 5) a.pack('slime', 3, 0, -32, 18); },
        done: (a) => a.kills >= 8 },
      { text: () => '❓ Return to Linus', at: [3.5, -4], banner: 'VIALS RECOVERED<small>Return to Linus</small>', talk: { npc: 0, say: 'Barely expired, nice. The Sugar Gate is open and I taught you <i>Thermal Paste Nova</i>. Head north to the Great Wall and find Elon. He sells mounts. Allegedly.' } },
      { text: () => '❗ Travel north through the Sugar Gate and find Elon', at: [-5, -72], banner: 'THE SUGAR GATE IS OPEN<small>New spell: Thermal Paste Nova. Follow the road north.</small>', enter: (a) => a.clear('slime'), talk: { npc: 1, say: 'Walking to China? Not very first-principles. Take a Cybertruck: <i>press M to mount</i>. Full self-driving next year. The pass is held by Tech Support Agents and their boss, <i>Steve from Microsoft</i>. Clear them and the Great Wall opens.' } },
      { text: (a) => `Tech Support Agents: ${Math.min(8, a.kills)}/8 · ${a.count('tso') ? 'Defeat Steve from Microsoft' : '✓ Steve from Microsoft'}`, at: (a) => (a.kills >= 8 ? [0, -146] : [0, -112]), banner: 'MOUNT UNLOCKED: CYBERTRUCK<small>Press M to ride. Clear the pass and defeat Steve from Microsoft.</small>',
        enter: (a) => { a.pack('terra', 10, 0, -112, 15); a.pack('fan', 4, 0, -96, 9); a.spawn('tso', 0, -146); a.sh.ts = 1; },
        done: (a) => a.sh.ts && a.kills >= 8 && a.count('tso') === 0 },
      { text: () => '❗ Pass the Great Wall and clear customs with the Colonel', at: [4, -170], banner: 'THE GREAT WALL IS OPEN<small>New spell: Drop Tip. China is just ahead.</small>', enter: (a) => { a.pack('fan', 6, 0, -186, 10); a.spawn('sophia', 0, -192); }, talk: { npc: 2, say: 'Anything to declare? Eleven herbs? Spices? Good. One problem: the Gate of China is guarded by <i>Tapi-Oka</i>. Tanks in front, healers behind, and <i>don\'t stand in the boba</i>.' } },
      { text: () => '☠️ Defeat Tapi-Oka, Guardian of the Gate', at: [0, -215], banner: 'RAID BOSS<small>Tapi-Oka guards the Gate of China. Don\'t stand in the boba.</small>',
        enter: (a) => { a.spawn('kraken', 0, -218); a.sh.bs = 1; },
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
function zombie(o = {}) {
  const g = makeDude({ skin: o.skin ?? 0x8fae7a, shirt: o.shirt ?? 0xdfe4ea, pants: o.pants ?? 0x2a2e3a, hair: o.hair ?? 0x2a2218, tie: o.tie ?? 0x1c3a8a, scale: o.scale ?? 1 });
  g.userData.armL.rotation.x = -1.35; g.userData.armR.rotation.x = -1.2;
  g.add(box(0.07, 0.05, 0.03, 0xfff27a, { x: -0.085, y: 1.71, z: 0.24, emissive: 0xfff27a }), box(0.07, 0.05, 0.03, 0xfff27a, { x: 0.085, y: 1.71, z: 0.24, emissive: 0xfff27a }));
  g.add(box(0.12, 0.16, 0.02, 0xffffff, { y: 1.02, z: 0.22, x: 0.12 }));
  return g;
}
function intern() {
  const g = zombie({ shirt: 0x6ac0ff, tie: null, scale: 0.78, hair: 0x5a3a1a });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); c.position.set(0, -0.62, 0.08); g.userData.armR.add(c);
  return g;
}
function manager() {
  const g = zombie({ shirt: 0x30343c, tie: 0xd5121a, scale: 1.15, hair: 0x9a9a9a });
  g.userData.armL.add(box(0.36, 0.26, 0.03, 0x1a1a1a, { y: -0.62, z: 0.1 }));
  return g;
}
function hrGhoul() {
  const g = zombie({ skin: 0xc8c0e0, shirt: 0x7a3fb8, pants: 0x3a2a4a, tie: null, hair: 0xd8d0f0 });
  g.userData.armR.add(box(0.3, 0.4, 0.03, 0xc8a878, { y: -0.6, z: 0.1 }));
  g.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.8; } });
  return g;
}
function droid() {
  const g = new THREE.Group(), M = new THREE.MeshStandardMaterial({ color: 0x3ddc84, roughness: 0.45 });
  const add = (geo, x, y, z, m = M) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 18), 0, 0.85, 0);
  add(new THREE.SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.26, 0);
  for (const sx of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.09, 0.4, 4, 8), sx * 0.58, 0.9, 0);
    add(new THREE.CapsuleGeometry(0.1, 0.28, 4, 8), sx * 0.18, 0.3, 0);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 6), sx * 0.22, 1.74, 0).rotation.z = -sx * 0.45;
    add(new THREE.SphereGeometry(0.055, 8, 6), sx * 0.17, 1.42, 0.36, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff2020, emissiveIntensity: 1.5 }));
  }
  return g;
}
function printer() {
  const g = new THREE.Group();
  g.add(box(1.1, 0.8, 0.9, 0xd8d8dc, { y: 0.5 }), box(1.0, 0.1, 0.5, 0x2a2a30, { y: 0.95, z: -0.1 }), box(0.7, 0.03, 0.5, 0xffffff, { y: 0.42, z: 0.6 }),
    box(0.16, 0.1, 0.03, 0xff2020, { x: -0.25, y: 0.72, z: 0.46, emissive: 0xff2020, glow: 2 }), box(0.16, 0.1, 0.03, 0xff2020, { x: 0.25, y: 0.72, z: 0.46, emissive: 0xff2020, glow: 2 }),
    box(0.6, 0.12, 0.03, 0x111111, { y: 0.5, z: 0.46 }));
  for (let i = 0; i < 5; i++) g.add(box(0.1, 0.12, 0.03, 0xffffff, { x: -0.24 + i * 0.12, y: 0.5, z: 0.475 }));
  return g;
}
function zombieChef() {
  const g = zombie({ shirt: 0xf4f4f4, pants: 0x1a1a1a, tie: null, hair: 0xd8c070, scale: 1.5 });
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xffffff })); hat.position.y = 2.2; g.add(hat);
  g.userData.armR.add(box(0.06, 0.5, 0.36, 0xc0c8d0, { y: -0.9, z: 0.2 }));
  return g;
}
function undeadVP() {
  const g = zombie({ skin: 0x6f9a6a, shirt: 0x14161c, pants: 0x14161c, tie: 0xffc020, hair: 0xe8e8e8 });
  g.add(box(0.5, 0.12, 0.06, 0xffc020, { y: 1.98, emissive: 0x6a4a00 }));
  const chart = new THREE.Group(); chart.add(box(0.7, 0.5, 0.03, 0xffffff, {}));
  [0.34, 0.26, 0.16, 0.08].forEach((h, i) => chart.add(box(0.1, h, 0.04, 0xd5121a, { x: -0.22 + i * 0.15, y: -0.2 + h / 2, z: 0.02, emissive: 0xd5121a })));
  chart.position.set(0, -0.7, 0.3); g.userData.armR.add(chart);
  return g;
}

export function createDiablo(ctx) {
  return createArpg(ctx, {
    id: 'd4', look: { bloom: [0.4, 0.6, 0.9], exposure: 1.45, vignette: 0.9, sat: 1.05, shadowRange: 30, shadowAhead: 0 }, cam: 'iso', skin: 'd4', music: 'diablo', className: 'Senior Analyst (Barbarian)', zone: 'Nielsen HQ',
    intro: 'DIABLO: NIELSEN HQ<small>It is 5:01pm. Nobody has left. Nobody can.</small>',
    winText: 'Q4 REVIEW CANCELLED<small>The location drops from the VP\'s cold hands…</small>',
    deathText: 'YOU HAVE BEEN MADE REDUNDANT', spawn: [0, 6], bounds: [-17, 17, -148, 12],
    respawn: (ph) => [0, [6, -20, -54, -84, -121][Math.min(4, ph)]],
    affix: ['Synergised', 'Reply-All', 'Agile', 'Passive-Aggressive'], orbText: '+30 coffee',
    loot: ['Lanyard of Access', 'Red Swingline Stapler', 'Standing Desk of the Whale', 'Ergonomic Mouse', 'Ratings Report (Unread)', "Bryan's Missing Mug", 'Noise-Cancelling Headset', 'Company Hoodie', 'Golden Parking Pass'],
    lootColor: '#ff8a1f', aoeColor: 0xd5121a, beaconColor: 0x4ab8ff,
    build(scene, boxes, gfx) {
      const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
      ['house', 'tennis', 'apple', 'solar', 'chef', 'wagyu', 'glee', 'sophia', 'hotpot', 'kfc', 'boba', 'big'].forEach((id, k) => { put(poster(id, 4.6, 0.5), -17.9, 2.8, -2 - k * 12, Math.PI / 2); const f = put(poster(id, 5, 0.35), 15 - (k % 3) * 2, 0.04, 2 - k * 12.5 - 5); f.rotation.x = -Math.PI / 2; f.material.polygonOffset = true; f.material.polygonOffsetFactor = -2; });
      put(appleBin(), -16.5, 0, 9, 0.8); put(appleBin(), 16.5, 0, -60, -0.8); put(bucket(1.4), -16.5, 0, -20); put(bucket(1.4), 16.3, 0, -95); put(hotpot(), -15, 0, -66); put(hotpot(), 14.5, 0, -118); put(solarArray(3, 1), -15.5, 0, -40, 0.6); put(solarArray(3, 1), 15.5, 0, -132, -0.6);
      scene.background = new THREE.Color(0x04060a); scene.fog = new THREE.Fog(0x060a10, 40, 90);
      gfx.gradEnv(scene, 0x0a1220, 0x1a3a5a, 0x06080c, { envIntensity: 0.5, visible: false });
      scene.add(new THREE.HemisphereLight(0xb8d0ff, 0x1a2230, 1.0));
      const d = new THREE.DirectionalLight(0xcfe0ff, 2.0); d.position.set(-14, 30, 12); scene.add(d);
      this.tick = motes(scene, { count: 200, range: 22, height: 7, color: 0xffffff, size: 0.16, rise: -0.25, drift: 1.2, opacity: 0.8 });
      const tex = canvasTex(128, 128, (g) => {
        for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#3a4250' : '#333a47'; g.fillRect(x * 64, y * 64, 64, 64); }
        for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rand(60, 110) | 0},${rand(70, 120) | 0},${rand(90, 140) | 0},.35)`; g.fillRect(rand(0, 128), rand(0, 128), 2, 2); }
        for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(90,60,30,${rand(0.15, 0.35)})`; g.beginPath(); g.arc(rand(0, 128), rand(0, 128), rand(3, 9), 0, 7); g.fill(); }
      });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(9, 41);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 166), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, normalMap: (() => { const n = noiseNormal(256, 6, 0.35, 2); n.repeat.set(9, 41); return n; })() })); ground.rotation.x = -Math.PI / 2; ground.position.z = -68; scene.add(ground);
      const WC = 0x5a6474, GL = { emissive: 0x2a6a9a, glow: 0.5 };
      wall(scene, boxes, -18.5, -68, 1, 166, 5, WC); wall(scene, boxes, 18.5, -68, 1, 166, 5, WC); wall(scene, boxes, 0, 13.5, 38, 1, 5, WC); wall(scene, boxes, 0, -149.5, 38, 1, 5, WC);
      // windows with a night skyline glow
      for (let z = 4; z > -146; z -= 12) for (const sx of [-1, 1]) scene.add(box(0.1, 2.2, 7, 0x1a3a6a, { x: sx * 17.95, y: 2.8, z, emissive: 0x1a4a8a }));
      // room dividers with badge-access doors
      const gates = [];
      [[-24, 'OPEN PLAN', 1], [-58, 'KITCHEN · MASTERCHEF FRIDAYS', 2], [-88, 'MEETING ROOMS', 3], [-118, 'EXECUTIVE BOARDROOM', 4]].forEach(([z, name, ph]) => {
        wall(scene, boxes, -11, z, 14, 1, 5, WC); wall(scene, boxes, 11, z, 14, 1, 5, WC);
        const mesh = box(8, 4.4, 0.3, 0x7ac8ff, { y: 2.2, z, ...GL }); mesh.material.transparent = true; mesh.material.opacity = 0.55; scene.add(mesh);
        const bx = { x0: -4, x1: 4, z0: z - 0.5, z1: z + 0.5, h: 5 }; boxes.push(bx);
        gates.push({ mesh, box: bx, ph, h: 5, name: name + ' door' });
        scene.add(box(0.3, 0.5, 0.2, 0x22ff66, { x: 4.4, y: 1.4, z: z + 0.6, emissive: 0x22ff66, glow: 2 }));
        const t = textSprite(name, { size: 0.8, color: '#cfe6ff' }); t.position.set(0, 5.8, z); scene.add(t);
      });
      // reception
      const logo = canvasTex(512, 128, (g) => { g.fillStyle = '#0a1420'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.font = 'bold 86px Arial,sans-serif'; g.textAlign = 'center'; g.fillText('Nielsen', 256, 92); g.fillStyle = '#2ab8ff'; g.fillRect(96, 104, 320, 6); });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: logo })); sign.position.set(0, 3.2, 12.9); sign.rotation.y = Math.PI; scene.add(sign);
      wall(scene, boxes, 0, -6, 9, 1.4, 1.2, 0xe8e8ee); scene.add(box(9.2, 0.1, 1.6, 0x2ab8ff, { y: 1.25, z: -6, emissive: 0x2ab8ff }));
      for (const x of [-12, 12]) { wall(scene, boxes, x, 2, 3.4, 1.2, 0.8, 0x3a4660); wall(scene, boxes, x, -14, 1, 1, 0.7, 0x6a4a2a); const pl = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 7), new THREE.MeshStandardMaterial({ color: 0x2a7a3a, flatShading: true })); pl.position.set(x, 1.8, -14); scene.add(pl); }
      // cubicle farm
      for (const z of [-32, -41, -50]) for (const x of [-12, -6, 6, 12]) {
        wall(scene, boxes, x, z, 3.2, 0.3, 1.6, 0x8a94a8); wall(scene, boxes, x - 1.6, z + 1.2, 0.3, 2.6, 1.6, 0x8a94a8);
        scene.add(box(2.6, 0.1, 1.2, 0xc8b89a, { x, y: 0.85, z: z + 0.9 }), box(0.9, 0.6, 0.08, 0x101418, { x, y: 1.3, z: z + 0.5 }), box(0.8, 0.5, 0.02, 0x4ab8ff, { x, y: 1.3, z: z + 0.56, emissive: 0x2a8adf, glow: 1.2 }));
      }
      // IT desk
      wall(scene, boxes, 14.5, -28, 5, 1.4, 1.1, 0x22262e);
      const it = textSprite('IT HELPDESK · Android Lab', { size: 0.5, color: '#3ddc84' }); it.position.set(13, 3.4, -28); scene.add(it);
      for (let k = 0; k < 4; k++) scene.add(box(0.3, 0.55, 0.05, 0x101418, { x: 13 + k * 0.8, y: 1.45, z: -28 }), box(0.24, 0.45, 0.02, 0x3ddc84, { x: 13 + k * 0.8, y: 1.45, z: -27.96, emissive: 0x3ddc84, glow: 1.5 }));
      // kitchen
      for (const [x, z] of [[-9, -66], [9, -66], [-9, -80], [9, -80]]) {
        wall(scene, boxes, x, z, 6, 1.6, 1.1, 0xb0b6be);
        scene.add(box(0.9, 0.6, 0.7, 0x2a2a30, { x: x - 1.6, y: 1.4, z }), box(0.5, 0.3, 0.02, 0xffb020, { x: x - 1.6, y: 1.4, z: z + 0.36, emissive: 0xffa010, glow: 1.5 }));
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x33363a })); pot.position.set(x + 1.4, 1.35, z); scene.add(pot);
      }
      wall(scene, boxes, 16.4, -73, 2, 3, 3.6, 0xe8ecf0);
      // meeting rooms
      for (const x of [-9, 9]) {
        wall(scene, boxes, x, -103, 3, 9, 0.9, 0x6a4a2a);
        const wb = box(0.1, 2, 5, 0xffffff, { x: x * 1.93, y: 2.4, z: -103, emissive: 0x666666 }); scene.add(wb);
        for (let k = -3; k <= 3; k += 2) for (const sx of [-1, 1]) scene.add(box(0.7, 0.9, 0.7, 0x22262e, { x: x + sx * 2.4, y: 0.45, z: -103 + k }));
      }
      const mt = textSprite('"This could have been an email"', { size: 0.5, color: '#ffe14a' }); mt.position.set(0, 4.2, -103); scene.add(mt);
      // boardroom
      const ring = new THREE.Mesh(new THREE.RingGeometry(9, 9.4, 48), new THREE.MeshBasicMaterial({ color: 0xd5121a, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.04, -133); scene.add(ring);
      const chart = canvasTex(512, 256, (g) => { g.fillStyle = '#0a1018'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#ff3030'; g.lineWidth = 8; g.beginPath(); [[20, 40], [120, 70], [200, 60], [300, 130], [380, 150], [490, 230]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.fillText('Q4 RATINGS', 20, 240); });
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ map: chart })); scr.position.set(0, 4, -148.9); scene.add(scr);
      for (const [x, z] of [[-14, 0], [14, -16], [-14, -40], [14, -50], [-14, -73], [14, -96], [-14, -110], [14, -126], [-14, -140]]) {
        scene.add(box(2.4, 0.12, 0.6, 0xffffff, { x: x * 0.6, y: 4.9, z, emissive: 0xdfeaff, glow: 2 }));
        const l = new THREE.PointLight(0xbcd8ff, 50, 24); l.position.set(x * 0.6, 4.4, z); scene.add(l);
      }
      return { gates };
    },
    makeHero: () => animeChar({ model: 'guy_b', height: 1.76, fallback: makeDude({ shirt: 0x2a6adf, pants: 0x30343c, hair: 0x1a1410, tie: 0xd5121a }), tint: { Tops: 0x5a9aff, Hair: 0x6a5040 }, dress: npcDress('analyst') }),
    kinds: {
      intern: { name: 'Unpaid Intern', hp: 40, speed: 4.4, dmg: 5, range: 1.5, rate: 1.1, aggro: 14, color: 0x6ac0ff, make: intern, rag: { skin: 0x8fae7a, shirt: 0x6ac0ff, pants: 0x2a2e3a, hair: 0x5a3a1a } },
      zombie: { name: 'Corporate Zombie', hp: 80, speed: 2.9, dmg: 10, range: 1.7, rate: 1.4, aggro: 14, color: 0x8fae7a, make: zombie, rag: { skin: 0x8fae7a, shirt: 0xdfe4ea, pants: 0x2a2e3a, hair: 0x2a2218 } },
      droid: { name: 'Rogue Android', hp: 65, speed: 3.9, dmg: 8, range: 1.6, rate: 1.1, aggro: 15, color: 0x3ddc84, hop: 0.2, make: droid, radius: 0.6 },
      printer: { name: 'Printer (PC LOAD LETTER)', hp: 110, speed: 2.2, dmg: 13, range: 1.9, rate: 1.7, aggro: 9, color: 0xd8d8dc, hop: 0.3, make: printer, radius: 0.8 },
      chicken: { name: 'Raw Chicken', hp: 42, speed: 4.3, dmg: 6, range: 1.6, rate: 1.1, aggro: 14, color: 0xf2c4b8, hop: 0.25, make: chicken },
      chef: { name: 'Gordon, Head of Catering', hp: 620, speed: 3.2, dmg: 13, range: 2.4, rate: 1.4, aggro: 20, color: 0xf4f4f4, named: true, height: 3, make: zombieChef, rag: { skin: 0x8fae7a, shirt: 0xf4f4f4, pants: 0x1a1a1a, hair: 0xd8c070 }, radius: 1.1 },
      manager: { name: 'Middle Manager', hp: 130, speed: 2.6, dmg: 9, range: 1.8, rate: 1.5, aggro: 15, color: 0x30343c, make: manager, rag: { skin: 0x8fae7a, shirt: 0x30343c, pants: 0x2a2e3a, hair: 0x9a9a9a }, radius: 0.7, mend: { every: 4, r: 7, amt: 25, say: '"Let\'s circle back"' } },
      hr: { name: 'HR Ghoul', hp: 70, speed: 3.8, dmg: 11, range: 1.7, rate: 1.2, aggro: 16, color: 0x7a3fb8, make: hrGhoul, rag: { skin: 0xc8c0e0, shirt: 0x7a3fb8, pants: 0x3a2a4a, hair: 0xd8d0f0 } },
      boss: { name: 'The Undead VP of Ratings', hp: 3600, speed: 2.7, dmg: 16, range: 4, rate: 1.5, aggro: 34, color: 0x14161c, boss: true, scale: 2.6, height: 2.4, make: undeadVP, radius: 1.6, aoe: { every: 4, r: 4.4, delay: 1.5, d: 30 }, summon: 'droid' },
    },
    abilities: [
      { icon: '📎', name: 'Stapler Shot', type: 'bolt', dmg: 21, cd: 0.4, range: 15, color: 0xd5121a },
      { icon: '🌪️', name: 'Swivel Chair Whirlwind', type: 'nova', dmg: 75, cd: 5, r: 5.8, color: 0xd0d8e0 },
      { icon: '☕', name: 'Flat White', type: 'heal', amt: 50, cd: 12, shout: '+50 caffeine' },
      { icon: '📧', name: 'Reply All', type: 'big', dmg: 280, cd: 12, range: 18, color: 0x4ab8ff, shout: 'PER MY LAST EMAIL' },
    ],
    sig: { icon: '🎾', name: 'Tennis Serve (pierces everything in a line)', type: 'line', dmg: 150, cd: 6, range: 20, color: 0xc8ff3a, shout: 'ACE!' },
    phases: [
      { text: (a) => `Reception: get past the Unpaid Interns ${Math.min(9, a.kills)}/9`, at: [0, -14],
        enter: (a) => a.pack('intern', 10, 0, -14, 7), done: (a) => a.kills >= 9 },
      { text: (a) => `Open plan: clear the cubicle farm ${Math.min(12, a.kills)}/12`, at: [0, -42], banner: 'BADGE ACCEPTED · OPEN PLAN<small>IT lost control of the Android test devices. Again.</small>',
        enter: (a) => { a.clear('intern'); a.pack('zombie', 6, 0, -40, 10); a.pack('printer', 3, 0, -48, 10); a.pack('droid', 5, 10, -34, 4); }, done: (a) => a.kills >= 12 },
      { text: (a) => (a.count('chef') ? '☠️ Kitchen: defeat Gordon, Head of Catering' : 'Kitchen cleared'), at: [0, -74], banner: 'MASTERCHEF FRIDAYS<small>"It\'s RAW!" Someone microwaved fish again.</small>',
        enter: (a) => { a.spawn('chef', 0, -78); a.pack('chicken', 7, 0, -72, 8); a.sh.cs = 1; }, done: (a) => a.sh.cs && a.count('chef') === 0 },
      { text: (a) => `Meeting rooms: end the meetings ${Math.min(11, a.kills)}/11`, at: [0, -103], banner: 'MEETING ROOMS<small>Kill the Middle Managers first. They "circle back" and heal the rest.</small>',
        enter: (a) => { a.clear('chicken'); a.pack('manager', 3, 0, -103, 4); a.pack('hr', 6, 0, -100, 5); a.pack('zombie', 4, 0, -108, 5); }, done: (a) => a.kills >= 11 },
      { text: () => '☠️ Boardroom: survive the Q4 Review', at: [0, -133], banner: 'THE Q4 REVIEW<small>The Undead VP of Ratings. Step out of the red zones.</small>',
        enter: (a) => { a.spawn('boss', 0, -136); a.sh.bs = 1; }, done: (a) => a.sh.bs && a.count('boss') === 0 },
    ],
  });
}
