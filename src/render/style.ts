import type { RenderInfo, RenderPass } from './drawable';
import type { PolygonPaths } from './polygonPathCache';
import type { Vector2 } from '@/utils/vec';
import { nanoid } from 'nanoid';
import z from 'zod';

export const styleComponentSchema = z.object({
  instanceId: z.nanoid().default(nanoid),
  id: z.string(),
  params: z.record(z.string(), z.unknown()).default({}),
});
export const styleStackSchema = z.array(styleComponentSchema);
export const styleSchema = styleStackSchema.nullable();
export type StyleComponentData = z.infer<typeof styleComponentSchema>;
export type StyleData = z.infer<typeof styleStackSchema>;

export type StyleCapabilities = {
  polygon: { polys: Vector2[][] };
  radius: number;
  wall: {
    height: number;
    getPaths: () => PolygonPaths;
  };
  direction: Vector2;
  speed: number;
  velocity: Vector2;
  ticksSinceActivation: number;
  ticksSinceTrigger: number;
  legacy: { renderDefault: () => Iterable<RenderPass> };
};

export type StyleCapability = keyof StyleCapabilities;
export type StyleBaseContext = {
  info: RenderInfo;
  origin: Vector2;
  scale: Vector2;
  z: number;
};
export type StyleRenderContext = StyleBaseContext & Partial<StyleCapabilities>;
export type StyleContext<
  R extends readonly StyleCapability[],
  P,
> = StyleBaseContext &
  Pick<StyleCapabilities, R[number]> & {
    params: P;
  } & Partial<StyleCapabilities>;

export type StyleProfile = {
  capabilities: readonly StyleCapability[];
  defaultPreset: string;
  defaults?: Readonly<
    Record<
      string,
      Readonly<Record<string, unknown>> | Readonly<Record<string, unknown>>[]
    >
  >;
};

function getStyleProfileDefaults(
  profile: StyleProfile,
  id: string,
  idx: number,
): Readonly<Record<string, unknown>> | undefined {
  const defaults = profile.defaults?.[id];
  if (!defaults) return undefined;
  if (Array.isArray(defaults)) {
    return defaults[idx];
  }
  return defaults;
}

export const legacyStyleProfile: StyleProfile = {
  capabilities: ['legacy'],
  defaultPreset: 'legacy',
};

type RegisteredStyle = {
  label: string;
  params: z.ZodObject;
  requires: readonly StyleCapability[];
  render(
    context: StyleRenderContext,
    params: Record<string, unknown>,
  ): Iterable<RenderPass>;
};

function hasCapabilities<R extends readonly StyleCapability[]>(
  context: StyleRenderContext,
  requires: R,
): context is StyleBaseContext & Pick<StyleCapabilities, R[number]> {
  return requires.every(capability => context[capability] !== undefined);
}

/** Preserve inferred capabilities and parameter types at the registry boundary. */
export function defineStyle<
  const R extends readonly StyleCapability[],
  S extends z.ZodObject,
>(definition: {
  label: string;
  requires: R;
  params: S;
  render(context: StyleContext<R, z.output<S>>): Iterable<RenderPass>;
}): RegisteredStyle {
  const cache = new WeakMap<object, z.output<S>>();
  return {
    label: definition.label,
    params: definition.params,
    requires: definition.requires,
    render(context, params) {
      if (!hasCapabilities(context, definition.requires)) {
        throw new Error(`Missing capabilities for style "${definition.label}"`);
      }
      let parsed = cache.get(params);
      if (!parsed) {
        parsed = definition.params.parse(params);
        cache.set(params, parsed);
      }
      return definition.render({ ...context, params: parsed });
    },
  };
}

const styles = new Map<string, RegisteredStyle>();
const presets = new Map<string, readonly string[]>();

function compatible(profile: StyleProfile, style: RegisteredStyle): boolean {
  return style.requires.every(capability =>
    profile.capabilities.includes(capability),
  );
}

export function registerStyle(id: string, style: RegisteredStyle): void {
  if (styles.has(id)) throw new Error(`Duplicate style "${id}"`);
  style.params.parse({});
  styles.set(id, style);
}

