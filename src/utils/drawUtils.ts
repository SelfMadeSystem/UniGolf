import type { Vector2 } from './vec';
import { MAX_CANVAS_DIM } from '@/render/canvasCache';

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

/**
 * Creates a repeating pattern for a given image, taking into account device pixel ratio zoom, size, and optional translation.
 * @param ctx The rendering context used to create the pattern
 * @param image The source image for the pattern
 * @param dprZoom The device pixel ratio zoom factor
 * @param size The size of the pattern
 * @param translation Optional translation for the pattern
 * @returns The created CanvasPattern
 */
export function createRepeatingPattern(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  dprZoom: number,
  size: Vector2,
  translation?: Vector2,
): CanvasPattern {
  const scale = calculateScaleFactor(size, dprZoom, MAX_CANVAS_DIM);
  const pattern = ctx.createPattern(image, 'repeat');
  if (!pattern) throw new Error('Failed to create repeating pattern');
  pattern.setTransform(
    new DOMMatrix().translate(...(translation?.a ?? [0, 0])).scale(1 / scale),
  );
  return pattern;
}
