import { calculateScaleFactor } from '@/utils/drawUtils';
import type { Vector2 } from '@/utils/vec';

export const MAX_CANVAS_DIM = 4096;
const MAX_CACHE_SIZE = 64;

// Shared across all views so simultaneously previewed levels reuse canvases.
const cache = new Map<string, HTMLCanvasElement>();

/**
 * Returns a cached canvas of `size * scale'` pixels, where `scale'` is
 * `calculateScaleFactor(size, scale, MAX_CANVAS_DIM)`. On a miss, `draw` is
 * called once with a context and that effective scale to fill the canvas.
 * The key must uniquely describe the drawn content (excluding size/scale).
 */
export function getCacheCanvas(
  key: string,
  draw: (ctx: CanvasRenderingContext2D, scale: number, size: Vector2) => void,
  size: Vector2,
  scale: number,
): HTMLCanvasElement {
  scale = calculateScaleFactor(size, scale, MAX_CANVAS_DIM);
  const fullKey = `${key}:${size.s}:${scale}`;
  const cached = cache.get(fullKey);
  if (cached) {
    cache.delete(fullKey);
    cache.set(fullKey, cached);
    return cached;
  }
  const canvas = document.createElement('canvas');
  size = size.mult(scale);
  canvas.width = size.x;
  canvas.height = size.y;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create cache canvas context');
  draw(ctx, scale, size);
  cache.set(fullKey, canvas);
  while (cache.size > MAX_CACHE_SIZE) {
    const oldest = cache.keys().next().value!;
    const old = cache.get(oldest)!;
    old.width = old.height = 0;
    cache.delete(oldest);
  }
  return canvas;
}
