import { PerspectiveCamera, Scene, Vector2, Vector3 } from 'three';
import { BODIES } from '../data/bodies';
import type { CelestialBody } from '../types';
import { createNoiseTexture } from '../utils/textures';
import { Backdrop } from './Backdrop';
import { BlackHole } from './BlackHole';
import { CentralStar } from './CentralStar';
import { Meteors } from './Meteors';
import { Nebula } from './Nebula';
import { Pillars } from './Pillars';
import { Starfield } from './Starfield';
import { GasGiant } from './planets/GasGiant';
import { OceanWorld } from './planets/OceanWorld';
import { DarkWorld } from './planets/DarkWorld';

export class World {
  readonly scene = new Scene();
  readonly bodies: CelestialBody[] = [];
  readonly star: CentralStar;
  readonly blackHole: BlackHole;
  readonly nebula: Nebula;
  readonly pillars: Pillars;
  readonly starfield: Starfield;
  readonly meteors: Meteors;
  readonly backdrop: Backdrop;
  private readonly planets: Array<GasGiant | OceanWorld | DarkWorld>;
  private readonly noiseTexture: import('three').Texture;
  private readonly starPosition = new Vector3(0, 0, 0);
  private readonly scratch = new Vector3();

  constructor(quality: 'high' | 'balanced' | 'low' = 'high') {
    this.scene.background = null;

    this.backdrop = new Backdrop(this.scene);
    this.noiseTexture = createNoiseTexture(256);
    this.starfield = new Starfield(this.scene, 14000);
    this.nebula = new Nebula(this.scene, this.noiseTexture, 980);
    this.pillars = new Pillars(this.scene, this.noiseTexture);

    this.star = new CentralStar(this.scene);
    this.star.group.position.set(0, 0, 0);

    const nyx = new DarkWorld(this.scene, {
      radius: 150,
      angle: 2.2,
      speed: 0.0115,
      inclination: 0.16,
      bob: 3.2,
      phase: 0.4,
    });
    const thalassa = new OceanWorld(this.scene, {
      radius: 255,
      angle: 0.55,
      speed: 0.0072,
      inclination: -0.08,
      bob: 5.1,
      phase: 2.1,
    });
    const aurelia = new GasGiant(this.scene, this.noiseTexture, {
      radius: 360,
      angle: -1.35,
      speed: 0.0034,
      inclination: 0.045,
      bob: 6.8,
      phase: 4.0,
    });
    this.planets = [nyx, thalassa, aurelia];

    this.blackHole = new BlackHole(this.scene, this.noiseTexture);
    this.meteors = new Meteors(this.scene);

    this.registerBodies(nyx, thalassa, aurelia);
    this.setQuality(quality);
  }

  private registerBodies(nyx: DarkWorld, thalassa: OceanWorld, aurelia: GasGiant): void {
    const add = (body: CelestialBody) => this.bodies.push(body);

    add({
      meta: BODIES.star,
      anchor: this.star.group,
      radius: 62,
      focusDistance: 248,
      focusLightAngle: 0,
      focusElevation: 0.22,
      getPosition: (target) => target.copy(this.starPosition),
    });

    add({
      meta: BODIES.nyx,
      anchor: nyx.group,
      radius: 10.5,
      focusDistance: 42,
      focusLightAngle: 1.05,
      focusElevation: 0.15,
      getPosition: (target) => target.copy(nyx.group.position),
    });

    add({
      meta: BODIES.thalassa,
      anchor: thalassa.group,
      radius: 16.5,
      focusDistance: 56,
      focusLightAngle: 1.05,
      focusElevation: 0.26,
      getPosition: (target) => target.copy(thalassa.group.position),
    });

    add({
      meta: BODIES.aurelia,
      anchor: aurelia.group,
      radius: 69,
      focusDistance: 238,
      focusLightAngle: 0.8,
      focusElevation: 0.42,
      getPosition: (target) => target.copy(aurelia.group.position),
    });

    add({
      meta: BODIES.vesper,
      anchor: this.blackHole.group,
      radius: this.blackHole.pickRadius,
      focusDistance: 400,
      focusLightAngle: 0,
      focusElevation: 0.2,
      getPosition: (target) => target.copy(this.blackHole.group.position),
    });
  }

  getBodyPosition(id: string, target: Vector3): Vector3 {
    const body = this.bodies.find((b) => b.meta.id === id);
    return body ? body.getPosition(target) : target.set(0, 0, 0);
  }

  update(time: number, dt: number, camera: PerspectiveCamera, pixelRatio: number, pointer: Vector2): void {
    this.backdrop.update(time);
    this.starfield.update(time);
    this.starfield.setPixelRatio(pixelRatio);
    const abyssDistance = camera.position.distanceTo(this.blackHole.group.position);
    this.nebula.group.visible = abyssDistance > 1400;
    this.pillars.group.visible = abyssDistance > 1400;
    this.nebula.update(time, pointer, pixelRatio);
    this.star.update(time, camera, pixelRatio);
    this.pillars.update(time, camera, pixelRatio);

    for (const planet of this.planets) {
      planet.update(time, camera);
    }

    this.blackHole.update(time, camera, pixelRatio);
    this.meteors.update(dt, camera);
    this.meteors.setPixelRatio(pixelRatio);
    void this.scratch;
  }

  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    this.nebula.setQuality(quality);
    this.star.setQuality(quality);
    this.blackHole.setQuality(quality);
    for (const planet of this.planets) planet.setQuality(quality);
  }

  setPulse(amount: number): void {
    this.blackHole.setPulse(amount);
  }

  dispose(): void {
    this.backdrop.dispose();
    this.starfield.dispose();
    this.nebula.dispose();
    this.pillars.dispose();
    this.star.dispose();
    for (const planet of this.planets) planet.dispose();
    this.blackHole.dispose();
    this.meteors.dispose();
    this.noiseTexture.dispose();
  }
}
