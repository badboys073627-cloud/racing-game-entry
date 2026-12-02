// Aurora Ridge Grand Prix — game loop, race state machine, lap timing and
// camera. Phases: title -> countdown -> racing -> results (with pause).
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, TOTAL_LAPS, RACERS, PLAYER_INDEX, clamp } from './config.js';
import { buildTrack, pointAtDistance } from './track.js';
import { makeCar, placeOnTrack, stepCar, aiControl, autopilotControl, resolveCollisions } from './cars.js';
import { createAudio } from './audio.js';
import { createInput, driveControl } from './input.js';
import { render, addSkidMark } from './render.js';
import { applyShotMode } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);

const track = buildTrack();
const audio = createAudio();
const input = createInput(canvas);

const world = {
  phase: 'title',
  track,
  cars: [],
  cam: { x: 0, y: 0, zoom: 0.85, w: VIEW_W / 0.85, h: VIEW_H / 0.85 },
  time: 0,
  raceTime: 0,
  countdownStep: 3,
  countdownT: 0,
  positions: [1, 2, 3, 4],
  lastLapFlash: 0,
  currentLapTime: 0,
  selectedCar: 0,
  mouse: { x: 0, y: 0 },
  carButtons: [],
  startButton: null,
  againButton: null,
  autopilot: params.get('autopilot') === '1',
  resultsDelay: 0,
  statusEl: document.getElementById('status'),
};

function gridOrder() {
  // Player's picked car leads the array; the other three follow.
  const order = [world.selectedCar];
  for (let i = 0; i < RACERS.length; i++) if (i !== world.selectedCar) order.push(i);
  return order;
}

function resetRace() {
  const order = gridOrder();
  world.cars = order.map((racerIdx, i) => {
    const def = RACERS[racerIdx];
    const car = makeCar(def, i, 0, 0);
    // Staggered grid: two rows behind the start line.
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -30 : 30;
    placeOnTrack(car, track, -24 - row * 62, side);
    car.lateral = side + (i === 1 ? 14 : i === 2 ? -18 : i === 3 ? 10 : 0);
    car._prevLap = 0;
    car.lapStartTime = 0;
    return car;
  });
  world.raceTime = 0;
  world.currentLapTime = 0;
  world.lastLapFlash = 0;
  world.resultsDelay = 0;
  world.positions = [1, 2, 3, 4];
  updatePositions();
}

function startRace() {
  resetRace();
  world.phase = 'countdown';
  world.countdownStep = 3;
  world.countdownT = 0;
  audio.unlock();
  audio.countdown(false);
}

function updatePositions() {
  const order = [...world.cars].sort((a, b) => b.dist - a.dist);
  order.forEach((car, i) => { world.positions[car.index] = i + 1; });
}

function recordLap(car) {
  const t = world.raceTime - car.lapStartTime;
  car.lapStartTime = world.raceTime;
  car.lastLap = t;
  car.lapTimes.push(t);
  if (car.bestLap === null || t < car.bestLap) car.bestLap = t;
  if (car.index === PLAYER_INDEX) {
    world.lastLapFlash = 3;
    audio.lap();
  }
}

function stepRace(dt) {
  world.raceTime += dt;
  const player = world.cars[PLAYER_INDEX];
  for (const car of world.cars) {
    let ctrl;
    if (car.index === PLAYER_INDEX && !world.autopilot) ctrl = driveControl(input);
    else if (car.index === PLAYER_INDEX) ctrl = autopilotControl(car, track, world.raceTime);
    else ctrl = aiControl(car, track, world.raceTime, player.dist);
    stepCar(car, track, dt, ctrl);
    if (car.lap > car._prevLap) {
      recordLap(car);
      car._prevLap = car.lap;
    }
    if (!car.finished && car.lap >= TOTAL_LAPS) {
      car.finished = true;
      car.finishTime = world.raceTime;
      if (car.index === PLAYER_INDEX) {
        audio.finish();
        world.resultsDelay = 1.4;
      }
    }
    if ((car.drifting || car.offTrack) && Math.abs(car.speed) > 120) {
      const bx = car.x - Math.cos(car.angle) * 18;
      const by = car.y - Math.sin(car.angle) * 18;
      addSkidMark(bx, by, car.angle);
    }
  }
  resolveCollisions(world.cars);
  updatePositions();
  world.currentLapTime = world.raceTime - player.lapStartTime;
  if (world.lastLapFlash > 0) world.lastLapFlash -= dt;
  // Engine + skid audio follow the player.
  audio.engine(clamp(Math.abs(player.speed) / 640, 0, 1), true);
  audio.skid(player.drifting || player.offTrack ? clamp(Math.abs(player.speed) / 640, 0, 1) : 0);
  if (world.resultsDelay > 0) {
    world.resultsDelay -= dt;
    if (world.resultsDelay <= 0 && player.finished) {
      world.phase = 'results';
      audio.engine(0, false);
      audio.skid(0);
    }
  }
  if (world.statusEl) {
    world.statusEl.textContent =
      `Lap ${Math.min(player.lap + 1, TOTAL_LAPS)} of ${TOTAL_LAPS}, position ${world.positions[0]} of 4, ` +
      `${Math.round(Math.abs(player.speed) * 0.32)} kilometres per hour.`;
  }
}

