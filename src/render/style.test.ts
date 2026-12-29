import { type RenderInfo, pass, renderDrawables } from './drawable';
import {
  createStyleComponent,
  createStylePreset,
  defineStyle,
  getStyleIds,
  getStylePresetIds,
  legacyStyleProfile,
  normalizeStyle,
  registerStyle,
  resolveStyle,
  styleComponentSchema,
  updateStyleParam,
} from './style';
import './styles/builtin';
import { seamCount } from './styles/pipeStyle';
import { LAYERS, defaultLevelConfig } from '@/game/levelConfig';
import {
  deserializeLevel,
  serializeLevel,
  serializedLevelSchema,
} from '@/game/levelDefinition';
import {
  deserializeLevelObject,
  serializeLevelObject,
} from '@/game/levelObjectRegistry';
import { Door } from '@/game/objects/door';
import { MovingWall } from '@/game/objects/movingWall';
import { Wall } from '@/game/objects/wall';
import { AABB } from '@/utils/aabb';
import { Vector2 } from '@/utils/vec';
import { expect, spyOn, test } from 'bun:test';
import z from 'zod';

test('styles and presets are selected by capabilities, not object type', () => {
  registerStyle(
    'test:polygon-wall',
    defineStyle({
      label: 'Test compatible style',
      requires: ['polygon', 'wall'],
      params: z.object({}),
      render: () => [],
    }),
  );
  const newProfile = { ...Wall.styleProfile };
  expect(getStyleIds(newProfile)).toContain('seams');
  expect(getStyleIds(newProfile)).toContain('test:polygon-wall');
  expect(getStyleIds(Door.styleProfile)).toContain('test:polygon-wall');
  expect(getStyleIds(MovingWall.styleProfile)).toContain('test:polygon-wall');
  expect(getStylePresetIds(newProfile)).toContain('pipe');
  expect(getStyleIds(newProfile)).not.toContain('direction');
  expect(getStyleIds(MovingWall.styleProfile)).toContain('direction');
  expect(getStyleIds(legacyStyleProfile)).not.toContain('seams');
  expect(getStyleIds(legacyStyleProfile)).not.toContain('test:polygon-wall');
  expect(getStylePresetIds(legacyStyleProfile)).not.toContain('pipe');
  expect(() => createStyleComponent(newProfile, 'direction', 0)).toThrow();
  expect(() => createStylePreset(legacyStyleProfile, 'pipe')).toThrow();
  const wall = new MovingWall({});
  expect(getStyleIds(wall.styleProfile)).toContain('direction');
});

test('component definitions infer parameter and capability types', () => {
  defineStyle({
    label: 'test',
    requires: ['polygon', 'wall'],
    params: z.object({ amount: z.number().default(1) }),
    render(ctx) {
      const amount: number = ctx.params.amount;
      const height: number = ctx.wall.height;
      const polygons = ctx.polygon.polys;
      // @ts-expect-error amount is a number, not a string
      const wrong: string = ctx.params.amount;
      // @ts-expect-error direction was not requested
      const direction = ctx.direction;
      void amount;
      void height;
      void polygons;
      void wrong;
      void direction;
      return [];
    },
  });
});

test('door defaults are independent from wall defaults across presets', () => {
  const door = createStylePreset(Door.styleProfile, 'pipe');
  const wall = createStylePreset(Wall.styleProfile, 'pipe');
  expect(
    door.find(component => component.id === 'top-fill')!.params.color,
  ).toBe('#815b38');
  expect(
    door.find(component => component.id === 'top-outline')!.params.color,
  ).toBe('#694829');
  expect(
    wall.find(component => component.id === 'top-fill')!.params.color,
  ).toBe('#388164');
  const partial = normalizeStyle(Door.styleProfile, [
    styleComponentSchema.parse({ id: 'top-fill', params: {} }),
  ]);
  expect(partial[0]!.params.color).toBe('#815b38');
});

test('rendering rejects a context missing required capabilities', () => {
  const style = resolveStyle(Wall.styleProfile, 'height-fill');
  expect(() =>
    style.render(
      {
        info: {} as RenderInfo,
        origin: new Vector2(0),
        scale: new Vector2(1),
        z: 0,
      },
      {},
    ),
  ).toThrow('Missing capabilities');
});

test('invalid components recover individually without losing their neighbours', () => {
  const warning = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const stack = normalizeStyle(Wall.styleProfile, [
      styleComponentSchema.parse({
        id: 'top-fill',
        params: { color: '#123456' },
      }),
      styleComponentSchema.parse({
        id: 'seams',
        params: { seamSpacing: 0 },
      }),
      styleComponentSchema.parse({ id: 'missing' }),
    ]);
    expect(stack.map(component => component.id)).toEqual(['top-fill', 'seams']);
    expect(stack[0]!.params.color).toBe('#123456');
    expect(stack[1]!.params.seamSpacing).toBe(50);
    expect(warning).toHaveBeenCalledTimes(2);
  } finally {
    warning.mockRestore();
  }
});

