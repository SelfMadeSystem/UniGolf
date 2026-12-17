import { type RenderInfo, pass, renderDrawables } from './drawable';
import {
  ANY_OBJECT,
  createStyleComponent,
  createStylePreset,
  defineStyle,
  getStyleIds,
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
import { Wall } from '@/game/objects/wall';
import { AABB } from '@/utils/aabb';
import { expect, spyOn, test } from 'bun:test';
import z from 'zod';

test('type-specific components override generic ones, including IDs containing colons', () => {
  const generic = defineStyle({
    label: 'generic',
    params: z.object({}),
    render: () => [],
  });
  const specific = defineStyle({
    label: 'specific',
    params: z.object({}),
    render: () => [],
  });
  registerStyle(ANY_OBJECT, 'test:style', generic);
  registerStyle('test:wall', 'test:style', specific);
  expect(resolveStyle('test:wall', 'test:style')).toBe(specific);
  expect(resolveStyle('other', 'test:style')).toBe(generic);
  expect(getStyleIds('test:wall')).toContain('test:style');
});

test('component definitions infer parameter types from their schema', () => {
  defineStyle({
    label: 'test',
    params: z.object({ amount: z.number().default(1) }),
    render(ctx) {
      const amount: number = ctx.params.amount;
      // @ts-expect-error amount is a number, not a string
      const wrong: string = ctx.params.amount;
      void amount;
      void wrong;
      return [];
    },
  });
});

test('invalid components recover individually without losing their neighbours', () => {
  const warning = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const stack = normalizeStyle('wall', [
      styleComponentSchema.parse({
        id: 'default',
        params: { color: '#123456' },
      }),
      styleComponentSchema.parse({
        id: 'seams',
        params: { seamSpacing: 0 },
      }),
      styleComponentSchema.parse({ id: 'missing' }),
    ]);
    expect(stack.map(component => component.id)).toEqual([
      'default',
      'seams',
      'default',
    ]);
    expect(stack[0]!.params.color).toBe('#123456');
    expect(stack[1]!.params.seamSpacing).toBe(50);
    expect(warning).toHaveBeenCalledTimes(2);
  } finally {
    warning.mockRestore();
  }
});

test('presets create independent components and stacks round-trip through serialization', () => {
  const stack = createStylePreset('wall', 'pipe');
  expect(stack.map(component => component.id)).toEqual([
    'height',
    'outline',
    'default',
    'water-wall',
    'highlight',
    'seams',
    'rivets',
  ]);
  const detail = stack.find(component => component.id === 'seams')!;
  detail.params.seamSpacing = 25;
  const second = createStylePreset('wall', 'pipe');
  expect(
    second.find(component => component.id === 'seams')!.params.seamSpacing,
  ).toBe(50);
  const wall = new Wall({ style: stack });
  const restored = deserializeLevelObject(serializeLevelObject(wall));
  expect(restored.get('style')).toEqual(wall.get('style'));
});

test('component edits reject invalid positive numbers without changing other components', () => {
  const stack = createStylePreset('wall', 'pipe');
  const detail = stack.find(component => component.id === 'seams')!;
  for (const key of ['seamLength', 'seamSpacing']) {
    expect(updateStyleParam('wall', detail, key, 0).success).toBe(false);
  }
  const result = updateStyleParam('wall', detail, 'seamSpacing', 25);
  expect(result.success).toBe(true);
  if (!result.success) throw result.error;
  expect(result.data.seamSpacing).toBe(25);
  expect(detail.params.seamSpacing).toBe(50);
  expect(
    stack.find(component => component.id === 'default')!.params.color,
  ).toBe('#388164');
});

test('component ordering is preserved within layers while global layers still win', () => {
  const events: string[] = [];
  registerStyle(
    'wall',
    'testOrder',
    defineStyle({
      label: 'Test ordering',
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
    ...createStyleComponent('wall', 'testOrder'),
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
    'wall',
    'testInheritance',
    defineStyle({
      label: 'Test inheritance',
      params: z.object({ name: z.string().default('') }),
      *render({ params, z }) {
        yield pass(LAYERS.WALL_FILL, () => events.push(params.name), z);
      },
    }),
  );
  const component = (name: string) => ({
    ...createStyleComponent('wall', 'testInheritance'),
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
