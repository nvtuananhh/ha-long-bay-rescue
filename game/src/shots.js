// The screenshot scenes behind ?shot=cover|collapse|build|rescue. Each one plays the
// real rules forward from a fresh world for a fixed number of steps — the builds use
// the same buildBeam/buildRope calls a player makes, the cart is driven by the same
// steering the keys give — so the frame is what a real game looks like, and the same
// seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_PAUSED, SCREEN_PLAY } from './render.js';

/** The truss bridge for mission 1: deck, lower chord, diagonals, suspension ropes. */
function buildTrussBridge(world) {
  const b = (x1, y1, x2, y2) => world.buildBeam(x1, y1, x2, y2, true);
  b(420, 560, 560, 560);
  b(560, 560, 700, 560);
  b(700, 560, 770, 560);
  b(420, 560, 490, 610);
  b(490, 610, 560, 560);
  b(560, 560, 630, 610);
  b(630, 610, 700, 560);
  b(490, 610, 630, 610);
  world.buildRope(420, 470, 560, 560, true);
  world.buildRope(770, 470, 700, 560, true);
}

/** A weak bridge: deck only, no truss, no ropes — it will not hold a loaded cart. */
function buildWeakBridge(world) {
  const b = (x1, y1, x2, y2) => world.buildBeam(x1, y1, x2, y2, true);
  b(420, 560, 560, 560);
  b(560, 560, 700, 560);
  b(700, 560, 770, 560);
}

function cartX(world) {
  const c = world.cartCentre();
  return c ? c.x : -1;
}

function stepFor(world, seconds, drive) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) world.step(STEP, drive);
}

export function stageShot(name, world) {
  if (name === 'collapse') return stageCollapse(world);
  if (name === 'build') return stageBuild(world);
  if (name === 'rescue') return stageRescue(world);
  return stageCover(world);
}

/** Cover: the truss bridge stands, the cart is mid-span heading home with two
 * fishermen aboard, four more wait on the far pier. */
function stageCover(world) {
  world.reset(1);
  buildTrussBridge(world);
  world.state.running = true;
  stepFor(world, 1.5, 0);
  // Drive out across the bridge to the far pier.
  for (let i = 0; i < 60 * 14; i += 1) {
    world.step(STEP, cartX(world) < 1000 ? 1 : 0);
    if (world.state.cart.seats.length >= 2 && cartX(world) > 990) break;
  }
  // Head home; freeze the frame mid-span with two aboard.
  for (let i = 0; i < 60 * 14; i += 1) {
    world.step(STEP, -1);
    if (cartX(world) < 640) break;
  }
  stepFor(world, 0.4, 0);
  world.state.running = true;
  return { screen: SCREEN_PLAY, best: world.state.score, ghost: null };
}

/** Collapse: the weak deck takes the cart plus four crates, sags, snaps, and the
 * cart drops into the bay while a fisherman watches from the far pier. */
function stageCollapse(world) {
  world.reset(1);
  buildWeakBridge(world);
  world.state.running = true;
  stepFor(world, 1, 0);
  // Overload the deck: four heavy crates parked mid-span.
  world.placeAt('crate', 520, 520, true);
  world.placeAt('crate', 580, 520, true);
  world.placeAt('crate', 640, 520, true);
  world.placeAt('crate', 700, 520, true);
  stepFor(world, 1.5, 0);
  const sticksBefore = world.physics.sticks.length;
  let snapped = false;
  for (let i = 0; i < 60 * 12; i += 1) {
    world.step(STEP, cartX(world) < 620 ? 1 : 0);
    if (world.physics.sticks.length < sticksBefore) snapped = true;
    const c = world.cartCentre();
    if (snapped && c && c.y > 570) break;
  }
  stepFor(world, 0.25, 0);
  world.state.running = true;
  return { screen: SCREEN_PLAY, best: 0, ghost: null };
}

/** Build: paused in build mode, half a bridge up, the ghost beam preview stretching
 * from the last joint toward the far pier, toolbar showing the Beam tool selected. */
function stageBuild(world) {
  world.reset(1);
  const b = (x1, y1, x2, y2) => world.buildBeam(x1, y1, x2, y2, true);
  b(420, 560, 560, 560);
  b(560, 560, 630, 610);
  b(420, 560, 490, 610);
  b(490, 610, 560, 560);
  world.buildRope(420, 470, 560, 560, true);
  world.state.running = false;
  world.state.tool = 'beam';
  stepFor(world, 0.5, 0);
  return {
    screen: SCREEN_PAUSED,
    best: 0,
    ghost: { tool: 'beam', x1: 560, y1: 560, x2: 700, y2: 560, ok: true },
  };
}

/** Rescue: two full cart trips bring all six fishermen home — the win banner,
 * confetti, and the 6/6 counter, exactly as a player earns them. */
function stageRescue(world) {
  world.reset(1);
  buildTrussBridge(world);
  world.state.running = true;
  stepFor(world, 1.5, 0);
  for (let trip = 0; trip < 2; trip += 1) {
    // Out to the far pier until the seats fill.
    for (let i = 0; i < 60 * 16; i += 1) {
      world.step(STEP, 1);
      if (world.state.cart.seats.length >= 4 || cartX(world) > 1210) break;
    }
    stepFor(world, 0.6, 0);
    // Home to the safe zone; the passengers are rescued on arrival.
    for (let i = 0; i < 60 * 16; i += 1) {
      world.step(STEP, -1);
      if (cartX(world) < 200) break;
    }
    stepFor(world, 0.8, 0);
    if (world.state.won) break;
  }
  stepFor(world, 0.7, 0);
  return { screen: SCREEN_PLAY, best: world.state.score, ghost: null };
}
