// Aurora Ridge Grand Prix — configuration: track shape, cars, race rules.
// All art, names and numbers here are original to this entry.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 3000;
export const WORLD_H = 2000;
export const TRACK_HALF_WIDTH = 66;
export const TOTAL_LAPS = 3;
export const CHECKPOINTS = 8;

// Control points of the Ridge circuit (closed loop, clockwise). The start
// straight is the long southern straight between points 0 and 1: a hairpin
// at the west end, S-curves through the pines in the north, and a fast
// lakeside sweeper on the east side.
export const CONTROL_POINTS = [
  [1050, 1660], [1650, 1660], [2150, 1600], [2520, 1380], [2560, 1020],
  [2380, 760], [2480, 470], [2100, 300], [1680, 380], [1420, 560],
  [1080, 380], [680, 420], [430, 700], [560, 1020], [380, 1300],
  [620, 1560],
];

// The four racers. Each has a distinct silhouette, colour and temperament.
export const RACERS = [
  { name: 'Comet',   driver: 'You',      color: '#2fd8ff', accent: '#e8fbff', shape: 'wedge',  topSpeed: 640, accel: 430, grip: 1.0,  skill: 1.0 },
  { name: 'Boulder', driver: 'Rokka',    color: '#ff7a2f', accent: '#ffe1c2', shape: 'box',    topSpeed: 600, accel: 470, grip: 1.06, skill: 0.94 },
  { name: 'Needle',  driver: 'Vex',      color: '#ff4fd8', accent: '#ffd7f6', shape: 'dart',   topSpeed: 665, accel: 400, grip: 0.94, skill: 0.97 },
  { name: 'Brick',   driver: 'Tomo',     color: '#a4e635', accent: '#f2ffd2', shape: 'hatch',  topSpeed: 615, accel: 440, grip: 1.02, skill: 0.92 },
];

export const PLAYER_INDEX = 0;

// Seeded RNG (mulberry32) so screenshots and replays are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
// Shortest signed angular difference, in (-PI, PI].
export function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
