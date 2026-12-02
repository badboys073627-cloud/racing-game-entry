// Car physics and AI driving. One model for the player and the rivals:
// arcade handling with speed-sensitive steering, off-track drag, drift
// when steering hard at speed, and simple circle collision between cars.
import { clamp, angleDiff } from './config.js';
import { nearestSample, pointAtDistance } from './track.js';

export function makeCar(def, index, startDist, lateral) {
  return {
    def, index,
    x: 0, y: 0, angle: 0,
    speed: 0,           // px/s along the heading
    steerVisual: 0,     // smoothed steering for the drawn wheels/body roll
    dist: startDist,    // unwrapped distance along the centreline
    sampleIndex: 0,
    offTrack: false,
    drifting: false,
    lap: 0,
    lapStartTime: 0,
    lapTimes: [],
    bestLap: null,
    lastLap: null,
    finished: false,
    finishTime: null,
    nextCheckpoint: 0,  // index into track.checkpoints
    checkpointsHit: 0,
    wrongWay: false,
    lateral,            // AI lane offset in px
    aiSkill: def.skill,
    aiBrake: 0,
    skidTime: 0,
  };
}

export function placeOnTrack(car, track, dist, lateral) {
  const [x, y, heading] = pointAtDistance(track, dist);
  const nx = -Math.sin(heading), ny = Math.cos(heading);
  car.x = x + nx * lateral;
  car.y = y + ny * lateral;
  car.angle = heading;
  car.dist = dist;
  car.sampleIndex = nearestSample(track, car.x, car.y, 0).index;
}

// Advance one car a step. `ctrl` is { throttle 0..1, brake 0..1, steer -1..1 }.
export function stepCar(car, track, dt, ctrl) {
  const def = car.def;
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = near.distance > track.halfWidth;

  // Steering: sharper at low speed, and weaker when crawling.
  const speedFactor = clamp(Math.abs(car.speed) / 260, 0.15, 1);
  const steerRate = 2.9 * speedFactor * def.grip;
  const targetSteer = ctrl.steer * steerRate;
  car.angle += targetSteer * dt * (car.speed >= 0 ? 1 : -1);
  car.steerVisual += (ctrl.steer - car.steerVisual) * Math.min(1, dt * 8);

  // Longitudinal: engine, braking, drag, off-track penalty.
  const topSpeed = car.offTrack ? 210 : def.topSpeed;
  if (ctrl.throttle > 0 && car.speed < topSpeed) {
    car.speed += def.accel * ctrl.throttle * dt * (car.offTrack ? 0.45 : 1);
  }
  if (ctrl.brake > 0) {
    car.speed -= (car.speed > 0 ? 780 : 420) * ctrl.brake * dt;
  }
  car.speed -= car.speed * (car.offTrack ? 0.9 : 0.22) * dt; // rolling drag
  if (Math.abs(car.speed) < 6 && ctrl.throttle <= 0 && ctrl.brake <= 0) car.speed = 0;
  car.speed = clamp(car.speed, -190, def.topSpeed + 40);

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Drift: hard steering at speed scrubs speed and leaves marks.
  car.drifting = Math.abs(ctrl.steer) > 0.75 && Math.abs(car.speed) > 380 && !car.offTrack;
  if (car.drifting) car.speed -= 26 * dt;
  if (car.drifting || car.offTrack) car.skidTime += dt; else car.skidTime = 0;

  // Unwrapped progress along the track (for laps, position, checkpoints).
  const idx = car.sampleIndex;
  const prevDist = track.dist[idx];
  let delta = prevDist - (car._lastTrackDist ?? prevDist);
  const half = track.length / 2;
  if (delta > half) delta -= track.length;
  if (delta < -half) delta += track.length;
  // Ignore teleports / the first frame.
  if (Math.abs(delta) < 120) car.dist += delta;
  car._lastTrackDist = prevDist;

  // Checkpoint gates: lap only counts when every gate was crossed in order.
  const lapBase = car.lap * track.length;
  const cp = track.checkpoints[car.nextCheckpoint];
  if (cp !== undefined && car.dist - lapBase >= cp) {
    car.nextCheckpoint++;
    car.checkpointsHit++;
  }
  // Crossed the start line: lap completes only with all gates hit.
  if (car.dist - lapBase >= track.length) {
    if (car.checkpointsHit >= track.checkpoints.length) {
      car.lap++;
      car.nextCheckpoint = 0;
      car.checkpointsHit = 0;
    } else {
      // Cut the course: send progress back to the last gate crossed.
      car.dist = lapBase + (car.nextCheckpoint > 0 ? track.checkpoints[car.nextCheckpoint - 1] : 0);
    }
  }
  car.wrongWay = delta < -2 && Math.abs(car.speed) > 60;
}

// AI driver: chase a point ahead on the centreline, brake for corners.
export function aiControl(car, track, raceTime, playerDist) {
  // Each rival looks a different distance ahead, so their lines differ.
  const lookAhead = (26 + Math.abs(car.speed) * 0.045) * (0.9 + car.index * 0.07);
  const targetDist = car.dist + lookAhead;
  const [tx, ty] = pointAtDistance(track, targetDist);
  // Lane offset: each rival holds its own line through the corner.
  const heading = track.headings[car.sampleIndex];
  const nx = -Math.sin(heading), ny = Math.cos(heading);
  const gx = tx + nx * car.lateral, gy = ty + ny * car.lateral;
  const desired = Math.atan2(gy - car.y, gx - car.x);
  let steer = clamp(angleDiff(desired, car.angle) * 2.4, -1, 1);

  // Brake when the road ahead turns hard and we are going too fast for it.
  const aheadCurve = track.curvature[car.sampleIndex] || 0;
  const cornerSpeed = aheadCurve > 2.2 ? 300 : aheadCurve > 1.2 ? 430 : 9999;
  // Rubber band: keep the field close for a whole race.
  let top = car.def.topSpeed * car.aiSkill;
  const gap = playerDist - car.dist;
  if (gap > 500) top *= 1.07;
  if (gap < -500) top *= 0.93;
  const throttle = car.speed < Math.min(top, cornerSpeed) ? 1 : 0;
  const brake = car.speed > cornerSpeed + 40 ? 1 : 0;
  // Small human wobble so rivals do not look glued to the line.
  steer += Math.sin(raceTime * 1.7 + car.index * 2.1) * 0.05;
  return { throttle, brake, steer: clamp(steer, -1, 1) };
}

// Autopilot: the same AI brain drives the player car (screenshots/tests).
export function autopilotControl(car, track, raceTime) {
  return aiControl(car, track, raceTime, car.dist);
}

// Push overlapping cars apart (simple circle collision).
export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 50; // cars are ~52 long: keep silhouettes visibly apart
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        // The slower car loses a little speed in the bump.
        if (a.speed > b.speed) b.speed *= 0.985; else a.speed *= 0.985;
      }
    }
  }
}
