export const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

const KEYMAP = {
  fire: ['Mouse0'], act: ['KeyE'], a1: ['Digit1', 'Mouse0'], a2: ['Digit2', 'KeyQ'], a3: ['Digit3', 'KeyR'], a4: ['Digit4', 'KeyF'], a5: ['Digit5', 'KeyC'], up1: ['Digit7'], up2: ['Digit8'], up3: ['Digit9'],
  jump: ['Space'], reload: ['KeyR'], buy: ['KeyB'], mount: ['KeyM'], nade: ['KeyG'], scope: ['Mouse2'], w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'], w4: ['Digit4'], w5: ['Digit5'], dodge: ['Space'], potion: ['KeyX'], need: ['KeyN'], greed: ['KeyG'], drift: ['Space', 'ShiftLeft'], item: ['KeyE', 'Mouse0'], brake: ['KeyS', 'ArrowDown'],
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.btnHeld = new Set();
    this.lookX = 0; this.lookY = 0;
    this.mouseX = innerWidth / 2; this.mouseY = innerHeight / 2;
    this.stick = { x: 0, y: 0 };
    this.wantLock = false;
    this.touchRoot = document.getElementById('touch');

    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.btnHeld.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      if (this.wantLock && document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      this.keys.add('Mouse' + e.button); this.pressed.add('Mouse' + e.button);
    });
    addEventListener('mouseup', (e) => this.keys.delete('Mouse' + e.button));
    addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX; this.mouseY = e.clientY;
      if (document.pointerLockElement === canvas) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Touch: left half = move stick, right half = look drag.
    this.touches = new Map();
    const stickEl = document.createElement('div'); stickEl.className = 'stick'; stickEl.innerHTML = '<i></i>';
    document.body.appendChild(stickEl); this.stickEl = stickEl;
    const start = (e) => {
      for (const t of e.changedTouches) {
        const left = t.clientX < innerWidth * 0.45 && !this.stickId;
        if (left) {
          this.stickId = t.identifier + 1; this.stickO = { x: t.clientX, y: t.clientY };
          stickEl.classList.add('on'); stickEl.style.left = t.clientX + 'px'; stickEl.style.top = t.clientY + 'px'; stickEl.style.bottom = 'auto';
        } else this.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      e.preventDefault();
    };
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (this.stickId === t.identifier + 1) {
          const R = 50, o = this.stickO;
          let dx = (t.clientX - o.x) / R, dy = (t.clientY - o.y) / R;
          const l = Math.hypot(dx, dy);
          if (l > 1) { // base follows the thumb so you never run out of travel
            o.x += dx / l * (l - 1) * R; o.y += dy / l * (l - 1) * R; dx /= l; dy /= l;
            stickEl.style.left = o.x + 'px'; stickEl.style.top = o.y + 'px';
          }
          const dz = 0.12, m = Math.min(1, l), k = m < dz ? 0 : (m - dz) / (1 - dz) / (m || 1);
          this.stick.x = dx * k; this.stick.y = -dy * k;
          stickEl.firstChild.style.transform = `translate(${dx * 38}px,${dy * 38}px)`;
        } else {
          const p = this.touches.get(t.identifier);
          if (p) { const ax = t.clientX - p.x, ay = t.clientY - p.y, g = 1.5 + Math.min(1.6, Math.hypot(ax, ay) * 0.07); this.lookX += ax * g; this.lookY += ay * g; p.x = t.clientX; p.y = t.clientY; }
        }
      }
      e.preventDefault();
    };
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (this.stickId === t.identifier + 1) {
          this.stickId = 0; this.stick.x = this.stick.y = 0; stickEl.classList.remove('on');
          stickEl.style.left = stickEl.style.top = stickEl.style.bottom = ''; stickEl.firstChild.style.transform = '';
        }
        this.touches.delete(t.identifier);
      }
    };
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
    this._tmove = move; this._tend = end;
    addEventListener('resize', () => this.layoutButtons());
  }

  // Stage declares its buttons: [{id,label,cls}] — rendered as touch buttons on phones.
  setButtons(list) {
    this.touchRoot.innerHTML = '';
    this.btnHeld.clear();
    if (!isTouch) return;
    for (const b of list) {
      const el = document.createElement('button');
      const main = /\bbig\b/.test(b.cls || '');
      el.className = 'tbtn ' + (main ? 'big ' : '') + (b.tone || ''); el.innerHTML = b.label + (b.sub ? `<small>${b.sub}</small>` : ''); el.dataset.id = b.id;
      el.addEventListener('touchstart', (e) => {
        this.btnHeld.add(b.id); this.pressed.add('btn:' + b.id); el.classList.add('on'); navigator.vibrate?.(8);
        for (const t of e.changedTouches) this.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
        e.preventDefault();
      }, { passive: false });
      el.addEventListener('touchmove', this._tmove, { passive: false });
      const up = (e) => { this.btnHeld.delete(b.id); el.classList.remove('on'); this._tend(e); };
      el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
      this.touchRoot.appendChild(el);
    }
    this.layoutButtons();
  }

  // Thumb arc: the main button sits in the corner; the buttons currently shown pack into two rings around it, no gaps.
  layoutButtons() {
    // on narrow portrait screens the outer ring starts higher so it stays clear of the move stick
    const RING = [[104, 60, [0, 45, 90]], [182, 56, innerWidth < 480 ? [30, 50, 70, 90] : [0, 30, 60, 90]]];
    let n = 0;
    for (const el of this.touchRoot.children) {
      if (el.style.display === 'none') continue;
      let cx = 64, cy = 68, size = 92;
      if (!el.classList.contains('big')) {
        const ring = RING[n < 3 ? 0 : 1], a = ring[2][(n < 3 ? n : n - 3) % ring[2].length] * Math.PI / 180; n++;
        cx += Math.cos(a) * ring[0]; cy += Math.sin(a) * ring[0]; size = ring[1];
      }
      Object.assign(el.style, { width: size + 'px', height: size + 'px', right: `calc(${Math.round(cx - size / 2)}px + env(safe-area-inset-right))`, bottom: `calc(${Math.round(cy - size / 2)}px + env(safe-area-inset-bottom))` });
    }
  }

  // Hide touch buttons while a menu is open; `keep` lists ids that stay.
  showButtons(on, keep = []) { for (const el of this.touchRoot.children) el.style.visibility = on || keep.includes(el.dataset.id) ? '' : 'hidden'; }
  // Show only the buttons a stage currently needs (independent of showButtons).
  onlyButtons(ids) { for (const el of this.touchRoot.children) { const on = ids.includes(el.dataset.id); if (!on && el.classList.contains('on')) { el.classList.remove('on'); this.btnHeld.delete(el.dataset.id); } el.style.display = on ? '' : 'none'; } this.layoutButtons(); }
  lock(on) {
    this.wantLock = on && !isTouch;
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }
  get locked() { return isTouch || document.pointerLockElement === this.canvas; }

  down(id) {
    if (this.btnHeld.has(id)) return true;
    for (const k of KEYMAP[id] || []) {
      if (k.startsWith('Mouse') && this.wantLock && !this.locked) continue;
      if (this.keys.has(k)) return true;
    }
    return false;
  }
  hit(id) {
    if (this.pressed.has('btn:' + id)) return true;
    for (const k of KEYMAP[id] || []) if (this.pressed.has(k)) return true;
    return false;
  }
  get move() {
    let x = this.stick.x, y = this.stick.y;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  takeLook() { const r = { x: this.lookX, y: this.lookY }; this.lookX = this.lookY = 0; return r; }
  endFrame() { this.pressed.clear(); this.lookX = this.lookY = 0; }
}
