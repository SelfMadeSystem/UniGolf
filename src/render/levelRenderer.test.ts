import type { RenderInfo } from './drawable';
import { LevelRenderer } from './levelRenderer';
import { defaultLevelConfig } from '@/game/levelConfig';
import { LevelObjectCollection } from '@/game/levelObjectCollection';
import { Floor } from '@/game/objects/floor';
import { Wall } from '@/game/objects/wall';
import { Water } from '@/game/objects/water';
import { PlayScene } from '@/scenes/playScene';
import { $scene } from '@/scenes/state';
import { AABB } from '@/utils/aabb';
import { Vector2 } from '@/utils/vec';
import { afterAll, describe, expect, test } from 'bun:test';
import { initSync } from 'ishape_wasm';

initSync({
  module: await Bun.file(
    new URL('../../lib/ishape_wasm/ishape_wasm_bg.wasm', import.meta.url),
  ).arrayBuffer(),
});

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
class TestPath {
  paths: TestPath[] = [];
  points: number[][] = [];
  moveTo(x: number, y: number) {
    this.points.push([x, y]);
  }
  lineTo(x: number, y: number) {
    this.points.push([x, y]);
  }
  closePath() {}
  arc() {}
  rect() {}
  addPath(path: TestPath) {
    this.paths.push(path);
  }
}
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: TestPath,
});

afterAll(() => {
  if (originalPath2D)
    Object.defineProperty(globalThis, 'Path2D', originalPath2D);
  else Reflect.deleteProperty(globalThis, 'Path2D');
});

function frame(overrides: Partial<RenderInfo> = {}): RenderInfo {
  return {
    delta: 16,
    tick: 0,
    tickInterp: 0,
    tickWithInterp: 0,
    visibleArea: new AABB([-1000, -1000], [1000, 1000]),
    zoom: 1,
    dprZoom: 1,
    config: { ...defaultLevelConfig },
    playing: false,
    activeTee: null,
    shadowPath: new Path2D(),
    ctx: canvas().ctx,
    ...overrides,
  };
}

function canvas() {
  const fills: string[] = [];
  const fillPaths: TestPath[] = [];
  const events: string[] = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineJoin: '',
    fill(path: TestPath) {
      fills.push(this.fillStyle);
      fillPaths.push(path);
    },
    stroke() {
      events.push('stroke');
    },
    save() {
      events.push('save');
    },
    clip() {
      events.push('clip');
    },
    createPattern() {
      return null;
    },
    drawImage() {
      events.push('tile');
    },
    restore() {
      events.push('restore');
    },
  };
  return {
    ctx: context as unknown as CanvasRenderingContext2D,
    fills,
    fillPaths,
    events,
  };
}

