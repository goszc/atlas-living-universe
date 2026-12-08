import {
  Color,
  Mesh,
  NormalBlending,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { cloudFragmentShader, cloudVertexShader } from '../../shaders/gasGiant';
import {
  oceanFragmentShader,
  oceanVertexShader,
} from '../../shaders/ocean';
import { createAtmosphere, disposePlanet, PlanetBase, type OrbitConfig } from './shared';

const RADIUS = 13.5;

export class OceanWorld extends PlanetBase {
  readonly focusDistance = 56;
  private readonly surface: Mesh;
  private readonly surfaceMaterial: ShaderMaterial;
  private readonly cloudMaterial: ShaderMaterial;
  private readonly cloudMesh: Mesh;
  private readonly atmosphereMaterial: ShaderMaterial;

  constructor(scene: Scene, orbit: OrbitConfig) {
    super(scene, {
      name: 'Thalassa',
      radius: RADIUS,
      orbit,
      tilt: 0.36,
    });

    this.surfaceMaterial = new ShaderMaterial({
      name: 'Atlas.ThalassaSurface',
      uniforms: {
        uTime: { value: 0 },
        uStarPos: { value: new Vector3(0, 0, 0) },
        uDeep: { value: new Color('#01101f') },
        uMid: { value: new Color('#062b43') },
        uShallow: { value: new Color('#0a4a5d') },
        uLand: { value: new Color('#22382e') },
        uHighland: { value: new Color('#575342') },
        uIce: { value: new Color('#d4e3e6') },
        uSunColor: { value: new Color('#ffe0ba') },
        uAtmosphereColor: { value: new Color('#6ed4f5') },
        uBiolum: { value: new Color('#2bcfae') },
        uSeed: { value: new Vector3(3.1, 7.7, 1.3) },
      },
      vertexShader: oceanVertexShader,
      fragmentShader: oceanFragmentShader,
    });

    this.surface = new Mesh(new SphereGeometry(RADIUS, 160, 120), this.surfaceMaterial);
    this.tilt.add(this.surface);

    this.cloudMaterial = new ShaderMaterial({
      name: 'Atlas.ThalassaClouds',
      uniforms: {
        uTime: { value: 0 },
        uStarPos: { value: new Vector3(0, 0, 0) },
        uCloudColor: { value: new Color('#c7d9e2') },
        uShadowColor: { value: new Color('#294757') },
        uDensity: { value: 0.26 },
        uSpeed: { value: 1.0 },
      },
      vertexShader: cloudVertexShader,
      fragmentShader: cloudFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: NormalBlending,
    });

    this.cloudMesh = new Mesh(new SphereGeometry(RADIUS * 1.018, 128, 96), this.cloudMaterial);
    this.cloudMesh.renderOrder = 2;
    this.tilt.add(this.cloudMesh);

    const atmosphere = createAtmosphere(RADIUS * 1.028, '#67d6f2', '#c9f4ff', 0.55, 4.3);
    this.atmosphereMaterial = atmosphere.material;
    atmosphere.mesh.renderOrder = 3;
    this.tilt.add(atmosphere.mesh);
  }

  protected updateVisual(time: number): void {
    this.surface.rotation.y = time * 0.022;
    this.surfaceMaterial.uniforms.uTime.value = time;

    this.cloudMesh.rotation.y = time * 0.013;
    this.cloudMesh.rotation.z = Math.sin(time * 0.02) * 0.01;
    this.cloudMaterial.uniforms.uTime.value = time;

    this.atmosphereMaterial.uniforms.uTime.value = time;
  }


  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    this.atmosphereMaterial.uniforms.uIntensity.value = quality === 'low' ? 0.36 : 0.52;
  }

  dispose(): void {
    disposePlanet(this.group);
  }
}
