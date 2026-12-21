import { useEffect, useRef } from 'react';
import {
  DEFAULT_PILL_NORMAL_MAP,
  LIQUID_GLASS_BUTTON_SELECTOR,
  computeConvexNormalMapPixels,
  computePointerPercent,
} from '@/lib/liquidGlass';

/**
 * Mounts the shared SVG convex edge refraction filter (#refract-pill),
 * populates its canvas-generated SDF normal map (#map-pill), and handles
 * cursor-tracking specular highlights + click optical gleam micro-animations
 * across all Liquid Glass buttons in the app.
 */
export function LiquidGlassEngine() {
  const feImageRef = useRef<SVGFEImageElement | null>(null);

  useEffect(() => {
    const { width, height } = DEFAULT_PILL_NORMAL_MAP;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const pixels = computeConvexNormalMapPixels(DEFAULT_PILL_NORMAL_MAP);
      const imageData = ctx.createImageData(width, height);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      const fe = feImageRef.current;
      if (fe) {
        fe.setAttribute('href', dataUrl);
        fe.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', dataUrl);
      }
    }

    const handlePointerMove = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const btn = target.closest(LIQUID_GLASS_BUTTON_SELECTOR);
      if (!(btn instanceof HTMLElement)) return;
      if ((btn as HTMLButtonElement).disabled) return;
      const rect = btn.getBoundingClientRect();
      const { x, y } = computePointerPercent(e.clientX, e.clientY, rect);
      btn.style.setProperty('--mx', x);
      btn.style.setProperty('--my', y);
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const btn = target.closest(LIQUID_GLASS_BUTTON_SELECTOR);
      if (!(btn instanceof HTMLElement)) return;
      if ((btn as HTMLButtonElement).disabled) return;

      const rect = btn.getBoundingClientRect();
      const { x, y } = computePointerPercent(e.clientX, e.clientY, rect);
      const gleam = document.createElement('span');
      gleam.className = 'glass-click-gleam';
      gleam.setAttribute('aria-hidden', 'true');
      gleam.style.setProperty('--cx', x);
      gleam.style.setProperty('--cy', y);
      btn.appendChild(gleam);

      const cleanup = () => {
        if (gleam.parentNode) gleam.remove();
      };
      gleam.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 520);
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerdown', handlePointerDown, { passive: true });

    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <defs>
        <filter
          id="refract-pill"
          x="-5%"
          y="-5%"
          width="110%"
          height="110%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            ref={feImageRef}
            id="map-pill"
            x="0"
            y="0"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="normalMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="normalMap"
            scale="6.5"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
