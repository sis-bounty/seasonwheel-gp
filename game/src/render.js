// Renderer: top-down world (track spline, kerbs, season patches, decorations,
// karts with drivers), weather per season, and a dense race HUD — position,
// lap counter, season wheel, standings, minimap, item slot, speed + drift
// meters — plus menu / pause / results screens. Canvas only, no assets.
import { SEASONS, TRACKS, KARTS, ITEMS, RACE_LENGTHS, FEATS, POINTS, COMBOS } from './data.js';

const W = 1280, H = 800;
function fmtTime(t) {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n] || 'th'); }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 16); ctx.fillStyle = 'rgba(13,20,38,' + alpha + ')'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = weight + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

export function draw(ctx, G) {
  G.clickRects = [];
  const season = SEASONS[G.seasonIdx] || SEASONS[0];
  ctx.fillStyle = season.sky; ctx.fillRect(0, 0, W, H);
  if (G.track) drawWorld(ctx, G, season);
  drawWeather(ctx, G, season);
  if (G.screen === 'menu') drawMenu(ctx, G, season);
  else {
    drawHud(ctx, G, season);
    if (G.screen === 'countdown') drawCountdown(ctx, G);
    if (G.screen === 'pause') drawPause(ctx, G);
    if (G.screen === 'results') drawResults(ctx, G);
  }
  drawBanner(ctx, G);
  drawPopups(ctx, G);
}

function worldTransform(ctx, G) {
  const shakeX = G.shake > 0 ? (Math.random() - 0.5) * 14 * G.shake : 0;
  const shakeY = G.shake > 0 ? (Math.random() - 0.5) * 14 * G.shake : 0;
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(G.cam.zoom, G.cam.zoom);
  ctx.translate(-G.cam.x, -G.cam.y);
}
function viewBounds(G) {
  const hw = W / 2 / G.cam.zoom + 160, hh = H / 2 / G.cam.zoom + 160;
  return { x0: G.cam.x - hw, x1: G.cam.x + hw, y0: G.cam.y - hh, y1: G.cam.y + hh };
}

function drawWorld(ctx, G, season) {
  const track = G.track, def = track.def, vb = viewBounds(G);
  ctx.save(); worldTransform(ctx, G);
  // Mown grass stripes.
  ctx.fillStyle = season.grass;
  ctx.fillRect(vb.x0, vb.y0, vb.x1 - vb.x0, vb.y1 - vb.y0);
  ctx.fillStyle = season.grass2;
  const stripe = 150;
  for (let x = Math.floor(vb.x0 / stripe) * stripe; x < vb.x1; x += stripe)
    if (Math.round(x / stripe) % 2 === 0) ctx.fillRect(x, vb.y0, stripe, vb.y1 - vb.y0);
  if (def.deco === 'harbour') { // sea along the east edge
    const grad = ctx.createLinearGradient(2150, 0, 2600, 0);
    grad.addColorStop(0, '#37b6e8'); grad.addColorStop(1, '#1479c9');
    ctx.fillStyle = grad; ctx.fillRect(2150, vb.y0, 700, vb.y1 - vb.y0);
    ctx.fillStyle = '#f7e3ac'; ctx.fillRect(2118, vb.y0, 34, vb.y1 - vb.y0);
  }
  if (def.deco === 'town') { ctx.fillStyle = 'rgba(40,36,80,0.18)'; ctx.fillRect(vb.x0, vb.y0, vb.x1 - vb.x0, vb.y1 - vb.y0); }

  for (const d of track.deco) if (d.x > vb.x0 && d.x < vb.x1 && d.y > vb.y0 && d.y < vb.y1) drawDeco(ctx, d, def, season, G.time);

  // Track ribbon: shoulder, kerbs, asphalt, edge lines, centre dashes.
  const path = (off = 0) => {
    ctx.beginPath();
    track.center.forEach((c, i) => {
      const x = c.x + c.nx * off, y = c.y + c.ny * off;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  path(); ctx.strokeStyle = def.deco === 'mesa' ? '#e8b57d' : '#e9e2cf'; ctx.lineWidth = def.width + 46; ctx.stroke();
  path(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = def.width + 26; ctx.stroke();
  path(); ctx.strokeStyle = def.kerb; ctx.lineWidth = def.width + 26;
  ctx.setLineDash([42, 42]); ctx.stroke(); ctx.setLineDash([]);
  path(); ctx.strokeStyle = def.asphalt; ctx.lineWidth = def.width; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = def.width - 34; ctx.stroke();
  for (const off of [-def.width / 2 + 7, def.width / 2 - 7]) {
    path(off); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.stroke();
  }
  path(); ctx.strokeStyle = 'rgba(255,235,160,0.75)'; ctx.lineWidth = 6; ctx.setLineDash([34, 40]); ctx.stroke(); ctx.setLineDash([]);

  drawStartLine(ctx, G);
  drawPatches(ctx, G, season);
  for (const pad of track.pads) drawBoostPad(ctx, pad, season, G.time);
  for (const c of track.coins) if (!c.taken) drawCoin(ctx, c, G.time);
  for (const b of track.boxes) if (b.active) drawItemBox(ctx, b, G.time);
  for (const h of G.hazards) drawAnchor(ctx, h);
  drawParticles(ctx, G, 'under');
  const sorted = [...G.racers].sort((a, b) => a.y - b.y);
  for (const r of sorted) drawKart(ctx, r, G.time);
  drawParticles(ctx, G, 'over');
  ctx.restore();
}

function drawStartLine(ctx, G) {
  const c = G.track.center[0], w = G.track.def.width;
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.angle);
  const cols = 8, rows = 3, cw = w / cols, ch = 15;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#14181f' : '#ffffff';
    ctx.fillRect(-ch * rows / 2 + j * ch, -w / 2 + i * cw, ch, cw);
  }
  // Gantry
  ctx.fillStyle = '#26304a';
  ctx.fillRect(-16, -w / 2 - 58, 32, 26); ctx.fillRect(-16, w / 2 + 32, 32, 26);
  const grad = ctx.createLinearGradient(0, -w / 2 - 44, 0, w / 2 + 44);
  grad.addColorStop(0, '#ff4d6d'); grad.addColorStop(0.5, '#ffd23f'); grad.addColorStop(1, '#2fbf71');
  ctx.fillStyle = grad; rr(ctx, -24, -w / 2 - 46, 48, w + 92, 12); ctx.fill();
  ctx.save(); ctx.rotate(Math.PI / 2);
  text(ctx, 'SEASONWHEEL GP', 0, 0, 23, '#17203a', 'center', 900);
  ctx.restore(); ctx.restore();
}

function drawPatches(ctx, G, season) {
  for (const p of G.track.patches[season.patch]) {
    ctx.save(); ctx.translate(p.x, p.y);
    if (season.patch === 'puddle') {
      ctx.fillStyle = 'rgba(80,170,255,0.55)';
      ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.62, p.seed, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(220,245,255,0.65)';
      ctx.beginPath(); ctx.ellipse(-p.r * 0.25, -p.r * 0.18, p.r * 0.42, p.r * 0.2, p.seed, 0, 6.29); ctx.fill();
    } else if (season.patch === 'ice') {
      ctx.fillStyle = 'rgba(190,235,255,0.8)';
      ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.66, p.seed, 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-p.r * 0.6, 0); ctx.lineTo(p.r * 0.5, -p.r * 0.3);
      ctx.moveTo(-p.r * 0.3, p.r * 0.35); ctx.lineTo(p.r * 0.65, p.r * 0.1); ctx.stroke();
    } else {
      const colors = season.patch === 'leaves' ? ['#e86a17', '#f4a259', '#c1440e', '#ffd23f'] : ['#ffb7d5', '#ff8fb8', '#fff0f6', '#ffd7e8'];
      for (let i = 0; i < 26; i++) {
        const a = p.seed * 7 + i * 2.399, d = p.r * Math.sqrt((i % 13) / 13);
        ctx.save(); ctx.translate(Math.cos(a) * d, Math.sin(a) * d * 0.66); ctx.rotate(a);
        ctx.fillStyle = colors[i % 4];
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 6, 0, 0, 6.29); ctx.fill(); ctx.restore();
      }
    }
    ctx.restore();
  }
}

