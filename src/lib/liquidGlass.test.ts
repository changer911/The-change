import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PILL_NORMAL_MAP,
  computeConvexNormalMapPixels,
  computePointerPercent,
} from './liquidGlass';

test('liquidGlass SDF convex normal map encodes flat center and directional bevel edges', () => {
  const pixels = computeConvexNormalMapPixels(DEFAULT_PILL_NORMAL_MAP);
  const { width, height } = DEFAULT_PILL_NORMAL_MAP;
  assert.equal(pixels.length, width * height * 4);

  // Center pixel is flat (128, 128, 255, 255)
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const centerIdx = (cy * width + cx) * 4;
  assert.equal(pixels[centerIdx], 128);
  assert.equal(pixels[centerIdx + 1], 128);
  assert.equal(pixels[centerIdx + 2], 255);
  assert.equal(pixels[centerIdx + 3], 255);

  // Top edge inside bevel has negative ny (G < 128)
  const topBevelIdx = (2 * width + cx) * 4;
  assert.ok(pixels[topBevelIdx + 1] < 128, 'top bevel normal should point upward');

  // Bottom edge inside bevel has positive ny (G > 128)
  const bottomBevelIdx = ((height - 3) * width + cx) * 4;
  assert.ok(pixels[bottomBevelIdx + 1] > 128, 'bottom bevel normal should point downward');

  // Left edge inside bevel has negative nx (R < 128)
  const leftBevelIdx = (cy * width + 2) * 4;
  assert.ok(pixels[leftBevelIdx] < 128, 'left bevel normal should point left');

  // Right edge inside bevel has positive nx (R > 128)
  const rightBevelIdx = (cy * width + (width - 3)) * 4;
  assert.ok(pixels[rightBevelIdx] > 128, 'right bevel normal should point right');
});

test('computePointerPercent clamps coordinates cleanly within 0.0% to 100.0%', () => {
  assert.deepEqual(
    computePointerPercent(50, 20, { left: 0, top: 0, width: 100, height: 40 }),
    { x: '50.0%', y: '50.0%' },
  );
  assert.deepEqual(
    computePointerPercent(-25, 200, { left: 0, top: 0, width: 100, height: 40 }),
    { x: '0.0%', y: '100.0%' },
  );
  assert.deepEqual(
    computePointerPercent(10, 10, { left: 10, top: 10, width: 0, height: 0 }),
    { x: '0.0%', y: '0.0%' },
  );
});