test('presets create independent components and stacks round-trip through serialization', () => {
  const stack = createStylePreset(Wall.styleProfile, 'pipe');
  expect(stack.map(component => component.id)).toEqual([
    'height-fill',
    'height-stroke',
    'top-outline',
    'top-fill',
    'water-wall',
    'seams',
    'rivets',
  ]);
  const detail = stack.find(component => component.id === 'seams')!;
  detail.params.seamSpacing = 25;
  const second = createStylePreset(Wall.styleProfile, 'pipe');
  expect(
    second.find(component => component.id === 'seams')!.params.seamSpacing,
  ).toBe(50);
  const wall = new Wall({ style: stack });
  const restored = deserializeLevelObject(serializeLevelObject(wall));
  expect(restored.get('style')).toEqual(wall.get('style'));
});

test('component edits reject invalid positive numbers without changing other components', () => {
  const stack = createStylePreset(Wall.styleProfile, 'pipe');
  const detail = stack.find(component => component.id === 'seams')!;
  for (const key of ['seamLength', 'seamSpacing']) {
    expect(updateStyleParam(Wall.styleProfile, detail, key, 0).success).toBe(
      false,
    );
  }
  const result = updateStyleParam(Wall.styleProfile, detail, 'seamSpacing', 25);
  expect(result.success).toBe(true);
  if (!result.success) throw result.error;
  expect(result.data.seamSpacing).toBe(25);
  expect(detail.params.seamSpacing).toBe(50);
  expect(
    stack.find(component => component.id === 'top-fill')!.params.color,
  ).toBe('#388164');
});

test('component ordering is preserved within layers while global layers still win', () => {
  const events: string[] = [];
  registerStyle(
    'testOrder',
    defineStyle({
      label: 'Test ordering',
      requires: [],
      params: z.object({
        name: z.string().default(''),
        layer: z.number().default(LAYERS.WALL_FILL),
      }),
      *render({ params, z }) {
        yield pass(params.layer, () => events.push(params.name), z);
      },
    }),
  );
  const component = (name: string, layer: number) => ({
    ...createStyleComponent(Wall.styleProfile, 'testOrder', 0),
    params: { name, layer },
  });
  const wall = new Wall({
    style: [
      component('first', LAYERS.WALL_FILL),
      component('second', LAYERS.WALL_FILL),
      component('earlier layer', LAYERS.WALL_HEIGHT),
    ],
  });
  const ctx = {} as CanvasRenderingContext2D;
  const info: RenderInfo = {
    delta: 0,
    tick: 0,
    tickInterp: 0,
    tickWithInterp: 0,
    visibleArea: new AABB([-100, -100], [100, 100]),
    zoom: 1,
    dprZoom: 1,
    config: defaultLevelConfig,
    playing: false,
    activeTee: null,
    shadowPath: {} as Path2D,
    ctx,
  };
  renderDrawables([wall], info, ctx);
  expect(events).toEqual(['earlier layer', 'first', 'second']);
});

test('level defaults are inherited, overridden per object and survive level serialization', () => {
  const events: string[] = [];
  registerStyle(
    'testInheritance',
    defineStyle({
      label: 'Test inheritance',
      requires: [],
      params: z.object({ name: z.string().default('') }),
      *render({ params, z }) {
        yield pass(LAYERS.WALL_FILL, () => events.push(params.name), z);
      },
    }),
  );
  const component = (name: string) => ({
    ...createStyleComponent(Wall.styleProfile, 'testInheritance', 0),
    params: { name },
  });
  const defaultStack = [component('level')];
  const config = {
    ...defaultLevelConfig,
    styleDefaults: { wall: defaultStack },
  };
  const inherited = new Wall({});
  const overridden = new Wall({ style: [component('object')] });
  const level = deserializeLevel(
    serializedLevelSchema.parse(
      serializeLevel({
        objects: [inherited, overridden],
        config,
      }),
    ),
  );
  const ctx = {} as CanvasRenderingContext2D;
  const info: RenderInfo = {
    delta: 0,
    tick: 0,
    tickInterp: 0,
    tickWithInterp: 0,
    visibleArea: new AABB([-100, -100], [100, 100]),
    zoom: 1,
    dprZoom: 1,
    config: level.config,
    playing: false,
    activeTee: null,
    shadowPath: {} as Path2D,
    ctx,
  };
  renderDrawables(level.objects, info, ctx);
  expect(events).toEqual(['level', 'object']);
  const restoredOverride = level.objects[1]!;
  restoredOverride.set('style', null);
  events.length = 0;
  renderDrawables(level.objects, info, ctx);
  expect(events).toEqual(['level', 'level']);
});

test('very small valid seam spacing cannot cause an unbounded draw loop', () => {
  expect(seamCount(100, 25)).toBe(4);
  expect(seamCount(100, Number.MIN_VALUE)).toBe(1024);
});
