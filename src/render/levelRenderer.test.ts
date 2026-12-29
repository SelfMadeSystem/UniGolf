import type { RenderInfo } from './drawable';
import { LevelRenderer } from './levelRenderer';
import { LAYERS, defaultLevelConfig } from '@/game/levelConfig';
import { LevelObjectCollection } from '@/game/levelObjectCollection';
import { Button } from '@/game/objects/button';
import { Floor } from '@/game/objects/floor';
import { MovingWall } from '@/game/objects/movingWall';
import { Wall } from '@/game/objects/wall';
import { Water } from '@/game/objects/water';
import { createStyleComponent, createStylePreset } from '@/render/style';
import { PlayScene } from '@/scenes/playScene';
import { $scene } from '@/scenes/state';
import { AABB } from '@/utils/aabb';
import { generatePathsFromPolys } from '@/utils/pathUtils';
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
  transforms: (DOMMatrix2DInit | undefined)[] = [];
  moveTo(x: number, y: number) {
    this.points.push([x, y]);
  }
  lineTo(x: number, y: number) {
    this.points.push([x, y]);
  }
  closePath() {}
  arc() {}
  rect() {}
  addPath(path: TestPath, transform?: DOMMatrix2DInit) {
    this.paths.push(path);
    this.transforms.push(transform);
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
  const clipPaths: TestPath[] = [];
  const strokePaths: TestPath[] = [];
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
    stroke(path?: TestPath) {
      if (path) strokePaths.push(path);
      events.push('stroke');
    },
    save() {
      events.push('save');
    },
    clip(path: TestPath) {
      clipPaths.push(path);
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
    clipPaths,
    strokePaths,
    events,
  };
}