function drawBoostPad(ctx, pad, season, time) {
  ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
  const glow = 0.75 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = season.id === 'bloom' ? 'rgba(255,111,165,' + glow + ')' : 'rgba(255,170,40,' + glow + ')';
  rr(ctx, -46, -58, 92, 116, 14); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const dx of [-24, 6]) {
    ctx.beginPath(); ctx.moveTo(dx, -34); ctx.lineTo(dx + 30, 0); ctx.lineTo(dx, 34);
    ctx.lineTo(dx + 14, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawCoin(ctx, c, time) {
  const squish = Math.abs(Math.cos(time * 4 + c.homeX * 0.01));
  ctx.save(); ctx.translate(c.x, c.y); ctx.scale(0.35 + squish * 0.65, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(2, 5, 17, 7, 0, 0, 6.29); ctx.fill();
  const grad = ctx.createRadialGradient(-5, -6, 3, 0, 0, 19);
  grad.addColorStop(0, '#fff3b0'); grad.addColorStop(1, '#f5a623');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#b97a0e'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '★', 0, 1, 20, '#fff8dc', 'center', 900);
  ctx.restore();
}

function drawItemBox(ctx, b, time) {
  const bob = Math.sin(time * 3.4 + b.spin) * 6;
  ctx.save(); ctx.translate(b.x, b.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 30 - bob, 30, 10, 0, 0, 6.29); ctx.fill();
  const hue = ['#ff4d6d', '#ffd23f', '#2fbf71', '#3fa7ff', '#8b5cf6'][Math.floor(time * 2 + b.spin) % 5];
  ctx.rotate(Math.sin(time * 2.2 + b.spin) * 0.14);
  const grad = ctx.createLinearGradient(-30, -30, 30, 30);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, hue); grad.addColorStop(1, '#26304a');
  ctx.shadowColor = hue; ctx.shadowBlur = 22;
  rr(ctx, -31, -31, 62, 62, 13); ctx.fillStyle = grad; ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, '?', 0, 2, 44, '#ffffff', 'center', 900);
  ctx.restore();
}

function drawAnchor(ctx, h) {
  ctx.save(); ctx.translate(h.x, h.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(2, 6, 26, 10, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#39424f'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-18, -12); ctx.lineTo(18, -12); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 2, 24, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -32, 8, 0, 6.29); ctx.stroke();
  ctx.restore();
}

function drawDeco(ctx, d, def, season, time) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(6, 12, 34, 12, 0, 0, 6.29); ctx.fill();
  if (def.deco === 'town' && d.kind === 0) { // house with lit windows
    ctx.fillStyle = '#f2e3c9'; rr(ctx, -38, -30, 76, 62, 6); ctx.fill();
    ctx.fillStyle = '#b5443c'; ctx.beginPath();
    ctx.moveTo(-46, -26); ctx.lineTo(0, -58); ctx.lineTo(46, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(-26, -12, 15, 17); ctx.fillRect(11, -12, 15, 17); ctx.fillRect(-8, 8, 16, 24);
  } else if (d.kind === 3) { // rock / cactus / lantern by theme
    if (def.deco === 'mesa') {
      ctx.strokeStyle = '#2e8b57'; ctx.lineWidth = 15; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(0, -34); ctx.stroke();
      ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(-22, -8); ctx.lineTo(-22, -26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(22, 2); ctx.lineTo(22, -18); ctx.stroke();
    } else if (def.deco === 'town') {
      ctx.strokeStyle = '#333a4d'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, -30); ctx.stroke();
      const glow = ctx.createRadialGradient(0, -38, 2, 0, -38, 34);
      glow.addColorStop(0, 'rgba(255,214,120,0.95)'); glow.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -38, 34, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffcf6e'; rr(ctx, -11, -50, 22, 26, 8); ctx.fill();
      ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 3; ctx.stroke();
    } else {
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath(); ctx.moveTo(-30, 16); ctx.lineTo(-14, -20); ctx.lineTo(16, -28); ctx.lineTo(32, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c3ccd4';
      ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(16, -28); ctx.lineTo(8, 2); ctx.lineTo(-18, 4); ctx.closePath(); ctx.fill();
    }
  } else { // tree: bamboo / palm / pine / blossom by theme + season tint
    ctx.fillStyle = '#7a4a21'; ctx.fillRect(-5, 0, 10, 26);
    const leaf = def.deco === 'bamboo' ? '#2f9e5f' : season.id === 'harvest' ? '#e07b24'
      : season.id === 'frost' ? '#bfe0d8' : season.id === 'bloom' ? '#5cb85c' : '#2e8b57';
    if (def.deco === 'bamboo') {
      ctx.strokeStyle = '#3aa655'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const dx of [-18, 0, 18]) { ctx.beginPath(); ctx.moveTo(dx, 24); ctx.lineTo(dx * 1.3, -62); ctx.stroke(); }
      ctx.fillStyle = leaf;
      for (const [x, y] of [[-26, -58], [0, -72], [26, -58], [-12, -44], [14, -44]]) {
        ctx.beginPath(); ctx.ellipse(x, y, 24, 11, x * 0.02, 0, 6.29); ctx.fill();
      }
    } else {
      for (const [x, y, r] of [[0, -34, 34], [-24, -14, 25], [24, -14, 25], [0, -8, 28]]) {
        ctx.fillStyle = leaf; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(-11, -42, 15, 0, 6.29); ctx.fill();
      if (season.id === 'bloom') {
        ctx.fillStyle = '#ffb7d5';
        for (let i = 0; i < 8; i++) { const a = d.seed + i * 2.4; ctx.beginPath(); ctx.arc(Math.cos(a) * 26, -24 + Math.sin(a) * 20, 5, 0, 6.29); ctx.fill(); }
      }
    }
  }
  ctx.restore();
}

function drawKart(ctx, r, time) {
  const hopLift = r.hopT > 0 ? Math.sin((0.85 - r.hopT) / 0.85 * Math.PI) * 34 : 0;
  ctx.save(); ctx.translate(r.x, r.y);
  // Shadow stays on the ground while hopping.
  ctx.fillStyle = 'rgba(0,0,0,' + (0.3 - hopLift * 0.004) + ')';
  ctx.beginPath(); ctx.ellipse(4, 12, 42 - hopLift * 0.3, 20 - hopLift * 0.14, r.heading, 0, 6.29); ctx.fill();
  ctx.translate(0, -hopLift);
  ctx.rotate(r.heading);
  const squash = 1 + hopLift * 0.004;
  ctx.scale(squash, squash);
  // Wheels
  ctx.fillStyle = '#171a21';
  for (const [x, y] of [[24, -25], [24, 25], [-26, -27], [-26, 27]]) {
    ctx.save(); ctx.translate(x, y); if (x > 0) ctx.rotate(r.steerVis * 0.42);
    rr(ctx, -13, -8, 26, 16, 6); ctx.fill();
    ctx.fillStyle = '#d7dde6'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#171a21'; ctx.restore();
  }
  // Body
  const grad = ctx.createLinearGradient(-40, -26, 44, 26);
  grad.addColorStop(0, r.accent); grad.addColorStop(0.3, r.color); grad.addColorStop(1, r.color);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(46, 0); ctx.quadraticCurveTo(44, -20, 22, -24); ctx.lineTo(-30, -25);
  ctx.quadraticCurveTo(-44, -22, -44, 0); ctx.quadraticCurveTo(-44, 22, -30, 25);
  ctx.lineTo(22, 24); ctx.quadraticCurveTo(44, 20, 46, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  // Nose stripe + number roundel
  ctx.fillStyle = r.accent; rr(ctx, 16, -7, 28, 14, 6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(28, 0, 11, 0, 6.29); ctx.fill();
  text(ctx, String(r.gridPos + 1), 28, 1, 15, '#17203a', 'center', 900);
  // Side pods
  ctx.fillStyle = r.accent; rr(ctx, -16, -29, 34, 9, 4); ctx.fill(); rr(ctx, -16, 20, 34, 9, 4); ctx.fill();
  // Seat + driver
  ctx.fillStyle = '#26304a'; rr(ctx, -24, -17, 34, 34, 10); ctx.fill();
  ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(-8, 0, 15, 0, 6.29); ctx.fill(); // suit
  ctx.fillStyle = r.helmet; ctx.beginPath(); ctx.arc(-6, 0, 14.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(-6, 0, 14.5, -0.7, 0.7); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17203a'; rr(ctx, 1, -10, 9, 20, 4); ctx.fill(); // visor
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; rr(ctx, 3, -8, 3.5, 7, 2); ctx.fill();
  // Steering wheel + arms
  ctx.strokeStyle = '#171a21'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(12, 0, 9, 0, 6.29); ctx.stroke();
  // Spoiler
  ctx.fillStyle = '#26304a'; rr(ctx, -48, -30, 11, 60, 5); ctx.fill();
  ctx.fillStyle = r.accent; rr(ctx, -48, -30, 11, 12, 5); ctx.fill(); rr(ctx, -48, 18, 11, 12, 5); ctx.fill();
  // Exhausts
  ctx.fillStyle = '#8b95a5'; ctx.beginPath(); ctx.arc(-42, -11, 5, 0, 6.29); ctx.arc(-42, 11, 5, 0, 6.29); ctx.fill();
  ctx.restore();

  // Bubble shield / rain cloud / name tag (screen-aligned)
  if (r.shieldT > 0) {
    ctx.save(); ctx.translate(r.x, r.y - hopLift);
    const g2 = ctx.createRadialGradient(-16, -20, 8, 0, 0, 62);
    g2.addColorStop(0, 'rgba(255,255,255,0.5)'); g2.addColorStop(0.75, 'rgba(120,210,255,0.16)'); g2.addColorStop(1, 'rgba(120,210,255,0.5)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(0, 0, 60, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(220,250,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }
  if (r.cloudT > 0) {
    ctx.save(); ctx.translate(r.x, r.y - 74 - hopLift);
    ctx.fillStyle = '#5b6b82';
    for (const [x, y, rad] of [[-26, 6, 22], [0, -6, 30], [27, 6, 22], [0, 10, 26]]) {
      ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = '#7fc4ff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const off = (time * 160 + i * 17) % 26;
      ctx.beginPath(); ctx.moveTo(i * 17, 26 + off); ctx.lineTo(i * 17 - 6, 40 + off); ctx.stroke();
    }
    ctx.restore();
  }
  if (!r.isPlayer) {
    ctx.save(); ctx.translate(r.x, r.y - 58 - hopLift);
    const label = r.position + ' ' + r.name;
    ctx.font = '800 17px "Segoe UI", Arial, sans-serif';
    const w = ctx.measureText(label).width + 22;
    rr(ctx, -w / 2, -14, w, 28, 14);
    ctx.fillStyle = 'rgba(13,20,38,0.72)'; ctx.fill();
    ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(-w / 2 + 14, 0, 7, 0, 6.29); ctx.fill();
    text(ctx, label, 8, 1, 17, '#ffffff', 'center', 800);
    ctx.restore();
  } else {
    // Player marker chevron
    const bob = Math.sin(time * 5) * 5;
    ctx.save(); ctx.translate(r.x, r.y - 76 - hopLift + bob);
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#17203a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(-17, -8); ctx.lineTo(17, -8); ctx.closePath();
    ctx.fill(); ctx.stroke();
    text(ctx, 'YOU', 0, -26, 19, '#ffd23f', 'center', 900);
    ctx.restore();
  }
}

function drawParticles(ctx, G, layer) {
  for (const p of G.particles) {
    const over = p.kind === 'confetti' || p.kind === 'spark';
    if ((layer === 'over') !== over) continue;
    const a = 1 - p.t / p.life;
    ctx.save(); ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.translate(p.x, p.y); ctx.rotate(p.t * 9 + p.s);
      ctx.fillRect(-p.s, -p.s / 2, p.s * 2, p.s);
    } else if (p.kind === 'splash') {
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.s * (1 + p.t * 2.4), p.s * 0.55, 0, 0, 6.29); ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.6 - p.t), 0, 6.29); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1 + p.t * 1.6), 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }
}

function drawWeather(ctx, G, season) {
  if (G.screen === 'menu' && season.id === 'bloom') return;
  ctx.save();
  const t = G.time;
  if (season.id === 'monsoon') {
    ctx.strokeStyle = 'rgba(190,225,255,0.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((i * 173 + t * 340) % (W + 120)) - 60;
      const y = ((i * 271 + t * 780) % (H + 80)) - 40;
      ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 30);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,70,120,0.13)'; ctx.fillRect(0, 0, W, H);
  } else if (season.id === 'frost') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 110; i++) {
      const x = ((i * 149 + Math.sin(t + i) * 26 + t * 36) % (W + 40)) - 20;
      const y = ((i * 211 + t * 92) % (H + 30)) - 15;
      ctx.beginPath(); ctx.arc(x, y, 2.6 + (i % 3), 0, 6.29); ctx.fill();
    }
  } else {
    const colors = season.id === 'harvest' ? ['#e86a17', '#f4a259', '#ffd23f'] : ['#ffb7d5', '#ff8fb8', '#fff0f6'];
    for (let i = 0; i < 54; i++) {
      const x = ((i * 197 + t * 64 + Math.sin(t * 1.7 + i) * 34) % (W + 60)) - 30;
      const y = ((i * 163 + t * 76) % (H + 40)) - 20;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 + i);
      ctx.fillStyle = colors[i % 3]; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(0, 0, 9, 5, 0, 0, 6.29); ctx.fill(); ctx.restore();
    }
    if (season.id === 'harvest') { ctx.fillStyle = 'rgba(255,150,50,0.08)'; ctx.fillRect(0, 0, W, H); }
  }
  ctx.restore();
}

