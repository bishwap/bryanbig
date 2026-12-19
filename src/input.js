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
        const left = t.clientX < innerWidth * 0.42 && !this.stickId;
        if (left) {
          this.stickId = t.identifier + 1; this.stickO = { x: t.clientX, y: t.clientY };
          stickEl.style.display = 'block'; stickEl.style.left = t.clientX + 'px'; stickEl.style.top = t.clientY + 'px';
        } else this.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      e.preventDefault();
    };
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (this.stickId === t.identifier + 1) {
          let dx = (t.clientX - this.stickO.x) / 46, dy = (t.clientY - this.stickO.y) / 46;
          const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          this.stick.x = dx; this.stick.y = -dy;
          stickEl.firstChild.style.transform = `translate(${dx * 34}px,${dy * 34}px)`;
        } else {
          const p = this.touches.get(t.identifier);
          if (p) { this.lookX += (t.clientX - p.x) * 2.2; this.lookY += (t.clientY - p.y) * 2.2; p.x = t.clientX; p.y = t.clientY; }
        }
      }
      e.preventDefault();
    };
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (this.stickId === t.identifier + 1) {
          this.stickId = 0; this.stick.x = this.stick.y = 0; stickEl.style.display = 'none';
          stickEl.firstChild.style.transform = '';
        }
        this.touches.delete(t.identifier);
      }
    };
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
    this._tmove = move; this._tend = end;
  }

  // Stage declares its buttons: [{id,label,cls}] — rendered as touch buttons on phones.
  setButtons(list) {
    this.touchRoot.innerHTML = '';
    this.btnHeld.clear();
    if (!isTouch) return;
    for (const b of list) {
      const el = document.createElement('button');
      el.className = 'tbtn ' + (b.cls || ''); el.innerHTML = b.label; el.dataset.id = b.id;
      el.addEventListener('touchstart', (e) => {
        this.btnHeld.add(b.id); this.pressed.add('btn:' + b.id); el.classList.add('on');
        for (const t of e.changedTouches) this.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
        e.preventDefault();
      }, { passive: false });
      el.addEventListener('touchmove', this._tmove, { passive: false });
      const up = (e) => { this.btnHeld.delete(b.id); el.classList.remove('on'); this._tend(e); };
      el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
      this.touchRoot.appendChild(el);
    }
  }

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
