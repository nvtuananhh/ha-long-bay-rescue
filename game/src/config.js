// HA LONG BAY RESCUE — every tuning number, colour and mission in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, waterY: 600, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;
/** Gravity, px per second squared. */
export const GRAVITY = 1500;
/** Solver passes per step; more passes make tall bridges stiffer. */
export const SOLVER_PASSES = 4;

/** A beam snaps when its strain passes this (fraction of its rest length). */
export const BEAM_BREAK_STRAIN = 0.09;
export const ROPE_BREAK_STRAIN = 0.22;
/** A beam may be at most this long; longer spans need a joint in the middle. */
export const MAX_BEAM_LENGTH = 230;
/** How close a drag end must be to snap onto a particle or anchor. */
export const SNAP_RADIUS = 30;
/** How close a click must be to grab, erase or detonate something. */
export const CLICK_RADIUS = 26;

export const TOOLS = [
  { id: 'beam', key: '1', name: 'Beam', cost: 1, hint: 'Drag between two joints' },
  { id: 'rope', key: '2', name: 'Rope', cost: 1, hint: 'Drag between two joints' },
  { id: 'wheel', key: '3', name: 'Wheel', cost: 1, hint: 'Click to drop a motor wheel' },
  { id: 'ball', key: '4', name: 'Ball', cost: 0, hint: 'Click to drop a test ball' },
  { id: 'crate', key: '5', name: 'Crate', cost: 0, hint: 'Click to drop a heavy crate' },
  { id: 'raft', key: '6', name: 'Raft', cost: 1, hint: 'Click on water to float a raft' },
  { id: 'balloon', key: '7', name: 'Balloon', cost: 1, hint: 'Click a part to lift it' },
  { id: 'pin', key: '8', name: 'Pin', cost: 0, hint: 'Click a joint to anchor it' },
  { id: 'tnt', key: '9', name: 'TNT', cost: 0, hint: 'Click a beam to blast it' },
  { id: 'erase', key: '0', name: 'Erase', cost: 0, hint: 'Click a part to remove it' },
  { id: 'grab', key: 'G', name: 'Grab', cost: 0, hint: 'Drag parts around' },
];

export const MISSIONS = [
  {
    id: 0,
    name: 'FREE SANDBOX',
    short: 'Sandbox',
    objective: 'Build anything. No timer, no budget — break it, rebuild it, float it.',
    budget: { beam: 999, rope: 999, wheel: 999, raft: 999, balloon: 999 },
    timeLimit: 0,
    waterY: 600,
    waterRise: 0,
    safeZone: null,
    workers: [],
    crates: [],
    cart: null,
    crane: null,
    terrain: 'bay',
  },
  {
    id: 1,
    name: 'THE GAP BRIDGE',
    short: 'Gap Bridge',
    objective: 'Drive the rescue cart across YOUR bridge, pick up 6 fishermen on the far pier, bring them home. 12 beams, 8 ropes.',
    budget: { beam: 12, rope: 8, wheel: 2, raft: 1, balloon: 1 },
    timeLimit: 180,
    waterY: 600,
    waterRise: 0,
    safeZone: { x0: 40, x1: 330, y: 560 },
    workers: [
      { x: 1010, y: 520 }, { x: 1050, y: 520 }, { x: 1090, y: 520 },
      { x: 1130, y: 520 }, { x: 1170, y: 520 }, { x: 1210, y: 520 },
    ],
    crates: [],
    cart: { x: 180, y: 520 },
    crane: null,
    terrain: 'gap',
  },
  {
    id: 2,
    name: 'THE CRANE LIFT',
    short: 'Crane Lift',
    objective: 'Winch 4 supply crates and 4 fishermen off the sinking barge onto the high pier. A/D slides the trolley, W/S reels, E grabs.',
    budget: { beam: 10, rope: 10, wheel: 0, raft: 2, balloon: 2 },
    timeLimit: 180,
    waterY: 600,
    waterRise: 0.55,
    safeZone: { x0: 950, x1: 1280, y: 420 },
    workers: [
      { x: 770, y: 545 }, { x: 800, y: 545 }, { x: 830, y: 545 }, { x: 855, y: 545 },
    ],
    crates: [
      { x: 600, y: 565 }, { x: 645, y: 565 }, { x: 690, y: 565 }, { x: 735, y: 565 },
    ],
    cart: null,
    crane: { x: 1080, y: 300 },
    terrain: 'crane',
  },
  {
    id: 3,
    name: 'THE STORM SURGE',
    short: 'Storm Surge',
    objective: 'Rescue all 14 fishermen from 3 islets before the surge covers them. Rafts float, balloons lift, bridges hold.',
    budget: { beam: 16, rope: 12, wheel: 2, raft: 3, balloon: 3 },
    timeLimit: 240,
    waterY: 600,
    waterRise: 1.1,
    safeZone: { x0: 40, x1: 300, y: 560 },
    workers: [
      { x: 400, y: 500 }, { x: 440, y: 500 }, { x: 480, y: 500 }, { x: 520, y: 500 },
      { x: 720, y: 520 }, { x: 760, y: 520 }, { x: 800, y: 520 }, { x: 840, y: 520 }, { x: 880, y: 520 },
      { x: 1040, y: 500 }, { x: 1080, y: 500 }, { x: 1120, y: 500 }, { x: 1160, y: 500 }, { x: 1200, y: 500 },
    ],
    crates: [{ x: 760, y: 550 }, { x: 820, y: 550 }],
    cart: null,
    crane: null,
    terrain: 'islets',
  },
];

/** Where a rescued fisherman counts: the safe pier zone (x range, on the near pier). */
export const SAFE_ZONE = { x0: 40, x1: 330, y: 560 };
export const RESCUE_CART_SEATS = 4;

export const PALETTE = {
  skyTop: '#1c2340',
  skyMid: '#4a3a63',
  skyLow: '#c96f3f',
  sun: '#ffb347',
  cloud: '#2c3350',
  karstFar: '#232c44',
  karstMid: '#2e3a2f',
  karstNear: '#3c4a35',
  waterTop: '#1f6f7a',
  waterDeep: '#0d3a4d',
  foam: '#bfe8e2',
  pierWood: '#8a6a44',
  pierDark: '#6b4f31',
  pierTop: '#a8835a',
  beamWood: '#b07a3e',
  beamWoodDark: '#7d5427',
  beamSteel: '#9aa7b5',
  beamSteelDark: '#5f6d7d',
  rope: '#d8c08a',
  wheel: '#2b2f38',
  wheelHub: '#e8b13c',
  ball: '#e5534b',
  crate: '#c98f3d',
  raft: '#c98f3d',
  balloon: '#e5534b',
  workerVest: '#ff7a1a',
  workerSkin: '#e8b88a',
  workerHelmet: '#f5f0e6',
  workerShirt: '#2f6fb2',
  tnt: '#c0392b',
  panel: '#171c28',
  panelEdge: '#39415a',
  text: '#f2f0e8',
  muted: '#9aa3b5',
  good: '#58d68d',
  bad: '#ff6b5e',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const TITLE_FONT = 'Georgia, "Times New Roman", serif';

/** Where the best rescue count is kept between visits (this browser only). */
export const BEST_KEY = 'ha-long-bay-rescue.best';