describe('level renderer', () => {
  test('isolates batch membership and per-frame config across views', () => {
    const floorA = new Floor({ floorColor: '#112233' });
    const floorB = new Floor({ floorColor: '#445566' });
    const objectsA = new LevelObjectCollection([floorA, new Water({})]);
    const objectsB = new LevelObjectCollection([floorB, new Water({})]);
    const rendererA = new LevelRenderer(objectsA);
    const rendererB = new LevelRenderer(objectsB);
    const first = canvas();
    const second = canvas();
    const infoA = frame({
      config: { ...defaultLevelConfig, waterFillColor: '#aabbcc' },
    });
    const infoB = frame({
      config: { ...defaultLevelConfig, waterFillColor: '#ddeeff' },
    });

    rendererA.render(infoA, first.ctx);
    rendererB.render(infoB, second.ctx);
    expect(first.fills).toContain('#112233');
    expect(first.fills).toContain('#aabbcc');
    expect(first.fills).not.toContain('#445566');
    expect(second.fills).toContain('#445566');
    expect(second.fills).toContain('#ddeeff');
    expect(second.fills).not.toContain('#112233');
    expect((infoA.shadowPath as unknown as TestPath).paths).toHaveLength(1);
    expect((infoB.shadowPath as unknown as TestPath).paths).toHaveLength(1);
    expect(first.events.indexOf('stroke')).toBeLessThan(
      first.events.indexOf('clip'),
    );
    expect(first.events.slice(-3)).toEqual(['save', 'clip', 'restore']);

    rendererA.dispose();
    rendererB.dispose();
  });

  test('tracks changes, dragging, removal, replacement and re-addition', () => {
    const floor = new Floor({ floorColor: '#112233' });
    const water = new Water({});
    const objects = new LevelObjectCollection([floor, water]);
    const renderer = new LevelRenderer(objects);
    const draw = () => {
      const result = canvas();
      renderer.render(frame(), result.ctx);
      return result;
    };

    const first = draw();
    expect(first.fills).toContain('#112233');
    const originalFloorPath = first.fillPaths[first.fills.indexOf('#112233')]!;
    expect(Math.max(...originalFloorPath.points.map(point => point[0]!))).toBe(
      20,
    );
    floor.set('floorColor', '#aabbcc');
    expect(draw().fills).toContain('#aabbcc');
    expect(draw().fills).not.toContain('#112233');
    floor.startDragging();
    water.startDragging();
    floor.set('position', new Vector2(30, 0));
    const moved = draw();
    expect(moved.fills).toContain('#aabbcc');
    const movedFloorPath = moved.fillPaths[moved.fills.indexOf('#aabbcc')]!;
    expect(Math.max(...movedFloorPath.points.map(point => point[0]!))).toBe(50);
    expect(draw().fills).toContain(defaultLevelConfig.waterFillColor);
    floor.stopDragging();
    water.stopDragging();
    const rebatch = draw();
    expect(rebatch.fills).toContain('#aabbcc');
    const rebatchedPath = rebatch.fillPaths[rebatch.fills.indexOf('#aabbcc')]!;
    expect(Math.max(...rebatchedPath.points.map(point => point[0]!))).toBe(50);
    expect(draw().fills).toContain(defaultLevelConfig.waterFillColor);

    objects.remove(floor);
    expect(draw().fills).not.toContain('#aabbcc');
    objects.add(floor);
    expect(draw().fills).toContain('#aabbcc');
    objects.replace([water]);
    expect(draw().fills).not.toContain('#aabbcc');
    objects.clear();
    expect(draw().fills).not.toContain(defaultLevelConfig.waterFillColor);
    renderer.dispose();
  });

  test('still brackets and clips water-wall passes when no water exists', () => {
    const renderer = new LevelRenderer(
      new LevelObjectCollection([new Wall({})]),
    );
    const result = canvas();
    renderer.render(frame(), result.ctx);
    expect(result.events).toContain('save');
    expect(result.events).toContain('clip');
    expect(result.events).toContain('restore');
    expect(result.events.indexOf('save')).toBeLessThan(
      result.events.indexOf('clip'),
    );
    expect(result.events.indexOf('clip')).toBeLessThan(
      result.events.indexOf('restore'),
    );
    renderer.dispose();
  });

  test.failing.each([
    new Vector2(40, 40),
    new Vector2(-40, 40),
    new Vector2(40, -40),
  ])(
    'owns and disposes patterned-floor canvases per view with scale %s',
    scale => {
      const originalDocument = Object.getOwnPropertyDescriptor(
        globalThis,
        'document',
      );
      const canvases: { width: number; height: number }[] = [];
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          createElement() {
            const element = {
              width: 0,
              height: 0,
              getContext: () => ({ fillStyle: '', fill() {} }),
            };
            canvases.push(element);
            return element;
          },
        },
      });
      const floor = new Floor({
        scale,
        floorShape: [
          [new Vector2(0, 0), new Vector2(10, 0), new Vector2(10, 10)],
        ],
      });
      const objects = new LevelObjectCollection([floor]);
      const first = new LevelRenderer(objects);
      const second = new LevelRenderer(objects);
      try {
        const result = canvas();
        first.render(frame(), result.ctx);
        first.render(frame(), canvas().ctx);
        second.render(frame(), canvas().ctx);
        expect(result.events).toContain('tile');
        expect(canvases).toHaveLength(2);
        expect(canvases[0]!.width).toBeGreaterThan(0);
        first.dispose();
        expect(canvases[0]!.width).toBe(0);
        expect(canvases[1]!.width).toBeGreaterThan(0);
      } finally {
        first.dispose();
        second.dispose();
        if (originalDocument)
          Object.defineProperty(globalThis, 'document', originalDocument);
        else Reflect.deleteProperty(globalThis, 'document');
      }
    },
  );

  test('tracks checkpoint removal and restoration', () => {
    const originalScene = $scene.get();
    const floor = new Floor({ floorColor: '#112233' });
    const scene = new PlayScene({
      objects: [floor],
      config: defaultLevelConfig,
    });
    $scene.set(scene);
    const renderer = new LevelRenderer(scene.objects);
    try {
      scene.removeObject(floor);
      const removed = canvas();
      renderer.render(frame(), removed.ctx);
      expect(removed.fills).not.toContain('#112233');

      scene.runtime.loadInitialState();
      const restored = canvas();
      renderer.render(frame(), restored.ctx);
      expect(restored.fills).toContain('#112233');
    } finally {
      renderer.dispose();
      $scene.set(originalScene);
    }
  });

  test('stops tracking objects and releases batch membership on disposal', () => {
    const floor = new Floor({ floorColor: '#112233' });
    const objects = new LevelObjectCollection([floor]);
    const renderer = new LevelRenderer(objects);
    renderer.dispose();
    floor.set('floorColor', '#aabbcc');
    objects.add(new Floor({ floorColor: '#445566' }));

    const result = canvas();
    renderer.render(frame(), result.ctx);
    expect(result.fills).not.toContain('#aabbcc');
    expect(result.fills).not.toContain('#445566');
  });
});
