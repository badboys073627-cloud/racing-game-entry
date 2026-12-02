// All drawing: night mountain world, the Ridge circuit, four distinct cars,
// HUD, minimap and the title / countdown / results screens. Canvas 2D only.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, TOTAL_LAPS, RACERS, mulberry32 } from './config.js';
import { pointAtDistance } from './track.js';

const skidMarks = []; // {x, y, angle, life}

export function addSkidMark(x, y, angle) {
  skidMarks.push({ x, y, angle, life: 1 });
  if (skidMarks.length > 500) skidMarks.splice(0, skidMarks.length - 500);
}

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --- scenery, built once per track (seeded, so every load looks the same) ---
let scenery = null;
function buildScenery(track) {
  if (scenery) return scenery;
  const rng = mulberry32(20261202);
  const pines = [], rocks = [];
  let guard = 0;
  while (pines.length < 240 && guard++ < 4000) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    let minD = Infinity;
    for (let i = 0; i < track.count; i += 6) {
      const dx = track.samples[i][0] - x, dy = track.samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < minD) minD = d;
    }
    if (Math.sqrt(minD) > track.halfWidth + 46) {
      pines.push({ x, y, s: 0.8 + rng() * 0.9, tint: rng() });
    }
  }
  guard = 0;
  while (rocks.length < 60 && guard++ < 2000) {
    const x = 80 + rng() * (WORLD_W - 160);
    const y = 80 + rng() * (WORLD_H - 160);
    let minD = Infinity;
    for (let i = 0; i < track.count; i += 6) {
      const dx = track.samples[i][0] - x, dy = track.samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < minD) minD = d;
    }
    if (Math.sqrt(minD) > track.halfWidth + 30) rocks.push({ x, y, r: 5 + rng() * 14 });
  }
  scenery = { pines, rocks };
  return scenery;
}

function drawPine(ctx, x, y, s, tint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#0b2b22';
  ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(15, 2); ctx.lineTo(-15, 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = tint > 0.5 ? '#123f2f' : '#0e3527';
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(11, -6); ctx.lineTo(-11, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#dfeef5';
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(5, -20); ctx.lineTo(-5, -20); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawSky(ctx, time) {
  // Night sky gradient + aurora bands (screen space, behind the world).
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#06121f');
  g.addColorStop(0.55, '#0a2436');
  g.addColorStop(1, '#0d2f33');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 3; i++) {
    const yBase = 60 + i * 46 + Math.sin(time * 0.24 + i * 2.1) * 10;
    const ag = ctx.createLinearGradient(0, yBase - 34, 0, yBase + 34);
    ag.addColorStop(0, 'rgba(64,224,160,0)');
    ag.addColorStop(0.5, i === 1 ? 'rgba(80,220,190,0.34)' : 'rgba(120,140,255,0.22)');
    ag.addColorStop(1, 'rgba(64,224,160,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(0, yBase + 26);
    for (let x = 0; x <= VIEW_W; x += 64) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.006 + time * 0.5 + i * 1.7) * 18 - 14);
    }
    for (let x = VIEW_W; x >= 0; x -= 64) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.006 + time * 0.5 + i * 1.7) * 18 + 22);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawGround(ctx, cam) {
  // Snow field (world space).
  ctx.fillStyle = '#101d2b';
  ctx.fillRect(cam.x, cam.y, cam.w, cam.h);
  // Frozen lake inside the loop.
  ctx.fillStyle = '#16394a';
  ctx.beginPath();
  ctx.ellipse(1480, 1010, 430, 300, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,230,255,0.10)';
  ctx.beginPath();
  ctx.ellipse(1480, 1010, 360, 240, -0.25, 0, Math.PI * 2);
  ctx.fill();
}