// ---- HUD --------------------------------------------------------------------
function drawHud(ctx, G, season) {
  const p = G.player, lapsTotal = RACE_LENGTHS[G.lapsIdx].laps;
  const sorted = [...G.racers].sort((a, b) => a.position - b.position);
  // Position + lap (top-left)
  panel(ctx, 16, 14, 258, 118);
  text(ctx, 'POSITION', 36, 36, 16, '#9fb4d8', 'left', 800);
  text(ctx, ordinal(p.position), 36, 86, 54, '#ffd23f', 'left', 900);
  text(ctx, 'of 8', 36, 116, 16, '#9fb4d8', 'left', 700);
  text(ctx, 'LAP ' + Math.min(p.lap, lapsTotal) + '/' + lapsTotal, 256, 40, 27, '#ffffff', 'right', 900);
  const leader = sorted[0];
  const gapM = Math.round((leader.totalIdx - p.totalIdx) * (G.track.length / G.track.N) * 0.3);
  text(ctx, p.position === 1 ? 'LEADING!' : 'gap ' + gapM + 'm', 256, 72, 19, '#7bf1a8', 'right', 800);
  text(ctx, TRACKS[G.trackIdx].name, 256, 102, 16, '#9fb4d8', 'right', 700);
  if (G.screen === 'results') return;

  // Season wheel + timer (top-right)
  panel(ctx, 1000, 14, 264, 118);
  drawSeasonWheel(ctx, 1052, 73, 40, G.seasonIdx);
  text(ctx, 'SEASON', 1110, 40, 16, '#9fb4d8', 'left', 800);
  text(ctx, season.name + ' ' + season.icon, 1110, 66, 27, season.accent, 'left', 900);
  text(ctx, fmtTime(G.raceTime), 1110, 94, 24, '#ffffff', 'left', 800);
  text(ctx, 'best ' + fmtTime(G.stats ? G.stats.bestLap : Infinity), 1110, 116, 15, '#9fb4d8', 'left', 700);

  // Standings (right)
  panel(ctx, 1046, 144, 218, 8 * 31 + 40);
  text(ctx, G.mode === 'gp' ? 'RACE ' + (G.gpRound + 1) + '/4 · STANDINGS' : 'STANDINGS', 1062, 164, 16, '#9fb4d8', 'left', 800);
  sorted.forEach((r, i) => {
    const y = 192 + i * 31;
    if (r.isPlayer) { rr(ctx, 1054, y - 14, 202, 28, 8); ctx.fillStyle = 'rgba(255,210,63,0.24)'; ctx.fill(); }
    text(ctx, String(i + 1), 1068, y, 19, i === 0 ? '#ffd23f' : '#cfe0ff', 'center', 900);
    ctx.fillStyle = r.color; rr(ctx, 1084, y - 9, 20, 18, 5); ctx.fill();
    text(ctx, r.name + (r.isPlayer ? ' ★' : ''), 1112, y, 18, '#ffffff', 'left', 800);
    const gap = i === 0 ? '—' : Math.round((leader.totalIdx - r.totalIdx) * (G.track.length / G.track.N) * 0.3) + 'm';
    text(ctx, r.finished ? '🏁' : gap, 1250, y, 16, '#9fb4d8', 'right', 700);
  });

  drawMinimap(ctx, G);

  // Item slot (bottom-left, clickable)
  panel(ctx, 16, 646, 252, 138);
  const item = p.item ? ITEMS.find((i) => i.id === p.item) : null;
  text(ctx, 'ITEM  [E]', 36, 670, 17, '#9fb4d8', 'left', 800);
  if (p.roulette > 0) {
    const spin = ITEMS[Math.floor(G.time * 14) % ITEMS.length];
    text(ctx, spin.icon, 78, 722, 54, '#fff', 'center', 900);
    text(ctx, 'rolling…', 140, 722, 22, '#cfe0ff', 'left', 800);
  } else if (item) {
    rr(ctx, 34, 688, 84, 76, 14); ctx.fillStyle = item.color; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, item.icon, 76, 727, 46, '#fff', 'center', 900);
    text(ctx, item.name, 132, 706, 21, '#ffffff', 'left', 900);
    text(ctx, item.desc, 132, 734, 15, '#9fb4d8', 'left', 700);
  } else {
    rr(ctx, 34, 688, 84, 76, 14); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    text(ctx, '?', 76, 727, 44, '#9fb4d8', 'center', 900);
    text(ctx, 'Grab a ? box', 132, 716, 20, '#cfe0ff', 'left', 800);
  }
  text(ctx, '★ ' + p.coins + ' coins', 252, 670, 19, '#ffd23f', 'right', 900);
  G.clickRects.push({ x: 16, y: 646, w: 252, h: 138, action: () => G.actions.useItem() });

  // Speed + drift (bottom-right)
  panel(ctx, 1000, 646, 264, 138);
  const kmh = Math.round(Math.abs(p.speed) * 0.42);
  text(ctx, String(kmh), 1196, 706, 54, p.boostT > 0 ? '#ff8c2e' : '#ffffff', 'right', 900);
  text(ctx, 'km/h', 1204, 720, 19, '#9fb4d8', 'left', 800);
  // speed arc
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(1056, 712, 36, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
  ctx.strokeStyle = p.boostT > 0 ? '#ff8c2e' : '#2fbf71';
  ctx.beginPath(); ctx.arc(1056, 712, 36, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, Math.abs(p.speed) / 560)); ctx.stroke();
  text(ctx, 'DRIFT', 1020, 764, 16, '#9fb4d8', 'left', 800);
  rr(ctx, 1082, 754, 164, 18, 9); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  const charge = Math.min(1, p.driftCharge / 1.15);
  if (charge > 0) {
    rr(ctx, 1082, 754, 164 * charge, 18, 9);
    ctx.fillStyle = p.driftCharge >= 1.15 ? '#ffd23f' : '#3fa7ff'; ctx.fill();
  }
  if (p.boostT > 0) text(ctx, 'BOOST!', 1248, 668, 20, '#ff8c2e', 'right', 900);
  if (p.shieldT > 0) text(ctx, '🫧 shield', 1020, 668, 18, '#7fd8ff', 'left', 800);
  if (p.magnetT > 0) text(ctx, '🧲 magnet', 1020, 668, 18, '#c4a6ff', 'left', 800);

  text(ctx, 'WASD/arrows drive · SPACE drift · E item · mouse hold steers · P pause',
    640, 782, 16, 'rgba(255,255,255,0.85)', 'center', 700);
}

