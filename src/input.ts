/** Keyboard, mouse and touch input. Movement is a 2D vector in camera space (x right, y forward). */
export class Input {
  move = { x: 0, y: 0 };
  sprint = false;
  /** Accumulated camera orbit deltas in pixels since last read. */
  look = { x: 0, y: 0 };
  zoom = 0;
  interactPressed = false;
  interactHeld = false;
  infoPressed = false;
  /** Space or the touch Jump button, since the last frame. */
  jumpPressed = false;
  jumpHeld = false;
  enabled = true;
  readonly touch = matchMedia('(pointer: coarse)').matches;

  private keys = new Set<string>();
  private joy = { id: -1, cx: 0, cy: 0, x: 0, y: 0 };
  private lookPointer = -1;
  private last = { x: 0, y: 0 };
  /** Set by the app while a prayer wheel is being dragged, so drags don't orbit the camera. */
  dragCapture: ((dx: number, dy: number) => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, joystickEl: HTMLElement, private knobEl: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled || isTyping(e)) return;
      const onControl = (e.target as HTMLElement | null)?.closest?.('button, a, summary');
      if (e.code === 'KeyE' || (e.code === 'Enter' && !onControl)) {
        if (!e.repeat) this.interactPressed = true;
        this.interactHeld = true;
      }
      if (e.code === 'KeyI' && !e.repeat) this.infoPressed = true;
      if (e.code === 'Space' && !onControl) {
        if (!e.repeat) this.jumpPressed = true;
        this.jumpHeld = true;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE' || e.code === 'Enter') this.interactHeld = false;
      if (e.code === 'Space') this.jumpHeld = false;
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.interactHeld = false;
      this.jumpHeld = false;
    });

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    addEventListener('pointermove', (e) => this.onMove(e));
    addEventListener('pointerup', (e) => this.onUp(e));
    addEventListener('pointercancel', (e) => this.onUp(e));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom += Math.sign(e.deltaY);
      },
      { passive: false },
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    joystickEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joystickEl.setPointerCapture(e.pointerId);
      const r = joystickEl.getBoundingClientRect();
      this.joy = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, x: 0, y: 0 };
      this.updateJoy(e);
    });
    joystickEl.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joy.id) this.updateJoy(e);
    });
    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joy.id) return;
      this.joy = { id: -1, cx: 0, cy: 0, x: 0, y: 0 };
      knobEl.style.transform = 'translate(-50%, -50%)';
    };
    joystickEl.addEventListener('pointerup', endJoy);
    joystickEl.addEventListener('pointercancel', endJoy);
  }

  /** Called by the app on pointerdown; return true to claim the pointer (e.g. wheel drag). */
  pointerDownHook: ((e: PointerEvent) => boolean) | null = null;
  pointerTapHook: ((e: PointerEvent) => void) | null = null;
  private downAt = { x: 0, y: 0, t: 0 };

  private onDown(e: PointerEvent) {
    if (!this.enabled) return;
    this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    this.last = { x: e.clientX, y: e.clientY };
    if (this.pointerDownHook?.(e)) {
      this.lookPointer = e.pointerId;
      return;
    }
    if (this.lookPointer === -1) {
      this.lookPointer = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
    }
  }

  private onMove(e: PointerEvent) {
    if (e.pointerId !== this.lookPointer) return;
    const dx = e.clientX - this.last.x;
    const dy = e.clientY - this.last.y;
    this.last = { x: e.clientX, y: e.clientY };
    if (this.dragCapture) this.dragCapture(dx, dy);
    else {
      this.look.x += dx;
      this.look.y += dy;
    }
  }

  private onUp(e: PointerEvent) {
    if (e.pointerId !== this.lookPointer) return;
    this.lookPointer = -1;
    const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
    if (moved < 8 && performance.now() - this.downAt.t < 400) this.pointerTapHook?.(e);
    this.dragCapture = null;
  }

  private updateJoy(e: PointerEvent) {
    const max = 48;
    let dx = e.clientX - this.joy.cx;
    let dy = e.clientY - this.joy.cy;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    this.joy.x = dx / max;
    this.joy.y = -dy / max;
    this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  update() {
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (this.enabled) {
      if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      x += this.joy.x;
      y += this.joy.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.move = { x, y };
    const joyMag = Math.hypot(this.joy.x, this.joy.y);
    this.sprint = this.enabled && (k.has('ShiftLeft') || k.has('ShiftRight') || joyMag > 0.92);
  }

  consume() {
    this.interactPressed = false;
    this.infoPressed = false;
    this.jumpPressed = false;
    this.look.x = this.look.y = 0;
    this.zoom = 0;
  }

  /** For the on-screen interact button on touch devices. */
  pressInteract() {
    this.interactPressed = true;
    this.interactHeld = true;
  }
  releaseInteract() {
    this.interactHeld = false;
  }
  /** For the on-screen jump button on touch devices. */
  pressJump() {
    if (!this.enabled) return;
    this.jumpPressed = true;
    this.jumpHeld = true;
  }
  releaseJump() {
    this.jumpHeld = false;
  }

  releaseAll() {
    this.keys.clear();
    this.interactHeld = false;
    this.jumpHeld = false;
    this.joy = { id: -1, cx: 0, cy: 0, x: 0, y: 0 };
    this.knobEl.style.transform = 'translate(-50%, -50%)';
  }
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
