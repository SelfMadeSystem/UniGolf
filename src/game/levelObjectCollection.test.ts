import { afterAll, describe, expect, spyOn, test } from 'bun:test';

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class Path2D {},
});

await import('@/scenes/state');
const { Ball } = await import('./objects/ball');
const { LevelObjectCollection } = await import('./levelObjectCollection');
const { AABB } = await import('@/utils/aabb');
const { Vector2 } = await import('@/utils/vec');

afterAll(() => {
  if (originalPath2D) {
    Object.defineProperty(globalThis, 'Path2D', originalPath2D);
  } else {
    Reflect.deleteProperty(globalThis, 'Path2D');
  }
});

describe('level object collection spatial indexes', () => {
  test('does not warn when bulk-loading new objects', () => {
    const warn = spyOn(console, 'warn');

    try {
      new LevelObjectCollection([new Ball({})]);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  test('updates spatial indexes for prepended objects', () => {
    const ball = new Ball({ position: new Vector2(0, 0) });
    const objects = new LevelObjectCollection();

    objects.prepend(ball);
    ball.pos = new Vector2(100, 100);

    expect([...objects.queryByBBox(new AABB([0, 0], [0, 0]))]).not.toContain(
      ball,
    );
    expect([
      ...objects.queryByBBox(new AABB([100, 100], [100, 100])),
    ]).toContain(ball);
  });

  test('does not reindex removed objects when they move', () => {
    const ball = new Ball({ position: new Vector2(0, 0) });
    const objects = new LevelObjectCollection([ball]);

    expect(objects.remove(ball)).toBe(true);
    ball.pos = new Vector2(100, 100);

    expect([
      ...objects.queryByBBox(new AABB([100, 100], [100, 100])),
    ]).not.toContain(ball);
  });

  test('replaces its contents from a one-shot iterable', () => {
    const ball = new Ball({ position: new Vector2(100, 100) });
    const objects = new LevelObjectCollection();
    const oneShotIterable = (function* () {
      yield ball;
    })();

    objects.replace(oneShotIterable);

    expect(objects.size).toBe(1);
    expect([
      ...objects.queryByBBox(new AABB([100, 100], [100, 100])),
    ]).toContain(ball);
  });
});
