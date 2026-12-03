// track.js — Sunset Loop: a closed Catmull-Rom circuit and everything drawn
// from it: the sampled racing line, the road ribbon and kerbs, the chequered
// start line, the trees, tyre stacks and grandstands, and the minimap.
// The control points are fixed; the rest is derived at load time.

import { mulberry32 } from './rng.js';

export const ROAD_HALF = 62;

const CONTROL = [
  [420, 1290],
  [900, 1440],
  [1480, 1440],
  [1980, 1300],
  [2240, 900],
  [2120, 520],
  [1620, 350],
  [1080, 300],
  [660, 460],
  [480, 820],
];

const SPAN_SAMPLES = 48;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

// Dense polyline along the closed spline, with cumulative distance.
export const SAMPLES = [];
{
  const n = CONTROL.length;
  let dist = 0;
  let prev = null;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SPAN_SAMPLES; j += 1) {
      const t = j / SPAN_SAMPLES;
      const x = catmull(p0[0], p1[0], p2[0], p3[0], t);
      const y = catmull(p0[1], p1[1], p2[1], p3[1], t);
      if (prev) dist += Math.hypot(x - prev.x, y - prev.y);
      SAMPLES.push({ x, y, dist, angle: 0 });
      prev = { x, y };
    }
  }
  const first = SAMPLES[0];
  dist += Math.hypot(first.x - prev.x, first.y - prev.y);
  for (let i = 0; i < SAMPLES.length; i += 1) {
    const a = SAMPLES[i];
    const b = SAMPLES[(i + 1) % SAMPLES.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  SAMPLES.totalLength = dist;
}

export const TRACK_LENGTH = SAMPLES.totalLength;

// Point on the racing line `d` px past the start line, with its heading.
export function pointAt(d) {
  const s = ((d % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let lo = 0;
  let hi = SAMPLES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (SAMPLES[mid].dist < s) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const a = SAMPLES[i];
  const b = SAMPLES[(i + 1) % SAMPLES.length];
  const span = ((b.dist - a.dist + TRACK_LENGTH) % TRACK_LENGTH) || 1;
  const t = Math.min(1, Math.max(0, (s - a.dist) / span));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
  };
}

// Closest racing-line sample to a world point (coarse scan, then refine).
export function nearest(x, y) {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < SAMPLES.length; i += 4) {
    const dx = SAMPLES[i].x - x;
    const dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  for (let k = -4; k <= 4; k += 1) {
    const i = (best + k + SAMPLES.length) % SAMPLES.length;
    const dx = SAMPLES[i].x - x;
    const dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = SAMPLES[best];
  return { s: p.dist, dist: Math.sqrt(bestD), angle: p.angle };
}

function edgePoints(side) {
  return SAMPLES.map((p) => ({
    x: p.x + -Math.sin(p.angle) * ROAD_HALF * side,
    y: p.y + Math.cos(p.angle) * ROAD_HALF * side,
  }));
}

const EDGE_LEFT = edgePoints(1);
const EDGE_RIGHT = edgePoints(-1);

// ---- decorations (seeded, so the circuit looks the same every run) ----
const DECOR = (() => {
  const rng = mulberry32(20261203);
  const trees = [];
  for (let i = 0; i < 140 && trees.length < 90; i += 1) {
    const x = 80 + rng() * 2440;
    const y = 80 + rng() * 1560;
    if (nearest(x, y).dist > ROAD_HALF + 70) {
      trees.push({ x, y, r: 15 + rng() * 15, tone: rng() });
    }
  }
  const speckles = [];
  for (let i = 0; i < 520; i += 1) {
    speckles.push({ x: rng() * 2600, y: rng() * 1750, r: 1 + rng() * 2.5 });
  }
  // Tyre stacks guarding four corners (outside edge, three tyres each).
  const stacks = [0.16, 0.40, 0.62, 0.85].map((f) => {
    const p = pointAt(TRACK_LENGTH * f);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    return { x: p.x + nx * (ROAD_HALF + 26), y: p.y + ny * (ROAD_HALF + 26), angle: p.angle };
  });
  // Grandstand beside the start straight.
  const start = pointAt(0);
  const sx = -Math.sin(start.angle);
  const sy = Math.cos(start.angle);
  const stand = {
    x: start.x + sx * (ROAD_HALF + 120),
    y: start.y + sy * (ROAD_HALF + 120),
    angle: start.angle,
  };
  return { trees, speckles, stacks, stand };
})();

function tracePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

export function drawGround(ctx) {
  ctx.fillStyle = '#2c7a35';
  ctx.fillRect(-300, -300, 3200, 2400);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (const s of DECOR.speckles) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (const s of DECOR.speckles) {
    if ((s.x | 0) % 3 === 0) {
      ctx.beginPath();
      ctx.arc(s.x + 6, s.y + 4, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawRoad(ctx) {
  // Asphalt ribbon.
  tracePath(ctx, SAMPLES);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.strokeStyle = '#3d414d';
  ctx.stroke();
  tracePath(ctx, SAMPLES);
  ctx.lineWidth = ROAD_HALF * 2 - 18;
  ctx.strokeStyle = '#464c5b';
  ctx.stroke();
  // Red/white kerbs on both edges.
  for (const edge of [EDGE_LEFT, EDGE_RIGHT]) {
    tracePath(ctx, edge);
    ctx.lineWidth = 10;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = 0;
    ctx.strokeStyle = '#d23b2e';
    ctx.stroke();
    tracePath(ctx, edge);
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = 26;
    ctx.strokeStyle = '#f2f2f2';
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // White edge lines.
  for (const edge of [EDGE_LEFT, EDGE_RIGHT]) {
    tracePath(ctx, edge);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
  }
  // Chequered start/finish line.
  const p = pointAt(0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cols = 8;
  const cell = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-8 + r * 8, -ROAD_HALF + c * cell, 8, cell);
    }
  }
  ctx.restore();
}

export function drawDecor(ctx) {
  // Grandstand.
  const st = DECOR.stand;
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(st.angle);
  ctx.fillStyle = '#20242e';
  ctx.fillRect(-130, -34, 260, 68);
  ctx.fillStyle = '#e8590c';
  ctx.fillRect(-124, -28, 248, 16);
  ctx.fillStyle = '#ffd43b';
  ctx.fillRect(-124, -8, 248, 16);
  ctx.fillStyle = '#f8f9fa';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSET LOOP  •  APEX RUSH', 0, 44);
  ctx.restore();
  // Tyre stacks.
  for (const s of DECOR.stacks) {
    for (let k = 0; k < 3; k += 1) {
      ctx.fillStyle = '#15181f';
      ctx.beginPath();
      ctx.arc(s.x + (k - 1) * 15, s.y + (k % 2) * 8, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3f4a';
      ctx.beginPath();
      ctx.arc(s.x + (k - 1) * 15, s.y + (k % 2) * 8, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Trees (trunk shadow, then two-tone canopy).
  for (const t of DECOR.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(t.x + 5, t.y + 7, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.tone > 0.5 ? '#1f6b2a' : '#2a8a3a';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawMinimap(ctx, cars, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of SAMPLES) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const scale = Math.min((w - 16) / (maxX - minX), (h - 16) / (maxY - minY));
  const ox = x + (w - (maxX - minX) * scale) / 2;
  const oy = y + (h - (maxY - minY) * scale) / 2;
  const mapX = (px) => ox + (px - minX) * scale;
  const mapY = (py) => oy + (py - minY) * scale;
  ctx.beginPath();
  ctx.moveTo(mapX(SAMPLES[0].x), mapY(SAMPLES[0].y));
  for (let i = 1; i < SAMPLES.length; i += 1) ctx.lineTo(mapX(SAMPLES[i].x), mapY(SAMPLES[i].y));
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e8ecf4';
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.y), car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }
  ctx.restore();
}
