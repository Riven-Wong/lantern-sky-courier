# Lantern Sky Courier

**Lantern Sky Courier — thread twelve lantern rings, bring the mail home before dark**

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Riven-Wong/lantern-sky-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Riven-Wong/lantern-sky-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Dusk over an archipelago, and the mail will not wait for morning —
twelve rings, one runway, two and a half minutes of daylight.
From a chase view behind your lantern-lit courier plane — mail
satchel strapped on, scarf fluttering, wingtip lanterns burning red
and green — you thread twelve glowing rings strung over pine islands,
villages with lit windows and a glittering sea, then line up on the
lantern-edged home runway and land before the daylight runs out.

![Banking toward ring 3 over the islands, full instrument HUD](screenshots/1-play.jpg)
![Threading ring 7: burst, combo and score popup](screenshots/2-ring.jpg)
![Final approach: the lantern-lit runway ahead](screenshots/3-runway.jpg)
![Mail delivered: settlement and grade seal](screenshots/4-done.jpg)

## How to fly

1. **Take off** — Enter or click. Ring 1 glows ahead, numbered,
   with a pillar of light and a distance readout.
2. **Thread the rings** — fly through each gold hoop in order.
   Dead-centre passes earn up to +500 bonus; unbroken combos pay
   more every ring (1000, 1150, 1300... on top of the bonus).
3. **Mind the aeroplane** — below 58 knots with the nose up you
   stall and sink; hills and sea each cost one of your three hull
   points. Warnings flash for stall and terrain.
4. **Beat the dark** — 2:30 of daylight. The clock, compass tape,
   altitude and speed tapes, lit round instruments, throttle and
   vertical-speed readout are all live.
5. **Land it** — after ring twelve, line up on the runway strip,
   under 108 knots and sinking gently. Smoothness, time to spare
   and hull left all pay into the landing bonus and your grade, D–S.

## Controls

| Input | Action |
|---|---|
| ← → / A D | Bank and turn |
| ↑ ↓ / W S | Climb and dive |
| Mouse move | Steer (bank + pitch) |
| Mouse wheel | Throttle |
| Shift / Ctrl | Throttle up / down |
| Space (hold) | Boost |
| P / Esc | Pause |
| R | Restart the route |
| ? | Help |
| M | Mute |

## Features

- **A whole archipelago, projected live** — ten height-field islands
  with sand, meadow, pine forest, rock and pale summits, shaded and
  fogged into the dusk; sun glitter on the water, drifting cloud
  banks, stars, a crescent moon and villages with warm windows.
- **A real flight model** — bank-to-turn, pitch/speed energy trade,
  throttle lag, stall behaviour, terrain and sea collision with
  hull damage, and a judged landing (alignment, speed, sink rate).
- **Instruments that light up** — compass tape with heading readout,
  scrolling altitude and speed tapes, round altimeter and airspeed
  gauges, throttle bar, vertical-speed indicator, ring pips, hull
  hearts and a daylight clock.
- **Zero assets, fully offline** — every pixel is canvas-drawn and
  every sound (engine hum that follows the throttle, ring chimes,
  scrape thuds, landing fanfare) is synthesised with WebAudio.

## Run it

Open `game/index.html` in any modern browser, or serve the folder:

```sh
node serve.ts        # tiny static server (Node stdlib), http://localhost:8080
```

Screenshot states (the exact scenes in `screenshots/`):
`game/index.html?shot=play&seed=20261219`, and likewise `shot=ring`,
`shot=runway`, `shot=done`. Add `?selftest=1` for an in-page test
that threads a ring, lands, scrapes and reports PASS/FAIL.

## Layout

- `game/` — the static game (`index.html`, `style.css`,
  `src/main.js`, `src/world.js`, `src/audio.js`)
- `screenshots/` — 1280×720 captures of the four staged scenes
- `shots.json` — screenshot manifest
- `serve.ts` — local static server · `main.ts` — make.fun hand-in program

MIT licensed. Built for the make.fun
[best-flight-game](https://make.fun/bounty/best-flight-game-20261219-1200)
bounty.
