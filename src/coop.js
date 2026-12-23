import { lerp, angLerp } from './util.js';

// Shared co-op world for a stage: remote player avatars + host-simulated enemies.
// Host = the player who has been in the stage longest. Everyone else interpolates snapshots.
export class Coop {
  constructor(ctx, stageId, scene, o) {
    this.net = ctx.net; this.stage = stageId; this.scene = scene; this.o = o;
    this.ents = new Map(); this.avatars = new Map(); this.shared = { ph: 0, k: 0 };
    this.nextId = 1; this.ver = 0; this.joinT = performance.now(); this.joinClock = Date.now(); this.snapT = 0;
    this.me = { x: 0, y: 0, z: 0, r: 0, hp: 100 };
    this.offs = [];
    this.net.hostHandler = (m) => { if (m.s === this.stage) this._applySnap(m); };
    this.on('hit', (m) => {
      const e = this.ents.get(m.id); if (!e) return;
      e.flash = 0.12;
      this.o.onHit?.(e, m);
      if (!this.isHost) return;
      e.hp -= m.d; e.aggro = m.f;
      if (e.hp <= 0) {
        if (!this.o.noCredit?.(e)) this.shared.k++;
        // host-owned scores travel in the snapshot, so every client shows the same board
        const sc = ((this.shared.sc ||= {})[m.f] ||= [m.n || '?', 0]); sc[1]++; if (m.n) sc[0] = m.n;
        this.emit('die', { id: e.id, k: e.k, st: e.st, x: e.x, z: e.z, by: m.f, n: m.n, rv: m.rv, el: this.o.elite?.(e) ? 1 : 0 });
      }
    });
    this.on('die', (m) => {
      const e = this.ents.get(m.id);
      if (e) this.ents.delete(m.id);
      const obj = e?.obj;
      // onDie may keep the body (returns true) to throw it around as a ragdoll
      if (!this.o.onDie?.(m, obj) && obj) { this.scene.remove(obj); obj.userData.dispose?.(); }
    });
  }

  on(type, fn) { this.offs.push(this.net.on(type, (m) => { if (m.s === this.stage) fn(m); })); }
  emit(type, data = {}) { this.net.emit(type, { ...data, s: this.stage }); }

  get ready() { return !this.net.connected || performance.now() - this.joinT > 1800; }
  get hostId() {
    // a backgrounded tab stops simulating, so it ranks behind every visible player
    const BG = 1e15;
    let best = this.net.id, bj = this.joinClock + (this.net.bg ? BG : 0);
    for (const p of this.net.peersIn(this.stage)) {
      const j = p.j + (p.bg ? BG : 0);
      if (j < bj || (j === bj && p.f < best)) { best = p.f; bj = j; }
    }
    return best;
  }
  get scores() { return Object.values(this.shared.sc || {}).map(([n, k]) => ({ n, k })).sort((a, b) => b.k - a.k); }
  get isHost() { return this.ready && this.hostId === this.net.id; }

