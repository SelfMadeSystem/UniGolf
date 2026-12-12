import type { RenderInfo, RenderPass } from './drawable';
import type { PathInfo } from '@/game/objects/levelObject';
import type { generatePathsFromPolys } from '@/utils/pathUtils';
import type { Vector2 } from '@/utils/vec';
import z from 'zod';

/**
 * Object-specific values a style may react to (highlights, scrolling arrows,
 * movement direction...). Styles never see the object itself; objects fill
 * this in from their simulation state.
 */
export type RenderState = {
  /** 0..1 activation (e.g. boost just triggered); decays over time. */
  active?: number;
  /** Heading for conveyors, slopes, moving walls, doors... */
  direction?: Vector2;
  /** Scroll rate for animated arrows. */
  speed?: number;
  /** 0..1 open amount for doors. */
  open?: number;
};

export const styleSchema = z.object({
  id: z.string().default('default'),
  params: z.record(z.string(), z.unknown()).default({}),
});
export type StyleData = z.infer<typeof styleSchema>;

export type StyleContext = {
  info: RenderInfo;
  polys: Vector2[][];
  /** Where the object is drawn this frame (differs from its position while interpolating). */
  origin: Vector2;
  scale: Vector2;
  z: number;
  debug: boolean;
  state: RenderState;
  /** Parsed with the style's `params` schema, so defaults are filled in. */
  params: any;
  /** The object's own baseline look; styles may use, tweak or ignore it. */
  base: PathInfo;
  /** Paths generated from `polys` using `base`. */
  paths: ReturnType<typeof generatePathsFromPolys>;
};

export type PolyStyle = {
  /** Editable parameters; fields should have defaults. */
  params?: z.ZodObject;
  render(ctx: StyleContext): Iterable<RenderPass>;
};

export const DEFAULT_STYLE_ID = 'default';
/** Object type key used for styles that work on any object. */
export const ANY_OBJECT = '*';

const styles = new Map<string, PolyStyle>();

const key = (objectType: string, styleId: string) => `${objectType}:${styleId}`;

export function registerStyle(
  objectType: string,
  styleId: string,
  style: PolyStyle,
): void {
  // Overwrites rather than throws so hot reloading can re-run registrations.
  styles.set(key(objectType, styleId), style);
}

export function getStyleIds(objectType: string): string[] {
  const ids = new Set<string>();
  for (const k of styles.keys()) {
    const [type, id] = k.split(':') as [string, string];
    if (type === objectType || type === ANY_OBJECT) ids.add(id);
  }
  return [...ids];
}

/**
 * Cascade: type-specific style, then generic style of that id, then the
 * built-in default. Unknown ids fall back rather than throwing.
 */
export function resolveStyle(
  objectType: string,
  styleId: string | undefined,
): PolyStyle {
  const id = styleId ?? DEFAULT_STYLE_ID;
  const style =
    styles.get(key(objectType, id)) ??
    styles.get(key(ANY_OBJECT, id)) ??
    styles.get(key(objectType, DEFAULT_STYLE_ID)) ??
    styles.get(key(ANY_OBJECT, DEFAULT_STYLE_ID));
  if (!style) throw new Error('Default style is not registered');
  return style;
}

// Keyed by params object, then style: zod may hand out one shared default `{}`.
const parsedParams = new WeakMap<object, Map<PolyStyle, unknown>>();

/** Parses (and caches) a style's parameters. */
export function parseStyleParams(
  style: PolyStyle,
  params: Record<string, unknown>,
): unknown {
  if (!style.params) return params;
  let perStyle = parsedParams.get(params);
  if (!perStyle) parsedParams.set(params, (perStyle = new Map()));
  if (perStyle.has(style)) return perStyle.get(style);
  const result = style.params.safeParse(params);
  const parsed = result.success ? result.data : style.params.parse({});
  perStyle.set(style, parsed);
  return parsed;
}
