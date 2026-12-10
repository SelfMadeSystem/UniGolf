import { calculateScaleFactor } from '@/utils/drawUtils';
import type { Vector2 } from '@/utils/vec';

export const MAX_CANVAS_DIM = 4096;
const MAX_CACHE_SIZE = 64;

// Shared across all views so simultaneously previewed levels reuse canvases.
const cache = new Map<string, ImageBitmap>();

/**
 * Returns a cached bitmap of `size * scale'` pixels, where `scale'` is
 * `calculateScaleFactor(size, scale, MAX_CANVAS_DIM)`. On a miss, `draw` is
 * called once with a context and that effective scale to fill the canvas.
 * The key must uniquely describe the drawn content (excluding size/scale).
 */
export function getCacheBitmap(
  key: string,
  draw: (
    ctx: OffscreenCanvasRenderingContext2D,
    scale: number,
    size: Vector2,
  ) => void,
  size: Vector2,
  scale: number,
): ImageBitmap {
  scale = calculateScaleFactor(size, scale, MAX_CANVAS_DIM);
  const fullKey = `${key}:${size.s}:${scale}`;
  const cached = cache.get(fullKey);
  if (cached) {
    cache.delete(fullKey);
    cache.set(fullKey, cached);
    return cached;
  }
  size = size.mult(scale);
  const canvas = new OffscreenCanvas(...size.a);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create cache canvas context');
  draw(ctx, scale, size);
  const bitmap = canvas.transferToImageBitmap();
  cache.set(fullKey, bitmap);
  while (cache.size > MAX_CACHE_SIZE) {
    const oldest = cache.keys().next().value!;
    const old = cache.get(oldest)!;
    old.close?.();
    cache.delete(oldest);
  }
  return bitmap;
}