  // All players in the stage, including me.
  players() {
    const out = [{ id: this.net.id, x: this.me.x, y: this.me.y, z: this.me.z, hp: this.me.hp, me: true }];
    for (const p of this.net.peersIn(this.stage)) if (p.p) out.push({ id: p.f, x: p.p[0], y: p.p[1], z: p.p[2], hp: p.hp });
    return out;
  }
  nearestPlayer(x, z, max = 1e9) {
    let best = null, bd = max;
    for (const p of this.players()) {
      if (p.hp <= 0) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best && { ...best, d: bd };
  }

  spawn(k, x, z, hp, extra = {}) {
    const e = { id: this.nextId++, k, x, z, r: 0, hp, mhp: hp, st: 0, tx: x, tz: z, tr: 0, ...extra };
    this.ents.set(e.id, e);
    return e;
  }
  count(k) { let n = 0; for (const e of this.ents.values()) if (!k || e.k === k) n++; return n; }
  hit(id, d, extra = {}) { this.emit('hit', { id, d, ...extra }); }

  _applySnap(m) {
    // v is the world's version: +1 per snapshot, +1e6 at each handover. A lower one is a stale copy of the
    // world (a host returning from an outage); a newer generation always wins, whoever sent it.
    const newer = m.v !== undefined && m.v - this.ver > 5e5;
    if (m.v !== undefined && m.v < this.ver) return;
    if (newer) { if (this.isHost) { this.joinT = performance.now(); this.joinClock = Date.now(); } }
    else {
      if (this.isHost && m.f !== this.net.id) {
        // Two hosts briefly (join race): the older one wins via hostId, so ignore.
        if (this.hostId === this.net.id) return;
      }
      if (this.ready && m.f !== this.hostId) return;
    }
    if (m.v !== undefined) this.ver = m.v;
    this.gotSnap = true; if (m.f !== this.net.id) this.wasHost = false;
    this.shared = m.sh;
    const seen = new Set();
    for (const row of m.e) {
      const [id, k, x, z, r, hp, mhp, st] = row;
      seen.add(id);
      let e = this.ents.get(id);
      if (!e) { e = { id, k, x, z, r, hp, mhp, st }; this.ents.set(id, e); }
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      e.tx = x; e.tz = z; e.tr = r; e.hp = hp; e.mhp = mhp; e.st = st;
      if (id >= this.nextId) this.nextId = id + 1;
    }
    // a missing enemy usually died: give its 'die' event a moment to arrive so the body can ragdoll
    const tn = performance.now();
    for (const [id, e] of this.ents) if (seen.has(id)) e.goneT = 0; else if (tn - (e.goneT ||= tn) > 600) { if (e.obj) { this.scene.remove(e.obj); e.obj.userData.dispose?.(); } this.ents.delete(id); }
  }

  update(dt, extraState = {}) {
    const net = this.net, now = performance.now();
    net.state = { ...net.state, st: this.stage, j: this.joinClock, p: [r2(this.me.x), r2(this.me.y), r2(this.me.z)], r: r2(this.me.r), hp: this.me.hp, ...extraState };

    // back from an outage: rejoin as the newest player, so the world that kept running wins over my stale copy
    if (net.connected && this.wasOff) { this.joinT = now; this.joinClock = Date.now(); }
    this.wasOff = !net.connected;
    const host = this.isHost;
    if (host && !this.wasHost) {
      for (const [id, e] of this.ents) if (e.goneT) { if (e.obj) { this.scene.remove(e.obj); e.obj.userData.dispose?.(); } this.ents.delete(id); }
      // took over from another host: snapshots carry no AI state, so rebuild it before simulating
      for (const e of this.ents.values()) {
        if (!Number.isFinite(e.x) && Number.isFinite(e.tx)) { e.x = e.tx; e.z = e.tz; }
        this.o.adopt?.(e);
      }
      if (this.gotSnap) this.ver += 1e6;
    }
    this.wasHost = host;
    if (host) {
      this.o.hostTick?.(dt);
      for (const e of this.ents.values()) if (!Number.isFinite(e.x) || !Number.isFinite(e.z)) { e.x = Number.isFinite(e.tx) ? e.tx : 0; e.z = Number.isFinite(e.tz) ? e.tz : 0; }
      if (now - this.snapT > 110) {
        this.snapT = now;
        const e = [];
        for (const en of this.ents.values()) e.push([en.id, en.k, r2(en.x), r2(en.z), r2(en.r), Math.round(en.hp), en.mhp, en.st]);
        if (net.connected) this.ver++;
        net.publishHost(this.stage, { s: this.stage, sh: this.shared, e, v: this.ver });
      }
    }
    // Enemy visuals
    const k = Math.min(1, dt * 10);
    for (const e of this.ents.values()) {
      if (!e.obj) { e.obj = this.o.makeEnemy(e); this.scene.add(e.obj); }
      if (host) { e.tx = e.x; e.tz = e.z; e.tr = e.r; } // so handing host away starts from here, not a stale target
      else {
        e.moving = Math.hypot(e.tx - e.x, e.tz - e.z) > 0.05;
        e.x = lerp(e.x, e.tx, k); e.z = lerp(e.z, e.tz, k); e.r = angLerp(e.r, e.tr, k);
      }
      e.obj.position.x = e.x; e.obj.position.z = e.z; e.obj.rotation.y = e.r;
      if (e.flash > 0) e.flash -= dt;
      this.o.animEnemy?.(e, dt);
    }
    // Remote players
    const seen = new Set();
    for (const p of net.peersIn(this.stage)) {
      if (!p.p) continue;
      seen.add(p.f);
      let a = this.avatars.get(p.f);
      if (!a) { a = { obj: this.o.makeAvatar(p), x: p.p[0], y: p.p[1], z: p.p[2], r: p.r || 0 }; this.avatars.set(p.f, a); this.scene.add(a.obj); }
      const moving = Math.hypot(p.p[0] - a.x, p.p[2] - a.z) > 0.04;
      a.x = lerp(a.x, p.p[0], k); a.y = lerp(a.y, p.p[1], k); a.z = lerp(a.z, p.p[2], k); a.r = angLerp(a.r, p.r || 0, k);
      a.obj.position.set(a.x, a.y, a.z); a.obj.rotation.y = a.r;
      a.obj.visible = !(p.hp <= 0);
      this.o.animAvatar?.(a, p, dt, moving);
    }
    for (const [id, a] of this.avatars) if (!seen.has(id)) { this.scene.remove(a.obj); this.avatars.delete(id); }
  }

  dispose() {
    for (const off of this.offs) off();
    this.net.hostHandler = null;
  }
}
const r2 = (v) => Math.round(v * 100) / 100;
