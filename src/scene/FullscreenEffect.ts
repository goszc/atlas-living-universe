import {
  DoubleSide,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { fullscreenVertexShader } from '../shaders/fullscreen';

/**
 * A camera-locked fullscreen shader plane used for the event-horizon fall and
 * the Big Bang reconstruction. It is an intentionally view-locked cinematic
 * layer, not a world object.
 */
export class FullscreenEffect {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly forward = new Vector3();

  constructor(scene: Scene, fragmentShader: string, uniforms: Record<string, { value: unknown }>, renderOrder = 900) {
    this.material = new ShaderMaterial({
      name: 'Atlas.FullscreenEffect',
      uniforms,
      vertexShader: fullscreenVertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: NormalBlending,
      side: DoubleSide,
    });
    this.mesh = new Mesh(new PlaneGeometry(1, 1), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = renderOrder;
    scene.add(this.mesh);
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  setUniform(name: string, value: unknown): void {
    const uniform = this.material.uniforms[name];
    if (uniform) uniform.value = value;
  }

  update(camera: PerspectiveCamera): void {
    if (!this.mesh.visible) return;
    camera.getWorldDirection(this.forward);
    this.mesh.position.copy(camera.position).addScaledVector(this.forward, 1.02);
    this.mesh.quaternion.copy(camera.quaternion);
    const height = 2 * Math.tan((camera.fov * Math.PI) / 360) * 1.02;
    this.mesh.scale.set(height * camera.aspect, height, 1);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
