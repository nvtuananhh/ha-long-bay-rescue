// The game itself: missions, terrain, the build tools, the rescue cart, the crane,
// and the win/lose rules. It owns the physics instance and turns its events into
// sound cues and visual effects; render.js only paints what is here.
import {
  CLICK_RADIUS, FIELD, MAX_BEAM_LENGTH, MISSIONS, RESCUE_CART_SEATS,
  SNAP_RADIUS, STEP,
} from './config.js';
import { createPhysics } from './physics.js';

export const EVENT_RESCUED = 1;
export const EVENT_LOST = 2;
export const EVENT_WIN = 4;
export const EVENT_LOSE = 8;

/** Terrain anchor bolts: places a beam end can snap onto. */
function anchorPointsFor(terrainKind) {
  if (terrainKind === 'gap') {
    return [
      { x: 40, y: 560 }, { x: 200, y: 560 }, { x: 420, y: 560 },
      { x: 770, y: 560 }, { x: 960, y: 560 }, { x: 1240, y: 560 },
      { x: 420, y: 470 }, { x: 770, y: 470 },
    ];
  }
  if (terrainKind === 'crane') {
    return [
      { x: 40, y: 560 }, { x: 150, y: 560 }, { x: 290, y: 560 },
      { x: 960, y: 420 }, { x: 1080, y: 420 }, { x: 1240, y: 420 },
      { x: 1080, y: 300 },
    ];
  }
  if (terrainKind === 'islets') {
    return [
      { x: 40, y: 560 }, { x: 170, y: 560 }, { x: 290, y: 560 },
      { x: 360, y: 560 }, { x: 470, y: 560 }, { x: 570, y: 560 },
      { x: 690, y: 580 }, { x: 800, y: 580 }, { x: 910, y: 580 },
      { x: 1010, y: 560 }, { x: 1120, y: 560 }, { x: 1230, y: 560 },
    ];
  }
  return [
    { x: 40, y: 560 }, { x: 200, y: 560 }, { x: 420, y: 560 },
    { x: 860, y: 560 }, { x: 1080, y: 560 }, { x: 1240, y: 560 },
  ];
}

/** Deck and rock segments per terrain kind. Decks are walkable, rocks are round-ish. */
function terrainSegmentsFor(kind) {
  const deck = (x1, x2, y) => ([
    { x1, y1: y, x2, y2: y, friction: 0.15 },
    { x1, y1: y, x2: x1, y2: FIELD.groundY, friction: 0.2 },
    { x1: x2, y1: y, x2, y2: FIELD.groundY, friction: 0.2 },
  ]);
  if (kind === 'gap') {
    return [...deck(0, 430, 560), ...deck(760, 1280, 560)];
  }
  if (kind === 'crane') {
    return [...deck(0, 300, 560), ...deck(950, 1280, 420)];
  }
  if (kind === 'islets') {
    return [...deck(0, 300, 560), ...deck(350, 580, 560), ...deck(680, 920, 580), ...deck(1000, 1240, 560)];
  }
  return [...deck(0, 430, 560), ...deck(850, 1280, 560)];
}

