// Keyboard + mouse input. Arrows/WASD drive, mouse clicks the title-screen
// buttons and picks a car colour. Exposes a single polled state.
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    up: false, down: false, left: false, right: false,
    mouseX: 0, mouseY: 0, clicked: false, clickX: 0, clickY: 0,
    anyKey: false,
  };

  function update() {
    state.up = keys.has('ArrowUp') || keys.has('KeyW');
    state.down = keys.has('ArrowDown') || keys.has('KeyS');
    state.left = keys.has('ArrowLeft') || keys.has('KeyA');
    state.right = keys.has('ArrowRight') || keys.has('KeyD');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) state.anyKey = true;
    keys.add(e.code);
    update();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); update(); });
  window.addEventListener('blur', () => { keys.clear(); update(); });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    state.mouseX = p.x; state.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    state.mouseX = p.x; state.mouseY = p.y;
    state.clicked = true; state.clickX = p.x; state.clickY = p.y;
  });

  return {
    state,
    consumeClick() {
      if (!state.clicked) return null;
      state.clicked = false;
      return { x: state.clickX, y: state.clickY };
    },
    consumeAnyKey() {
      const v = state.anyKey;
      state.anyKey = false;
      return v;
    },
    pressed(code) { return keys.has(code); },
    // One-shot edge trigger for keys like P (pause), M (mute), R (restart).
    consumeCode(code) {
      if (!keys.has(code)) return false;
      keys.delete(code);
      update();
      return true;
    },
  };
}

// Control vector from the current input state.
export function driveControl(input) {
  const s = input.state;
  return {
    throttle: s.up ? 1 : 0,
    brake: s.down ? 1 : 0,
    steer: (s.left ? -1 : 0) + (s.right ? 1 : 0),
  };
}
