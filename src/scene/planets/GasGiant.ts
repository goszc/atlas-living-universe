import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  NormalBlending,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import {
  gasGiantFragmentShader,
  gasGiantVertexShader,
  ringsFragmentShader,
  ringsVertexShader,
} from '../../shaders/gasGiant';
import { moonFragmentShader, moonVertexShader } from '../../shaders/ocean';
import { createAtmosphere, disposePlanet, PlanetBase, type OrbitConfig } from './shared';

const RADIUS = 22;
const RING_INNER = RADIUS * 1.45;
const RING_OUTER = RADIUS * 3.05;

function createRingGeometry(inner: number, outer: number, segments = 512, radialSegments = 8): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const angles: number[] = [];
  const radii: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= radialSegments; j++) {
    const t = j / radialSegments;
    const radius = inner + (outer - inner) * t;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      normals.push(0, 0, 1);
      uvs.push(i / segments, t);
      angles.push(angle);
      radii.push(t);
    }
  }

  for (let j = 0; j < radialSegments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i;
      const b = a + 1;
      const c = (j + 1) * (segments + 1) + i;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aRingAngle', new Float32BufferAttribute(angles, 1));
  geometry.setAttribute('aRingRadius', new Float32BufferAttribute(radii, 1));
  geometry.setIndex(indices);
  return geometry;
}

export class GasGiant extends PlanetBase {
  readonly focusDistance = 238;
  private readonly surface: Mesh;
  private readonly surfaceMaterial: ShaderMaterial;
  private readonly ringPivot = new Group();
  private readonly ringMaterial: ShaderMaterial;
  private readonly atmosphereMaterial: ShaderMaterial;
  private readonly moon: Mesh;
  private readonly moonOrbit = new Group();

  constructor(scene: Scene, noise: import('three').Texture, orbit: OrbitConfig) {
    super(scene, {
      name: 'Aurelia',
      radius: RADIUS,
      orbit,
      tilt: 0.22,
    });

    this.surfaceMaterial = new ShaderMaterial({
      name: 'Atlas.GasGiant',
      uniforms: {
        uTime: { value: 0 },
        uStarPos: { value: new Vector3(0, 0, 0) },
        uRust: { value: new Color('#5a2a18') },
        uAmber: { value: new Color('#c98b4f') },
        uCream: { value: new Color('#e8d0a5') },
        uPale: { value: new Color('#f4e4c9') },
        uStorm: { value: new Color('#873b2b') },
        uRim: { value: new Color('#ffd39b') },
      },
      vertexShader: gasGiantVertexShader,
      fragmentShader: gasGiantFragmentShader,
    });

    this.surface = new Mesh(new SphereGeometry(RADIUS, 128, 96), this.surfaceMaterial);
    this.surface.scale.y = 0.935;
    this.tilt.add(this.surface);

    const atmosphere = createAtmosphere(RADIUS * 1.028, '#ffd7a2', '#fff1d5', 0.5, 3.2);
    this.atmosphereMaterial = atmosphere.material;
    this.tilt.add(atmosphere.mesh);

    this.ringMaterial = new ShaderMaterial({
      name: 'Atlas.GasGiantRings',
      uniforms: {
        uNoise: { value: noise },
        uTime: { value: 0 },
        uPlanetPos: { value: new Vector3() },
        uStarPos: { value: new Vector3(0, 0, 0) },
        uPlanetRadius: { value: RADIUS },
        uCream: { value: new Color('#ffefd7') },
        uAmber: { value: new Color('#d5a370') },
        uSlate: { value: new Color('#8293a6') },
      },
      vertexShader: ringsVertexShader,
      fragmentShader: ringsFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: NormalBlending,
      side: DoubleSide,
    });

    const rings = new Mesh(createRingGeometry(RING_INNER, RING_OUTER, 512, 8), this.ringMaterial);
    rings.rotation.x = -Math.PI / 2;
    rings.renderOrder = 4;
    this.ringPivot.add(rings);
    this.tilt.add(this.ringPivot);

    this.tilt.add(this.moonOrbit);
    this.moon = new Mesh(
      new IcosahedronGeometry(3.4, 3),
      new ShaderMaterial({
        name: 'Atlas.AureliaMoon',
        uniforms: {
          uStarPos: { value: new Vector3(0, 0, 0) },
          uBase: { value: new Color('#aba5b8') },
          uDark: { value: new Color('#3b3545') },
          uSeed: { value: 0.37 },
        },
        vertexShader: moonVertexShader,
        fragmentShader: moonFragmentShader,
        transparent: false,
        depthWrite: true,
        blending: NormalBlending,
      }),
    );
    this.moon.renderOrder = 1;
    this.moonOrbit.add(this.moon);
  }

  protected updateVisual(time: number): void {
    this.surface.rotation.y = time * 0.017;
    this.surfaceMaterial.uniforms.uTime.value = time;

    this.ringPivot.rotation.y = time * 0.004;
    this.ringMaterial.uniforms.uTime.value = time;
    this.ringMaterial.uniforms.uPlanetPos.value.copy(this.group.position);

    this.atmosphereMaterial.uniforms.uTime.value = time;

    const angle = time * 0.075 + 1.2;
    this.moon.position.set(Math.cos(angle) * 93, Math.sin(angle * 0.75) * 4.2, Math.sin(angle) * 93);
    this.moon.rotation.y = time * 0.02;
  }


  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    this.moon.visible = true;
    const atmosphere = this.atmosphereMaterial;
    atmosphere.uniforms.uIntensity.value = quality === 'low' ? 0.35 : 0.5;
  }

  dispose(): void {
    disposePlanet(this.group);
    this.surfaceMaterial.dispose();
    this.ringMaterial.dispose();
  }
}
