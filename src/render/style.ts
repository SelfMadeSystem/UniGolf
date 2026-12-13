import type { RenderInfo, RenderPass } from './drawable';
import type { PolygonPaths } from './polygonPathCache';
import type { Vector2 } from '@/utils/vec';
import { nanoid } from 'nanoid';
import z from 'zod';

export type RenderState = {
  active?: number;
  direction?: Vector2;
  speed?: number;
  open?: number;
};

// Component parameters are validated against the selected component's schema.
export const styleComponentSchema = z.object({
  instanceId: z.nanoid().default(nanoid),
  id: z.string(),
  params: z.record(z.string(), z.unknown()).default({}),
});
export const styleStackSchema = z.array(styleComponentSchema);
export const styleSchema = styleStackSchema.nullable();
export type StyleComponentData = z.infer<typeof styleComponentSchema>;
export type StyleData = z.infer<typeof styleStackSchema>;

export type StyleGeometry = {
  info: RenderInfo;
  polys: Vector2[][];
  origin: Vector2;
  scale: Vector2;
  z: number;
  debug: boolean;
  state: RenderState;
  getPaths: (
    outline: number,
    height: number,
    waterWallHeight: number,
  ) => PolygonPaths;
  renderDefault: () => Iterable<RenderPass>;
};

export type StyleContext<P> = StyleGeometry & { params: P };

type RegisteredStyle = {
  label: string;
  params: z.ZodObject;
  render(
    context: StyleGeometry,
    params: Record<string, unknown>,
  ): Iterable<RenderPass>;
};

/** Preserve the schema's output type for the style author; erase it only at the registry boundary. */
export function defineStyle<S extends z.ZodObject>(definition: {
  label: string;
  params: S;
  render(context: StyleContext<z.output<S>>): Iterable<RenderPass>;
}): RegisteredStyle {
  const cache = new WeakMap<object, z.output<S>>();
  return {
    label: definition.label,
    params: definition.params,
    render(context, params) {
      let parsed = cache.get(params);
      if (!parsed) {
        parsed = definition.params.parse(params);
        cache.set(params, parsed);
      }
      return definition.render({ ...context, params: parsed });
    },
  };
}

export const DEFAULT_STYLE_ID = 'default';
export const ANY_OBJECT = '*';
const styles = new Map<string, Map<string, RegisteredStyle>>();

export function registerStyle(
  objectType: string,
  styleId: string,
  style: RegisteredStyle,
): void {
  style.params.parse({});
  let byId = styles.get(objectType);
  if (!byId) styles.set(objectType, (byId = new Map()));
  byId.set(styleId, style);
}

export function getStyleIds(objectType: string): string[] {
  return [
    ...new Set([
      ...(styles.get(ANY_OBJECT)?.keys() ?? []),
      ...(styles.get(objectType)?.keys() ?? []),
    ]),
  ];
}

export function createStyleComponent(
  objectType: string,
  id: string,
): StyleComponentData {
  return {
    instanceId: nanoid(),
    id,
    params: resolveStyle(objectType, id).params.parse({}),
  };
}

const presets = new Map<string, Map<string, readonly string[]>>();

export function registerStylePreset(
  objectType: string,
  id: string,
  components: readonly string[],
): void {
  for (const component of components) resolveStyle(objectType, component);
  let byId = presets.get(objectType);
  if (!byId) presets.set(objectType, (byId = new Map()));
  byId.set(id, components);
}

export function getStylePresetIds(objectType: string): string[] {
  return [
    ...new Set([
      ...(presets.get(ANY_OBJECT)?.keys() ?? []),
      ...(presets.get(objectType)?.keys() ?? []),
    ]),
  ];
}

export function createStylePreset(objectType: string, id: string): StyleData {
  const components =
    presets.get(objectType)?.get(id) ?? presets.get(ANY_OBJECT)?.get(id);
  if (!components)
    throw new Error(`Unknown style preset "${id}" for ${objectType}`);
  return components.map(component =>
    createStyleComponent(objectType, component),
  );
}

function findStyle(
  objectType: string,
  styleId: string,
): RegisteredStyle | undefined {
  return (
    styles.get(objectType)?.get(styleId) ?? styles.get(ANY_OBJECT)?.get(styleId)
  );
}

export function resolveStyle(
  objectType: string,
  styleId: string,
): RegisteredStyle {
  const style = findStyle(objectType, styleId);
  if (!style) throw new Error(`Unknown style "${styleId}" for ${objectType}`);
  return style;
}

export function updateStyleParam(
  objectType: string,
  style: StyleComponentData,
  key: string,
  value: unknown,
) {
  const schema = resolveStyle(objectType, style.id).params;
  return schema.safeParse({ ...style.params, [key]: value });
}

/** Normalize external data once, reporting any recovery rather than silently discarding it. */
export function normalizeStyle(
  objectType: string,
  value: StyleData,
): StyleData {
  const instanceIds = new Set<string>();
  return value.map(component => {
    if (instanceIds.has(component.instanceId)) {
      console.warn(
        'Duplicate style component instance ID; assigning a new one',
      );
      component = { ...component, instanceId: nanoid() };
    }
    instanceIds.add(component.instanceId);
    let id = component.id;
    let style = findStyle(objectType, id);
    if (!style) {
      console.warn(
        `Unknown style component "${id}" for ${objectType}; using default`,
      );
      id = DEFAULT_STYLE_ID;
      style = resolveStyle(objectType, id);
      return { ...component, id, params: style.params.parse({}) };
    }
    const result = style.params.safeParse(component.params);
    if (!result.success) {
      console.warn(
        `Invalid parameters for ${objectType} style component "${id}"; using defaults`,
        result.error,
      );
      return { ...component, id, params: style.params.parse({}) };
    }
    return { ...component, id, params: result.data };
  });
}

const defaultStacks = new Map<string, StyleData>();
const normalizedStacks = new WeakMap<StyleData, Map<string, StyleData>>();

export function resolveStyleStack(
  objectType: string,
  override: StyleData | null,
  levelDefaults: Record<string, StyleData>,
): StyleData {
  if (override) return override;
  const levelStack = levelDefaults[objectType];
  if (!levelStack) {
    let stack = defaultStacks.get(objectType);
    if (!stack) {
      stack = createStylePreset(objectType, 'default');
      defaultStacks.set(objectType, stack);
    }
    return stack;
  }
  let byType = normalizedStacks.get(levelStack);
  if (!byType) normalizedStacks.set(levelStack, (byType = new Map()));
  let stack = byType.get(objectType);
  if (!stack) {
    stack = normalizeStyle(objectType, levelStack);
    byType.set(objectType, stack);
  }
  return stack;
}
