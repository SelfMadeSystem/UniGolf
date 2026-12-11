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
  test('reuses patterns across contexts without changing retained transforms', () => {
    const first = context();
    const second = context();
    const size = new Vector2(10, 20);
    const draws: number[] = [];
    const draw = (_ctx: OffscreenCanvasRenderingContext2D, scale: number) => {
      draws.push(scale);
    };
    const a = getCachePattern(first.ctx, 'reuse', draw, size, 1.1);
    const same = getCachePattern(second.ctx, 'reuse', draw, size, 2);
    const translated = getCachePattern(
      first.ctx,
      'reuse',
      draw,
      size,
      2,
      new Vector2(3, -4),
    );
    const rescaled = getCachePattern(
      first.ctx,
      'reuse',
      draw,
      size,
      4,
      undefined,
      2,
    );

    expect(same).toBe(a);
    expect(translated).not.toBe(a);
    expect(rescaled).not.toBe(a);
    expect(draws).toEqual([2, 2, 2]);
    expect(second.patterns).toHaveLength(0);
    expect(first.canvases.map(canvas => [canvas.width, canvas.height])).toEqual(
      [
        [20, 40],
        [20, 40],
        [20, 40],
      ],
    );
    expect(first.patterns[0]!.transform!.translation).toEqual([0, 0]);
    expect(first.patterns[0]!.transform!.factor).toBe(0.5);
    expect(first.patterns[1]!.transform!.translation).toEqual([3, -4]);
    expect(first.patterns[1]!.transform!.factor).toBe(0.5);
    expect(first.patterns[2]!.transform!.factor).toBe(0.25);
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
