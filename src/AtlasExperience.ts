import {
  ACESFilmicToneMapping,
  Clock,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CameraDirector } from './camera/CameraDirector';
import { FullscreenEffect } from './scene/FullscreenEffect';
import { genesisFragmentShader, horizonFragmentShader } from './shaders/fullscreen';
import { InputController } from './core/InputController';
import { Post } from './core/Post';
import { QualityManager } from './core/QualityManager';
import { SECTIONS } from './data/bodies';
import { World } from './scene/World';
import type { BodyId, CelestialBody, QualityState } from './types';
import { Interface } from './ui/Interface';
import { Soundscape } from './ui/Soundscape';
import { clamp, damp, easeInOutCubic, smoothstep } from './utils/math';

interface SequenceState {
  active: boolean;
  elapsed: number;
  env: number;
  stage: number;
  dossierShown: boolean;
}

const QUALITY_MODES = new Set(['auto', 'high', 'low']);

export class AtlasExperience {
  private readonly canvas: HTMLCanvasElement;
  private readonly coarsePointer: boolean;
  private readonly ui: Interface;
  private readonly audio = new Soundscape();
  private readonly quality: QualityManager;
  private renderer!: WebGLRenderer;
  private camera!: PerspectiveCamera;
  private world!: World;
  private director!: CameraDirector;
  private post!: Post;
  private input!: InputController;

  private horizonEffect!: FullscreenEffect;
  private genesisEffect!: FullscreenEffect;
  private entryActive = false;
  private entryTime = 0;
  private entryStage = -1;
  private entryFinalShown = false;
  private entryBoost = 0;
  private genesisActive = false;
  private genesisTime = 0;
  private genesisStage = -1;
  private readonly clock = new Clock(true);
  private universeTime = 0;
  private paused = false;
  private entered = false;
  private hovered: CelestialBody | null = null;
  private pointer = new Vector2();
  private pointerClient = new Vector2();
  private pointerOverCanvas = false;
  private dragging = false;
  private lastSection = -1;
  private lastAutopilot = false;
  private lastFree = false;
  private lastFlightSpeed = 0;
  private currentQuality: QualityState;
  private pendingSection = 0;
  private autostart = false;
  private disposed = false;

  private sequence: SequenceState = {
    active: false,
    elapsed: 0,
    env: 0,
    stage: -1,
    dossierShown: false,
  };

  private readonly scratchPosition = new Vector3();
  private readonly scratchProjected = new Vector3();
  private readonly scratchTop = new Vector3();
  private readonly scratchDirection = new Vector3();
  private readonly cameraDirection = new Vector3();
  private readonly cameraUp = new Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.coarsePointer = window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 1;
    this.ui = new Interface({
      onEnter: () => this.enter(),
      onSection: (index) => this.goToSection(index),
      onAction: (action) => this.handleAction(action),
      onDossierClose: () => this.closeDossier(),
      onDossierAction: () => this.handleDossierAction(),
      onEntryReturn: () => this.exitEntry(),
      onGenesis: () => this.startGenesis(),
    });

    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('quality') ?? 'auto';
    const initialMode = (QUALITY_MODES.has(modeParam) ? modeParam : 'auto') as 'auto' | 'high' | 'low';
    this.quality = new QualityManager(initialMode);
    this.currentQuality = this.quality.state;
    this.ui.setQuality(this.currentQuality);
    this.ui.setAudio(false);
    this.ui.setPaused(false);
    this.ui.setAutopilot(false);