describe('level renderer', () => {
  test('generates floor, top and extrusion paths without polygon offsets', () => {
    const polys = [
      [
        new Vector2(0, 0),
        new Vector2(10, 0),
        new Vector2(10, 10),
        new Vector2(0, 10),
      ],
      [new Vector2(20, 0), new Vector2(25, 0), new Vector2(25, 5)],
    ];
    const paths = generatePathsFromPolys(polys, 4, 8);
    const floor = paths.floorPath as unknown as TestPath;
    const top = paths.topPath as unknown as TestPath;
    const height = paths.heightPath as unknown as TestPath;
    const water = paths.waterWallPath as unknown as TestPath;
    expect(floor.points).toEqual(polys.flat().map(point => [point.x, point.y]));
    expect(top.paths).toEqual([floor]);
    expect(top.transforms).toEqual([{ f: -4 }]);
    expect(height.points).toHaveLength(28);
    expect(water.points).toHaveLength(28);
    expect(Math.max(...water.points.map(point => point[1]!))).toBe(18);

    const flat = generatePathsFromPolys(polys, 0, 0);
    expect((flat.heightPath as unknown as TestPath).points).toHaveLength(0);
    expect((flat.waterWallPath as unknown as TestPath).points).toHaveLength(0);
    expect((flat.topPath as unknown as TestPath).transforms).toEqual([
      { f: -0 },
    ]);
  });

  test('wall components independently control their passes and share effective height', () => {
    const stack = createStylePreset(Wall.styleProfile, 'default');
    const wall = new Wall({ style: stack });
    const layers = (height: number) =>
      [
        ...wall.render(
          frame({ config: { ...defaultLevelConfig, wallHeight: height } }),
        ),
      ].map(pass => pass.layer);
    expect(layers(4)).toEqual([
      LAYERS.WALL_HEIGHT,
      LAYERS.WALL_HEIGHT,
      LAYERS.WALL_OUTLINE,
      LAYERS.WALL_FILL,
      LAYERS.WATER_WALL_FILL,
    ]);
    expect(layers(0)).not.toContain(LAYERS.WALL_HEIGHT);
    wall.set(
      'style',
      stack.filter(
        component =>
          component.id !== 'top-outline' && component.id !== 'water-wall',
      ),
    );
    expect(layers(4)).toEqual([
      LAYERS.WALL_HEIGHT,
      LAYERS.WALL_HEIGHT,
      LAYERS.WALL_FILL,
    ]);
    wall.set('style', [
      createStyleComponent(Wall.styleProfile, 'top-outline', 0),
    ]);
    expect(layers(4)).toEqual([LAYERS.WALL_OUTLINE]);
    wall.set('style', [
      {
        ...createStyleComponent(Wall.styleProfile, 'top-outline', 0),
        params: { color: '#123456', width: 0 },
      },
    ]);
    expect(layers(4)).toEqual([]);
  });

  test('wall top follows changing effective height', () => {
    const wall = new Wall({});
    const topAt = (height: number) => {
      wall.getRenderHeight = () => height;
      const result = canvas();
      const top = [...wall.render(frame())].find(
        pass => pass.layer === LAYERS.WALL_FILL,
      )!;
      top.draw(result.ctx);
      return result.fillPaths[result.fills.indexOf('#388164')]!;
    };
    const flat = topAt(0);
    const raised = topAt(2.5);
    expect(flat.paths[0]!.transforms).toEqual([{ f: -0 }]);
    expect(raised.paths[0]!.transforms).toEqual([{ f: -2.5 }]);
    expect(topAt(0)).toBe(flat);
  });

  test('reuses object paths across style components and invalidates geometry changes', () => {
    const wall = new Wall({
      style: createStylePreset(Wall.styleProfile, 'industrial'),
    });
    const renderer = new LevelRenderer(new LevelObjectCollection([wall]));
    const draw = (info = frame()) => {
      const result = canvas();
      renderer.render(info, result.ctx);
      return result;
    };
    const fill = (result: ReturnType<typeof canvas>) =>
      result.fillPaths[result.fills.indexOf('#388164')]!;

    const first = draw();
    const initial = fill(first);
    expect(first.clipPaths.filter(path => path === initial)).toHaveLength(1);
    expect(first.strokePaths).toContain(initial);
    expect(fill(draw())).toBe(initial);

    wall.set('position', new Vector2(30, 40));
    const moved = fill(draw());
    expect(moved).not.toBe(initial);
    expect(moved.paths[0]).toBe(initial.paths[0]);
    expect(moved.transforms[0]).toEqual({ e: 30, f: 40 });

    wall.set('scale', new Vector2(60, 40));
    const scaled = fill(draw());
    expect(scaled.paths[0]).not.toBe(moved.paths[0]);
    wall.set('rotation', 90);
    const rotated = fill(draw());
    expect(rotated.paths[0]).not.toBe(scaled.paths[0]);
    wall.set('shape', 'triangle');
    const reshaped = fill(draw());
    expect(reshaped.paths[0]).not.toBe(rotated.paths[0]);

    const differentHeight = fill(
      draw(
        frame({
          config: { ...defaultLevelConfig, wallHeight: 8 },
        }),
      ),
    );
    expect(differentHeight.paths[0]).not.toBe(reshaped.paths[0]);
    expect(fill(draw())).toBe(reshaped);
    renderer.dispose();
  });

  test('translates cached local paths at interpolated moving-wall positions', () => {
    const wall = new MovingWall({ position: new Vector2(100, 50) });
    wall.prevPos = new Vector2(100, 50);
    wall.posDelta = new Vector2(40, 20);
    const renderer = new LevelRenderer(new LevelObjectCollection([wall]));
    const draw = (tickInterp: number) => {
      const result = canvas();
      renderer.render(frame({ playing: true, tickInterp }), result.ctx);
      return result.fillPaths[result.fills.indexOf('#388164')]!;
    };
    const first = draw(0.25);
    const second = draw(0.75);
    expect(first.transforms[0]).toEqual({ e: 110, f: 55 });
    expect(second.transforms[0]).toEqual({ e: 130, f: 65 });
    expect(first.paths[0]).toBe(second.paths[0]);
    renderer.dispose();
  });

  test('direction style remains compatible when a moving wall stops', () => {
    const wall = new MovingWall({
      style: [createStyleComponent(MovingWall.styleProfile, 'direction', 0)],
    });
    const draw = () => [...wall.render(frame({ playing: true }))];
    expect(draw()).toHaveLength(0);
    wall.velocity = new Vector2(1, 0);
    expect(draw().map(pass => pass.layer)).toEqual([LAYERS.WALL_FILL]);
    wall.velocity = new Vector2(0, 0);
    expect(draw()).toHaveLength(0);
  });

  test('updates paths as button height animates', () => {
    const button = new Button({});
    button.pressed = true;
    const renderer = new LevelRenderer(new LevelObjectCollection([button]));
    const draw = (tickInterp: number) => {
      const info = frame({ playing: true, tickInterp });
      const result = canvas();
      renderer.render(info, result.ctx);
      const color = button.getPathInfo(info).fillColor;
      if (typeof color !== 'string') throw new Error('Expected button color');
      return result.fillPaths[result.fills.indexOf(color)]!;
    };
    const first = draw(0.25);
    const second = draw(0.75);
    expect(first.paths[0]).not.toBe(second.paths[0]);
    expect(draw(0.75)).toBe(second);
    expect(draw(0.25)).toBe(first);
    renderer.dispose();
  });

  test('reuses water-cluster paths until its geometry or water height changes', () => {
    const water = new Water({});
    const renderer = new LevelRenderer(new LevelObjectCollection([water]));
    const draw = (waterWallHeight: number) => {
      const result = canvas();
      renderer.render(
        frame({
          config: { ...defaultLevelConfig, waterWallHeight },
        }),
        result.ctx,
      );
      return result.fillPaths[
        result.fills.indexOf(defaultLevelConfig.waterWallColor)
      ]!;
    };
    const first = draw(8);
    expect(draw(8)).toBe(first);
    const changedHeight = draw(12);
    expect(changedHeight).not.toBe(first);
    expect(draw(12)).toBe(changedHeight);
    water.set('scale', new Vector2(60, 40));
    expect(draw(12)).not.toBe(changedHeight);
    renderer.dispose();
  });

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
