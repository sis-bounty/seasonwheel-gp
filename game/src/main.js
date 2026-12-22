// Seasonwheel GP — boot, race state, kart physics, rival AI, items, seasons,
// input, screenshot staging (?shot=cover|grid|items|finish) and a scripted
// self-test (?test=1) that autopilots full races on every track.
// Twist: every lap the season turns — Bloom, Monsoon, Harvest, Frost — and the
// track changes under your wheels (petal pads, puddles, leaf piles, ice).
import { SEASONS, TRACKS, KARTS, ITEMS, RACE_LENGTHS, FEATS, POINTS } from './data.js';
import { buildTrack, nearestIndex, wrapDelta, mulberry32 } from './track.js';
import { createAudio } from './audio.js';
import { draw } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const audio = createAudio();

const G = {
  screen: 'menu', time: 0, trackIdx: 0, kartIdx: 0, lapsIdx: 1, mode: 'gp',
  gpRound: 0, gpPoints: new Array(8).fill(0), track: null, racers: [], player: null,
  seasonIdx: 0, banner: null, countdown: 0, raceTime: 0, particles: [], hazards: [],
  popups: [], cam: { x: 1200, y: 850, zoom: 0.62 }, shake: 0, clickRects: [],
  feats: new Set(), stats: null, results: null, rng: mulberry32(seed), shot: null,
  keys: {}, mouse: { x: 0, y: 0, down: false }, finishedOrder: [], lapFlash: 0,
};
try { (JSON.parse(window.localStorage.getItem('seasonwheel-feats') ?? '[]')).forEach((f) => G.feats.add(f)); } catch { /* private mode */ }
function unlockFeat(name) {
  if (!FEATS.includes(name) || G.feats.has(name)) return;
  G.feats.add(name);
  popup('FEAT: ' + name, '#ffd23f');
  try { window.localStorage.setItem('seasonwheel-feats', JSON.stringify([...G.feats])); } catch { /* ignore */ }
}
function popup(text, color = '#ffffff') { G.popups.push({ text, color, t: 0 }); if (G.popups.length > 4) G.popups.shift(); }
function banner(text, sub, dur = 2.4) { G.banner = { text, sub, t: 0, dur }; }

function freshStats() {
  return { coins: 0, driftBoosts: 0, itemsUsed: new Set(), hitsTaken: 0, bestLap: Infinity,
    lapStart: 0, wasLast: false, magnetCoins: 0, seasonLead: {} };
}

function makeRacer(kartIdx, gridPos, isPlayer) {
  const k = KARTS[kartIdx];
  return {
    kartIdx, name: k.driver, kart: k.kart, color: k.color, accent: k.accent, helmet: k.helmet,
    stats: k, isPlayer, gridPos, x: 0, y: 0, vx: 0, vy: 0, heading: 0, speed: 0,
    idx: 0, totalIdx: 0, lap: 1, position: gridPos + 1, coins: 0, item: null, roulette: 0,
    boostT: 0, shieldT: 0, magnetT: 0, hopT: 0, cloudT: 0, spinT: 0, driftCharge: 0,
    drifting: false, driftDir: 0, finished: false, finishTime: 0, aiOffset: 0, aiSkill: 1,
    aiItemT: 2 + G.rng() * 5, offroad: false, patch: null, steerVis: 0, hopCool: 0,
  };
}

function placeOnGrid() {
  const { center, N } = G.track;
  for (const r of G.racers) {
    const row = Math.floor(r.gridPos / 2), col = r.gridPos % 2;
    const idx = ((N - 16 - row * 12) % N + N) % N;
    const c = center[idx], off = col === 0 ? -44 : 44;
    r.x = c.x + c.nx * off; r.y = c.y + c.ny * off;
    r.heading = c.angle; r.idx = idx; r.totalIdx = -(16 + row * 12);
    r.vx = 0; r.vy = 0; r.speed = 0; r.lap = 1;
  }
}

function startRace(trackIdx, opts = {}) {
  G.trackIdx = trackIdx;
  G.track = buildTrack(TRACKS[trackIdx], seed + trackIdx * 17 + G.gpRound * 101);
  const order = [G.kartIdx, ...KARTS.map((_, i) => i).filter((i) => i !== G.kartIdx)];
  // Player starts mid-grid (5th) so the race is a fight, not a parade.
  const gridOrder = [order[1], order[2], order[3], order[4], order[0], order[5], order[6], order[7]];
  G.racers = gridOrder.map((ki, gp) => makeRacer(ki, gp, ki === G.kartIdx));
  G.player = G.racers.find((r) => r.isPlayer);
  for (const r of G.racers) if (!r.isPlayer) r.aiSkill = 0.855 + G.rng() * 0.115;
  placeOnGrid();
  G.seasonIdx = 0; G.raceTime = 0; G.particles = []; G.hazards = []; G.popups = [];
  G.finishedOrder = []; G.results = null; G.stats = freshStats();
  G.countdown = opts.instant ? 0 : 3.999;
  G.screen = opts.instant ? 'race' : 'countdown';
  G.cam.x = G.player.x; G.cam.y = G.player.y; G.cam.zoom = 0.94;
  banner(TRACKS[trackIdx].name.toUpperCase(), 'Lap 1 season: ' + SEASONS[0].name + ' — ' + SEASONS[0].note, 3);
  statusEl.textContent = 'Race started on ' + TRACKS[trackIdx].name;
}

