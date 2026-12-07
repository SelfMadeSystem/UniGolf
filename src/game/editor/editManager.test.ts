import { defaultLevelConfig } from '../levelConfig';
import { Ball } from '../objects/ball';
import { Hole } from '../objects/hole';
import { Wall } from '../objects/wall';
import { SelectObjectMode } from './modes/selectObjectMode';
import { $selectedPlaceable } from './state';
import type { PointerInfo } from '@/render/pointerEvents';
import { EditScene } from '@/scenes/editScene';
import { $scene } from '@/scenes/state';
import { Vector2 } from '@/utils/vec';
import { afterAll, afterEach, describe, expect, test } from 'bun:test';

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class Path2D {},
});

const originalScene = $scene.get();
type LevelDefinition = import('@/game/levelDefinition').LevelDefinition;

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

function pointer(x: number, y: number, eventType: PointerInfo['eventType']) {
  return {
    pos: new Vector2(x, y),
    leftButton: eventType !== 'pointerup',
    rightButton: false,
    middleButton: false,
    shift: false,
    ctrl: false,
    alt: false,
    event: new Event(eventType) as PointerEvent,
    eventType,
  } satisfies PointerInfo<PointerEvent>;
}

describe('editor hover highlighting', () => {
  test('keeps the place tool active after dragging a newly placed object', () => {
    const otherBall = new Ball({ position: new Vector2(200, 0) });
    const level: LevelDefinition = {
      objects: [otherBall],
      config: defaultLevelConfig,
    };
    const scene = new EditScene(level);
    $scene.set(scene);
    const manager = scene.editManager;
    $selectedPlaceable.set({
      id: 'test-ball',
      name: 'Ball',
      icon: 'ball',
      clazz: Ball,
      noSize: true,
    });

    manager.selectedTool = 'place';
    manager.setMode('place');

    manager.pointerdown(pointer(0, 0, 'pointerdown'));
    manager.pointerup(pointer(0, 0, 'pointerup'));
    const placed = [...manager.selectedObjects][0]!;
    const start = placed.pos;
    manager.pointerdown(pointer(start.x, start.y, 'pointerdown'));
    manager.pointermove(pointer(start.x + 50, start.y, 'pointermove'));
    manager.pointerup(pointer(start.x + 50, start.y, 'pointerup'));

    expect(placed.pos.x).toBeGreaterThan(start.x);
    expect(manager.currentMode).toBe(manager.placeMode);
    expect(manager.highlightedObject).toBeNull();
    manager.pointermove(pointer(200, 0, 'pointermove'));
    expect(manager.highlightedObject).toBeNull();

    manager.pointerdown(pointer(200, 0, 'pointerdown'));
    manager.pointerup(pointer(200, 0, 'pointerup'));
    expect(level.objects).toHaveLength(3);
    expect([...manager.selectedObjects].map(object => object.id)).not.toContain(
      otherBall.id,
    );
  });

  test('does not highlight objects in place mode', () => {
    const placedBall = new Ball({ position: new Vector2(0, 0) });
    const hoveredBall = new Ball({ position: new Vector2(100, 0) });
    const level: LevelDefinition = {
      objects: [placedBall, hoveredBall],
      config: defaultLevelConfig,
    };
    const scene = new EditScene(level);
    $scene.set(scene);
    const manager = scene.editManager;

    manager.pointerdown(pointer(0, 0, 'pointerdown'));
    manager.pointerup(pointer(0, 0, 'pointerup'));
    manager.selectedTool = 'place';
    manager.pointerdown(pointer(0, 0, 'pointerdown'));
    manager.pointerup(pointer(0, 0, 'pointerup'));
    manager.pointermove(pointer(100, 0, 'pointermove'));

    expect(manager.highlightedObject).toBeNull();
  });

  test('does not highlight objects in pan mode', () => {
    const ball = new Ball({ position: new Vector2(100, 0) });
    const level: LevelDefinition = {
      objects: [ball],
      config: defaultLevelConfig,
    };
    const scene = new EditScene(level);
    $scene.set(scene);
    const manager = scene.editManager;

    manager.selectedTool = 'pan';
    manager.pointerdown(pointer(0, 0, 'pointerdown'));
    manager.pointermove(pointer(100, 0, 'pointermove'));

    expect(manager.highlightedObject).toBeNull();
  });

  test('highlights objects in select mode', () => {
    const ball = new Ball({ position: new Vector2(100, 0) });
    const level: LevelDefinition = {
      objects: [ball],
      config: defaultLevelConfig,
    };
    const scene = new EditScene(level);
    $scene.set(scene);

    scene.editManager.pointermove(pointer(100, 0, 'pointermove'));

    expect(scene.editManager.highlightedObject?.id).toBe(ball.id);
  });

  test.each([false, true])(
    'restores select hover after clicking or dragging an object (drag: %s)',
    drag => {
      const selectedBall = new Ball({ position: new Vector2(0, 0) });
      const otherBall = new Ball({ position: new Vector2(200, 0) });
      const level: LevelDefinition = {
        objects: [selectedBall, otherBall],
        config: defaultLevelConfig,
      };
      const scene = new EditScene(level);
      $scene.set(scene);
      const manager = scene.editManager;

      manager.pointerdown(pointer(0, 0, 'pointerdown'));
      if (drag) manager.pointermove(pointer(50, 0, 'pointermove'));
      manager.pointerup(pointer(drag ? 50 : 0, 0, 'pointerup'));
      manager.pointermove(pointer(200, 0, 'pointermove'));

      expect(manager.currentMode === manager.selectMode).toBe(true);
      expect(manager.highlightedObject?.id).toBe(otherBall.id);
    },
  );

  test.each(['place', 'pan'] as const)(
    'returns to %s mode after resizing and using a handle',
    tool => {
      const ball = new Ball({ position: new Vector2(0, 0) });
      const otherBall = new Ball({ position: new Vector2(200, 0) });
      const level: LevelDefinition = {
        objects: [ball, otherBall],
        config: defaultLevelConfig,
      };
      const scene = new EditScene(level);
      $scene.set(scene);
      const manager = scene.editManager;

      manager.pointerdown(pointer(0, 0, 'pointerdown'));
      manager.pointerup(pointer(0, 0, 'pointerup'));
      manager.selectedTool = tool;
      manager.setMode(tool);

      const bounds = ball.getAABB();
      manager.pointerdown(
        pointer(bounds.right + 5, bounds.bottom + 5, 'pointerdown'),
      );
      expect(manager.currentMode === manager.resizeMode).toBe(true);
      manager.pointermove(
        pointer(bounds.right + 30, bounds.bottom + 30, 'pointermove'),
      );
      manager.pointerup(
        pointer(bounds.right + 30, bounds.bottom + 30, 'pointerup'),
      );
      expect(
        manager.currentMode ===
          (tool === 'place' ? manager.placeMode : manager.panMode),
      ).toBe(true);

      const resizedBounds = ball.getAABB();
      manager.pointerdown(
        pointer(resizedBounds.right + 5, resizedBounds.top - 5, 'pointerdown'),
      );
      expect(manager.currentMode === manager.dummyMode).toBe(true);
      manager.pointerup(
        pointer(resizedBounds.right + 5, resizedBounds.top - 5, 'pointerup'),
      );
      manager.pointermove(pointer(200, 0, 'pointermove'));

      expect(
        manager.currentMode ===
          (tool === 'place' ? manager.placeMode : manager.panMode),
      ).toBe(true);
      expect(manager.highlightedObject).toBeNull();
    },
  );

  test('uses the topmost matching object in the object picker', () => {
    const lowerBall = new Ball({ position: new Vector2(0, 0) });
    const upperBall = new Ball({ position: new Vector2(0, 0) });
    const level: LevelDefinition = {
      objects: [lowerBall, upperBall],
      config: defaultLevelConfig,
    };
    const scene = new EditScene(level);
    $scene.set(scene);
    const manager = scene.editManager;
    manager.currentMode = new SelectObjectMode(
      manager,
      s => s instanceof Ball,
      () => {},
      () => {},
      manager.selectMode,
    );

    manager.pointermove(pointer(0, 0, 'pointermove'));

    expect(manager.highlightedObject?.id).toBe(upperBall.id);
  });
});