function drawTrack(ctx, track) {
  const pts = track.samples;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  // Glow edge, then asphalt, then centre dashes.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(47,216,255,0.55)';
  ctx.lineWidth = track.halfWidth * 2 + 14;
  path(); ctx.stroke();
  ctx.strokeStyle = '#232a33';
  ctx.lineWidth = track.halfWidth * 2;
  path(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = track.halfWidth * 2 - 16;
  path(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,90,0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  path(); ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs on the outside of the start straight.
  const [sx, sy, sh] = pointAtDistance(track, 0);
  const nx = -Math.sin(sh), ny = Math.cos(sh);
  for (let i = -3; i <= 3; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#e33f2f' : '#f5f2e8';
    ctx.save();
    ctx.translate(sx + Math.cos(sh) * i * 22, sy + Math.sin(sh) * i * 22);
    ctx.rotate(sh);
    ctx.fillRect(-8, -track.halfWidth - 8, 16, 10);
    ctx.fillRect(-8, track.halfWidth - 2, 16, 10);
    ctx.restore();
  }
  // Chequered start line.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sh + Math.PI / 2);
  const sq = 11;
  for (let r = -3; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#14181d';
      ctx.fillRect(c * sq - sq, r * sq, sq, sq);
    }
  }
  ctx.restore();
  // Skid marks.
  ctx.save();
  for (const m of skidMarks) {
    ctx.globalAlpha = 0.35 * m.life;
    ctx.strokeStyle = '#0a0d10';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x - Math.cos(m.angle) * 12, m.y - Math.sin(m.angle) * 12);
    ctx.lineTo(m.x + Math.cos(m.angle) * 12, m.y + Math.sin(m.angle) * 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCar(ctx, car, isPlayer, time) {
  const { color, accent, shape } = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Headlight beam.
  const beam = ctx.createLinearGradient(24, 0, 190, 0);
  beam.addColorStop(0, 'rgba(255,244,190,0.30)');
  beam.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(20, -8); ctx.lineTo(190, -46); ctx.lineTo(190, 46); ctx.lineTo(20, 8);
  ctx.closePath(); ctx.fill();
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 3, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
  // Body by silhouette.
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (shape === 'wedge') { // long nose, tapered tail, rear spoiler
    ctx.moveTo(28, 0); ctx.lineTo(14, -11); ctx.lineTo(-20, -12); ctx.lineTo(-24, -6);
    ctx.lineTo(-24, 6); ctx.lineTo(-20, 12); ctx.lineTo(14, 11); ctx.closePath();
  } else if (shape === 'box') { // wide truck: blunt nose, flat sides
    ctx.moveTo(24, -14); ctx.lineTo(24, 14); ctx.lineTo(-24, 14); ctx.lineTo(-24, -14); ctx.closePath();
  } else if (shape === 'dart') { // needle nose, narrow waist
    ctx.moveTo(32, 0); ctx.lineTo(10, -7); ctx.lineTo(-22, -8); ctx.lineTo(-26, 0); ctx.lineTo(-22, 8); ctx.lineTo(10, 7); ctx.closePath();
  } else { // hatch: short square with rounded nose
    ctx.moveTo(20, -12); ctx.quadraticCurveTo(26, 0, 20, 12);
    ctx.lineTo(-20, 12); ctx.lineTo(-20, -12); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  // Cockpit / cab.
  ctx.fillStyle = '#0d1620';
  ctx.beginPath();
  if (shape === 'box') { ctx.rect(-6, -9, 16, 18); }
  else if (shape === 'dart') { ctx.ellipse(2, 0, 9, 5, 0, 0, Math.PI * 2); }
  else { ctx.ellipse(-2, 0, 11, 8, 0, 0, Math.PI * 2); }
  ctx.fill();
  // Spoiler for wedge and dart.
  if (shape === 'wedge' || shape === 'dart') {
    ctx.fillStyle = accent;
    ctx.fillRect(-27, -13, 4, 26);
  }
  // Racing stripe.
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(-18, -2.5, 34, 5);
  ctx.globalAlpha = 1;
  // Headlights + tail lights.
  ctx.fillStyle = '#fff6c8';
  ctx.fillRect(22, -10, 4, 4); ctx.fillRect(22, 6, 4, 4);
  ctx.fillStyle = '#ff2f2f';
  ctx.fillRect(-25, -10, 3, 4); ctx.fillRect(-25, 6, 3, 4);
  // Wheels (front pair steers visually).
  ctx.fillStyle = '#0a0d10';
  const steer = car.steerVisual * 0.35;
  for (const [wx, wy, front] of [[16, -12, true], [16, 12, true], [-16, -12, false], [-16, 12, false]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(steer);
    ctx.fillRect(-7, -3.5, 14, 7);
    ctx.restore();
  }
  ctx.restore();
  // Player marker: floating chevron + name.
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 42 + Math.sin(time * 4) * 3);
    ctx.fillStyle = '#ffd65a';
    ctx.beginPath();
    ctx.moveTo(0, 8); ctx.lineTo(-8, -4); ctx.lineTo(8, -4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(car.def.driver, car.x, car.y + 34);
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8,16,24,${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHUD(ctx, world) {
  const player = world.cars[0];
  const pos = world.positions[0];
  ctx.textAlign = 'left';
  // Top-left: lap + position.
  panel(ctx, 16, 14, 250, 74);
  ctx.fillStyle = '#ffd65a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 46);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`P${pos} / 4`, 168, 46);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(player.wrongWay ? '⚠ WRONG WAY — TURN AROUND' : (player.offTrack ? 'OFF TRACK — SLOW' : 'AURORA RIDGE GP'), 30, 72);
  // Top-centre: race clock.
  panel(ctx, VIEW_W / 2 - 110, 14, 220, 56);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE TIME', VIEW_W / 2, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px system-ui, monospace';
  ctx.fillText(fmtTime(world.raceTime), VIEW_W / 2, 60);
  // Top-right: speed + laps times.
  panel(ctx, VIEW_W - 266, 14, 250, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, monospace';
  ctx.fillText(`${Math.round(Math.abs(player.speed) * 0.32)}`, VIEW_W - 78, 56);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 30, 56);
  ctx.font = '13px system-ui, monospace';
  ctx.fillStyle = '#cfe9f5';
  ctx.fillText(`LAP ${fmtTime(world.currentLapTime)}`, VIEW_W - 30, 80);
  ctx.fillText(`BEST ${fmtTime(player.bestLap)}`, VIEW_W - 30, 100);
  // Last lap flash, bottom-left.
  if (world.lastLapFlash > 0 && player.lastLap !== null) {
    ctx.globalAlpha = Math.min(1, world.lastLapFlash);
    panel(ctx, 16, VIEW_H - 64, 300, 48);
    ctx.fillStyle = '#ffd65a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${player.lap} — ${fmtTime(player.lastLap)}`, 30, VIEW_H - 34);
    ctx.globalAlpha = 1;
  }
  // Position tower, right edge.
  panel(ctx, VIEW_W - 178, 126, 162, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ef';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('STANDINGS', VIEW_W - 164, 146);
  const order = [...world.cars].sort((a, b) => b.dist - a.dist);
  order.forEach((car, i) => {
    const y = 168 + i * 19;
    ctx.fillStyle = car.def.color;
    ctx.fillRect(VIEW_W - 164, y - 9, 10, 10);
    ctx.fillStyle = i === 0 ? '#ffd65a' : '#e8f4fa';
    ctx.font = `${i === 0 ? 'bold' : 'normal'} 13px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${car.def.driver}  ${car.lap}/${TOTAL_LAPS}`, VIEW_W - 148, y);
  });
  // Minimap, bottom-right: the whole circuit at a glance.
  const mw = 230, mh = 150;
  const mx = VIEW_W - mw - 16, my = VIEW_H - mh - 16;
  panel(ctx, mx, my, mw, mh, 0.78);
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  ctx.save();
  ctx.translate(mx, my);
  ctx.strokeStyle = 'rgba(47,216,255,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  world.track.samples.forEach(([x, y], i) => {
    const px = x * sx, py = y * sy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  // Start line tick.
  const [stx, sty] = pointAtDistance(world.track, 0);
  ctx.fillStyle = '#ffd65a';
  ctx.fillRect(stx * sx - 3, sty * sy - 3, 6, 6);
  for (const car of world.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(car.x * sx, car.y * sy, car.index === 0 ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AURORA RIDGE — 3 LAPS', mx + 8, my + 14);
}

function drawCountdown(ctx, world) {
  const n = world.countdownStep; // 3, 2, 1, 0 = GO
  ctx.fillStyle = 'rgba(4,10,16,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('AURORA RIDGE GRAND PRIX', VIEW_W / 2, 170);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8ef';
  ctx.fillText('3 laps  •  first across the line wins', VIEW_W / 2, 200);
  // Start lights.
  const cx = VIEW_W / 2;
  for (let i = 0; i < 3; i++) {
    const x = cx - 90 + i * 90;
    const on = (3 - n) > i; // lights go out one by one as n counts 3..1
    ctx.beginPath();
    ctx.arc(x, 300, 34, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff3b30' : '#3a1114';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = on ? 'rgba(255,90,80,0.5)' : 'transparent';
    ctx.beginPath(); ctx.arc(x, 300, 44, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = n === 0 ? '#37e08a' : '#fff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(n === 0 ? 'GO!' : String(n), VIEW_W / 2, 430);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#cfe9f5';
  ctx.fillText('Hold ↑ to launch — brake early for the hairpin', VIEW_W / 2, 470);
}

function button(ctx, x, y, w, h, label, hover) {
  ctx.fillStyle = hover ? '#ffd65a' : '#f5b90d';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1206';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 8);
  return { x, y, w, h };
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(4,10,16,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd65a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('A NIGHT RACE UNDER THE NORTHERN LIGHTS', VIEW_W / 2, 108);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('AURORA RIDGE', VIEW_W / 2, 182);
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillStyle = '#2fd8ff';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 232);
  ctx.fillStyle = '#cfe9f5';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Top-down arcade racing on a mountain lake circuit. 3 laps, 4 cars,', VIEW_W / 2, 272);
  ctx.fillText('one hairpin that punishes late braking. Beat Rokka, Vex and Tomo.', VIEW_W / 2, 298);
  // Car picker (mouse).
  ctx.fillStyle = '#9fd8ef';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('PICK YOUR CAR — CLICK A SWATCH', VIEW_W / 2, 348);
  const sw = 120, gap = 18;
  const totalW = RACERS.length * sw + (RACERS.length - 1) * gap;
  let sx = VIEW_W / 2 - totalW / 2;
  world.carButtons = RACERS.map((r, i) => {
    const x = sx + i * (sw + gap);
    const y = 366;
    const sel = world.selectedCar === i;
    ctx.fillStyle = sel ? 'rgba(255,214,90,0.25)' : 'rgba(8,16,24,0.7)';
    roundRect(ctx, x, y, sw, 86, 10);
    ctx.fill();
    ctx.strokeStyle = sel ? '#ffd65a' : 'rgba(120,200,255,0.3)';
    ctx.lineWidth = sel ? 3 : 1;
    ctx.stroke();
    // Mini car silhouette.
    ctx.save();
    ctx.translate(x + sw / 2, y + 32);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    if (r.shape === 'wedge') { ctx.moveTo(30, 0); ctx.lineTo(14, -11); ctx.lineTo(-22, -12); ctx.lineTo(-26, 0); ctx.lineTo(-22, 12); ctx.lineTo(14, 11); ctx.closePath(); }
    else if (r.shape === 'box') { ctx.rect(-26, -14, 52, 28); }
    else if (r.shape === 'dart') { ctx.moveTo(34, 0); ctx.lineTo(10, -7); ctx.lineTo(-24, -8); ctx.lineTo(-28, 0); ctx.lineTo(-24, 8); ctx.lineTo(10, 7); ctx.closePath(); }
    else { ctx.rect(-24, -12, 48, 24); }
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(r.name, x + sw / 2, y + 68);
    return { x, y, w: sw, h: 86, index: i };
  });
  // Start button.
  const hover = world.mouse.x > VIEW_W / 2 - 130 && world.mouse.x < VIEW_W / 2 + 130 &&
    world.mouse.y > 486 && world.mouse.y < 542;
  world.startButton = button(ctx, VIEW_W / 2 - 130, 486, 260, 56, '▶  START RACE', hover);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('↑ / W accelerate   ↓ / S brake   ← → steer   P pause   M mute   R restart', VIEW_W / 2, 586);
  ctx.fillText('Mouse: pick a car, click START. Keyboard: press Enter to race.', VIEW_W / 2, 610);
  ctx.fillStyle = 'rgba(207,233,245,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Original game — art, names and sounds made for this entry. No files loaded from the network.', VIEW_W / 2, 668);
}

function drawResults(ctx, world) {
  ctx.fillStyle = 'rgba(4,10,16,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const playerPos = world.positions[0];
  ctx.fillStyle = playerPos === 1 ? '#ffd65a' : '#fff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? '🏆 YOU WIN THE RIDGE!' : `FINISH — P${playerPos} OF 4`, VIEW_W / 2, 120);
  ctx.fillStyle = '#cfe9f5';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`Aurora Ridge Grand Prix  •  3 laps  •  your best lap ${fmtTime(world.cars[0].bestLap)}`, VIEW_W / 2, 156);
  // Results table.
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  const tx = VIEW_W / 2 - 330, tw = 660;
  panel(ctx, tx, 190, tw, 250);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ef';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('POS', tx + 24, 220);
  ctx.fillText('DRIVER', tx + 90, 220);
  ctx.fillText('CAR', tx + 250, 220);
  ctx.fillText('BEST LAP', tx + 400, 220);
  ctx.fillText('TIME / GAP', tx + 520, 220);
  order.forEach((car, i) => {
    const y = 252 + i * 44;
    ctx.fillStyle = car.def.color;
    ctx.fillRect(tx + 24, y - 11, 12, 12);
    ctx.fillStyle = i === 0 ? '#ffd65a' : '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`${i + 1}`, tx + 44, y + 2);
    ctx.font = `${car.index === 0 ? 'bold' : 'normal'} 17px system-ui, sans-serif`;
    ctx.fillText(car.def.driver, tx + 90, y + 2);
    ctx.fillText(car.def.name, tx + 250, y + 2);
    ctx.fillText(fmtTime(car.bestLap), tx + 400, y + 2);
    const t = car.finished ? fmtTime(car.finishTime) : `Lap ${car.lap + 1} — +${Math.round((order[0].dist - car.dist) / 10) / 10} m behind`;
    ctx.fillText(t, tx + 520, y + 2);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfe9f5';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again  •  M mute', VIEW_W / 2, 480);
  world.againButton = { x: VIEW_W / 2 - 130, y: 500, w: 260, h: 52 };
  const hover = world.mouse.x > world.againButton.x && world.mouse.x < world.againButton.x + 260 &&
    world.mouse.y > 500 && world.mouse.y < 552;
  button(ctx, world.againButton.x, 500, 260, 52, '↻  RACE AGAIN', hover);
}

export function render(ctx, world) {
  const { track, cam, time } = world;
  buildScenery(track);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawSky(ctx, time);
  // World transform: camera follows the player.
  ctx.save();
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, cam);
  // Scenery.
  for (const r of scenery.rocks) {
    ctx.fillStyle = '#5d6b78';
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(223,238,245,0.5)';
    ctx.beginPath(); ctx.arc(r.x - r.r * 0.2, r.y - r.r * 0.25, r.r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of scenery.pines) drawPine(ctx, p.x, p.y, p.s, p.tint);
  drawTrack(ctx, track);
  // Cars, furthest first so the player draws on top in a pack.
  const sorted = [...world.cars].sort((a, b) => b.y - a.y);
  for (const car of sorted) drawCar(ctx, car, car.index === 0, time);
  ctx.restore();

  // Vignette for the night feel.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (world.phase === 'title') drawTitle(ctx, world);
  else if (world.phase === 'countdown') { drawHUD(ctx, world); drawCountdown(ctx, world); }
  else if (world.phase === 'results') { drawHUD(ctx, world); drawResults(ctx, world); }
  else drawHUD(ctx, world);

  if (world.phase === 'paused') {
    ctx.fillStyle = 'rgba(4,10,16,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 8);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfe9f5';
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 28);
  }
  // Fade skid marks out over time.
  for (const m of skidMarks) m.life -= 0.002;
  while (skidMarks.length && skidMarks[0].life <= 0) skidMarks.shift();
}
