import {
  Color,
  IcosahedronGeometry,
  Mesh,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { darkWorldFragmentShader, darkWorldVertexShader } from '../../shaders/darkWorld';
import { disposePlanet, PlanetBase, type OrbitConfig } from './shared';

const RADIUS = 8.8;

export class DarkWorld extends PlanetBase {
  readonly focusDistance = 42;
  private readonly surface: Mesh;
  private readonly surfaceMaterial: ShaderMaterial;

  constructor(scene: Scene, orbit: OrbitConfig) {
    super(scene, {
      name: 'Nyx',
      radius: RADIUS,
      orbit,
      tilt: 0.14,
    });

    this.surfaceMaterial = new ShaderMaterial({
      name: 'Atlas.NyxSurface',
      uniforms: {
        uTime: { value: 0 },
        uStarPos: { value: new Vector3(0, 0, 0) },
        uRock: { value: new Color('#04060c') },
        uDust: { value: new Color('#17131f') },
        uCrack: { value: new Color('#ff41a8') },
        uCrackAlt: { value: new Color('#74e8ff') },
        uRim: { value: new Color('#f9c9a0') },
      },
      vertexShader: darkWorldVertexShader,
      fragmentShader: darkWorldFragmentShader,
    });

    this.surface = new Mesh(new IcosahedronGeometry(1, 5), this.surfaceMaterial);
    this.surface.scale.setScalar(RADIUS);
    this.tilt.add(this.surface);

  }

  protected updateVisual(time: number): void {
    this.surface.rotation.y = time * 0.014;
    this.surface.rotation.z = Math.sin(time * 0.012) * 0.05;
    this.surfaceMaterial.uniforms.uTime.value = time;
  }


  setQuality(_quality: 'high' | 'balanced' | 'low'): void {
    // The obsidian world is deliberately airless.
  }

  dispose(): void {
    disposePlanet(this.group);
  }
}
