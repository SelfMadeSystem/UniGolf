import type { RenderInfo, RenderPass } from './drawable';
import type { Vector2 } from '@/utils/vec';
import z from 'zod';

export type RenderState = {
  active?: number;
  direction?: Vector2;
  speed?: number;
  open?: number;
};

// This is the serialized boundary. The selected style validates its own params.
export const styleSchema = z.object({
  id: z.string().default('default'),
  params: z.record(z.string(), z.unknown()).default({}),
});
export type StyleData = z.infer<typeof styleSchema>;

export type StyleGeometry = {
  info: RenderInfo;
  polys: Vector2[][];
  origin: Vector2;
  scale: Vector2;
  z: number;
  debug: boolean;
  state: RenderState;
  renderDefault: () => Iterable<RenderPass>;
};

export type StyleContext<P> = StyleGeometry & { params: P };

type RegisteredStyle = {
  params: z.ZodObject;
  render(
    context: StyleGeometry,
    params: Record<string, unknown>,
  ): Iterable<RenderPass>;
};

/** Preserve the schema's output type for the style author; erase it only at the registry boundary. */
export function defineStyle<S extends z.ZodObject>(definition: {
  params: S;
  render(context: StyleContext<z.output<S>>): Iterable<RenderPass>;
}): RegisteredStyle {
  const cache = new WeakMap<object, z.output<S>>();
  return {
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
  style: StyleData,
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
  let id = value.id;
  let style = findStyle(objectType, id);
  if (!style) {
    console.warn(`Unknown style "${id}" for ${objectType}; using default`);
    id = DEFAULT_STYLE_ID;
    style = resolveStyle(objectType, id);
    return { id, params: style.params.parse({}) };
  }
  const result = style.params.safeParse(value.params);
  if (!result.success) {
    console.warn(
      `Invalid parameters for ${objectType} style "${id}"; using defaults`,
      result.error,
    );
    return { id, params: style.params.parse({}) };
  }
  return { id, params: result.data };
}
