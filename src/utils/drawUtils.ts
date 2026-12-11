import type { Vector2 } from './vec';

/**
 * Calculates the appropriate scale factor for a canvas based on its size, desired scale, and maximum allowed dimension.
 * @param size The size of the canvas
 * @param scale The desired scale factor
 * @param max The maximum allowed dimension for the canvas
 * @returns The calculated scale factor
 */
export function calculateScaleFactor(
  size: Vector2,
  scale: number,
  max: number,
): number {
  scale = 2 ** Math.ceil(Math.log2(scale));
  // Keep canvases at a sane size
  const maxDim = Math.max(size.x, size.y);
  if (maxDim * scale > max) {
    scale = 2 ** Math.floor(Math.log2(max / maxDim));
  }
  return scale;
}
