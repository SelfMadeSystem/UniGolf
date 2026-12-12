import { ANY_OBJECT, getStyleIds, registerStyle, resolveStyle } from './style';
import './styles/builtin';
import { expect, test } from 'bun:test';

const marker = { render: () => [] };

test('type-specific style wins over generic one, unknown ids fall back', () => {
  const generic = resolveStyle('boost', 'shiny');
  registerStyle(ANY_OBJECT, 'shiny', generic);
  registerStyle('wall', 'shiny', marker);
  expect(resolveStyle('wall', 'shiny')).toBe(marker);
  expect(resolveStyle('boost', 'shiny')).toBe(generic);
  expect(resolveStyle('boost', 'does-not-exist')).toBe(
    resolveStyle(ANY_OBJECT, 'default'),
  );
  expect(resolveStyle('boost', undefined)).toBe(
    resolveStyle(ANY_OBJECT, 'default'),
  );
});

test('getStyleIds lists generic and type-specific styles', () => {
  expect(getStyleIds('wall')).toEqual(
    expect.arrayContaining(['default', 'industrial']),
  );
});