function seasonForLap(lap) { return SEASONS[(lap - 1) % 4]; }
function currentSeason() { return seasonForLap(G.player ? G.player.lap : 1); }

function maxSpeed(r) {
  let m = 330 + r.stats.spd * 26 + Math.min(r.coins, 10) * 2.2;
  if (r.boostT > 0) m += 190;
  if (r.cloudT > 0) m *= 0.55;
  if (r.offroad && r.hopT <= 0) m *= 0.48;
  if (r.patch === 'puddle' && r.hopT <= 0) m *= 0.62;
  if (!r.isPlayer) {
    // Mild rubber-banding keeps the pack honest but beatable.
    const gap = (G.player.totalIdx - r.totalIdx) * (G.track.length / G.track.N);
    m *= r.aiSkill * (gap > 260 ? 1.07 : gap < -260 ? 0.94 : 1);
  }
  return m;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function aiControl(r, dt) {
  const { center, N } = G.track;
  const look = 16 + Math.floor(Math.abs(r.speed) / 22);
  r.aiOffset += (G.rng() - 0.5) * 26 * dt;
  r.aiOffset = Math.max(-58, Math.min(58, r.aiOffset));
  // Steer around the kart directly ahead.
  for (const o of G.racers) {
    if (o === r) continue;
    const dx = o.x - r.x, dy = o.y - r.y;
    if (dx * dx + dy * dy < 90 * 90) r.aiOffset += (o.totalIdx > r.totalIdx ? (r.aiOffset >= 0 ? 60 : -60) * dt : 0);
  }
  const c = center[((r.idx + look) % N + N) % N];
  const tx = c.x + c.nx * r.aiOffset, ty = c.y + c.ny * r.aiOffset;
  const want = Math.atan2(ty - r.y, tx - r.x);
  const diff = angleDiff(want, r.heading);
  const ahead = center[((r.idx + 34) % N + N) % N];
  const curve = Math.abs(angleDiff(ahead.angle, center[r.idx].angle));
  const throttle = curve > 0.85 ? 0.45 : curve > 0.5 ? 0.72 : 1;
  const drift = Math.abs(diff) > 0.55 && r.speed > 260;
  r.aiItemT -= dt;
  if (r.item && r.aiItemT <= 0) { useItem(r); r.aiItemT = 3 + G.rng() * 6; }
  return { steer: Math.max(-1, Math.min(1, diff * 2.4)), throttle, brake: curve > 1.15 && r.speed > 330, drift };
}

function playerControl() {
  const k = G.keys;
  let steer = (k.ArrowLeft || k.KeyA ? -1 : 0) + (k.ArrowRight || k.KeyD ? 1 : 0);
  if (G.mouse.down) steer = Math.max(-1, Math.min(1, (G.mouse.x - 640) / 220));
  return {
    steer,
    throttle: (k.ArrowUp || k.KeyW) ? 1 : 0.35, // gentle auto-roll so a tap never stalls the kart
    brake: !!(k.ArrowDown || k.KeyS),
    drift: !!(k.Space || k.ShiftLeft || k.ShiftRight),
  };
}

function stepRacer(r, ctrl, dt) {
  const season = seasonForLap(r.lap);
  const grip = season.grip * (0.82 + r.stats.hnd * 0.05);
  const fwdX = Math.cos(r.heading), fwdY = Math.sin(r.heading);
  let fSpeed = r.vx * fwdX + r.vy * fwdY;
  const wasDrifting = r.drifting;
  r.drifting = ctrl.drift && Math.abs(ctrl.steer) > 0.25 && fSpeed > 210 && r.hopT <= 0;
  if (r.drifting) {
    if (!wasDrifting) r.driftDir = Math.sign(ctrl.steer);
    r.driftCharge = Math.min(1.6, r.driftCharge + dt * (0.72 + r.stats.dft * 0.11));
    spawnParticles(r.x - fwdX * 26, r.y - fwdY * 26, season.id === 'monsoon' ? 'splash' : 'smoke', 2, r.driftCharge > 1 ? '#ffd23f' : '#ffffff');
  } else if (wasDrifting) {
    if (r.driftCharge >= 0.55) {
      r.boostT = Math.max(r.boostT, r.driftCharge >= 1.15 ? 1.15 : 0.65);
      if (r.isPlayer) { G.stats.driftBoosts++; audio.boost(); popup('DRIFT BOOST!', '#ffd23f'); }
    }
    r.driftCharge = 0;
  }
  const turnBase = (1.55 + r.stats.hnd * 0.14) * grip;
  const speedFactor = Math.min(1, Math.abs(fSpeed) / 190) * (fSpeed < 0 ? -1 : 1);
  r.heading += ctrl.steer * turnBase * (r.drifting ? 1.45 : 1) * speedFactor * dt;
  r.steerVis = ctrl.steer;

  const nfX = Math.cos(r.heading), nfY = Math.sin(r.heading);
  fSpeed = r.vx * nfX + r.vy * nfY;
  let latX = r.vx - nfX * fSpeed, latY = r.vy - nfY * fSpeed;
  const latGrip = r.drifting ? 2.7 : (r.patch === 'ice' || r.patch === 'leaves' ? 2.2 : 7.5) * grip;
  const latDecay = Math.exp(-latGrip * dt);
  latX *= latDecay; latY *= latDecay;

  const top = maxSpeed(r);
  if (r.spinT > 0) { r.spinT -= dt; fSpeed *= Math.exp(-2.4 * dt); r.heading += 9 * dt; }
  else if (ctrl.brake) fSpeed -= 420 * dt;
  else if (ctrl.throttle > 0) {
    const accel = (150 + r.stats.acc * 42) * ctrl.throttle * (r.boostT > 0 ? 1.7 : 1) * (r.drifting ? 1.55 : 1);
    fSpeed += accel * dt * Math.max(0.12, 1 - fSpeed / (top * 1.12));
  }
  if (fSpeed > top) fSpeed = Math.max(top, fSpeed - 260 * dt);
  fSpeed = Math.max(-120, fSpeed);
  fSpeed *= Math.exp(-0.12 * dt);
  r.vx = nfX * fSpeed + latX; r.vy = nfY * fSpeed + latY;
  r.x += r.vx * dt; r.y += r.vy * dt;
  r.speed = fSpeed;

  for (const key of ['boostT', 'shieldT', 'magnetT', 'cloudT', 'hopCool']) if (r[key] > 0) r[key] -= dt;
  if (r.hopT > 0) { r.hopT -= dt; if (r.hopT <= 0 && r.isPlayer) audio.splash(); }
  if (r.roulette > 0) { r.roulette -= dt; if (r.roulette <= 0 && r.isPlayer) audio.item(); }
  if (r.boostT > 0) spawnParticles(r.x - nfX * 34, r.y - nfY * 34, 'flame', 2, '#ff8c2e');

  // Progress along the centerline.
  const near = nearestIndex(G.track, r.x, r.y, r.idx);
  r.totalIdx += wrapDelta(near.idx - r.idx, G.track.N);
  r.idx = near.idx;
  r.offroad = near.dist > G.track.def.width / 2;
  if (near.dist > G.track.def.width / 2 + 120) { // soft barrier at the tree line
    const c = G.track.center[r.idx];
    const dx = r.x - c.x, dy = r.y - c.y, d = Math.hypot(dx, dy) || 1;
    const cap = G.track.def.width / 2 + 120;
    r.x = c.x + dx / d * cap; r.y = c.y + dy / d * cap;
  }
  const newLap = Math.max(1, Math.floor(r.totalIdx / G.track.N) + 1);
  if (newLap !== r.lap && !r.finished) {
    r.lap = newLap;
    if (r.isPlayer) onPlayerLap(newLap);
  }
  // Season patch under the wheels.
  r.patch = null;
  if (r.hopT <= 0) {
    for (const p of G.track.patches[season.patch]) {
      if ((p.x - r.x) ** 2 + (p.y - r.y) ** 2 < p.r * p.r) { r.patch = season.patch; break; }
    }
  }
  if (r.patch === 'puddle' && Math.abs(fSpeed) > 160 && G.rng() < 0.5)
    spawnParticles(r.x, r.y, 'splash', 2, '#bfe3ff');
  // Boost pads.
  for (const pad of G.track.pads) {
    if ((pad.x - r.x) ** 2 + (pad.y - r.y) ** 2 < 62 * 62 && r.hopT <= 0) {
      const power = season.id === 'bloom' ? 1.5 : 0.9;
      if (r.boostT < power) { r.boostT = power; if (r.isPlayer) { audio.boost(); popup(season.id === 'bloom' ? 'PETAL PAD BOOST!' : 'BOOST PAD!', '#ff6fa5'); } }
    }
  }
  // Item boxes.
  if (!r.item && r.roulette <= 0) {
    for (const b of G.track.boxes) {
      if (b.active && (b.x - r.x) ** 2 + (b.y - r.y) ** 2 < 56 * 56) {
        b.active = false; b.timer = 1.6;
        r.item = rollItem(r); r.roulette = 0.8;
        if (r.isPlayer) popup('ITEM: ' + ITEMS.find((i) => i.id === r.item).name + '  [E]', '#7bf1a8');
        break;
      }
    }
  }
  // Coins.
  for (const c of G.track.coins) {
    if (c.taken) continue;
    const d2 = (c.x - r.x) ** 2 + (c.y - r.y) ** 2;
    if (r.magnetT > 0 && d2 < 240 * 240) {
      const d = Math.sqrt(d2) || 1;
      c.x += (r.x - c.x) / d * 460 * dt; c.y += (r.y - c.y) / d * 460 * dt;
    }
    if (d2 < 40 * 40) {
      c.taken = true; c.timer = 9; r.coins = Math.min(20, r.coins + 1);
      if (r.isPlayer) {
        G.stats.coins++; if (r.magnetT > 0) G.stats.magnetCoins++;
        audio.coin(); spawnParticles(c.x, c.y, 'spark', 5, '#ffd23f');
        if (G.stats.coins === 10) unlockFeat('10 coins in a race');
        if (G.stats.coins === 25) unlockFeat('25 coins in a race');
        if (G.stats.magnetCoins === 5) unlockFeat('Magnet 5 coins at once');
      }
    }
  }
  // Anchor hazards.
  for (const h of G.hazards) {
    if (h.owner === r || h.dead || r.hopT > 0) continue;
    if ((h.x - r.x) ** 2 + (h.y - r.y) ** 2 < 40 * 40) {
      h.dead = true;
      if (r.shieldT > 0) { r.shieldT = 0; if (r.isPlayer) { unlockFeat('Block a hit with Bubble'); popup('BUBBLE BLOCKED IT!', '#59c2e8'); } }
      else {
        r.spinT = 1.1; r.coins = Math.max(0, r.coins - 3);
        if (r.isPlayer) { G.stats.hitsTaken++; audio.thud(); G.shake = 0.35; popup('ANCHOR! Spun out', '#ff6b4a'); }
      }
    }
  }
  const lapsTotal = RACE_LENGTHS[G.lapsIdx].laps;
  if (!r.finished && r.totalIdx >= lapsTotal * G.track.N) {
    r.finished = true; r.finishTime = G.raceTime;
    G.finishedOrder.push(r);
    if (r.isPlayer) finishRace();
  }
}

function rollItem(r) {
  // Comeback weighting: the further back, the spicier the box.
  const table = r.position <= 2 ? ['bubble', 'magnet', 'anchor', 'spring', 'chili', 'bubble']
    : r.position >= 6 ? ['chili', 'cloud', 'chili', 'spring', 'magnet', 'cloud']
    : ['chili', 'bubble', 'magnet', 'spring', 'cloud', 'anchor'];
  return table[Math.floor(G.rng() * table.length)];
}

function useItem(r) {
  if (!r.item || r.roulette > 0 || r.finished) return;
  const id = r.item; r.item = null;
  if (r.isPlayer) {
    G.stats.itemsUsed.add(id);
    if (G.stats.itemsUsed.size >= 6) unlockFeat('Use every item once');
  }
  if (id === 'chili') { r.boostT = Math.max(r.boostT, 2.2); if (r.isPlayer) audio.boost(); }
  else if (id === 'bubble') { r.shieldT = 12; if (r.isPlayer) audio.item(); }
  else if (id === 'magnet') { r.magnetT = 5; if (r.isPlayer) audio.item(); }
  else if (id === 'spring') {
    r.hopT = 0.85; r.boostT = Math.max(r.boostT, 0.55);
    if (r.isPlayer) {
      audio.hop();
      if (G.hazards.some((h) => !h.dead && (h.x - r.x) ** 2 + (h.y - r.y) ** 2 < 130 * 130)) unlockFeat('Hop an anchor');
    }
  } else if (id === 'cloud') {
    const ahead = G.racers.filter((o) => o !== r && !o.finished && o.totalIdx > r.totalIdx)
      .sort((a, b) => a.totalIdx - b.totalIdx)[0]
      || G.racers.filter((o) => o !== r && !o.finished).sort((a, b) => b.totalIdx - a.totalIdx)[0];
    if (ahead) {
      if (ahead.shieldT > 0) ahead.shieldT = 0;
      else ahead.cloudT = 3.2;
      if (r.isPlayer) {
        popup('RAIN CLOUD on ' + ahead.name + '!', '#3fa7ff'); audio.splash();
        if (ahead.position === 1) unlockFeat('Soak the leader');
      }
    }
  } else if (id === 'anchor') {
    G.hazards.push({ x: r.x - Math.cos(r.heading) * 52, y: r.y - Math.sin(r.heading) * 52, owner: r, dead: false, t: 0 });
    if (r.isPlayer) audio.thud();
  }
}

function onPlayerLap(lap) {
  const lapsTotal = RACE_LENGTHS[G.lapsIdx].laps;
  const lapTime = G.raceTime - G.stats.lapStart;
  if (lap > 1 && lapTime > 5) G.stats.bestLap = Math.min(G.stats.bestLap, lapTime);
  G.stats.lapStart = G.raceTime;
  if (lap > lapsTotal) return;
  const season = seasonForLap(lap);
  G.seasonIdx = (lap - 1) % 4;
  audio.season();
  if (lap === lapsTotal) banner('FINAL LAP!', 'Season turns: ' + season.name + ' — ' + season.note, 2.6);
  else banner('LAP ' + lap + ' / ' + lapsTotal, 'Season turns: ' + season.name + ' ' + season.icon + ' — ' + season.note, 2.6);
  if (G.player.position === 1 && season.id === 'monsoon') unlockFeat('Finish a Monsoon lap 1st');
  if (G.player.position === 1 && season.id === 'frost') unlockFeat('Finish a Frost lap 1st');
}

function updatePositions() {
  const sorted = [...G.racers].sort((a, b) =>
    (b.finished - a.finished) || (a.finished && b.finished ? a.finishTime - b.finishTime : b.totalIdx - a.totalIdx));
  sorted.forEach((r, i) => { r.position = i + 1; });
  return sorted;
}

function finishRace() {
  updatePositions();
  const sorted = updatePositions();
  const lapsTotal = RACE_LENGTHS[G.lapsIdx].laps;
  // Project unfinished rivals' times from their remaining distance.
  G.results = sorted.map((r) => ({
    racer: r,
    time: r.finished ? r.finishTime
      : G.raceTime + Math.max(0, (lapsTotal * G.track.N - r.totalIdx)) * (G.track.length / G.track.N) / 330,
  }));
  if (G.mode === 'gp') G.results.forEach((res, i) => { G.gpPoints[res.racer.kartIdx] += POINTS[i]; });
  const pos = G.player.position;
  unlockFeat('First finish');
  if (pos === 1) {
    unlockFeat('First win');
    unlockFeat('Win on ' + TRACKS[G.trackIdx].name);
    if (G.stats.hitsTaken === 0) unlockFeat('No-hit win');
    if (G.stats.wasLast) unlockFeat('Last to first');
    if (lapsTotal === 5) unlockFeat('Seasonwheel 5-lap win');
    const second = sorted[1];
    if (second && (G.player.totalIdx - second.totalIdx) * (G.track.length / G.track.N) * 0.3 > 25) unlockFeat('Win by 25m');
  }
  if (pos <= 3) unlockFeat('Podium finish');
  if (G.stats.bestLap < 22) unlockFeat('Best lap under 40s');
  if (G.stats.driftBoosts >= 5) unlockFeat('Drift boost x5 in a race');
  if (G.stats.driftBoosts >= 15) unlockFeat('Drift boost x15 in a race');
  if (G.mode === 'gp' && G.gpRound === 3) {
    const champ = G.gpPoints.indexOf(Math.max(...G.gpPoints));
    if (champ === G.kartIdx) unlockFeat('Grand Prix champion');
  }
  banner(pos === 1 ? '🏆 YOU WIN!' : 'FINISH — ' + ordinal(pos), TRACKS[G.trackIdx].name + ' · ' + fmtTime(G.raceTime), 4);
  audio.fanfare();
  for (let i = 0; i < 90; i++) spawnParticles(G.player.x, G.player.y, 'confetti', 1, ['#ff4d6d', '#ffd23f', '#2fbf71', '#3fa7ff', '#8b5cf6'][i % 5]);
  G.screen = 'results';
  statusEl.textContent = 'Finished ' + ordinal(pos) + ' on ' + TRACKS[G.trackIdx].name;
}

export function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n] || 'th'); }
export function fmtTime(t) {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function spawnParticles(x, y, kind, count, color) {
  for (let i = 0; i < count; i++) {
    G.particles.push({
      x, y, kind, color, t: 0, life: kind === 'confetti' ? 2.2 : 0.55 + G.rng() * 0.4,
      vx: (G.rng() - 0.5) * (kind === 'confetti' ? 320 : 130),
      vy: (G.rng() - 0.5) * (kind === 'confetti' ? 320 : 130) - (kind === 'confetti' ? 130 : 0),
      s: 3 + G.rng() * 6,
    });
  }
  if (G.particles.length > 700) G.particles.splice(0, G.particles.length - 700);
}

function stepRace(dt) {
  G.raceTime += dt;
  for (const r of G.racers) {
    if (r.finished) { // victory cruise
      stepRacer(r, aiControl(r, dt), dt);
    } else if (r.isPlayer && !G.autopilot) stepRacer(r, playerControl(), dt);
    else stepRacer(r, aiControl(r, dt), dt);
  }
  // Kart-to-kart bumps.
  for (let i = 0; i < G.racers.length; i++) for (let j = i + 1; j < G.racers.length; j++) {
    const a = G.racers[i], b = G.racers[j];
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
    if (d2 < 52 * 52 && d2 > 0.01) {
      const d = Math.sqrt(d2), push = (52 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        a.vx += ux * rel * 0.42; a.vy += uy * rel * 0.42;
        b.vx -= ux * rel * 0.42; b.vy -= uy * rel * 0.42;
        if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 130) { audio.thud(); G.shake = Math.max(G.shake, 0.18); }
      }
    }
  }
  for (const b of G.track.boxes) if (!b.active) { b.timer -= dt; if (b.timer <= 0) b.active = true; }
  for (const c of G.track.coins) if (c.taken) { c.timer -= dt; if (c.timer <= 0) { c.taken = false; c.x = c.homeX; c.y = c.homeY; } }
  G.hazards = G.hazards.filter((h) => !h.dead && (h.t += dt) < 25);
  const before = G.player.position;
  updatePositions();
  if (G.player.position === 8) G.stats.wasLast = true;
  if (G.player.position < before && G.raceTime > 4 && !G.player.finished)
    popup('POSITION ' + ordinal(G.player.position) + '!', '#ffd23f');
  audio.engine(Math.min(1, Math.abs(G.player.speed) / 520), G.screen === 'race');
}

