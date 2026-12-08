export type BodyId = 'star' | 'nyx' | 'thalassa' | 'aurelia' | 'vesper';

export interface CelestialMeta {
  id: BodyId;
  index: number;
  name: string;
  type: string;
  designation: string;
  description: string;
  distance: string;
  diameter: string;
  period: string;
  signature: string;
}

export interface SectionMeta {
  title: string;
  subtitle: string;
  bodyId?: BodyId;
  caption?: string;
}

export interface CelestialBody {
  meta: CelestialMeta;
  anchor: import('three').Object3D;
  radius: number;
  focusDistance: number;
  focusLightAngle: number;
  focusElevation: number;
  getPosition: (target: import('three').Vector3) => import('three').Vector3;
}

export interface QualityState {
  mode: 'auto' | 'high' | 'low';
  effective: 'high' | 'balanced' | 'low';
  pixelRatio: number;
}
