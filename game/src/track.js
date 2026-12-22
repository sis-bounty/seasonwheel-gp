// Track geometry: a closed Catmull-Rom spline sampled into a centerline, plus
// the deterministic furniture of a race — item-box rows, coin arcs, boost pads,
// season patches (puddles / leaf piles / ice / petal drifts) and decorations
// scattered clear of the asphalt.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, seed) {
  const pts = def.points, n = pts.length, samples = [];
  const per = 36;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) samples.push(catmull(p0, p1, p2, p3, j / per));
  }
  const N = samples.length;
  const center = samples.map(([x, y], i) => {
    const [nx, ny] = samples[(i + 1) % N], [px, py] = samples[(i - 1 + N) % N];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx) };
  });
  let length = 0;
  for (let i = 0; i < N; i++) {
    const a = center[i], b = center[(i + 1) % N];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const rng = mulberry32(seed * 7919 + def.name.length * 131);
  const at = (frac, off) => {
    const c = center[Math.floor(frac * N) % N];
    return { x: c.x + c.nx * off, y: c.y + c.ny * off, angle: c.angle, idx: Math.floor(frac * N) % N };
  };

  // Item-box rows: five boxes across the road, four rows a lap.
  const boxes = [];
  for (const f of [0.16, 0.42, 0.66, 0.88]) for (const off of [-64, -32, 0, 32, 64]) {
    const p = at(f, off); boxes.push({ x: p.x, y: p.y, active: true, timer: 0, spin: rng() * 6.28 });
  }
  // Coin arcs.
  const coins = [];
  for (const [f, off] of [[0.08, -40], [0.3, 45], [0.54, -45], [0.78, 40], [0.95, 0]]) {
    for (let k = 0; k < 5; k++) {
      const p = at(f + k * 0.008, off + Math.sin(k / 4 * Math.PI) * 26);
      coins.push({ x: p.x, y: p.y, taken: false, timer: 0, vx: 0, vy: 0, homeX: p.x, homeY: p.y });
    }
  }
  // Boost pads (petal pads: stronger in Bloom).
  const pads = [0.24, 0.58, 0.82].map((f) => { const p = at(f, 0); return { x: p.x, y: p.y, angle: p.angle }; });
  // Season patches: one set per season, shown only in that season.
  const patches = { petals: [], puddle: [], leaves: [], ice: [] };
  for (const kind of Object.keys(patches)) {
    for (let k = 0; k < 7; k++) {
      const p = at(0.05 + rng() * 0.92, (rng() - 0.5) * (def.width - 90));
      patches[kind].push({ x: p.x, y: p.y, r: 44 + rng() * 34, seed: rng() * 10 });
    }
  }
  // Decorations clear of the road.
  const deco = [];
  let guard = 0;
  while (deco.length < 150 && guard++ < 4000) {
    const x = 60 + rng() * 2320, y = 60 + rng() * 1580;
    let clear = true;
    for (let i = 0; i < N; i += 6) {
      const c = center[i];
      if ((c.x - x) ** 2 + (c.y - y) ** 2 < (def.width / 2 + 66) ** 2) { clear = false; break; }
    }
    if (clear) deco.push({ x, y, kind: Math.floor(rng() * 4), s: 0.75 + rng() * 0.8, seed: rng() * 10 });
  }
  const bounds = { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
  for (const c of center) {
    bounds.minX = Math.min(bounds.minX, c.x); bounds.maxX = Math.max(bounds.maxX, c.x);
    bounds.minY = Math.min(bounds.minY, c.y); bounds.maxY = Math.max(bounds.maxY, c.y);
  }
  return { def, center, N, length, boxes, coins, pads, patches, deco, bounds, at };
}

// Nearest centerline index near a racer's last index (window search, wraps).
export function nearestIndex(track, x, y, lastIdx) {
  const { center, N } = track;
  let best = lastIdx, bestD = Infinity;
  for (let d = -46; d <= 46; d++) {
    const i = ((lastIdx + d) % N + N) % N;
    const c = center[i];
    const dist = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (dist < bestD) { bestD = dist; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bestD) };
}

export function wrapDelta(delta, N) {
  if (delta > N / 2) return delta - N;
  if (delta < -N / 2) return delta + N;
  return delta;
}
