import { ANY_OBJECT, getStyleIds, registerStyle, resolveStyle } from './style';
import './styles/builtin';
import { expect, test } from 'bun:test';

const marker = { render: () => [] };

test('type-specific style wins over generic one, unknown ids fall back', () => {
  const generic = resolveStyle('wall', 'industrial');
  registerStyle('wall', 'industrial', marker);
  expect(resolveStyle('wall', 'industrial')).toBe(marker);
  expect(resolveStyle('boost', 'industrial')).toBe(generic);
  expect(resolveStyle('wall', 'does-not-exist')).toBe(
    resolveStyle(ANY_OBJECT, 'default'),
  );
  expect(resolveStyle('wall', undefined)).toBe(
    resolveStyle(ANY_OBJECT, 'default'),
  );
});

test('getStyleIds lists generic and type-specific styles', () => {
  expect(getStyleIds('wall')).toEqual(
    expect.arrayContaining(['default', 'industrial']),
  );
});