function drawSeasonWheel(ctx, cx, cy, rad, activeIdx) {
  SEASONS.forEach((s, i) => {
    const a0 = -Math.PI / 2 + i * Math.PI / 2 + 0.06, a1 = a0 + Math.PI / 2 - 0.12;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, i === activeIdx ? rad : rad - 7, a0, a1); ctx.closePath();
    ctx.fillStyle = s.accent; ctx.globalAlpha = i === activeIdx ? 1 : 0.42; ctx.fill();
    ctx.globalAlpha = 1;
    const mid = (a0 + a1) / 2;
    text(ctx, s.icon, cx + Math.cos(mid) * (rad - 16), cy + Math.sin(mid) * (rad - 16), 17, '#17203a', 'center', 900);
  });
  ctx.fillStyle = '#0d1426'; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 6.29); ctx.fill();
  text(ctx, '↻', cx, cy + 1, 17, '#ffd23f', 'center', 900);
}

function drawMinimap(ctx, G) {
  const x = 1046, y = 446, w = 218, h = 186;
  panel(ctx, x, y, w, h, 0.78);
  text(ctx, 'TRACK MAP', x + 16, y + 20, 15, '#9fb4d8', 'left', 800);
  const b = G.track.bounds;
  const sx = (w - 28) / (b.maxX - b.minX), sy = (h - 52) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + w / 2 - (b.minX + b.maxX) / 2 * s, oy = y + 34 + (h - 44) / 2 - (b.minY + b.maxY) / 2 * s;
  ctx.beginPath();
  G.track.center.forEach((c, i) => i === 0 ? ctx.moveTo(ox + c.x * s, oy + c.y * s) : ctx.lineTo(ox + c.x * s, oy + c.y * s));
  ctx.closePath();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#4a4f5e'; ctx.lineWidth = 6; ctx.stroke();
  const c0 = G.track.center[0];
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(ox + c0.x * s, oy + c0.y * s, 5, 0, 6.29); ctx.fill();
  for (const r of G.racers) {
    ctx.fillStyle = r.color; ctx.strokeStyle = r.isPlayer ? '#ffd23f' : '#17203a';
    ctx.lineWidth = r.isPlayer ? 3.4 : 2;
    ctx.beginPath(); ctx.arc(ox + r.x * s, oy + r.y * s, r.isPlayer ? 7 : 5.4, 0, 6.29); ctx.fill(); ctx.stroke();
  }
}

