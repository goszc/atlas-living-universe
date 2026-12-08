# ATLAS — The Living Universe

A procedural, cinematic Three.js universe. A star, a nebula, three worlds and a black hole, built entirely from geometry, GLSL and generated sound. No sprite backgrounds, no celestial textures, no video plates.

![ATLAS — opening](docs/preview/title.jpg)

> “Somewhere between nothing and infinity, everything begins.”

## The experience

- **Vela Prime** — a custom GLSL plasma star with a layered corona, ejections and a breathing limb.
- **The Veil** — layered volumetric nebula banks, procedural cloud shaders, dark dust occlusion and instanced bokeh.
- **Three worlds** — an obsidian planet with sparse luminous fissures, a deep ocean world with a separate cloud shell, and a ringed gas giant with a shadowed, seamlessly built ring system.
- **Vesper-9** — a black hole with a sheared 3D-turbulence accretion disc, a thin photon ring and a screen-space gravitational lens.
- **A living sky** — 14,000 stars across parallax layers, a galactic band, meteor streaks and a procedural atmospheric backdrop.
- **A camera with intent** — a scroll-driven journey, live keyframes that follow the planets, click-to-observe flights, orbit and zoom, autopilot and a dedicated event-horizon sequence.
- **A quiet interface** — editorial title sequence, live object identification, observation dossier, journey rail and a procedural WebAudio soundscape (muted by default).

| | |
|---|---|
| ![Origin](docs/preview/origin.jpg) | ![Aurelia](docs/preview/aurelia.jpg) |
| ![Nyx](docs/preview/nyx.jpg) | ![Thalassa](docs/preview/thalassa.jpg) |

![The Abyss](docs/preview/abyss.jpg)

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
| `Scroll` / vertical swipe | Travel through the seven observation sections |
| `Drag` | Orbit within a focused observation, or nudge the journey camera |
| `Click` / `Tap` a body | Approach it and open its observation dossier |
| `Sound` control | Start / stop the generated ambience (initially muted) |
| `Auto` control / `A` | Enable cinematic autopilot |
| `Pause` / `Space` | Freeze the universe (camera remains responsive) |
| `Overview` / `H` | Wipe back to the origin |
| `Quality` / `Q` | Cycle Auto → High → Eco |
| `Esc` | Leave a dossier |
| `←` `→` `↑` `↓` | Step through sections |

## Architecture

```text
src/
  main.ts                     entry point
  AtlasExperience.ts          orchestration, picking, focus/sequence state
  camera/
    CameraDirector.ts         live keyframes, intro dolly, orbit, focus, autopilot
  core/
    Post.ts                   HDR composer, lens, bloom, tone mapping, FXAA, finish
    QualityManager.ts         adaptive resolution + detail governor
    InputController.ts        pointer, wheel, touch and keyboard adapter
  scene/
    World.ts                  scene registry and celestial body metadata
    CentralStar.ts            plasma star, coronas, ejections
    Nebula.ts                 layered cloud banks, dust and instanced bokeh
    BlackHole.ts              horizon, layered disc, photon ring, particles
    Starfield.ts              one-draw-call deep field
    Meteors.ts                continuous-streak meteors
    Backdrop.ts               procedural sky shell
    planets/
      GasGiant.ts             gas giant, custom ring geometry, moon
      OceanWorld.ts           ocean + separate cloud layer + atmosphere
      DarkWorld.ts            obsidian world
      shared.ts               orbital scaffolding and atmosphere shell
  shaders/                    standalone GLSL modules + shared chunks
  ui/
    Interface.ts              editorial DOM interface
    Soundscape.ts             generated WebAudio ambience
  data/bodies.ts              observations and narrative copy
public/
  style.css                   synchronous stylesheet (avoids first-paint flash)
```

### Render pipeline

`RenderPass → gravitational lens → UnrealBloom → OutputPass (ACES) → FXAA → film finish`

The scene is rendered in linear HDR into half-float buffers. The custom lens pass reads the projected black-hole position and angular radius to warp the composed image, darken the event horizon and add a restrained photon-ring flare.

All planet/star/nebula/disc shaders use linear color values and are tone-mapped once, at the end. A generated, tileable four-channel noise texture is shared by the nebula, rings and disc layers.

## Performance

- Adaptive render scale and detail, with a manual auto/high/eco control.
- Single starfield draw call; instanced bokeh; one draw call per major body.
- Black-hole disc layers and particle counts drop in balanced/eco modes.
- Nebula layer count, star ejections and bokeh count respond to quality.
- Composer, renderer and DPR are resized together; grain and vignette are cheap finishing passes.

The QA machine for this build was an Intel HD Graphics 4600 (a decade-old integrated GPU) at 1600×900: roughly 20–28 fps in High and ~50 fps in Eco. A reasonably capable discrete GPU is the intended High setting (60 fps). Auto quality begins at High on desktop and steps down quickly on slower hardware.

## Quality assurance

With the dev server running and Chrome installed:

```bash
node scripts/qa.mjs        # full visual audit → qa/*.png
node scripts/qa.mjs        # already includes title, all sections, close-ups, sequence
node scripts/quick.mjs     # quicker title/planet/black-hole pass
node scripts/behavior.mjs  # interaction assertions
node scripts/mobile.mjs    # 390×844 touch layout + swipe journey
node scripts/perf.mjs      # GPU string, auto/high/eco FPS
```

Screenshots are written to `qa/` (git-ignored). Use `CHROME_PATH` if Chrome is elsewhere. The scripts rely on a dev-only `window.__atlas` API; it is not included in production builds.

## Notes

- No external images, models, video, HDRIs or audio files. The only remote dependency is the Google Fonts stylesheet for Cormorant Garamond and Manrope; system serif/sans fallbacks keep the layout intact offline.
- Sound is generated at runtime with WebAudio: three detuned drones, a filtered wind bed, procedural reverb and sparse distant bells.
- TypeScript is strict, and `npm run build` runs a full typecheck before bundling.

Repository: [github.com/goszc/atlas-living-universe](https://github.com/goszc/atlas-living-universe)

---

ATLAS · MMXXVI · an interactive field recording.