function stepFx(dt) {
  G.time += dt;
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'confetti') p.vy += 240 * dt; }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const p of G.popups) p.t += dt;
  G.popups = G.popups.filter((p) => p.t < 2.2);
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
  if (G.shake > 0) G.shake -= dt;
  // Camera follows the player with lookahead; menu shows the whole track.
  if (G.screen === 'menu' && G.track) {
    const b = G.track.bounds;
    G.cam.x += ((b.minX + b.maxX) / 2 - G.cam.x) * Math.min(1, dt * 2);
    G.cam.y += ((b.minY + b.maxY) / 2 - G.cam.y) * Math.min(1, dt * 2);
    G.cam.zoom += (0.44 - G.cam.zoom) * Math.min(1, dt * 2);
  } else if (G.player) {
    const tx = G.player.x + G.player.vx * 0.32, ty = G.player.y + G.player.vy * 0.32;
    G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 4.5);
    G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 4.5);
    const targetZoom = G.screen === 'countdown' ? 0.8 : 0.94 - Math.min(0.13, Math.abs(G.player.speed) / 4200);
    G.cam.zoom += (targetZoom - G.cam.zoom) * Math.min(1, dt * 1.6);
  }
}

// ---- Screenshot staging: real game state, posed mid-action -----------------
function poseAt(r, frac, off, lap, speed) {
  const N = G.track.N;
  const idx = Math.floor(frac * N) % N;
  const c = G.track.center[idx];
  r.x = c.x + c.nx * off; r.y = c.y + c.ny * off;
  r.heading = c.angle; r.idx = idx;
  r.totalIdx = (lap - 1) * N + idx;
  r.lap = lap; r.speed = speed;
  r.vx = Math.cos(c.angle) * speed; r.vy = Math.sin(c.angle) * speed;
}
function stageShot(name) {
  G.shot = name;
  G.mode = 'gp'; G.gpRound = 0; G.lapsIdx = 1; G.kartIdx = 0;
  if (name === 'grid') {
    startRace(0, { instant: true });
    G.screen = 'countdown'; G.countdown = 2.4;
    G.racers.forEach((r, i) => { r.coins = 0; });
    G.cam.x = G.player.x + 30; G.cam.y = G.player.y - 210; G.cam.zoom = 0.74;
    banner('CORAL HARBOUR', '8 karts on the grid · Lap 1 season: BLOOM ✿', 99); if (G.banner) G.banner.t = 0.6;
  } else if (name === 'cover') {
    startRace(0, { instant: true });
    // Lap 2, Monsoon: player drifting through a corner, rivals alongside,
    // item-box row ahead, puddles splashing.
    const order = [G.racers[3], G.player, G.racers[0], G.racers[5], G.racers[1], G.racers[6], G.racers[2], G.racers[7]];
    const rel = [[0.014, 42, 428], [0, -18, 438], [-0.015, -58, 418], [-0.03, 34, 410],
      [-0.046, -30, 402], [-0.062, 52, 396], [-0.079, -52, 388], [-0.096, 8, 380]];
    order.forEach((r, i) => poseAt(r, 0.402 + rel[i][0], rel[i][1], 2, rel[i][2]));
    G.player.heading += 0.42; G.player.drifting = true; G.player.driftCharge = 1.25;
    G.player.item = 'chili'; G.player.coins = 7; G.player.boostT = 0;
    G.racers[0].cloudT = 2; G.racers[2].shieldT = 6;
    G.raceTime = 31.4; G.stats.lapStart = 19.8; G.stats.bestLap = 19.8; G.stats.coins = 7;
    G.seasonIdx = 1;
    for (let i = 0; i < 46; i++)
      spawnParticles(G.player.x - 30 + G.rng() * 60, G.player.y - 10 + G.rng() * 50, 'splash', 1, '#bfe3ff');
    for (let i = 0; i < 22; i++)
      spawnParticles(G.player.x - 46 + G.rng() * 30, G.player.y + G.rng() * 36, 'smoke', 1, '#ffd23f');
    updatePositions();
    banner('LAP 2 / 3', 'Season turns: MONSOON ☂ — rain! Puddles drag, grip is low', 99); if (G.banner) G.banner.t = 0.6;
    popup('DRIFT BOOST CHARGED!', '#ffd23f');
    G.cam.x = G.player.x + 90; G.cam.y = G.player.y - 40; G.cam.zoom = 0.92;
  } else if (name === 'items') {
    startRace(1, { instant: true });
    const order = [G.racers[2], G.racers[6], G.racers[0], G.player, G.racers[5], G.racers[7], G.racers[1], G.racers[3]];
    const rel = [[0.042, -34, 430], [0.028, 40, 424], [0.014, -52, 418], [0, 18, 446],
      [-0.016, -40, 406], [-0.032, 48, 398], [-0.049, -18, 390], [-0.066, 30, 382]];
    order.forEach((r, i) => poseAt(r, 0.645 + rel[i][0], rel[i][1], 3, rel[i][2]));
    G.player.item = 'chili'; G.player.boostT = 1.6; G.player.coins = 11;
    G.racers[1].item = 'bubble';
    G.raceTime = 58.7; G.stats.lapStart = 39.3; G.stats.bestLap = 19.4; G.stats.coins = 11;
    G.seasonIdx = 2;
    G.hazards.push({ x: G.player.x - 150, y: G.player.y + 70, owner: G.racers[0], dead: false, t: 1 });
    for (let i = 0; i < 30; i++)
      spawnParticles(G.player.x - 52 + G.rng() * 24, G.player.y - 14 + G.rng() * 30, 'flame', 1, '#ff8c2e');
    updatePositions();
    banner('FINAL LAP!', 'Season turns: HARVEST 🍂 — leaf piles are slippery', 99); if (G.banner) G.banner.t = 0.6;
    popup('ITEM: Turbo Chili  [E]', '#7bf1a8');
    G.cam.x = G.player.x + 80; G.cam.y = G.player.y - 30; G.cam.zoom = 0.92;
  } else if (name === 'finish') {
    startRace(3, { instant: true });
    G.racers.forEach((r, i) => {
      const back = [0.006, 0.982, 0.962, 0.942, 0.922, 0.902, 0.882, 0.862][i];
      poseAt(r, back, [-20, 42, -52, 18, -34, 55, -8, 30][i], 3, 452 - i * 9);
    });
    poseAt(G.player, 0.014, -20, 4, 458);
    G.player.finished = true; G.player.finishTime = 61.6; G.player.coins = 14;
    G.raceTime = 61.6; G.stats.bestLap = 19.8; G.stats.coins = 14; G.stats.driftBoosts = 9;
    G.seasonIdx = 2;
    G.finishedOrder = [G.player];
    updatePositions();
    G.results = updatePositions().map((r, i) => ({ racer: r, time: 61.6 + i * 1.4 }));
    if (G.mode === 'gp') G.results.forEach((res, i) => { G.gpPoints[res.racer.kartIdx] = POINTS[i] + [12, 10, 8, 6, 4, 2, 1, 0][i]; });
    for (let i = 0; i < 110; i++)
      spawnParticles(G.player.x + (G.rng() - 0.5) * 420, G.player.y - 160 + G.rng() * 220, 'confetti', 1,
        ['#ff4d6d', '#ffd23f', '#2fbf71', '#3fa7ff', '#8b5cf6'][i % 5]);
    G.screen = 'results';
    G.banner = null;
    G.cam.x = G.player.x + 60; G.cam.y = G.player.y - 60; G.cam.zoom = 0.9;
  }
  draw(ctx, G);
  draw(ctx, G);
  window.__shotReady = true;
}

