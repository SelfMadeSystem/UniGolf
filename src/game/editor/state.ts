import type { LevelObject } from '../objects/levelObject';
import { type Placeable, defaultPlaceable } from './placeables';
import { atom } from 'nanostores';

export const $selectedPlaceable = atom<Placeable>(defaultPlaceable);
export const $selectedObjects = atom<LevelObject[]>([]);
export const $styleDefaultsVersion = atom(0);
export const $copiedObjectProperties = atom<Record<string, unknown> | null>(
  null,
);

export function setSelectedPlaceable(placeable: Placeable) {
  $selectedPlaceable.set(placeable);
}

export function syncSelectedObjects(objects: Iterable<LevelObject>) {
  $selectedObjects.set([...objects]);
}

export function setCopiedObjectProperties(
  properties: Record<string, unknown> | null,
) {
  $copiedObjectProperties.set(properties);
}

/**
 * Deeply clones a property value, handling objects, arrays, and custom clone methods.
 *
 * Doesn't handle circular references.
 * @param value The value to clone.
 * @returns A deep clone of the value.
 */
export function clonePropertyValue<T>(value: T): T {
  if (!value || typeof value !== 'object') {
    return value;
  }
  if ('clone' in value && typeof value.clone === 'function')
    return value.clone();
  if (Array.isArray(value)) return value.map(clonePropertyValue) as T;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, clonePropertyValue(v)]),
  ) as T;
}
