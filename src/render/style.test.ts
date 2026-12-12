import {
  ANY_OBJECT,
  defineStyle,
  getStyleIds,
  normalizeStyle,
  registerStyle,
  resolveStyle,
  updateStyleParam,
} from './style';
import './styles/builtin';
import './styles/pipeStyle';
import { seamCount } from './styles/pipeStyle';
import {
  deserializeLevelObject,
  serializeLevelObject,
} from '@/game/levelObjectRegistry';
import { Wall } from '@/game/objects/wall';
import { expect, spyOn, test } from 'bun:test';
import z from 'zod';

test('type-specific styles override generic ones, including IDs containing colons', () => {
  const generic = defineStyle({ params: z.object({}), render: () => [] });
  const specific = defineStyle({ params: z.object({}), render: () => [] });
  registerStyle(ANY_OBJECT, 'test:style', generic);
  registerStyle('test:wall', 'test:style', specific);
  expect(resolveStyle('test:wall', 'test:style')).toBe(specific);
  expect(resolveStyle('other', 'test:style')).toBe(generic);
  expect(getStyleIds('test:wall')).toContain('test:style');
});

test('style definitions infer parameter types from their schema', () => {
  defineStyle({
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

test('invalid saved parameters and unknown styles recover to their defaults with a warning', () => {
  const warning = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const invalid = normalizeStyle('wall', {
      id: 'pipe',
      params: { seamSpacing: 0 },
    });
    expect(invalid.id).toBe('pipe');
    expect(invalid.params.seamSpacing).toBe(50);
    const missing = normalizeStyle('wall', { id: 'missing', params: {} });
    expect(missing.id).toBe('default');
    expect(missing.params.color).toBe('#388164');
    expect(warning).toHaveBeenCalledTimes(2);
  } finally {
    warning.mockRestore();
  }
});

test('wall styles are normalized on creation and updates and survive serialization', () => {
  const wall = new Wall({ style: { id: 'pipe', params: { seamLength: 8 } } });
  expect(wall.get('style').params.seamSpacing).toBe(50);
  wall.set('style', { id: 'pipe', params: { seamSpacing: 25 } });
  const restored = deserializeLevelObject(serializeLevelObject(wall));
  expect(restored.get('style').params.seamSpacing).toBe(25);
  expect(restored.get('style').params.seamLength).toBe(12.5);
});

test('style edits reject invalid positive numbers without changing other values', () => {
  const style = new Wall({ style: { id: 'pipe', params: {} } }).get('style');
  for (const key of ['seamLength', 'seamSpacing']) {
    expect(updateStyleParam('wall', style, key, 0).success).toBe(false);
  }
  const result = updateStyleParam('wall', style, 'seamSpacing', 25);
  expect(result.success).toBe(true);
  if (!result.success) throw result.error;
  expect(result.data.seamSpacing).toBe(25);
  expect(result.data.seamLength).toBe(12.5);
  expect(style.params.seamSpacing).toBe(50);
});

test('very small valid seam spacing cannot cause an unbounded draw loop', () => {
  expect(seamCount(100, 25)).toBe(4);
  expect(seamCount(100, Number.MIN_VALUE)).toBe(1024);
});