function drawCountdown(ctx, G) {
  const n = Math.ceil(G.countdown);
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,32,0.28)'; ctx.fillRect(0, 0, W, H);
  const label = G.countdown > 3 ? 'READY?' : String(Math.max(1, n));
  ctx.font = '900 138px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 18; ctx.strokeStyle = '#17203a';
  ctx.strokeText(label, 640, 308);
  ctx.fillStyle = '#ffd23f'; ctx.fillText(label, 640, 308);
  text(ctx, 'Hold W to launch · SPACE in corners to drift-charge a boost', 640, 420, 24, '#ffffff', 'center', 800);
  ctx.restore();
}

function drawBanner(ctx, G) {
  if (!G.banner) return;
  const a = Math.min(1, G.banner.t / 0.25, Math.max(0, (G.banner.dur - G.banner.t) / 0.4));
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a));
  const w = Math.min(980, Math.max(540, G.banner.text.length * 34 + 120, G.banner.sub.length * 11.6 + 90));
  panel(ctx, 640 - w / 2, 146, w, 96, 0.86);
  text(ctx, G.banner.text, 640, 182, 44, '#ffd23f', 'center', 900);
  text(ctx, G.banner.sub, 640, 220, 20, '#e8f1ff', 'center', 700);
  ctx.restore();
}
function drawPopups(ctx, G) {
  G.popups.forEach((p, i) => {
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - p.t / 2.2);
    ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(13,20,38,0.85)';
    const y = 292 + i * 40 - p.t * 16;
    ctx.strokeText(p.text, 640, y);
    ctx.fillStyle = p.color; ctx.fillText(p.text, 640, y);
    ctx.restore();
  });
}
function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(10,16,32,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 250, 400, 300, 0.94);
  text(ctx, 'PAUSED', 640, 310, 48, '#ffd23f', 'center', 900);
  text(ctx, 'P / Esc — resume', 640, 378, 24, '#ffffff', 'center', 800);
  text(ctx, 'R — restart race', 640, 420, 24, '#ffffff', 'center', 800);
  text(ctx, 'Q — quit to menu', 640, 462, 24, '#ffffff', 'center', 800);
  text(ctx, 'M — sound on/off', 640, 504, 24, '#ffffff', 'center', 800);
}

