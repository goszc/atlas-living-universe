# ATLAS — The Living Universe

A procedural, cinematic Three.js universe. A star, a nebula, a star-forming nursery, three worlds and a black hole, built entirely from geometry, GLSL and generated sound. No sprite backgrounds, no celestial textures, no video plates.

![ATLAS — opening](docs/preview/title.jpg)

> “Somewhere between nothing and infinity, everything begins.”

## The experience

- **Vela Prime** — a custom GLSL plasma star with a layered corona, ejections and a breathing limb.
- **The Veil** — layered volumetric nebula banks, procedural cloud shaders, dark dust occlusion and instanced bokeh.
- **The Pillars** ? a procedural stellar nursery: eroded dust columns with finger crowns, ionized gas, a newborn cluster and a cross-flare. A new observation section, 04 of 08.
- **Three worlds** — Nyx (obsidian with sparse magenta fissures), Thalassa (deep ocean, cloud shell and scattering) and Aurelia (a gas giant with a seamless, shadowed ring system and a moon).
- **Vesper-9** ? a rebuilt black hole: a sheared 3D accretion disc, a razor photon ring, a lensed far-side arc, infalling sparks and a screen-space gravitational lens. Open its dossier and choose **CROSS THE EVENT HORIZON** for the entry sequence.
- **Free flight** — press `WASD` anywhere (or `F`) to detach from the cinematic rail, look around by dragging, and fly through the entire universe. `Q/E` changes altitude, `Shift` boosts, the wheel changes speed. Click any body to fly back into an observation; `Esc` returns to the journey.
- **A living sky** — 14,000 stars in parallax layers, a galactic band, meteor streaks and a procedural atmospheric backdrop.
- **A camera with intent** ? eight scroll-driven sections, live keyframes that follow the planets, click-to-observe flights, orbit and zoom, autopilot, an event-horizon descent and a Big Bang genesis.
- **Genesis** ? a Big Bang sequence from the Planck epoch and inflation to first light, reionization and the cosmic web, resolving into the living universe. Press `G` or **WITNESS THE BEGINNING**.
- **A quiet interface** ? editorial title sequence, object identification, observation dossier, journey rail, a free-flight HUD and procedural WebAudio sound (muted by default).

| | |
|---|---|
| ![Origin](docs/preview/origin.jpg) | ![The Pillars](docs/preview/pillars.jpg) |
| ![The Abyss](docs/preview/abyss.jpg) | ![Aurelia](docs/preview/aurelia.jpg) |
| ![Nyx](docs/preview/nyx.jpg) | ![Thalassa](docs/preview/thalassa.jpg) |

## Run it

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

```bash
npm run build
npm run preview
```

Requires a current desktop browser with **WebGL 2** and hardware acceleration enabled.

## Controls

| Input | Action |
| --- | --- |
| `Scroll` / vertical swipe | Travel through the eight observation sections |
| `Drag` | Orbit within a focused observation, or look around in free flight |
| `Click` / `Tap` a body | Approach it and open its observation dossier |
| `W A S D` | Enter free flight and move |
| `Q / E` | Descend / ascend in free flight |
| `Shift` | Boost speed |
| `Wheel` in free flight | Adjust flight speed |
| `F` | Toggle free flight |
| `G` | Play the Genesis / Big Bang sequence |
| `Esc` | Leave free flight, close a dossier, exit an entry or end Genesis |
| `O` / `Auto` button | Enable cinematic autopilot |
| `Space` / `Pause` | Freeze the universe (camera remains responsive) |
| `H` / `Overview` | Wipe back to the origin |
| `V` / `Quality` | Cycle Auto → High → Eco |
| `←` `→` `↑` `↓` | Step through sections |

Free flight is desktop-first; the fly control is hidden on narrow touch layouts, which keep the journey and observation interactions.

## Architecture

```text
src/
  main.ts                     entry point
  AtlasExperience.ts          orchestration, picking, focus/free/sequence state
  camera/
    CameraDirector.ts         live keyframes, intro dolly, focus, free flight, autopilot
  core/
    Post.ts                   HDR composer, lens, black-hole shadow, bloom, tone mapping, FXAA, finish
    QualityManager.ts         adaptive resolution + detail governor
    InputController.ts        pointer, wheel, touch, WASD and keyboard adapter
  scene/
    World.ts                  scene registry and celestial body metadata
    CentralStar.ts            plasma star, coronas, ejections
    Nebula.ts                 layered cloud banks, dust and instanced bokeh
    Pillars.ts                eroded dust matte, finger crowns, newborn cluster, flare
    BlackHole.ts              horizon anchor, layered disc, photon ring, lensed arc, sparks
    FullscreenEffect.ts       camera-locked shader layer for entry and Genesis
    Starfield.ts              one-draw-call deep field
    Meteors.ts                continuous-streak meteors
    Backdrop.ts               procedural sky shell
    planets/
      GasGiant.ts             gas giant, custom ring geometry, moon
      OceanWorld.ts           ocean + separate cloud layer + atmosphere
      DarkWorld.ts            obsidian world
      shared.ts               orbital scaffolding and atmosphere shell
  shaders/                    standalone GLSL modules + shared chunks
  data/
    bodies.ts                 observations and narrative copy
    regions.ts                the Pillars region and camera coordinates
  ui/
    Interface.ts              editorial DOM interface and free-flight HUD
    Soundscape.ts             generated WebAudio ambience
public/
  style.css                   synchronous stylesheet (avoids first-paint flash)
```

### Render pipeline

`RenderPass → gravitational lens → UnrealBloom → OutputPass (ACES) → FXAA → film finish`

The scene renders in linear HDR into half-float buffers. The custom lens pass reads the projected black-hole position and angular radius to warp the composed image, darken the event horizon and add the photon-ring flare. All celestial shaders output linear values and are tone-mapped once, at the end.

## Performance

- Adaptive render scale and detail, with a manual Auto / High / Eco control.
- Single starfield draw call; instanced bokeh; one draw call per major body.
- Black-hole disc layers, jet particles and nebula layer count respond to quality.
- Composer, renderer and DPR resize together; grain and vignette are cheap finishing passes.

QA ran on an Intel HD Graphics 4600 (a decade-old integrated GPU) at 1600×900: roughly 20–28 fps in High and ~50 fps in Eco. A reasonably capable discrete GPU is the intended High target (60 fps). Auto quality begins High on desktop and steps down quickly on slower hardware.

## Quality assurance

With the dev server running and Chrome installed:

```bash
node scripts/qa.mjs        # full visual audit → qa/*.png
node scripts/quick.mjs     # quicker title / planets / black-hole pass
node scripts/behavior.mjs  # interaction assertions
node scripts/mobile.mjs    # 390×844 touch layout + swipe journey
node scripts/perf.mjs      # GPU string, auto/high/eco FPS
```

Screenshots are written to `qa/` (git-ignored). Use `CHROME_PATH` if Chrome is elsewhere. The scripts rely on a dev-only `window.__atlas` API; it is not included in production builds.

## Notes

- No external images, models, video, HDRIs or audio files. The only remote dependency is the Google Fonts stylesheet for Cormorant Garamond and Manrope; system serif/sans fallbacks keep the layout intact offline.
- Sound is generated at runtime with WebAudio: detuned drones, filtered wind, procedural reverb and sparse distant bells.
- TypeScript is strict, and `npm run build` runs a full typecheck before bundling.

Repository: [github.com/goszc/atlas-living-universe](https://github.com/goszc/atlas-living-universe)

---

ATLAS · MMXXVI · an interactive field recording.
