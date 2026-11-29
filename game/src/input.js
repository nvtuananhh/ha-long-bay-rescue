// Keyboard and pointer input. The pointer works in logical field coordinates; a drag
// with Beam or Rope shows a ghost preview and commits on release, a click places a
// part, Grab drags a loose particle, and the toolbar buttons are clickable too.
// One-shot presses (run/pause, grab, reset, help) are queued as flags and taken once
// by the loop, so a press between two frames is never lost or counted twice.
import { FIELD, TOOLS } from './config.js';

export const ACTION_RUN = 1;
export const ACTION_RESET = 2;
export const ACTION_HELP = 4;
export const ACTION_GRAB_HOOK = 8;
export const ACTION_MISSION_0 = 16;
export const ACTION_MISSION_1 = 32;
export const ACTION_MISSION_2 = 64;
export const ACTION_MISSION_3 = 128;

const TOOL_KEYS = new Map(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));
const TOOLBAR_H = 66;

export function createInput(canvas, world) {
  let actions = 0;
  let left = false;
  let right = false;
  let reelUp = false;
  let reelDown = false;
  const mouse = { x: 0, y: 0, down: false, inside: false };
  let drag = null; // {tool, x1, y1} while a build drag is in progress.
  let grabbed = null;
  let ghost = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  function toolbarToolAt(x, y) {
    if (y < FIELD.height - TOOLBAR_H) return null;
    const buttonW = 92;
    const totalW = TOOLS.length * buttonW + 118 + 16;
    let bx = (FIELD.width - totalW) / 2;
    for (const t of TOOLS) {
      if (x >= bx && x < bx + buttonW) return t.id;
      bx += buttonW;
    }
    return null;
  }

  function runButtonAt(x, y) {
    if (y < FIELD.height - TOOLBAR_H) return false;
    const buttonW = 92;
    const totalW = TOOLS.length * buttonW + 118 + 16;
    const runX = (FIELD.width - totalW) / 2 + TOOLS.length * buttonW + 8;
    return x >= runX && x < runX + 118;
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (code === 'ArrowLeft' || code === 'KeyA') left = true;
    else if (code === 'ArrowRight' || code === 'KeyD') right = true;
    else if (code === 'ArrowUp' || code === 'KeyW') reelUp = true;
    else if (code === 'ArrowDown' || code === 'KeyS') reelDown = true;
    else if (code === 'Space') {
      if (!event.repeat) actions |= ACTION_RUN;
      event.preventDefault();
    } else if (code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_RESET;
    } else if (code === 'KeyH') {
      if (!event.repeat) actions |= ACTION_HELP;
    } else if (code === 'KeyE') {
      if (!event.repeat) actions |= ACTION_GRAB_HOOK;
    } else if (code === 'Digit0') actions |= ACTION_MISSION_0;
    else if (code === 'Digit1' && !event.repeat) actions |= ACTION_MISSION_1;
    else if (code === 'Digit2' && !event.repeat) actions |= ACTION_MISSION_2;
    else if (code === 'Digit3' && !event.repeat) actions |= ACTION_MISSION_3;
    else if (code.startsWith('Digit') || code.startsWith('Key')) {
      const key = event.key.toLowerCase();
      if (TOOL_KEYS.has(key)) world.state.tool = TOOL_KEYS.get(key);
      else return;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const code = event.code;
    if (code === 'ArrowLeft' || code === 'KeyA') left = false;
    else if (code === 'ArrowRight' || code === 'KeyD') right = false;
    else if (code === 'ArrowUp' || code === 'KeyW') reelUp = false;
    else if (code === 'ArrowDown' || code === 'KeyS') reelDown = false;
  });
  window.addEventListener('blur', () => {
    left = false; right = false; reelUp = false; reelDown = false;
    drag = null; grabbed = null; ghost = null; mouse.down = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.inside = true;
    const tool = toolbarToolAt(p.x, p.y);
    if (tool) { world.state.tool = tool; return; }
    if (runButtonAt(p.x, p.y)) { actions |= ACTION_RUN; return; }
    const current = world.state.tool;
    if (current === 'beam' || current === 'rope') {
      drag = { tool: current, x1: p.x, y1: p.y };
      ghost = { tool: current, x1: p.x, y1: p.y, x2: p.x, y2: p.y, ok: true };
    } else if (current === 'grab') {
      grabbed = world.grabAt(p.x, p.y);
    } else {
      const result = world.placeAt(current, p.x, p.y);
      if (result === 'no-budget') world.say('Out of budget for that part — erase something or reset (R).');
      if (result === 'no-snap') world.say('Nothing to pin there — click a joint or a beam end.');
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    mouse.x = p.x; mouse.y = p.y; mouse.inside = true;
    if (drag) {
      ghost = { tool: drag.tool, x1: drag.x1, y1: drag.y1, x2: p.x, y2: p.y, ok: true };
    } else if (grabbed) {
      world.moveGrabbed(grabbed, p.x, p.y);
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event);
    mouse.down = false;
    if (drag) {
      const len = Math.hypot(p.x - drag.x1, p.y - drag.y1);
      if (len >= 18) {
        const result = drag.tool === 'beam'
          ? world.buildBeam(drag.x1, drag.y1, p.x, p.y)
          : world.buildRope(drag.x1, drag.y1, p.x, p.y);
        if (result === 'too-long') world.say('Too long — a beam spans at most 230px. Add a joint in the middle.');
        else if (result === 'no-budget') world.say('Out of budget for that part — erase something or reset (R).');
        else if (result === 'too-short') world.say('Too short to build — drag a longer span.');
      }
      drag = null;
      ghost = null;
    }
    grabbed = null;
  });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; });

  return {
    mouse,
    get ghost() { return ghost; },
    /** -1 for left, 1 for right, 0 for neither or both. */
    driveDirection() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** -1 to reel the crane cable in, 1 to let it out, 0 to hold. */
    reelDirection() {
      return (reelDown ? 1 : 0) - (reelUp ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
