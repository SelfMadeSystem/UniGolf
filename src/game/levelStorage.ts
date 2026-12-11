const STORAGE_KEY = 'savedLevels';

export type SavedLevel = {
  name: string;
  savedAt: number;
  data: unknown;
};

export function listSavedLevels(): SavedLevel[] {
  let levels: SavedLevel[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (Array.isArray(parsed)) levels = parsed;
  } catch {
    levels = [];
  }
  return levels;
}

function writeLevels(levels: SavedLevel[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(levels));
}

/** Saves under the given name, overwriting any level with the same name. */
export function saveLevel(name: string, data: unknown) {
  const levels = listSavedLevels().filter(l => l.name !== name);
  levels.push({ name, savedAt: Date.now(), data });
  writeLevels(levels);
}

export function deleteSavedLevel(name: string) {
  writeLevels(listSavedLevels().filter(l => l.name !== name));
}

export function exportLevelJson(name: string, data: unknown): string {
  return JSON.stringify({ name, data }, null, 2);
}

/** Accepts either `{ name, data }` exports or a raw serialized level. */
export function parseLevelJson(
  text: string,
  fallbackName: string,
): { name: string; data: unknown } {
  const parsed = JSON.parse(text);
  if (
    parsed &&
    typeof parsed === 'object' &&
    'data' in parsed &&
    typeof parsed.name === 'string'
  ) {
    return { name: parsed.name || fallbackName, data: parsed.data };
  }
  return { name: fallbackName, data: parsed };
}
