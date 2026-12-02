// Screenshot staging: deterministic race moments for screenshots/, driven by
// the URL query (?shot=start|play|battle|end&seed=N). The race is simulated
// forward with the autopilot driving every car, so each shot is a real render
// of the game's own code in a real race state — nothing is faked or drawn
// for the camera.
export function applyShotMode(world, api, params) {
  const shot = params.get('shot');
  if (!shot) return;
  world.autopilot = true;
  if (shot === 'start') return; // title screen as-is
  api.startRace();
  world.phase = 'racing'; // skip the countdown lights for the shot
  if (shot === 'play') {
    api.fastForward(16); // mid lap 1, field still bunched
  } else if (shot === 'battle') {
    api.fastForward(47); // lap 2, cars spread and fighting
  } else if (shot === 'end') {
    api.fastForward(400); // race to the finish
    const player = world.cars[0];
    if (player.finished) world.phase = 'results';
  }
  window.__shotReady = true;
}
