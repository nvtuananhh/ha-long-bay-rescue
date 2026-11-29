// Everything the player sees: the dusk sky over Ha Long Bay, the karsts, the water,
// the piers, every beam and rope and fisherman, the toolbar, the HUD and the screens.
// The canvas is a fixed 1280x720 logical field scaled to the window; all drawing is
// in logical coordinates, so a screenshot at any window size shows the same scene.
import { FIELD, FONT, PALETTE, TITLE_FONT, TOOLS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TOOLBAR_H = 66;
const HUD_H = 56;

/** Karst silhouettes, fixed by a seeded generator so every load draws the same bay. */
function makeKarsts(random, layer, baseY, height, count) {
  const karsts = [];
  let x = -80;
  for (let i = 0; i < count; i += 1) {
    const w = 120 + random() * 200;
    const h = height * (0.5 + random() * 0.8);
    const peaks = [];
    const n = 3 + Math.floor(random() * 3);
    for (let j = 0; j <= n; j += 1) {
      peaks.push({ x: x + (w * j) / n, y: baseY - h * (0.35 + random() * 0.65) });
    }
    karsts.push({ x, w, baseY, peaks });
    x += w * (0.7 + random() * 0.5);
  }
  return karsts;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const rng = createRandom(20261129);
  const karstsFar = makeKarsts(rng, 0, 470, 190, 7);
  const karstsMid = makeKarsts(rng, 1, 520, 130, 6);
  const karstsNear = makeKarsts(rng, 2, 570, 80, 5);
  const clouds = [];
  for (let i = 0; i < 7; i += 1) {
    clouds.push({ x: rng() * 1280, y: 40 + rng() * 130, w: 120 + rng() * 180, s: 0.5 + rng() * 0.7 });
  }
  const rain = [];
  for (let i = 0; i < 90; i += 1) {
    rain.push({ x: rng() * 1280, y: rng() * 720, len: 10 + rng() * 14, v: 420 + rng() * 260 });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth * dpr;
    const h = canvas.clientHeight * dpr;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawKarsts(list, colour) {
    ctx.fillStyle = colour;
    for (const k of list) {
      ctx.beginPath();
      ctx.moveTo(k.x - 20, k.baseY);
      for (const p of k.peaks) ctx.lineTo(p.x, p.y);
      ctx.lineTo(k.x + k.w + 20, k.baseY);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawSky(time) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.45, PALETTE.skyMid);
    g.addColorStop(0.72, PALETTE.skyLow);
    g.addColorStop(1, '#20242e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Low sun over the bay.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1010, 470, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,179,71,0.25)';
    ctx.beginPath();
    ctx.arc(1010, 470, 52, 0, Math.PI * 2);
    ctx.fill();
    // Storm clouds drifting slowly.
    ctx.fillStyle = PALETTE.cloud;
    for (const c of clouds) {
      const cx = ((c.x + time * 6 * c.s) % 1400) - 60;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.w / 2, 16 * c.s + 8, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.w * 0.22, c.y - 10, c.w / 3, 12 * c.s + 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawKarsts(karstsFar, PALETTE.karstFar);
    drawKarsts(karstsMid, PALETTE.karstMid);
    // Rain streaks, faint, so the storm reads at a glance.
    ctx.strokeStyle = 'rgba(190,210,230,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const r of rain) {
      const y = (r.y + time * r.v) % 720;
      ctx.moveTo(r.x, y);
      ctx.lineTo(r.x - 4, y + r.len);
    }
    ctx.stroke();
    drawKarsts(karstsNear, PALETTE.karstNear);
  }

  function drawWater(time, waterY) {
    const g = ctx.createLinearGradient(0, waterY, 0, FIELD.height);
    g.addColorStop(0, PALETTE.waterTop);
    g.addColorStop(1, PALETTE.waterDeep);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, waterY);
    for (let x = 0; x <= FIELD.width; x += 16) {
      ctx.lineTo(x, waterY + Math.sin(x * 0.02 + time * 1.6) * 3);
    }
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.lineTo(0, FIELD.height);
    ctx.closePath();
    ctx.fill();
    // Sun glitter on the water.
    ctx.fillStyle = 'rgba(255,179,71,0.35)';
    for (let i = 0; i < 14; i += 1) {
      const x = 940 + Math.sin(time * 0.7 + i * 1.7) * 60 + (i % 5) * 22;
      const y = waterY + 12 + i * 7;
      ctx.fillRect(x, y, 26 - (i % 3) * 6, 2);
    }
  }

  function drawTerrain(terrain) {
    for (const seg of terrain) {
      // Only the deck tops get planks; the sides are posts down to the seabed.
      if (seg.y1 === seg.y2) {
        ctx.fillStyle = PALETTE.pierTop;
        ctx.fillRect(Math.min(seg.x1, seg.x2), seg.y1 - 4, Math.abs(seg.x2 - seg.x1), 10);
        ctx.fillStyle = PALETTE.pierDark;
        for (let x = Math.min(seg.x1, seg.x2) + 14; x < Math.max(seg.x1, seg.x2); x += 28) {
          ctx.fillRect(x, seg.y1 - 4, 2, 10);
        }
      } else {
        ctx.fillStyle = PALETTE.pierWood;
        ctx.fillRect(Math.min(seg.x1, seg.x2) - 4, Math.min(seg.y1, seg.y2), 8, Math.abs(seg.y2 - seg.y1));
      }
    }
  }

  function drawBeam(s) {
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / (len || 1);
    const ny = dx / (len || 1);
    const wood = s.mat !== 'steel';
    ctx.strokeStyle = wood ? PALETTE.beamWood : PALETTE.beamSteel;
    ctx.lineWidth = wood ? 8 : 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.a.x, s.a.y);
    ctx.lineTo(s.b.x, s.b.y);
    ctx.stroke();
    if (wood) {
      ctx.strokeStyle = PALETTE.beamWoodDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.a.x + nx * 2, s.a.y + ny * 2);
      ctx.lineTo(s.b.x + nx * 2, s.b.y + ny * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = PALETTE.beamSteelDark;
      for (let t = 0.25; t < 1; t += 0.25) {
        ctx.beginPath();
        ctx.arc(s.a.x + dx * t, s.a.y + dy * t, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // A beam near its limit shows a red stress crack.
    if (Math.abs(s.strain) > 0.055) {
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo((s.a.x + s.b.x) / 2 - 6, (s.a.y + s.b.y) / 2 - 5);
      ctx.lineTo((s.a.x + s.b.x) / 2 + 6, (s.a.y + s.b.y) / 2 + 5);
      ctx.stroke();
    }
  }

  function drawRope(r) {
    const mx = (r.a.x + r.b.x) / 2;
    const my = (r.a.y + r.b.y) / 2;
    const slack = Math.max(0, r.maxLen - Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y));
    const sag = Math.min(34, slack * 0.4 + 4);
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(r.a.x, r.a.y);
    ctx.quadraticCurveTo(mx, my + sag, r.b.x, r.b.y);
    ctx.stroke();
  }

  function drawWorker(p, status) {
    if (status === 'rescued' || status === 'lost') return;
    const inWater = p.wet;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (inWater) ctx.rotate(Math.sin(p.x * 0.05) * 0.2);
    // Legs.
    ctx.strokeStyle = '#24344d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-4, 11);
    ctx.moveTo(0, 2);
    ctx.lineTo(4, 11);
    ctx.stroke();
    // Orange life vest.
    ctx.fillStyle = PALETTE.workerVest;
    ctx.beginPath();
    ctx.roundRect(-7, -6, 14, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(-7, -1, 14, 2);
    // Head and white helmet.
    ctx.fillStyle = PALETTE.workerSkin;
    ctx.beginPath();
    ctx.arc(0, -12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.workerHelmet;
    ctx.beginPath();
    ctx.arc(0, -13, 6.5, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-6.5, -13, 13, 2);
    if (inWater) {
      // Flailing arms above the water.
      ctx.strokeStyle = PALETTE.workerSkin;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.lineTo(-13, -16);
      ctx.moveTo(6, -4);
      ctx.lineTo(13, -16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCrate(corners) {
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.crate;
    ctx.fill();
    ctx.strokeStyle = '#7d5427';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.moveTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.stroke();
  }

  function drawWheel(p) {
    ctx.fillStyle = PALETTE.wheel;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#565d6b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6a1f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - p.r + 3, p.y);
    ctx.lineTo(p.x + p.r - 3, p.y);
    ctx.stroke();
  }

  function drawBalloon(p) {
    ctx.fillStyle = PALETTE.balloon;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(p.x - 5, p.y - 6, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCart(cart) {
    if (!cart) return;
    // Chassis plank.
    ctx.strokeStyle = PALETTE.beamSteel;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cart.topL.x, cart.topL.y);
    ctx.lineTo(cart.topR.x, cart.topR.y);
    ctx.stroke();
    drawWheel(cart.left);
    drawWheel(cart.right);
    // Rescue flag.
    const cx = (cart.topL.x + cart.topR.x) / 2;
    const cy = (cart.topL.y + cart.topR.y) / 2;
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 24, cy - 4);
    ctx.lineTo(cx + 24, cy - 30);
    ctx.stroke();
    ctx.fillStyle = '#e5534b';
    ctx.beginPath();
    ctx.moveTo(cx + 24, cy - 30);
    ctx.lineTo(cx + 40, cy - 25);
    ctx.lineTo(cx + 24, cy - 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('RESCUE', cx, cy - 34);
  }

  function drawCrane(crane) {
    if (!crane) return;
    const { trolley, hook } = crane;
    // Mast from the high pier up to the jib, and the jib itself spanning the bay.
    ctx.strokeStyle = PALETTE.beamSteel;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1080, 420);
    ctx.lineTo(1080, 300);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(620, 300);
    ctx.lineTo(1240, 300);
    ctx.stroke();
    // Tie bars from the mast top to the jib ends.
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1080, 280);
    ctx.lineTo(640, 300);
    ctx.moveTo(1080, 280);
    ctx.lineTo(1220, 300);
    ctx.stroke();
    // The trolley block riding the jib.
    ctx.fillStyle = PALETTE.beamSteelDark;
    ctx.beginPath();
    ctx.roundRect(trolley.x - 12, 292, 24, 16, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(trolley.x, 300, 4, 0, Math.PI * 2);
    ctx.fill();
    // The winch cable and hook.
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(trolley.x, trolley.y);
    ctx.lineTo(hook.x, hook.y);
    ctx.stroke();
    ctx.fillStyle = PALETTE.beamSteelDark;
    ctx.beginPath();
    ctx.arc(hook.x, hook.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('CRANE — A/D trolley · W/S reel · E grab', 930, 268);
  }

  function drawFx(fx) {
    for (const f of fx) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.colour;
      if (f.kind === 'confetti') {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.life * 6);
        ctx.fillRect(-f.size / 2, -f.size / 4, f.size, f.size / 2);
        ctx.restore();
      } else if (f.kind === 'smoke') {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size * (1.6 - f.life / f.maxLife), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(ghost) {
    if (!ghost) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = ghost.ok ? PALETTE.good : PALETTE.bad;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ghost.x1, ghost.y1);
    if (ghost.tool === 'rope') {
      ctx.quadraticCurveTo((ghost.x1 + ghost.x2) / 2, (ghost.y1 + ghost.y2) / 2 + 18, ghost.x2, ghost.y2);
    } else {
      ctx.lineTo(ghost.x2, ghost.y2);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ghost.ok ? PALETTE.good : PALETTE.bad;
    ctx.beginPath();
    ctx.arc(ghost.x2, ghost.y2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawToolIcon(tool, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = PALETTE.text;
    ctx.fillStyle = PALETTE.text;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    if (tool === 'beam') {
      ctx.beginPath(); ctx.moveTo(-size / 2, size / 2); ctx.lineTo(size / 2, -size / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(-size / 2, size / 2, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(size / 2, -size / 2, 3, 0, Math.PI * 2); ctx.fill();
    } else if (tool === 'rope') {
      ctx.beginPath(); ctx.moveTo(-size / 2, -size / 3);
      ctx.quadraticCurveTo(0, size / 2, size / 2, -size / 3); ctx.stroke();
    } else if (tool === 'wheel') {
      ctx.beginPath(); ctx.arc(0, 0, size / 2 - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else if (tool === 'ball') {
      ctx.beginPath(); ctx.arc(0, 0, size / 2 - 2, 0, Math.PI * 2); ctx.fill();
    } else if (tool === 'crate') {
      ctx.strokeRect(-size / 2 + 2, -size / 2 + 2, size - 4, size - 4);
      ctx.beginPath(); ctx.moveTo(-size / 2 + 2, -size / 2 + 2); ctx.lineTo(size / 2 - 2, size / 2 - 2);
      ctx.moveTo(size / 2 - 2, -size / 2 + 2); ctx.lineTo(-size / 2 + 2, size / 2 - 2); ctx.stroke();
    } else if (tool === 'raft') {
      ctx.beginPath(); ctx.moveTo(-size / 2, 0); ctx.lineTo(size / 2, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-size / 2, 6);
      ctx.quadraticCurveTo(0, 10, size / 2, 6); ctx.stroke();
    } else if (tool === 'balloon') {
      ctx.beginPath(); ctx.arc(0, -4, size / 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, size / 3); ctx.lineTo(0, size / 2); ctx.stroke();
    } else if (tool === 'pin') {
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-size / 2, -size / 2); ctx.lineTo(size / 2, size / 2);
      ctx.moveTo(size / 2, -size / 2); ctx.lineTo(-size / 2, size / 2); ctx.stroke();
    } else if (tool === 'tnt') {
      ctx.fillStyle = PALETTE.tnt;
      ctx.fillRect(-size / 2 + 2, -size / 3, size - 4, size * 2 / 3);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold ${Math.floor(size / 2)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('T', 0, 1);
    } else if (tool === 'erase') {
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-size / 3, -size / 3); ctx.lineTo(size / 3, size / 3);
      ctx.moveTo(size / 3, -size / 3); ctx.lineTo(-size / 3, size / 3); ctx.stroke();
    } else if (tool === 'grab') {
      ctx.beginPath(); ctx.arc(0, -2, size / 3, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-size / 3, -2); ctx.lineTo(-size / 3, 4);
      ctx.moveTo(size / 3, -2); ctx.lineTo(size / 3, 4); ctx.stroke();
    }
    ctx.restore();
  }

  function drawToolbar(world, mouse) {
    const y0 = FIELD.height - TOOLBAR_H;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, y0, FIELD.width, TOOLBAR_H);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, y0, FIELD.width, 2);
    const buttonW = 92;
    const runW = 118;
    const totalW = TOOLS.length * buttonW + runW + 16;
    let x = (FIELD.width - totalW) / 2;
    for (const t of TOOLS) {
      const selected = world.state.tool === t.id;
      const hovered = mouse.x >= x && mouse.x < x + buttonW && mouse.y >= y0 && mouse.y < FIELD.height;
      ctx.fillStyle = selected ? '#2c3a55' : hovered ? '#232b3d' : 'transparent';
      ctx.beginPath();
      ctx.roundRect(x + 3, y0 + 5, buttonW - 6, TOOLBAR_H - 10, 8);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      drawToolIcon(t.id, x + buttonW / 2, y0 + 24, 22);
      ctx.fillStyle = selected ? PALETTE.text : PALETTE.muted;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${t.name}  [${t.key}]`, x + buttonW / 2, y0 + 50);
      x += buttonW;
    }
    // Run / pause button.
    const runX = x + 8;
    ctx.fillStyle = world.state.running ? '#7a2e22' : '#1f5c33';
    ctx.beginPath();
    ctx.roundRect(runX, y0 + 8, runW, TOOLBAR_H - 16, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(world.state.running ? '❚❚ PAUSE' : '▶  RUN', runX + runW / 2, y0 + 38);
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('[Space]', runX + runW / 2, y0 + 54);
  }

  function drawHud(world, best) {
    ctx.fillStyle = 'rgba(15,18,28,0.88)';
    ctx.fillRect(0, 0, FIELD.width, HUD_H);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 21px ${TITLE_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('HA LONG BAY RESCUE', 14, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText(world.state.mission.name, 14, 46);
    // Mission counters, big enough to read on a contact sheet.
    const m = world.state.mission;
    const total = world.state.workers.length;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(`⛑ ${world.state.rescued}/${total} RESCUED`, 640, 25);
    if (m.timeLimit > 0) {
      const t = Math.max(0, Math.ceil(world.state.timeLeft));
      ctx.fillStyle = t < 30 ? PALETTE.bad : PALETTE.text;
      ctx.fillText(`⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 640, 46);
    } else {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `12px ${FONT}`;
      ctx.fillText('no timer — free play', 640, 46);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    const budget = `Beams ${Math.max(0, (m.budget.beam ?? 0) - world.state.budgetUsed.beam)} · Ropes ${Math.max(0, (m.budget.rope ?? 0) - world.state.budgetUsed.rope)}`;
    ctx.fillText(m.budget.beam >= 999 ? 'Unlimited parts' : budget, 1266, 25);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`SCORE ${world.state.score}   BEST ${best}`, 1266, 46);
    // Objective line under the bar.
    if (world.state.time < world.state.messageUntil) {
      ctx.fillStyle = 'rgba(15,18,28,0.72)';
      const w = ctx.measureText(world.state.message).width + 28;
      ctx.beginPath();
      ctx.roundRect((FIELD.width - w) / 2, HUD_H + 8, w, 26, 13);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(world.state.message, FIELD.width / 2, HUD_H + 26);
    }
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10,12,20,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height - TOOLBAR_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 52px ${TITLE_FONT}`;
    ctx.fillText('HA LONG BAY RESCUE', FIELD.width / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('14 fishermen stranded · 12 beams · 8 ropes · 3 rafts · 2 cranes', FIELD.width / 2, 190);
    ctx.fillText('Build a bridge and lift them off the sinking pier before the storm surge.', FIELD.width / 2, 216);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('A physics sandbox: beams snap, ropes sag, rafts float, balloons lift, TNT breaks.', FIELD.width / 2, 250);
    // Mission cards.
    const cards = [
      { n: '1', name: 'THE GAP BRIDGE', desc: '6 fishermen · cart rescue · 12 beams' },
      { n: '2', name: 'THE CRANE LIFT', desc: '4 crates + 4 fishermen · winch · barge sinks' },
      { n: '3', name: 'THE STORM SURGE', desc: '14 fishermen · 3 islets · rising water' },
      { n: '0', name: 'FREE SANDBOX', desc: 'Unlimited parts · no timer · break things' },
    ];
    const cw = 250;
    const gap = 18;
    let x = (FIELD.width - (cards.length * cw + (cards.length - 1) * gap)) / 2;
    for (const c of cards) {
      const selected = world.state.missionId === Number(c.n);
      ctx.fillStyle = selected ? '#2c3a55' : 'rgba(23,28,40,0.92)';
      ctx.beginPath();
      ctx.roundRect(x, 300, cw, 130, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 26px ${TITLE_FONT}`;
      ctx.fillText(c.n, x + cw / 2, 340);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(c.name, x + cw / 2, 372);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(c.desc, x + cw / 2, 398);
      x += cw + gap;
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('Press 1 · 2 · 3 to pick a mission, 0 for sandbox — then build, press SPACE to run.', FIELD.width / 2, 480);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('Mouse builds · A/D drives the cart · W/S reels the crane · E grabs · R resets · H help', FIELD.width / 2, 506);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(`Best rescue so far: ${best} fishermen`, FIELD.width / 2, 540);
    }
  }

  function drawEndBanner(world) {
    if (!world.state.won && !world.state.lostMission) return;
    ctx.fillStyle = world.state.won ? 'rgba(20,80,40,0.88)' : 'rgba(90,25,20,0.88)';
    ctx.beginPath();
    ctx.roundRect(340, 240, 600, 130, 14);
    ctx.fill();
    ctx.strokeStyle = world.state.won ? PALETTE.good : PALETTE.bad;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = `bold 34px ${TITLE_FONT}`;
    ctx.fillText(world.state.won ? 'MISSION COMPLETE' : 'MISSION FAILED', 640, 292);
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText(
      `${world.state.rescued}/${world.state.workers.length} fishermen rescued · Score ${world.state.score}`,
      640, 326,
    );
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('Press R to try again · 1/2/3 for another mission', 640, 352);
  }

  function drawHelp(world) {
    ctx.fillStyle = 'rgba(10,12,20,0.92)';
    ctx.beginPath();
    ctx.roundRect(300, 120, 680, 380, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 22px ${TITLE_FONT}`;
    ctx.fillText('HOW TO PLAY', 340, 162);
    const lines = [
      'BUILD  Drag with Beam or Rope between joints and anchor bolts.',
      '       Beams snap when overloaded — watch for the red stress crack.',
      '       Ropes only hold tension; they sag and snap if stretched.',
      'DRIVE  A / D (or ← / →) drives the rescue cart when its wheels touch.',
      'CRANE  W / S reels the winch cable, E grabs and drops crates and men.',
      'FLOAT  Rafts ride the water; balloons lift anything tied to them.',
      'BREAK  TNT blasts joints apart. Erase refunds your beam budget.',
      'RUN    SPACE runs or pauses the physics. R resets the mission.',
      'GOAL   Rescue every fisherman: cart them home, crane them up,',
      '       or walk them across your bridge into the SAFE ZONE.',
    ];
    ctx.fillStyle = PALETTE.text;
    ctx.font = `14px ${FONT}`;
    lines.forEach((line, i) => ctx.fillText(line, 340, 196 + i * 28));
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press H to close this help.', 340, 196 + lines.length * 28 + 8);
  }

  function draw(world, screen, best, ui) {
    resize();
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    const time = ui.time;
    const phys = world.physics;
    drawSky(time);
    drawWater(time, phys.waterY);
    drawTerrain(phys.terrain);
    // Safe-zone marker on the home pier.
    const zone = world.state.mission.safeZone;
    if (zone) {
      ctx.fillStyle = 'rgba(88,214,141,0.9)';
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('▼ SAFE ZONE ▼', (zone.x0 + zone.x1) / 2, zone.y - 12);
      ctx.strokeStyle = 'rgba(88,214,141,0.7)';
      ctx.lineWidth = 2;
      ctx.strokeRect(zone.x0, zone.y - 8, zone.x1 - zone.x0, 8);
    }
    // Anchor bolts.
    for (const a of world.state.anchors) {
      ctx.fillStyle = '#d7dee8';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5f6d7d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x - 3, a.y);
      ctx.lineTo(a.x + 3, a.y);
      ctx.moveTo(a.x, a.y - 3);
      ctx.lineTo(a.x, a.y + 3);
      ctx.stroke();
    }
    // Ropes under beams so the ropes read as rigging.
    for (const r of phys.ropes) drawRope(r);
    for (const s of phys.sticks) {
      if (s.kind === 'beam' || s.kind === 'raft') drawBeam(s);
      else if (s.kind === 'chassis') {
        ctx.strokeStyle = PALETTE.beamSteel;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s.a.x, s.a.y);
        ctx.lineTo(s.b.x, s.b.y);
        ctx.stroke();
      }
    }
    // Free particles: balls, wheels, balloons, joints.
    for (const p of phys.particles) {
      if (p.kind === 'ball') {
        ctx.fillStyle = PALETTE.ball;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'wheel') {
        drawWheel(p);
      } else if (p.kind === 'balloon') {
        drawBalloon(p);
      } else if (p.kind === 'joint') {
        ctx.fillStyle = PALETTE.beamWoodDark;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'hook') {
        ctx.fillStyle = PALETTE.beamSteelDark;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Crates as quads, workers as little fishermen.
    for (const c of world.state.crates) {
      if (c.status !== 'delivered') drawCrate(c.corners);
      else {
        ctx.save();
        ctx.globalAlpha = 0.9;
        drawCrate(c.corners);
        ctx.restore();
      }
    }
    drawCart(world.state.cart);
    drawCrane(world.state.crane);
    for (const w of world.state.workers) drawWorker(w.p, w.status);
    drawFx(world.state.fx);
    drawGhost(ui.ghost);
    drawHud(world, best);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    if (ui.help) drawHelp(world);
    drawEndBanner(world);
    drawToolbar(world, ui.mouse);
    // Paused stamp, so a still frame says the game is waiting for the player.
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(15,18,28,0.8)';
      ctx.beginPath();
      ctx.roundRect(560, 300, 160, 44, 10);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('❚❚ PAUSED', 640, 328);
    }
  }

  return { draw };
}