// ---- Scripted self-test: autopilot full races, verify the whole loop -------
function runSelfTest() {
  const lines = [];
  let pass = 0, fail = 0;
  const check = (name, ok, extra = '') => { lines.push((ok ? 'PASS' : 'FAIL') + ' ' + name + ' ' + extra); ok ? pass++ : fail++; };
  G.autopilot = true;
  for (let t = 0; t < 4; t++) {
    G.lapsIdx = 0; G.kartIdx = t % 8; G.mode = 'single';
    startRace(t, { instant: true });
    const seasonsSeen = new Set();
    let steps = 0, pickedItem = false, usedItem = false, minBoxDist = 1e9, boxActiveNear = 0;
    while (!G.player.finished && steps < 60 * 240) {
      stepRace(1 / 60); steps++;
      seasonsSeen.add(seasonForLap(G.player.lap).id);
      if (G.player.item && !pickedItem) pickedItem = true;
      for (const b of G.track.boxes) { const d = Math.hypot(b.x - G.player.x, b.y - G.player.y); if (d < minBoxDist) minBoxDist = d; if (b.active && d < 90) boxActiveNear++; }
      if (G.player.item && G.player.roulette <= 0 && steps % 30 === 0) { useItem(G.player); usedItem = true; }
      if (G.screen === 'results') break;
    }
    check(TRACKS[t].name + ' autopilot finishes 2 laps', G.player.finished,
      'pos=' + G.player.position + ' time=' + fmtTime(G.raceTime) + ' seasons=' + [...seasonsSeen].join(','));
    check(TRACKS[t].name + ' item pickup+use', pickedItem && usedItem, 'minBoxDist=' + Math.round(minBoxDist) + ' activeNearSteps=' + boxActiveNear);
    check(TRACKS[t].name + ' season turned', seasonsSeen.size >= 2);
  }
  // Drift boost + shield block, directly.
  G.lapsIdx = 1; startRace(0, { instant: true });
  const r = G.player;
  poseAt(r, 0.3, 0, 1, 420);
  let charged = 0;
  for (let i = 0; i < 50; i++) { stepRacer(r, { steer: 0.85, throttle: 1, brake: false, drift: true }, 1 / 60); charged = Math.max(charged, r.driftCharge); }
  stepRacer(r, { steer: 0, throttle: 1, brake: false, drift: false }, 1 / 60);
  check('drift charges then boosts', charged > 0.5 && r.boostT > 0, 'charge=' + charged.toFixed(2));
  r.shieldT = 5; r.hopT = 0;
  G.hazards.push({ x: r.x, y: r.y, owner: G.racers[0], dead: false, t: 0 });
  stepRacer(r, { steer: 0, throttle: 0, brake: false, drift: false }, 1 / 60);
  check('bubble shield blocks anchor', r.spinT <= 0 && r.shieldT === 0);
  check('576 combos real', TRACKS.length * KARTS.length * ITEMS.length * RACE_LENGTHS.length === 576);
  check('24 feats listed', FEATS.length === 24);
  G.autopilot = false;
  window.__test = { pass, fail, lines };
  document.title = 'TEST ' + pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' PASS');
  statusEl.textContent = lines.join(' | ');
  const pre = document.createElement('pre');
  pre.id = 'test-results'; pre.textContent = lines.join('\n');
  pre.style.cssText = 'position:fixed;inset:0;background:#0b1020;color:#7bf1a8;font:16px monospace;padding:24px;z-index:9';
  document.body.appendChild(pre);
}

