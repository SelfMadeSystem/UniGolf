import type { Level } from '@/game/levelConfig';
import { afterAll, afterEach, describe, expect, test } from 'bun:test';

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class Path2D {},
});

const { $scene } = await import('@/scenes/state');
const { Ball } = await import('@/game/objects/ball');
const { Door } = await import('@/game/objects/door');
const { MovingWall } = await import('@/game/objects/movingWall');
const { Tee } = await import('@/game/objects/tee');
const { defaultLevelConfig } = await import('@/game/levelConfig');
const { EditScene } = await import('@/scenes/editScene');
const { PlayScene } = await import('@/scenes/playScene');
const { Vector2 } = await import('@/utils/vec');

const originalScene = $scene.get();

afterEach(() => {
  $scene.set(originalScene);
});

afterAll(() => {
  if (originalPath2D) {
    Object.defineProperty(globalThis, 'Path2D', originalPath2D);
  } else {
    Reflect.deleteProperty(globalThis, 'Path2D');
  }
});

describe('play scene checkpoints', () => {
  test('shooting and restarting restore edited, initialized object state', () => {
    const tee = new Tee({ active: true });
    const wall = new MovingWall({ moveTo: new Vector2(10, 0) });
    const door = new Door({ moveTo: new Vector2(0, 10) });
    const ball = new Ball({ velocity: new Vector2(1, 0) });
    const level: Level = {
      objects: [tee, wall, door, ball],
      config: defaultLevelConfig,
      stateStack: [],
    };
    const edit = new EditScene(level);
    $scene.set(edit);

    wall.set('moveTo', new Vector2(30, 40));
    wall.set('speed', 10);
    door.set('moveTo', new Vector2(0, 50));
    ball.set('velocity', new Vector2(2, 3));

    const play = new PlayScene(level);
    $scene.set(play);
    expect(wall.moveTo).toEqual(new Vector2(30, 40));
    expect(wall.velocity).toEqual(new Vector2(6, 8));
    expect(door.moveTo).toEqual(new Vector2(0, 50));
    expect(ball.velocity).toEqual(new Vector2(2, 3));

    wall.moveTo = new Vector2(0, 0);
    wall.moveFrom = new Vector2(30, 40);
    door.moveTo = new Vector2(0, 0);
    door.moving = true;
    ball.velocity = new Vector2(9, 9);
    tee.onPointerDown();

    expect(wall.moveTo).toEqual(new Vector2(30, 40));
    expect(wall.moveFrom).toEqual(new Vector2(0, 0));
    expect(wall.velocity).toEqual(new Vector2(6, 8));
    expect(door.moveTo).toEqual(new Vector2(0, 50));
    expect(door.moving).toBe(false);
    expect(ball.velocity).toEqual(new Vector2(2, 3));

    wall.moveTo = new Vector2(1, 1);
    play.resetState();
    expect(wall.moveTo).toEqual(new Vector2(30, 40));
    expect(play.activeTee).toBe(tee);
  });

  test('captures the active tee of the new scene and preserves later checkpoints', () => {
    const tee = new Tee({ active: true });
    const wall = new MovingWall({ moveTo: new Vector2(10, 0) });
    const level: Level = {
      objects: [tee, wall, new Ball({}), new Ball({})],
      config: defaultLevelConfig,
      stateStack: [],
    };
    const play = new PlayScene(level);
    $scene.set(play);
    expect(level.stateStack[0]?.get(tee)?.active).toBe(true);

    wall.moveTo = new Vector2(7, 8);
    play.saveState();
    wall.moveTo = new Vector2(1, 2);
    play.loadLatestState();
    expect(wall.moveTo).toEqual(new Vector2(7, 8));
    play.popState();
    expect(wall.moveTo).toEqual(new Vector2(10, 0));
    expect(level.stateStack).toHaveLength(1);
  });

  test('does not replace an existing initial checkpoint when starting play', () => {
    const wall = new MovingWall({ moveTo: new Vector2(10, 0) });
    const level: Level = {
      objects: [wall, new Ball({}), new Ball({}), new Ball({})],
      config: defaultLevelConfig,
      stateStack: [],
    };
    const firstPlay = new PlayScene(level);
    const initial = level.stateStack[0];
    wall.moveTo = new Vector2(3, 4);
    firstPlay.saveState();

    const secondPlay = new PlayScene(level);
    expect(level.stateStack).toHaveLength(2);
    expect(level.stateStack[0]).toBe(initial);
    expect(wall.moveTo).toEqual(new Vector2(10, 0));
    secondPlay.loadLatestState();
    expect(wall.moveTo).toEqual(new Vector2(3, 4));
  });
});