describe('resize flipping', () => {
  function startResize(objects: LevelDefinition['objects']) {
    const scene = new EditScene({ objects, config: defaultLevelConfig });
    $scene.set(scene);
    const manager = scene.editManager;
    manager.selectedObjects = new Set(objects);
    const bounds = manager.getSelectedAABB()!;
    manager.pointerdown(
      pointer(bounds.right + 5, bounds.bottom + 5, 'pointerdown'),
    );
    expect(manager.currentMode).toBe(manager.resizeMode);
    return manager;
  }

  test('crosses each axis repeatedly without zero scale and restores flips on undo and redo', () => {
    const wall = new Wall({
      position: new Vector2(20, 20),
      scale: new Vector2(40, 40),
      shape: 'triangle',
    });
    const manager = startResize([wall]);

    manager.pointermove(pointer(0, 0, 'pointermove'));
    expect(wall.scale.x).toBe(1);
    expect(wall.scale.y).toBe(1);
    manager.pointermove(pointer(-50, 50, 'pointermove'));
    expect(wall.scale.x).toBeCloseTo(-50);
    expect(wall.scale.y).toBeCloseTo(50);
    expect(wall.pos).toEqual(new Vector2(-25, 25));
    expect(wall.isPointInside(new Vector2(-10, 40))).toBe(true);
    expect(wall.isPointInside(new Vector2(-40, 10))).toBe(false);
    manager.pointermove(pointer(-50, -50, 'pointermove'));
    expect(wall.scale).toEqual(new Vector2(-50, -50));
    manager.pointermove(pointer(50, -50, 'pointermove'));
    expect(wall.scale).toEqual(new Vector2(50, -50));
    manager.pointermove(pointer(-50, 50, 'pointermove'));
    manager.pointerup(pointer(-50, 50, 'pointerup'));

    expect(wall.scale).toEqual(new Vector2(-50, 50));
    expect(wall.pos).toEqual(new Vector2(-25, 25));
    manager.history.undo();
    expect(wall.scale).toEqual(new Vector2(40, 40));
    expect(wall.pos).toEqual(new Vector2(20, 20));
    manager.history.redo();
    expect(wall.scale).toEqual(new Vector2(-50, 50));
    expect(wall.pos).toEqual(new Vector2(-25, 25));
    expect(new Wall(wall.serialize()).scale).toEqual(new Vector2(-50, 50));
  });

  test('preserves an existing negative scale through snapping and history', () => {
    const wall = new Wall({
      position: new Vector2(20, 20),
      scale: new Vector2(-40, 40),
    });
    const manager = startResize([wall]);
    manager.pointermove(pointer(60, 60, 'pointermove'));
    manager.pointerup(pointer(60, 60, 'pointerup'));
    expect(wall.scale).toEqual(new Vector2(-50, 50));
    manager.history.undo();
    expect(wall.scale).toEqual(new Vector2(-40, 40));
    manager.history.redo();
    expect(wall.scale).toEqual(new Vector2(-50, 50));
  });

  test('snaps a tiny flipped shape on the flipped side of the anchor', () => {
    const wall = new Wall({
      position: new Vector2(20, 20),
      scale: new Vector2(40, 40),
    });
    const manager = startResize([wall]);
    manager.pointermove(pointer(-1, -1, 'pointermove'));
    manager.pointerup(pointer(-1, -1, 'pointerup'));
    expect(wall.scale).toEqual(new Vector2(-25, -25));
    expect(wall.getAABB().br).toEqual(new Vector2(0, 0));
  });

  test('mirrors mixed selections while keeping circular radii positive', () => {
    const wall = new Wall({
      position: new Vector2(20, 20),
      scale: new Vector2(40, 40),
    });
    const ball = new Ball({ position: new Vector2(60, 20), radius: 10 });
    const manager = startResize([wall, ball]);
    manager.pointermove(pointer(-35, 10, 'pointermove'));
    manager.pointermove(pointer(-70, 40, 'pointermove'));
    expect(wall.scale).toEqual(new Vector2(-40, 40));
    expect(wall.pos).toEqual(new Vector2(-20, 20));
    expect(ball.pos).toEqual(new Vector2(-60, 20));
    expect(ball.radius).toBe(10);
    manager.pointerup(pointer(-70, 40, 'pointerup'));
    manager.history.undo();
    expect(wall.scale).toEqual(new Vector2(40, 40));
    expect(ball.radius).toBe(10);
    manager.history.redo();
    expect(wall.scale.x).toBeLessThan(0);
    expect(ball.radius).toBeGreaterThan(0);
  });

  test.each([new Ball({ radius: 10 }), new Hole({ radius: 20 })])(
    'keeps a single circular object valid across the anchor',
    object => {
      const manager = startResize([object]);
      const anchor = object.getAABB().tl;
      manager.pointermove(pointer(anchor.x - 50, anchor.y - 50, 'pointermove'));
      expect(object.radius).toBeGreaterThan(0);
      expect(object.pos.x).toBeLessThan(anchor.x);
      expect(object.pos.y).toBeLessThan(anchor.y);
      manager.pointerup(pointer(anchor.x - 50, anchor.y - 50, 'pointerup'));
      expect(object.radius).toBeGreaterThan(0);
    },
  );
});
