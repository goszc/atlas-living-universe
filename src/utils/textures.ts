import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
} from 'three';

/**
 * Tileable multi-channel fBm texture. Three channels of cloud density and one
 * of ridged filament detail, generated once at start-up and shared by the
 * nebula, accretion disc and ring shaders.
 */
export function createNoiseTexture(size = 256): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const inv = 1 / size;

  const hash = (ix: number, iy: number, seed: number): number => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const valueNoise = (u: number, v: number, period: number, seed: number): number => {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const wrap = (n: number) => ((n % period) + period) % period;
    const xa = wrap(x0);
    const ya = wrap(y0);
    const xb = wrap(x0 + 1);
    const yb = wrap(y0 + 1);
    const a = hash(xa, ya, seed);
    const b = hash(xb, ya, seed);
    const c = hash(xa, yb, seed);
    const d = hash(xb, yb, seed);
    const top = a + (b - a) * ux;
    const bottom = c + (d - c) * ux;
    return top + (bottom - top) * uy;
  };

  const fbm = (u: number, v: number, base: number, octaves: number, seed: number): number => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let period = base;
    for (let o = 0; o < octaves; o++) {
      sum += valueNoise(u, v, period, seed + o * 17) * amp;
      norm += amp;
      amp *= 0.5;
      period *= 2;
    }
    return sum / norm;
  };

  const ridged = (u: number, v: number, base: number, octaves: number, seed: number): number => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let period = base;
    for (let o = 0; o < octaves; o++) {
      const n = valueNoise(u, v, period, seed + o * 31);
      const r = 1 - Math.abs(n * 2 - 1);
      sum += r * r * amp;
      norm += amp;
      amp *= 0.55;
      period *= 2;
    }
    return sum / norm;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x * inv;
      const v = y * inv;
      const i = (y * size + x) * 4;

      // R — soft billowing cloud density
      const r = fbm(u, v, 4, 4, 11);
      // G — ridged filaments
      const g = ridged(u, v, 3, 4, 47);
      // B — broad, low frequency masses
      const b = fbm(u, v, 3, 3, 83);
      // A — fine grain / erosion detail
      const a = fbm(u, v, 8, 3, 131);

      data[i] = Math.round(Math.min(1, Math.max(0, (r - 0.16) / 0.68)) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, (g - 0.06) / 0.9)) * 255);
      data[i + 2] = Math.round(Math.min(1, Math.max(0, (b - 0.15) / 0.7)) * 255);
      data[i + 3] = Math.round(Math.min(1, Math.max(0, (a - 0.15) / 0.7)) * 255);
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