export function getStyleIds(profile: StyleProfile): string[] {
  return [...styles]
    .filter(([, style]) => compatible(profile, style))
    .map(([id]) => id);
}

export function resolveStyle(
  profile: StyleProfile,
  id: string,
): RegisteredStyle {
  const style = styles.get(id);
  if (!style || !compatible(profile, style))
    throw new Error(`Unknown or incompatible style "${id}"`);
  return style;
}

export function createStyleComponent(
  profile: StyleProfile,
  id: string,
  idx: number,
): StyleComponentData {
  const style = resolveStyle(profile, id);
  return {
    instanceId: nanoid(),
    id,
    params: style.params.parse(getStyleProfileDefaults(profile, id, idx) ?? {}),
  };
}

export function registerStylePreset(
  id: string,
  components: readonly string[],
): void {
  if (presets.has(id)) throw new Error(`Duplicate style preset "${id}"`);
  for (const component of components) {
    if (!styles.has(component))
      throw new Error(`Unknown style "${component}" in preset "${id}"`);
  }
  presets.set(id, components);
}

export function getStylePresetIds(profile: StyleProfile): string[] {
  return [...presets]
    .filter(([, components]) =>
      components.every(id => {
        const style = styles.get(id);
        return style !== undefined && compatible(profile, style);
      }),
    )
    .map(([id]) => id);
}

export function createStylePreset(
  profile: StyleProfile,
  id: string,
): StyleData {
  const components = presets.get(id);
  if (!components) throw new Error(`Unknown style preset "${id}"`);
  const comps = new Map<string, number>();
  return components.map(component => {
    const idx = comps.get(component) ?? 0;
    comps.set(component, idx + 1);
    return createStyleComponent(profile, component, idx);
  });
}

export function updateStyleParam(
  profile: StyleProfile,
  style: StyleComponentData,
  key: string,
  value: unknown,
) {
  const schema = resolveStyle(profile, style.id).params;
  return schema.safeParse({ ...style.params, [key]: value });
}

/** Normalize external data once, reporting any recovery rather than silently discarding it. */
export function normalizeStyle(
  profile: StyleProfile,
  value: StyleData,
): StyleData {
  const instanceIds = new Set<string>();
  const result: StyleData = [];
  for (let component of value) {
    const style = styles.get(component.id);
    if (!style || !compatible(profile, style)) {
      console.warn(
        `Unknown or incompatible style "${component.id}"; removing it`,
      );
      continue;
    }
    if (instanceIds.has(component.instanceId)) {
      console.warn(
        'Duplicate style component instance ID; assigning a new one',
      );
      component = { ...component, instanceId: nanoid() };
    }
    instanceIds.add(component.instanceId);
    const parsed = style.params.safeParse({
      ...profile.defaults?.[component.id],
      ...component.params,
    });
    if (!parsed.success) {
      console.warn(
        `Invalid parameters for style "${component.id}"; using defaults`,
        parsed.error,
      );
      component = {
        ...component,
        params: style.params.parse(profile.defaults?.[component.id] ?? {}),
      };
    } else {
      component = { ...component, params: parsed.data };
    }
    result.push(component);
  }
  return result;
}

const defaultStacks = new WeakMap<StyleProfile, StyleData>();
const normalizedStacks = new WeakMap<
  StyleData,
  WeakMap<StyleProfile, StyleData>
>();

export function resolveStyleStack(
  profile: StyleProfile,
  override: StyleData | null,
  levelStack: StyleData | undefined,
): StyleData {
  if (override) return override;
  if (!levelStack) {
    let stack = defaultStacks.get(profile);
    if (!stack) {
      stack = createStylePreset(profile, profile.defaultPreset);
      defaultStacks.set(profile, stack);
    }
    return stack;
  }
  let byProfile = normalizedStacks.get(levelStack);
  if (!byProfile) normalizedStacks.set(levelStack, (byProfile = new WeakMap()));
  let stack = byProfile.get(profile);
  if (!stack) {
    stack = normalizeStyle(profile, levelStack);
    byProfile.set(profile, stack);
  }
  return stack;
}
