// KART SAWAH — input.js
// Keyboard (panah/WASD + Spasi drift + E/Shift pakai item) dan mouse
// (klik tombol start, klik slot item) — game harus bisa tamat dengan keduanya.

export function createInput() {
  return {
    keys: new Set(),
    // Status tombol yang dihitung tiap frame dari keys.
    get throttle() {
      const up = this.keys.has('ArrowUp') || this.keys.has('KeyW');
      const down = this.keys.has('ArrowDown') || this.keys.has('KeyS');
      return up ? 1 : down ? -1 : 0;
    },
    get steer() {
      const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
      const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
      return (left ? -1 : 0) + (right ? 1 : 0);
    },
    get drift() {
      return this.keys.has('Space');
    },
    useItemPressed: false,
    startPressed: false,
    mouse: { x: 0, y: 0, clicked: false },
  };
}

// Pasang listener keyboard + mouse di window/canvas.
export function attachInput(input, canvas, callbacks) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    input.keys.add(e.code);
    if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      input.useItemPressed = true;
      if (callbacks.onUseItem) callbacks.onUseItem();
    }
    if (e.code === 'Enter') {
      input.startPressed = true;
      if (callbacks.onStart) callbacks.onStart();
    }
    if (e.code === 'KeyR') {
      if (callbacks.onReset) callbacks.onReset();
    }
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
    input.mouse.clicked = true;
    if (callbacks.onPointer) callbacks.onPointer(input.mouse.x, input.mouse.y);
  });
  // Lepas semua tombol kalau window kehilangan fokus (kart tidak nyangkut gas).
  window.addEventListener('blur', () => input.keys.clear());
}

// Input pemain untuk satu langkah fisika, dari state keyboard saat ini.
export function playerInputFromKeys(input) {
  return {
    throttle: input.throttle,
    steer: input.steer,
    drift: input.drift,
  };
}
