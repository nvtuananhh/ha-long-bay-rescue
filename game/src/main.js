// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random pattern. ?shot=cover|collapse|build|rescue (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_LOSE, EVENT_WIN } from './world.js';
import {
  ACTION_GRAB_HOOK, ACTION_HELP, ACTION_MISSION_0, ACTION_MISSION_1,
  ACTION_MISSION_2, ACTION_MISSION_3, ACTION_RESET, ACTION_RUN, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, {
      time: world.state.time,
      mouse: { x: -1, y: -1 },
      ghost: scene.ghost ?? null,
      help: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, world);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let help = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startMission(missionId) {
    world.reset(missionId);
    accumulator = 0;
    screen = SCREEN_PAUSED;
    announce(`${world.state.mission.name}. Build, then press Space to run.`);
  }

  function endMission(won) {
    screen = SCREEN_OVER;
    if (world.state.rescued > best) {
      best = world.state.rescued;
      saveBest(best);
    }
    announce(won
      ? `Mission complete. ${world.state.rescued} fishermen rescued. Score ${world.state.score}.`
      : `Mission failed. ${world.state.rescued} fishermen rescued.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MISSION_0) startMission(0);
    else if (actions & ACTION_MISSION_1) startMission(1);
    else if (actions & ACTION_MISSION_2) startMission(2);
    else if (actions & ACTION_MISSION_3) startMission(3);
    if (actions & ACTION_HELP) help = !help;
    if (actions & ACTION_GRAB_HOOK) world.toggleHookGrab();
    if (actions & ACTION_RESET) startMission(world.state.missionId);
    if (actions & ACTION_RUN) {
      if (screen === SCREEN_TITLE) startMission(world.state.missionId);
      else if (screen === SCREEN_PLAY) {
        world.state.running = false;
        screen = SCREEN_PAUSED;
        announce('Paused — build mode.');
      } else if (screen === SCREEN_PAUSED) {
        world.state.running = true;
        screen = SCREEN_PLAY;
        announce('Running.');
      } else if (screen === SCREEN_OVER) startMission(world.state.missionId);
    }
  }

  function step() {
    world.state.reel = input.reelDirection();
    const events = world.step(STEP, input.driveDirection());
    if (events & EVENT_WIN) endMission(true);
    else if (events & EVENT_LOSE) endMission(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, {
      time: world.state.time,
      mouse: input.mouse,
      ghost: input.ghost,
      help,
    });
  }

  // Leaving the tab pauses a running game rather than letting the surge rise unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      world.state.running = false;
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ha Long Bay Rescue. Press 1, 2 or 3 to pick a mission.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
