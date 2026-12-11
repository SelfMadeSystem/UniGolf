import { getCachePattern } from './canvasCache';
import { Vector2 } from '@/utils/vec';
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

const originalCanvas = Object.getOwnPropertyDescriptor(
  globalThis,
  'OffscreenCanvas',
);
const originalMatrix = Object.getOwnPropertyDescriptor(globalThis, 'DOMMatrix');

class TestCanvas {
  constructor(
    public width: number,
    public height: number,
  ) {}

  getContext() {
    return {};
  }
}

class TestMatrix {
  translation: number[] = [];
  factor = 1;

  translate(x: number, y: number) {
    this.translation = [x, y];
    return this;
  }

  scale(factor: number) {
    this.factor = factor;
    return this;
  }
}

class TestPattern {
  transform?: TestMatrix;

  setTransform(transform: TestMatrix) {
    this.transform = transform;
  }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'OffscreenCanvas', {
    configurable: true,
    value: TestCanvas,
  });
  Object.defineProperty(globalThis, 'DOMMatrix', {
    configurable: true,
    value: TestMatrix,
  });
});

afterAll(() => {
  if (originalCanvas)
    Object.defineProperty(globalThis, 'OffscreenCanvas', originalCanvas);
  else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  if (originalMatrix)
    Object.defineProperty(globalThis, 'DOMMatrix', originalMatrix);
  else Reflect.deleteProperty(globalThis, 'DOMMatrix');
});

function context() {
  const canvases: TestCanvas[] = [];
  const patterns: TestPattern[] = [];
  const ctx = {
    createPattern(canvas: TestCanvas, repetition: string) {
      expect(repetition).toBe('repeat');
      canvases.push(canvas);
      const pattern = new TestPattern();
      patterns.push(pattern);
      return pattern;
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, canvases, patterns };
}

describe('pattern cache', () => {
  test('reuses patterns with different translations', () => {
    const { ctx, canvases, patterns } = context();
    const size = new Vector2(10, 10);
    const draw = () => {};
    const first = getCachePattern(ctx, 'translate', draw, size, 1);
    const translated = getCachePattern(
      ctx,
      'translate',
      draw,
      size,
      1,
      new Vector2(5, 5),
    );
    expect(first).toBe(translated);
    expect(patterns).toHaveLength(1);
  });

  test('keeps drawing and pattern scales independent and capped', () => {
    const { ctx, canvases, patterns } = context();
    const size = new Vector2(3000, 1000);
    const draws: Array<[number, number, number]> = [];
    const draw = (
      _ctx: OffscreenCanvasRenderingContext2D,
      scale: number,
      drawnSize: Vector2,
    ) => draws.push([scale, drawnSize.x, drawnSize.y]);
    getCachePattern(ctx, 'scales', draw, size, 4, undefined, 0.5);
    getCachePattern(ctx, 'scales', draw, size, 4);

    expect(draws).toEqual([
      [0.5, 1500, 500],
      [1, 3000, 1000],
    ]);
    expect(canvases.map(canvas => canvas.width)).toEqual([1500, 3000]);
    expect(patterns.map(pattern => pattern.transform!.factor)).toEqual([1, 1]);
  });

  test('evicts the least recently used pattern', () => {
    const { ctx, patterns } = context();
    const size = new Vector2(1, 1);
    const draw = () => {};
    const first = getCachePattern(ctx, 'lru-0', draw, size, 1);
    const second = getCachePattern(ctx, 'lru-1', draw, size, 1);
    for (let i = 2; i < 64; i++) {
      getCachePattern(ctx, `lru-${i}`, draw, size, 1);
    }
    expect(getCachePattern(ctx, 'lru-0', draw, size, 1)).toBe(first);
    getCachePattern(ctx, 'lru-64', draw, size, 1);
    expect(getCachePattern(ctx, 'lru-1', draw, size, 1)).not.toBe(second);
    expect(patterns).toHaveLength(66);
  });
});