    const sectionParam = Number(params.get('section'));
    if (Number.isFinite(sectionParam)) {
      this.pendingSection = clamp(Math.round(sectionParam), 0, SECTIONS.length - 1);
    }
    this.autostart = params.get('autostart') === '1';
  }

  async init(): Promise<void> {
    this.ui.setLoading(0.02, 'INITIALISING DEEP FIELD');

    try {
      this.renderer = new WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch {
      this.ui.setFallback(
        'WebGL 2 could not be initialised. Enable hardware acceleration, or try a current build of Chrome, Edge or Firefox.',
      );
      return;
    }

    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setClearColor(0x02030a, 1);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (import.meta.env.DEV) this.renderer.debug.checkShaderErrors = true;

    this.camera = new PerspectiveCamera(46, window.innerWidth / Math.max(window.innerHeight, 1), 0.5, 30000);
    this.camera.position.set(240, 330, 1180);
    this.camera.lookAt(0, 20, -100);

    this.ui.setLoading(0.12, 'MAPPING COORDINATES');
    await nextFrame();

    this.ui.setLoading(0.28, 'SEEDING THE VOID');
    await nextFrame();

    this.world = new World(this.quality.tier);
    this.ui.setLoading(0.58, 'WEAVING THE NEBULA');
    await nextFrames(2);

    this.director = new CameraDirector(this.camera, this.world.bodies);
    this.post = new Post(this.renderer, this.world.scene, this.camera);
    this.post.setSize(window.innerWidth, window.innerHeight, this.quality.pixelRatio);
    this.applyQuality(this.quality.state, false);

    this.horizonEffect = new FullscreenEffect(this.world.scene, horizonFragmentShader, {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
    });
    this.genesisEffect = new FullscreenEffect(this.world.scene, genesisFragmentShader, {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
    });

    this.input = new InputController(this.canvas, {
      onPointer: (clientX, clientY, ndcX, ndcY, overCanvas) =>
        this.handlePointer(clientX, clientY, ndcX, ndcY, overCanvas),
      onDragStart: () => this.handleDragStart(),
      onDrag: (dx, dy) => this.handleDrag(dx, dy),
      onDragEnd: () => this.handleDragEnd(),
      onWheel: (delta) => this.handleWheel(delta),
      onTap: (clientX, clientY) => this.handleTap(clientX, clientY),
      onPointerLeave: () => this.handlePointerLeave(),
      onFreeFlightIntent: () => this.requestFreeFlight(),
      onKey: (action) => this.handleKey(action),
    });

    window.addEventListener('resize', this.handleResize, { passive: true });
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);

    this.ui.setLoading(0.82, 'FORGING WORLDS');
    await nextFrames(2);

    this.ui.setLoading(0.92, 'COMPILING SHADERS');
    await nextFrame();
    try {
      await Promise.race([
        this.renderer.compileAsync(this.world.scene, this.camera),
        new Promise<void>((resolve) => window.setTimeout(resolve, 12000)),
      ]);
    } catch {
      // Some drivers do not implement parallel compilation; the first render
      // will compile synchronously instead.
    }

    this.ui.setLoading(0.98, 'CALIBRATING THE FIELD');
    this.world.update(0, 0, this.camera, this.renderer.getPixelRatio(), this.pointer);
    this.director.update(0.016, 0);
    this.post.updateLens(
      this.world.blackHole.group.position,
      this.camera,
      this.world.blackHole.horizonRadius,
      0,
      0,
    );
    this.post.render(0);

    this.ui.setLoading(1, 'FIELD READY');
    await delay(650);

    this.renderer.setAnimationLoop(this.tick);
    await nextFrames(2);
    this.ui.markReady();
    this.exposeDebugApi();

    if (this.autostart) {
      window.setTimeout(() => {
        this.enter();
        if (this.pendingSection > 0) {
          this.director.finishIntro();
          this.director.journey = this.pendingSection;
          this.director.journeyTarget = this.pendingSection;
          this.lastSection = this.pendingSection;
          this.ui.setSection(this.pendingSection, true);
        }
      }, 260);
    }
  }

  private enter(): void {
    if (this.entered) return;
    this.entered = true;
    this.director.enter();
    this.ui.enterExperience();
    this.clock.getDelta();
    this.ui.setSection(0, true);
    this.lastSection = 0;
    this.ui.showToast('FIELD ACTIVE · MOVE TO EXPLORE', 2600);
  }

  private handlePointer(clientX: number, clientY: number, ndcX: number, ndcY: number, overCanvas: boolean): void {
    this.pointer.set(ndcX, ndcY);
    this.pointerClient.set(clientX, clientY);
    this.pointerOverCanvas = overCanvas;
    this.director?.setPointer(ndcX, ndcY);
    if (!overCanvas) {
      this.hovered = null;
      this.ui.hideLabel();
    }
  }

  private handlePointerLeave(): void {
    this.hovered = null;
    this.pointerOverCanvas = false;
    this.ui.hideLabel();
  }

  private handleDragStart(): void {
    if (!this.entered) return;
    this.dragging = true;
    this.director.beginDrag();
    this.ui.hideLabel();
    this.ui.markInteracted();
  }

  private handleDrag(dx: number, dy: number): void {
    if (!this.entered || !this.dragging) return;
    if (this.coarsePointer && !this.director.isFocused && !this.director.isFree) {
      // Touch: vertical swipes traverse the journey, horizontal nudges orbit.
      this.director.scroll(-dy * 3.6);
      this.director.orbit(dx * 0.35, 0);
      this.ui.markInteracted();
    } else {
      this.director.orbit(dx, dy);
    }
  }

  private handleDragEnd(): void {
    this.dragging = false;
    this.director?.endDrag();
  }

  private handleWheel(delta: number): void {
    if (!this.entered) return;
    this.director.scroll(delta);
    this.ui.markInteracted();
    this.ui.hideLabel();
    this.hovered = null;
  }

  private handleTap(clientX: number, clientY: number): void {
    if (!this.entered) return;
    if (this.sequence.active) return;
    const body = this.pickBody(clientX, clientY);
    if (body) this.selectBody(body);
  }

  private handleKey(action: 'next' | 'prev' | 'pause' | 'autopilot' | 'home' | 'escape' | 'quality' | 'free' | 'genesis'): void {
    if (!this.entered) return;
    switch (action) {
      case 'next':
        this.goToSection(Math.round(this.director.journeyTarget) + 1);
        break;
      case 'prev':
        this.goToSection(Math.round(this.director.journeyTarget) - 1);
        break;
      case 'pause':
        this.togglePause();
        break;
      case 'autopilot':
        this.toggleAutopilot();
        break;
      case 'home':
        this.home();
        break;
      case 'quality':
        this.cycleQuality();
        break;
      case 'free':
        this.toggleFreeFlight();
        break;
      case 'genesis':
        this.startGenesis();
        break;
      case 'escape':
        if (this.entryActive) this.exitEntry();
        else if (this.genesisActive) this.finishGenesis();
        else if (this.director.isFree) this.leaveFreeFlight();
        else if (this.ui.isDossierOpen()) this.closeDossier();
        break;
      default:
        break;
    }
  }

  private handleAction(action: 'audio' | 'autopilot' | 'pause' | 'home' | 'quality' | 'free' | 'genesis'): void {
    switch (action) {
      case 'audio':
        void this.toggleAudio();
        break;
      case 'autopilot':
        this.toggleAutopilot();
        break;
      case 'pause':
        this.togglePause();
        break;
      case 'home':
        this.home();
        break;
      case 'quality':
        this.cycleQuality();
        break;
      case 'free':
        this.toggleFreeFlight();
        break;
      case 'genesis':
        this.startGenesis();
        break;
      default:
        break;
    }
  }

  private requestFreeFlight(): void {
    if (!this.entered || this.director.isFree) return;
    this.stopSequence();
    this.ui.closeDossier();
    this.director.enterFreeFlight();
    this.ui.setFreeFlight(true);
    this.lastFree = true;
    this.lastAutopilot = false;
    this.ui.setAutopilot(false);
    this.ui.markInteracted();
    this.hovered = null;
    this.ui.hideLabel();
    this.ui.showToast('FREE FLIGHT / WASD MOVE / DRAG TO LOOK', 3000);
  }

  private leaveFreeFlight(announce = true): void {
    if (!this.director.isFree) return;
    this.director.exitFreeFlight();
    this.ui.setFreeFlight(false);
    this.lastFree = false;
    if (announce) this.ui.showToast('RETURNING TO THE JOURNEY', 1800);
  }

  private toggleFreeFlight(): void {
    if (!this.entered) return;
    if (this.director.isFree) this.leaveFreeFlight();
    else this.requestFreeFlight();
  }

  private async toggleAudio(): Promise<void> {
    const enabled = await this.audio.toggle();
    this.ui.setAudio(enabled);
    this.ui.showToast(enabled ? 'FIELD AUDIO · ACTIVE' : 'FIELD AUDIO · SILENT', 2200);
  }

  private togglePause(): void {
    this.paused = !this.paused;
    this.ui.setPaused(this.paused);
    this.clock.getDelta();
    this.ui.showToast(this.paused ? 'UNIVERSE PAUSED' : 'UNIVERSE RESUMED', 1800);
  }

  private toggleAutopilot(): void {
    if (!this.entered) return;
    this.leaveFreeFlight(false);
    this.stopSequence();
    this.ui.closeDossier();
    const on = this.director.toggleAutopilot();
    this.ui.setAutopilot(on);
    this.lastAutopilot = on;
    this.ui.showToast(on ? 'AUTOPILOT ENGAGED · SIT BACK' : 'MANUAL CONTROL', 2200);
  }

  private cycleQuality(): void {
    const state = this.quality.cycle();
    this.applyQuality(state, true);
    const labels = { auto: 'AUTO QUALITY', high: 'HIGH DETAIL', low: 'ECO MODE' };
    this.ui.showToast(`RENDER · ${labels[state.mode]}`, 2000);
  }

  private applyQuality(state: QualityState, announce: boolean): void {
    this.currentQuality = state;
    this.renderer.setPixelRatio(state.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.post?.setSize(window.innerWidth, window.innerHeight, state.pixelRatio);
    this.post?.setQuality(state.effective);
    this.world?.setQuality(state.effective);
    this.ui.setQuality(state);
    if (announce) {
      // The toast is raised by the caller so the wording stays product-level.
    }
  }

  private goToSection(index: number): void {
    if (!this.entered) return;
    this.leaveFreeFlight(false);
    this.stopSequence();
    this.ui.closeDossier();
    this.director.goToSection(index);
    this.ui.markInteracted();
    this.ui.hideLabel();
    this.ui.setAutopilot(false);
    this.lastAutopilot = false;
    this.lastSection = clamp(index, 0, SECTIONS.length - 1);
    this.ui.setSection(this.lastSection);
  }

  private selectBody(body: CelestialBody): void {
    if (!this.entered || this.sequence.active) return;
    this.leaveFreeFlight(false);
    this.stopSequence();
    this.director.focus(body);
    this.ui.hideLabel();
    this.ui.markInteracted();
    this.ui.setAutopilot(false);
    this.lastAutopilot = false;
    this.hovered = null;

    if (body.meta.id === 'vesper') {
      this.startSequence();
    } else {
      this.ui.openDossier(body.meta);
    }
  }

  private closeDossier(): void {
    this.stopSequence();
    this.director.unfocus();
    this.ui.closeDossier();
    this.ui.showToast('RETURNING TO THE FIELD', 1800);
  }

  private handleDossierAction(): void {
    const focused = this.director.focusedBody;
    if (focused?.meta.id === 'vesper') this.startEntry();
    else this.closeDossier();
  }

  private startEntry(): void {
    if (!this.entered || this.entryActive || this.genesisActive) return;
    const vesper = this.world.bodies.find((body) => body.meta.id === 'vesper');
    if (!vesper) return;
    this.leaveFreeFlight(false);
    this.stopSequence();
    this.ui.closeDossier();
    if (this.director.focusedBody?.meta.id !== 'vesper') this.director.focus(vesper);
    this.post.setLensEnabled(true);
    this.entryActive = true;
    this.entryTime = 0;
    this.entryStage = -1;
    this.entryFinalShown = false;
    this.entryBoost = 0;
    this.director.startDescent();
    this.director.setDescent(0);
    this.horizonEffect.setVisible(true);
    this.horizonEffect.setUniform('uOpacity', 0);
    this.horizonEffect.setUniform('uProgress', 0);
    this.ui.setEntry(true);
    this.ui.setEntryStage('APPROACHING EVENT HORIZON');
    this.ui.showEntryFinal(false);
    this.ui.setAutopilot(false);
    this.lastAutopilot = false;
    this.audio.surge(1);
  }

  private updateEntry(dt: number): void {
    if (!this.entryActive) return;
    this.entryTime += dt;
    const t = this.entryTime;
    this.director.setDescent(easeInOutCubic(clamp(t / 7.5, 0, 1)));
    this.entryBoost = smoothstep(0, 7.0, t);
    this.horizonEffect.setUniform('uTime', this.universeTime);
    this.horizonEffect.setUniform('uProgress', clamp(t / 10.0, 0, 1));
    this.horizonEffect.setUniform('uOpacity', smoothstep(5.2, 8.2, t));

    const stages = [
      { at: 0, text: 'APPROACHING EVENT HORIZON' },
      { at: 2.2, text: 'TIDAL FORCES / SPAGHETTIFICATION' },
      { at: 4.2, text: 'TIME DILATION / CLOCK RATE TO ZERO' },
      { at: 6.2, text: 'PHOTON SPHERE / 1.5 RS' },
      { at: 8.2, text: 'CROSSING THE HORIZON' },
    ];
    for (let i = stages.length - 1; i >= 0; i--) {
      if (t >= stages[i].at && this.entryStage < i) {
        this.entryStage = i;
        this.ui.setEntryStage(stages[i].text);
        break;
      }
    }

    if (t > 10.5 && !this.entryFinalShown) {
      this.entryFinalShown = true;
      this.ui.showEntryFinal(true);
    }
  }

  private exitEntry(): void {
    if (!this.entryActive) return;
    this.entryActive = false;
    this.entryBoost = 0;
    this.horizonEffect.setVisible(false);
    this.ui.setEntry(false);
    this.ui.showEntryFinal(false);
    this.director.clearDescent();
    this.director.unfocus();
    this.ui.wipe(() => {
      this.director.goToSection(6);
      this.lastSection = 6;
      this.ui.setSection(6, true);
    });
  }

  private startGenesis(): void {
    if (this.entryActive || this.genesisActive) return;
    if (!this.entered) this.enter();
    this.leaveFreeFlight(false);
    this.stopSequence();
    this.ui.closeDossier();
    this.director.setAutopilot(false);
    this.ui.setAutopilot(false);
    this.lastAutopilot = false;
    this.director.home();
    this.post.setLensEnabled(false);
    this.genesisActive = true;
    this.genesisTime = 0;
    this.genesisStage = -1;
    this.genesisEffect.setVisible(true);
    this.genesisEffect.setUniform('uOpacity', 1);
    this.genesisEffect.setUniform('uProgress', 0);
    this.ui.setGenesis(true);
    this.ui.setGenesisStage('PLANCK EPOCH');
    this.audio.surge(1);
  }

  private updateGenesis(dt: number): void {
    if (!this.genesisActive) return;
    this.genesisTime += dt;
    const t = clamp(this.genesisTime / 18.0, 0, 1);
    this.genesisEffect.setUniform('uTime', this.universeTime);
    this.genesisEffect.setUniform('uProgress', t);
    this.genesisEffect.setUniform('uOpacity', 1 - smoothstep(0.86, 1.0, t));

    const stages = [
      { at: 0.0, text: 'PLANCK EPOCH' },
      { at: 0.16, text: 'INFLATION / 10^-32 S' },
      { at: 0.34, text: 'FIRST LIGHT' },
      { at: 0.55, text: 'REIONIZATION' },
      { at: 0.74, text: 'THE COSMIC WEB' },
      { at: 0.9, text: 'THE LIVING UNIVERSE' },
    ];
    for (let i = stages.length - 1; i >= 0; i--) {
      if (t >= stages[i].at && this.genesisStage < i) {
        this.genesisStage = i;
        this.ui.setGenesisStage(stages[i].text);
        break;
      }
    }

    if (t >= 1) this.finishGenesis();
  }

  private finishGenesis(): void {
    if (!this.genesisActive) return;
    this.genesisActive = false;
    this.post.setLensEnabled(true);
    this.genesisEffect.setVisible(false);
    this.ui.setGenesis(false);
    this.director.home();
    this.lastSection = 0;
    this.ui.setSection(0, true);
    this.ui.showToast('THE LIVING UNIVERSE', 3000);
  }

  private startSequence(): void {
    this.sequence = { active: true, elapsed: 0, env: 0, stage: 0, dossierShown: false };
    this.ui.setSequence(true, 'APPROACHING EVENT HORIZON');
    this.ui.closeDossier();
    this.audio.surge(1);
  }

  private stopSequence(): void {
    if (this.sequence.env === 0 && !this.sequence.active) return;
    this.sequence.active = false;
    this.sequence.env = 0;
    this.director?.setSequence(0);
    this.world?.setPulse(0);
    this.post?.setSequence(0);
    this.ui.setSequence(false);
  }

  private updateSequence(dt: number): void {
    if (!this.sequence.active) {
      if (this.sequence.env > 0.001) {
        this.sequence.env = damp(this.sequence.env, 0, 3.0, dt);
        this.director.setSequence(this.sequence.env);
        this.world.setPulse(this.sequence.env);
        this.post.setSequence(this.sequence.env);
      } else if (this.sequence.env !== 0) {
        this.sequence.env = 0;
        this.director.setSequence(0);
        this.world.setPulse(0);
        this.post.setSequence(0);
      }
      return;
    }

    if (this.paused) return;
    this.sequence.elapsed += dt;
    const t = this.sequence.elapsed;
    const env = smoothstep(0.6, 3.0, t) * (1 - smoothstep(6.4, 8.6, t));
    this.sequence.env = env;

    this.director.setSequence(env);
    this.world.setPulse(env);
    this.post.setSequence(env);

    if (t > 2.5 && !this.sequence.dossierShown) {
      this.sequence.dossierShown = true;
      const body = this.world.bodies.find((b) => b.meta.id === 'vesper');
      if (body) this.ui.openDossier(body.meta);
    }

    const stages = [
      { at: 0, text: 'APPROACHING EVENT HORIZON' },
      { at: 2.1, text: 'GRAVITATIONAL LENSING ACTIVE' },
      { at: 4.2, text: 'PHOTON SPHERE · 1.5 Rₛ' },
      { at: 6.5, text: 'SIGNAL LOST' },
    ];
    for (let i = stages.length - 1; i >= 0; i--) {
      if (t >= stages[i].at && this.sequence.stage < i) {
        this.sequence.stage = i;
        this.ui.setSequenceText(stages[i].text);
        break;
      }
    }

    if (t > 9.0) {
      this.sequence.active = false;
      this.ui.setSequence(false);
    }
  }

  private home(): void {
    if (!this.entered) return;
    this.leaveFreeFlight(false);
    this.stopSequence();
    this.ui.closeDossier();
    this.ui.hideLabel();
    this.hovered = null;
    this.ui.markInteracted();
    this.ui.setAutopilot(false);
    this.lastAutopilot = false;
    this.ui.wipe(() => {
      this.director.home();
      this.lastSection = 0;
      this.ui.setSection(0, true);
      this.ui.showToast('ORIGIN · FIELD RESET', 2200);
    });
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.post?.setSize(width, height, this.renderer.getPixelRatio());
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.ui.showToast('OPTICAL LINK LOST · ATTEMPTING RECOVERY', 5000);
  };

  private tick = (): void => {
    if (this.disposed) return;
    if (document.hidden) {
      this.clock.getDelta();
      return;
    }
    const rawDt = Math.min(this.clock.getDelta(), 0.1);
    const dt = Math.min(rawDt, 0.05);

    if (!this.paused) {
      if (this.entryActive) this.updateEntry(dt);
      else if (this.genesisActive) this.updateGenesis(dt);
      this.updateSequence(dt);
      const timeScale = 1 - this.sequence.env * 0.55;
      this.universeTime += dt * timeScale;
    } else {
      this.updateSequence(0);
    }

    if (this.director.isFree) this.director.setFreeAxes(this.input.getMovementAxes());
    this.world.meteors.setEnabled(!this.director.isFocused);
    const worldDt = this.paused ? 0 : dt * (1 - this.sequence.env * 0.55);
    this.world.update(this.universeTime, worldDt, this.camera, this.renderer.getPixelRatio(), this.pointer);
    this.director.update(dt, this.universeTime);

    this.horizonEffect.update(this.camera);
    this.genesisEffect.update(this.camera);
    const boost = this.entryActive ? Math.max(this.sequence.env, this.entryBoost) : this.sequence.env;
    this.post.updateLens(
      this.world.blackHole.group.position,
      this.camera,
      this.world.blackHole.horizonRadius,
      this.universeTime,
      boost,
    );
    this.post.setSequence(boost);
    this.post.render(this.universeTime);

    this.updateHover();
    this.syncUI();

    const quality = this.quality.update(rawDt);
    if (quality) {
      this.applyQuality(quality, false);
    }
  };

  private syncUI(): void {
    const section = clamp(Math.round(this.director.journeyTarget), 0, SECTIONS.length - 1);
    if (section !== this.lastSection) {
      this.lastSection = section;
      this.ui.setSection(section);
    }
    if (this.entered && this.director.autopilot !== this.lastAutopilot) {
      this.lastAutopilot = this.director.autopilot;
      this.ui.setAutopilot(this.director.autopilot);
    }
    if (this.entered && this.director.isFree !== this.lastFree) {
      this.lastFree = this.director.isFree;
      this.ui.setFreeFlight(this.lastFree);
    }
    if (this.director.isFree) {
      const speed = Math.round(this.director.freeFlightSpeed);
      if (speed !== this.lastFlightSpeed) {
        this.lastFlightSpeed = speed;
        this.ui.setFlightSpeed(speed);
      }
    }
  }

  private updateHover(): void {
    if (!this.entered || this.dragging || this.sequence.active || !this.pointerOverCanvas || this.ui.isDossierOpen()) {
      if (this.hovered) {
        this.hovered = null;
        this.ui.hideLabel();
      }
      return;
    }

    const body = this.pickBody(this.pointerClient.x, this.pointerClient.y);
    if (body) {
      this.hovered = body;
      const projected = this.projectBody(body);
      if (projected) {
        this.ui.showLabel(
          body.meta,
          projected.x,
          projected.y,
          projected.x > window.innerWidth * 0.68,
        );
      }
    } else if (this.hovered) {
      this.hovered = null;
      this.ui.hideLabel();
    }
  }

  private pickBody(clientX: number, clientY: number): CelestialBody | null {
    if (!this.world || !this.camera) return null;
    let best: CelestialBody | null = null;
    let bestDistance = Infinity;

    for (const body of this.world.bodies) {
      const projected = this.projectBody(body);
      if (!projected) continue;
      const hitRadius = Math.max(26, projected.radius * (body.meta.id === 'aurelia' ? 1.05 : 0.92));
      const distance = Math.hypot(projected.x - clientX, projected.y - clientY);
      if (distance > hitRadius) continue;

      body.getPosition(this.scratchPosition);
      const cameraDistance = this.scratchPosition.distanceToSquared(this.camera.position);
      if (cameraDistance < bestDistance) {
        bestDistance = cameraDistance;
        best = body;
      }
    }
    return best;
  }

  private projectBody(body: CelestialBody): { x: number; y: number; radius: number } | null {
    body.getPosition(this.scratchPosition);
    this.camera.getWorldDirection(this.cameraDirection);
    this.scratchDirection.copy(this.scratchPosition).sub(this.camera.position);
    if (this.scratchDirection.dot(this.cameraDirection) <= 0) return null;

    this.scratchProjected.copy(this.scratchPosition).project(this.camera);
    if (this.scratchProjected.z < -1 || this.scratchProjected.z > 1) return null;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const x = (this.scratchProjected.x * 0.5 + 0.5) * width;
    const y = (-this.scratchProjected.y * 0.5 + 0.5) * height;

    this.cameraUp.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    this.scratchTop.copy(this.scratchPosition).addScaledVector(this.cameraUp, body.radius).project(this.camera);
    const topX = (this.scratchTop.x * 0.5 + 0.5) * width;
    const topY = (-this.scratchTop.y * 0.5 + 0.5) * height;
    const radius = Math.hypot(topX - x, topY - y);

    return { x, y, radius };
  }

  private exposeDebugApi(): void {
    if (!import.meta.env.DEV) return;
    const api = {
      enter: () => this.enter(),
      warp: (section: number) => {
        this.enter();
        this.director.finishIntro();
        const index = clamp(Math.round(section), 0, SECTIONS.length - 1);
        this.director.journey = index;
        this.director.journeyTarget = index;
        this.lastSection = index;
        this.ui.setSection(index, true);
      },
      focus: (id: BodyId) => {
        this.enter();
        this.director.finishIntro();
        const body = this.world.bodies.find((b) => b.meta.id === id);
        if (body) this.selectBody(body);
      },
      close: () => this.closeDossier(),
      free: (value = true) => {
        if (value) this.requestFreeFlight();
        else this.leaveFreeFlight(false);
      },
      screenPosition: (id: BodyId) => {
        const body = this.world.bodies.find((b) => b.meta.id === id);
        if (!body) return null;
        this.camera.updateMatrixWorld();
        const projected = body.getPosition(this.scratchPosition).project(this.camera);
        return {
          x: (projected.x * 0.5 + 0.5) * window.innerWidth,
          y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
          visible: projected.z > -1 && projected.z < 1,
        };
      },
      pause: (value: boolean) => {
        if (this.paused !== value) this.togglePause();
      },
      entry: () => this.startEntry(),
      exitEntry: () => this.exitEntry(),
      genesis: () => this.startGenesis(),
      finishGenesis: () => this.finishGenesis(),
      quality: (mode: 'auto' | 'high' | 'low') => {
        this.applyQuality(this.quality.setMode(mode), true);
      },
      metrics: () => ({
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        points: this.renderer.info.render.points,
        lines: this.renderer.info.render.lines,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        pixelRatio: this.renderer.getPixelRatio(),
      }),
      state: () => ({
        section: this.director.journeyTarget,
        focus: this.director.isFocused ? (this.director.focusedBody?.meta.id ?? null) : null,
        paused: this.paused,
        free: this.director.isFree,
        freeSpeed: this.director.freeFlightSpeed,
        sequence: this.sequence.active,
        quality: this.currentQuality,
        time: this.universeTime,
      }),
    };
    (window as unknown as { __atlas?: typeof api }).__atlas = api;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer?.setAnimationLoop(null);
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.input?.dispose();
    this.world?.dispose();
    this.post?.dispose();
    this.horizonEffect?.dispose();
    this.genesisEffect?.dispose();
    this.renderer?.dispose();
    void this.audio.dispose();
    this.ui.dispose();
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

async function nextFrames(count: number): Promise<void> {
  for (let i = 0; i < count; i++) await nextFrame();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