// ---- Menu -------------------------------------------------------------------
function drawMenu(ctx, G, season) {
  ctx.fillStyle = 'rgba(10,16,32,0.42)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 30, 26, 548, 748, 0.9);
  text(ctx, 'SEASONWHEEL', 304, 82, 62, '#ffd23f', 'center', 900);
  text(ctx, 'G P', 304, 134, 40, '#ff6fa5', 'center', 900);
  text(ctx, 'Every lap the season turns — and the track', 304, 182, 21, '#e8f1ff', 'center', 800);
  text(ctx, 'changes under your wheels.', 304, 208, 21, '#e8f1ff', 'center', 800);
  // Season strip
  SEASONS.forEach((s, i) => {
    const x = 58 + i * 128;
    rr(ctx, x, 232, 116, 74, 12); ctx.fillStyle = s.accent; ctx.fill();
    text(ctx, s.icon, x + 58, 256, 28, '#17203a', 'center', 900);
    text(ctx, s.name, x + 58, 286, 17, '#17203a', 'center', 900);
    if (i < 3) text(ctx, '›', x + 122, 269, 30, '#ffffff', 'center', 900);
  });
  text(ctx, 'Bloom petal pads · Monsoon puddles · Harvest leaves · Frost ice',
    304, 330, 17, '#9fb4d8', 'center', 700);
  text(ctx, '4 tracks × 8 karts × 6 items × 3 lengths = ' + COMBOS + ' races · 24 feats',
    304, 358, 18, '#7bf1a8', 'center', 900);

  const btn = (x, y, w, h, label, active, action, size = 20) => {
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.14)'; ctx.fill();
    if (active) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
    text(ctx, label, x + w / 2, y + h / 2 + 1, size, active ? '#17203a' : '#e8f1ff', 'center', 900);
    G.clickRects.push({ x, y, w, h, action });
  };
  text(ctx, 'MODE', 58, 398, 17, '#9fb4d8', 'left', 800);
  btn(58, 416, 240, 50, '🏆 GRAND PRIX (4)', G.mode === 'gp', () => { G.mode = 'gp'; }, 19);
  btn(312, 416, 240, 50, 'SINGLE RACE', G.mode === 'single', () => { G.mode = 'single'; }, 19);
  text(ctx, 'RACE LENGTH', 58, 496, 17, '#9fb4d8', 'left', 800);
  RACE_LENGTHS.forEach((r, i) => {
    btn(58 + i * 168, 514, 156, 50, r.name + ' · ' + r.laps, G.lapsIdx === i, () => { G.lapsIdx = i; }, 18);
  });
  btn(58, 588, 494, 74, '▶  START RACE', true, () => G.actions.beginFromMenu(), 32);
  text(ctx, 'WASD / arrows drive · SPACE drift · E use item', 304, 694, 18, '#e8f1ff', 'center', 800);
  text(ctx, 'Mouse: click menus, hold to steer · Feats ' + G.feats.size + ' / ' + FEATS.length,
    304, 724, 18, '#9fb4d8', 'center', 700);

  // Track cards (right top)
  text(ctx, 'TRACK', 618, 48, 18, '#ffffff', 'left', 900);
  TRACKS.forEach((t, i) => {
    const x = 618 + (i % 2) * 322, y = 66 + Math.floor(i / 2) * 148;
    panel(ctx, x, y, 310, 136, G.trackIdx === i && G.mode === 'single' ? 0.95 : 0.82);
    if (G.trackIdx === i) { rr(ctx, x, y, 310, 136, 16); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.stroke(); }
    text(ctx, (i + 1) + '. ' + t.name, x + 18, y + 28, 23, '#ffffff', 'left', 900);
    text(ctx, t.sub, x + 18, y + 56, 16, '#9fb4d8', 'left', 700);
    drawTrackPreview(ctx, G, t, x + 18, y + 70, 274, 54);
    G.clickRects.push({ x, y, w: 310, h: 136, action: () => { G.trackIdx = i; G.mode = 'single'; G.actions.refreshMenuTrack(); } });
  });
  // Kart roster (right bottom)
  text(ctx, 'YOUR KART', 618, 386, 18, '#ffffff', 'left', 900);
  KARTS.forEach((k, i) => {
    const x = 618 + (i % 4) * 160, y = 404 + Math.floor(i / 4) * 132;
    panel(ctx, x, y, 150, 120, 0.86);
    if (G.kartIdx === i) { rr(ctx, x, y, 150, 120, 16); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.stroke(); }
    // mini kart
    ctx.save(); ctx.translate(x + 75, y + 38); ctx.rotate(-0.5); ctx.scale(0.72, 0.72);
    ctx.fillStyle = '#171a21';
    for (const [wx, wy] of [[24, -25], [24, 25], [-26, -27], [-26, 27]]) { rr(ctx, wx - 13, wy - 8, 26, 16, 6); ctx.fill(); }
    ctx.fillStyle = k.color; rr(ctx, -44, -25, 90, 50, 16); ctx.fill();
    ctx.fillStyle = k.accent; rr(ctx, 14, -7, 30, 14, 6); ctx.fill();
    ctx.fillStyle = '#26304a'; rr(ctx, -24, -17, 34, 34, 10); ctx.fill();
    ctx.fillStyle = k.helmet; ctx.beginPath(); ctx.arc(-6, 0, 14.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#17203a'; rr(ctx, 1, -10, 9, 20, 4); ctx.fill();
    ctx.fillStyle = '#26304a'; rr(ctx, -48, -30, 11, 60, 5); ctx.fill();
    ctx.restore();
    text(ctx, k.driver, x + 75, y + 78, 20, '#ffffff', 'center', 900);
    text(ctx, k.kart, x + 75, y + 100, 14, '#9fb4d8', 'center', 700);
    G.clickRects.push({ x, y, w: 150, h: 120, action: () => { G.kartIdx = i; G.actions.refreshMenuTrack(); } });
  });
  const sel = KARTS[G.kartIdx];
  panel(ctx, 618, 676, 632, 98, 0.9);
  text(ctx, sel.driver + ' · ' + sel.kart, 640, 702, 23, '#ffd23f', 'left', 900);
  const bars = [['SPEED', sel.spd], ['ACCEL', sel.acc], ['HANDLING', sel.hnd], ['DRIFT', sel.dft]];
  bars.forEach(([label, v], i) => {
    const x = 640 + i * 156;
    text(ctx, label, x, 736, 14, '#9fb4d8', 'left', 800);
    for (let s = 0; s < 5; s++) {
      rr(ctx, x + s * 26, 748, 21, 12, 4);
      ctx.fillStyle = s < v ? '#2fbf71' : 'rgba(255,255,255,0.18)'; ctx.fill();
    }
  });
}

