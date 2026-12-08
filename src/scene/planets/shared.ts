import {
  AdditiveBlending,
  BackSide,
  Color,
  Group,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { atmosphereFragmentShader, atmosphereVertexShader } from '../../shaders/atmosphere';

export interface OrbitConfig {
  radius: number;
  angle: number;
  speed: number;
  inclination: number;
  bob: number;
  phase: number;
}

export interface PlanetOptions {
  name: string;
  radius: number;
  orbit: OrbitConfig;
  tilt: number;
}

/** Orbital scaffold shared by the three worlds. */
export abstract class PlanetBase {
  readonly group = new Group();
  readonly tilt = new Group();
  readonly radius: number;
  protected readonly orbitConfig: OrbitConfig;

  constructor(scene: Scene, options: PlanetOptions) {
    this.radius = options.radius;
    this.orbitConfig = options.orbit;
    this.group.name = options.name;
    this.tilt.rotation.z = options.tilt;
    this.group.add(this.tilt);
    scene.add(this.group);
    this.group.position.copy(this.computeOrbitPosition(0));
  }

  protected computeOrbitPosition(time: number): Vector3 {
    const { radius, angle, speed, inclination, bob, phase } = this.orbitConfig;
    const a = angle + time * speed;
    return new Vector3(
      Math.cos(a) * radius,
      Math.sin(a) * radius * Math.sin(inclination) + Math.sin(time * 0.07 + phase) * bob,
      Math.sin(a) * radius * Math.cos(inclination),
    );
  }

  update(time: number, _camera?: import('three').PerspectiveCamera): void {
    this.group.position.copy(this.computeOrbitPosition(time));
    this.updateVisual(time);
  }

  protected abstract updateVisual(time: number): void;

  setQuality(_quality: 'high' | 'balanced' | 'low'): void {
    // Individual worlds may reduce detail here.
  }

  getStarVector(out = new Vector3()): Vector3 {
    return out.copy(this.group.position).negate().normalize();
  }
}

export interface AtmosphereHandle {
  mesh: Mesh;
  material: ShaderMaterial;
}

/** Additive limb scattering shell, slightly larger than the planet. */
export function createAtmosphere(
  radius: number,
  color: string,
  sunColor: string,
  intensity: number,
  power = 3.2,
): AtmosphereHandle {
  const material = new ShaderMaterial({
    name: 'Atlas.Atmosphere',
    uniforms: {
      uStarPos: { value: new Vector3(0, 0, 0) },
      uColor: { value: new Color(color) },
      uSunColor: { value: new Color(sunColor) },
      uIntensity: { value: intensity },
      uPower: { value: power },
      uTime: { value: 0 },
    },
    vertexShader: atmosphereVertexShader,
    fragmentShader: atmosphereFragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: AdditiveBlending,
    side: BackSide,
    fog: false,
  });

  const mesh = new Mesh(new SphereGeometry(radius, 64, 48), material);
  mesh.renderOrder = 3;
  return { mesh, material };
}

/** Dispose geometries/materials only — shared textures stay alive. */
export function disposePlanet(root: Group): void {
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as ShaderMaterial | ShaderMaterial[] | undefined;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else if (material) material.dispose();
  });
}
