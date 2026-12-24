// Lantern Vale — keyboard and mouse. Movement keys feed the simulation;
// action keys and clicks are reported as events to main.js.

export function createInput(canvas, handlers) {
  const keys = new Set();
  const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  window.addEventListener('keydown', (e) => {
    if (moveKeys.includes(e.code) || e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    handlers.onKey(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    handlers.onClick(e.clientX - rect.left, e.clientY - rect.top);
  });
  return {
    axis() {
      let mx = 0, my = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
      return { mx, my, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') };
    },
  };
}
