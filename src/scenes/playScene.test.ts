import { EditScene } from './editScene';
import { PlayScene } from './playScene';
import { $scene } from './state';
import { defaultLevelConfig } from '@/game/levelConfig';
import {
  type LevelDefinition,
  deserializeLevel,
  serializeLevel,
} from '@/game/levelDefinition';
import { Ball } from '@/game/objects/ball';
import { BreakableWall } from '@/game/objects/breakableWall';
import { Door } from '@/game/objects/door';
import { Hole } from '@/game/objects/hole';
import { MovingWall } from '@/game/objects/movingWall';
import { Portal } from '@/game/objects/portal';
import { Tee } from '@/game/objects/tee';
import { Vector2 } from '@/utils/vec';
import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class Path2D {},
});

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
    const wall = new MovingWall({
      poses: [
        { vec: new Vector2(10, 0), instant: false, relative: true },
        { vec: new Vector2(0, 0), instant: false, relative: true },
      ],
    });
    const door = new Door({ poses: [new Vector2(0, 10)] });
    const ball = new Ball({ velocity: new Vector2(1, 0) });
    const level: LevelDefinition = {
      objects: [tee, wall, door, ball],
      config: defaultLevelConfig,
    };
    const edit = new EditScene(level);
    $scene.set(edit);

    wall.set('poses', [
      { vec: new Vector2(30, 40), instant: false, relative: true },
      { vec: new Vector2(0, 0), instant: false, relative: true },
    ]);
    wall.set('speed', 10);
    door.set('poses', [new Vector2(0, 50)]);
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
    tee.onPointerDown(play.runtime);

    expect(wall.moveTo).toEqual(new Vector2(30, 40));
    expect(wall.moveFrom).toEqual(new Vector2(0, 0));
    expect(wall.velocity).toEqual(new Vector2(6, 8));
    expect(door.moveTo).toEqual(new Vector2(0, 50));
    expect(door.moving).toBe(false);
    expect(ball.velocity).toEqual(new Vector2(2, 3));

    wall.moveTo = new Vector2(1, 1);
    play.runtime.resetState();
    expect(wall.moveTo).toEqual(new Vector2(30, 40));
    expect(play.activeTee).toBe(tee);
  });

  test('captures the active tee of the new scene and preserves later checkpoints', () => {
    const tee = new Tee({ active: true });
    const wall = new MovingWall({
      poses: [
        { vec: new Vector2(10, 0), instant: false, relative: true },
        { vec: new Vector2(0, 0), instant: false, relative: true },
      ],
    });
    const level: LevelDefinition = {
      objects: [tee, wall, new Ball({}), new Ball({})],
      config: defaultLevelConfig,
    };
    const play = new PlayScene(level);
    $scene.set(play);
    expect(play.runtime.stateStack[0]?.get(tee)?.active).toBe(true);

    wall.moveTo = new Vector2(7, 8);
    play.runtime.saveState();
    wall.moveTo = new Vector2(1, 2);
    play.runtime.loadLatestState();
    expect(wall.moveTo).toEqual(new Vector2(7, 8));
    play.runtime.popState();
    expect(wall.moveTo).toEqual(new Vector2(10, 0));
    expect(play.runtime.stateStack).toHaveLength(1);
  });

  test('starts each play session with a fresh checkpoint stack', () => {
    const wall = new MovingWall({
      poses: [
        { vec: new Vector2(10, 0), instant: false, relative: true },
        { vec: new Vector2(0, 0), instant: false, relative: true },
      ],
    });
    const level: LevelDefinition = {
      objects: [wall, new Ball({}), new Ball({}), new Ball({})],
      config: defaultLevelConfig,
    };
    const firstPlay = new PlayScene(level);
    const initial = firstPlay.runtime.stateStack[0];
    wall.moveTo = new Vector2(3, 4);
    firstPlay.runtime.saveState();

    const secondPlay = new PlayScene(level);
    expect(firstPlay.runtime.stateStack).toHaveLength(2);
    expect(secondPlay.runtime.stateStack).toHaveLength(1);
    expect(secondPlay.runtime.stateStack[0]).not.toBe(initial);
    expect('stateStack' in level).toBe(false);
    expect(wall.moveTo).toEqual(new Vector2(10, 0));
    secondPlay.runtime.loadLatestState();
    expect(wall.moveTo).toEqual(new Vector2(10, 0));
  });

  test('restores edited state before returning to the editor', () => {
    const tee = new Tee({ active: true });
    const ball = new Ball({ velocity: new Vector2(2, 3) });
    const level: LevelDefinition = {
      objects: [tee, ball],
      config: defaultLevelConfig,
    };
    const play = new PlayScene(level);
    $scene.set(play);
    ball.velocity = new Vector2(8, 9);
    play.runtime.saveState();
    tee.onPointerDown(play.runtime);
    expect(tee.ball).not.toBeNull();
    ball.velocity = new Vector2(12, 13);

    play.runtime.loadInitialState();
    const edit = new EditScene(level);
    $scene.set(edit);

    expect(ball.velocity).toEqual(new Vector2(2, 3));
    expect(tee.ball).toBeNull();
    expect(edit.objects.toArray()).toEqual([tee, ball]);
  });

  test('restores the owning scene even when another scene is globally active', () => {
    const tee = new Tee({ active: true });
    const level: LevelDefinition = {
      objects: [tee],
      config: defaultLevelConfig,
    };
    const play = new PlayScene(level);
    const extraBall = new Ball({});
    play.addObject(extraBall);
    const otherScene = new EditScene({
      objects: [],
      config: defaultLevelConfig,
    });
    $scene.set(otherScene);

    play.runtime.loadInitialState();

    expect(play.objects.toArray()).toEqual([tee]);
    expect(otherScene.objects.size).toBe(0);
    expect(play.activeTee).toBe(tee);
    expect(otherScene.activeTee).toBeNull();
  });

  test('removes all transient objects when restoring a checkpoint', () => {
    const play = new PlayScene({ objects: [], config: defaultLevelConfig });
    $scene.set(play);
    play.addObject(new Ball({}));
    play.addObject(new Ball({}));

    play.runtime.loadInitialState();

    expect(play.objects.size).toBe(0);
  });

  test('keeps the saved level format independent of runtime checkpoints', () => {
    const level: LevelDefinition = {
      objects: [new Ball({ velocity: new Vector2(2, 3) })],
      config: { ...defaultLevelConfig, wallHeight: 9 },
    };
    const play = new PlayScene(level);
    play.runtime.saveState();

    const serialized = serializeLevel(level);
    const loaded = deserializeLevel(serialized);

    expect(Object.keys(serialized).sort()).toEqual(['config', 'objects']);
    expect(serializeLevel(loaded)).toEqual(serialized);
    expect('stateStack' in loaded).toBe(false);
  });

  test('uses the owning runtime for portals, collisions and physics configuration', () => {
    const source = new Portal({});
    const destination = new Portal({ position: new Vector2(100, 0) });
    source.set('pairedPortalId', destination.id);
    const ball = new Ball({ velocity: new Vector2(4, 0) });
    const wall = new BreakableWall({});
    const scene = new PlayScene({
      objects: [source, destination, ball, wall],
      config: { ...defaultLevelConfig, dragCoefficient: 0.5, frictionForce: 0 },
    });

    const other = new EditScene({
      objects: [],
      config: { ...defaultLevelConfig, dragCoefficient: 0.1 },
    });
    $scene.set(other);

    source.onIntersects(ball, scene.runtime);
    expect(ball.pos.x).toBe(100);
    ball.postPhysics(scene.runtime);
    expect(ball.velocity.x).toBe(2);
    wall.onCollision(ball, scene.runtime);
    expect(scene.objects.getById(wall.id)).toBeNull();
    expect(other.objects.size).toBe(0);
  });

  test('ticks a runtime independently of the active scene', () => {
    const ball = new Ball({ velocity: new Vector2(4, 0) });
    const play = new PlayScene({
      objects: [ball],
      config: { ...defaultLevelConfig, dragCoefficient: 0.5, frictionForce: 0 },
    });
    const other = new EditScene({
      objects: [],
      config: { ...defaultLevelConfig, dragCoefficient: 0.1 },
    });
    $scene.set(other);

    play.runtime.tick();

    expect(ball.pos.x).toBe(4);
    expect(ball.velocity.x).toBe(2);
    expect(other.objects.size).toBe(0);
  });

  test('restores a checkpoint with no active tee', () => {
    const tee = new Tee({});
    const play = new PlayScene({ objects: [tee], config: defaultLevelConfig });
    play.runtime.activateTee(tee);

    play.runtime.loadInitialState();

    expect(play.activeTee).toBeNull();
  });

  test('editor activation follows its own runtime and is restored on reactivation', () => {
    const first = new Tee({ active: true });
    const second = new Tee({});
    const scene = new EditScene({
      objects: [first, second],
      config: defaultLevelConfig,
    });
    $scene.set(scene);
    second.set('active', true);
    expect(scene.activeTee).toBe(second);
    expect(first.get('active')).toBe(false);
    $scene.set(new EditScene({ objects: [], config: defaultLevelConfig }));
    $scene.set(scene);
    first.set('active', true);
    expect(scene.activeTee).toBe(first);
    expect(second.get('active')).toBe(false);
  });

  for (const action of ['undo', 'reset', 'dispose', 'fire'] as const) {
    test(`delayed hole focus: ${action}`, async () => {
      const tee = new Tee({ active: true });
      const next = new Tee({});
      const hole = new Hole({ nextTee: next.id, nextTeeDelay: 0.01 });
      const ball = new Ball({});
      const play = new PlayScene({
        objects: [tee, next, hole, ball],
        config: defaultLevelConfig,
      });
      $scene.set(play);
      const focus = spyOn(play, 'moveCameraTo');
      try {
        hole.onIntersects(ball, play.runtime);
        expect(play.activeTee).toBe(next);
        if (action === 'undo') play.runtime.popState();
        if (action === 'reset') play.runtime.resetState();
        if (action === 'dispose')
          $scene.set(
            new EditScene({ objects: [], config: defaultLevelConfig }),
          );
        const calls = focus.mock.calls.length;
        await Bun.sleep(40);
        expect(focus.mock.calls.length).toBe(
          calls + (action === 'fire' ? 1 : 0),
        );
      } finally {
        focus.mockRestore();
        play.dispose();
      }
    });
  }
});
