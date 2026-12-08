import {
  BackSide,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import { backdropFragmentShader } from '../shaders/sky';

const backdropVertexShader = /* glsl */ `
varying vec3 vDirection;

void main() {
  vDirection = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

/**
 * A barely-there procedural sky shell. It gives the void a temperature and a
 * faint galactic wash instead of a flat black clear colour.
 */
export class Backdrop {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(scene: Scene) {
    this.material = new ShaderMaterial({
      name: 'Atlas.Backdrop',
      vertexShader: backdropVertexShader,
      fragmentShader: backdropFragmentShader,
      uniforms: {
        uTime: { value: 0 },
      },
      side: BackSide,
      depthWrite: true,
      depthTest: true,
      transparent: false,
      fog: false,
    });

    this.mesh = new Mesh(new SphereGeometry(14500, 48, 24), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.updateMatrix();
    scene.add(this.mesh);
  }

  update(time: number): void {
    this.material.uniforms.uTime.value = time;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