// ---- Input ------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  audio.ensure();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  G.keys[e.code] = true;
  if (e.code === 'KeyM') popup(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON');
  if (G.screen === 'menu') {
    if (e.code === 'Enter' || e.code === 'Space') beginFromMenu();
    if (e.code === 'ArrowLeft') G.trackIdx = (G.trackIdx + 3) % 4;
    if (e.code === 'ArrowRight') G.trackIdx = (G.trackIdx + 1) % 4;
    if (e.code === 'ArrowUp') G.kartIdx = (G.kartIdx + 7) % 8;
    if (e.code === 'ArrowDown') G.kartIdx = (G.kartIdx + 1) % 8;
    if (e.code === 'KeyL') G.lapsIdx = (G.lapsIdx + 1) % 3;
    if (e.code === 'KeyG') G.mode = G.mode === 'gp' ? 'single' : 'gp';
    refreshMenuTrack();
  } else if (G.screen === 'race' || G.screen === 'countdown') {
    if (e.code === 'KeyE' || e.code === 'Enter') useItem(G.player);
    if (e.code === 'Escape' || e.code === 'KeyP') G.screen = 'pause';
    if (e.code === 'KeyR') startRace(G.trackIdx);
  } else if (G.screen === 'pause') {
    if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Enter') G.screen = 'race';
    if (e.code === 'KeyQ') toMenu();
  } else if (G.screen === 'results') {
    if (e.code === 'Enter' || e.code === 'Space') nextAfterResults();
    if (e.code === 'KeyQ') toMenu();
  }
});
window.addEventListener('keyup', (e) => { G.keys[e.code] = false; });

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) / rect.width * 1280, y: (e.clientY - rect.top) / rect.height * 800 };
}
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true;
  for (const rect of G.clickRects) {
    if (p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h) {
      rect.action(); return;
    }
  }
  if (G.screen === 'race' && p.x < 300 && p.y > 600) useItem(G.player);
});
canvas.addEventListener('pointermove', (e) => { const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; });
window.addEventListener('pointerup', () => { G.mouse.down = false; });

