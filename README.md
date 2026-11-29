# HA LONG BAY RESCUE — 14 fishermen stranded, 12 beams, 8 ropes, 3 rafts, 2 cranes: build a bridge and lift them off the sinking pier before the storm surge

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nguyen-anh/ha-long-bay-rescue/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nguyen-anh/ha-long-bay-rescue/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A complete 2D physics sandbox game that plays offline in a desktop browser from
static files. Build beams, ropes, wheels, rafts and balloons with a verlet
physics engine — beams snap under stress, ropes sag, rafts float, TNT breaks —
and rescue 14 fishermen from Ha Long Bay before the storm surge covers the islets.

## The game

Three rescue missions plus a free sandbox:

1. **The Gap Bridge** — drive the rescue cart across *your* bridge, pick up
   6 fishermen on the far pier, bring them home. 12 beams, 8 ropes, 180 seconds.
2. **The Crane Lift** — winch 4 supply crates and 4 fishermen off the sinking
   barge onto the high pier. A/D slides the trolley, W/S reels, E grabs.
3. **The Storm Surge** — rescue all 14 fishermen from 3 islets before the rising
   water covers them. Rafts float, balloons lift, bridges hold.
4. **Free Sandbox** — unlimited parts, no timer. Break things, rebuild them.

## Play

- **Build** — drag with Beam or Rope between joints and anchor bolts. Beams snap
  when overloaded (watch for the red stress crack); ropes only hold tension.
- **Drive** — A / D (or arrow keys) drives the rescue cart and slides the crane trolley.
- **Crane** — W / S reels the winch cable, E grabs and drops crates and fishermen.
- **Float** — rafts ride the water; balloons lift anything tied to them.
- **Break** — TNT blasts joints apart. Erase refunds your beam budget.
- **Run** — SPACE runs or pauses the physics. R resets the mission. H shows help.
- **Goal** — rescue every fisherman: cart them home, crane them up, or drag them
  across on a raft into the green SAFE ZONE.

## Run it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open `game/index.html` in desktop Chrome — no network request, no build step.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page; `game/src/main.js` — boot and the game loop
- `game/src/config.js` — tuning numbers, palette, tools, missions
- `game/src/random.js` — seeded RNG (mulberry32) for repeatable scenes
- `game/src/physics.js` — verlet particles, breakable sticks, ropes, buoyancy
- `game/src/world.js` — missions, build tools, cart, crane, rescue rules
- `game/src/render.js` — sky, karsts, water, structures, toolbar, HUD, screens
- `game/src/input.js` — keyboard and pointer input, ghost build preview
- `game/src/shots.js` — the four staged screenshot scenes
- `screenshots/` — real renders of the game's own code (cover, collapse, build, rescue)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
