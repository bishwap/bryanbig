import mqtt from 'mqtt';

const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const PREFIX = 'bucksquest-v1';

// Tiny relay-based multiplayer: every client publishes its own state ~10Hz,
// events are broadcast to the room, and one "host" per stage publishes the world snapshot.
export class Net {
  // a tab that just came back keeps yielding host for a moment, so it resumes from fresh snapshots
  get bg() { return document.hidden || performance.now() - this.visT < 900; }
  constructor() {
    this.visT = -1e9;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.visT = performance.now(); });
    this.id = Math.random().toString(36).slice(2, 8);
    this.peers = new Map();
    this.handlers = new Map();
    this.hostHandler = null;
    this.connected = false;
    this.state = {};
    this.brokerIdx = 0;
  }

  join(room) {
    this.room = room.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'BBBD';
    this.base = `${PREFIX}/${this.room}`;
    this._connect();
    clearInterval(this._tick);
    this._tick = setInterval(() => this._publishState(), 90);
  }

  _connect() {
    const url = BROKERS[this.brokerIdx % BROKERS.length];
    let ok = false;
    const c = mqtt.connect(url, { connectTimeout: 6000, reconnectPeriod: 2500, clean: true });
    this.client = c;
    c.on('connect', () => {
      if (ok || this.dropped) this.visT = performance.now() + 900; // back from an outage: yield host until fresh snapshots arrive
      ok = true;
      this.connected = true;
      c.subscribe(`${this.base}/#`);
    });
    c.on('close', () => { if (this.connected) this.dropped = true; this.connected = false; });
    c.on('error', () => {
      if (!ok) { c.end(true); this.brokerIdx++; setTimeout(() => this._connect(), 500); }
    });
    c.on('message', (topic, payload) => {
      let m;
      try { m = JSON.parse(payload.toString()); } catch { return; }
      if (!m || m.f === this.id) return;
      const kind = topic.slice(this.base.length + 1).split('/')[0];
      if (kind === 's') {
        m.t = performance.now();
        this.peers.set(m.f, m);
      } else if (kind === 'e') {
        this._dispatch(m);
      } else if (kind === 'h') {
        this.hostHandler?.(m);
      }
    });
  }

  _publishState() {
    const now = performance.now();
    for (const [id, p] of this.peers) if (now - p.t > 4000) this.peers.delete(id);
    if (!this.connected) return;
    this.client.publish(`${this.base}/s/${this.id}`, JSON.stringify({ f: this.id, ...this.state, bg: this.bg ? 1 : 0 }));
  }

  _dispatch(m) {
    const hs = this.handlers.get(m.t_);
    if (hs) for (const h of [...hs]) h(m);
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type).delete(fn);
  }

  // Broadcast an event; it is also delivered locally so all clients share one code path.
  emit(type, data = {}) {
    const m = { ...data, t_: type, f: this.id };
    if (this.connected) this.client.publish(`${this.base}/e`, JSON.stringify(m));
    this._dispatch(m);
  }

  publishHost(stage, snap) {
    if (this.connected) this.client.publish(`${this.base}/h/${stage}`, JSON.stringify({ f: this.id, ...snap }));
  }

  peersIn(stage) {
    const out = [];
    const now = performance.now();
    for (const p of this.peers.values()) if (p.st === stage && now - p.t < 3500) out.push(p);
    return out;
  }
}