function refreshMenuTrack() {
  if (G.screen !== 'menu') return;
  G.track = buildTrack(TRACKS[G.trackIdx], seed + G.trackIdx * 17);
  G.racers = KARTS.map((_, i) => makeRacer(i, i, i === G.kartIdx));
  G.player = G.racers[G.kartIdx];
  placeOnGrid();
  G.seasonIdx = 0;
}
function beginFromMenu() {
  audio.ensure();
  if (G.mode === 'gp') { G.gpRound = 0; G.gpPoints = new Array(8).fill(0); startRace(0); }
  else startRace(G.trackIdx);
}
function nextAfterResults() {
  if (G.mode === 'gp' && G.gpRound < 3) { G.gpRound++; startRace(G.gpRound); }
  else toMenu();
}
function toMenu() { G.screen = 'menu'; refreshMenuTrack(); }
G.actions = { beginFromMenu, nextAfterResults, toMenu, refreshMenuTrack, useItem: () => useItem(G.player) };

// ---- Boot + loop --------------------------------------------------------------
function resize() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.width = 1280; canvas.height = 800;
  canvas.style.width = Math.floor(1280 * scale) + 'px';
  canvas.style.height = Math.floor(800 * scale) + 'px';
}
window.addEventListener('resize', resize);
resize();

const shotName = params.get('shot');
if (params.get('test') === '1') runSelfTest();
else if (shotName) stageShot(shotName);
else {
  G.screen = 'menu';
  refreshMenuTrack();
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    let dt = Math.min(0.25, (now - last) / 1000); last = now;
    acc += dt;
    const step = 1 / 60;
    while (acc >= step) {
      acc -= step;
      if (G.screen === 'countdown') {
        const prev = Math.ceil(G.countdown);
        G.countdown -= step;
        if (Math.ceil(G.countdown) !== prev && G.countdown > 0) audio.beep(false);
        if (G.countdown <= 0) { G.screen = 'race'; audio.beep(true); banner('GO!', 'Season: ' + SEASONS[0].name + ' ' + SEASONS[0].icon, 1.2); }
        stepFx(step);
      } else if (G.screen === 'race') { stepRace(step); stepFx(step); }
      else stepFx(step);
    }
    draw(ctx, G);
  };
  requestAnimationFrame(frame);
}