function drawTrackPreview(ctx, G, def, x, y, w, h) {
  const pts = def.points;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min(w / (maxX - minX), h / (maxY - minY));
  const ox = x + w / 2 - (minX + maxX) / 2 * s, oy = y + h / 2 - (minY + maxY) / 2 * s;
  ctx.beginPath();
  pts.forEach((p, i) => i === 0 ? ctx.moveTo(ox + p[0] * s, oy + p[1] * s) : ctx.lineTo(ox + p[0] * s, oy + p[1] * s));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = def.asphalt; ctx.lineWidth = 7; ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(ox + pts[0][0] * s, oy + pts[0][1] * s, 5, 0, 6.29); ctx.fill();
}

// ---- Results ------------------------------------------------------------------
function drawResults(ctx, G) {
  if (!G.results) return;
  const x = 748, y = 96, w = 492;
  panel(ctx, x, y, w, 608, 0.92);
  const pos = G.player.position;
  text(ctx, pos === 1 ? '🏆 YOU WIN!' : 'FINISH — ' + ordinal(pos), x + w / 2, y + 42, 40, '#ffd23f', 'center', 900);
  text(ctx, TRACKS[G.trackIdx].name + ' · ' + RACE_LENGTHS[G.lapsIdx].laps + ' laps · best lap ' + fmtTime(G.stats.bestLap),
    x + w / 2, y + 80, 18, '#9fb4d8', 'center', 700);
  G.results.forEach((res, i) => {
    const ry = y + 122 + i * 42;
    if (res.racer.isPlayer) { rr(ctx, x + 14, ry - 19, w - 28, 38, 10); ctx.fillStyle = 'rgba(255,210,63,0.24)'; ctx.fill(); }
    text(ctx, ordinal(i + 1), x + 52, ry, 22, i === 0 ? '#ffd23f' : '#cfe0ff', 'center', 900);
    ctx.fillStyle = res.racer.color; rr(ctx, x + 84, ry - 12, 30, 24, 6); ctx.fill();
    text(ctx, res.racer.name + (res.racer.isPlayer ? ' (YOU)' : ''), x + 128, ry, 22, '#ffffff', 'left', 900);
    text(ctx, res.racer.kart, x + 128, ry + 0, 0, '#fff', 'left', 700);
    text(ctx, fmtTime(res.time), x + w - 96, ry, 21, '#e8f1ff', 'right', 800);
    if (G.mode === 'gp') text(ctx, '+' + POINTS[i], x + w - 30, ry, 20, '#7bf1a8', 'right', 900);
  });
  let footY = y + 122 + 8 * 42 + 16;
  if (G.mode === 'gp') {
    const champIdx = G.gpPoints.indexOf(Math.max(...G.gpPoints));
    text(ctx, 'GP points — you ' + G.gpPoints[G.kartIdx] + ' · leader ' + KARTS[champIdx].driver + ' ' + G.gpPoints[champIdx],
      x + w / 2, footY, 19, '#7bf1a8', 'center', 800);
    footY += 34;
  }
  text(ctx, '★ ' + G.stats.coins + ' coins · ' + G.stats.driftBoosts + ' drift boosts · feats ' + G.feats.size + '/' + FEATS.length,
    x + w / 2, footY, 18, '#9fb4d8', 'center', 700);
  const label = G.mode === 'gp' && G.gpRound < 3 ? '▶ NEXT RACE: ' + TRACKS[G.gpRound + 1].name.toUpperCase() : '▶ BACK TO MENU';
  rr(ctx, x + 36, y + 608 - 76, w - 72, 56, 14); ctx.fillStyle = '#ffd23f'; ctx.fill();
  text(ctx, label, x + w / 2, y + 608 - 47, 23, '#17203a', 'center', 900);
  G.clickRects.push({ x: x + 36, y: y + 608 - 76, w: w - 72, h: 56, action: () => G.actions.nextAfterResults() });
}
