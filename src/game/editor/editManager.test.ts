import type { PointerInfo } from '@/render/pointerEvents';
import { Vector2 } from '@/utils/vec';
import { afterAll, afterEach, describe, expect, test } from 'bun:test';

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class Path2D {},
});

const { $scene } = await import('@/scenes/state');
const originalScene = $scene.get();
const { defaultLevelConfig } = await import('@/game/levelConfig');
const { Ball } = await import('@/game/objects/ball');
const { $selectedPlaceable } = await import('./state');
const { SelectObjectMode } = await import('./modes/selectObjectMode');
const { EditScene } = await import('@/scenes/editScene');
type Level = import('@/game/levelConfig').Level;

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
    const level: Level = {
      objects: [otherBall],
      config: defaultLevelConfig,
      stateStack: [],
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
    const level: Level = {
      objects: [placedBall, hoveredBall],
      config: defaultLevelConfig,
      stateStack: [],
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
    const level: Level = {
      objects: [ball],
      config: defaultLevelConfig,
      stateStack: [],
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
    const level: Level = {
      objects: [ball],
      config: defaultLevelConfig,
      stateStack: [],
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
      const level: Level = {
        objects: [selectedBall, otherBall],
        config: defaultLevelConfig,
        stateStack: [],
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
      const level: Level = {
        objects: [ball, otherBall],
        config: defaultLevelConfig,
        stateStack: [],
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
    const level: Level = {
      objects: [lowerBall, upperBall],
      config: defaultLevelConfig,
      stateStack: [],
    };
    const scene = new EditScene(level);
    $scene.set(scene);
    const manager = scene.editManager;
    manager.currentMode = new SelectObjectMode(
      manager,
      Ball,
      () => {},
      () => {},
      manager.selectMode,
    );

    manager.pointermove(pointer(0, 0, 'pointermove'));

    expect(manager.highlightedObject?.id).toBe(upperBall.id);
  });
});
