# Aurora Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/badboys073627-cloud/racing-game-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/badboys073627-cloud/racing-game-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Built for the [make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

A top-down arcade racing game built for the make.fun best-racing-game bounty.
An original night race on a mountain lake circuit under the aurora: 3 laps,
4 cars, one hairpin that punishes late braking.

## Play

Serve `game/` with any static server (or `node serve.ts` from the repo root)
and open `http://localhost:8080` in desktop Chrome.

- **Drive:** ↑ / W accelerate, ↓ / S brake & reverse, ← → / A D steer
- **Mouse:** pick a car on the title screen, click START RACE
- **P** pause · **M** mute · **R** restart · **Enter** start from the title screen

## The game

- **The circuit:** a hand-drawn closed loop — a long start straight, a west
  hairpin, S-curves through the pines, and a fast lakeside sweeper. The
  minimap shows the whole track shape at a glance.
- **The field:** you plus three AI rivals (Rokka, Vex, Tomo), each with a
  distinct silhouette, colour, top speed and temperament, plus mild
  rubber-banding so the field stays close for a whole race.
- **The race:** countdown lights, 3 laps, checkpoint-validated laps (cutting
  the course sends you back to your last gate), live speed, lap / best-lap /
  last-lap timing, live position and standings, and a results table when you
  cross the line.
- **Feel:** speed-sensitive steering, drift and off-track slowdown with skid
  marks, headlight beams, and fully synthesised WebAudio sound — engine hum,
  skid noise, countdown beeps, lap chimes and a finish fanfare. No audio
  files, no network requests: everything the game loads is a file under
  `game/`.

## Files

- `game/index.html` — the page
- `game/src/config.js` — track shape, cars, race rules
- `game/src/track.js` — circuit spline, checkpoints, nearest-point queries
- `game/src/cars.js` — car physics, AI driving, collisions
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/input.js` — keyboard + mouse
- `game/src/render.js` — world, cars, HUD, minimap, screens
- `game/src/shots.js` — deterministic screenshot staging (`?shot=`)
- `game/src/main.js` — game loop and race state machine
- `main.ts` — hands the game to make.fun (copies `game/` + `screenshots/`,
  writes `dossier.json`)

Screenshots in `screenshots/` are real renders of the game's own code, staged
with `?shot=start|play|battle|end`.

## License

MIT — see `LICENSE`. Original game: art, names and sounds made for this entry.
