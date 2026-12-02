// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled into a dense centreline with cumulative distances, plus the
// checkpoint gates and nearest-point queries the race logic needs.
import { CONTROL_POINTS, TRACK_HALF_WIDTH, CHECKPOINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  const SEGMENTS = 42; // samples per control-point span
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < SEGMENTS; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SEGMENTS));
    }
  }
  // Cumulative distance along the loop, and heading at each sample.
  const dist = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1], b = samples[i % samples.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalLength = dist[samples.length];
  const headings = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // Curvature ahead: how sharply the track turns in the next stretch.
  const curvature = samples.map((_, i) => {
    let turn = 0;
    for (let k = 1; k <= 24; k++) {
      turn += Math.abs(angleBetween(headings[i], headings[(i + k) % samples.length]));
    }
    return turn;
  });
  function angleBetween(a, b) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  return {
    samples, dist, headings, curvature,
    count: samples.length,
    length: totalLength,
    halfWidth: TRACK_HALF_WIDTH,
    // Checkpoint distances: 8 gates spread evenly around the loop.
    checkpoints: Array.from({ length: CHECKPOINTS }, (_, i) => (totalLength * (i + 1)) / CHECKPOINTS),
  };
}

// Nearest centreline sample to (x, y). Searches a window around the last
// known index (cars move continuously), with a full scan as fallback.
export function nearestSample(track, x, y, hint = 0) {
  const { samples, count } = track;
  let best = hint, bestD = Infinity;
  const WINDOW = 60;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (((hint + k) % count) + count) % count;
    const dx = samples[i][0] - x, dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the window found nothing close, the car jumped: scan everything.
  if (bestD > 400 * 400) {
    for (let i = 0; i < count; i++) {
      const dx = samples[i][0] - x, dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

// Point on the centreline at an absolute (possibly wrapped) distance.
export function pointAtDistance(track, d) {
  const { samples, dist, count } = track;
  const total = track.length;
  let dd = ((d % total) + total) % total;
  let lo = 0, hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] <= dd) lo = mid + 1; else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const segLen = dist[i + 1] - dist[i] || 1;
  const t = (dd - dist[i]) / segLen;
  const a = samples[i], b = samples[(i + 1) % count];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, track.headings[i]];
}
