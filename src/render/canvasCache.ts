import { calculateScaleFactor } from '@/utils/drawUtils';
import type { Vector2 } from '@/utils/vec';

export const MAX_CANVAS_DIM = 4096;
const MAX_CACHE_SIZE = 64;

// Shared across all views so simultaneously previewed levels reuse patterns.
const cache = new Map<string, CanvasPattern>();

/**
 * Returns a cached repeating pattern. On a miss, `draw` fills a canvas using
 * the effective drawing scale. The key must uniquely describe the content;
 * size and scale are included in the cache key automatically.
 *
 * The pattern is automatically scaled and translated according to the provided
 * parameters, so the consumer should immediately use the pattern, not store it
 * for later use as the translation may change before the pattern is used.
 */
export function getCachePattern(
  ctx: CanvasRenderingContext2D,
  key: string,
  draw: (
    ctx: OffscreenCanvasRenderingContext2D,
    scale: number,
    size: Vector2,
  ) => void,
  size: Vector2,
  scale: number,
  translation?: Vector2,
  drawScale = scale,
): CanvasPattern {
  const patternScale = calculateScaleFactor(size, scale, MAX_CANVAS_DIM);
  drawScale = calculateScaleFactor(size, drawScale, MAX_CANVAS_DIM);
  const fullKey = JSON.stringify([key, size.x, size.y, drawScale]);
  const cached = cache.get(fullKey);
  if (cached) {
    cache.delete(fullKey);
    cache.set(fullKey, cached);
    cached.setTransform(
      new DOMMatrix()
        .translate(...(translation?.a ?? [0, 0]))
        .scale(1 / patternScale),
    );
    return cached;
  }
  const canvasSize = size.mult(drawScale);
  const canvas = new OffscreenCanvas(...canvasSize.a);
  const cacheCtx = canvas.getContext('2d');
  if (!cacheCtx) throw new Error('Failed to create cache canvas context');
  draw(cacheCtx, drawScale, canvasSize);
  const pattern = ctx.createPattern(canvas, 'repeat');
  if (!pattern) throw new Error('Failed to create repeating pattern');
  pattern.setTransform(
    new DOMMatrix()
      .translate(...(translation?.a ?? [0, 0]))
      .scale(1 / patternScale),
  );
  cache.set(fullKey, pattern);
  while (cache.size > MAX_CACHE_SIZE) {
    const oldest = cache.keys().next().value!;
    cache.delete(oldest);
  }
  return pattern;
}
