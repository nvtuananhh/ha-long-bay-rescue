// The physics core: verlet particles joined by breakable sticks and one-way ropes.
// Nothing here knows about missions or drawing — it only moves points, honours
// constraints, collides with terrain and water, and reports what snapped or splashed.
// Deterministic: the only randomness comes from the seeded generator passed in.
import {
  BEAM_BREAK_STRAIN, FIELD, GRAVITY, ROPE_BREAK_STRAIN, SOLVER_PASSES, STEP,
} from './config.js';

/** Buoyancy per material: the depth (px below the surface) a particle floats at is
 * 60 / buoy, so a raft (4) rides 15 px down and a worker (8) treads water with
 * their head out; below 1 the particle never finds the surface and sinks. */
const BUOYANCY = { wood: 1.18, steel: 0.22, worker: 8, ball: 0.85, crate: 0.72, raft: 4, wheel: 0.6 };
/** Air drag kept on every particle each step (1.0 = no drag). */
const AIR_DRAG = 0.999;
/** Water drag: a particle under water keeps this much of its velocity per step. */
const WATER_DRAG = 0.94;

let nextId = 1;

export function createPhysics(random) {
  const particles = [];
  const sticks = [];
  const ropes = [];
  /** Terrain segments the particles collide with: {x1,y1,x2,y2,friction}. */
  const terrain = [];
  /** Events the world turns into sound and particles: snap, splash, break, boom. */
  const events = [];
  let waterY = FIELD.waterY;

  function addParticle(x, y, options = {}) {
    const p = {
      id: nextId++, x, y, px: x, py: y,
      invMass: options.pinned ? 0 : 1 / (options.mass ?? 1),
      r: options.r ?? 4,
      mat: options.mat ?? 'wood',
      buoy: options.buoy ?? null,
      lift: options.lift ?? 0,
      motor: !!options.motor,
      kind: options.kind ?? 'joint',
      grounded: false,
      wet: false,
      label: options.label ?? '',
    };
    particles.push(p);
    return p;
  }

  function removeParticle(p) {
    const at = particles.indexOf(p);
    if (at >= 0) particles.splice(at, 1);
    for (let i = sticks.length - 1; i >= 0; i -= 1) {
      if (sticks[i].a === p || sticks[i].b === p) sticks.splice(i, 1);
    }
    for (let i = ropes.length - 1; i >= 0; i -= 1) {
      if (ropes[i].a === p || ropes[i].b === p) ropes.splice(i, 1);
    }
  }

  function addStick(a, b, options = {}) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const stick = {
      a, b,
      rest: Math.hypot(dx, dy),
      kind: options.kind ?? 'beam',
      mat: options.mat ?? 'wood',
      stiffness: options.stiffness ?? 1,
      breakStrain: options.breakStrain ?? BEAM_BREAK_STRAIN,
      strain: 0,
      broken: false,
    };
    sticks.push(stick);
    return stick;
  }

  function addRope(a, b) {
    const rope = {
      a, b,
      maxLen: Math.hypot(b.x - a.x, b.y - a.y),
      breakStrain: ROPE_BREAK_STRAIN,
      broken: false,
    };
    ropes.push(rope);
    return rope;
  }

  /** A free ball: one heavy particle with a visible radius. */
  function addBall(x, y, r = 14) {
    return addParticle(x, y, { r, mat: 'ball', mass: 2.2, kind: 'ball' });
  }

  /** A motor wheel: a ball that can drive when it touches ground and the keys say so. */
  function addWheel(x, y, r = 16) {
    return addParticle(x, y, { r, mat: 'wheel', mass: 2.6, kind: 'wheel', motor: true });
  }

  /** A crate: four corner particles held square by sticks; heavy, sinks slowly. */
  function addCrate(x, y, size = 34) {
    const h = size / 2;
    const corners = [
      addParticle(x - h, y - h, { r: 3, mat: 'crate', mass: 1.4, kind: 'crate' }),
      addParticle(x + h, y - h, { r: 3, mat: 'crate', mass: 1.4, kind: 'crate' }),
      addParticle(x + h, y + h, { r: 3, mat: 'crate', mass: 1.4, kind: 'crate' }),
      addParticle(x - h, y + h, { r: 3, mat: 'crate', mass: 1.4, kind: 'crate' }),
    ];
    for (let i = 0; i < 4; i += 1) {
      addStick(corners[i], corners[(i + 1) % 4], { kind: 'crate', mat: 'crate', breakStrain: 0.35 });
    }
    addStick(corners[0], corners[2], { kind: 'crate', mat: 'crate', breakStrain: 0.35 });
    return { cx: (corners[0].x + corners[2].x) / 2, cy: (corners[0].y + corners[2].y) / 2, corners };
  }

  /** A barge: a rigid truss hull — two rows of buoyant particles, verticals and
   * diagonals — so a deck loaded with crates stays flat instead of tacoing. */
  function addBarge(x, y, width = 360) {
    const n = 6;
    const top = [];
    const bottom = [];
    for (let i = 0; i < n; i += 1) {
      const px = x - width / 2 + (width * i) / (n - 1);
      top.push(addParticle(px, y, { r: 5, mat: 'raft', mass: 2, kind: 'raft', buoy: 12 }));
      bottom.push(addParticle(px, y + 26, { r: 5, mat: 'raft', mass: 2, kind: 'raft', buoy: 12 }));
    }
    for (let i = 0; i < n - 1; i += 1) {
      addStick(top[i], top[i + 1], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
      addStick(bottom[i], bottom[i + 1], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
      addStick(top[i], bottom[i], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
      addStick(top[i], bottom[i + 1], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
      addStick(top[i + 1], bottom[i], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
    }
    addStick(top[n - 1], bottom[n - 1], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
    return top;
  }

  /** A raft: a wide plank of buoyant particles; it floats and carries weight. */
  function addRaft(x, y, width = 120, options = {}) {
    const n = options.points ?? 4;
    const pts = [];
    for (let i = 0; i < n; i += 1) {
      const px = x - width / 2 + (width * i) / (n - 1);
      pts.push(addParticle(px, y, { r: 5, mat: 'raft', mass: options.mass ?? 0.8, kind: 'raft', buoy: options.buoy ?? null }));
    }
    for (let i = 0; i < n - 1; i += 1) addStick(pts[i], pts[i + 1], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
    addStick(pts[0], pts[n - 1], { kind: 'raft', mat: 'raft', breakStrain: 0.3 });
    return pts;
  }

  /** A fisherman: a light particle that treads water and can be rescued. */
  function addWorker(x, y) {
    return addParticle(x, y, { r: 11, mat: 'worker', mass: 1, kind: 'worker' });
  }

  /** A balloon: a light particle that pulls upward; tie it to a structure to lift it. */
  function addBalloon(x, y) {
    return addParticle(x, y, { r: 16, mat: 'balloon', mass: 0.35, kind: 'balloon', lift: 0.92 });
  }

  function integrate() {
    for (const p of particles) {
      if (p.invMass === 0) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * AIR_DRAG;
      const vy = (p.y - p.py) * AIR_DRAG;
      p.px = p.x;
      p.py = p.y;
      let ax = 0;
      let ay = GRAVITY;
      if (p.lift > 0) ay -= GRAVITY * p.lift;
      // Buoyancy is a soft spring on depth below the surface: a floater settles
      // where the spring balances gravity (depth 60 / buoy), instead of slamming
      // up and down. The upward pull is capped so a deep spawn never rockets.
      const depth = Math.max(0, p.y - waterY);
      p.wet = depth > 4;
      if (depth > 0) {
        const buoy = p.buoy ?? BUOYANCY[p.mat] ?? 0.8;
        ay = Math.max(GRAVITY * (1 - (buoy * depth) / 60), -3 * GRAVITY);
        p.x += vx * WATER_DRAG;
        p.y += vy * WATER_DRAG + ay * STEP * STEP;
      } else {
        p.x += vx + ax * STEP * STEP;
        p.y += vy + ay * STEP * STEP;
      }
      p.grounded = false;
    }
  }

  function solveStick(s) {
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    s.strain = (d - s.rest) / s.rest;
    const diff = (d - s.rest) / d;
    const w = s.a.invMass + s.b.invMass;
    if (w === 0) return;
    const k = s.stiffness;
    const ox = dx * diff * k;
    const oy = dy * diff * k;
    s.a.x += (ox * s.a.invMass) / w;
    s.a.y += (oy * s.a.invMass) / w;
    s.b.x -= (ox * s.b.invMass) / w;
    s.b.y -= (oy * s.b.invMass) / w;
  }

  function solveRope(r) {
    const dx = r.b.x - r.a.x;
    const dy = r.b.y - r.a.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    if (d <= r.maxLen) return;
    const diff = (d - r.maxLen) / d;
    const w = r.a.invMass + r.b.invMass;
    if (w === 0) return;
    const ox = dx * diff;
    const oy = dy * diff;
    r.a.x += (ox * r.a.invMass) / w;
    r.a.y += (oy * r.a.invMass) / w;
    r.b.x -= (ox * r.b.invMass) / w;
    r.b.y -= (oy * r.b.invMass) / w;
  }

  function collideTerrain(p) {
    // Pinned particles never move: skip them so a parked body is never clamped
    // back into the field (a rescued fisherman stays parked off-screen).
    if (p.invMass === 0) return;
    for (const seg of terrain) {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const lenSq = dx * dx + dy * dy || 1;
      let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = seg.x1 + dx * t;
      const cy = seg.y1 + dy * t;
      const ox = p.x - cx;
      const oy = p.y - cy;
      const d = Math.hypot(ox, oy);
      if (d >= p.r || d === 0) continue;
      const nx = ox / d;
      const ny = oy / d;
      p.x = cx + nx * p.r;
      p.y = cy + ny * p.r;
      // Friction: kill some of the tangential slide, keep the bounce tiny.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      const tx = -ny;
      const ty = nx;
      const vt = vx * tx + vy * ty;
      const fr = seg.friction ?? 0.35;
      p.px = p.x - (vn * nx * -0.05 + vt * tx * (1 - fr));
      p.py = p.y - (vn * ny * -0.05 + vt * ty * (1 - fr));
      if (ny < -0.5) p.grounded = true;
    }
    // The world floor and walls keep everything inside the bay.
    if (p.y > FIELD.groundY - p.r && p.invMass > 0) {
      p.y = FIELD.groundY - p.r;
      p.grounded = true;
    }
    if (p.x < p.r) { p.x = p.r; p.px = p.x; }
    if (p.x > FIELD.width - p.r) { p.x = FIELD.width - p.r; p.px = p.x; }
    if (p.y < p.r) { p.y = p.r; p.py = p.y; }
  }

  /** A particle resting on a beam: treat every stick as a thin plank (half-thickness 3)
   * the particle can stand on, except the sticks it is an end of. The push is shared
   * with the stick's ends, so a heavy cart really loads the bridge it crosses. */
  function collideSticks(p) {
    for (const s of sticks) {
      if (s.broken || s.a === p || s.b === p) continue;
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const lenSq = dx * dx + dy * dy || 1;
      let t = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = s.a.x + dx * t;
      const cy = s.a.y + dy * t;
      const ox = p.x - cx;
      const oy = p.y - cy;
      const min = p.r + 3;
      const d = Math.hypot(ox, oy);
      if (d >= min || d === 0) continue;
      const nx = ox / d;
      const ny = oy / d;
      const overlap = min - d;
      const wP = p.invMass;
      const wS = s.a.invMass + s.b.invMass;
      const w = wP + wS;
      if (w === 0) continue;
      // Separate exactly by the overlap, shared by inverse mass: any more and a
      // fast particle tunnels through the plank to the other side.
      p.x += nx * overlap * (wP / w);
      p.y += ny * overlap * (wP / w);
      const share = overlap * (wS / w);
      s.a.x -= nx * share * (s.a.invMass / (wS || 1));
      s.a.y -= ny * share * (s.a.invMass / (wS || 1));
      s.b.x -= nx * share * (s.b.invMass / (wS || 1));
      s.b.y -= ny * share * (s.b.invMass / (wS || 1));
      if (ny < -0.5) p.grounded = true;
      // Deck grip: a particle resting on a plank keeps only 75% of its slide
      // along the plank, so cargo and fishermen stay put on a tilting deck.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const sx = dx / Math.sqrt(lenSq);
      const sy = dy / Math.sqrt(lenSq);
      const vt = vx * sx + vy * sy;
      const vn = vx * nx + vy * ny;
      p.px = p.x - (vn * nx + vt * 0.75 * sx);
      p.py = p.y - (vn * ny + vt * 0.75 * sy);
    }
  }

  function collideParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      if (a.r <= 0) continue;
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        if (b.r <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const dSq = dx * dx + dy * dy;
        if (dSq >= min * min || dSq === 0) continue;
        const d = Math.sqrt(dSq);
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const push = (min - d) / d / w;
        a.x -= dx * push * a.invMass;
        a.y -= dy * push * a.invMass;
        b.x += dx * push * b.invMass;
        b.y += dy * push * b.invMass;
      }
    }
  }

  /** Drive every grounded motor wheel with the given steering (-1, 0, 1), capped at
   * about 180 px/s so the cart stays controllable on a bridge. */
  function driveWheels(direction) {
    if (direction === 0) return;
    for (const p of particles) {
      if (!p.motor || !p.grounded || p.invMass === 0) continue;
      const vx = p.x - p.px;
      if ((direction > 0 && vx >= 3) || (direction < 0 && vx <= -3)) continue;
      const force = 4200 * direction;
      p.x += force * STEP * STEP;
    }
  }

  /** A blast: shove particles away and snap every stick caught in the radius. */
  function explode(x, y, radius, power) {
    events.push({ type: 'boom', x, y, radius });
    for (const p of particles) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const fall = 1 - d / radius;
      p.x += (dx / d) * power * fall * 0.06;
      p.y += (dy / d) * power * fall * 0.06 - power * fall * 0.03;
    }
    for (const s of sticks) {
      const mx = (s.a.x + s.b.x) / 2;
      const my = (s.a.y + s.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius) s.broken = true;
    }
    for (const r of ropes) {
      const mx = (r.a.x + r.b.x) / 2;
      const my = (r.a.y + r.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius) r.broken = true;
    }
  }

  function step(driveDirection) {
    integrate();
    for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
      for (const s of sticks) if (!s.broken) solveStick(s);
      for (const r of ropes) if (!r.broken) solveRope(r);
      collideParticles();
      for (const p of particles) collideSticks(p);
      for (const p of particles) collideTerrain(p);
    }
    driveWheels(driveDirection);
    // Break what the solver strained past its limit, loudest first.
    for (let i = sticks.length - 1; i >= 0; i -= 1) {
      const s = sticks[i];
      if (!s.broken && Math.abs(s.strain) > s.breakStrain) s.broken = true;
      if (s.broken) {
        events.push({ type: 'snap', x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2, mat: s.mat });
        sticks.splice(i, 1);
      }
    }
    for (let i = ropes.length - 1; i >= 0; i -= 1) {
      const r = ropes[i];
      const d = Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
      if (!r.broken && d > r.maxLen * (1 + r.breakStrain)) r.broken = true;
      if (r.broken) {
        events.push({ type: 'snap', x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2, mat: 'rope' });
        ropes.splice(i, 1);
      }
    }
    // Splash when a fast particle crosses the waterline.
    for (const p of particles) {
      if (p.wet && p.y - p.py > 2.5 && p.y < waterY + 30) {
        events.push({ type: 'splash', x: p.x, y: waterY, big: p.r > 10 });
      }
    }
  }

  return {
    particles, sticks, ropes, terrain, events,
    get waterY() { return waterY; },
    setWaterY(v) { waterY = v; },
    addParticle, removeParticle, addStick, addRope,
    addBall, addWheel, addCrate, addRaft, addBarge, addWorker, addBalloon,
    explode, step,
    takeEvents() { return events.splice(0, events.length); },
  };
}
