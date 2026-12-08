import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
} from 'three';
import {
  coronaFragmentShader,
  ejectionFragmentShader,
  ejectionVertexShader,
  starFragmentShader,
  starVertexShader,
} from '../shaders/star';
import { mulberry32, randomRange } from '../utils/math';

const STAR_RADIUS = 46;

export class CentralStar {
  readonly group = new Group();
  readonly radius = STAR_RADIUS;
  private readonly surface: Mesh;
  private readonly surfaceMaterial: ShaderMaterial;
  private readonly coronaMaterials: ShaderMaterial[] = [];
  private readonly coronaMeshes: Mesh[] = [];
  private readonly ejections: Points;
  private readonly ejectionMaterial: ShaderMaterial;
  private readonly rng = mulberry32(0x51a2b);

  constructor(scene: Scene) {
    this.group.name = 'VelaPrime';
    scene.add(this.group);

    this.surfaceMaterial = new ShaderMaterial({
      name: 'Atlas.StarSurface',
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.2 },
        uDeep: { value: new Color('#230402') },
        uEmber: { value: new Color('#ff5a16') },
        uGold: { value: new Color('#ffb45a') },
        uWhite: { value: new Color('#fff4d8') },
        uMagenta: { value: new Color('#e2448b') },
        uAtmosphere: { value: new Color('#86e1ff') },
      },
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      transparent: false,
      depthWrite: true,
      depthTest: true,
    });

    this.surface = new Mesh(new IcosahedronGeometry(STAR_RADIUS, 5), this.surfaceMaterial);
    this.surface.renderOrder = -5;
    this.group.add(this.surface);

    this.createCorona();
    const ejection = this.createEjections();
    this.ejectionMaterial = ejection.material;
    this.ejections = ejection.points;
  }

  private createCorona(): void {
    const geometry = new PlaneGeometry(1, 1);
    const layers = [
      { size: STAR_RADIUS * 3.5, opacity: 0.26, inner: '#ffe8c2', outer: '#ff9349', halo: '#8ce7ff' },
      { size: STAR_RADIUS * 6.4, opacity: 0.42, inner: '#ffe1b2', outer: '#ff7b35', halo: '#6cddff' },
      { size: STAR_RADIUS * 11.5, opacity: 0.1, inner: '#ffd29a', outer: '#ff6a2f', halo: '#4fbcff' },
    ];

    for (const layer of layers) {
      const material = new ShaderMaterial({
        name: 'Atlas.StarCorona',
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: layer.opacity },
          uInner: { value: new Color(layer.inner) },
          uOuter: { value: new Color(layer.outer) },
          uHalo: { value: new Color(layer.halo) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: coronaFragmentShader,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: AdditiveBlending,
        side: DoubleSide,
      });

      const mesh = new Mesh(geometry, material);
      mesh.scale.setScalar(layer.size);
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.coronaMeshes.push(mesh);
      this.coronaMaterials.push(material);
    }
  }

  private createEjections(): { points: Points; material: ShaderMaterial } {
    const count = 1050;
    const positions = new Float32Array(count * 3);
    const directions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const theta = this.rng() * Math.PI * 2;
      const cosPhi = this.rng() * 2 - 1;
      const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
      const x = Math.cos(theta) * sinPhi;
      const y = cosPhi;
      const z = Math.sin(theta) * sinPhi;
      directions[i * 3] = x;
      directions[i * 3 + 1] = y;
      directions[i * 3 + 2] = z;
      positions[i * 3] = x * STAR_RADIUS;
      positions[i * 3 + 1] = y * STAR_RADIUS;
      positions[i * 3 + 2] = z * STAR_RADIUS;
      seeds[i] = this.rng();
      speeds[i] = this.rng();
      sizes[i] = randomRange(this.rng, 1.4, 4.2);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aDirection', new BufferAttribute(directions, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    geometry.setAttribute('aSpeed', new BufferAttribute(speeds, 1));
    geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));

    const material = new ShaderMaterial({
      name: 'Atlas.StarEjections',
      uniforms: {
        uTime: { value: 0 },
        uRadius: { value: STAR_RADIUS },
        uPixelRatio: { value: 1 },
        uHot: { value: new Color('#fff0c8') },
        uCool: { value: new Color('#ff7a38') },
        uOpacity: { value: 0.85 },
      },
      vertexShader: ejectionVertexShader,
      fragmentShader: ejectionFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });

    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 3;
    this.group.add(points);
    return { points, material };
  }

  update(time: number, camera: PerspectiveCamera, pixelRatio: number): void {
    this.surfaceMaterial.uniforms.uTime.value = time;
    this.surface.rotation.y = time * 0.006;
    this.surface.rotation.z = Math.sin(time * 0.03) * 0.02;

    for (let i = 0; i < this.coronaMeshes.length; i++) {
      const mesh = this.coronaMeshes[i];
      mesh.quaternion.copy(camera.quaternion);
      this.coronaMaterials[i].uniforms.uTime.value = time;
    }

    this.ejectionMaterial.uniforms.uTime.value = time;
    this.ejectionMaterial.uniforms.uPixelRatio.value = pixelRatio;
  }

  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    const count = quality === 'low' ? 360 : quality === 'balanced' ? 700 : 1050;
    this.ejections.geometry.setDrawRange(0, count);
    this.coronaMeshes[2].visible = quality !== 'low';
  }

  dispose(): void {
    this.surface.geometry.dispose();
    this.surfaceMaterial.dispose();
    for (const mesh of this.coronaMeshes) mesh.geometry.dispose();
    this.coronaMaterials.forEach((material) => material.dispose());
    this.ejections.geometry.dispose();
    this.ejectionMaterial.dispose();
  }
}
