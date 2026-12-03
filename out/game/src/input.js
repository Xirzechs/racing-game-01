// input.js — keyboard (arrows / WASD, R restart, P pause, M mute, Enter)
// plus mouse clicks on the canvas, with edge-triggered presses the game
// drains once per frame.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false };
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
    });
  }

  get drive() {
    const k = this.keys;
    return {
      up: k.has('ArrowUp') || k.has('KeyW'),
      down: k.has('ArrowDown') || k.has('KeyS'),
      steer: (k.has('ArrowLeft') || k.has('KeyA') ? -1 : 0) +
        (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0),
    };
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  drain() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