function updateCamera(dt) {
  const player = world.cars[PLAYER_INDEX];
  const cam = world.cam;
  let tx, ty;
  if (world.phase === 'title') {
    // Slow cinematic orbit around the circuit while on the title screen.
    const a = world.time * 0.07;
    tx = 1500 + Math.cos(a) * 620 - VIEW_W / 2 / cam.zoom;
    ty = 1000 + Math.sin(a) * 420 - VIEW_H / 2 / cam.zoom;
  } else if (player) {
    tx = player.x - VIEW_W / 2 / cam.zoom;
    ty = player.y - VIEW_H / 2 / cam.zoom;
  } else {
    tx = cam.x; ty = cam.y;
  }
  tx = clamp(tx, -40, WORLD_W - VIEW_W / cam.zoom + 40);
  ty = clamp(ty, -40, WORLD_H - VIEW_H / cam.zoom + 40);
  const k = world.phase === 'title' ? 0.6 * dt : 6 * dt;
  cam.x += (tx - cam.x) * Math.min(1, k);
  cam.y += (ty - cam.y) * Math.min(1, k);
}

function inBox(p, b) {
  return b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

function handleClicks() {
  const click = input.consumeClick();
  if (click) {
    audio.unlock();
    audio.click();
    if (world.phase === 'title') {
      for (const b of world.carButtons) {
        if (inBox(click, b)) { world.selectedCar = b.index; resetRace(); return; }
      }
      if (inBox(click, world.startButton)) { startRace(); return; }
    } else if (world.phase === 'results') {
      if (inBox(click, world.againButton)) { startRace(); return; }
    }
  }
  if (input.consumeAnyKey()) audio.unlock();
  if (world.phase === 'title' && input.pressed('Enter')) startRace();
  if (input.consumeCode('KeyM')) audio.toggleMute();
  if (input.consumeCode('KeyR') && (world.phase === 'racing' || world.phase === 'results' || world.phase === 'paused' || world.phase === 'countdown')) startRace();
  if (input.consumeCode('KeyP')) {
    if (world.phase === 'racing') world.phase = 'paused';
    else if (world.phase === 'paused') world.phase = 'racing';
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.time += dt;
  world.mouse.x = input.state.mouseX;
  world.mouse.y = input.state.mouseY;
  handleClicks();
  if (world.phase === 'countdown') {
    world.countdownT += dt;
    const step = 3 - Math.floor(world.countdownT / 0.7);
    if (step !== world.countdownStep && step >= 0) {
      world.countdownStep = step;
      audio.countdown(step === 0);
    }
    if (world.countdownT >= 2.1) {
      world.phase = 'racing';
      world.countdownStep = 0;
    }
  } else if (world.phase === 'racing') {
    stepRace(dt);
  }
  updateCamera(dt);
  render(ctx, world);
  requestAnimationFrame(frame);
}

// Fast-forward the race without rendering (screenshots + self-test).
function fastForward(seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    if (world.phase !== 'racing') break;
    if (world.cars[PLAYER_INDEX].finished && world.resultsDelay <= 0) break;
    stepRace(dt);
    world.time += dt;
  }
  updatePositions();
}

// Headless self-test hook: drives the whole race on autopilot and reports.
window.__game = {
  world, track, startRace, resetRace, fastForward,
  runSelfTest() {
    world.autopilot = true;
    startRace();
    world.phase = 'racing';
    fastForward(400);
    const player = world.cars[PLAYER_INDEX];
    const result = {
      finished: player.finished,
      finishTime: player.finishTime,
      laps: player.lap,
      bestLap: player.bestLap,
      lapTimes: player.lapTimes,
      positions: world.positions.slice(),
      cars: world.cars.map((c) => ({ driver: c.def.driver, lap: c.lap, dist: Math.round(c.dist), finished: c.finished, finishTime: c.finishTime })),
    };
    window.__testDone = true;
    window.__testResult = result;
    return result;
  },
};

resetRace();
applyShotMode(world, window.__game, params);
requestAnimationFrame(frame);
