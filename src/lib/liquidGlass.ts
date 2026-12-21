export const LIQUID_GLASS_BUTTON_SELECTOR =
  '.liquid-glass-btn, .iphone-glass-btn, .glass-btn, .glass-btn-primary, .glass-btn-danger, .glass-btn-accent, .glass-btn-ghost, .ios-liquid-pill';

export interface NormalMapConfig {
  width: number;
  height: number;
  radius: number;
  bevel: number;
}

export const DEFAULT_PILL_NORMAL_MAP: NormalMapConfig = {
  width: 264,
  height: 44,
  radius: 22,
  bevel: 9,
};

/**
 * Generates an RGBA normal-map pixel buffer from a rounded-rectangle signed
 * distance field so SVG feDisplacementMap produces optical convex edge refraction.
 */
export function computeConvexNormalMapPixels(
  config: NormalMapConfig = DEFAULT_PILL_NORMAL_MAP,
): Uint8ClampedArray {
  const { width: w, height: h, radius: r, bevel } = config;
  const data = new Uint8ClampedArray(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const qx = Math.abs(x - w * 0.5) - (w * 0.5 - r);
      const qy = Math.abs(y - h * 0.5) - (h * 0.5 - r);
      const sdf =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        r;

      let nx = 0;
      let ny = 0;

      if (sdf < 0 && sdf > -bevel) {
        const curve = Math.sin((1 - Math.abs(sdf) / bevel) * Math.PI * 0.5);
        const vx =
          qx > 0 && qy > 0
            ? Math.sign(x - w * 0.5) * qx
            : qx > qy
              ? Math.sign(x - w * 0.5)
              : 0;
        const vy =
          qx > 0 && qy > 0
            ? Math.sign(y - h * 0.5) * qy
            : qx > qy
              ? 0
              : Math.sign(y - h * 0.5);
        const len = Math.hypot(vx, vy) || 1;
        nx = (vx / len) * curve;
        ny = (vy / len) * curve;
      }

      const i = (y * w + x) * 4;
      data[i] = Math.round(128 + nx * 120);
      data[i + 1] = Math.round(128 + ny * 120);
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
  }

  return data;
}

export function computePointerPercent(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: string; y: string } {
  const safeW = rect.width > 0 ? rect.width : 1;
  const safeH = rect.height > 0 ? rect.height : 1;
  const px = Math.min(100, Math.max(0, ((clientX - rect.left) / safeW) * 100));
  const py = Math.min(100, Math.max(0, ((clientY - rect.top) / safeH) * 100));
  return {
    x: `${px.toFixed(1)}%`,
    y: `${py.toFixed(1)}%`,
  };
}