export function createWorld(random) {
  const physics = createPhysics(random);
  const state = {
    missionId: 1,
    mission: MISSIONS[1],
    time: 0,
    timeLeft: 180,
    running: false,
    tool: 'beam',
    workers: [],
    crates: [],
    cart: null,
    crane: null,
    rafts: [],
    anchors: [],
    budgetUsed: { beam: 0, rope: 0, wheel: 0, raft: 0, balloon: 0 },
    rescued: 0,
    lost: 0,
    delivered: 0,
    score: 0,
    won: false,
    lostMission: false,
    message: '',
    messageUntil: 0,
    fx: [],
    drive: 0,
    reel: 0,
    hookGrab: false,
  };

  function say(text, seconds = 4) {
    state.message = text;
    state.messageUntil = state.time + seconds;
  }

  function reset(missionId) {
    const mission = MISSIONS[missionId] ?? MISSIONS[1];
    state.missionId = mission.id;
    state.mission = mission;
    state.time = 0;
    state.timeLeft = mission.timeLimit;
    state.running = false;
    state.workers = [];
    state.crates = [];
    state.cart = null;
    state.crane = null;
    state.rafts = [];
    state.anchors = [];
    state.budgetUsed = { beam: 0, rope: 0, wheel: 0, raft: 0, balloon: 0 };
    state.rescued = 0;
    state.lost = 0;
    state.delivered = 0;
    state.score = 0;
    state.won = false;
    state.lostMission = false;
    state.fx = [];
    physics.particles.length = 0;
    physics.sticks.length = 0;
    physics.ropes.length = 0;
    physics.terrain.length = 0;
    physics.setWaterY(mission.waterY);
    for (const seg of terrainSegmentsFor(mission.terrain)) physics.terrain.push(seg);
    for (const a of anchorPointsFor(mission.terrain)) {
      const p = physics.addParticle(a.x, a.y, { pinned: true, r: 5, mat: 'steel', kind: 'anchor' });
      state.anchors.push(p);
    }
    for (const w of mission.workers) {
      const p = physics.addWorker(w.x, w.y);
      state.workers.push({ p, status: 'waiting', wetTime: 0, aboard: false });
    }
    for (const c of mission.crates) {
      const crate = physics.addCrate(c.x, c.y);
      state.crates.push({ ...crate, status: 'waiting' });
    }
    if (mission.cart) buildRescueCart(mission.cart.x, mission.cart.y);
    if (mission.crane) buildCrane(mission.crane.x, mission.crane.y);
    if (mission.terrain === 'crane') {
      // The sinking barge: a rigid truss hull carrying the crates and fishermen.
      // Spawned just below the surface, near its loaded equilibrium, so it
      // settles instead of bobbing.
      const barge = physics.addBarge(710, 588, 360);
      state.rafts.push({ pts: barge, seats: [] });
    }
    say(mission.objective, 7);
  }

  /** The rescue cart: a chassis plank on two motor wheels, with seats for fishermen. */
  function buildRescueCart(x, y) {
    const left = physics.addWheel(x - 26, y + 8, 15);
    const right = physics.addWheel(x + 26, y + 8, 15);
    const topL = physics.addParticle(x - 26, y - 14, { r: 4, mat: 'steel', mass: 1, kind: 'cart' });
    const topR = physics.addParticle(x + 26, y - 14, { r: 4, mat: 'steel', mass: 1, kind: 'cart' });
    const mid = physics.addParticle(x, y - 14, { r: 4, mat: 'steel', mass: 1, kind: 'cart' });
    physics.addStick(left, topL, { kind: 'chassis', mat: 'steel', breakStrain: 0.5 });
    physics.addStick(right, topR, { kind: 'chassis', mat: 'steel', breakStrain: 0.5 });
    physics.addStick(topL, mid, { kind: 'chassis', mat: 'steel', breakStrain: 0.5 });
    physics.addStick(mid, topR, { kind: 'chassis', mat: 'steel', breakStrain: 0.5 });
    physics.addStick(left, right, { kind: 'chassis', mat: 'steel', breakStrain: 0.5 });
    state.cart = { left, right, topL, topR, mid, seats: [], flag: true };
  }

  /** The crane: a trolley that slides along the jib (A/D), a hook on a reelable rope
   * (W/S), and a grab action (E). The trolley is pinned in place each step and moved
   * by hand, so it never drifts under load. */
  function buildCrane(x, y) {
    const trolley = physics.addParticle(x, y, { pinned: true, r: 7, mat: 'steel', kind: 'crane' });
    const hook = physics.addParticle(x, y + 120, { r: 9, mat: 'steel', mass: 1.5, kind: 'hook' });
    const rope = physics.addRope(trolley, hook);
    state.crane = { trolley, hook, rope, grabbed: null, grabKind: null };
  }

  /** Slide the crane trolley along its jib, from above the barge to above the pier. */
  function moveTrolley(direction) {
    const crane = state.crane;
    if (!crane || direction === 0) return;
    const trolley = crane.trolley;
    trolley.x = Math.max(620, Math.min(1240, trolley.x + direction * 150 * STEP));
    trolley.px = trolley.x;
    trolley.py = trolley.y;
  }

  function cartCentre() {
    if (!state.cart) return null;
    const c = state.cart;
    return { x: (c.left.x + c.right.x) / 2, y: (c.topL.y + c.topR.y) / 2 };
  }

  function budgetLeft(kind) {
    const cap = state.mission.budget[kind] ?? 0;
    return cap - (state.budgetUsed[kind] ?? 0);
  }

  function findSnap(x, y) {
    let best = null;
    let bestD = SNAP_RADIUS;
    for (const p of physics.particles) {
      if (p.kind === 'worker' || p.kind === 'ball' || p.kind === 'hook') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function ensureJoint(x, y) {
    return findSnap(x, y) ?? physics.addParticle(x, y, { r: 4, mat: 'wood', mass: 1, kind: 'joint' });
  }

  /** Build a beam between two points. Returns 'ok', 'too-long', 'no-budget' or 'no-snap'. */
  function buildBeam(x1, y1, x2, y2, free = false) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > MAX_BEAM_LENGTH) return 'too-long';
    if (length < 18) return 'too-short';
    if (!free && budgetLeft('beam') <= 0) return 'no-budget';
    const a = ensureJoint(x1, y1);
    const b = ensureJoint(x2, y2);
    if (a === b) return 'no-snap';
    const stick = physics.addStick(a, b, { kind: 'beam', mat: 'wood', breakStrain: 0.09 });
    stick.owner = free ? 'script' : 'player';
    if (!free) state.budgetUsed.beam += 1;
    return 'ok';
  }

  function buildRope(x1, y1, x2, y2, free = false) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 18) return 'too-short';
    if (!free && budgetLeft('rope') <= 0) return 'no-budget';
    const a = ensureJoint(x1, y1);
    const b = ensureJoint(x2, y2);
    if (a === b) return 'no-snap';
    const rope = physics.addRope(a, b);
    rope.owner = free ? 'script' : 'player';
    if (!free) state.budgetUsed.rope += 1;
    return 'ok';
  }

  function placeAt(tool, x, y, free = false) {
    if (tool === 'wheel') {
      if (!free && budgetLeft('wheel') <= 0) return 'no-budget';
      physics.addWheel(x, y);
      if (!free) state.budgetUsed.wheel += 1;
      return 'ok';
    }
    if (tool === 'ball') { physics.addBall(x, y); return 'ok'; }
    if (tool === 'crate') {
      physics.addCrate(x, y);
      return 'ok';
    }
    if (tool === 'raft') {
      if (!free && budgetLeft('raft') <= 0) return 'no-budget';
      const pts = physics.addRaft(x, Math.max(y, physics.waterY - 6));
      state.rafts.push({ pts, seats: [] });
      if (!free) state.budgetUsed.raft += 1;
      return 'ok';
    }
    if (tool === 'balloon') {
      if (!free && budgetLeft('balloon') <= 0) return 'no-budget';
      const target = findSnap(x, y);
      const balloon = physics.addBalloon(x, y - 30);
      if (target) physics.addRope(balloon, target);
      if (!free) state.budgetUsed.balloon += 1;
      return 'ok';
    }
    if (tool === 'pin') {
      const p = findSnap(x, y);
      if (p && p.invMass > 0) { p.invMass = 0; p.px = p.x; p.py = p.y; return 'ok'; }
      return 'no-snap';
    }
    if (tool === 'tnt') {
      physics.explode(x, y, 130, 2600);
      return 'ok';
    }
    if (tool === 'erase') return eraseAt(x, y);
    return 'no-tool';
  }

  function eraseAt(x, y) {
    let best = null;
    let bestD = CLICK_RADIUS;
    for (const p of physics.particles) {
      if (p.kind === 'anchor' || p.kind === 'worker' || p.kind === 'cart' || p.kind === 'crane' || p.kind === 'hook') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best) return 'no-snap';
    // Refund the budget when a player-built beam joint goes away with its sticks.
    for (const s of [...physics.sticks]) {
      if ((s.a === best || s.b === best) && s.owner === 'player' && s.kind === 'beam') {
        state.budgetUsed.beam = Math.max(0, state.budgetUsed.beam - 1);
      }
    }
    for (const r of [...physics.ropes]) {
      if ((r.a === best || r.b === best) && r.owner === 'player') {
        state.budgetUsed.rope = Math.max(0, state.budgetUsed.rope - 1);
      }
    }
    physics.removeParticle(best);
    return 'ok';
  }

  /** Grab the nearest loose particle and drag it with the pointer. */
  function grabAt(x, y) {
    let best = null;
    let bestD = CLICK_RADIUS;
    for (const p of physics.particles) {
      if (p.invMass === 0 || p.kind === 'anchor') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function moveGrabbed(p, x, y) {
    if (!p) return;
    p.x = x; p.y = y; p.px = x; p.py = y;
  }

  function reelCrane(direction) {
    const crane = state.crane;
    if (!crane) return;
    crane.rope.maxLen = Math.max(40, Math.min(430, crane.rope.maxLen + direction * 90 * STEP));
  }

  function toggleHookGrab() {
    const crane = state.crane;
    if (!crane) return;
    if (crane.grabbed) {
      // Release: drop whatever the hook holds.
      for (let i = physics.sticks.length - 1; i >= 0; i -= 1) {
        if (physics.sticks[i].grabLink) physics.sticks.splice(i, 1);
      }
      crane.grabbed = null;
      crane.grabKind = null;
      return;
    }
    let best = null;
    let bestD = 30;
    for (const p of physics.particles) {
      if (p.kind !== 'worker' && p.kind !== 'crate') continue;
      const d = Math.hypot(p.x - crane.hook.x, p.y - crane.hook.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      // A grabbed fisherman leaves his raft or cart seat: the hook owns him now.
      for (const raft of state.rafts) {
        for (let i = raft.seats.length - 1; i >= 0; i -= 1) {
          if (raft.seats[i].w.p === best) raft.seats.splice(i, 1);
        }
      }
      if (state.cart) {
        for (let i = state.cart.seats.length - 1; i >= 0; i -= 1) {
          if (state.cart.seats[i].p === best) state.cart.seats.splice(i, 1);
        }
      }
      if (best.kind === 'worker') {
        for (const w of state.workers) {
          if (w.p === best) { w.status = 'waiting'; w.aboard = false; }
        }
      }
      const link = physics.addStick(crane.hook, best, { kind: 'grab', mat: 'steel', stiffness: 1, breakStrain: 0.6 });
      link.grabLink = true;
      crane.grabbed = best;
      crane.grabKind = best.kind;
    }
  }

  function rescueWorker(worker, how) {
    const rx = worker.p.x;
    worker.status = 'rescued';
    worker.p.x = -100;
    worker.p.y = -100;
    worker.p.px = -100;
    worker.p.py = -100;
    worker.p.invMass = 0;
    state.rescued += 1;
    state.score += 100;
    burstConfetti(rx > 0 ? rx : 200, 300);
    say(`Rescued! ${state.rescued} of ${state.workers.length} fishermen safe (${how}).`);
    return EVENT_RESCUED;
  }

  function loseWorker(worker) {
    worker.status = 'lost';
    worker.p.x = -100;
    worker.p.y = -100;
    worker.p.invMass = 0;
    state.lost += 1;
    say('A fisherman went under…', 3);
    return EVENT_LOST;
  }

  function burstConfetti(x, y) {
    const colours = ['#f2c94c', '#58d68d', '#4fc3f7', '#ff7a1a', '#e5534b'];
    for (let i = 0; i < 26; i += 1) {
      state.fx.push({
        kind: 'confetti', x, y,
        vx: (random() - 0.5) * 320, vy: -random() * 320 - 60,
        life: 1.6 + random(), maxLife: 2.2,
        colour: colours[Math.floor(random() * colours.length)],
        size: 4 + random() * 5,
      });
    }
  }

  function burstSplash(x, y, big) {
    const n = big ? 16 : 7;
    for (let i = 0; i < n; i += 1) {
      state.fx.push({
        kind: 'drop', x: x + (random() - 0.5) * 20, y,
        vx: (random() - 0.5) * 160, vy: -random() * 220 - 40,
        life: 0.5 + random() * 0.4, maxLife: 0.9,
        colour: '#bfe8e2', size: 2 + random() * 3,
      });
    }
  }

  function burstDebris(x, y, mat) {
    for (let i = 0; i < 8; i += 1) {
      state.fx.push({
        kind: 'debris', x, y,
        vx: (random() - 0.5) * 240, vy: -random() * 180,
        life: 0.7 + random() * 0.5, maxLife: 1.2,
        colour: mat === 'rope' ? '#d8c08a' : '#b07a3e', size: 3 + random() * 4,
      });
    }
  }

  function step(dt, driveDirection) {
    if (state.won || state.lostMission) return 0;
    state.time += dt;
    if (state.mission.timeLimit > 0) {
      state.timeLeft = Math.max(0, state.mission.timeLimit - state.time);
    }
    // The storm surge: the water climbs until the mission ends.
    if (state.mission.waterRise > 0 && state.time > 20) {
      physics.setWaterY(state.mission.waterY + (state.time - 20) * state.mission.waterRise);
    }
    if (state.crane && state.reel !== 0) reelCrane(state.reel);
    if (state.crane) moveTrolley(driveDirection);
    if (state.running) physics.step(driveDirection);
    // Consume physics events into effects.
    for (const e of physics.takeEvents()) {
      if (e.type === 'splash') burstSplash(e.x, e.y, e.big);
      if (e.type === 'snap') burstDebris(e.x, e.y, e.mat);
      if (e.type === 'boom') {
        for (let i = 0; i < 20; i += 1) {
          state.fx.push({
            kind: 'smoke', x: e.x + (random() - 0.5) * 40, y: e.y + (random() - 0.5) * 30,
            vx: (random() - 0.5) * 60, vy: -40 - random() * 60,
            life: 0.8 + random() * 0.6, maxLife: 1.4, colour: '#5a5a5a', size: 8 + random() * 10,
          });
        }
      }
    }
    // Update visual effects.
    for (let i = state.fx.length - 1; i >= 0; i -= 1) {
      const f = state.fx[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += (f.kind === 'confetti' ? 260 : 500) * dt;
      if (f.life <= 0) state.fx.splice(i, 1);
    }

    let events = 0;
    const zone = state.mission.safeZone;
    // The cart picks up fishermen it touches, up to its seats.
    if (state.cart) {
      const c = cartCentre();
      const seatsFree = RESCUE_CART_SEATS - state.cart.seats.length;
      if (seatsFree > 0 && c) {
        for (const w of state.workers) {
          if (w.status !== 'waiting') continue;
          if (Math.hypot(w.p.x - c.x, w.p.y - c.y) < 72) {
            w.status = 'aboard';
            w.aboard = true;
            state.cart.seats.push(w);
            say('Fisherman aboard the cart — drive him home!');
            break;
          }
        }
      }
      // Aboard fishermen ride in the cart's seats.
      state.cart.seats.forEach((w, i) => {
        const seatX = c.x - 20 + i * 14;
        w.p.x = seatX;
        w.p.y = c.y - 26;
        w.p.px = seatX;
        w.p.py = c.y - 26;
      });
      // Home: the cart on the near pier with passengers rescues them.
      if (zone && c && c.x > zone.x0 && c.x < zone.x1 && c.y < zone.y + 30) {
        for (const w of [...state.cart.seats]) {
          events |= rescueWorker(w, 'by cart');
          state.cart.seats.splice(state.cart.seats.indexOf(w), 1);
        }
      }
    }
    // Rafts pick up fishermen who stand on them; drag a raft home (Grab tool,
    // or a balloon) and its passengers are rescued when it reaches the safe zone.
    for (const raft of state.rafts) {
      const cx = raft.pts.reduce((s, p) => s + p.x, 0) / raft.pts.length;
      const cy = raft.pts.reduce((s, p) => s + p.y, 0) / raft.pts.length;
      for (const w of state.workers) {
        if (w.status !== 'waiting') continue;
        if (w.p.grounded && Math.hypot(w.p.x - cx, w.p.y - cy) < 72) {
          w.status = 'aboard';
          w.aboard = true;
          raft.seats.push({ w, dx: w.p.x - cx, dy: w.p.y - cy });
          say('Fisherman aboard the raft — drag it home!');
        }
      }
      for (const seat of raft.seats) {
        seat.w.p.x = cx + seat.dx;
        seat.w.p.y = cy + seat.dy;
        seat.w.p.px = seat.w.p.x;
        seat.w.p.py = seat.w.p.y;
      }
      if (zone && cx > zone.x0 && cx < zone.x1 && cy < 600) {
        for (const seat of [...raft.seats]) {
          events |= rescueWorker(seat.w, 'by raft');
          raft.seats.splice(raft.seats.indexOf(seat), 1);
        }
      }
    }
    // The crane delivers crates onto the high pier and lifts fishermen to safety.
    if (state.crane) {
      for (const crate of state.crates) {
        if (crate.status !== 'waiting') continue;
        const cx = (crate.corners[0].x + crate.corners[2].x) / 2;
        const cy = (crate.corners[0].y + crate.corners[2].y) / 2;
        const onPier = cx > 950 && cy < 430 && crate.corners[0].grounded;
        if (onPier) {
          crate.status = 'delivered';
          state.delivered += 1;
          state.score += 50;
          say(`Crate delivered! ${state.delivered} of ${state.crates.length} on the pier.`);
        }
      }
      for (const w of state.workers) {
        if (w.status !== 'waiting') continue;
        if (state.crane.grabbed === w.p && w.p.x > 950 && w.p.y < 430) {
          toggleHookGrab();
          events |= rescueWorker(w, 'by crane');
        }
      }
    }
    // Fishermen standing in the safe zone, or riding a raft into it, are rescued.
    for (const w of state.workers) {
      if (w.status !== 'waiting') continue;
      if (zone && w.p.x > zone.x0 && w.p.x < zone.x1 && w.p.y < zone.y + 20 && w.p.grounded) {
        events |= rescueWorker(w, 'walked home');
      }
    }
    // A fisherman under water too long is lost.
    for (const w of state.workers) {
      if (w.status !== 'waiting') continue;
      if (w.p.wet) {
        w.wetTime += dt;
        if (w.wetTime > 4) events |= loseWorker(w);
      } else {
        w.wetTime = Math.max(0, w.wetTime - dt * 2);
      }
    }
    // Win: every fisherman safe (and every crate delivered, where the mission has crates).
    const allSafe = state.workers.length > 0 && state.rescued === state.workers.length;
    const cratesDone = state.missionId !== 2 || state.delivered === state.crates.length;
    if (allSafe && cratesDone) {
      state.won = true;
      state.score += Math.round(state.timeLeft) * 2;
      state.score += (budgetLeft('beam') + budgetLeft('rope')) * 5;
      for (let i = 0; i < 3; i += 1) burstConfetti(300 + i * 340, 200);
      say(`MISSION COMPLETE — ${state.rescued}/${state.workers.length} rescued! Score ${state.score}.`, 10);
      return events | EVENT_WIN;
    }
    // Lose: the clock ran out, or nobody is left to save.
    const nobodyLeft = state.workers.length > 0
      && state.rescued + state.lost === state.workers.length && state.rescued < state.workers.length;
    if ((state.mission.timeLimit > 0 && state.timeLeft <= 0) || nobodyLeft) {
      state.lostMission = true;
      say(`Mission failed — ${state.rescued}/${state.workers.length} rescued. Press R to try again.`, 10);
      return events | EVENT_LOSE;
    }
    return events;
  }

  reset(1);

  return {
    state, physics,
    reset, step, buildBeam, buildRope, placeAt, eraseAt, grabAt, moveGrabbed,
    budgetLeft, cartCentre, say, toggleHookGrab,
  };
}
